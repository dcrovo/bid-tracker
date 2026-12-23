import { fill, texts } from '../texts';
import { Opportunity } from './bid.model';
import municipalities from './municipalities.json';

const MILLION = 1_000_000;
/** Share of capitals from which a text counts as written in capitals. */
const MOSTLY = 0.7;
/** What SECOP publishes when the entity left a field empty. */
const EMPTY = 'no definido';
/** Words before the name of the town in the name of an entity. */
const TOWN_HALL = /^(?:[\p{L}]+-)?(?:alcald[ií]a|alcadia|municipio|municipal|del?|\s)+/iu;
/** Openings that say nothing about the work. */
const FORMULA =
  /^(?:el contratista se obliga .{0,120}? a |)(?:contratar|contrato de obra p[uú]blica para|realizar|ejecutar|ejecuci[oó]n de)(?: (?:el|la|los|las))? /iu;

/** Words and signs that announce something which was cut. */
const UNFINISHED = /(?:[\s,;:]+(?:y|e|o|y\/o|a|en|de|del|la|el|las|los|que|con|para)?)+$/iu;

/** What stays in capitals when the rest of the text does not. */
const ACRONYMS =
  /(?<!\p{L})(?:iccu|samc|invias|invías|idu|icbf|sena|ptar|ptap|cdi|sas|esp|ese|eic|bpin|ie|ied|rcd|pvc|led|onic|cvs|car|umata|dian|epm|e\.s\.e|e\.s\.p|s\.a\.s)(?!\p{L})/giu;

/** Places and schools named after a saint, in a text without capitals. */
const SAINTS = /(?<!\p{L})(?:san|santa|santo) \p{L}{3,}/gu;

/** The works to name a bid by, as they read without accents. */
const KINDS: [keyof typeof texts.general.obras, RegExp][] = [
  ['interventoria', /interventoria/],
  ['estudios', /estudios?(?: y|,) disenos?|disenos?/],
  ['placaHuella', /placas? huellas?/],
  ['puente', /\bpuentes?\b/],
  ['andenes', /\banden(?:es)?\b/],
  ['acueducto', /acueductos?/],
  ['alcantarillado', /alcantarillados?/],
  ['colegio', /colegios?|sedes? educativas?|instituci(?:on|ones) educativas?/],
  ['vivienda', /viviendas?/],
  ['parque', /\bparques?\b/],
  ['via', /\bvias?\b|\bvial(?:es)?\b|malla vial/],
];

/** What the type of contract says, when the words do not. */
const CONTRACTS: [keyof typeof texts.general.obras, string][] = [
  ['obra', 'obra'],
  ['consultoria', 'consultoria'],
];

const TOWNS: Record<string, string[]> = municipalities;
const CAPITAL = 'Distrito Capital de Bogotá';

/** A village, a neighbourhood or a school: the words after it are its name. */
const NAMED =
  /(?<!\p{L})(?:corregimientos?|veredas?|barrios?|sedes?|avenida)(?: del?)? (?!(?:educativas?|principal|rural|urban[ao]|administrativas?|municipio|la|el|los|las|al|y|en|de|del)(?!\p{L}))\p{L}{3,}(?: (?!(?:municipio|departamento|para|con|sede|vereda|barrio)(?!\p{L}))\p{L}{4,})?/giu;

/** Words of the names of entities that SECOP often has without their accent. */
const ACCENTED = new Map(
  (
    'agrícola alcaldía área autónoma autónomo bogotá boyacá bolívar caquetá chocó ciencia ' +
    'colombia córdoba corporación dirección educación ejército físico fundación gestión ' +
    'gobernación indígena innovación institución jurídica logística nación número nariño ' +
    'medellín organización policía pública público quindío región secretaría tecnología ' +
    'telemática turístico turística unión atlántico'
  )
    .split(' ')
    .map((word) => [plain(word), word]),
);

/** "construccion": every word that ends like this has an accent. */
const ENDING = /(?<=\p{L}[cs])ion(?!\p{L})/gu;

const whole = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

/** SECOP objects are often in capitals; show those in sentence case so they stay readable. */
export function readable(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim().replace(ENDING, 'ión');
  const letters = clean.match(/\p{L}/gu)?.length ?? 0;
  const capitals = clean.match(/\p{Lu}/gu)?.length ?? 0;
  if (capitals < letters * MOSTLY) return clean;
  const lower = clean.charAt(0) + clean.slice(1).toLocaleLowerCase('es');
  return lower
    .replace(SAINTS, (name) => capitalized(name))
    .replace(NAMED, (name) => {
      const [kind, ...rest] = name.split(' ');
      return `${kind} ${capitalized(` ${rest.join(' ')}`).trim()}`;
    })
    .replace(ACRONYMS, inCapitals);
}

function inCapitals(letters: string): string {
  return letters.toLocaleUpperCase('es');
}

/** What will be done, without the opening formula. */
export function workOf(bid: Opportunity): string {
  const text = isEmpty(bid.description) ? bid.title : bid.description;
  const sentence = readable(text);
  const isAsWritten = sentence === text.replace(/\s+/g, ' ').trim();
  const work = (isAsWritten ? sentence : withPlaces(sentence, bid)).replace(FORMULA, '');
  return work.charAt(0).toLocaleUpperCase('es') + work.slice(1);
}

/** The town of a bid. When SECOP leaves it out, the one in the name of the entity, or the department. */
export function placeOf(bid: Opportunity): string {
  const towns = TOWNS[bid.department] ?? [];
  if (!isEmpty(bid.city)) return townNamed(bid.city, towns) ?? bid.city;
  const name = bid.entity.replace(TOWN_HALL, '');
  if (name && name !== bid.entity) {
    // "La Victoria Valle" is La Victoria, in Valle del Cauca.
    const ending = ` ${plain(bid.department).split(' ')[0]}`;
    const town =
      bid.department && plain(name).endsWith(ending) ? name.slice(0, -ending.length) : name;
    return townNamed(town, towns) ?? capitalized(town);
  }
  if (bid.department === CAPITAL) return texts.general.bogota;
  const named = towns.find((town) => ` ${plain(bid.entity)} `.includes(` ${plain(town)} `));
  return named ?? (bid.department || entityName(bid.entity));
}

function townNamed(name: string, towns: string[]): string | undefined {
  return towns.find((town) => plain(town) === plain(name.trim()));
}

/** "Carmen de Carupa, vía". Only the town when nothing says what the work is. */
export function shortNameOf(bid: Opportunity): string {
  const text = plain(`${isEmpty(bid.description) ? '' : bid.description} ${bid.title}`);
  const found = KINDS.map(([kind, words]) => ({ kind, at: text.search(words) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)[0];
  const type = plain(bid.contractType);
  const kind = found?.kind ?? CONTRACTS.find(([, name]) => type.startsWith(name))?.[0];
  return kind ? `${placeOf(bid)}, ${texts.general.obras[kind]}` : placeOf(bid);
}

/** The short name of each bid, with its value when two would be called the same. */
export function namesOf(bids: Opportunity[]): Map<string, string> {
  const names = bids.map(shortNameOf);
  return new Map(
    bids.map((bid, index) => {
      const isRepeated = names.filter((name) => name === names[index]).length > 1;
      return [
        bid.id,
        isRepeated
          ? `${names[index]}, ${bid.estimatedValue ? inMillions(bid.estimatedValue) : bid.reference}`
          : names[index],
      ];
    }),
  );
}

/** "Menor cuantía", without the family it belongs to. */
export function modalityOf(bid: Opportunity): string {
  const name = bid.modality
    .replace(/^selecci[oó]n abreviada (?:de |- )?/i, '')
    .replace(/ obra p[uú]blica$/i, '')
    .replace(/^contrataci[oó]n (r[eé]gimen especial).*/i, '$1');
  return name.charAt(0).toLocaleUpperCase('es') + name.slice(1).toLocaleLowerCase('es');
}

/** "Gobernación del Casanare", also when SECOP has it in capitals and without accents. */
export function entityName(name: string): string {
  const clean = name.replace(/\s+/g, ' ').replace(/[\s/.,;*-]+$/, '');
  const text = readable(clean);
  const written = text === clean ? text : capitalized(text).replace(ACRONYMS, inCapitals);
  const start = clean.match(TOWN_HALL)?.[0].length ?? 0;
  const town = start && townNamed(clean.slice(start), Object.values(TOWNS).flat());
  const named = town ? written.slice(0, start) + town : written;
  return named.replace(/(?<!\p{L})ese(?!\p{L})/giu, 'E.S.E.').replace(/\p{L}+/gu, (word) => {
    const accented = ACCENTED.get(plain(word));
    if (!accented) return word;
    return word.charAt(0) === accented.charAt(0).toLocaleUpperCase('es')
      ? capitalized(accented)
      : accented;
  });
}

/** Gives back their capitals and accents to the towns of the department. */
function withPlaces(text: string, bid: Opportunity): string {
  const towns = TOWNS[bid.department] ?? [];
  // Names such as "El Paso" or "La Unión" are also common words, so only the bid's own town counts.
  const clear = towns.filter((town) => !/^(?:el|la|los|las) /i.test(town));
  return [bid.department, ...clear, placeOf(bid)].reduce((result, place) => {
    const at = plain(result).search(
      new RegExp(`(?<![a-z])${plain(place).replace(/[^a-z0-9 ]/g, '.')}(?![a-z])`),
    );
    return at < 0 || !place
      ? result
      : result.slice(0, at) + place + result.slice(at + place.length);
  }, text);
}

/** In lower case and without accents, letter by letter, so positions stay the same. */
function plain(text: string): string {
  return Array.from(text.normalize('NFC'), (letter) =>
    letter.normalize('NFD').charAt(0).toLocaleLowerCase('es'),
  ).join('');
}

function isEmpty(field: string): boolean {
  return field.trim().toLocaleLowerCase('es') === EMPTY;
}

function capitalized(name: string): string {
  return name
    .toLocaleLowerCase('es')
    .replace(/(?<!\p{L})(?!(?<!^)(?:de|del|la|las|los|y|e|para|en)(?!\p{L}))\p{L}/gu, (letter) =>
      letter.toLocaleUpperCase('es'),
    );
}

/** "Placa huella en vías rurales": enough of the work to tell two bids of one town apart. */
export function briefly(bid: Opportunity, length = 60): string {
  const work = workOf(bid);
  if (work.length <= length) return work;
  return `${work.slice(0, work.lastIndexOf(' ', length)).replace(UNFINISHED, '')}…`;
}

export function pesos(value: number | null): string {
  return value ? `$\u00a0${whole.format(value)}` : texts.general.sinPresupuesto;
}

/** "60 días". SECOP writes the unit as "Día(s)". */
export function durationOf({ duration, durationUnit }: Opportunity): string {
  return duration
    ? `${duration} ${durationUnit.replace(/[()]/g, '').toLocaleLowerCase('es')}`
    : texts.decidir.sinDato;
}

/** "37 %", from a part of one. */
export function percentage(value: number): string {
  return `${(value * 100).toLocaleString('es-CO', { maximumFractionDigits: 1 })}\u00a0%`;
}

/** "1.843", the way people here say large amounts. */
export function millions(value: number): string {
  return whole.format(value / MILLION);
}

export function inMillions(value: number | null): string {
  return value
    ? fill(texts.general.millones, {
        amount: value > 0 ? millions(Math.max(value, MILLION)) : millions(value),
      })
    : texts.general.sinPresupuesto;
}
