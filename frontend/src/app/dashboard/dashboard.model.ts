export type Stage = 'draft' | 'interest' | 'interest_closed' | 'offers' | 'unpublished' | 'unknown';
export type Decision = 'interested' | 'discarded';
export type Outcome = 'met' | 'not_met' | 'unknown';
export type CriterionName = 'sector' | 'department' | 'value' | 'modality';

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
  stage: Stage;
  isLimitedToRegistered: boolean;
  publishedAt: string | null;
  deadline: string;
  url: string | null;
}

export interface Criterion {
  name: CriterionName;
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

export const STAGE_LABELS: Record<Stage, string> = {
  offers: 'Recibe ofertas',
  interest: 'Manifestar interés',
  interest_closed: 'Interés cerrado',
  draft: 'Borrador en comentarios',
  unpublished: 'Aún sin publicar',
  unknown: 'Fase sin publicar',
};

export const DEADLINE_LABELS: Record<Stage, string> = {
  offers: 'Límite para presentar oferta',
  interest: 'Límite para presentar oferta',
  interest_closed: 'Límite para presentar oferta',
  draft: 'Límite para comentar el borrador',
  unpublished: 'Fecha límite prevista',
  unknown: 'Fecha límite publicada',
};

export const LIMITED_NOTICE = 'Solo pueden ofertar las empresas que manifestaron interés a tiempo.';
export const INTEREST_NOTICE =
  'Primero hay que manifestar interés, y ese plazo cierra días antes. Confirma la fecha en SECOP.';

export const CRITERION_LABELS: Record<CriterionName, string> = {
  sector: 'sector',
  department: 'departamento',
  value: 'cuantía',
  modality: 'modalidad',
};
