import { Price } from '../bids/bid.model';

/** In public works, VAT is paid only on the profit. The server computes it the same way. */
const VAT = 0.19;

export function totalOf(price: Omit<Price, 'isApproved'>): number {
  const cost = Number(price.directCost);
  const indirect = (Number(price.administration) + Number(price.contingencies)) / 100;
  const profit = Number(price.profit) / 100;
  return Math.round(cost * (1 + indirect + profit * (1 + VAT)));
}

/** The direct cost that would reach exactly this total. */
export function costFor(total: number, price: Omit<Price, 'isApproved' | 'directCost'>): number {
  return Math.floor(total / (totalOf({ ...price, directCost: '1000000' }) / 1_000_000));
}
