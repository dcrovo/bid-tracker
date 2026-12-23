import { Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { inMillions, namesOf, workOf } from '../bids/bid-text';
import { Match, TaskKey } from '../bids/bid.model';
import { checkLines } from '../bids/checks';
import { calendarDays, monthOf, numberOf, weekdayIndex, weekdayOf } from '../bids/dates';
import { tasksOf } from '../bids/tasks';
import { counted, fill, texts } from '../texts';

const WEEK = 7;

export interface TaskDone {
  bid: Match;
  task: TaskKey;
}

/** The next task of each bid, by the week in which the bid closes. */
@Component({
  selector: 'app-agenda',
  imports: [RouterLink],
  templateUrl: './agenda.html',
  styleUrl: './agenda.css',
})
export class Agenda {
  readonly bids = input.required<Match[]>();
  readonly now = input.required<Date>();
  readonly done = output<TaskDone>();

  protected readonly texts = texts;
  protected readonly fill = fill;
  protected readonly openId = signal<string | null>(null);

  private readonly names = computed(() => namesOf(this.bids().map((bid) => bid.opportunity)));
  private readonly rows = computed(() =>
    this.bids().flatMap((bid) => {
      const [task, ...later] = tasksOf(bid);
      const { opportunity } = bid;
      return task
        ? {
            bid,
            task,
            later: later.map((next) => next.title.toLocaleLowerCase('es')).join(', '),
            id: opportunity.id,
            day: numberOf(opportunity.deadline),
            weekday: weekdayOf(opportunity.deadline),
            group: this.groupOf(opportunity.deadline),
            name: this.names().get(opportunity.id),
            work: workOf(opportunity),
            value: inMillions(opportunity.estimatedValue),
            checks: checkLines(bid),
          }
        : [];
    }),
  );

  protected readonly summary = computed(() => {
    const count = this.rows().length;
    return count ? counted(texts.agenda.pendientes, count) : texts.agenda.nada;
  });
  protected readonly groups = computed(() =>
    [...new Set(this.rows().map((row) => row.group))].map((name) => ({
      name,
      rows: this.rows().filter((row) => row.group === name),
    })),
  );

  protected toggle(id: string): void {
    this.openId.update((open) => (open === id ? null : id));
  }

  private groupOf(deadline: string): string {
    const days = calendarDays(this.now(), deadline) + weekdayIndex(this.now());
    if (days < WEEK) return texts.agenda.estaSemana;
    if (days < 2 * WEEK) return texts.agenda.proximaSemana;
    return fill(texts.agenda.enero, { month: monthOf(deadline) });
  }
}
