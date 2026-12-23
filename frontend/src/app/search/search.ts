import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { briefly, millions, pesos, placeOf } from '../bids/bid-text';
import { isInProgress } from '../bids/bid.model';
import { Bids } from '../bids/bids';
import { shortMomentOf } from '../bids/dates';
import { problemOf } from '../problem';
import { counted, fill, texts } from '../texts';
import { Filters, SavedSearch, isSame, matches } from './filters';

const PAGE = 40;
const MILLION = 1_000_000;
const LIMITS = [500, 1000, 2600, 10_000];
const SEARCHES_URL = '/api/session/searches';
const words = texts.buscar;

/** Every open bid of the company's sector, found with a sentence. */
@Component({
  selector: 'app-search',
  imports: [RouterLink],
  templateUrl: './search.html',
  styleUrl: './search.css',
})
export class Search {
  private readonly http = inject(HttpClient);
  protected readonly bids = inject(Bids);
  private readonly settings = httpResource<{ departments: string[] }>(() => '/api/settings');
  private readonly saved = httpResource<SavedSearch[]>(() => SEARCHES_URL);

  protected readonly texts = texts;
  protected readonly words = words;
  protected readonly filters = signal<Filters>({
    phase: 'any',
    department: '',
    maxValue: null,
    words: '',
    onlyPreferred: true,
  });
  protected readonly problem = signal('');

  protected readonly phases = [
    { value: 'any', name: words.estadoTodas },
    { value: 'open', name: words.estadoAbiertas },
    { value: 'draft', name: words.estadoBorrador },
  ];
  protected readonly limits = LIMITS.map((amount) => ({
    value: amount * MILLION,
    name: fill(words.hasta, { amount: millions(amount * MILLION) }),
  }));
  private readonly places = computed(() =>
    this.settings.hasValue() ? this.settings.value().departments : [],
  );
  protected readonly everywhere = computed(() =>
    this.places().length ? words.zonas : words.todoElPais,
  );
  protected readonly departments = computed(() =>
    [...new Set(this.bids.matches().map((bid) => bid.opportunity.department))].sort((a, b) =>
      a.localeCompare(b, 'es'),
    ),
  );

  private readonly found = computed(() => {
    const filters = this.filters();
    return this.bids
      .matches()
      .filter(
        (bid) =>
          Date.parse(bid.opportunity.deadline) > Date.now() && matches(bid, filters, this.places()),
      )
      .sort((a, b) => Date.parse(a.opportunity.deadline) - Date.parse(b.opportunity.deadline));
  });
  protected readonly count = computed(() => counted(words.cuenta, this.found().length));
  private readonly visible = linkedSignal({ source: this.filters, computation: () => PAGE });
  protected readonly rows = computed(() =>
    this.found()
      .slice(0, this.visible())
      .map((bid) => ({
        id: bid.opportunity.id,
        work: briefly(bid.opportunity, 110),
        place: placeOf(bid.opportunity),
        department: bid.opportunity.department,
        value: pesos(bid.opportunity.estimatedValue),
        date: shortMomentOf(bid.opportunity.deadline),
        dateKind: bid.opportunity.stage === 'draft' ? words.observaciones : words.cierre,
        bidders: bid.usualBidders?.usual ?? words.sinDato,
        isInProgress: isInProgress(bid),
      })),
  );
  protected readonly more = computed(() => {
    const left = this.found().length - this.visible();
    return left > 0 ? counted(words.verMas, Math.min(left, PAGE)) : '';
  });

  protected readonly alert = computed(() =>
    this.saved.hasValue()
      ? this.saved.value().find(({ search }) => isSame(search, this.filters()))
      : undefined,
  );

  protected set(change: Partial<Filters>): void {
    this.filters.update((filters) => ({ ...filters, ...change }));
  }

  protected showMore(): void {
    this.visible.update((count) => count + PAGE);
  }

  protected async toggleAlert(): Promise<void> {
    const alert = this.alert();
    this.problem.set('');
    try {
      await firstValueFrom(
        alert
          ? this.http.delete(`${SEARCHES_URL}/${alert.id}`)
          : this.http.post(SEARCHES_URL, this.filters()),
      );
      this.saved.reload();
    } catch (error) {
      this.problem.set(problemOf(error));
    }
  }
}
