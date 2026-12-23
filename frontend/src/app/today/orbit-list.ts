import { Component, computed, input, output, signal } from '@angular/core';
import { namesOf } from '../bids/bid-text';
import { Match, isInProgress } from '../bids/bid.model';
import { deadlineOf } from '../bids/dates';
import { tasksOf } from '../bids/tasks';
import { texts } from '../texts';
import { BidCard } from './bid-card';
import { BANDS, daysLeft } from './selection';

/** How far to the right each mark of a group goes, following the curve. */
const CURVE_STEP = 9;
const CURVE_MARKS = 4;
const FIRST_MARK = 18;

/** The orbit on a narrow screen: the same bids one under the other, with an arc where each band ends. */
@Component({
  selector: 'app-orbit-list',
  imports: [BidCard],
  templateUrl: './orbit-list.html',
  styleUrl: './orbit-list.css',
})
export class OrbitList {
  readonly bids = input.required<Match[]>();
  readonly now = input.required<Date>();
  /** A decision taken back. */
  readonly forgotten = output<Match>();

  protected readonly rows = computed(() => {
    const now = this.now();
    const names = namesOf(this.bids().map((bid) => bid.opportunity));
    let [band, place] = [0, 0];
    return [...this.bids()]
      .sort((a, b) => Date.parse(a.opportunity.deadline) - Date.parse(b.opportunity.deadline))
      .map((bid, index) => {
        const { opportunity } = bid;
        const own = bandOf(daysLeft(bid, now));
        const isApart = index > 0 && own !== band;
        place = isApart || !index ? 0 : place + 1;
        band = own;
        return {
          bid,
          arc: isApart ? nameOf(BANDS[own - 1]) : '',
          id: opportunity.id,
          left: FIRST_MARK + (place % CURVE_MARKS) * CURVE_STEP,
          isPreparing: isInProgress(bid),
          isReady: bid.pursuit?.stage === 'ready',
          isDraft: opportunity.stage === 'draft',
          name: names.get(opportunity.id),
          task: tasksOf(bid)[0]?.title,
          date: deadlineOf(opportunity.deadline, now),
        };
      });
  });

  protected readonly openId = signal<string | null>(null);

  /** What opens is right under its row, so the row goes to the top and both are in view. */
  protected toggle(id: string, row: HTMLElement): void {
    this.openId.update((open) => (open === id ? null : id));
    if (this.openId()) setTimeout(() => row.scrollIntoView({ behavior: 'smooth' }));
  }
}

function bandOf(days: number): number {
  const band = BANDS.findIndex((end) => days <= end);
  return band < 0 ? BANDS.length : band;
}

function nameOf(days: number): string {
  return texts.orbita.arcos[`d${days}` as keyof typeof texts.orbita.arcos];
}
