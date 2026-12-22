import { dayOf, inMillions, pesos, placeOf, readable, workOf } from './bid-text';
import { Opportunity } from './bid.model';

const bid = (changes: Partial<Opportunity>) => changes as Opportunity;

describe('the texts of a bid', () => {
  it('shows capitals in sentence case', () => {
    expect(readable('MEJORAMIENTO  DE VÍAS')).toBe('Mejoramiento de vías');
    expect(readable('INTERVENTORÍA INTEGRAL a la obra')).toBe('Interventoría integral a la obra');
    expect(readable('Vía en Tabio')).toBe('Vía en Tabio');
  });

  it('uses the title when the description is empty', () => {
    const empty = bid({ description: 'No definido', title: 'Vía rural' });
    expect(workOf(empty)).toBe('Vía rural');
  });

  it('leaves out opening formulas', () => {
    expect(workOf(bid({ description: 'CONTRATAR LA INTERVENTORÍA INTEGRAL' }))).toBe(
      'Interventoría integral',
    );
  });

  it.each([
    ['Tabio', 'ALCALDIA DE TABIO', 'Tabio'],
    ['No Definido', 'ALCALDIA MUNICIPIO CARMEN DE CARUPA', 'Carmen de Carupa'],
    ['No Definido', 'MUNICIPIO DE AGUADAS', 'Aguadas'],
    ['No Definido', 'ALCALDIA MUNICIPAL DE LA VICTORIA', 'La Victoria'],
    ['No Definido', 'GOBERNACION DE CALDAS', 'Gobernacion de Caldas'],
  ])('finds the town of %s and %s', (city, entity, place) => {
    expect(placeOf(bid({ city, entity }))).toBe(place);
  });

  it('writes days in Colombian time and amounts in pesos', () => {
    expect(dayOf('2026-12-25T03:00:00Z')).toBe('24 dic');
    expect(pesos(431114540)).toBe('$ 431.114.540');
    expect(inMillions(1_843_336_524)).toBe('1.843 millones');
    expect(inMillions(null)).toBe('Valor sin publicar');
  });
});
