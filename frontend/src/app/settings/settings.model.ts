export interface CompanySettings {
  contractTypes: string[];
  keywords: string[];
  excludedKeywords: string[];
  departments: string[];
  modalities: string[];
  /** Pesos. The API sends decimals as text to keep them exact. */
  minValue: string | null;
  maxValue: string | null;
}
