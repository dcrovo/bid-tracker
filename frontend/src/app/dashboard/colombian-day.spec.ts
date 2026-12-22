import { addDays, colombianDay, daysBetween } from './colombian-day';

describe('Colombian days', () => {
  it('uses the day in Colombia, not in UTC', () => {
    expect(colombianDay('2026-12-23T03:00:00Z')).toBe('2026-12-22');
  });

  it('crosses months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-12-22', '2027-01-01')).toBe(10);
  });
});
