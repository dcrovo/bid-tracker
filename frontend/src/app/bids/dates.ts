import { counted, fill, texts } from '../texts';

/** Every date of the app is read in Colombia, wherever the computer is. */
const ZONE = 'America/Bogota';
export const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const DAY_MINUTES = 1440;

const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE });

function format(date: string | Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('es-CO', { timeZone: ZONE, ...options }).format(asDate(date));
}

/** A day without time, such as "2027-04-07", is that day in Colombia. */
function asDate(date: string | Date): Date {
  if (date instanceof Date) return date;
  return new Date(date.length === 10 ? `${date}T12:00:00-05:00` : date);
}

/** For example "24 dic". */
export function dayOf(date: string | Date): string {
  return `${numberOf(date)} ${format(date, { month: 'short' }).replace('.', '')}`;
}

export function numberOf(date: string | Date): string {
  return format(date, { day: 'numeric' });
}

export function weekdayOf(date: string | Date): string {
  return format(date, { weekday: 'long' });
}

/** For example "jue 24". */
export function shortWeekdayOf(date: string | Date): string {
  return `${format(date, { weekday: 'short' }).replace('.', '')} ${numberOf(date)}`;
}

export function monthOf(date: string | Date): string {
  return format(date, { month: 'long' });
}

/** For example "jueves 24 de diciembre, 10:00 a. m.". */
export function momentOf(date: string | Date): string {
  return `${dateOf(date)}, ${timeOf(date)}`;
}

/** "martes 22 de diciembre". */
export function dateOf(date: string | Date): string {
  return `${weekdayOf(date)} ${numberOf(date)} de ${monthOf(date)}`;
}

/** It stays in one line: "10:00 a. m.". */
function timeOf(date: string | Date): string {
  const time = format(date, { hour: 'numeric', minute: '2-digit', hour12: true });
  return time.replace(/\s/g, '\u00a0');
}

/** "24 dic", or the hour when it is today or tomorrow. */
export function deadlineOf(date: string | Date, now = new Date()): string {
  const days = calendarDays(now, date);
  if (days !== 0 && days !== 1) return dayOf(date);
  return fill(days ? texts.general.mananaHora : texts.general.hoyHora, { time: timeOf(date) });
}

/** "1 día y 15 horas", in the two largest units. Nothing once the moment has passed. */
export function timeLeft(until: string, now = Date.now()): string {
  const minutes = Math.floor((Date.parse(until) - now) / MINUTE_MS);
  if (minutes <= 0) return '';
  const { dias, horas, minutos, yDespues } = texts.general;
  const [days, hours] = [
    Math.floor(minutes / DAY_MINUTES),
    Math.floor((minutes % DAY_MINUTES) / 60),
  ];
  const [first, second] = days
    ? [counted(dias, days), hours ? counted(horas, hours) : '']
    : [hours ? counted(horas, hours) : '', minutes % 60 ? counted(minutos, minutes % 60) : ''];
  return first && second ? fill(yDespues, { first, second }) : first || second;
}

/** For example "24 dic, 10:00 a. m.". */
export function shortMomentOf(date: string | Date): string {
  return momentOf(date).replace(/^.*(?=, )/, dayOf(date));
}

/** For example "7 de abril de 2027". */
export function longDayOf(date: string | Date): string {
  return format(date, { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Days in the calendar between two moments: tomorrow is always 1. */
export function calendarDays(from: string | Date, to: string | Date): number {
  const midnight = (date: string | Date) => Date.parse(isoDay.format(asDate(date)));
  return Math.round((midnight(to) - midnight(from)) / DAY_MS);
}

/** Where a moment falls on a calendar that starts today at midnight: tomorrow at 8:00 is 1.33. */
export function daysOnCalendar(today: Date, moment: string): number {
  const midnight = Date.parse(`${isoDay.format(today)}T00:00:00-05:00`);
  return (Date.parse(moment) - midnight) / DAY_MS;
}

/** Monday is 0. */
export function weekdayIndex(date: Date): number {
  return (new Date(isoDay.format(date)).getUTCDay() + 6) % 7;
}
