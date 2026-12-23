import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BidState } from '../bids/bid.model';
import { DAY_MS, dayOf, shortMomentOf, timeLeft } from '../bids/dates';
import { tasksOf } from '../bids/tasks';
import { Session } from '../session/session';
import { counted, fill, texts } from '../texts';
import { Fold } from '../ui/fold';
import { BidHeading } from './bid-heading';
import { BidPartners } from './bid-partners';
import { BidStore, Finding, Requirement } from './bid.store';
import { RequirementForm } from './requirement-form';
import { describe, readText } from './requirement-text';
import { SecopFiles } from './secop-files';

const words = texts.requisitos;

/** What the terms ask for, where they say it, and whether the company has it. */
@Component({
  selector: 'app-requirements',
  imports: [BidHeading, BidPartners, NgTemplateOutlet, RequirementForm, RouterLink, SecopFiles],
  templateUrl: './requirements.html',
  styleUrl: './requirements.css',
})
export class Requirements {
  protected readonly store = inject(BidStore);
  protected readonly company = inject(Session).user()?.companyName;

  protected readonly words = words;
  protected readonly bid = computed(() => this.store.bid() as BidState);

  private readonly findings = computed(() => this.store.details()?.assessment.findings ?? []);
  protected readonly lines = computed(() => this.findings().map(describe));
  protected readonly summary = computed(() => {
    const outcomes = this.findings().map((finding) => finding.outcome);
    const met = outcomes.filter((outcome) => outcome === 'met').length;
    const failed = outcomes.filter((outcome) => outcome === 'not_met').length;
    return failed
      ? counted(words.noCumplimosAlgo, failed, { met, total: outcomes.length })
      : fill(words.resumen, { count: met, total: outcomes.length });
  });

  /** The first that needs attention is open. */
  protected readonly selected = linkedSignal<Finding[], number>({
    source: this.findings,
    computation: (findings, previous) =>
      previous && previous.value < findings.length && previous.source.length === findings.length
        ? previous.value
        : Math.max(
            findings.findIndex((finding) => finding.outcome !== 'met'),
            0,
          ),
  });
  protected readonly current = computed(() => {
    const finding = this.findings()[this.selected()];
    const asRead = finding?.requirement.asRead;
    return (
      finding && {
        ...finding,
        text: this.lines()[this.selected()],
        asRead,
        readText: asRead ? fill(words.pliegoDice, { value: readText(asRead) }) : '',
      }
    );
  });
  protected readonly editing = linkedSignal<number, 'new' | 'current' | null>({
    source: this.selected,
    computation: () => null,
  });
  protected readonly fold = new Fold();
  protected readonly isRowOpen = computed(() => this.editing() !== 'new' && !this.fold.isFolded());
  protected readonly questionUrl = computed(
    () => `${this.store.url()}/letters/question?requirement=${this.selected()}`,
  );

  protected readonly timeLeft = computed(() => {
    const time = timeLeft(this.bid().opportunity.deadline);
    return time ? fill(words.quedan, { time }) : texts.decidir.cerrada;
  });

  protected readonly marks = computed(() => {
    const bid = this.bid();
    const deadline = bid.opportunity.deadline;
    const tasks = tasksOf(bid)
      .filter((task) => task.key !== 'decide' && task.key !== 'submit')
      .slice(0, 3)
      .map((task) => ({ when: task.title, what: '', key: task.key, screen: task.screen }));
    const dayBefore = new Date(Math.max(Date.parse(deadline) - DAY_MS, Date.now()));
    return [
      { when: words.hoy, what: dayOf(new Date()), key: null, screen: null },
      ...tasks,
      { when: dayOf(dayBefore), what: words.subirOferta, key: null, screen: 'presentar' as const },
      {
        when: shortMomentOf(deadline),
        what: words.cierre,
        key: null,
        screen: null,
      },
    ];
  });

  protected open(index: number, row: HTMLElement): void {
    this.fold.touch(row, index === this.selected() && this.editing() !== 'new');
    this.selected.set(index);
    this.editing.set(null);
  }

  protected async save(requirement: Requirement): Promise<void> {
    const all = this.findings().map((finding) => finding.requirement);
    const isNew = this.editing() === 'new';
    const position = isNew ? all.length : this.selected();
    const saved = isNew
      ? [...all, requirement]
      : all.map((item, index) => (index === position ? requirement : item));
    if (await this.store.saveRequirements(saved)) this.editing.set(null);
  }

  /** What a person checked. */
  protected judge(isMet: boolean): void {
    const { requirement } = this.current();
    if (requirement.kind === 'other') void this.save({ ...requirement, isMet });
  }

  protected async remove(): Promise<void> {
    const kept = this.findings()
      .map((finding) => finding.requirement)
      .filter((_, index) => index !== this.selected());
    if (await this.store.saveRequirements(kept)) this.editing.set(null);
  }

  protected finish(key: 'register_interest'): void {
    const done = this.bid().pursuit?.doneTasks ?? [];
    void this.store.change({ doneTasks: [...new Set([...done, key])] });
  }
}
