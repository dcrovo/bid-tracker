import { HEIGHT, crossing, radiusOf, sizeOf } from './orbit.geometry';

describe('the orbit', () => {
  it('places more days further away, up to a month', () => {
    const radii = [0, 1, 7, 30, 90].map((days) => radiusOf(days, 1440));
    expect(radii[0]).toBeLessThan(radii[1]);
    expect(radii[1]).toBeLessThan(radii[2]);
    expect(radii[3]).toBe(radii[4]);
    expect(crossing(30, HEIGHT / 2, 1440)).toBe(1440 - 305);
  });

  it('keeps the marks between two sizes', () => {
    expect([sizeOf(null), sizeOf(650_000_000), sizeOf(1e13)]).toEqual([14, 25, 36]);
  });
});
