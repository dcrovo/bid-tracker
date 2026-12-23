import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { inMillions } from '../bids/bid-text';
import { longDayOf } from '../bids/dates';
import { fill, texts } from '../texts';
import { EMPTY_PROFILE, OngoingWork } from './company.model';
import { CompanyStore } from './company.store';

const words = texts.empresa;

/** The works in progress, which take part of the residual capacity. */
@Component({
  selector: 'app-works',
  template: `
    <h2>{{ words.obras }}</h2>
    <ul>
      @for (work of works(); track $index) {
        <li>
          <div>
            <b>{{ work.client }}</b>
            <p>{{ work.text }}</p>
          </div>
          <button type="button" class="link" (click)="remove($index)">{{ words.quitar }}</button>
        </li>
      } @empty {
        <li class="muted">{{ words.sinObras }}</li>
      }
      @if (works().length && capacity.hasValue()) {
        <li>
          <span>{{ words.saldo }}</span><b>{{ balance() }}</b>
        </li>
      }
    </ul>
    <p class="muted">{{ note() }}</p>
    @if (isAdding()) {
      <form (submit)="add($event)">
        <label>{{ words.entidad }} <input name="client" required /></label>
        <label>{{ words.objeto }} <input name="description" required /></label>
        <label>{{ words.valor }} <input name="value" type="number" min="1" required /></label>
        <label>{{ words.inicio }} <input name="startsOn" type="date" required /></label>
        <label>{{ words.fin }} <input name="endsOn" type="date" required /></label>
        <label
          >{{ words.participacion }}
          <input name="share" type="number" min="1" max="100" step="any" value="100" required />
        </label>
        <div class="actions">
          <button type="submit" class="button">{{ words.guardar }}</button>
          <button type="button" class="link" (click)="isAdding.set(false)">
            {{ words.cancelar }}
          </button>
        </div>
      </form>
    } @else {
      <button type="button" class="button quiet" (click)="isAdding.set(true)">
        {{ words.agregarObra }}
      </button>
    }
  `,
  styleUrl: './card.css',
})
export class Works {
  private readonly company = inject(CompanyStore);
  protected readonly words = words;
  protected readonly isAdding = signal(false);

  private readonly profile = computed(() => this.company.profile() ?? EMPTY_PROFILE);
  /** Asked again whenever the profile changes. */
  protected readonly capacity = httpResource<{ balance: string; isComplete: boolean }>(() =>
    this.company.profile() ? '/api/company/capacity' : undefined,
  );
  protected readonly works = computed(() =>
    this.profile().works.map((work) => ({
      client: work.client,
      text: `${work.description}. ${fill(words.obraHasta, {
        value: inMillions(Number(work.value)),
        date: longDayOf(work.endsOn),
      })}`,
    })),
  );
  protected readonly balance = computed(() =>
    this.capacity.hasValue() ? inMillions(Number(this.capacity.value().balance)) : '',
  );
  protected readonly note = computed(() =>
    this.capacity.hasValue() && !this.capacity.value().isComplete
      ? words.faltanDatosCapacidad
      : words.capacidadPorObra,
  );

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.target as HTMLFormElement);
    const work = Object.fromEntries(data) as unknown as OngoingWork;
    if (await this.save([...this.profile().works, work])) this.isAdding.set(false);
  }

  protected remove(position: number): void {
    void this.save(this.profile().works.filter((_, index) => index !== position));
  }

  private async save(works: OngoingWork[]): Promise<boolean> {
    const isSaved = await this.company.saveProfile({ ...this.profile(), works });
    if (isSaved) this.capacity.reload();
    return isSaved;
  }
}
