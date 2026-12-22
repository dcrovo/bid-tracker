import { colombianDay, daysBetween, describeTimeLeft, elapsedShare } from './colombian-day';

describe('Colombian days', () => {
  it('uses the day in Colombia, not in UTC', () => {
    expect(colombianDay('2026-12-23T03:00:00Z')).toBe('2026-12-22');
  });

  it('counts days across years', () => {
    expect(daysBetween('2026-12-22', '2027-01-01')).toBe(10);
  });
});

describe('the time left for a bid', () => {
  const now = new Date('2026-12-22T12:00:00Z');

  it.each([
    ['2026-12-22T11:00:00Z', 'Plazo cerrado'],
    ['2026-12-22T12:25:00Z', 'Quedan 25 minutos'],
    ['2026-12-22T13:59:00Z', 'Queda 1 hora'],
    ['2026-12-28T12:00:00Z', 'Quedan 6 días'],
  ])('describes a deadline at %s', (deadline, text) => {
    expect(describeTimeLeft(now, deadline)).toBe(text);
  });

  it('measures how much of the term has passed', () => {
    expect(elapsedShare('2026-12-21T12:00:00Z', now, '2026-12-25T12:00:00Z')).toBe(0.25);
    expect(elapsedShare(null, now, '2026-12-25T12:00:00Z')).toBe(0);
  });
});
