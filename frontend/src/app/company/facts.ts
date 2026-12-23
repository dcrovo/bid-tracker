import { Component, computed, inject, signal } from '@angular/core';
import { pesos } from '../bids/bid-text';
import { counted, fill, texts } from '../texts';
import { FileDrop } from '../ui/file-drop';
import {
  EMPTY_PROFILE,
  Statements,
  coverageOf,
  debtOf,
  experienceOf,
  liquidityOf,
  withRup,
} from './company.model';
import { CompanyStore } from './company.store';

const words = texts.empresa;

const ACCOUNTS: { key: keyof Statements; name: string }[] = [
  { key: 'year', name: words.anio },
  { key: 'currentAssets', name: words.activoCorriente },
  { key: 'totalAssets', name: words.activoTotal },
  { key: 'currentLiabilities', name: words.pasivoCorriente },
  { key: 'totalLiabilities', name: words.pasivoTotal },
  { key: 'operatingProfit', name: words.utilidad },
  { key: 'interestExpense', name: words.intereses },
];

/** What the company can prove. It comes from the RUP, and people can correct it. */
@Component({
  selector: 'app-facts',
  imports: [FileDrop],
  templateUrl: './facts.html',
  styleUrls: ['./card.css', './facts.css'],
})
export class Facts {
  protected readonly company = inject(CompanyStore);
  protected readonly words = words;
  protected readonly accounts = ACCOUNTS;
  protected readonly isEditing = signal(false);
  protected readonly message = signal('');
  protected readonly profile = computed(() => this.company.profile() ?? EMPTY_PROFILE);

  protected readonly rows = computed(() => {
    const profile = this.profile();
    const { statements, contracts } = profile;
    const source = statements ? fill(words.corte, { year: statements.year }) : words.faltaRup;
    const ratio = (of: (accounts: Statements) => number | null) => {
      const value = statements && of(statements);
      return value?.toLocaleString('es-CO', { maximumFractionDigits: 2 });
    };
    const total = experienceOf(profile).toLocaleString('es-CO', { maximumFractionDigits: 0 });
    return [
      { name: words.razonSocial, value: profile.legalName, source: words.delRup },
      { name: words.nit, value: profile.taxId, source: words.delRup },
      { name: words.representante, value: profile.legalRepresentative, source: words.aMano },
      {
        name: words.experiencia,
        value: contracts.length
          ? counted(words.experienciaValor, contracts.length, { total })
          : undefined,
        source: contracts.length ? words.delRup : words.faltaRup,
      },
      { name: words.liquidez, value: ratio(liquidityOf), source },
      { name: words.endeudamiento, value: ratio(debtOf), source },
      { name: words.cobertura, value: ratio(coverageOf), source },
      {
        name: words.tamano,
        value: statements ? (profile.isSmall ? words.mipyme : words.grande) : undefined,
        source: words.delRup,
      },
      {
        name: words.ingresos,
        value: profile.operatingIncome ? pesos(Number(profile.operatingIncome)) : undefined,
        source: words.paraCapacidad,
      },
      {
        name: words.profesionales,
        value: profile.professionals?.toString(),
        source: words.paraCapacidad,
      },
    ];
  });

  /** The RUP fills in the figures, and stays among the papers. */
  protected async read(files: File[]): Promise<void> {
    this.message.set('');
    const rup = await this.company.readRup(files[0]);
    if (!rup || !(await this.company.saveProfile(withRup(this.profile(), rup)))) return;
    this.message.set(fill(words.rupLeido, { count: rup.contracts.length }));
    if (!this.company.papers().some((paper) => paper.kind === 'rup')) {
      await this.company.addPaper(files[0], 'rup', '');
    }
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.target as HTMLFormElement);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const accounts = ACCOUNTS.map(({ key }) => [key, text(key) || '0']);
    const isEmpty = ACCOUNTS.every(({ key }) => !text(key));
    const statements = Object.fromEntries(accounts) as unknown as Statements;
    const isSaved = await this.company.saveProfile({
      ...this.profile(),
      legalName: text('legalName'),
      taxId: text('taxId'),
      legalRepresentative: text('legalRepresentative'),
      isSmall: data.has('isSmall'),
      operatingIncome: text('operatingIncome') || null,
      professionals: text('professionals') ? Number(text('professionals')) : null,
      statements: isEmpty ? null : { ...statements, year: Number(text('year')) },
    });
    this.isEditing.set(!isSaved);
    this.message.set(isSaved ? words.guardado : '');
  }
}
