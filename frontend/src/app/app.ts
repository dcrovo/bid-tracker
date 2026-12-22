import { Component } from '@angular/core';
import { Dashboard } from './dashboard/dashboard';

@Component({
  selector: 'app-root',
  imports: [Dashboard],
  template: `
    <header>
      <img src="logo.svg" alt="IO Bid" />
      <span>Camod</span>
    </header>
    <main><app-dashboard /></main>
  `,
  styles: `
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1rem clamp(1rem, 4vw, 3rem);
      border-bottom: 1px solid var(--color-line);
    }
    img {
      height: 2.75rem;
    }
    span {
      color: var(--color-text-muted);
    }
    main {
      max-width: 90rem;
      margin: auto;
      padding: 2rem clamp(1rem, 4vw, 3rem) 4rem;
    }
  `,
})
export class App {}
