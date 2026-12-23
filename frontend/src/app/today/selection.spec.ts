import { Match, Pursuit } from '../bids/bid.model';
import { candidates, choose } from './selection';

const NOW = new Date('2026-12-22T12:00:00Z');

const OTHER_VALUE = [{ name: 'value', points: 0, maxPoints: 20 }];

function bid(days: number, changes: object = {}, stage = 'offers'): Match {
  const deadline = new Date(NOW.getTime() + days * 86_400_000).toISOString();
  return {
    criteria: [],
    pursuit: null,
    opportunity: { deadline, stage },
    ...changes,
  } as unknown as Match;
}

describe('the bids of the day', () => {
  it('leaves out what cannot be entered, was discarded or does not fit', () => {
    const fits = bid(2);
    const preparing = bid(
      1,
      { pursuit: { stage: 'preparing' } as Pursuit, criteria: OTHER_VALUE },
      'interest_closed',
    );
    const others = [
      bid(-1),
      bid(2, { pursuit: { stage: 'discarded' } as Pursuit }),
      bid(2, { criteria: OTHER_VALUE }),
      bid(2, {}, 'interest_closed'),
    ];
    expect(candidates([fits, ...others, preparing], NOW)).toEqual([preparing, fits]);
  });

  it('shows some of every band, and always what is being prepared', () => {
    const soon = Array.from({ length: 20 }, () => bid(0.5));
    const [later, last, preparing] = [
      bid(5),
      bid(20),
      bid(25, { pursuit: { stage: 'preparing' } as Pursuit }),
    ];
    const chosen = choose([...soon, later, last, preparing], NOW);
    expect(chosen).toHaveLength(10);
    expect(chosen.slice(-3)).toEqual([later, last, preparing]);
  });
});
