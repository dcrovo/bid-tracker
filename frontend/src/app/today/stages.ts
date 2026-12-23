import { Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { inMillions, namesOf, workOf } from '../bids/bid-text';
import { Match, PursuitStage } from '../bids/bid.model';
import { calendarDays } from '../bids/dates';
import { tasksOf } from '../bids/tasks';
import { counted, fill, texts } from '../texts';
import { hostWidth } from '../ui/host-width';

const words = texts.etapas;
/** The columns of the board, and where the button of each one takes a bid. */
const COLUMNS: {
  stage: PursuitStage | null;
  name: string;
  help: string;
  /** Without one, the bid moves on its own, when nothing is missing. */
  next: PursuitStage | null;
  action: string;
}[] = [
  {
    stage: null,
    name: texts.tareas.porDecidir,
    help: words.sub1,
    next: 'preparing',
    action: words.vamos,
  },
  {
    stage: 'preparing',
    name: texts.tareas.enPreparacion,
    help: words.sub2,
    next: null,
    action: '',
  },
  {
    stage: 'ready',
    name: texts.tareas.listaSubir,
    help: words.sub3,
    next: 'submitted',
    action: words.yaSubi,
  },
];
const HEAD = 96;
const CARD = 128;
const OPEN_CARD = 432;
const GAP = 12;
/** Below this width the columns go one under the other. */
const NARROW = 760;

export interface StageChange {
  bid: Match;
  stage: PursuitStage | null;
}

/** The bids as cards that travel from one stage to the next. */
@Component({
  selector: 'app-stages',
  imports: [RouterLink],
  templateUrl: './stages.html',
  styleUrl: './stages.css',
})
export class Stages {
  readonly bids = input.required<Match[]>();
  readonly now = input.required<Date>();
  readonly moved = output<StageChange>();

  protected readonly texts = texts;
  protected readonly message = signal<string>(words.ayuda);
  protected readonly openId = signal<string | null>(null);
  private readonly width = hostWidth();
  protected readonly isNarrow = computed(() => this.width() < NARROW);

  protected readonly board = computed(() => {
    const isNarrow = this.isNarrow();
    let below = 0;
    let height = 0;
    const columns = COLUMNS.map((column, index) => {
      const top = isNarrow ? below : 0;
      let next = top + HEAD;
      const cards = this.bids()
        .filter((bid) => (bid.pursuit?.stage ?? null) === column.stage)
        .map((bid) => {
          const isOpen = this.openId() === bid.opportunity.id;
          const card = this.cardOf(bid, next, isOpen, index);
          next += card.height + GAP;
          return card;
        });
      below = next + GAP;
      height = Math.max(height, next + GAP);
      return {
        ...column,
        index,
        top,
        cards,
        left: isNarrow ? 0 : index * 34.2,
        height: next - top,
      };
    });
    // Cards keep their order in the page while they travel, or they would be drawn again.
    const cards = columns
      .flatMap((column) => column.cards)
      .sort((a, b) => a.id.localeCompare(b.id));
    return { columns, cards, height };
  });

  private readonly names = computed(() => namesOf(this.bids().map((bid) => bid.opportunity)));

  protected toggle(id: string): void {
    this.openId.update((open) => (open === id ? null : id));
  }

  protected advance(bid: Match, column: number): void {
    const { next } = COLUMNS[column];
    if (!next) return;
    this.announce(bid, next === 'submitted' ? words.quedo : words.paso, column + 1);
    this.moved.emit({ bid, stage: next });
  }

  protected goBack(bid: Match, column: number): void {
    this.announce(bid, words.volvio, column - 1);
    this.moved.emit({ bid, stage: COLUMNS[column - 1].stage });
  }

  private announce(bid: Match, text: string, column: number): void {
    this.message.set(
      fill(text, {
        bid: this.names().get(bid.opportunity.id) ?? '',
        stage: COLUMNS[column]?.name ?? '',
      }),
    );
  }

  private cardOf(bid: Match, top: number, isOpen: boolean, column: number) {
    const { opportunity } = bid;
    const [task] = tasksOf(bid);
    return {
      bid,
      column,
      top,
      isOpen,
      id: opportunity.id,
      left: this.isNarrow() ? 3 : column * 34.2 + 1,
      height: isOpen ? OPEN_CARD : CARD,
      days: counted(words.vence, calendarDays(this.now(), opportunity.deadline)),
      work: workOf(opportunity),
      name: this.names().get(opportunity.id),
      task,
      value: inMillions(opportunity.estimatedValue),
      action: COLUMNS[column].action,
      // An offer stops being ready when something is missing, not because someone moves it.
      canGoBack: COLUMNS[column].stage === 'preparing',
    };
  }
}
