import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { inMillions, shortNameOf } from '../bids/bid-text';
import { Match, isInProgress } from '../bids/bid.model';
import { DAY_MS, dayOf, deadlineOf } from '../bids/dates';
import { counted, fill, texts } from '../texts';
import { hostWidth } from '../ui/host-width';
import { CENTER_X, CENTER_Y, EDGE, HEIGHT, crossing, radiusOf, sizeOf } from './orbit.geometry';
import { BidCard } from './bid-card';
import { BANDS, daysLeft } from './selection';

const MAX_DAYS_AHEAD = 28;
const FIRST_ROW = 34;
const ROW_HEIGHT = 43;
const MARK_BOX = 44;
const ZONE = 'America/Bogota';

/** The bids of the day around a circle: the closer to its edge, the fewer days are left. */
@Component({
  selector: 'app-orbit',
  imports: [BidCard],
  templateUrl: './orbit.html',
  styleUrl: './orbit.css',
})
export class Orbit {
  readonly bids = input.required<Match[]>();
  readonly now = input.required<Date>();
  /** A decision taken back. */
  readonly forgotten = output<Match>();

  protected readonly texts = texts;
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
      const { opportunity } = bid;
      const days = daysLeft(bid, this.day());
      const top = FIRST_ROW + index * ROW_HEIGHT;
      return {
        bid,
        top,
        left: crossing(days, top + MARK_BOX / 2, this.width()) - MARK_BOX / 2,
        size: sizeOf(opportunity.estimatedValue),
        isPast: days < 0,
        isPreparing: isInProgress(bid),
        isReady: bid.pursuit?.stage === 'ready',
        isDraft: opportunity.stage === 'draft',
        name: shortNameOf(opportunity),
        facts:
          days < 0
            ? fill(texts.orbita.vencio, { date: dayOf(opportunity.deadline) })
            : `${deadlineOf(opportunity.deadline, this.now())}, ${inMillions(opportunity.estimatedValue)}`,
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
}
