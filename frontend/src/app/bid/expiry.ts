import { calendarDays, longDayOf } from '../bids/dates';
import { counted, fill, texts } from '../texts';

/** Why a paper is no use for an offer: it expired already, or will before the bid closes. */
export function expiryOf(date: string): string {
  const days = calendarDays(new Date(), date);
  return days < 0
    ? counted(texts.empresa.vencido, -days)
    : fill(texts.presentar.venceAntes, { date: longDayOf(date) });
}
