import { Component } from '@angular/core';
import { BRAND } from './brand';
import { Dashboard } from './dashboard/dashboard';

@Component({
  selector: 'app-root',
  imports: [Dashboard],
  template: `
    <header>
      @if (brand.logo; as logo) {
        <img [src]="logo" [alt]="brand.name" />
      } @else {
        <strong>{{ brand.name }}</strong>
      }
      <span>{{ brand.company }}</span>
    </header>
    <main><app-dashboard /></main>
  `,
  styles: `
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1rem clamp(1rem, 4vw, 3rem);
      border-bottom: 1px solid var(--line);
    }
    img {
      height: 2rem;
    }
    strong {
      color: var(--bronze);
      font-size: 1.15rem;
      font-weight: 700;
    }
    span {
      color: var(--text-muted);
    }
    main {
      max-width: 90rem;
      margin: auto;
      padding: 2rem clamp(1rem, 4vw, 3rem) 4rem;
    }
  `,
})
export class App {
  protected readonly brand = BRAND;
}
