const DAY_MS = 86_400_000;
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' });

/** The calendar day in Colombia, as YYYY-MM-DD. */
export function colombianDay(date: Date | string): string {
  return dayFormat.format(new Date(date));
}

export function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS;
}

/** For example "Quedan 6 días" or, on the last day, "Quedan 5 horas". */
export function describeTimeLeft(now: Date, deadline: string): string {
  const minutes = Math.floor((Date.parse(deadline) - now.getTime()) / 60_000);
  if (minutes < 1) return 'Plazo cerrado';
  const [count, unit] =
    minutes < 60
      ? [minutes, 'minuto']
      : minutes < 2880
        ? [Math.floor(minutes / 60), 'hora']
        : [Math.floor(minutes / 1440), 'día'];
  return count === 1 ? `Queda 1 ${unit}` : `Quedan ${count} ${unit}s`;
}

/** How much of the term has passed, from 0 to 1. */
export function elapsedShare(start: string | null, now: Date, end: string): number {
  if (!start) return 0;
  const [from, to] = [Date.parse(start), Date.parse(end)];
  return Math.min(Math.max((now.getTime() - from) / (to - from), 0), 1);
}
