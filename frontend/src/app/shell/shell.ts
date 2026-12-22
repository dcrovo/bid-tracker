import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Bids } from '../bids/bids';
import { Session } from '../session/session';
import { texts } from '../texts';
import { hostWidth } from '../ui/host-width';

const COMPANY_PATH = '/empresa';

/** The header and the menu, which stay in place while the screens change. */
@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterOutlet],
  providers: [Bids],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  protected readonly texts = texts.nav;
  protected readonly companyPath = COMPANY_PATH;
  protected readonly places = [
    { path: '/hoy', name: texts.nav.hoy },
    { path: '/buscar', name: texts.nav.buscar },
    { path: '/mercado', name: texts.nav.mercado },
    { path: '/resultados', name: texts.nav.resultados },
  ];

  protected readonly user = inject(Session).user;
  private readonly router = inject(Router);
  private readonly width = hostWidth();
  private readonly stops = viewChildren<ElementRef<HTMLElement>>('stop');

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Screens outside the menu belong to Hoy. */
  protected readonly current = computed(
    () =>
      [...this.places.map((place) => place.path), COMPANY_PATH].find((path) =>
        this.url().startsWith(path),
      ) ?? this.places[0].path,
  );
  /** Where the dot sits along the header, from 0 to 1. */
  protected readonly along = signal<number | null>(null);

  constructor() {
    afterRenderEffect({
      read: () => {
        const stop = this.stops().find(
          ({ nativeElement }) => nativeElement.dataset['path'] === this.current(),
        );
        if (!stop || !this.width()) return;
        const { left, width } = stop.nativeElement.getBoundingClientRect();
        this.along.set((left + width / 2) / this.width());
      },
    });
  }
}
