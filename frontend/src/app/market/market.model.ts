import { counted, texts } from '../texts';
import { inMillions } from '../bids/bid-text';

export interface BidTotal {
  value: number;
  bids: number;
  withoutValue: number;
  doubtful: number;
}

export interface MarketGroup {
  key: string;
  name: string;
  department: string | null;
  awardedValue: number;
  awardedContracts: number;
  doubtfulContracts: number;
  open: BidTotal;
  drafts: BidTotal;
  others: BidTotal;
  planned: BidTotal;
}

export interface Planned {
  coverage: { year: number; entities: number; entitiesTheYearBefore: number } | null;
  purchases: PlannedPurchase[];
}

export interface PlannedPurchase {
  id: string;
  year: number;
  month: number | null;
  description: string;
  value: number | null;
  valueWarning: string | null;
  isValueDoubtful: boolean;
}

export type Contact = 'none' | 'talked' | 'offered' | 'hired';

export interface FollowUp {
  isFollowed: boolean;
  contact: Contact;
  person: string;
  phone: string;
  notes: { writtenOn: string; text: string }[];
}

export const NO_FOLLOW_UP: FollowUp = {
  isFollowed: false,
  contact: 'none',
  person: '',
  phone: '',
  notes: [],
};

export type FutureStage = 'open' | 'drafts' | 'planned';

/** A stop of the time line: a year that passed, or a stage of what is coming. */
export type Moment = { stage: 'awarded'; year: number } | { stage: FutureStage; year: null };

export interface Amount {
  value: number;
  count: number;
  /** Counted without its value, because it is missing or does not make sense. */
  unvalued: number;
}

export function amountOf(group: MarketGroup, { stage }: Moment): Amount {
  if (stage === 'awarded') {
    const { awardedValue, awardedContracts, doubtfulContracts } = group;
    return { value: awardedValue, count: awardedContracts, unvalued: doubtfulContracts };
  }
  const { value, bids, withoutValue, doubtful } = group[stage];
  return { value, count: bids, unvalued: withoutValue + doubtful };
}

export function sumOf(groups: MarketGroup[], moment: Moment): Amount {
  return groups
    .map((group) => amountOf(group, moment))
    .reduce(
      (sum, { value, count, unvalued }) => ({
        value: sum.value + value,
        count: sum.count + count,
        unvalued: sum.unvalued + unvalued,
      }),
      { value: 0, count: 0, unvalued: 0 },
    );
}

const BILLION = 1_000_000_000_000;

/** "19,1 billones", in the long scale that Spanish uses, or millions below that. */
export function inWords(value: number): string {
  if (value < BILLION) return inMillions(value || null);
  const amount = (value / BILLION).toLocaleString('es-CO', { maximumFractionDigits: 1 });
  return counted(texts.mercado.billones, amount === '1' ? 1 : 2, { amount });
}

const SCALE = ['#2b3033', '#574836', '#8f6c45', '#cb9850', '#ffd27a'].map(channels);
/** Below 1, so the many small regions can be told apart from each other. */
const CONTRAST = 0.42;

/** From dark, with little money, to bright, with the most. */
export function shade(value: number, most: number): string {
  const place = most > 0 ? Math.max(value / most, 0) ** CONTRAST * (SCALE.length - 1) : 0;
  const step = Math.min(Math.floor(place), SCALE.length - 2);
  const mixed = SCALE[step].map((channel, index) =>
    Math.round(channel + (SCALE[step + 1][index] - channel) * (place - step)),
  );
  return `rgb(${mixed.join(' ')})`;
}

function channels(color: string): number[] {
  return [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
}
