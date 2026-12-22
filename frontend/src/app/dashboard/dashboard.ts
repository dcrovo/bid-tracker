import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { BidDetail } from './bid-detail';
import { readable, searchable } from './bid-text';
import { colombianDay, daysBetween } from './colombian-day';
import { DashboardData, Decision, FULL_SCORE, Match, STAGE_LABELS, Stage } from './dashboard.model';
import { SettingsDialog } from '../settings/settings-dialog';
import { Skyline } from './skyline';

type Scope = 'full' | 'sector' | 'interested' | 'discarded';

const URGENT_DAYS = 3;

@Component({
  selector: 'app-dashboard',
  imports: [BidDetail, CurrencyPipe, DatePipe, DecimalPipe, SettingsDialog, Skyline],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
  host: {
    '(document:keydown.m)': "decideByKey('interested', $event)",
    '(document:keydown.x)': "decideByKey('discarded', $event)",
  },
})
export class Dashboard {
  protected readonly stageLabels = STAGE_LABELS;
  protected readonly stages = Object.keys(STAGE_LABELS) as Stage[];
  protected readonly urgentDays = URGENT_DAYS;
  protected readonly fullScore = FULL_SCORE;
  protected readonly readable = readable;
  protected readonly scopes: { id: Scope; label: string }[] = [
    { id: 'full', label: 'cumplen todo lo que buscamos' },
    { id: 'sector', label: 'son de nuestro sector' },
    { id: 'interested', label: 'nos interesan' },
    { id: 'discarded', label: 'descartamos' },
  ];

  private readonly injector = inject(Injector);
  private readonly http = inject(HttpClient);
  protected readonly data = httpResource<DashboardData>(() => '/api/dashboard');
  protected readonly today = colombianDay(new Date());

  protected readonly search = signal('');
  protected readonly stage = signal<Stage | ''>('');
  protected readonly department = signal('');
  protected readonly scope = signal<Scope>('full');

  private readonly detail = viewChild(BidDetail, { read: ElementRef<HTMLElement> });

  /** In closing order, which is how both the skyline and the list read. */
  private readonly matches = computed(() =>
    this.data.hasValue()
      ? this.data
          .value()
          .matches.toSorted(
            (a, b) => Date.parse(a.opportunity.deadline) - Date.parse(b.opportunity.deadline),
          )
      : [],
  );
  protected readonly departments = computed(() =>
    [...new Set(this.matches().map((match) => match.opportunity.department))].sort((a, b) =>
      a.localeCompare(b, 'es'),
    ),
  );

  protected readonly results = computed(() => {
    const words = searchable(this.search()).split(/\s+/).filter(Boolean);
    return this.matches().filter((match) => {
      const bid = match.opportunity;
      const text = searchable(
        `${bid.title} ${bid.description} ${bid.entity} ${bid.city} ${bid.reference}`,
      );
      return (
        (!this.stage() || bid.stage === this.stage()) &&
        (!this.department() || bid.department === this.department()) &&
        this.isInScope(match) &&
        words.every((word) => text.includes(word))
      );
    });
  });
  protected readonly days = computed(() =>
    [...Map.groupBy(this.results(), (match) => colombianDay(match.opportunity.deadline))].map(
      ([date, matches]) => ({ date, matches, left: daysBetween(this.today, date) }),
    ),
  );
  protected readonly urgentCount = computed(() =>
    this.days()
      .filter((day) => day.left <= URGENT_DAYS)
      .reduce((count, day) => count + day.matches.length, 0),
  );
  protected readonly limitedCount = computed(
    () => this.results().filter((match) => match.opportunity.isLimitedToRegistered).length,
  );
  protected readonly newCount = computed(
    () => this.results().filter((match) => match.isNew).length,
  );

  protected readonly selected = linkedSignal<Match[], Match | undefined>({
    source: this.results,
    computation: (results, previous) =>
      previous?.value && results.includes(previous.value) ? previous.value : results[0],
  });

  private isInScope({ decision, score }: Match): boolean {
    const scope = this.scope();
    if (scope === 'interested' || scope === 'discarded') return decision === scope;
    return decision !== 'discarded' && (scope === 'sector' || score === FULL_SCORE);
  }

  /** Open a bid in its place in the list and bring it into view. */
  protected select(match: Match | undefined): void {
    this.selected.set(match);
    afterNextRender(
      { read: () => this.detail()?.nativeElement.scrollIntoView({ block: 'nearest' }) },
      { injector: this.injector },
    );
  }

  /** Record a decision, or undo it when repeated, and move on to the next bid. */
  protected decide(match: Match, choice: Decision): void {
    const decision = match.decision === choice ? null : choice;
    const results = this.results();
    const next = results[results.indexOf(match) + 1] ?? results.at(-2);
    const updated = { ...match, decision };

    this.data.update(
      (data) =>
        data && { ...data, matches: data.matches.map((item) => (item === match ? updated : item)) },
    );
    this.select(decision && next ? next : updated);
    this.http
      .put(`/api/opportunities/${encodeURIComponent(match.opportunity.id)}/decision`, { decision })
      .subscribe({ error: () => this.data.reload() });
  }

  protected decideByKey(choice: Decision, event: Event): void {
    const { ctrlKey, metaKey } = event as KeyboardEvent;
    const isElsewhere = (event.target as Element).closest('input, select, dialog');
    const match = this.selected();
    if (match && !isElsewhere && !ctrlKey && !metaKey) this.decide(match, choice);
  }

  protected clearFilters(): void {
    this.search.set('');
    this.stage.set('');
    this.department.set('');
    this.scope.set('full');
  }
}
