import { Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { inMillions, namesOf, workOf } from '../bids/bid-text';
import { Match } from '../bids/bid.model';
import { DAY_MS, calendarDays, daysOnCalendar, momentOf, shortWeekdayOf } from '../bids/dates';
import { tasksOf } from '../bids/tasks';
import { counted, fill, texts } from '../texts';
import type { TaskDone } from './agenda';

/** From this share of the width, the name of the task fits inside the bar. */
const ROOM_INSIDE = 52;
const CROWDED = 9;

/** Each bid as a bar that ends when it closes. */
@Component({
  selector: 'app-schedule',
  imports: [RouterLink],
  templateUrl: './schedule.html',
  styleUrl: './schedule.css',
})
export class Schedule {
  readonly bids = input.required<Match[]>();
  readonly now = input.required<Date>();
  readonly done = output<TaskDone>();

  protected readonly texts = texts;
  protected readonly fill = fill;
  protected readonly ranges = [
    { days: 9, name: texts.programa.dias9 },
    { days: 20, name: texts.programa.dias20 },
  ];
  protected readonly range = signal(this.ranges[0].days);
  protected readonly openId = signal<string | null>(null);

  protected readonly days = computed(() =>
    Array.from({ length: this.ranges[1].days }, (_, index) => ({
      name: index
        ? shortWeekdayOf(new Date(this.now().getTime() + index * DAY_MS))
        : texts.requisitos.hoy,
      left: (index / this.range()) * 100,
      isHidden: index >= this.range() || (this.range() > CROWDED && index % 2 === 1),
    })),
  );

  private readonly names = computed(() => namesOf(this.bids().map((bid) => bid.opportunity)));
  protected readonly rows = computed(() =>
    this.bids().flatMap((bid) => {
      const [task] = tasksOf(bid);
      if (!task) return [];
      const { opportunity } = bid;
      const width = Math.min(
        (daysOnCalendar(this.now(), opportunity.deadline) / this.range()) * 100,
        100,
      );
      return {
        bid,
        task,
        id: opportunity.id,
        name: this.names().get(opportunity.id),
        work: workOf(opportunity),
        value: inMillions(opportunity.estimatedValue),
        stage: stageOf(bid),
        width,
        isInside: width > ROOM_INSIDE,
        text:
          width < 100
            ? task.title
            : `${task.title}, ${counted(texts.orbita.adelanto, calendarDays(this.now(), opportunity.deadline)).toLocaleLowerCase('es')}`,
        deadline: fill(texts.programa.fechaLimite, { date: momentOf(opportunity.deadline) }),
      };
    }),
  );

  protected readonly legend = [
    { stage: 'undecided', name: texts.tareas.porDecidir },
    { stage: 'preparing', name: texts.tareas.enPreparacion },
    { stage: 'ready', name: texts.tareas.listaSubir },
  ];
  protected readonly stageNames = Object.fromEntries(
    this.legend.map(({ stage, name }) => [stage, name]),
  );

  protected toggle(id: string): void {
    this.openId.update((open) => (open === id ? null : id));
  }
}

function stageOf(bid: Match): string {
  return bid.pursuit?.stage ?? 'undecided';
}
