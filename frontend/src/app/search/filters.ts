import { Match, isAvailable, isInProgress, isPreferred } from '../bids/bid.model';

export interface Filters {
  phase: string;
  department: string;
  maxValue: number | null;
  words: string;
  /** What the company looks for, as in Hoy, and not all its sector. */
  onlyPreferred: boolean;
}

export interface SavedSearch {
  id: number;
  search: Omit<Filters, 'maxValue'> & { maxValue: string | null };
}

/** The same rules the server uses for the alerts of a saved search. */
export function matches(match: Match, filters: Filters, places: string[]): boolean {
  const bid = match.opportunity;
  const isDraft = bid.stage === 'draft';
  const wanted = (filters.department ? [filters.department] : places).map(plain);
  const text = plain(`${bid.title} ${bid.description} ${bid.entity} ${bid.city} ${bid.department}`);
  return (
    (filters.phase === 'any' || isDraft === (filters.phase === 'draft')) &&
    (!wanted.length || wanted.includes(plain(bid.department))) &&
    (!filters.maxValue || !bid.estimatedValue || bid.estimatedValue <= filters.maxValue) &&
    text.includes(plain(filters.words)) &&
    (!filters.onlyPreferred ||
      (isAvailable(match) && (isInProgress(match) || isPreferred(match, true))))
  );
}

export function isSame(saved: SavedSearch['search'], filters: Filters): boolean {
  return (
    saved.phase === filters.phase &&
    saved.department === filters.department &&
    saved.onlyPreferred === filters.onlyPreferred &&
    Number(saved.maxValue ?? 0) === (filters.maxValue ?? 0) &&
    plain(saved.words) === plain(filters.words)
  );
}

/** Without accents, capitals or extra spaces. */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
