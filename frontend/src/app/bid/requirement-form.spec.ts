import { Requirement } from './bid.store';
import { draftOf, requirementOf } from './requirement-form';
import { readText } from './requirement-text';

const READ: Requirement = {
  kind: 'financial',
  indicator: 'liquidity',
  limit: '1.2',
  alternatives: [],
  source: { document: 'pliego.pdf', page: 9, quote: 'Índice de liquidez 1.2' },
  isTyped: false,
  asRead: null,
};

describe('correcting a requirement', () => {
  const write = (limit: string, before: Requirement) =>
    requirementOf({ ...draftOf(before), limit }, before);

  it('keeps what the documents say beside what a person wrote', () => {
    const typed = write('9', READ);
    expect(typed).toMatchObject({ limit: '9', isTyped: true, asRead: READ });
    expect(readText(typed.asRead!)).toBe('1,2');
    expect(write('8', typed).asRead).toEqual(READ);
  });

  it('is not typed any more when it says the same again', () => {
    expect(write('1.2', write('9', READ))).toMatchObject({ isTyped: false, asRead: null });
    expect(write('1.20', READ).isTyped).toBe(false);
  });

  it('says that a new one was typed, even with a quote', () => {
    const added = requirementOf({ ...draftOf(READ), limit: '1.5' }, null);
    expect(added).toMatchObject({ isTyped: true, asRead: null });
    expect(write('2', added).asRead).toBeNull();
  });

  it('does not count checking it as changing it', () => {
    const other: Requirement = {
      kind: 'other',
      description: 'Póliza',
      isMet: null,
      note: '',
      source: READ.source,
      isTyped: false,
      asRead: null,
    };
    expect(requirementOf({ ...draftOf(other), isMet: true }, other).isTyped).toBe(false);
  });

  it('settles which of two limits applies', () => {
    const doubtful = { ...READ, alternatives: ['1.5'] } as Requirement;
    const settled = write('1.2', doubtful);
    expect(settled.isTyped).toBe(true);
    expect(readText(settled.asRead!)).toBe('1,2 / 1,5');
  });
});
