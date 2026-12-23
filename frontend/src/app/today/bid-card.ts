import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { entityName, pesos, workOf } from '../bids/bid-text';
import { Match, isInProgress } from '../bids/bid.model';
import { momentOf } from '../bids/dates';
import { tasksOf } from '../bids/tasks';
import { fill, texts } from '../texts';

/** One bid of the day: what it is, how much, until when, and the next step. */
@Component({
  selector: 'app-bid-card',
  imports: [RouterLink],
  templateUrl: './bid-card.html',
  styleUrl: './bid-card.css',
})
export class BidCard {
  readonly bid = input.required<Match>();
  /** The decision was taken back. */
  readonly forgotten = output();

  protected readonly texts = texts;
  protected readonly pesos = pesos;
  protected readonly entityName = entityName;
  protected readonly workOf = workOf;
  protected readonly isInProgress = isInProgress;
  protected readonly task = computed(() => tasksOf(this.bid())[0]);
  protected readonly deadline = computed(() => {
    const { stage, deadline } = this.bid().opportunity;
    const text = stage === 'draft' ? texts.orbita.observaciones : texts.orbita.cierra;
    return fill(text, { date: momentOf(deadline) });
  });
}
