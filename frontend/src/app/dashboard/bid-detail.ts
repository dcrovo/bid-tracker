import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { describeFit, readable } from './bid-text';
import { describeTimeLeft, elapsedShare } from './colombian-day';
import {
  DEADLINE_LABELS,
  Decision,
  INTEREST_NOTICE,
  LIMITED_NOTICE,
  Match,
} from './dashboard.model';

/** A bid opened in its place in the list. */
@Component({
  selector: 'app-bid-detail',
  imports: [CurrencyPipe, DatePipe],
  templateUrl: './bid-detail.html',
  styleUrl: './bid-detail.css',
})
export class BidDetail {
  readonly match = input.required<Match>();
  readonly decide = output<Decision>();

  protected readonly readable = readable;
  protected readonly deadlineLabels = DEADLINE_LABELS;
  protected readonly limitedNotice = LIMITED_NOTICE;
  protected readonly interestNotice = INTEREST_NOTICE;

  protected readonly fit = computed(() => describeFit(this.match().criteria));
  protected readonly timeLeft = computed(() =>
    describeTimeLeft(new Date(), this.match().opportunity.deadline),
  );
  protected readonly elapsed = computed(() => {
    const { publishedAt, deadline } = this.match().opportunity;
    return elapsedShare(publishedAt, new Date(), deadline) * 100;
  });
}
