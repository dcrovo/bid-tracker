import { Component, DestroyRef, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { entityName, namesOf, pesos, shortNameOf, workOf } from '../bids/bid-text';
import { BidState, ItemStatus, MEMBER_ITEMS, isInProgress } from '../bids/bid.model';
import { Bids } from '../bids/bids';
import { momentOf, timeLeft } from '../bids/dates';
import { itemsOf, missingItems } from '../bids/tasks';
import { fill, counted, texts } from '../texts';
import { FileDrop } from '../ui/file-drop';
import { ITEM_NAMES } from './bid-heading';
import { BidStore } from './bid.store';
import { expiryOf } from './expiry';
import { totalOf } from './price';

const words = texts.presentar;
const STEPS = 5;
const MINUTE = 60_000;
/** Why a file that is here still counts as missing. */
const UNREADY: Partial<Record<ItemStatus, string>> = {
  to_sign: texts.documentos.porFirmar,
  to_fix: texts.documentos.porCorregir,
};
/** The length of the ring of the drawing. */
const RING = 653.5;

/** The last five steps, one at a time, with the time left in view. */
@Component({
  selector: 'app-submit',
  imports: [FileDrop, RouterLink],
  templateUrl: './submit.html',
  styleUrl: './submit.css',
})
export class Submit {
  protected readonly store = inject(BidStore);
  private readonly bids = inject(Bids);

  protected readonly words = words;
  protected readonly texts = texts.documentos;
  protected readonly shortNameOf = shortNameOf;
  protected readonly workOf = workOf;
  protected readonly entityName = entityName;
  protected readonly pesos = pesos;
  protected readonly bid = computed(() => this.store.bid() as BidState);
  protected readonly pursuit = computed(() => this.bid().pursuit);
  protected readonly isDecided = computed(
    () => !!this.pursuit() && this.pursuit()?.stage !== 'discarded',
  );
  protected readonly step = computed(() => this.pursuit()?.submissionStep ?? 0);
  protected readonly isSent = computed(() => this.step() === STEPS);
  protected readonly ring = computed(() => `${(this.step() / STEPS) * RING} 700`);
  protected readonly progress = computed(() =>
    fill(words.avance, { count: this.step(), total: STEPS }),
  );
  protected readonly others = computed(() => {
    const bids = this.bids.matches().filter(isInProgress);
    const names = namesOf(bids.map((bid) => bid.opportunity));
    return [...names].map(([id, name]) => ({ id, name }));
  });
  /** Going on without some document takes a second press. */
  protected readonly isSkipping = linkedSignal({ source: this.step, computation: () => false });

  private readonly now = signal(Date.now());
  protected readonly closing = computed(() =>
    fill(words.cierra, { date: momentOf(this.bid().opportunity.deadline) }),
  );
  protected readonly timeLeft = computed(
    () => timeLeft(this.bid().opportunity.deadline, this.now()) || words.yaCerro,
  );

  /** The letter is signed in the second step, so until then it is not missing. */
  protected readonly missing = computed(() =>
    missingItems(this.bid())
      .filter(
        (item) => this.step() > 1 || item !== 'letter' || this.bid().items[item] !== 'to_sign',
      )
      .map((key) => ({ key, name: ITEM_NAMES[key] })),
  );
  /** Signing it like this would leave blanks in what the entity receives. */
  protected readonly hasBlanks = computed(() => {
    const { policyNumber, price } = this.pursuit() ?? {};
    const consortium = this.store.details()?.consortium;
    const isUnnamed =
      !!consortium?.partners.length && !(consortium.name && consortium.representative);
    return isUnnamed || !policyNumber || !price?.isApproved;
  });
  protected readonly missingText = computed(() => counted(words.faltan, this.missing().length));
  protected readonly riskText = computed(() => counted(words.riesgo, this.missing().length));
  protected readonly unmet = computed(() => {
    const findings = this.store.details()?.assessment.findings ?? [];
    const count = findings.filter((finding) => finding.outcome === 'not_met').length;
    return count ? counted(words.noCumplimos, count) : '';
  });
  /** What the team said it uploads to SECOP itself stays in view until the end. */
  protected readonly apart = computed(() => {
    const { items } = this.bid();
    return itemsOf(this.bid())
      .filter((item) => items[item] === 'apart')
      .map((item) => ITEM_NAMES[item]);
  });
  /** The files of the download. Those that are not ready say why. */
  protected readonly files = computed(() =>
    (this.store.details()?.package ?? []).map((file) => ({
      ...file,
      warning: file.expiresOn
        ? expiryOf(file.expiresOn)
        : (UNREADY[this.bid().items[file.item] ?? 'ready'] ?? ''),
    })),
  );
  protected readonly withoutFile = computed(() => {
    const { items } = this.bid();
    const { consortium, package: files } = this.store.details() ?? {};
    const partners = consortium?.partners.map((partner) => partner.name) ?? [];
    return itemsOf(this.bid())
      .filter((item) => !['apart', 'not_needed'].includes(items[item] ?? ''))
      .flatMap((item) =>
        [null, ...(MEMBER_ITEMS.includes(item) ? partners : [])]
          .filter((member) => !files?.some((file) => file.item === item && file.member === member))
          .map((member) =>
            member ? fill(words.deSocio, { document: ITEM_NAMES[item], member }) : ITEM_NAMES[item],
          ),
      );
  });
  protected readonly downloadText = computed(() => counted(words.p3Boton, this.files().length));
  protected readonly priceText = computed(() => {
    const price = this.pursuit()?.price;
    return price?.isApproved
      ? fill(words.precio, { value: pesos(totalOf(price)) })
      : words.sinPrecio;
  });
  protected readonly sentText = computed(() =>
    fill(words.presentadaTexto2, { receipt: this.pursuit()?.receipt ?? '' }),
  );
  protected readonly allReady = computed(() =>
    fill(words.todoListo, { total: itemsOf(this.bid()).length }),
  );

  protected readonly steps = [words.p1, words.p2, words.p3, words.p4, words.p5];

  constructor() {
    const clock = setInterval(() => this.now.set(Date.now()), MINUTE / 2);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
  }

  protected next(change = {}): void {
    void this.store.change({ submissionStep: this.step() + 1, ...change });
  }

  /** The file is the letter with its signature, so uploading it is signing it. */
  protected async uploadLetter(file: File): Promise<void> {
    if (await this.store.upload(file, 'letter')) this.next({ isLetterSigned: true });
  }

  /** A letter that is already signed does not have to be signed again. */
  protected finishReview(): void {
    this.next(this.pursuit()?.isLetterSigned ? { submissionStep: 2 } : {});
  }

  protected send(receipt: string): void {
    if (receipt.trim()) this.next({ receipt: receipt.trim(), stage: 'submitted' });
  }

  protected back(): void {
    void this.store.change({
      submissionStep: this.step() - 1,
      ...(this.isSent() ? { stage: 'preparing', receipt: '' } : {}),
      ...(this.step() === 2 ? { isLetterSigned: false } : {}),
    });
  }
}
