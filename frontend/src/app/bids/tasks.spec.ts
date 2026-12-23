import { BidState, ItemStatus } from './bid.model';
import { itemsOf, missingItems } from './tasks';

const bid = (items: Partial<Record<string, ItemStatus>>) => ({ items }) as BidState;

describe('the documents of an offer', () => {
  it('counts what is not ready, unless someone uploads it apart or nobody asks for it', () => {
    const states: BidState = bid({
      price: 'apart',
      letter: 'missing',
      rup: 'to_fix',
      guarantee: 'to_sign',
      team: 'ready',
      quality: 'not_needed',
    });
    expect(itemsOf(states)).toHaveLength(6);
    expect(missingItems(states)).toEqual(['letter', 'rup', 'guarantee']);
  });
});
