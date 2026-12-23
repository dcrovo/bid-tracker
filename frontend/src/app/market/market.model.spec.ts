import { inWords, shade } from './market.model';

describe('the money of the market', () => {
  it('uses the long scale for very large amounts', () => {
    expect(inWords(19_115_103_000_000)).toBe('19,1 billones');
    expect(inWords(1_000_000_000_000)).toBe('1 billón');
    expect(inWords(6_046_031_000)).toBe('6.046 millones');
  });

  it('goes from the darkest to the brightest colour', () => {
    expect(shade(0, 100)).toBe('rgb(43 48 51)');
    expect(shade(100, 100)).toBe('rgb(255 210 122)');
    expect(shade(0, 0)).toBe('rgb(43 48 51)');
  });
});
