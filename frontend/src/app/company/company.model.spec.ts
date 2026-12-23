import {
  EMPTY_PROFILE,
  Statements,
  coverageOf,
  experienceOf,
  liquidityOf,
  withRup,
} from './company.model';

const STATEMENTS: Statements = {
  year: 2025,
  currentAssets: '300',
  totalAssets: '1000',
  currentLiabilities: '100',
  totalLiabilities: '400',
  operatingProfit: '50',
  interestExpense: '0',
};

describe('the figures of a company', () => {
  it('does not divide by zero', () => {
    expect(liquidityOf(STATEMENTS)).toBe(3);
    expect(coverageOf(STATEMENTS)).toBeNull();
  });

  it('counts only its share of each contract', () => {
    const contract = { name: '', client: '', unspscCodes: [] };
    const contracts = [
      { ...contract, valueSmmlv: '100', share: '50' },
      { ...contract, valueSmmlv: '20', share: '100' },
    ];
    expect(experienceOf({ ...EMPTY_PROFILE, contracts })).toBe(70);
  });

  it('keeps what people wrote when a new RUP arrives', () => {
    const before = { ...EMPTY_PROFILE, legalRepresentative: 'Ana', professionals: 4 };
    const after = withRup(before, { ...EMPTY_PROFILE, legalName: 'X SAS', statements: STATEMENTS });
    expect(after).toMatchObject({
      legalRepresentative: 'Ana',
      professionals: 4,
      legalName: 'X SAS',
    });
  });
});
