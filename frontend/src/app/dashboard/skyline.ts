import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, input, model, signal } from '@angular/core';
import { readable } from './bid-text';
import { colombianDay } from './colombian-day';
import { FULL_SCORE, Match } from './dashboard.model';
import { Block, HEIGHT, buildSkyline } from './skyline.geometry';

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

  protected readonly height = HEIGHT;
  protected readonly tones = ['full', 'partial', 'interested', 'selected'];
  protected readonly fullScore = FULL_SCORE;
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

  protected readonly selectedDay = computed(() => {
    const match = this.selected();
    return match && colombianDay(match.opportunity.deadline);
  });

  /** The building under the pointer, named in a callout. */
  protected readonly hoveredBuilding = computed(() => {
    const index = this.hovered();
    const building = index === null ? undefined : this.skyline().buildings[index];
    return building && { ...building, position: ((index! + 0.5) / this.count()) * 100 };
  });

  protected point(event: PointerEvent): void {
    this.hovered.set(this.indexAt(event));
  }

  protected pick(event: MouseEvent): void {
    this.selected.set(this.skyline().buildings[this.indexAt(event)].match);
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
    this.selected.set(next.match);
  }

  protected openDay({ start }: Block): void {
    this.selected.set(this.skyline().buildings[start].match);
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
