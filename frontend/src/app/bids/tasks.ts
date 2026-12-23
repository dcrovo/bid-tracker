import { counted, texts } from '../texts';
import { BidState, OFFER_ITEMS, OfferItem, TaskKey } from './bid.model';

export interface Task {
  key: TaskKey;
  title: string;
  why: string;
  /** The screen of the bid where it gets done. */
  screen: 'decidir' | 'requisitos' | 'documentos' | 'presentar';
  /** Whether a person says when it is done. The rest ends when its documents are ready. */
  isTold: boolean;
}

const words = texts.tareas;

const TASKS: Record<TaskKey, Omit<Task, 'key' | 'isTold'>> = {
  decide: { title: words.decidir, why: '', screen: 'decidir' },
  register_interest: { title: words.interes, why: words.interesTexto, screen: 'requisitos' },
  find_partner: { title: words.socio, why: words.socioTexto3, screen: 'requisitos' },
  get_files: { title: words.bajarPliego, why: words.bajarPliegoTexto, screen: 'requisitos' },
  guarantee: { title: words.poliza, why: words.polizaTexto, screen: 'documentos' },
  price: { title: words.precio, why: words.precioTexto, screen: 'documentos' },
  documents: { title: words.documentos, why: '', screen: 'documentos' },
  sign: { title: words.firmar, why: '', screen: 'documentos' },
  submit: { title: words.subir, why: words.subirTexto2, screen: 'presentar' },
};

const TOLD: TaskKey[] = ['register_interest', 'find_partner', 'get_files'];

const WHY_DECIDE: Record<BidState['opportunity']['stage'], string> = {
  offers: '',
  interest: words.decidirTexto,
  interest_closed: texts.mercado.soloInteres,
  draft: texts.orbita.sigBorrador,
  unpublished: texts.general.sinPublicar,
  unknown: texts.general.sinFase,
};

export function tasksOf(bid: BidState): Task[] {
  return bid.tasks.map((key) => ({
    key,
    ...TASKS[key],
    why: TASKS[key].why || whyOf(bid, key),
    isTold: TOLD.includes(key),
  }));
}

/** The documents this offer needs, in the order SECOP asks for them. */
export function itemsOf(bid: BidState): OfferItem[] {
  return OFFER_ITEMS.filter((item) => item in bid.items);
}

export function missingItems(bid: BidState): OfferItem[] {
  const done = ['ready', 'apart', 'not_needed'];
  return itemsOf(bid).filter((item) => !done.includes(bid.items[item] ?? ''));
}

function whyOf(bid: BidState, key: TaskKey): string {
  if (key === 'decide') return WHY_DECIDE[bid.opportunity.stage];
  if (key === 'sign') return bid.tasks.length <= 2 ? words.firmarTexto : '';
  return counted(texts.orbita.sigDocumentos, missingItems(bid).length, {
    total: itemsOf(bid).length,
  });
}
