import { colombianDay } from './colombian-day';
import { FULL_SCORE, Match } from './dashboard.model';

/** The drawing is one unit wide per building and 100 units high. */
export const HEIGHT = 100;
const LOWEST_VALUE = 10_000_000;
const SHORTEST = 6;
const TALLEST = 94;
const GAP = 0.1;
const GRID_VALUES = [100, 1_000, 10_000, 100_000, 1_000_000].map(
  (millions) => millions * 1_000_000,
);

export interface Building {
  match: Match;
  points: string;
  roof: number;
  isFullFit: boolean;
}

export interface Block {
  day: string;
  start: number;
  size: number;
}

export interface Skyline {
  buildings: Building[];
  blocks: Block[];
  grid: { value: number; y: number }[];
}

/** Lay bids out by closing time. Height grows with the logarithm of the contract value. */
export function buildSkyline(matches: Match[]): Skyline {
  const ordered = matches.toSorted(
    (a, b) => Date.parse(a.opportunity.deadline) - Date.parse(b.opportunity.deadline),
  );
  const highest = Math.max(
    LOWEST_VALUE * 10,
    ...ordered.map((match) => match.opportunity.estimatedValue ?? 0),
  );

  const roofOf = (value: number | null): number => {
    const share =
      Math.log(Math.max(value ?? 0, LOWEST_VALUE) / LOWEST_VALUE) /
      Math.log(highest / LOWEST_VALUE);
    return HEIGHT - (SHORTEST + share * (TALLEST - SHORTEST));
  };

  const blocks: Block[] = [];
  const buildings = ordered.map((match, index) => {
    const day = colombianDay(match.opportunity.deadline);
    const block = blocks.at(-1);
    if (block?.day === day) block.size++;
    else blocks.push({ day, start: index, size: 1 });

    const roof = roofOf(match.opportunity.estimatedValue);
    return { match, roof, points: outline(index, roof), isFullFit: match.score === FULL_SCORE };
  });

  const grid = GRID_VALUES.filter((value) => value < highest).map((value) => ({
    value,
    y: roofOf(value),
  }));
  return { buildings, blocks, grid };
}

/** A tower with the diagonal cut used across the brand. */
function outline(index: number, roof: number): string {
  const [left, right] = [index + GAP, index + 1 - GAP];
  const eave = roof + Math.min(5, (HEIGHT - roof) / 4);
  return `${left},${HEIGHT} ${left},${eave} ${right},${roof} ${right},${HEIGHT}`;
}
