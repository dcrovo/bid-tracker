import { Match } from '../bids/bid.model';
import { candidates, choose } from './selection';

const NOW = new Date('2026-12-22T12:00:00Z');

function bid(days: number, changes: object = {}, stage = 'offers'): Match {
  const deadline = new Date(NOW.getTime() + days * 86_400_000).toISOString();
  return { score: 100, decision: null, opportunity: { deadline, stage }, ...changes } as Match;
}

describe('the bids of the day', () => {
  it('leaves out what cannot be entered, was discarded or does not fit', () => {
    const fits = bid(2);
    const preparing = bid(1, { decision: 'interested', score: 60 }, 'interest_closed');
    const others = [
      bid(-1),
      bid(2, { decision: 'discarded' }),
      bid(2, { score: 80 }),
      bid(2, {}, 'interest_closed'),
    ];
    expect(candidates([fits, ...others, preparing], NOW)).toEqual([preparing, fits]);
  });

  it('shows some of every band, and always what is being prepared', () => {
    const soon = Array.from({ length: 20 }, () => bid(0.5));
    const [later, last, preparing] = [bid(5), bid(20), bid(25, { decision: 'interested' })];
    const chosen = choose([...soon, later, last, preparing], NOW);
    expect(chosen).toHaveLength(10);
    expect(chosen.slice(-3)).toEqual([later, last, preparing]);
  });
});
