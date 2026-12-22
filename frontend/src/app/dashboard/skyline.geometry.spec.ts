import { Match } from './dashboard.model';
import { HEIGHT, buildSkyline } from './skyline.geometry';

const bid = (deadline: string, estimatedValue: number | null, score = 100) =>
  ({ score, opportunity: { deadline, estimatedValue } }) as Match;

describe('buildSkyline', () => {
  it('orders bids by closing time and groups them by Colombian day', () => {
    const { buildings, blocks } = buildSkyline([
      bid('2027-01-03T10:00:00-05:00', 1e8),
      bid('2027-01-02T23:00:00-05:00', 1e8),
      bid('2027-01-02T08:00:00-05:00', 1e8, 75),
    ]);
    expect(buildings.map((building) => building.isFullFit)).toEqual([false, true, true]);
    expect(blocks).toEqual([
      { day: '2027-01-02', start: 0, size: 2 },
      { day: '2027-01-03', start: 2, size: 1 },
    ]);
  });

  it('draws larger contracts taller and unpublished values lowest', () => {
    const day = '2027-01-02T08:00:00-05:00';
    const roofs = buildSkyline([bid(day, null), bid(day, 1e8), bid(day, 1e10)]).buildings.map(
      ({ roof }) => roof,
    );
    expect(roofs[0]).toBeGreaterThan(roofs[1]);
    expect(roofs[1]).toBeGreaterThan(roofs[2]);
    expect(roofs[0]).toBeLessThan(HEIGHT);
  });

  it('handles an empty result', () => {
    expect(buildSkyline([])).toEqual({ buildings: [], blocks: [], grid: [] });
  });
});
