import { FULL_SCORE, Match } from '../bids/bid.model';

export const MAX_SHOWN = 10;
const DAY_MS = 86_400_000;
/** The last day of each band of the orbit. */
export const BANDS = [1, 3, 7, 14, 30];

export function daysLeft(bid: Match, from: Date): number {
  return (Date.parse(bid.opportunity.deadline) - from.getTime()) / DAY_MS;
}

/** The bids the company is preparing, and those it can still enter that meet all its preferences. */
export function candidates(matches: Match[], now: Date): Match[] {
  return matches
    .filter(
      (bid) =>
        daysLeft(bid, now) > 0 &&
        (bid.decision === 'interested' ||
          (!bid.decision &&
            bid.score === FULL_SCORE &&
            bid.opportunity.stage !== 'interest_closed')),
    )
    .sort((a, b) => Date.parse(a.opportunity.deadline) - Date.parse(b.opportunity.deadline));
}

/**
 * Choose what fits in the view: first what is being prepared, then the next bid of each
 * band in turns, so the bids that close today do not hide those with time to prepare.
 */
export function choose(bids: Match[], now: Date): Match[] {
  const preparing = bids.filter((bid) => bid.decision === 'interested').slice(0, MAX_SHOWN);
  const bands = BANDS.map((end, index) =>
    bids.filter((bid) => {
      const days = daysLeft(bid, now);
      return !bid.decision && days <= end && days > (BANDS[index - 1] ?? 0);
    }),
  );
  const chosen: Match[] = [];
  const room = Math.min(MAX_SHOWN - preparing.length, bands.flat().length);
  for (let turn = 0; chosen.length < room; turn++) {
    chosen.push(...bands.flatMap((band) => band.slice(turn, turn + 1)));
  }
  const kept = new Set(chosen.slice(0, room));
  return [...bids.filter((bid) => kept.has(bid)), ...preparing];
}
