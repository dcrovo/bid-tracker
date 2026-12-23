import { Component, computed, input, output } from '@angular/core';
import { texts } from '../texts';
import { shade } from './market.model';
import regions from './regions.json';

const words = texts.mercado;

/** The map only repeats what the list of regions offers, so it is hidden from screen readers. */
@Component({
  selector: 'app-region-map',
  template: `
    <svg viewBox="0 0 580 780" aria-hidden="true">
      @for (region of shapes(); track region.name) {
        <path
          class="region"
          [attr.d]="region.shape"
          [style.fill]="region.fill"
          (click)="chosen.emit(region.name === selected() ? '' : region.name)"
        >
          <title>{{ region.title }}</title>
        </path>
      }
      @if (outline(); as outline) {
        <path class="outline" [attr.d]="outline" />
      }
    </svg>
    <p class="legend">
      {{ words.menos }}
      <span aria-hidden="true">
        @for (color of scale; track color) {
          <i [style.background]="color"></i>
        }
      </span>
      {{ words.mas }}
    </p>
  `,
  styles: `
    svg {
      display: block;
      width: 100%;
      max-height: 600px;
    }

    .region {
      stroke: var(--color-background);
      stroke-width: 1.5;
      cursor: pointer;
      transition: fill 0.7s;
    }

    .region:hover {
      stroke: var(--color-text);
    }

    .outline {
      fill: none;
      stroke: var(--color-text);
      stroke-linejoin: round;
      stroke-width: 4;
      pointer-events: none;
    }

    .legend {
      display: flex;
      align-items: center;
      gap: var(--space-s);
      margin-top: 14px;
      font-size: 16px;
    }

    .legend span {
      display: flex;
      flex: 1;
      height: 16px;
    }

    .legend i {
      flex: 1;
    }
  `,
})
export class RegionMap {
  /** The money of each region, with the text that shows it. */
  readonly amounts = input.required<Map<string, { value: number; text: string }>>();
  readonly selected = input.required<string>();
  readonly chosen = output<string>();

  protected readonly words = words;
  protected readonly scale = [0, 0.03, 0.19, 0.5, 1].map((share) => shade(share, 1));
  protected readonly shapes = computed(() => {
    const amounts = this.amounts();
    const most = Math.max(...[...amounts.values()].map((amount) => amount.value), 0);
    return Object.entries(regions).map(([name, shape]) => ({
      name,
      shape,
      fill: shade(amounts.get(name)?.value ?? 0, most),
      title: `${name}: ${amounts.get(name)?.text ?? words.sinObras}`,
    }));
  });
  protected readonly outline = computed(() => (regions as Record<string, string>)[this.selected()]);
}
