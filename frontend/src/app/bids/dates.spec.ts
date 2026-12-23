import {
  calendarDays,
  dayOf,
  daysOnCalendar,
  deadlineOf,
  longDayOf,
  momentOf,
  timeLeft,
  weekdayIndex,
} from './dates';

describe('dates in Colombia', () => {
  it('keeps the day of a date without time', () => {
    expect(longDayOf('2027-04-07')).toBe('7 de abril de 2027');
    expect(dayOf('2026-12-25T03:00:00Z')).toBe('24 dic');
  });

  it('writes the hour too', () => {
    expect(momentOf('2026-12-24T15:00:00Z')).toMatch(/^jueves 24 de diciembre, 10:00/);
  });

  it('counts days of the calendar, not hours', () => {
    expect(calendarDays('2026-12-23T04:00:00Z', '2026-12-23T06:00:00Z')).toBe(1);
    expect(calendarDays('2026-12-22T15:00:00Z', '2026-12-22')).toBe(0);
  });

  it('shows the hour of a deadline that is today or tomorrow', () => {
    const now = new Date('2026-12-22T15:00:00Z');
    expect(deadlineOf('2026-12-22T22:00:00Z', now)).toMatch(/^Hoy, 5:00/);
    expect(deadlineOf('2026-12-23T15:00:00Z', now)).toMatch(/^Mañana, 10:00/);
    expect(deadlineOf('2026-12-24T15:00:00Z', now)).toBe('24 dic');
  });

  it('counts the time left in its two largest units', () => {
    const now = Date.parse('2026-12-22T15:00:00Z');
    expect(timeLeft('2026-12-24T06:00:00Z', now)).toBe('1 día y 15 horas');
    expect(timeLeft('2026-12-22T15:01:00Z', now)).toBe('1 minuto');
    expect(timeLeft('2026-12-22T14:00:00Z', now)).toBe('');
  });

  it('starts the week on Monday', () => {
    expect(weekdayIndex(new Date('2026-12-21T15:00:00Z'))).toBe(0);
    expect(weekdayIndex(new Date('2026-12-28T03:00:00Z'))).toBe(6);
  });

  it('places a deadline in its own day of the calendar, whatever the hour is now', () => {
    for (const now of ['2026-12-22T05:00:00Z', '2026-12-23T04:59:00Z']) {
      expect(daysOnCalendar(new Date(now), '2026-12-23T13:00:00Z')).toBeCloseTo(1 + 8 / 24);
      expect(Math.floor(daysOnCalendar(new Date(now), '2026-12-28T15:00:00Z'))).toBe(6);
    }
  });
});
