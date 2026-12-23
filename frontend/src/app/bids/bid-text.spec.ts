import {
  entityName,
  inMillions,
  modalityOf,
  namesOf,
  pesos,
  placeOf,
  readable,
  workOf,
} from './bid-text';
import { dayOf } from './dates';
import { Opportunity } from './bid.model';

const TOWN = { city: 'Tabio', department: 'Cundinamarca', contractType: 'Obra' };
const bid = (changes: Partial<Opportunity>) => ({ ...TOWN, ...changes }) as Opportunity;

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

  it('gives back their capitals to the places', () => {
    expect(workOf(bid({ description: 'VÍA RURAL EN TABIO, CUNDINAMARCA' }))).toBe(
      'Vía rural en Tabio, Cundinamarca',
    );
  });

  it.each([
    ['Tabio', 'ALCALDIA DE TABIO', 'Tabio'],
    ['No Definido', 'ALCALDIA MUNICIPIO CARMEN DE CARUPA', 'Carmen de Carupa'],
    ['No Definido', 'MUNICIPIO DE AGUADAS', 'Aguadas'],
    ['No Definido', 'ALCALDIA MUNICIPAL DE LA VICTORIA', 'La Victoria'],
    ['No Definido', 'EMPRESAS PUBLICAS DE TABIO', 'Tabio'],
    ['No Definido', 'GOBERNACION DE CUNDINAMARCA', 'Cundinamarca'],
    ['Chia', 'ALCALDIA DE CHIA', 'Chía'],
  ])('finds the town of %s and %s', (city, entity, place) => {
    expect(placeOf(bid({ city, entity }))).toBe(place);
  });

  it('takes the department off the name of a town', () => {
    const entity = 'ALCALDIA LA VICTORIA VALLE';
    const department = 'Valle del Cauca';
    expect(placeOf(bid({ city: 'No Definido', entity, department }))).toBe('La Victoria');
  });

  it('gives back accents and acronyms to a text in capitals only', () => {
    const department = 'Antioquia';
    expect(workOf(bid({ description: 'VIA EN MEDELLIN SEGUN IDU', department }))).toBe(
      'Via en Medellín segun IDU',
    );
    expect(workOf(bid({ description: 'Vía en medellin', department }))).toBe('Vía en medellin');
  });

  it('names each bid by its town and its work, and by its value if that is not enough', () => {
    const works = [
      { id: 'a', description: 'Interventoría a la vía', estimatedValue: 80_000_000 },
      { id: 'b', description: 'Mejoramiento de vías', estimatedValue: 255_000_000 },
      { id: 'c', description: 'Mantenimiento vial', estimatedValue: 90_000_000 },
    ].map(bid);
    expect([...namesOf(works).values()]).toEqual([
      'Tabio, interventoría',
      'Tabio, vía, 255 millones',
      'Tabio, vía, 90 millones',
    ]);
  });

  it('names the work only when something says what it is', () => {
    const plans = { id: 'a', title: 'Formulación de planes', description: 'No definido' };
    const nameWith = (contractType: string) => namesOf([bid({ ...plans, contractType })]).get('a');
    expect(nameWith('Obra')).toBe('Tabio, obra');
    expect(nameWith('Consultoría')).toBe('Tabio, consultoría');
    expect(nameWith('Prestación de servicios')).toBe('Tabio');
  });

  it('knows the names of villages and schools', () => {
    expect(readable('SEDE ANTONIO NARIÑO, CORREGIMIENTO DE HOLGUIN')).toBe(
      'Sede Antonio Nariño, corregimiento de Holguin',
    );
    expect(readable('VIAS DE LA VEREDA RURAL')).toBe('Vias de la vereda rural');
  });

  it('leaves out the family of an abbreviated selection', () => {
    const modality = 'Selección Abreviada de Menor Cuantía';
    expect(modalityOf(bid({ modality }))).toBe('Menor cuantía');
  });

  it('writes days in Colombian time and amounts in pesos', () => {
    expect(dayOf('2026-12-25T03:00:00Z')).toBe('24 dic');
    expect(pesos(431114540)).toBe('$\u00a0431.114.540');
    expect(inMillions(1_843_336_524)).toBe('1.843 millones');
    expect(inMillions(null)).toBe('Presupuesto sin publicar');
  });
});

describe('the name of an entity', () => {
  it('gets its capitals and accents back', () => {
    expect(entityName('GOBERNACION DEL CASANARE')).toBe('Gobernación del Casanare');
    expect(entityName('DEPARTAMENTO DE ANTIOQUIA//')).toBe('Departamento de Antioquia');
    expect(entityName('Alcaldia Municipal de Chia')).toBe('Alcaldía Municipal de Chía');
    expect(entityName('SUBRED SUR OCCIDENTE ESE.')).toBe('Subred Sur Occidente E.S.E.');
    expect(entityName('INVIAS')).toBe('INVIAS');
  });
});
