import { Match, Opportunity } from '../bids/bid.model';
import { Filters, isSame, matches } from './filters';

const ALL: Filters = {
  phase: 'any',
  department: '',
  maxValue: null,
  words: '',
  onlyPreferred: false,
};
const OPPORTUNITY = {
  title: 'Vía rural',
  description: 'Mejoramiento con PLACA  HUELLA',
  entity: 'Alcaldía',
  city: 'Tabio',
  department: 'Cundinamarca',
  stage: 'draft',
  estimatedValue: 200,
} as Opportunity;

function finds(filters: Partial<Filters>, places: string[] = [], changes: Partial<Match> = {}) {
  const bid = { opportunity: OPPORTUNITY, pursuit: null, criteria: [], ...changes };
  return matches(bid as unknown as Match, { ...ALL, ...filters }, places);
}

describe('the search', () => {
  it('ignores accents, capitals and spaces', () => {
    expect(finds({ words: 'placa huella' })).toBe(true);
    expect(finds({ words: ' VIA rural ' })).toBe(true);
    expect(finds({ words: 'colegio' })).toBe(false);
  });

  it('looks in the places of the company unless another is chosen', () => {
    expect(finds({}, ['Boyacá'])).toBe(false);
    expect(finds({ department: 'Cundinamarca' }, ['Boyacá'])).toBe(true);
  });

  it('keeps the bids without a published value', () => {
    const unpublished = { opportunity: { ...OPPORTUNITY, estimatedValue: null } };
    expect(finds({ maxValue: 100 })).toBe(false);
    expect(finds({ maxValue: 100 }, [], unpublished)).toBe(true);
  });

  it('tells drafts from open bids', () => {
    expect(finds({ phase: 'open' })).toBe(false);
    expect(finds({ phase: 'draft' })).toBe(true);
  });

  it('can leave out what the company does not look for, wherever it is', () => {
    const missing = (name: 'value' | 'department') => ({
      criteria: [{ name, points: 0, maxPoints: 20 }],
    });
    expect(finds({ onlyPreferred: true }, [], missing('value'))).toBe(false);
    expect(finds({ onlyPreferred: true }, [], missing('department'))).toBe(true);
    expect(finds({}, [], missing('value'))).toBe(true);
  });

  it('recognises a search that was saved', () => {
    expect(isSame({ ...ALL, maxValue: '500' }, { ...ALL, maxValue: 500 })).toBe(true);
    expect(isSame({ ...ALL, maxValue: null }, { ...ALL, maxValue: 500 })).toBe(false);
  });
});
