/** The figures of a company. Amounts travel as text, so no digit is lost. */
export interface Statements {
  year: number;
  currentAssets: string;
  totalAssets: string;
  currentLiabilities: string;
  totalLiabilities: string;
  operatingProfit: string;
  interestExpense: string;
}

export interface PastContract {
  name: string;
  client: string;
  valueSmmlv: string;
  share: string;
  unspscCodes: string[];
}

export interface OngoingWork {
  client: string;
  description: string;
  value: string;
  startsOn: string;
  endsOn: string;
  share: string;
}

export interface CompanyProfile {
  legalName: string;
  taxId: string;
  legalRepresentative: string;
  isSmall: boolean;
  statements: Statements | null;
  contracts: PastContract[];
  operatingIncome: string | null;
  professionals: number | null;
  works: OngoingWork[];
}

export const PAPER_KINDS = [
  'rup',
  'incorporation',
  'social_security',
  'team',
  'tax_registration',
  'other',
] as const;
export type PaperKind = (typeof PAPER_KINDS)[number];

export interface Paper {
  id: number;
  name: string;
  kind: PaperKind | null;
  expiresOn: string | null;
  hasFile: boolean;
}

export const EMPTY_PROFILE: CompanyProfile = {
  legalName: '',
  taxId: '',
  legalRepresentative: '',
  isSmall: false,
  statements: null,
  contracts: [],
  operatingIncome: null,
  professionals: null,
  works: [],
};

export function liquidityOf({ currentAssets, currentLiabilities }: Statements): number | null {
  return ratio(currentAssets, currentLiabilities);
}

export function debtOf({ totalLiabilities, totalAssets }: Statements): number | null {
  return ratio(totalLiabilities, totalAssets);
}

export function coverageOf({ operatingProfit, interestExpense }: Statements): number | null {
  return ratio(operatingProfit, interestExpense);
}

function ratio(part: string, whole: string): number | null {
  return Number(whole) ? Number(part) / Number(whole) : null;
}

/** What counts of each contract is the share the company had in it. */
export function experienceOf({ contracts }: CompanyProfile): number {
  return contracts.reduce(
    (sum, { valueSmmlv, share }) => sum + (Number(valueSmmlv) * Number(share)) / 100,
    0,
  );
}

/** A new RUP replaces what it certifies and keeps what people wrote. */
export function withRup(profile: CompanyProfile, rup: CompanyProfile): CompanyProfile {
  return {
    ...profile,
    legalName: rup.legalName || profile.legalName,
    taxId: rup.taxId || profile.taxId,
    isSmall: rup.isSmall,
    statements: rup.statements,
    contracts: rup.contracts,
  };
}

export type Provider = 'claude' | 'openai' | 'local';

/** The model that reads the terms, and those this server can use. The key never comes back. */
export interface Reader {
  providers: Provider[];
  provider: Provider | null;
  model: string;
}
