import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { entityName, inMillions, modalityOf, namesOf } from '../bids/bid-text';
import { Bids } from '../bids/bids';
import { counted, fill, texts } from '../texts';
import { isNarrowScreen } from '../ui/narrow';
import { Presented, RESULT_STAGES, ResultStage, dotsOf } from './results.model';

const words = texts.resultados;
const LAST_OFFERS = 6;
const SECOP = 'https://community.secop.gov.co/';
/** The drawing of the dots. */
const WIDTH = 600;
const NARROW_WIDTH = 330;
const MARGIN = 20;
const STEP = 36;
const FLOOR = 30;

const STAGES: Record<ResultStage, { name: string; tone: string }> = {
  submitted: { name: words.enEvaluacion, tone: 'waiting' },
  won: { name: words.ganada, tone: 'met' },
  lost: { name: words.perdida, tone: 'not_met' },
  rejected: { name: words.rechazada, tone: 'unknown' },
};

/** How the offers ended, against how many, and how long each one took. */
@Component({
  selector: 'app-results',
  imports: [RouterLink],
  templateUrl: './results.html',
  styleUrl: './results.css',
})
export class Results {
  protected readonly bids = inject(Bids);
  protected readonly data = httpResource<Presented[]>(() => '/api/pursuits');

  protected readonly words = words;
  protected readonly texts = texts;
  protected readonly fill = fill;
  protected readonly editing = signal<string | null>(null);
  protected readonly choices = RESULT_STAGES.map((value) => ({ value, name: STAGES[value].name }));
  protected readonly legend = [
    { name: words.ganadas, tone: 'met' },
    { name: words.perdidas, tone: 'not_met' },
    { name: words.rechazadas, tone: 'unknown' },
  ];

  /** The newest first. */
  private readonly offers = computed(() =>
    (this.data.hasValue() ? this.data.value() : [])
      .filter(({ pursuit }) => RESULT_STAGES.some((stage) => stage === pursuit.stage))
      .sort((a, b) => sentAt(b) - sentAt(a)),
  );
  protected readonly summary = computed(() =>
    counted(words.presentadas, this.offers().length, {
      won: this.offers().filter(({ pursuit }) => pursuit.stage === 'won').length,
    }),
  );

  protected readonly secop = SECOP;
  protected readonly isWaiting = computed(() =>
    this.offers().some(({ pursuit }) => pursuit.stage === 'submitted'),
  );

  private readonly isNarrow = isNarrowScreen();
  protected readonly plot = computed(() => {
    const width = this.isNarrow() ? NARROW_WIDTH : WIDTH;
    const dots = dotsOf(this.offers());
    if (!dots.length) return null;
    // Evenly spaced, so two offers with 3 and 4 bidders never cover each other.
    const counts = [...new Set(dots.map((dot) => dot.bidders))].sort((a, b) => a - b);
    const height = (Math.max(...dots.map((dot) => dot.level)) + 1) * STEP + FLOOR + 10;
    const at = (bidders: number) =>
      MARGIN + (counts.indexOf(bidders) + 0.5) * ((width - 2 * MARGIN) / counts.length);
    return {
      width,
      height,
      floor: height - FLOOR,
      dots: dots.map((dot) => ({
        ...dot,
        x: at(dot.bidders),
        y: height - FLOOR - STEP * (dot.level + 0.5),
        tone: STAGES[dot.stage as ResultStage].tone,
        label: `${STAGES[dot.stage as ResultStage].name}, ${counted(words.unProponentes, dot.bidders)}`,
      })),
      ticks: counts.map((value) => ({
        value,
        x: at(value),
      })),
    };
  });

  protected readonly hours = computed(() => {
    const known = this.offers()
      .filter(({ pursuit }) => pursuit.hours)
      .slice(0, LAST_OFFERS)
      .reverse();
    const most = Math.max(...known.map(({ pursuit }) => pursuit.hours ?? 0));
    return known.map(({ opportunity, pursuit }) => ({
      id: opportunity.id,
      text: fill(words.hCorta, { count: pursuit.hours ?? 0 }),
      height: ((pursuit.hours ?? 0) / most) * 100,
    }));
  });

  protected readonly rows = computed(() => {
    const names = namesOf(this.offers().map((offer) => offer.opportunity));
    return this.offers().map(({ opportunity, pursuit }) => ({
      id: opportunity.id,
      pursuit,
      name: names.get(opportunity.id),
      modality: modalityOf(opportunity),
      value: opportunity.estimatedValue
        ? inMillions(opportunity.estimatedValue).replaceAll(' ', '\u00a0')
        : texts.decidir.sinDato,
      bidders: pursuit.bidders ?? texts.decidir.sinDato,
      tone: STAGES[pursuit.stage as ResultStage].tone,
      result: STAGES[pursuit.stage as ResultStage].name,
      story: storyOf({ opportunity, pursuit }),
    }));
  });

  protected async save(id: string, event: Event): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.target as HTMLFormElement);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const number = (name: string) => (text(name) ? Number(text(name)) : null);
    const isSaved = await this.bids.change(id, {
      stage: text('stage') as ResultStage,
      bidders: number('bidders'),
      hours: number('hours'),
      note: text('note'),
    });
    if (!isSaved) return;
    this.editing.set(null);
    this.data.reload();
  }
}

function sentAt({ pursuit }: Presented): number {
  return pursuit.submittedAt ? Date.parse(pursuit.submittedAt) : 0;
}

function storyOf({ pursuit }: Presented): string {
  if (pursuit.note) return pursuit.note;
  if (pursuit.stage === 'won') return pursuit.bidders === 1 ? words.unico : '';
  return pursuit.awardedTo ? fill(words.ganoOtro, { name: entityName(pursuit.awardedTo) }) : '';
}
