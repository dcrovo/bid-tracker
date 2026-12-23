import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { problemOf } from '../problem';
import { Session } from '../session/session';
import { fill, texts } from '../texts';

interface Colleague {
  id: number;
  email: string;
  isAdmin: boolean;
  hasJoined: boolean;
}

const words = texts.empresa;
const PEOPLE_URL = '/api/company/people';

/** Who works in this company, and the invitations. */
@Component({
  selector: 'app-people',
  template: `
    <h2>{{ words.equipo }}</h2>
    <ul>
      @for (person of people(); track person.id) {
        <li>
          <div>
            <b>{{ person.email }}</b>
            <p>
              {{
                !person.hasJoined
                  ? words.pendienteInvitacion
                  : person.isAdmin
                    ? words.rolAdmin
                    : words.miembro
              }}
            </p>
          </div>
          @if (isAdmin() && person.id !== session.user()?.id) {
            <button type="button" class="link" (click)="remove(person.id)">
              {{ removing() === person.id ? words.confirmarQuitar : words.quitar }}
            </button>
          }
        </li>
      }
    </ul>
    @if (isAdmin()) {
      <form (submit)="$event.preventDefault(); invite(email.value); email.value = ''">
        <label
          >{{ words.invitarCorreo }}
          <input #email type="email" required placeholder="nombre@empresa.co" />
        </label>
        <button type="submit" class="button quiet">{{ words.invitar }}</button>
      </form>
    } @else {
      <p class="muted">{{ words.soloAdmin }}</p>
    }
    <p aria-live="polite">{{ message() }}</p>
    @if (link(); as link) {
      <p class="secret">{{ link }}</p>
      <button type="button" class="button quiet" (click)="copy(link)">{{ words.copiar }}</button>
    }
    <p class="problem" role="alert">{{ problem() }}</p>
  `,
  styleUrl: './card.css',
  styles: `
    .secret {
      margin-top: var(--space-xs);
      font-size: var(--text-small);
      overflow-wrap: anywhere;
    }
  `,
})
export class People {
  private readonly http = inject(HttpClient);
  protected readonly session = inject(Session);
  private readonly data = httpResource<Colleague[]>(() => PEOPLE_URL);

  protected readonly words = words;
  protected readonly people = computed(() => (this.data.hasValue() ? this.data.value() : []));
  protected readonly isAdmin = computed(() => !!this.session.user()?.isAdmin);
  protected readonly removing = signal<number | null>(null);
  protected readonly message = signal('');
  protected readonly link = signal('');
  protected readonly problem = signal('');

  protected async invite(email: string): Promise<void> {
    const sent = await this.send(
      this.http.post<{ link: string | null }>(PEOPLE_URL, { email: email.trim() }),
    );
    if (!sent) return;
    this.link.set(sent.link ?? '');
    this.message.set(fill(sent.link ? words.invitacionEnlace : words.invitacionEnviada, { email }));
  }

  /** The first press asks, the second removes. */
  protected async remove(id: number): Promise<void> {
    if (this.removing() !== id) {
      this.removing.set(id);
      return;
    }
    this.removing.set(null);
    await this.send(this.http.delete(`${PEOPLE_URL}/${id}`));
  }

  protected async copy(link: string): Promise<void> {
    await navigator.clipboard.writeText(link);
    this.message.set(words.copiado);
  }

  private async send<Answer>(request: Observable<Answer>): Promise<Answer | null> {
    this.message.set('');
    this.link.set('');
    this.problem.set('');
    try {
      return await firstValueFrom(request);
    } catch (error) {
      this.problem.set(problemOf(error));
      return null;
    } finally {
      this.data.reload();
    }
  }
}
