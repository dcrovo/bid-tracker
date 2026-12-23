import { Opportunity, Pursuit, PursuitStage } from '../bids/bid.model';

export interface Presented {
  opportunity: Opportunity;
  pursuit: Pursuit;
}

export const RESULT_STAGES = ['submitted', 'won', 'lost', 'rejected'] as const;
export type ResultStage = (typeof RESULT_STAGES)[number];

/** Each dot is one offer. Those with as many bidders stack one over the other. */
export interface Dot {
  id: string;
  stage: PursuitStage;
  bidders: number;
  level: number;
}

export function dotsOf(offers: Presented[]): Dot[] {
  const taken = new Map<number, number>();
  return offers
    .filter(({ pursuit }) => pursuit.bidders && pursuit.stage !== 'submitted')
    .map(({ opportunity, pursuit }) => {
      const bidders = pursuit.bidders as number;
      const level = taken.get(bidders) ?? 0;
      taken.set(bidders, level + 1);
      return { id: opportunity.id, stage: pursuit.stage, bidders, level };
    });
}
