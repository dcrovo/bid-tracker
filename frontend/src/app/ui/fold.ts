import { Signal, linkedSignal } from '@angular/core';
import { isNarrowScreen } from './narrow';

/** On a phone the detail of a row opens right under it, one at a time, and a second touch closes it. */
export class Fold {
  readonly isNarrow = isNarrowScreen();
  readonly isFolded = linkedSignal(() => this.isNarrow() && !this.startsOpen?.());

  constructor(private readonly startsOpen?: Signal<boolean>) {}

  touch(row: HTMLElement, isOpenRow: boolean): void {
    if (!this.isNarrow()) return;
    this.isFolded.set(isOpenRow && !this.isFolded());
    // What was open above is gone by then, so the row is where it will stay.
    if (!this.isFolded()) setTimeout(() => row.scrollIntoView({ behavior: 'smooth' }));
  }
}
