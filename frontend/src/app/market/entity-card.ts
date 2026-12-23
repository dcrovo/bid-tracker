import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { briefly, entityName, inMillions, readable } from '../bids/bid-text';
import { Opportunity } from '../bids/bid.model';
import { dayOf, monthOf, shortMomentOf } from '../bids/dates';
import { problemOf } from '../problem';
import { counted, fill, texts } from '../texts';
import {
  Contact,
  FollowUp,
  MarketGroup,
  Moment,
  NO_FOLLOW_UP,
  Planned,
  amountOf,
  inWords,
} from './market.model';

const words = texts.mercado;
const SHOWN = 4;
const WORK_LENGTH = 95;

const CONTACTS: { value: Contact; name: string }[] = [
  { value: 'none', name: words.e0 },
  { value: 'talked', name: words.e1 },
  { value: 'offered', name: words.e2 },
  { value: 'hired', name: words.e3 },
];

/** One entity: what it is buying, and what the company knows about it. */
@Component({
  selector: 'app-entity-card',
  templateUrl: './entity-card.html',
  styleUrl: './entity-card.css',
})
export class EntityCard {
  private readonly http = inject(HttpClient);
  readonly entity = input.required<MarketGroup>();
  readonly moment = input.required<Moment>();
  readonly contractType = input.required<string>();
  readonly followUp = input<FollowUp>();
  readonly changed = output();

  protected readonly words = words;
  protected readonly remove = texts.empresa.quitar;
  protected readonly entityName = entityName;
  protected readonly problem = signal('');
  /** What people wrote shows at once, and is what the next change starts from. */
  protected readonly known = linkedSignal(() => this.followUp() ?? NO_FOLLOW_UP);
  private lastSave: Promise<unknown> = Promise.resolve();
  protected readonly contacts = CONTACTS;
  protected readonly notes = computed(() =>
    this.known().notes.map((note) => ({ ...note, day: dayOf(note.writtenOn) })),
  );

  private readonly query = computed(() => ({
    entity: this.entity().key,
    contract_type: this.contractType(),
  }));
  private readonly bids = httpResource<Opportunity[]>(() =>
    ['open', 'drafts'].includes(this.moment().stage)
      ? { url: '/api/market/bids', params: this.query() }
      : undefined,
  );
  private readonly planned = httpResource<Planned>(() =>
    this.moment().stage === 'planned'
      ? { url: '/api/market/planned', params: { ...this.query(), limit: SHOWN } }
      : undefined,
  );

  protected readonly works = computed(() => {
    if (this.moment().stage === 'planned') {
      const purchases = this.planned.hasValue() ? this.planned.value().purchases : [];
      return purchases.map((item) => ({
        id: item.id,
        name: cut(readable(item.description)),
        value: inMillions(item.value),
        when: item.month
          ? fill(words.inicio, {
              month: monthOf(new Date(Date.UTC(item.year, item.month - 1, 15))),
              year: item.year,
            })
          : fill(words.inicioSinMes, { year: item.year }),
        warning: item.valueWarning,
        url: null,
      }));
    }
    const stages = this.moment().stage === 'drafts' ? ['draft'] : ['offers', 'interest'];
    return (this.bids.hasValue() ? this.bids.value() : [])
      .filter((bid) => stages.includes(bid.stage))
      .slice(0, SHOWN)
      .map((bid) => ({
        id: bid.id,
        name: briefly(bid, WORK_LENGTH),
        value: inMillions(bid.estimatedValue),
        when: fill(bid.stage === 'offers' ? words.cierra : words.proxima, {
          date: shortMomentOf(bid.deadline),
        }).replace(/\.\.$/, '.'),
        warning: bid.valueWarning,
        url: bid.url,
      }));
  });

  protected readonly summary = computed(() => {
    const moment = this.moment();
    const { value, count } = amountOf(this.entity(), moment);
    if (!count) return words.sinObrasEntidad;
    if (moment.stage === 'awarded') {
      return counted(words.contrato, count, { value: inWords(value) });
    }
    const text = value
      ? counted(words.tiene, count, { value: inWords(value) })
      : counted(words.sinValor, count);
    return count > SHOWN ? `${text} ${words.cuatro}` : text;
  });

  protected addNote(input: HTMLInputElement): void {
    const text = input.value.trim();
    if (!text) return;
    const writtenOn = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    void this.save({ notes: [{ writtenOn, text }, ...this.known().notes] }).then((isSaved) => {
      if (isSaved) input.value = '';
    });
  }

  protected removeNote(position: number): void {
    void this.save({ notes: this.known().notes.filter((_, index) => index !== position) });
  }

  /** One after another, so the order on the server is the order in which people wrote. */
  protected save(change: Partial<FollowUp>): Promise<boolean> {
    const url = `/api/market/follow-ups/${encodeURIComponent(this.entity().key)}`;
    const changed = { ...this.known(), ...change };
    this.known.set(changed);
    const saved = this.lastSave.then(() => this.send(url, changed));
    this.lastSave = saved;
    return saved;
  }

  private async send(url: string, followUp: FollowUp): Promise<boolean> {
    this.problem.set('');
    try {
      await firstValueFrom(this.http.put(url, followUp));
      return true;
    } catch (error) {
      this.problem.set(problemOf(error));
      return false;
    } finally {
      this.changed.emit();
    }
  }
}

function cut(text: string): string {
  return text.length <= WORK_LENGTH
    ? text
    : `${text.slice(0, text.lastIndexOf(' ', WORK_LENGTH))}…`;
}
