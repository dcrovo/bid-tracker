import { Presented, dotsOf } from './results.model';

const offer = (id: string, stage: string, bidders: number | null) =>
  ({ opportunity: { id }, pursuit: { stage, bidders } }) as Presented;

describe('the dots of the results', () => {
  it('stacks the offers with as many bidders and leaves out what is not known', () => {
    const dots = dotsOf([
      offer('a', 'won', 3),
      offer('b', 'lost', 3),
      offer('c', 'submitted', 3),
      offer('d', 'lost', null),
    ]);
    expect(dots.map(({ id, level }) => [id, level])).toEqual([
      ['a', 0],
      ['b', 1],
    ]);
  });
});
