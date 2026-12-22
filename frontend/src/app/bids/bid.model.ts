export type Stage = 'draft' | 'interest' | 'interest_closed' | 'offers' | 'unpublished' | 'unknown';
export type Decision = 'interested' | 'discarded';
export type Outcome = 'met' | 'not_met' | 'unknown';

export interface Opportunity {
  id: string;
  reference: string;
  title: string;
  description: string;
  entity: string;
  department: string;
  city: string;
  modality: string;
  contractType: string;
  estimatedValue: number | null;
  valueWarning: string | null;
  stage: Stage;
  isLimitedToRegistered: boolean;
  publishedAt: string | null;
  deadline: string;
  url: string | null;
}

export interface Criterion {
  name: 'sector' | 'department' | 'value' | 'modality';
  outcome: Outcome;
  points: number;
  maxPoints: number;
}

export interface Match {
  opportunity: Opportunity;
  score: number;
  criteria: Criterion[];
  matchedKeywords: string[];
  decision: Decision | null;
  isNew: boolean;
}

export interface DashboardData {
  refreshedAt: string | null;
  openCount: number;
  matches: Match[];
}

export const FULL_SCORE = 100;
