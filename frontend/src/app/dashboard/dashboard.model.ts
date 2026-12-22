export type Stage = 'draft' | 'interest' | 'offers' | 'unknown';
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
  publishedAt: string | null;
  deadline: string;
  url: string;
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
}

export interface DashboardData {
  refreshedAt: string;
  openCount: number;
  matches: Match[];
}

export const FULL_SCORE = 100;

export const STAGE_LABELS: Record<Stage, string> = {
  offers: 'Recibe ofertas',
  interest: 'Manifestar interés',
  draft: 'Borrador en comentarios',
  unknown: 'Fase sin publicar',
};

export const DEADLINE_LABELS: Record<Stage, string> = {
  offers: 'Límite para presentar oferta',
  interest: 'Límite para manifestar interés',
  draft: 'Límite para comentar el borrador',
  unknown: 'Fecha límite publicada',
};

export const CRITERION_LABELS: Record<CriterionName, string> = {
  sector: 'Sector',
  department: 'Departamento',
  value: 'Cuantía',
  modality: 'Modalidad',
};
