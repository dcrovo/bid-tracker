import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { calendarDays, longDayOf } from '../bids/dates';
import { counted, fill, texts } from '../texts';
import { FileDrop } from '../ui/file-drop';
import { PAPER_KINDS, Paper, PaperKind } from './company.model';
import { CompanyStore } from './company.store';

const words = texts.empresa;
/** Where today is on the line, and how many days it covers after today. */
const TODAY_AT = 34;
const HORIZON_DAYS = 180;
const SOON_DAYS = 15;
const UNDO_MS = 8000;
const EXPIRING: PaperKind[] = ['rup', 'incorporation', 'social_security'];

/** The papers of every offer, on a line that shows when each one expires. */
@Component({
  selector: 'app-papers',
  imports: [FileDrop],
  templateUrl: './papers.html',
  styleUrls: ['./card.css', './papers.css'],
})
export class Papers {
  protected readonly company = inject(CompanyStore);
  protected readonly words = words;
  protected readonly todayAt = TODAY_AT;
  protected readonly isAdding = signal(false);
  protected readonly kind = signal<PaperKind>('rup');
  protected readonly kinds = PAPER_KINDS.map((value) => ({ value, name: words.tipos[value] }));
  protected readonly dateHelp = computed(
    () =>
      ({ rup: words.rupFecha, incorporation: words.camaraFecha })[this.kind() as string] ??
      words.fechaOpcional,
  );

  /** Deleting waits a few seconds, so it can be undone. */
  protected readonly deleting = signal<{ id: number; name: string } | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  protected readonly rows = computed(() =>
    this.company
      .papers()
      .filter((paper) => paper.id !== this.deleting()?.id)
      .map(rowOf),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.finishDeleting());
  }

  protected async add(files: File[], expiresOn: string): Promise<void> {
    if (await this.company.addPaper(files[0], this.kind(), expiresOn)) this.isAdding.set(false);
  }

  protected remove(id: number, name: string): void {
    this.finishDeleting();
    this.deleting.set({ id, name });
    this.timer = setTimeout(() => this.finishDeleting(), UNDO_MS);
  }

  protected undo(): void {
    clearTimeout(this.timer);
    this.deleting.set(null);
  }

  private finishDeleting(): void {
    clearTimeout(this.timer);
    const paper = this.deleting();
    if (!paper) return;
    void this.company.deletePaper(paper.id).then(() => {
      if (this.deleting()?.id === paper.id) this.deleting.set(null);
    });
  }

  protected deletedText(name: string): string {
    return fill(words.eliminado, { document: name });
  }
}

function rowOf(paper: Paper) {
  const kind = words.tipos[paper.kind ?? 'other'];
  const base = {
    id: paper.id,
    hasFile: paper.hasFile,
    name: kind,
    file: paper.name,
    label: fill(words.eliminar, { document: kind }),
  };
  if (!paper.expiresOn) {
    return paper.kind && EXPIRING.includes(paper.kind)
      ? { ...base, status: words.sinFecha, tone: 'unknown', width: TODAY_AT }
      : { ...base, status: words.noVence, tone: 'calm', width: 100 };
  }
  const days = calendarDays(new Date(), paper.expiresOn);
  const end = TODAY_AT + (Math.min(days, HORIZON_DAYS) / HORIZON_DAYS) * (100 - TODAY_AT);
  if (days < 0) {
    const width = Math.min((-days / HORIZON_DAYS) * 100, TODAY_AT - 4);
    return {
      ...base,
      status: counted(words.vencido, -days),
      tone: 'not_met',
      width: TODAY_AT - width,
    };
  }
  return {
    ...base,
    status:
      days <= SOON_DAYS
        ? counted(words.venceEn, days)
        : fill(words.vence, { date: longDayOf(paper.expiresOn) }),
    tone: days <= SOON_DAYS ? 'unknown' : 'met',
    width: end,
  };
}
