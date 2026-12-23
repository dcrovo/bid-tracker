import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, tap } from 'rxjs';
import { BidState, OfferItem, Outcome, PursuitChange } from '../bids/bid.model';
import { Bids, bidUrl } from '../bids/bids';
import { problemOf } from '../problem';
import { refresher } from '../refresh';

export interface Source {
  document: string;
  page: number;
  quote: string;
}

export type Indicator =
  | 'liquidity'
  | 'debt'
  | 'interest_coverage'
  | 'return_on_equity'
  | 'return_on_assets'
  | 'working_capital'
  | 'equity';

export type Requirement = {
  source: Source | null;
  /** A person wrote it or changed it. */
  isTyped: boolean;
  /** What was read in the documents before a person changed it. */
  asRead: Requirement | null;
} & (
  | { kind: 'financial'; indicator: Indicator; limit: string; alternatives?: string[] }
  | {
      kind: 'experience';
      budgetSmmlv: string;
      tiers: { maxContracts: number; budgetPercentage: string }[];
      unspscCodes: string[];
    }
  | { kind: 'other'; description: string; isMet: boolean | null; note: string }
);

export interface Finding {
  requirement: Requirement;
  outcome: Outcome;
  explanation: string;
  have: string | null;
  need: string | null;
}

export interface StoredDocument {
  id: number;
  name: string;
  size: number;
  pageCount: number;
  hasText: boolean;
  kind: string | null;
  /** The partner it belongs to. */
  member: string | null;
  expiresOn: string | null;
  hasFile: boolean;
}

export interface Partner {
  name: string;
  share: string;
}

export interface Consortium {
  partners: Partner[];
  name: string;
  representative: string;
}

/** A file of the download, already numbered. */
export interface PackedFile {
  name: string;
  item: OfferItem;
  member: string | null;
  /** Only when it is no longer valid on the closing day. */
  expiresOn: string | null;
}

export interface BidDetails extends BidState {
  assessment: { outcome: Outcome; findings: Finding[] };
  consortium: Consortium;
  documents: StoredDocument[];
  package: PackedFile[];
}

/** One bid, with everything the company knows and did about it. */
@Injectable()
export class BidStore {
  private readonly http = inject(HttpClient);
  private readonly bids = inject(Bids);

  readonly id = signal<string | undefined>(undefined);
  readonly url = computed(() => bidUrl(this.id() ?? ''));
  readonly data = httpResource<BidDetails>(() => (this.id() ? this.url() : undefined));
  private readonly refresh = refresher(this.data);
  readonly details = computed(() => (this.data.hasValue() ? this.data.value() : undefined));
  /** What the list already knows is shown while the rest arrives. */
  readonly bid = computed<BidState | undefined>(
    () =>
      this.details() ?? this.bids.matches().find(({ opportunity }) => opportunity.id === this.id()),
  );
  readonly problem = signal('');
  readonly isSaving = signal(false);

  change(change: PursuitChange): Promise<boolean> {
    return this.save(this.http.patch(`${this.url()}/pursuit`, change));
  }

  forget(): Promise<boolean> {
    return this.save(this.http.delete(`${this.url()}/pursuit`));
  }

  saveRequirements(requirements: Requirement[]): Promise<boolean> {
    return this.save(this.http.put(`${this.url()}/requirements`, requirements));
  }

  /** What is not sent stays as it was. */
  saveConsortium(change: Partial<Consortium>): Promise<boolean> {
    const consortium = { ...this.details()?.consortium, ...change };
    return this.save(this.http.put(`${this.url()}/consortium`, consortium));
  }

  /** Without an item, it is one of the files of SECOP. Without a member, it is of the company. */
  upload(file: File, item?: OfferItem, member?: string | null): Promise<boolean> {
    const form = new FormData();
    form.set('file', file);
    if (item) form.set('item', item);
    if (member) form.set('member', member);
    return this.save(this.http.post(`${this.url()}/documents`, form));
  }

  /** How many requirements the company's model added, or null when it could not read. */
  async readWithModel(): Promise<number | null> {
    let added = null;
    const reading = this.http
      .post<{ added: number }>(`${this.url()}/reading`, null)
      .pipe(tap((answer) => (added = answer.added)));
    await this.save(reading);
    return added;
  }

  deleteDocument(id: number): Promise<boolean> {
    return this.save(this.http.delete(`/api/documents/${id}`));
  }

  private async save(request: Observable<unknown>): Promise<boolean> {
    this.problem.set('');
    this.isSaving.set(true);
    try {
      await firstValueFrom(request);
      return true;
    } catch (error) {
      this.problem.set(problemOf(error));
      return false;
    } finally {
      this.isSaving.set(false);
      this.refresh();
      this.bids.refresh();
    }
  }
}
