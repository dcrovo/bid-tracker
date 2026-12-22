import { Component } from '@angular/core';
import { texts } from '../texts';

/** Stands in for a screen of the approved design that is not built yet. */
@Component({
  selector: 'app-pending',
  template: `<p class="muted">{{ text }}</p>`,
  styles: `
    p {
      padding: var(--space-l) var(--space-xl);
      font-size: var(--text-lead);
    }
  `,
})
export class Pending {
  protected readonly text = texts.comun.enConstruccion;
}
