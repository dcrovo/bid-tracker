import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  model,
  viewChildren,
} from '@angular/core';
import { fill, texts } from '../texts';
import { FutureStage, Moment } from './market.model';

const words = texts.mercado;
const STAGES: FutureStage[] = ['open', 'drafts', 'planned'];

/** From the money already spent to the one that is coming, with today in the middle. */
@Component({
  selector: 'app-time-rail',
  template: `
    <div class="rail">
      <button type="button" class="side" [class.on]="isPast()" (click)="moment.set(years()[2])">
        {{ words.pasado }}
      </button>
      <button type="button" class="side" [class.on]="!isPast()" (click)="moment.set(future[0])">
        {{ words.futuro }}
      </button>
      <i class="line"></i>
      <i class="now"></i>
      <span class="today">{{ words.hoy }}</span>
      <i class="dot" [style.left.%]="place()"></i>
      <div class="stops">
        @for (stop of stops(); track stop.name) {
          <button
            type="button"
            #stop
            [attr.aria-pressed]="$index === current()"
            (click)="moment.set(stop.moment)"
          >
            <i></i>{{ stop.name }}
          </button>
        }
      </div>
    </div>
  `,
  styleUrl: './time-rail.css',
})
export class TimeRail {
  readonly moment = model.required<Moment>();
  readonly year = input.required<number>();
  readonly planYear = input.required<number>();

  protected readonly words = words;
  protected readonly isPast = computed(() => this.moment().stage === 'awarded');
  protected readonly years = computed(() =>
    [2, 1, 0].map((ago): Moment => ({ stage: 'awarded', year: this.year() - ago })),
  );
  protected readonly future = STAGES.map((stage): Moment => ({ stage, year: null }));
  protected readonly stops = computed(() => {
    const names = {
      open: words.abiertas,
      drafts: words.borrador,
      planned: fill(words.planeadas, { year: this.planYear() }),
    };
    return [...this.years(), ...this.future].map((moment) => ({
      moment,
      name: moment.stage === 'awarded' ? String(moment.year) : names[moment.stage],
    }));
  });
  protected readonly current = computed(() => {
    const { stage, year } = this.moment();
    return this.stops().findIndex(({ moment }) => moment.stage === stage && moment.year === year);
  });
  private readonly buttons = viewChildren<ElementRef<HTMLElement>>('stop');

  constructor() {
    // On a phone the line is wider than the screen: the chosen stop stays in sight.
    afterRenderEffect(() => {
      const chosen = this.buttons()[this.current()];
      chosen?.nativeElement.scrollIntoView({ inline: 'center', block: 'nearest' });
    });
  }

  protected readonly place = computed(() => ((this.current() + 0.5) / this.stops().length) * 100);
}
