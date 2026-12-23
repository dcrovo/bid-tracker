import { costFor, totalOf } from './price';

describe('the price of a work', () => {
  const rates = { administration: '20', contingencies: '3', profit: '5' };

  it('adds the indirect costs, and VAT only on the profit', () => {
    expect(totalOf({ ...rates, directCost: '100000000' })).toBe(128_950_000);
  });

  it('finds the direct cost for a total', () => {
    const directCost = String(costFor(128_950_000, rates));
    expect(totalOf({ ...rates, directCost })).toBe(128_950_000);
  });
});
