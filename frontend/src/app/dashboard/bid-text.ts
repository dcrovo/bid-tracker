import { CRITERION_LABELS, Criterion, Outcome } from './dashboard.model';

/** SECOP objects are often all capitals; show those in sentence case so lists stay readable. */
export function readable(text: string): string {
  if (text !== text.toLocaleUpperCase('es')) return text;
  return text.charAt(0) + text.slice(1).toLocaleLowerCase('es');
}

export function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

const list = new Intl.ListFormat('es', { type: 'conjunction' });

/** Say how a bid compares with the company settings, naming only what needs attention. */
export function describeFit(criteria: Criterion[]): string {
  const named = (outcome: Outcome) =>
    list.format(
      criteria
        .filter((criterion) => criterion.outcome === outcome)
        .map((criterion) => CRITERION_LABELS[criterion.name]),
    );
  const [failed, missing] = [named('not_met'), named('unknown')];
  const sentences = [
    failed && `No coincide en ${failed}.`,
    missing && `SECOP no publica ${missing}.`,
  ].filter(Boolean);
  return sentences.join(' ') || 'Coincide con todo lo que buscamos. Falta revisar el pliego.';
}
