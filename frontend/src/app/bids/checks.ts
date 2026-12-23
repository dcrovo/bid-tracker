import { texts } from '../texts';
import { BidState, Check, CheckName, Outcome } from './bid.model';

export interface CheckLine {
  name: string;
  outcome: Outcome;
  text: string;
}

const words = texts.tareas;
const RESULT: Record<Outcome, string> = {
  met: words.cumple,
  not_met: words.noCumple,
  unknown: words.porRevisar,
};
const EXPERIENCE: Record<Outcome, string> = {
  ...RESULT,
  met: words.alcanza,
  not_met: words.noTenemos,
};

/** The three comparisons that sum up how the company stands. */
export function checkLines({ outlook }: BidState): CheckLine[] {
  const outcomeOf = (...names: CheckName[]) =>
    worst(outlook.checks.filter((check) => names.includes(check.name)));
  const experience = outcomeOf('experience');
  const indicators = outcomeOf('liquidity', 'debt');
  const capacity = outcomeOf('residual_capacity');
  return [
    { name: texts.decidir.experiencia, outcome: experience, text: EXPERIENCE[experience] },
    { name: words.indicadores, outcome: indicators, text: RESULT[indicators] },
    { name: words.capacidad, outcome: capacity, text: RESULT[capacity] },
  ];
}

function worst(checks: Check[]): Outcome {
  const outcomes = checks.map((check) => check.outcome);
  if (outcomes.includes('not_met')) return 'not_met';
  return !outcomes.length || outcomes.includes('unknown') ? 'unknown' : 'met';
}
