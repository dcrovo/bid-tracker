import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  durationOf,
  entityName,
  inMillions,
  millions,
  modalityOf,
  namesOf,
  percentage,
  pesos,
  shortNameOf,
  workOf,
} from '../bids/bid-text';
import { BidState, Check, CheckName, Match, UsualBidders, isInProgress } from '../bids/bid.model';
import { Bids } from '../bids/bids';
import { calendarDays, momentOf, monthOf, timeLeft } from '../bids/dates';
import { counted, fill, texts } from '../texts';
import { MAX_SHOWN, candidates, choose } from '../today/selection';
import { BidStore } from './bid.store';

const words = texts.decidir;
const DOTS = 20;
/** Room to the right of the largest amount of a bar. */
const HEADROOM = 1.18;
const HORIZON_DAYS = 30;
const SHORT_WORK_DAYS = 60;
/** From this share of processes won by the only bidder, the terms may be made to measure. */
const SUSPICIOUS = 50;

const NAMES: Record<CheckName, string> = {
  experience: words.experiencia,
  liquidity: words.liquidez,
  debt: words.endeudamiento,
  residual_capacity: words.capacidad,
};

/** Whether to go for a bid, with how the company stands and how many usually compete. */
@Component({
  selector: 'app-decide',
  imports: [RouterLink],
  templateUrl: './decide.html',
  styleUrl: './decide.css',
})
export class Decide {
  private readonly bids = inject(Bids);
  private readonly router = inject(Router);
  protected readonly store = inject(BidStore);

  protected readonly texts = texts;
  protected readonly words = words;
  protected readonly pesos = pesos;
  protected readonly entityName = entityName;
  protected readonly workOf = workOf;
  protected readonly momentOf = momentOf;
  protected readonly dots = Array.from({ length: DOTS }, (_, index) => index);
  protected readonly reasons = [
    words.lejos,
    words.noLoNuestro,
    words.grande,
    words.pequena,
    words.sinTiempo,
  ];

  protected readonly isAsking = linkedSignal({ source: this.store.id, computation: () => false });
  protected readonly last = signal<{ id: string; text: string } | null>(null);
  protected readonly tally = signal({ yes: 0, no: 0 });
  protected readonly isFinished = signal(false);
  protected readonly summary = computed(() =>
    counted(words.resumen, this.tally().yes, { rejected: this.tally().no }),
  );

  protected readonly bid = computed(() => this.store.bid() as BidState);
  protected readonly isInProgress = computed(() => isInProgress(this.bid()));
  protected readonly isClosed = computed(
    () => Date.parse(this.bid().opportunity.deadline) < Date.now(),
  );

  private readonly undecided = computed(() => {
    const now = new Date();
    return choose(candidates(this.bids.matches(), now), now).filter((bid) => !bid.pursuit);
  });
  protected readonly tabs = computed(() => {
    const others = this.undecided();
    const current = this.bid();
    const isListed = others.some((bid) => bid.opportunity.id === current.opportunity.id);
    const shown = (isListed ? others : [current, ...others]).slice(0, MAX_SHOWN);
    const names = namesOf(shown.map((bid) => bid.opportunity));
    return shown.map((bid) => ({
      id: bid.opportunity.id,
      name: names.get(bid.opportunity.id),
      isCurrent: bid.opportunity.id === current.opportunity.id,
      isDecided: !!bid.pursuit,
    }));
  });

  protected readonly facts = computed(() => {
    const { opportunity } = this.bid();
    return [
      { name: words.fecha, value: momentOf(opportunity.deadline) },
      {
        name: words.plazo,
        value: durationOf(opportunity),
      },
      { name: words.modalidad, value: modalityOf(opportunity) },
      { name: words.estado, value: texts.general.fases[opportunity.stage] },
    ];
  });

  protected readonly verdict = computed(() => {
    const { outlook } = this.bid();
    const titles = outlook.isConfirmed
      ? {
          complies: words.cumplimos,
          needs_partner: words.conSocio,
          unknown: words.porRevisar,
        }
      : {
          complies: words.pareceSi,
          needs_partner: words.pareceSocio,
          unknown: words.porRevisar,
        };
    // An estimate never looks as sure as what the terms confirm.
    const complies = outlook.isConfirmed ? 'met' : 'unknown';
    const tones = { complies, needs_partner: 'not_met', unknown: 'unknown' };
    return { title: titles[outlook.verdict], tone: tones[outlook.verdict], text: this.advice() };
  });
  protected readonly hasNoProfile = computed(() =>
    this.bid().outlook.checks.every((check) => check.have === null),
  );

  protected readonly bars = computed(() => {
    return [...this.bid().outlook.checks.map(barOf), this.time()];
  });

  protected readonly competition = computed(() => {
    const usual = this.bid().usualBidders;
    if (!usual) return null;
    const context = fill(words.contexto, {
      procurementType: modalityOf(this.bid().opportunity),
      range: rangeOf(usual),
      year: usual.year,
    });
    return {
      filled: Math.round((usual.alonePercentage / 100) * DOTS),
      title: fill(words.unSolo, { count: usual.alonePercentage }),
      text: [
        context,
        usual.usual > 1 ? counted(words.loUsual, usual.usual) : '',
        usual.alonePercentage >= SUSPICIOUS ? words.ojo : '',
      ]
        .filter(Boolean)
        .join(' '),
    };
  });

  protected async go(needsPartner: boolean): Promise<void> {
    const { id } = this.bid().opportunity;
    const text = fill(needsPartner ? words.pasoSocio : words.paso, { bid: this.place() });
    if (await this.store.change({ stage: 'preparing', needsPartner })) this.advance(id, text, true);
  }

  protected async reject(reason: string): Promise<void> {
    const { id } = this.bid().opportunity;
    const text = fill(words.descartada, { bid: this.place() });
    if (await this.store.change({ stage: 'discarded', reason })) this.advance(id, text, false);
  }

  protected async undo(id: string): Promise<void> {
    if (!(await this.bids.forget(id))) return;
    this.last.set(null);
    this.isFinished.set(false);
    await this.open(id);
    this.store.data.reload();
  }

  private advance(id: string, text: string, isYes: boolean): void {
    this.last.set({ id, text });
    this.tally.update(({ yes, no }) => ({ yes: yes + +isYes, no: no + +!isYes }));
    const next = this.undecided().find((bid: Match) => bid.opportunity.id !== id);
    if (next) void this.open(next.opportunity.id);
    else this.isFinished.set(true);
  }

  private open(id: string): Promise<boolean> {
    return this.router.navigate(['/licitacion', id, 'decidir']);
  }

  private place(): string {
    return shortNameOf(this.bid().opportunity);
  }

  private advice(): string {
    const { opportunity, outlook } = this.bid();
    const isShort =
      opportunity.duration !== null &&
      opportunity.duration < SHORT_WORK_DAYS &&
      /^d[ií]a/i.test(opportunity.durationUnit);
    const verdicts = {
      complies: words.txtSolos,
      needs_partner: words.txtNoSolos,
      unknown: words.txtDudas,
    };
    return [
      outlook.isConfirmed ? verdicts[outlook.verdict] : words.txtEstimado,
      opportunity.stage === 'interest' ? texts.orbita.sigInteres : '',
      isShort ? fill(words.txtPlazo, { month: monthOf(opportunity.deadline) }) : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  /** How long the offer takes is not known, so the time left is shown without judging it. */
  private time() {
    const { deadline } = this.bid().opportunity;
    const days = Math.max(calendarDays(new Date(), deadline), 0);
    const left = days > 2 ? counted(texts.general.dias, days) : timeLeft(deadline);
    return {
      name: words.tiempo,
      width: (Math.min(days, HORIZON_DAYS) / HORIZON_DAYS) * 100,
      tick: null,
      tone: '',
      have: left ? fill(words.quedan, { time: left }) : words.cerrada,
      need: '',
    };
  }
}

function barOf(check: Check) {
  const [have, need] = [Number(check.have ?? 0), Number(check.need ?? 0)];
  const scale = Math.max(have, need, Number.EPSILON) * HEADROOM;
  const isDebt = check.name === 'debt';
  const isMoney = check.name === 'experience' || check.name === 'residual_capacity';
  const show = (value: string) =>
    isMoney
      ? inMillions(Number(value))
      : isDebt
        ? percentage(Number(value))
        : Number(value).toLocaleString('es-CO', { maximumFractionDigits: 2 });
  const limit = isDebt ? words.maximo : isMoney ? words.piden : words.minimo;
  return {
    name: NAMES[check.name],
    // Without a limit to compare it with, a bar would mean nothing.
    width: check.need === null ? 0 : (Math.max(have, 0) / scale) * 100,
    tick: check.need === null ? null : (need / scale) * 100,
    tone: check.need === null ? '' : check.outcome,
    have:
      check.have === null
        ? words.sinDato
        : check.name === 'experience' && !have
          ? words.sinExperiencia
          : fill(words.tenemos, { value: isMoney && !have ? '$ 0' : show(check.have) }),
    need:
      check.need === null
        ? words.sinPedir
        : needOf(
            check,
            fill(check.isConfirmed ? limit : words.suelenPedir, { value: show(check.need) }),
          ),
  };
}

function rangeOf({ bandFrom, bandTo }: UsualBidders): string {
  const [from, to] = [millions(bandFrom ?? 0), millions(bandTo ?? 0)];
  if (bandFrom === null) return fill(words.rangoHasta, { to });
  return fill(bandTo === null ? words.rangoDesde : words.rangoEntre, { from, to });
}

function needOf(check: Check, need: string): string {
  return check.isTyped ? fill(words.escritoAMano, { need }) : need;
}
