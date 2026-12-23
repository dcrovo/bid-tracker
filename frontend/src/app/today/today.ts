import { Component, computed, inject } from '@angular/core';
import { shortNameOf } from '../bids/bid-text';
import { Bids } from '../bids/bids';
import { dateOf, deadlineOf } from '../bids/dates';
import { counted, fill, texts } from '../texts';
import { isNarrowScreen } from '../ui/narrow';
import { Agenda, TaskDone } from './agenda';
import { Orbit } from './orbit';
import { OrbitList } from './orbit-list';
import { Schedule } from './schedule';
import { candidates, choose } from './selection';
import { StageChange, Stages } from './stages';
import { ViewSwitch } from './view-switch';

/** The entry point: what the company has to decide and prepare, seen in four ways. */
@Component({
  selector: 'app-today',
  imports: [Agenda, Orbit, OrbitList, Schedule, Stages, ViewSwitch],
  templateUrl: './today.html',
  styleUrl: './today.css',
})
export class Today {
  protected readonly texts = texts;
  protected readonly bids = inject(Bids);
  protected readonly isNarrow = isNarrowScreen();

  /** Read again with every refresh of the bids. */
  protected readonly now = computed(() => {
    this.bids.data.value();
    return new Date();
  });
  protected readonly date = computed(() => dateOf(this.now()));
  private readonly candidates = computed(() => candidates(this.bids.matches(), this.now()));
  protected readonly shown = computed(() => choose(this.candidates(), this.now()));

  protected readonly next = computed(() => {
    const [first] = this.candidates();
    if (!first) return texts.hoy.ninguna;
    const date = deadlineOf(first.opportunity.deadline, this.now()).toLocaleLowerCase('es');
    const name = shortNameOf(first.opportunity);
    // "8:00 a. m." already ends with a full stop.
    return fill(texts.orbita.masProxima, { name, date }).replace(/\.\.$/, '.');
  });
  protected readonly news = computed(() => {
    const count = this.candidates().filter((bid) => bid.isNew).length;
    return count ? counted(texts.hoy.nuevas, count) : '';
  });
  protected readonly rest = computed(() =>
    this.shown().length < this.candidates().length
      ? fill(texts.hoy.hayMas, { shown: this.shown().length, total: this.candidates().length })
      : '',
  );

  protected move({ bid, stage }: StageChange): void {
    const { id } = bid.opportunity;
    void (stage ? this.bids.change(id, { stage }) : this.bids.forget(id));
  }

  protected finish({ bid, task }: TaskDone): void {
    const doneTasks = [...(bid.pursuit?.doneTasks ?? []), task];
    void this.bids.change(bid.opportunity.id, { doneTasks });
  }
}
