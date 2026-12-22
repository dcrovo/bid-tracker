/** SECOP objects are often all capitals; show those in sentence case so lists stay readable. */
export function readable(text: string): string {
  if (text !== text.toLocaleUpperCase('es')) return text;
  return text.charAt(0) + text.slice(1).toLocaleLowerCase('es');
}

export function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}
