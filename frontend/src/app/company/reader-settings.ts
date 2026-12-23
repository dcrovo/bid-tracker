import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { Session } from '../session/session';
import { fill, texts } from '../texts';
import { Provider } from './company.model';
import { CompanyStore } from './company.store';

const words = texts.empresa;

/** The model that reads the terms, with a key of the company. */
@Component({
  selector: 'app-reader-settings',
  template: `
    <h2>{{ words.ia }}</h2>
    <p class="muted">{{ words.iaTexto }}</p>
    @if (company.reader(); as reader) {
      @if (reader.provider) {
        <p>
          <b>{{ active() }}</b>
        </p>
        @if (isAdmin()) {
          <button type="button" class="link" (click)="company.forgetReader()">
            {{ words.iaQuitar }}
          </button>
        }
      } @else if (!reader.providers.length) {
        <p>{{ words.iaApagada }}</p>
      } @else if (!isAdmin()) {
        <p>{{ words.iaSinActivar }}</p>
      } @else {
        <form (submit)="$event.preventDefault(); next()">
          <label
            >{{ words.iaProveedor }}
            <select #choice (change)="provider.set($any(choice.value)); models.set([])">
              @for (option of reader.providers; track option) {
                <option [value]="option" [selected]="option === provider()">
                  {{ names[option] }}
                </option>
              }
            </select>
          </label>
          @if (provider() !== 'local') {
            <label
              >{{ words.iaClave }}
              <input
                #secret
                type="password"
                autocomplete="off"
                required
                maxlength="500"
                [value]="key()"
                (input)="key.set(secret.value); models.set([])"
              />
            </label>
            <small>{{ words.iaClaveAyuda }}</small>
          }
          @if (models().length) {
            <label
              >{{ words.iaModelo }}
              <select #list (change)="model.set(list.value)">
                @for (name of models(); track name) {
                  <option [value]="name" [selected]="name === model()">{{ name }}</option>
                }
              </select>
            </label>
          }
          <button type="submit" class="button" [disabled]="company.isBusy()">
            {{ models().length ? words.iaActivar : words.iaModelos }}
          </button>
        </form>
      }
    }
  `,
  styleUrl: './card.css',
  styles: `
    p {
      margin-top: 10px;
    }
  `,
})
export class ReaderSettings {
  protected readonly company = inject(CompanyStore);
  private readonly session = inject(Session);

  protected readonly words = words;
  protected readonly names: Record<Provider, string> = words.iaProveedores;
  protected readonly isAdmin = computed(() => !!this.session.user()?.isAdmin);
  protected readonly provider = linkedSignal<Provider>(
    () => this.company.reader()?.providers[0] ?? 'claude',
  );
  protected readonly key = signal('');
  protected readonly models = signal<string[]>([]);
  protected readonly model = linkedSignal(() => this.models()[0] ?? '');
  protected readonly active = computed(() => {
    const reader = this.company.reader();
    if (!reader?.provider) return '';
    return fill(words.iaActiva, { provider: this.names[reader.provider], model: reader.model });
  });

  /** First the models the key can use, and then the one that was chosen. */
  protected async next(): Promise<void> {
    if (!this.models().length) {
      this.models.set((await this.company.modelsOf(this.provider(), this.key())) ?? []);
    } else if (await this.company.chooseReader(this.provider(), this.model(), this.key())) {
      this.key.set('');
      this.models.set([]);
    }
  }
}
