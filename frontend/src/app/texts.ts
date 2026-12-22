import extra from '../textos-extra.json';
import screens from '../textos.json';

/**
 * Every text of the screens. To change the wording, edit src/textos.json, which
 * comes from the design, or src/textos-extra.json, for what the design leaves out.
 */
export const texts = {
  ...screens,
  comun: extra.comun,
  nav: { ...screens.nav, ...extra.nav },
  entrar: { ...screens.entrar, ...extra.entrar },
  hoy: { ...screens.hoy, ...extra.hoy },
  orbita: { ...screens.orbita, ...extra.orbita },
};

type Values = Record<string, string | number>;

/** Put values in the places a text marks with braces. */
export function fill(text: string, values: Values): string {
  return text.replace(/\{(\w+)\}/g, (place, name: string) => String(values[name] ?? place));
}

export function counted(
  text: { one: string; other: string },
  count: number,
  values: Values = {},
): string {
  return fill(count === 1 ? text.one : text.other, { count, ...values });
}
