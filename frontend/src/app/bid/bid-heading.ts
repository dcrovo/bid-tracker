import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { entityName, modalityOf, pesos, shortNameOf, workOf } from '../bids/bid-text';
import { BidState, OfferItem } from '../bids/bid.model';
import { itemsOf, missingItems } from '../bids/tasks';
import { counted, fill, texts } from '../texts';
import { BidStore } from './bid.store';

export const ITEM_NAMES: Record<OfferItem, string> = {
  letter: texts.documentos.carta,
  consortium: texts.documentos.consorcio,
  incorporation: texts.documentos.existencia,
  rup: texts.documentos.rup,
  guarantee: texts.documentos.garantia,
  social_security: texts.documentos.seguridad,
  experience: texts.documentos.experiencia,
  residual_capacity: texts.documentos.capacidad,
  team: texts.documentos.equipo,
  quality: texts.documentos.calidad,
  national_industry: texts.documentos.industria,
  price: texts.documentos.economica,
};

/** Which bid it is, how much of the offer is ready, and the two halves of preparing it. */
@Component({
  selector: 'app-bid-heading',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <div>
      <h1>{{ title() }}</h1>
      <p>{{ work() }}</p>
      <p class="muted">{{ subtitle() }}</p>
      <p class="muted">{{ progress() }}</p>
    </div>
    <nav>
      @for (tab of tabs; track tab.path) {
        <a
          [routerLink]="['/licitacion', store.id(), tab.path]"
          routerLinkActive="current"
          ariaCurrentWhenActive="page"
          >{{ tab.name }}</a
        >
      }
    </nav>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-m);
      padding: 30px var(--space-xl) 24px;
    }

    div {
      flex: 1 1 440px;
      max-width: 900px;
    }

    h1 {
      font-size: 31px;
      letter-spacing: -0.5px;
      line-height: 1.17;
    }

    p {
      margin-top: 6px;
      font-size: var(--text-body);
    }

    nav {
      display: flex;
      padding: 4px;
      border-radius: var(--pill);
      background: var(--color-surface);
    }

    a {
      display: flex;
      align-items: center;
      min-height: var(--control-height);
      padding: 0 24px;
      border-radius: var(--pill);
      color: var(--color-text);
      font-size: var(--text-body);
      font-weight: 600;
      text-decoration: none;
    }

    .current {
      background: var(--color-paper);
      color: var(--color-ink);
    }
  `,
})
export class BidHeading {
  protected readonly store = inject(BidStore);
  protected readonly tabs = [
    { path: 'requisitos', name: texts.requisitos.pestana },
    { path: 'documentos', name: texts.requisitos.pestanaDocumentos },
  ];
  private readonly bid = computed(() => this.store.bid() as BidState);
  protected readonly title = computed(() => shortNameOf(this.bid().opportunity));
  protected readonly work = computed(() => workOf(this.bid().opportunity));
  protected readonly subtitle = computed(() => {
    const { opportunity } = this.bid();
    return [
      `${entityName(opportunity.entity)}, ${opportunity.department}`,
      `${modalityOf(opportunity)}, ${opportunity.reference}`,
      pesos(opportunity.estimatedValue),
    ].join('. ');
  });
  protected readonly progress = computed(() => {
    const total = itemsOf(this.bid()).length;
    const ready = total - missingItems(this.bid()).length;
    return ready === total
      ? fill(texts.documentos.resumenListos, { total })
      : counted(texts.documentos.pendientes, ready, { total });
  });
}
