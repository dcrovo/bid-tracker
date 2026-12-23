import { Component, computed, inject, signal } from '@angular/core';
import { counted, texts } from '../texts';
import { FileDrop } from '../ui/file-drop';
import { EMPTY_PROFILE } from './company.model';
import { CompanyStore } from './company.store';

const words = texts.empresa;

/** The companies this one can bid with. Their RUP says what they add. */
@Component({
  selector: 'app-partners',
  imports: [FileDrop],
  template: `
    <h2 id="socios">{{ words.socios }}</h2>
    <ul>
      @for (partner of partners(); track partner.name) {
        <li>
          <div>
            <b>{{ partner.name }}</b>
            <p [class.unknown]="!partner.isRead">{{ partner.text }}</p>
          </div>
          <span class="actions">
            <button type="button" class="link" (click)="open(partner.name)">
              {{ words.subirSuRup }}
            </button>
            <button type="button" class="link" (click)="company.deletePartner(partner.name)">
              {{ words.quitar }}
            </button>
          </span>
        </li>
      } @empty {
        <li class="muted">{{ words.sinSocios }}</li>
      }
    </ul>
    <p class="muted">{{ words.sociosTexto }}</p>
    @if (reading(); as name) {
      <app-file-drop
        accept=".pdf"
        [text]="words.subirSuRup"
        [hint]="name"
        [busyText]="words.leyendoRup"
        [isBusy]="company.isBusy()"
        (chosen)="read(name, $event[0])"
      />
    }
    <form (submit)="$event.preventDefault(); add(name.value); name.value = ''">
      <label>{{ words.nombreSocio }} <input #name required maxlength="100" /></label>
      <button type="submit" class="button quiet">{{ words.agregarSocio }}</button>
    </form>
  `,
  styleUrl: './card.css',
  styles: `
    app-file-drop {
      --drop-height: 96px;

      margin-top: var(--space-m);
    }
  `,
})
export class Partners {
  protected readonly company = inject(CompanyStore);
  protected readonly words = words;
  protected readonly reading = signal('');
  protected readonly partners = computed(() =>
    this.company.partners().map(({ name, profile }) => ({
      name,
      isRead: !!profile.statements,
      text: profile.statements
        ? counted(words.socioDatos, profile.contracts.length)
        : words.faltaSuRup,
    })),
  );

  protected open(name: string): void {
    this.reading.set(this.reading() === name ? '' : name);
  }

  protected async add(name: string): Promise<void> {
    if (await this.company.savePartner(name.trim(), EMPTY_PROFILE)) this.reading.set(name.trim());
  }

  protected async read(name: string, file: File): Promise<void> {
    const rup = await this.company.readRup(file);
    if (rup && (await this.company.savePartner(name, rup))) this.reading.set('');
  }
}
