import { HttpClient, httpResource } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject } from '@angular/core';
import { DashboardData, Decision, Match } from './bid.model';

const REFRESH_MS = 5 * 60_000;

/** The open bids that suit the company, and what it decided about each. */
@Injectable()
export class Bids {
  private readonly http = inject(HttpClient);
  readonly data = httpResource<DashboardData>(() => '/api/dashboard');
  readonly matches = computed(() => (this.data.hasValue() ? this.data.value().matches : []));

  constructor() {
    const timer = setInterval(() => this.data.reload(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Show the decision at once, and go back to what the server has if it cannot be saved. */
  decide(bid: Match, decision: Decision | null): void {
    const id = bid.opportunity.id;
    this.data.update(
      (data) =>
        data && {
          ...data,
          matches: data.matches.map((match) =>
            match.opportunity.id === id ? { ...match, decision } : match,
          ),
        },
    );
    this.http
      .put(`/api/opportunities/${encodeURIComponent(id)}/decision`, { decision })
      .subscribe({ error: () => this.data.reload() });
  }
}
