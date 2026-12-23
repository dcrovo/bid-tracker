import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { texts } from '../texts';
import { Indicator, Requirement, StoredDocument } from './bid.store';

const words = texts.requisitos;
const EMPTY = {
  kind: 'other' as Requirement['kind'],
  indicator: 'liquidity' as Indicator,
  limit: '',
  budgetSmmlv: '',
  maxContracts: 6,
  percentage: 100,
  codes: '',
  description: '',
  isMet: null as boolean | null,
  note: '',
  document: '',
  page: null as number | null,
  quote: '',
};
type Draft = typeof EMPTY;

/** Adds a requirement by hand, or corrects one that was read from the files. */
@Component({
  selector: 'app-requirement-form',
  imports: [FormsModule],
  templateUrl: './requirement-form.html',
  styleUrl: './requirement-form.css',
})
export class RequirementForm {
  /** Without one, it is new. */
  readonly requirement = input<Requirement | null>(null);
  readonly documents = input.required<StoredDocument[]>();
  readonly saved = output<Requirement>();
  readonly closed = output<void>();

  protected readonly words = words;
  protected readonly draft = linkedSignal(() => draftOf(this.requirement()));
  protected readonly message = signal('');
  protected readonly sources = computed(() => {
    const names = this.documents().map((document) => document.name);
    const quoted = this.requirement()?.source?.document;
    return quoted && !names.includes(quoted) ? [quoted, ...names] : names;
  });
  protected readonly kinds = [
    { value: 'other', name: words.tipoOtro },
    { value: 'financial', name: words.tipoIndicador },
    { value: 'experience', name: words.tipoExperiencia },
  ];
  protected readonly indicators = Object.entries(words.indicadores).map(([value, name]) => ({
    value,
    name,
  }));
  protected readonly answers = [
    { value: true, name: words.cumple, tone: 'met' },
    { value: false, name: words.noCumple, tone: 'not_met' },
    { value: null, name: words.enDuda, tone: 'unknown' },
  ];

  protected set(change: Partial<Draft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected save(): void {
    const draft = this.draft();
    const quoted = [draft.document, draft.page, draft.quote.trim()].filter(Boolean).length;
    if (draft.kind === 'other' && !draft.description.trim()) {
      this.message.set(words.faltaNombre);
    } else if (
      (draft.kind === 'financial' && draft.limit === '') ||
      (draft.kind === 'experience' && !(Number(draft.budgetSmmlv) > 0))
    ) {
      this.message.set(words.faltaValor);
    } else if (quoted === 1 || quoted === 2) {
      this.message.set(words.faltaFrase);
    } else {
      this.saved.emit(requirementOf(draft, this.requirement()));
    }
  }
}

export function draftOf(requirement: Requirement | null): Draft {
  if (!requirement) return EMPTY;
  const { source } = requirement;
  const place = {
    document: source?.document ?? '',
    page: source?.page ?? null,
    quote: source?.quote ?? '',
  };
  if (requirement.kind === 'experience') {
    const most = requirement.tiers.reduce((a, b) => (a.maxContracts > b.maxContracts ? a : b));
    return {
      ...EMPTY,
      ...place,
      kind: 'experience',
      budgetSmmlv: requirement.budgetSmmlv,
      maxContracts: most.maxContracts,
      percentage: Number(most.budgetPercentage),
      codes: requirement.unspscCodes.join(', '),
    };
  }
  return { ...EMPTY, ...place, ...requirement };
}

/** What a person wrote. What was read before stays beside it, unless both say the same. */
export function requirementOf(draft: Draft, before: Requirement | null): Requirement {
  const written = writtenOf(draft, before);
  const read = before && (before.asRead ?? (before.isTyped ? null : before));
  return read && isSame(written, read)
    ? { ...written, isTyped: false, asRead: null }
    : { ...written, isTyped: true, asRead: read };
}

/** Whether both ask for the same. What a person checked about it does not count. */
function isSame(one: Requirement, other: Requirement): boolean {
  if (one.kind === 'other' && other.kind === 'other') return one.description === other.description;
  if (one.kind === 'financial' && other.kind === 'financial') {
    const isSettled = !other.alternatives?.length;
    return (
      one.indicator === other.indicator && Number(one.limit) === Number(other.limit) && isSettled
    );
  }
  if (one.kind !== 'experience' || other.kind !== 'experience') return false;
  const figuresOf = ({ budgetSmmlv, tiers, unspscCodes }: typeof one) =>
    JSON.stringify([
      Number(budgetSmmlv),
      tiers.map((tier) => [tier.maxContracts, Number(tier.budgetPercentage)]),
      unspscCodes,
    ]);
  return figuresOf(one) === figuresOf(other);
}

function writtenOf(draft: Draft, before: Requirement | null): Requirement {
  const source =
    draft.document && draft.page && draft.quote.trim()
      ? { document: draft.document, page: draft.page, quote: draft.quote.trim() }
      : null;
  const origin = { source, isTyped: true, asRead: null };
  if (draft.kind === 'financial') {
    return {
      ...origin,
      kind: 'financial',
      indicator: draft.indicator,
      limit: String(draft.limit),
    };
  }
  if (draft.kind === 'other') {
    const { description, isMet, note } = draft;
    return { ...origin, kind: 'other', description: description.trim(), isMet, note: note.trim() };
  }
  const largest = {
    maxContracts: draft.maxContracts,
    budgetPercentage: String(draft.percentage),
  };
  const smaller =
    before?.kind === 'experience'
      ? before.tiers.filter((tier) => tier.maxContracts < largest.maxContracts)
      : [];
  return {
    ...(before?.kind === 'experience' ? before : {}),
    kind: 'experience',
    budgetSmmlv: String(draft.budgetSmmlv),
    tiers: [...smaller, largest],
    unspscCodes: draft.codes.match(/\d{6,8}/g) ?? [],
    ...origin,
  };
}
