import {
  Component,
  ElementRef,
  computed,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { dayOf, inMillions, pesos, placeOf, readable, workOf } from '../bids/bid-text';
import { Decision, Match, Stage } from '../bids/bid.model';
import { counted, fill, texts } from '../texts';
import { hostWidth } from '../ui/host-width';
import { CENTER_X, CENTER_Y, EDGE, HEIGHT, crossing, radiusOf, sizeOf } from './orbit.geometry';
import { BANDS, daysLeft } from './selection';

const DAY_MS = 86_400_000;
const MAX_DAYS_AHEAD = 28;
const FIRST_ROW = 40;
const ROW_HEIGHT = 53;
const MARK_BOX = 48;
const ZONE = 'America/Bogota';

const NEXT_STEP: Record<Stage, string> = {
  offers: texts.tareas.decidir,
  interest: texts.orbita.sigInteres,
  interest_closed: texts.mercado.soloInteres,
  draft: texts.orbita.sigBorrador,
  unpublished: texts.orbita.sinPublicar,
  unknown: texts.orbita.faseDesconocida,
};

/** The bids of the day around a circle: the closer to its edge, the fewer days are left. */
@Component({
  selector: 'app-orbit',
  templateUrl: './orbit.html',
  styleUrl: './orbit.css',
})
export class Orbit {
  readonly bids = input.required<Match[]>();
  readonly now = input.required<Date>();
  readonly decided = output<{ bid: Match; decision: Decision | null }>();

  protected readonly texts = texts;
  protected readonly fill = fill;
  protected readonly pesos = pesos;
  protected readonly readable = readable;
  protected readonly workOf = workOf;
  protected readonly nextStep = NEXT_STEP;
  protected readonly maxDaysAhead = MAX_DAYS_AHEAD;
  protected readonly circle = { x: CENTER_X, y: CENTER_Y, edge: EDGE, height: HEIGHT };

  private readonly width = hostWidth();
  protected readonly daysAhead = signal(0);
  private readonly day = computed(() => new Date(this.now().getTime() + this.daysAhead() * DAY_MS));

  protected readonly date = computed(() => {
    const part = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat('es-CO', { timeZone: ZONE, ...options }).format(this.day());
    const ahead = this.daysAhead();
    return {
      title: ahead ? counted(texts.orbita.adelanto, ahead) : part({ weekday: 'long' }),
      day: part({ day: 'numeric' }),
      month: part({ month: 'long' }),
    };
  });

  protected readonly bands = computed(() =>
    BANDS.map((days) => ({
      radius: radiusOf(days, this.width()),
      left: crossing(days, 18, this.width()),
      name: texts.orbita.arcos[`d${days}` as keyof typeof texts.orbita.arcos],
    })),
  );

  protected readonly marks = computed(() =>
    this.bids().map((bid, index) => {
      const { opportunity, decision } = bid;
      const days = daysLeft(bid, this.day());
      const top = FIRST_ROW + index * ROW_HEIGHT;
      const date = dayOf(opportunity.deadline);
      return {
        bid,
        top,
        left: crossing(days, top + MARK_BOX / 2, this.width()) - MARK_BOX / 2,
        size: sizeOf(opportunity.estimatedValue),
        isPast: days < 0,
        isPreparing: decision === 'interested',
        isDraft: opportunity.stage === 'draft',
        place: placeOf(opportunity),
        work: workOf(opportunity),
        facts:
          days < 0
            ? fill(texts.orbita.vencio, { date })
            : `${date}, ${inMillions(opportunity.estimatedValue)}`,
      };
    }),
  );

  protected readonly summary = computed(() => {
    if (!this.daysAhead()) return texts.orbita.ayuda;
    const past = this.marks().filter((mark) => mark.isPast).length;
    return past ? counted(texts.orbita.vencidas, past) : texts.orbita.vencidas0;
  });

  protected readonly selectedId = linkedSignal<Match[], string | undefined>({
    source: this.bids,
    computation: (bids, previous) =>
      bids.find((bid) => bid.opportunity.id === previous?.value)?.opportunity.id ??
      bids[0]?.opportunity.id,
  });
  protected readonly selected = computed(() =>
    this.bids().find((bid) => bid.opportunity.id === this.selectedId()),
  );

  private readonly details = viewChild<ElementRef<HTMLElement>>('details');

  /** The details may be below the screen, above all on phones. */
  protected select(id: string): void {
    this.selectedId.set(id);
    this.details()?.nativeElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  protected deadline({ stage, deadline }: Match['opportunity']): string {
    const text = stage === 'draft' ? texts.orbita.observaciones : texts.orbita.cierra;
    return fill(text, { date: dayOf(deadline) });
  }
}
