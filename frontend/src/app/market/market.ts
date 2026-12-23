import { httpResource } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, linkedSignal, signal } from '@angular/core';
import { entityName } from '../bids/bid-text';
import { UsualBidders } from '../bids/bid.model';
import { DEPARTMENTS } from '../company/secop-lists';
import { counted, fill, texts } from '../texts';
import { Fold } from '../ui/fold';
import { EntityCard } from './entity-card';
import { FollowUp, MarketGroup, Moment, Planned, amountOf, inWords, sumOf } from './market.model';
import { RegionMap } from './region-map';
import { TimeRail } from './time-rail';

const words = texts.mercado;
const CONTRACT_TYPE = 'Obra';
const SHOWN = 6;

/** The money for public works, by region and by entity, from the past to what is planned. */
@Component({
  selector: 'app-market',
  imports: [EntityCard, NgTemplateOutlet, RegionMap, TimeRail],
  templateUrl: './market.html',
  styleUrl: './market.css',
})
export class Market {
  protected readonly words = words;
  protected readonly texts = texts.general;
  protected readonly contractType = CONTRACT_TYPE;
  protected readonly departments = DEPARTMENTS;
  protected readonly year = new Date().getFullYear();

  protected readonly fold = new Fold();

  protected readonly moment = signal<Moment>({ stage: 'open', year: null });
  protected readonly region = signal('');
  protected readonly onlyFollowed = signal(false);

  private readonly query = computed(() => {
    const { stage, year } = this.moment();
    return { contract_type: CONTRACT_TYPE, stage, ...(year ? { year } : {}) };
  });
  protected readonly regions = httpResource<MarketGroup[]>(() => ({
    url: '/api/market/department',
    params: this.query(),
  }));
  protected readonly entities = httpResource<MarketGroup[]>(() => ({
    url: '/api/market/entity',
    params: {
      ...this.query(),
      followed: this.onlyFollowed(),
      ...(this.region() ? { department: this.region() } : {}),
      ...(this.onlyFollowed() ? {} : { limit: SHOWN }),
    },
  }));
  private readonly bidders = httpResource<Record<string, UsualBidders>>(() => ({
    url: '/api/market/usual-bidders',
    params: { contract_type: CONTRACT_TYPE },
  }));
  protected readonly followUps = httpResource<Record<string, FollowUp>>(
    () => '/api/market/follow-ups',
  );
  private readonly plans = httpResource<Planned>(() => '/api/market/planned?limit=1');
  private readonly coverage = computed(() =>
    this.plans.hasValue() ? this.plans.value().coverage : null,
  );
  protected readonly planYear = computed(() => this.coverage()?.year ?? this.year + 1);

  protected readonly amounts = computed(() => {
    const groups = this.regions.hasValue() ? this.regions.value() : [];
    return new Map(
      groups.map((group) => {
        const { value } = amountOf(group, this.moment());
        return [group.key, { value, text: inWords(value) }];
      }),
    );
  });
  protected readonly richest = computed(() => {
    const [first] = [...this.amounts()].sort(([, a], [, b]) => b.value - a.value);
    if (!first?.[1].value) return '';
    return fill(words.masAlto, { region: first[0], value: first[1].text });
  });

  /** The previous list stays while the next one arrives. */
  private readonly list = linkedSignal<MarketGroup[] | undefined, MarketGroup[]>({
    source: () => (this.entities.hasValue() ? this.entities.value() : undefined),
    computation: (groups, previous) => groups ?? previous?.value ?? [],
  });
  private readonly withMoney = computed(() =>
    this.onlyFollowed()
      ? this.list()
      : this.list().filter((group) => amountOf(group, this.moment()).count),
  );
  protected readonly rows = computed(() => {
    const groups = this.withMoney();
    const most = Math.max(...groups.map((group) => amountOf(group, this.moment()).value), 1);
    const usual = this.bidders.hasValue() ? this.bidders.value() : {};
    return groups.map((group) => {
      const { value, count } = amountOf(group, this.moment());
      const known = usual[group.key];
      return {
        group,
        name: entityName(group.name),
        value: value ? inWords(value) : words.porConfirmar,
        width: (value / most) * 100,
        works: [counted(words.obras, count), group.department].filter(Boolean).join(', '),
        bidders: known ? counted(words.proponentes, known.usual) : words.sinProponentes,
      };
    });
  });

  private readonly chosenKey = signal('');
  protected readonly chosen = computed(
    () =>
      this.withMoney().find((group) => group.key === this.chosenKey()) ?? this.withMoney().at(0),
  );
  protected readonly openKey = computed(() => (this.fold.isFolded() ? '' : this.chosen()?.key));
  protected readonly chosenFollowUp = computed(() => {
    const known = this.followUps.hasValue() ? this.followUps.value() : {};
    return known[this.chosen()?.key ?? ''];
  });

  protected readonly total = computed(() => {
    const groups = this.regions.hasValue() ? this.regions.value() : [];
    const own = this.onlyFollowed()
      ? this.list()
      : groups.filter((group) => !this.region() || group.key === this.region());
    return sumOf(own, this.moment());
  });
  protected readonly totalText = computed(() => inWords(this.total().value));
  protected readonly heading = computed(() => {
    const moment = this.moment();
    const region = this.region() || words.todoPais;
    if (moment.stage === 'awarded') {
      return fill(words.tAdjudicado, { region, year: moment.year });
    }
    const titles = { open: words.tAbierto, drafts: words.tBorrador, planned: words.tPlaneado };
    return fill(titles[moment.stage], { region, year: this.planYear() });
  });
  protected readonly note = computed(() => {
    const { stage, year } = this.moment();
    const { count, unvalued } = this.total();
    const coverage = this.coverage();
    const texts = {
      awarded: year === this.year ? words.hastaHoy : words.enContratos,
      open: words.enObras,
      drafts: words.puedenCambiar,
      planned: words.minimo,
    };
    return [
      counted(texts[stage], count, {
        year: this.planYear(),
        previousYear: this.planYear() - 1,
        organizations: (coverage?.entities ?? 0).toLocaleString('es-CO'),
        previousOrganizations: (coverage?.entitiesTheYearBefore ?? 0).toLocaleString('es-CO'),
      }),
      unvalued && stage !== 'awarded' ? counted(words.sinSuValor, unvalued) : '',
    ]
      .filter(Boolean)
      .join(' ');
  });
  protected readonly footnotes = computed(() =>
    [words.pie1, fill(words.pie2, { year: this.planYear() }), words.pie3].join(' '),
  );

  protected choose(key: string, row: HTMLElement): void {
    this.fold.touch(row, key === this.chosen()?.key);
    this.chosenKey.set(key);
  }

  protected reload(): void {
    this.followUps.reload();
    if (this.onlyFollowed()) this.entities.reload();
  }
}
