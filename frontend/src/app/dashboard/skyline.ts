import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, input, model, signal } from '@angular/core';
import { readable } from './bid-text';
import { colombianDay } from './colombian-day';
import { Match, STAGE_LABELS } from './dashboard.model';
import { HEIGHT, buildSkyline } from './skyline.geometry';

/** Share of the street each date label needs on wide and on narrow screens. */
const WIDE_LABEL_SHARE = 0.06;
const NARROW_LABEL_SHARE = 0.2;

/** Every bid as a building: height is value, position is closing order. */
@Component({
  selector: 'app-skyline',
  imports: [CurrencyPipe, DatePipe, DecimalPipe],
  templateUrl: './skyline.html',
  styleUrl: './skyline.css',
  host: {
    '(document:keydown.arrowLeft)': 'step(-1, $event)',
    '(document:keydown.arrowRight)': 'step(1, $event)',
  },
})
export class Skyline {
  readonly matches = input.required<Match[]>();
  readonly selected = model<Match>();
  readonly selectedDay = model<string | null>(null);

  protected readonly height = HEIGHT;
  protected readonly tones = ['bronze', 'gray', 'accent', 'light'];
  protected readonly stageLabels = STAGE_LABELS;
  protected readonly readable = readable;
  protected readonly hovered = signal<number | null>(null);

  protected readonly skyline = computed(() => buildSkyline(this.matches()));
  protected readonly count = computed(() => this.skyline().buildings.length);
  protected readonly labelledBlocks = computed(() => {
    const onWide = this.labelledDays(WIDE_LABEL_SHARE);
    const onNarrow = this.labelledDays(NARROW_LABEL_SHARE);
    return this.skyline().blocks.map((block) => ({
      ...block,
      label: `${onWide.has(block.day) ? 'on-wide' : ''} ${onNarrow.has(block.day) ? 'on-narrow' : ''}`,
    }));
  });

  /** The building named in the callout: the one under the pointer, or else the selected bid. */
  protected readonly focus = computed(() => {
    const { buildings } = this.skyline();
    const index = this.hovered() ?? buildings.findIndex(({ match }) => match === this.selected());
    const building = buildings[index];
    return building && { ...building, position: ((index + 0.5) / buildings.length) * 100 };
  });

  protected isDimmed(match: Match): boolean {
    const day = this.selectedDay();
    return day !== null && colombianDay(match.opportunity.deadline) !== day;
  }

  protected point(event: PointerEvent): void {
    this.hovered.set(this.indexAt(event));
  }

  protected pick(event: MouseEvent): void {
    const { match } = this.skyline().buildings[this.indexAt(event)];
    if (this.isDimmed(match)) this.selectedDay.set(null);
    this.selected.set(match);
  }

  /** Walk through the bids in closing order, unless the user is typing in a field. */
  protected step(direction: 1 | -1, event: Event): void {
    if ((event.target as Element).matches('input, select')) return;
    const { buildings } = this.skyline();
    const index = buildings.findIndex(({ match }) => match === this.selected());
    const next = buildings[index + direction];
    if (!next) return;
    event.preventDefault();
    this.hovered.set(null);
    if (this.isDimmed(next.match)) this.selectedDay.set(null);
    this.selected.set(next.match);
  }

  protected toggleDay(day: string): void {
    this.selectedDay.update((selected) => (selected === day ? null : day));
  }

  /** The days whose label fits without touching the previous one. */
  private labelledDays(labelShare: number): Set<string> {
    const days = new Set<string>();
    let previousEnd = 0;
    for (const { day, start } of this.skyline().blocks) {
      const share = start / this.count();
      if (share < previousEnd || share > 1 - labelShare) continue;
      days.add(day);
      previousEnd = share + labelShare;
    }
    return days;
  }

  private indexAt(event: MouseEvent): number {
    const { left, width } = (event.currentTarget as Element).getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * this.count());
    return Math.min(Math.max(index, 0), this.count() - 1);
  }
}
