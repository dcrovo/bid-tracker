import { percentage, pesos } from '../bids/bid-text';
import { fill, texts } from '../texts';
import { Finding, Indicator, Requirement } from './bid.store';

const words = texts.requisitos;
const MONEY: Indicator[] = ['working_capital', 'equity'];

export interface FindingText {
  name: string;
  status: string;
  tone: Finding['outcome'];
  need: string;
  have: string;
  /** Percentages of a bar, when both are figures. */
  bar: { width: number; tick: number } | null;
}

export function nameOf(requirement: Requirement): string {
  if (requirement.kind === 'financial') return words.indicadores[requirement.indicator];
  if (requirement.kind === 'experience') return words.experiencia;
  return requirement.description;
}

export function describe({ requirement, outcome, have, need }: Finding): FindingText {
  const others = requirement.kind === 'financial' ? (requirement.alternatives ?? []) : [];
  const isDebt = requirement.kind === 'financial' && requirement.indicator === 'debt';
  const show = (value: string | null) => (value === null ? '' : figure(requirement, Number(value)));
  return {
    name: nameOf(requirement),
    status: { met: words.cumple, not_met: words.noCumple, unknown: words.enDuda }[outcome],
    tone: outcome,
    need:
      need &&
      `${isDebt ? texts.decidir.maximoCorto : texts.decidir.minimoCorto} ${[need, ...others].map(show).join(' / ')}`,
    have: show(have) || (need ? words.sinDato : ''),
    bar:
      have !== null && need !== null && !others.length ? barOf(Number(have), Number(need)) : null,
  } as FindingText;
}

/** What the documents say, when a person wrote something else. */
export function readText(requirement: Requirement): string {
  if (requirement.kind === 'other') return requirement.description;
  if (requirement.kind === 'financial') {
    const { limit, alternatives = [] } = requirement;
    return [limit, ...alternatives].map((value) => figure(requirement, Number(value))).join(' / ');
  }
  const most = requirement.tiers.reduce((a, b) => (a.maxContracts > b.maxContracts ? a : b));
  return fill(words.experienciaLeida, {
    value: figure(requirement, Number(requirement.budgetSmmlv)),
    percentage: Number(most.budgetPercentage),
    count: most.maxContracts,
  });
}

function figure(requirement: Requirement, value: number): string {
  if (requirement.kind === 'experience') {
    return fill(words.smmlv, {
      value: value.toLocaleString('es-CO', { maximumFractionDigits: 0 }),
    });
  }
  if (requirement.kind === 'financial' && MONEY.includes(requirement.indicator)) {
    return value < 0 ? `- ${pesos(-value)}` : pesos(value);
  }
  if (requirement.kind === 'financial' && requirement.indicator === 'debt')
    return percentage(value);
  return value.toLocaleString('es-CO', { maximumFractionDigits: 3 });
}

function barOf(have: number, need: number): { width: number; tick: number } {
  const scale = Math.max(have, need, Number.EPSILON) * 1.18;
  return { width: (Math.max(have, 0) / scale) * 100, tick: (Math.max(need, 0) / scale) * 100 };
}
