import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { durationOf, entityName, pesos } from '../bids/bid-text';
import { BidState, ItemStatus, MEMBER_ITEMS, OfferItem } from '../bids/bid.model';
import { calendarDays, longDayOf } from '../bids/dates';
import { itemsOf, missingItems } from '../bids/tasks';
import { CompanyStore } from '../company/company.store';
import { Session } from '../session/session';
import { fill, texts } from '../texts';
import { FileDrop } from '../ui/file-drop';
import { Fold } from '../ui/fold';
import { BidHeading, ITEM_NAMES } from './bid-heading';
import { BidStore, Consortium } from './bid.store';
import { expiryOf } from './expiry';
import { PriceForm } from './price-form';
import { totalOf } from './price';

const words = texts.documentos;

const STATUS: Record<ItemStatus, { name: string; tone: string }> = {
  missing: { name: words.falta, tone: 'not_met' },
  to_sign: { name: words.porFirmar, tone: 'unknown' },
  to_fix: { name: words.porCorregir, tone: 'unknown' },
  ready: { name: words.listo, tone: 'met' },
  apart: { name: words.aparte, tone: 'muted' },
  not_needed: { name: words.noVa, tone: 'muted' },
};
/** What the app can write in Word. */
const LETTERS: Partial<Record<OfferItem, string>> = {
  letter: 'offer',
  experience: 'experience',
  residual_capacity: 'capacity',
  guarantee: 'guarantee',
};

/** The documents of an offer, in the order SECOP asks for them. */
@Component({
  selector: 'app-documents',
  imports: [BidHeading, FileDrop, NgTemplateOutlet, PriceForm, RouterLink],
  templateUrl: './documents.html',
  styleUrl: './documents.css',
})
export class Documents {
  protected readonly store = inject(BidStore);
  private readonly company = inject(CompanyStore);
  private readonly session = inject(Session);

  /** The document to open, when a link asks for one. */
  readonly documento = input<OfferItem>();

  protected readonly words = words;
  protected readonly texts = texts.requisitos;
  protected readonly bid = computed(() => this.store.bid() as BidState);
  protected readonly items = computed(() =>
    itemsOf(this.bid()).map((key, index) => ({
      key,
      number: index + 1,
      name: ITEM_NAMES[key],
      ...this.statusOf(key),
    })),
  );
  /** Opens on the first that is not ready, and stays there when it changes. */
  protected readonly selected = linkedSignal<unknown, OfferItem>({
    source: computed(() => [this.store.id(), this.documento()]),
    computation: () => {
      return this.documento() ?? untracked(() => missingItems(this.bid()))[0] ?? 'letter';
    },
  });
  protected readonly fold = new Fold(computed(() => !!this.documento()));
  protected readonly isComplete = computed(() => !missingItems(this.bid()).length);
  protected readonly name = computed(() => ITEM_NAMES[this.selected()]);
  /** What a person can say of a document. Only its file makes it ready. */
  protected readonly choices = computed(() => {
    const apart = { value: 'apart', name: words.subirAparte };
    if (this.selected() === 'letter' || this.selected() === 'price') return [apart];
    return [
      { value: 'to_sign', name: words.porFirmar },
      { value: 'to_fix', name: words.porCorregir },
      apart,
      { value: 'not_needed', name: words.noVa },
    ];
  });
  protected readonly chosen = computed(() => this.bid().pursuit?.items[this.selected()] ?? '');

  protected readonly help = computed(() => {
    const item = this.selected();
    if (item === 'letter' || item === 'price') return '';
    const value = this.bid().opportunity.estimatedValue;
    const help = fill(words.ayudas[item], {
      value: value ? pesos(value / 10) : texts.general.sinPresupuesto,
    });
    return this.partners().length && this.hasMembers() ? `${help} ${words.ayudaSocios}` : help;
  });
  protected readonly dropHint = computed(
    () =>
      ({ letter: words.cartaArchivo, price: words.adjuntarPresupuesto })[
        this.selected() as string
      ] ?? '',
  );
  protected readonly letterUrl = computed(() => {
    const letter = LETTERS[this.selected()];
    return letter && `${this.store.url()}/letters/${letter}`;
  });

  protected readonly consortium = computed(() => this.store.details()?.consortium);
  protected readonly partners = computed(
    () => this.consortium()?.partners.map((partner) => partner.name) ?? [],
  );
  private readonly hasMembers = computed(() => MEMBER_ITEMS.includes(this.selected()));
  /** Whose papers are asked for, and which of them has not handed in the selected one. */
  protected readonly members = computed(() => {
    if (!this.partners().length || !this.hasMembers()) return [];
    const has = (member: string) =>
      this.files().some(
        (file) => (file.member ?? '') === member && file.hasFile && !file.isExpired,
      );
    return [
      { value: '', name: this.session.user()?.companyName ?? '', isMissing: !has('') },
      ...this.partners().map((name) => ({ value: name, name, isMissing: !has(name) })),
    ];
  });
  protected readonly member = linkedSignal(
    () => this.members().find((member) => member.isMissing)?.value ?? '',
  );

  /** The files of this bid; without any, the paper the company keeps for every offer. */
  protected readonly files = computed(() => {
    const item = this.selected();
    const own = this.store.details()?.documents.filter((document) => document.kind === item) ?? [];
    const uploaded = own
      .filter(({ member }) => !member || this.partners().includes(member))
      .map((file) => ({
        ...file,
        isOwn: true,
        isExpired: false,
        note: file.member ? fill(words.deEsteSocio, { member: file.member }) : words.deEstaOferta,
      }));
    if (uploaded.some((file) => !file.member)) return uploaded;
    // A paper has to be valid on the closing day.
    const closing = new Date(Math.max(Date.now(), Date.parse(this.bid().opportunity.deadline)));
    const papers = this.company
      .papers()
      .filter((paper) => paper.kind === item)
      .map((file) => {
        const { expiresOn } = file;
        const isExpired = !!expiresOn && calendarDays(closing, expiresOn) < 0;
        const expiry = !expiresOn
          ? ''
          : isExpired
            ? expiryOf(expiresOn)
            : fill(texts.empresa.vence, { date: longDayOf(expiresOn) });
        return {
          ...file,
          member: null,
          isOwn: false,
          isExpired,
          note: [words.deEmpresa, expiry, file.hasFile ? '' : words.faltaArchivo]
            .filter(Boolean)
            .join('. '),
        };
      });
    return [...papers, ...uploaded];
  });

  protected readonly fields = computed(() => {
    const { opportunity, pursuit } = this.bid();
    const profile = this.company.profile();
    const bidder = profile?.legalName || this.session.user()?.companyName || '';
    const [secop, company] = [words.fuenteSecop, words.fuenteEmpresa];
    const price = pursuit?.price;
    return [
      { name: words.entidad, value: entityName(opportunity.entity), source: secop },
      { name: words.proceso, value: opportunity.reference, source: secop },
      ...(this.partners().length
        ? [
            {
              name: words.integrantes,
              value: [bidder, ...this.partners()].join(', '),
              source: company,
            },
          ]
        : [
            { name: words.proponente, value: bidder, source: company },
            { name: words.representante, value: profile?.legalRepresentative, source: company },
          ]),
      {
        name: words.plazo,
        value: opportunity.duration ? durationOf(opportunity) : '',
        source: secop,
      },
      {
        name: words.valor,
        value: price?.isApproved ? pesos(totalOf(price)) : '',
        source: words.fuentePrecio,
      },
    ];
  });

  /** Signing a letter with something missing takes a second press. */
  protected readonly isDoubting = linkedSignal({ source: this.selected, computation: () => false });
  protected readonly risk = texts.presentar.riesgoFirma;

  protected open(item: OfferItem, row: HTMLElement): void {
    this.fold.touch(row, item === this.selected());
    this.selected.set(item);
  }

  protected setStatus(status: string): void {
    void this.store.change({ items: { [this.selected()]: (status as ItemStatus) || null } });
  }

  protected setConsortium(change: Partial<Consortium>): void {
    void this.store.saveConsortium(change);
  }

  protected setPolicy(policyNumber: string): void {
    const pursuit = this.bid().pursuit;
    if (policyNumber.trim() === (pursuit?.policyNumber ?? '')) return;
    void this.store.change({ policyNumber: policyNumber.trim(), isLetterSigned: false });
  }

  protected toggleSignature(): void {
    const pursuit = this.bid().pursuit;
    const consortium = this.consortium();
    const isUnnamed =
      this.partners().length > 0 && !(consortium?.name && consortium.representative);
    const isMissing =
      isUnnamed || !pursuit?.policyNumber || this.fields().some((field) => !field.value);
    if (!pursuit?.isLetterSigned && isMissing && !this.isDoubting()) {
      this.isDoubting.set(true);
      return;
    }
    this.isDoubting.set(false);
    void this.store.change({ isLetterSigned: !pursuit?.isLetterSigned });
  }

  private statusOf(key: OfferItem): { status: string; tone: string } {
    const { name, tone } = STATUS[this.bid().items[key] ?? 'missing'];
    const { isLetterSigned, price } = this.bid().pursuit ?? {};
    if (
      tone === 'not_met' &&
      (key === 'price' ? price?.isApproved : key === 'letter' && isLetterSigned)
    )
      return { status: words.faltaArchivo, tone };
    if (key === 'price' && tone === 'not_met') return { status: words.faltaPrecio, tone };
    if (key === 'price' && tone === 'met') return { status: words.precioAprobado, tone };
    if (key === 'letter' && tone === 'met') return { status: words.firmada, tone };
    return { status: name, tone };
  }
}
