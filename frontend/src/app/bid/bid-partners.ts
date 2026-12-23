import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CompanyStore } from '../company/company.store';
import { Session } from '../session/session';
import { fill, texts } from '../texts';
import { BidStore, Partner } from './bid.store';

const words = texts.requisitos;

/** The consortium for one bid. What everyone brings together is what gets compared. */
@Component({
  selector: 'app-bid-partners',
  imports: [RouterLink],
  template: `
    <div>
      <h2>{{ words.sociosTitulo }}</h2>
      <p class="muted">{{ summary() }}</p>
    </div>
    <ul>
      @for (partner of partners(); track partner.name) {
        <li>
          <b>{{ partner.name }}</b> {{ partner.share }} %
          <button type="button" class="link" (click)="remove(partner.name)">
            {{ words.borrar }}
          </button>
        </li>
      }
    </ul>
    @if (available().length) {
      <form (submit)="$event.preventDefault(); add(name.value, share.value); share.value = ''">
        <label
          >{{ words.socio }}
          <select #name>
            @for (option of available(); track option) {
              <option>{{ option }}</option>
            }
          </select>
        </label>
        <label
          >{{ words.participacion }}
          <input #share type="number" min="1" max="99" step="any" required />
        </label>
        <button type="submit" class="button quiet">{{ words.agregarSocio }}</button>
      </form>
    } @else if (!partners().length) {
      <p>
        <span class="muted">{{ words.sinSociosGuardados }}</span>&ngsp;
        <a routerLink="/empresa" fragment="socios">{{ words.agregarEnEmpresa }}</a>
      </p>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-m) 44px;
      padding: 26px var(--space-xl);
      border-top: 1px solid var(--color-line);
      font-size: var(--text-body);
    }

    h2 {
      font-size: 22px;
      font-weight: 600;
    }

    div {
      flex: 1 1 260px;
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: var(--space-s);
    }

    label {
      flex: 1 1 170px;
    }
  `,
})
export class BidPartners {
  private readonly store = inject(BidStore);
  private readonly company = inject(CompanyStore);
  private readonly session = inject(Session);

  protected readonly words = words;
  protected readonly partners = computed(() => this.store.details()?.consortium.partners ?? []);
  protected readonly available = computed(() => {
    const taken = this.partners().map((partner) => partner.name);
    return this.company
      .partners()
      .map((partner) => partner.name)
      .filter((name) => !taken.includes(name));
  });
  protected readonly summary = computed(() => {
    const partners = this.partners();
    if (!partners.length) return words.sinSocios;
    const share = 100 - partners.reduce((sum, partner) => sum + Number(partner.share), 0);
    return fill(words.sociosTexto, { company: this.session.user()?.companyName ?? '', share });
  });

  protected add(name: string, share: string): void {
    if (Number(share) > 0) this.save([...this.partners(), { name, share }]);
  }

  protected remove(name: string): void {
    this.save(this.partners().filter((partner) => partner.name !== name));
  }

  private save(partners: Partner[]): void {
    void this.store.saveConsortium({ partners });
  }
}
