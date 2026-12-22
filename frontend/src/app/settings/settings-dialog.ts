import { HttpClient, httpResource } from '@angular/common/http';
import {
  Component,
  ElementRef,
  computed,
  inject,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CompanySettings } from './settings.model';
import { TagList } from './tag-list';

const URL = '/api/settings';
const MILLION = 1_000_000;

/** What the company looks for, edited as a sentence. */
@Component({
  selector: 'app-settings-dialog',
  imports: [TagList],
  templateUrl: './settings-dialog.html',
  styleUrl: './settings-dialog.css',
})
export class SettingsDialog {
  readonly saved = output<void>();

  protected readonly contractTypes = [
    'Obra',
    'Interventoría',
    'Consultoría',
    'Prestación de servicios',
    'Suministros',
  ];
  protected readonly modalities = [
    'Licitación pública',
    'Concurso de méritos',
    'Selección abreviada',
    'Mínima cuantía',
    'Contratación régimen especial',
  ];

  private readonly http = inject(HttpClient);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly stored = httpResource<CompanySettings>(() => URL);
  protected readonly draft = linkedSignal(() =>
    this.stored.hasValue() ? this.stored.value() : null,
  );
  protected readonly isSaving = signal(false);
  protected readonly hasFailed = signal(false);

  protected readonly problem = computed(() => {
    const draft = this.draft();
    if (!draft) return null;
    if (!draft.contractTypes.length && !draft.keywords.length) {
      return 'Agrega al menos un tipo de contrato o una palabra clave.';
    }
    if (draft.minValue && draft.maxValue && Number(draft.minValue) > Number(draft.maxValue)) {
      return 'El valor mínimo no puede superar el máximo.';
    }
    return null;
  });

  open(): void {
    this.hasFailed.set(false);
    this.stored.reload();
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected change(changes: Partial<CompanySettings>): void {
    this.draft.update((draft) => draft && { ...draft, ...changes });
  }

  protected inMillions(pesos: string | null): string {
    return pesos ? String(Number(pesos) / MILLION) : '';
  }

  protected fromMillions(millions: string): string | null {
    return millions ? String(Math.round(Number(millions) * MILLION)) : null;
  }

  protected save(): void {
    this.isSaving.set(true);
    this.hasFailed.set(false);
    this.http.put(URL, this.draft()).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.close();
        this.saved.emit();
      },
      error: () => {
        this.isSaving.set(false);
        this.hasFailed.set(true);
      },
    });
  }
}
