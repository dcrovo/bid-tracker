/** What the server says about each bid. It mirrors the schemas of the API. */

export type Stage = 'draft' | 'interest' | 'interest_closed' | 'offers' | 'unpublished' | 'unknown';
export type Outcome = 'met' | 'not_met' | 'unknown';

export interface Opportunity {
  id: string;
  reference: string;
  title: string;
  description: string;
  entity: string;
  entityCode: string;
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
  duration: number | null;
  durationUnit: string;
}

export type PursuitStage =
  'discarded' | 'preparing' | 'ready' | 'submitted' | 'won' | 'lost' | 'rejected';

export const OFFER_ITEMS = [
  'letter',
  'consortium',
  'incorporation',
  'rup',
  'guarantee',
  'social_security',
  'experience',
  'residual_capacity',
  'team',
  'quality',
  'national_industry',
  'price',
] as const;
export type OfferItem = (typeof OFFER_ITEMS)[number];
/** In an offer with partners, every member has to hand in its own. */
export const MEMBER_ITEMS: readonly OfferItem[] = ['incorporation', 'rup', 'social_security'];
export type ItemStatus = 'missing' | 'to_sign' | 'to_fix' | 'ready' | 'apart' | 'not_needed';

export type TaskKey =
  | 'decide'
  | 'register_interest'
  | 'find_partner'
  | 'get_files'
  | 'guarantee'
  | 'price'
  | 'documents'
  | 'sign'
  | 'submit';

/** Amounts travel as text, so no digit is lost. */
export interface Price {
  directCost: string;
  administration: string;
  contingencies: string;
  profit: string;
  isApproved: boolean;
}

export interface Pursuit {
  stage: PursuitStage;
  needsPartner: boolean;
  reason: string;
  doneTasks: TaskKey[];
  items: Partial<Record<OfferItem, ItemStatus>>;
  isLetterSigned: boolean;
  policyNumber: string;
  price: Price | null;
  submissionStep: number;
  receipt: string;
  submittedAt: string | null;
  bidders: number | null;
  awardedTo: string;
  note: string;
  hours: number | null;
}

/** Only what is sent changes. */
export type PursuitChange = Partial<Omit<Pursuit, 'submittedAt' | 'items'>> & {
  items?: Partial<Record<OfferItem, ItemStatus | null>>;
};

export type CheckName = 'experience' | 'liquidity' | 'debt' | 'residual_capacity';

export interface Check {
  name: CheckName;
  have: string | null;
  need: string | null;
  outcome: Outcome;
  isConfirmed: boolean;
  isTyped: boolean;
}

export interface Outlook {
  verdict: 'complies' | 'needs_partner' | 'unknown';
  isConfirmed: boolean;
  checks: Check[];
}

export interface UsualBidders {
  year: number;
  processes: number;
  usual: number;
  alonePercentage: number;
  bandFrom: number | null;
  bandTo: number | null;
}

export interface BidState {
  opportunity: Opportunity;
  pursuit: Pursuit | null;
  outlook: Outlook;
  /** Only the documents that this offer needs. */
  items: Partial<Record<OfferItem, ItemStatus>>;
  tasks: TaskKey[];
  usualBidders: UsualBidders | null;
}

/** Something the company looks for, and how close the bid comes to it. */
export interface Criterion {
  name: 'sector' | 'department' | 'value' | 'modality';
  points: number;
  maxPoints: number;
}

export interface Match extends BidState {
  criteria: Criterion[];
  matchedKeywords: string[];
  isNew: boolean;
}

export interface DashboardData {
  refreshedAt: string | null;
  openCount: number;
  matches: Match[];
}

/** Whether it is what the company looks for. The place can be left out. */
export function isPreferred(bid: Match, isAnywhere = false): boolean {
  return bid.criteria.every(
    ({ name, points, maxPoints }) => points === maxPoints || (isAnywhere && name === 'department'),
  );
}

/** A bid the company can still enter and has not discarded or presented. */
export function isAvailable(bid: BidState): boolean {
  return isInProgress(bid) || (!bid.pursuit && bid.opportunity.stage !== 'interest_closed');
}

export function isInProgress(bid: Pick<BidState, 'pursuit'>): boolean {
  return bid.pursuit?.stage === 'preparing' || bid.pursuit?.stage === 'ready';
}
