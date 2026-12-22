import { counted, fill } from './texts';

describe('texts', () => {
  it('fills the places marked with braces', () => {
    expect(fill('{company} te invitó', { company: 'Camod' })).toBe('Camod te invitó');
  });

  it('agrees with the count', () => {
    const text = { one: 'Falta {count}', other: 'Faltan {count}' };
    expect([counted(text, 1), counted(text, 2)]).toEqual(['Falta 1', 'Faltan 2']);
  });
});
