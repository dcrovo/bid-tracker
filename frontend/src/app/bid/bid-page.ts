import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { missingItems } from '../bids/tasks';
import { texts } from '../texts';
import { BidStore } from './bid.store';

/** The steps of one bid: decide, prepare and present. */
@Component({
  selector: 'app-bid-page',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  providers: [BidStore],
  template: `
    <nav [attr.aria-label]="texts.nav.pasos">
      <a class="back" routerLink="/hoy">{{ texts.nav.volver }}</a>
      <ol>
        @for (step of steps; track step.path) {
          <li
            [class.current]="link.isActive || (step.also && other.isActive)"
            [class.done]="done()[$index]"
          >
            <a
              #link="routerLinkActive"
              routerLinkActive
              ariaCurrentWhenActive="step"
              [routerLink]="['/licitacion', id(), step.path]"
              >{{ step.name }}</a
            >
            <span
              hidden
              #other="routerLinkActive"
              routerLinkActive
              [routerLink]="['/licitacion', id(), step.also ?? step.path]"
            ></span>
          </li>
        }
      </ol>
    </nav>
    @if (isMissing()) {
      <p class="notice">{{ texts.decidir.noEsta }}</p>
    } @else if (store.bid()) {
      @if (store.problem(); as problem) {
        <p class="notice problem" role="alert">{{ problem }}</p>
      }
      <router-outlet />
    } @else {
      <img class="loader" src="loader.svg" alt="" width="96" height="96" />
    }
  `,
  styleUrl: './bid-page.css',
})
export class BidPage {
  readonly id = input.required<string>();

  protected readonly texts = texts;
  protected readonly store = inject(BidStore);
  protected readonly steps = [
    { path: 'decidir', name: texts.nav.decidir },
    { path: 'requisitos', also: 'documentos', name: texts.nav.preparar },
    { path: 'presentar', name: texts.nav.presentar },
  ];
  protected readonly isMissing = computed(() => !!this.store.data.error() && !this.store.bid());

  /** Decided, with every document, and presented. */
  protected readonly done = computed(() => {
    const bid = this.store.bid();
    if (!bid?.pursuit) return [];
    return [true, !missingItems(bid), !!bid.pursuit.submittedAt];
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.store.id.set(id));
    });
  }
}
