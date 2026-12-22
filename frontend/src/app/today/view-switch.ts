import { Component, computed, signal } from '@angular/core';
import { texts } from '../texts';

const VIEWS = [
  { id: 'orbita', icon: 'M12 3.5a8.5 8.5 0 1 0 8.5 8.5M18 4v4M16 6h4' },
  { id: 'agenda', icon: 'M4 6h16M4 12h16M4 18h16' },
  { id: 'programa', icon: 'M4 6h9M8 12h12M6 18h8' },
  { id: 'etapas', icon: 'M4 4v16M12 4v11M20 4v7' },
] as const;

/** The four ways to see the day, with a pill that slides to the chosen one. */
@Component({
  selector: 'app-view-switch',
  template: `
    <div role="group" [attr.aria-label]="texts.vistas">
      <i [style.left.%]="position()"></i>
      @for (option of options; track option.id) {
        <button
          type="button"
          [attr.aria-pressed]="view() === option.id"
          (click)="view.set(option.id)"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path [attr.d]="option.icon" />
          </svg>
          {{ texts[option.id] }}
        </button>
      }
    </div>
  `,
  styleUrl: './view-switch.css',
})
export class ViewSwitch {
  protected readonly texts = texts.hoy;
  protected readonly options = VIEWS;
  readonly view = signal<(typeof VIEWS)[number]['id']>('orbita');
  protected readonly position = computed(
    () => (VIEWS.findIndex(({ id }) => id === this.view()) * 100) / VIEWS.length,
  );
}
