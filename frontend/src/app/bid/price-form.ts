import { Component, computed, inject, linkedSignal } from '@angular/core';
import { pesos } from '../bids/bid-text';
import { Price } from '../bids/bid.model';
import { Session } from '../session/session';
import { fill, texts } from '../texts';
import { BidStore } from './bid.store';
import { costFor, totalOf } from './price';

const words = texts.documentos;
/** Where an estimate starts before the company writes its own rates. */
const USUAL = { administration: '22', contingencies: '3', profit: '5' };
const START = 0.95;
/** The budget sits at this percentage of the bar, so going over it can be seen. */
const BUDGET_AT = 90;

/** The price from its parts, against the budget it may not go over. */
@Component({
  selector: 'app-price-form',
  template: `
    <p class="help">{{ words.apu2 }}</p>
    <p class="total" aria-live="polite">{{ pesos(total()) }}</p>
    @if (budget(); as budget) {
      <div class="bar">
        <i [class]="isOver() ? 'not_met' : 'met'" [style.width.%]="width()"></i>
        <i class="tick"></i>
        <span class="muted">{{ words.oficial.replace('{value}', pesos(budget)) }}</span>
      </div>
      <p [class]="isOver() ? 'message not_met' : 'message met'">{{ message() }}</p>
    } @else {
      <p class="message unknown">{{ words.faltaPresupuesto }}</p>
    }
    <div class="line">
      <label for="cost">{{ words.costo }}</label>
      <input
        #cost
        id="cost"
        type="number"
        min="0"
        step="any"
        [value]="price().directCost"
        (input)="set({ directCost: cost.value || '0' })"
      />
      <span>{{ pesos(+price().directCost) }}</span>
    </div>
    @for (rate of rates; track rate.key) {
      <div class="line">
        <label [for]="rate.key">{{ rate.name }}</label>
        <input
          #slider
          type="range"
          step="0.5"
          min="0"
          [id]="rate.key"
          [max]="rate.max"
          [value]="price()[rate.key]"
          (input)="setRate(rate.key, slider.value)"
        />
        <span>{{ percentage(rate.key) }}</span>
      </div>
    }
    <div class="actions">
      <button
        type="button"
        class="button"
        [disabled]="isOver() || price().isApproved || !isAdmin() || store.isSaving()"
        (click)="save(true)"
      >
        {{ price().isApproved ? words.precioAprobado : isOver() ? words.bajar : words.aprobar }}
      </button>
      @if (!price().isApproved) {
        <button type="button" class="button quiet" (click)="save(false)">
          {{ words.guardarPrecio }}
        </button>
      }
      @if (!isAdmin()) {
        <span class="muted">{{ words.soloAdmin }}</span>
      }
    </div>
  `,
  styleUrl: './price-form.css',
})
export class PriceForm {
  protected readonly store = inject(BidStore);
  private readonly session = inject(Session);

  protected readonly words = words;
  protected readonly pesos = pesos;
  protected readonly isAdmin = computed(() => !!this.session.user()?.isAdmin);
  protected readonly rates = [
    { key: 'administration' as const, name: words.administracion, max: 40 },
    { key: 'contingencies' as const, name: words.imprevistos, max: 10 },
    { key: 'profit' as const, name: words.utilidad, max: 15 },
  ];

  protected readonly budget = computed(() => this.store.bid()?.opportunity.estimatedValue ?? null);
  protected readonly price = linkedSignal<Price>(
    () =>
      this.store.bid()?.pursuit?.price ?? {
        ...USUAL,
        directCost: String(costFor((this.budget() ?? 0) * START, USUAL)),
        isApproved: false,
      },
  );
  protected readonly total = computed(() => totalOf(this.price()));
  protected readonly isOver = computed(() => this.total() > (this.budget() ?? Infinity));
  protected readonly width = computed(() =>
    Math.min((this.total() / (this.budget() ?? 1)) * BUDGET_AT, 100),
  );
  protected readonly message = computed(() => {
    const budget = this.budget() ?? 0;
    if (this.isOver()) return fill(words.supera, { value: pesos(this.total() - budget) });
    const percent = (100 - (this.total() / budget) * 100).toLocaleString('es-CO', {
      maximumFractionDigits: 1,
    });
    return fill(words.debajo, { percent });
  });

  protected percentage(key: keyof typeof USUAL): string {
    const count = Number(this.price()[key]).toLocaleString('es-CO');
    return key === 'profit' ? fill(words.masIva, { count }) : `${count} %`;
  }

  /** A change always asks for approval again. */
  protected set(change: Partial<Price>): void {
    this.price.update((price) => ({ ...price, ...change, isApproved: false }));
  }

  protected setRate(key: keyof typeof USUAL, value: string): void {
    this.set({ [key]: value });
  }

  protected save(isApproved: boolean): void {
    void this.store.change({ price: { ...this.price(), isApproved } });
  }
}
