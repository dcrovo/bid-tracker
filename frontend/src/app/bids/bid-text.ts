import { fill, texts } from '../texts';
import { Opportunity } from './bid.model';

const MILLION = 1_000_000;
/** Share of capitals from which a text counts as written in capitals. */
const MOSTLY = 0.7;
/** What SECOP publishes when the entity left a field empty. */
const EMPTY = 'no definido';
/** Words before the name of the town in the name of an entity. */
const TOWN_HALL = /^(?:[\p{L}]+-)?(?:alcald[ií]a|alcadia|municipio|municipal|del?|\s)+/iu;
/** Openings that say nothing about the work. */
const FORMULA =
  /^(?:contratar|contrato de obra p[uú]blica para|realizar|ejecutar|ejecuci[oó]n de)(?: (?:el|la|los|las))? /iu;

const whole = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
const shortDay = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  day: 'numeric',
  month: 'short',
});

/** SECOP objects are often in capitals; show those in sentence case so they stay readable. */
export function readable(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const letters = clean.match(/\p{L}/gu)?.length ?? 0;
  const capitals = clean.match(/\p{Lu}/gu)?.length ?? 0;
  if (capitals < letters * MOSTLY) return clean;
  return clean.charAt(0) + clean.slice(1).toLocaleLowerCase('es');
}

/** What will be done, without the opening formula. */
export function workOf(bid: Opportunity): string {
  const text = isEmpty(bid.description) ? bid.title : bid.description;
  const work = readable(text).replace(FORMULA, '');
  return work.charAt(0).toLocaleUpperCase('es') + work.slice(1);
}

/** The town of a bid, taken from the name of the entity when SECOP leaves it out. */
export function placeOf(bid: Opportunity): string {
  if (!isEmpty(bid.city)) return bid.city;
  return capitalized(bid.entity.replace(TOWN_HALL, '') || bid.entity);
}

function isEmpty(field: string): boolean {
  return field.trim().toLocaleLowerCase('es') === EMPTY;
}

function capitalized(name: string): string {
  return name
    .toLocaleLowerCase('es')
    .replace(/(?<!\p{L})(?!(?<!^)(?:de|del|la|las|los|y)(?!\p{L}))\p{L}/gu, (letter) =>
      letter.toLocaleUpperCase('es'),
    );
}

/** For example "24 dic". */
export function dayOf(date: string | Date): string {
  const parts = shortDay.formatToParts(new Date(date));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('day')} ${part('month').replace('.', '')}`;
}

export function pesos(value: number | null): string {
  return value ? `$ ${whole.format(value)}` : texts.orbita.sinValor;
}

export function inMillions(value: number | null): string {
  return value
    ? fill(texts.orbita.millones, { amount: whole.format(Math.max(value / MILLION, 1)) })
    : texts.orbita.sinValor;
}
