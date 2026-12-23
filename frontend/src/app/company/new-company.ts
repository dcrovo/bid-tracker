import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { problemOf } from '../problem';
import { Session } from '../session/session';
import { counted, fill, texts } from '../texts';
import { FileDrop } from '../ui/file-drop';
import { CompanyProfile, EMPTY_PROFILE, debtOf, experienceOf, liquidityOf } from './company.model';

const words = texts.nuevaEmpresa;
const CODES_SHOWN = 6;

/** Another company for the same person, filled in from its RUP. */
@Component({
  selector: 'app-new-company',
  imports: [FileDrop, RouterLink],
  templateUrl: './new-company.html',
  styleUrl: './new-company.css',
})
export class NewCompany {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);

  protected readonly words = words;
  protected readonly back = fill(words.volver, {
    company: this.session.user()?.companyName ?? '',
  });
  protected readonly profile = signal<CompanyProfile | null>(null);
  protected readonly name = signal('');
  private rup?: FormData;
  protected readonly openBids = signal('');
  protected readonly isBusy = signal(false);
  protected readonly problem = signal('');

  protected readonly rows = computed(() => {
    const profile = this.profile();
    const statements = profile?.statements;
    const show = (value: number | null | undefined) =>
      value?.toLocaleString('es-CO', { maximumFractionDigits: 2 });
    const codes = [...new Set(profile?.contracts.flatMap((contract) => contract.unspscCodes))];
    return [
      { name: words.razonSocial, value: profile?.legalName },
      {
        name: words.codigos,
        value: codes.slice(0, CODES_SHOWN).join(', ') + (codes.length > CODES_SHOWN ? '…' : ''),
      },
      {
        name: words.experiencia,
        value:
          profile &&
          counted(words.contratos, profile.contracts.length, {
            total: experienceOf(profile).toLocaleString('es-CO', { maximumFractionDigits: 0 }),
          }),
      },
      { name: words.liquidez, value: statements && show(liquidityOf(statements)) },
      { name: words.endeudamiento, value: statements && show(debtOf(statements)) },
    ];
  });

  protected async read(files: File[]): Promise<void> {
    const form = new FormData();
    form.set('file', files[0]);
    const profile = await this.send(this.http.post<CompanyProfile>('/api/company/rup', form));
    if (!profile) return;
    this.profile.set(profile);
    this.rup = form;
    if (!this.name()) this.name.set(profile.legalName);
    const preview = await this.send(
      this.http.post<{ bids: number }>('/api/companies/preview', profile),
    );
    this.openBids.set(preview ? counted(words.hay, preview.bids) : '');
  }

  protected async create(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.name().trim()) {
      this.problem.set(words.faltaNombre);
      return;
    }
    const profile = this.profile() ?? EMPTY_PROFILE;
    await this.send(this.http.post('/api/companies', { name: this.name().trim(), profile }));
    if (this.problem()) return;
    // The new company is the current one now, and its RUP stays among its papers.
    if (this.rup) {
      this.rup.set('kind', 'rup');
      await this.send(this.http.post('/api/company/documents', this.rup));
    }
    this.session.forget();
    const user = await this.session.load();
    if (user) await this.session.switchCompany(user.companyId);
  }

  private async send<Answer>(request: Observable<Answer>): Promise<Answer | null> {
    this.isBusy.set(true);
    this.problem.set('');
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
