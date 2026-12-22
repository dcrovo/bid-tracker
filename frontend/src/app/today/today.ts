import { Component, computed, inject } from '@angular/core';
import { Bids } from '../bids/bids';
import { dayOf, placeOf } from '../bids/bid-text';
import { Pending } from '../ui/pending';
import { fill, texts } from '../texts';
import { Orbit } from './orbit';
import { candidates, choose } from './selection';
import { ViewSwitch } from './view-switch';

/** The entry point: what the company has to decide and prepare, seen in four ways. */
@Component({
  selector: 'app-today',
  imports: [Orbit, Pending, ViewSwitch],
  templateUrl: './today.html',
  styleUrl: './today.css',
})
export class Today {
  protected readonly texts = texts;
  protected readonly bids = inject(Bids);

  /** Read again with every refresh of the bids. */
  protected readonly now = computed(() => {
    this.bids.data.value();
    return new Date();
  });
  private readonly candidates = computed(() => candidates(this.bids.matches(), this.now()));
  protected readonly shown = computed(() => choose(this.candidates(), this.now()));

  protected readonly next = computed(() => {
    const [first] = this.candidates();
    return first
      ? fill(texts.hoy.proxima, {
          name: placeOf(first.opportunity),
          date: dayOf(first.opportunity.deadline),
        })
      : texts.hoy.vacio;
  });
  protected readonly rest = computed(() =>
    this.shown().length < this.candidates().length
      ? fill(texts.orbita.resto, { shown: this.shown().length, total: this.candidates().length })
      : '',
  );
}
