import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, ElementRef, computed, linkedSignal, signal, viewChild } from '@angular/core';
import { BidDetail } from './bid-detail';
import { readable, searchable } from './bid-text';
import { colombianDay, daysBetween } from './colombian-day';
import { DashboardData, FULL_SCORE, Match, STAGE_LABELS, Stage } from './dashboard.model';
import { Skyline } from './skyline';

const PAGE_SIZE = 25;
const URGENT_DAYS = 3;

@Component({
  selector: 'app-dashboard',
  imports: [BidDetail, CurrencyPipe, DatePipe, DecimalPipe, Skyline],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  protected readonly stageLabels = STAGE_LABELS;
  protected readonly stages = Object.keys(STAGE_LABELS) as Stage[];
  protected readonly urgentDays = URGENT_DAYS;
  protected readonly readable = readable;

  protected readonly data = httpResource<DashboardData>(() => '/api/dashboard');
  protected readonly today = colombianDay(new Date());

  protected readonly search = signal('');
  protected readonly stage = signal<Stage | ''>('');
  protected readonly department = signal('');
  protected readonly onlyFullFit = signal(true);
  protected readonly day = signal<string | null>(null);

  private readonly detail = viewChild(BidDetail, { read: ElementRef<HTMLElement> });

  private readonly matches = computed(() =>
    this.data.hasValue() ? this.data.value().matches : [],
  );
  protected readonly fullFit = computed(() =>
    this.matches().filter((match) => match.score === FULL_SCORE),
  );
  protected readonly urgentCount = computed(
    () => this.fullFit().filter((match) => this.daysLeft(match) <= URGENT_DAYS).length,
  );
  protected readonly departments = computed(() =>
    [...new Set(this.matches().map((match) => match.opportunity.department))].sort((a, b) =>
      a.localeCompare(b, 'es'),
    ),
  );

  /** Everything except the day filter, so the skyline keeps its context when a day is selected. */
  protected readonly filtered = computed(() => {
    const words = searchable(this.search()).split(/\s+/).filter(Boolean);
    return this.matches().filter(({ opportunity: bid, score }) => {
      const text = searchable(
        `${bid.title} ${bid.description} ${bid.entity} ${bid.city} ${bid.reference}`,
      );
      return (
        (!this.stage() || bid.stage === this.stage()) &&
        (!this.department() || bid.department === this.department()) &&
        (!this.onlyFullFit() || score === FULL_SCORE) &&
        words.every((word) => text.includes(word))
      );
    });
  });
  protected readonly results = computed(() => {
    const day = this.day();
    return day
      ? this.filtered().filter((match) => colombianDay(match.opportunity.deadline) === day)
      : this.filtered();
  });

  protected readonly visibleCount = linkedSignal({
    source: this.results,
    computation: () => PAGE_SIZE,
  });
  protected readonly selected = linkedSignal<Match[], Match | undefined>({
    source: this.results,
    computation: (results, previous) =>
      previous?.value && results.includes(previous.value) ? previous.value : results[0],
  });

  protected daysLeft(match: Match): number {
    return daysBetween(this.today, colombianDay(match.opportunity.deadline));
  }

  /** On narrow screens the detail sits above the list, so bring it into view. */
  protected select(match: Match): void {
    this.selected.set(match);
    this.detail()?.nativeElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  protected showMore(): void {
    this.visibleCount.update((count) => count + PAGE_SIZE);
  }

  protected clearFilters(): void {
    this.search.set('');
    this.stage.set('');
    this.department.set('');
    this.onlyFullFit.set(true);
    this.day.set(null);
  }
}
