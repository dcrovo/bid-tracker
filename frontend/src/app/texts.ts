import screens from '../textos.json';

/** Every text of the screens. To change the wording, edit src/textos.json. */
export const texts = screens;

export interface Plural {
  one: string;
  other: string;
}

type Values = Record<string, string | number>;

/** Put values in the places a text marks with braces. */
export function fill(text: string, values: Values): string {
  return text.replace(/\{(\w+)\}/g, (place, name: string) => String(values[name] ?? place));
}

export function counted(text: Plural, count: number, values: Values = {}): string {
  return fill(count === 1 ? text.one : text.other, {
    count: count.toLocaleString('es-CO'),
    ...values,
  });
}
