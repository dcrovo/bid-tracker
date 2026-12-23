import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { problemOf } from '../problem';
import { SavedSearch } from '../search/filters';
import { inMillions } from '../bids/bid-text';
import { Alerts, Session } from '../session/session';
import { texts } from '../texts';

const words = texts.empresa;
const SEARCHES_URL = '/api/session/searches';

/** What each person wants to be told, and how. */
@Component({
  selector: 'app-alerts',
  template: `
    <h2>{{ words.avisos }}</h2>
    @if (session.user(); as user) {
      <form>
        <label
          >{{ words.nivel }}
          <select #level (change)="set({ alertLevel: $any(level.value) })">
            @for (option of levels; track option.value) {
              <option [value]="option.value" [selected]="option.value === user.alertLevel">
                {{ option.name }}
              </option>
            }
          </select>
        </label>
        <label class="toggle"
          >{{ words.avisoVence }}
          <input
            #deadlines
            type="checkbox"
            role="switch"
            [checked]="user.alertsDeadlines"
            (change)="set({ alertsDeadlines: deadlines.checked })"
          />
        </label>
        <label class="toggle"
          >{{ words.porCorreo }}
          <input
            #email
            type="checkbox"
            role="switch"
            [checked]="user.alertsByEmail"
            (change)="set({ alertsByEmail: email.checked })"
          />
        </label>
      </form>
    }
    <p class="muted">{{ words.avisosTexto }}</p>
    <h3>{{ words.busquedasGuardadas }}</h3>
    <ul>
      @for (saved of searches(); track saved.id) {
        <li>
          <span>{{ saved.text }}</span>
          <button type="button" class="link" (click)="forget(saved.id)">{{ words.quitar }}</button>
        </li>
      } @empty {
        <li class="muted">{{ words.sinBusquedas }}</li>
      }
    </ul>
    <p class="problem" role="alert">{{ problem() }}</p>
  `,
  styleUrl: './card.css',
  styles: `
    h3 {
      margin-top: var(--space-m);
      font-size: var(--text-body);
      font-weight: 600;
    }

    .toggle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-m);
      min-height: 52px;
      border-top: 1px solid var(--color-line);
    }

    .toggle input {
      position: relative;
      flex: none;
      width: 52px;
      height: 30px;
      margin: 0;
      border: 1px solid var(--color-text-muted);
      border-radius: 15px;
      appearance: none;
      cursor: pointer;
      transition: background var(--time-touch);
    }

    .toggle input::before {
      position: absolute;
      top: 4px;
      left: 4px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: var(--color-text-muted);
      content: '';
      transition:
        translate var(--time-touch) var(--ease-arrive),
        background var(--time-touch);
    }

    .toggle input:checked {
      border-color: var(--color-bronze);
      background: var(--color-bronze);
    }

    .toggle input:checked::before {
      background: var(--color-ink);
      translate: 22px 0;
    }
  `,
})
export class AlertSettings {
  private readonly http = inject(HttpClient);
  protected readonly session = inject(Session);
  private readonly saved = httpResource<SavedSearch[]>(() => SEARCHES_URL);

  protected readonly words = words;
  protected readonly problem = signal('');
  protected readonly levels = [
    { value: 'full_fit', name: words.nivelTodo },
    { value: 'sector', name: words.nivelSector },
    { value: 'none', name: words.nivelNada },
  ];
  protected readonly searches = computed(() =>
    (this.saved.hasValue() ? this.saved.value() : []).map(({ id, search }) => ({
      id,
      text: describe(search),
    })),
  );

  protected set(change: Partial<Alerts>): void {
    const user = this.session.user();
    if (!user) return;
    const { alertLevel, alertsDeadlines, alertsByEmail } = user;
    void this.attempt(() =>
      this.session.chooseAlerts({ alertLevel, alertsDeadlines, alertsByEmail, ...change }),
    );
  }

  protected forget(id: number): void {
    void this.attempt(async () => {
      await firstValueFrom(this.http.delete(`${SEARCHES_URL}/${id}`));
      this.saved.reload();
    });
  }

  private async attempt(work: () => Promise<void>): Promise<void> {
    this.problem.set('');
    try {
      await work();
    } catch (error) {
      this.problem.set(problemOf(error));
    }
  }
}

function describe(search: SavedSearch['search']): string {
  const phases: Record<string, string> = {
    open: texts.buscar.estadoAbiertas,
    draft: texts.buscar.estadoBorrador,
  };
  return [
    search.words && `“${search.words}”`,
    phases[search.phase] ?? texts.buscar.estadoTodas,
    search.department || texts.buscar.zonas,
    search.maxValue && `${texts.buscar.deHasta} ${inMillions(Number(search.maxValue))}`,
  ]
    .filter(Boolean)
    .join(', ');
}
