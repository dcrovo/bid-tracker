import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import {
  CRITERION_LABELS,
  DEADLINE_LABELS,
  Decision,
  INTEREST_NOTICE,
  LIMITED_NOTICE,
  Match,
  Outcome,
} from './dashboard.model';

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
  readonly decide = output<Decision>();

  protected readonly criterionLabels = CRITERION_LABELS;
  protected readonly deadlineLabels = DEADLINE_LABELS;
  protected readonly outcomeLabels = OUTCOME_LABELS;
  protected readonly limitedNotice = LIMITED_NOTICE;
  protected readonly interestNotice = INTEREST_NOTICE;
}
