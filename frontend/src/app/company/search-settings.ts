import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Bids } from '../bids/bids';
import { problemOf } from '../problem';
import { texts } from '../texts';
import { CONTRACT_TYPES, DEPARTMENTS, MODALITIES } from './secop-lists';

interface Settings {
  contractTypes: string[];
  keywords: string[];
  excludedKeywords: string[];
  departments: string[];
  modalities: string[];
  minValue: string | null;
  maxValue: string | null;
}

const words = texts.empresa;
const SETTINGS_URL = '/api/settings';
const MILLION = 1_000_000;

/** What makes a bid worth showing to this company. */
@Component({
  selector: 'app-search-settings',
  templateUrl: './search-settings.html',
  styleUrls: ['./card.css', './search-settings.css'],
})
export class SearchSettings {
  private readonly http = inject(HttpClient);
  private readonly bids = inject(Bids);
  private readonly data = httpResource<Settings>(() => SETTINGS_URL);

  protected readonly words = words;
  protected readonly settings = computed(() =>
    this.data.hasValue() ? this.data.value() : undefined,
  );
  protected readonly message = signal('');
  protected readonly problem = signal('');

  protected readonly groups = computed(() => {
    const settings = this.settings();
    if (!settings) return [];
    const group = (name: string, title: string, known: string[], chosen: string[]) => ({
      name,
      title,
      options: [...new Set([...known, ...chosen])].map((value) => ({
        value,
        isChosen: chosen.includes(value),
      })),
    });
    return [
      group('contractTypes', words.tiposContrato, CONTRACT_TYPES, settings.contractTypes),
      group('modalities', words.modalidades, MODALITIES, settings.modalities),
      group('departments', words.zonas, DEPARTMENTS, settings.departments),
    ];
  });

  protected inMillions(value: string | null): string {
    return value === null ? '' : String(Number(value) / MILLION);
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.target as HTMLFormElement);
    const all = (name: string) => data.getAll(name).map(String);
    const list = (name: string) =>
      String(data.get(name))
        .split(',')
        .map((word) => word.trim())
        .filter(Boolean);
    const amount = (name: string) =>
      data.get(name) ? String(Math.round(Number(data.get(name)) * MILLION)) : null;
    const settings: Settings = {
      contractTypes: all('contractTypes'),
      modalities: all('modalities'),
      departments: all('departments'),
      keywords: list('keywords'),
      excludedKeywords: list('excludedKeywords'),
      minValue: amount('minValue'),
      maxValue: amount('maxValue'),
    };
    this.message.set('');
    this.problem.set(mistakeIn(settings));
    if (this.problem()) return;
    try {
      await firstValueFrom(this.http.put(SETTINGS_URL, settings));
      this.message.set(words.guardado);
      this.bids.data.reload();
    } catch (error) {
      this.problem.set(problemOf(error));
    }
  }
}

function mistakeIn({ contractTypes, keywords, minValue, maxValue }: Settings): string {
  if (!contractTypes.length && !keywords.length) return words.faltaTipo;
  if (minValue && maxValue && Number(minValue) > Number(maxValue)) return words.rangoMal;
  return '';
}
