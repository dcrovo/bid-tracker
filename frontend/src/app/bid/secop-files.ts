import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { CompanyStore } from '../company/company.store';
import { counted, fill, texts } from '../texts';
import { FileDrop } from '../ui/file-drop';
import { BidStore } from './bid.store';

interface PublishedFile {
  id: string;
  name: string;
  url: string;
  kind: string;
}

interface Passage {
  document: string;
  page: number;
}

const words = texts.requisitos;
const MAX_PAGES_SHOWN = 6;

/** The files the entity published, which ones are already here, and the place to drop them. */
@Component({
  selector: 'app-secop-files',
  imports: [FileDrop],
  template: `
    <div>
      <h2>{{ title() }}</h2>
      <p class="muted">{{ words.archivosAyuda }}</p>
      @if (store.bid()?.opportunity?.url; as url) {
        <a class="button quiet" [href]="url" target="_blank" rel="noopener">{{
          words.abrirSecop
        }}</a>
      }
      @if (canAsk()) {
        <button type="button" class="button" [disabled]="isAsking()" (click)="ask()">
          {{ words.leerIa }}
        </button>
        <p class="muted" aria-live="polite">{{ answer() }}</p>
      }
    </div>
    <ul>
      @for (file of files(); track file.name) {
        <li>
          @if (file.url) {
            <a [href]="file.url" target="_blank" rel="noopener">{{ file.name }}</a>
          } @else {
            <span>{{ file.name }}</span>
          }
          <span [class]="file.tone"
            >{{ file.status }}
            @if (file.id) {
              <button
                type="button"
                class="link"
                [attr.aria-label]="words.borrar + ' ' + file.name"
                (click)="store.deleteDocument(file.id)"
              >
                {{ words.borrar }}
              </button>
            }
          </span>
        </li>
      }
      @if (note(); as note) {
        <li class="muted">{{ note }}</li>
      }
    </ul>
    <app-file-drop
      [multiple]="true"
      accept=".pdf,.docx,.xlsx,.zip"
      [text]="words.soltar"
      [hint]="words.soltarAyuda"
      [busyText]="words.leyendo"
      [isBusy]="isReading()"
      (chosen)="add($event)"
    />
  `,
  styleUrl: './secop-files.css',
})
export class SecopFiles {
  protected readonly store = inject(BidStore);
  private readonly company = inject(CompanyStore);
  protected readonly words = words;
  protected readonly isReading = signal(false);

  private readonly published = httpResource<PublishedFile[]>(() =>
    this.store.id() ? `${this.store.url()}/files` : undefined,
  );
  private readonly passages = httpResource<Passage[]>(() =>
    this.uploaded().length ? `${this.store.url()}/passages` : undefined,
  );

  /** Without a kind, a document is one of the files of SECOP and not a part of the offer. */
  private readonly uploaded = computed(
    () => this.store.details()?.documents.filter((document) => !document.kind) ?? [],
  );
  private readonly needed = computed(() =>
    this.published.hasValue() ? this.published.value().filter((file) => file.kind !== 'other') : [],
  );

  protected readonly files = computed(() => {
    const passages = this.passages.hasValue() ? this.passages.value() : [];
    const uploaded = this.uploaded().map((document) => {
      const pages = passages.filter((item) => item.document === document.name);
      const list = pages.slice(0, MAX_PAGES_SHOWN).map((item) => item.page);
      const length = counted(words.paginasLeidas, document.pageCount);
      return {
        id: document.id,
        name: document.name,
        url: '',
        tone: document.hasText ? 'met' : 'unknown',
        status: !document.hasText
          ? words.escaneado
          : list.length
            ? `${length}. ${fill(words.verPaginas, { pages: list.join(', ') })}`
            : length,
      };
    });
    const missing = this.missing().map(({ name, url }) => ({
      id: 0,
      name,
      url,
      tone: 'not_met',
      status: words.falta,
    }));
    return [...uploaded, ...missing];
  });

  private readonly missing = computed(() => {
    const here = this.uploaded().map((document) => document.name);
    return this.needed().filter((file) => !here.some((name) => name.includes(stem(file.name))));
  });

  protected readonly canAsk = computed(
    () => !!this.company.reader()?.provider && this.uploaded().some((document) => document.hasText),
  );
  protected readonly isAsking = signal(false);
  protected readonly answer = signal('');

  protected readonly title = computed(() => {
    const total = this.needed().length;
    if (!total) return words.archivos;
    const missing = this.missing().length;
    return missing
      ? counted(words.faltaArchivo, missing, { total })
      : fill(words.archivosCompletos, { total });
  });

  protected readonly note = computed(() => {
    if (this.published.isLoading()) return words.buscando;
    if (!this.published.hasValue()) return words.sinLista;
    const others = this.published.value().length - this.needed().length;
    return others ? counted(words.otros, others) : '';
  });

  /** Only when someone asks for it, because the provider charges for it. */
  protected async ask(): Promise<void> {
    this.isAsking.set(true);
    this.answer.set(words.leyendoIa);
    const added = await this.store.readWithModel();
    this.isAsking.set(false);
    if (added === null) this.answer.set('');
    else this.answer.set(added ? counted(words.leidoIa, added) : words.leidoIaNada);
  }

  /** One after another, so a file with a problem does not hide behind the others. */
  protected async add(files: File[]): Promise<void> {
    this.isReading.set(true);
    for (const file of files) {
      if (!(await this.store.upload(file))) break;
    }
    this.isReading.set(false);
    this.passages.reload();
  }
}

/** Files taken out of a ZIP keep its name in front, so only the end is compared. */
function stem(name: string): string {
  return name.replace(/\.\w+$/, '');
}
