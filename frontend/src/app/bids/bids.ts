import { HttpClient, httpResource } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { problemOf } from '../problem';
import { refresher } from '../refresh';
import { DashboardData, PursuitChange } from './bid.model';

const REFRESH_MS = 5 * 60_000;

export function bidUrl(id: string): string {
  return `/api/opportunities/${encodeURIComponent(id)}`;
}

/** The open bids that suit the company, and the work on each one. */
@Injectable()
export class Bids {
  private readonly http = inject(HttpClient);
  readonly data = httpResource<DashboardData>(() => '/api/dashboard');
  readonly refresh = refresher(this.data);
  readonly matches = computed(() => (this.data.hasValue() ? this.data.value().matches : []));
  /** Why the last change could not be saved. */
  readonly problem = signal('');

  constructor() {
    const timer = setInterval(() => this.data.reload(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  change(id: string, change: PursuitChange): Promise<boolean> {
    return this.save(this.http.patch(`${bidUrl(id)}/pursuit`, change));
  }

  /** As if nobody had decided about the bid. */
  forget(id: string): Promise<boolean> {
    return this.save(this.http.delete(`${bidUrl(id)}/pursuit`));
  }

  private async save(request: ReturnType<HttpClient['delete']>): Promise<boolean> {
    this.problem.set('');
    try {
      await firstValueFrom(request);
      return true;
    } catch (error) {
      this.problem.set(problemOf(error));
      return false;
    } finally {
      this.refresh();
    }
  }
}
