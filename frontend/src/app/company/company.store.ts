import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { problemOf } from '../problem';
import { refresher } from '../refresh';
import { CompanyProfile, Paper, PaperKind, Provider, Reader } from './company.model';

/** What the company keeps for every offer: its figures, papers and partners. */
@Injectable()
export class CompanyStore {
  private readonly http = inject(HttpClient);

  readonly profileData = httpResource<CompanyProfile>(() => '/api/company/profile');
  readonly papersData = httpResource<Paper[]>(() => '/api/company/documents');
  readonly partnersData = httpResource<Record<string, CompanyProfile>>(
    () => '/api/company/partners',
  );
  readonly readerData = httpResource<Reader>(() => '/api/company/reader');
  private readonly refreshProfile = refresher(this.profileData);
  private readonly refreshPapers = refresher(this.papersData);
  private readonly refreshPartners = refresher(this.partnersData);
  private readonly refreshReader = refresher(this.readerData);
  readonly reader = computed(() =>
    this.readerData.hasValue() ? this.readerData.value() : undefined,
  );
  readonly profile = computed(() =>
    this.profileData.hasValue() ? this.profileData.value() : undefined,
  );
  readonly papers = computed(() => (this.papersData.hasValue() ? this.papersData.value() : []));
  readonly partners = computed(() =>
    Object.entries(this.partnersData.hasValue() ? this.partnersData.value() : {}).map(
      ([name, profile]) => ({ name, profile }),
    ),
  );
  readonly problem = signal('');
  readonly isBusy = signal(false);

  /** The figures and contracts of a RUP, to be checked before they are saved. */
  readRup(file: File): Promise<CompanyProfile | null> {
    const form = new FormData();
    form.set('file', file);
    return this.send(this.http.post<CompanyProfile>('/api/company/rup', form));
  }

  async saveProfile(profile: CompanyProfile): Promise<boolean> {
    const isSaved = await this.isDone(this.http.put('/api/company/profile', profile));
    if (isSaved) this.refreshProfile();
    return isSaved;
  }

  async savePartner(name: string, profile: CompanyProfile): Promise<boolean> {
    const url = `/api/company/partners/${encodeURIComponent(name)}`;
    const isSaved = await this.isDone(this.http.put(url, profile));
    if (isSaved) this.refreshPartners();
    return isSaved;
  }

  async deletePartner(name: string): Promise<boolean> {
    const url = `/api/company/partners/${encodeURIComponent(name)}`;
    const isDeleted = await this.isDone(this.http.delete(url));
    if (isDeleted) this.refreshPartners();
    return isDeleted;
  }

  async addPaper(file: File, kind: PaperKind, expiresOn: string): Promise<boolean> {
    const form = new FormData();
    form.set('file', file);
    form.set('kind', kind);
    if (expiresOn) form.set('expires_on', expiresOn);
    const isAdded = await this.isDone(this.http.post('/api/company/documents', form));
    if (isAdded) this.refreshPapers();
    return isAdded;
  }

  async deletePaper(id: number): Promise<boolean> {
    const isDeleted = await this.isDone(this.http.delete(`/api/documents/${id}`));
    if (isDeleted) this.refreshPapers();
    return isDeleted;
  }

  /** The models a key can use, or null when the provider does not accept it. */
  modelsOf(provider: Provider, key: string): Promise<string[] | null> {
    return this.send(this.http.post<string[]>('/api/company/reader/models', { provider, key }));
  }

  async chooseReader(provider: Provider, model: string, key: string): Promise<boolean> {
    const isChosen = await this.isDone(
      this.http.put('/api/company/reader', { provider, model, key }),
    );
    if (isChosen) this.refreshReader();
    return isChosen;
  }

  async forgetReader(): Promise<void> {
    if (await this.isDone(this.http.delete('/api/company/reader'))) this.refreshReader();
  }

  private async isDone(request: Observable<unknown>): Promise<boolean> {
    await this.send(request);
    return !this.problem();
  }

  private async send<Answer>(request: Observable<Answer>): Promise<Answer | null> {
    this.problem.set('');
    this.isBusy.set(true);
    try {
      return await firstValueFrom(request);
    } catch (error) {
      this.problem.set(problemOf(error));
      return null;
    } finally {
      this.isBusy.set(false);
    }
  }
}
