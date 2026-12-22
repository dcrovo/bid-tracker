import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { CRITERION_LABELS, DEADLINE_LABELS, Match, Outcome } from './dashboard.model';

const OUTCOME_LABELS: Record<Outcome, string> = {
  met: 'Cumple',
  not_met: 'No coincide',
  unknown: 'Sin dato en SECOP',
};

@Component({
  selector: 'app-bid-detail',
  imports: [CurrencyPipe, DatePipe],
  templateUrl: './bid-detail.html',
  styleUrl: './bid-detail.css',
})
export class BidDetail {
  readonly match = input.required<Match>();

  protected readonly criterionLabels = CRITERION_LABELS;
  protected readonly deadlineLabels = DEADLINE_LABELS;
  protected readonly outcomeLabels = OUTCOME_LABELS;
}
