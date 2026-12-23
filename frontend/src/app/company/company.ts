import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Session } from '../session/session';
import { texts } from '../texts';
import { AlertSettings } from './alerts';
import { CompanyStore } from './company.store';
import { Facts } from './facts';
import { Papers } from './papers';
import { Partners } from './partners';
import { People } from './people';
import { ReaderSettings } from './reader-settings';
import { SearchSettings } from './search-settings';
import { Works } from './works';

/** Everything about one company, and the way to the others of the same person. */
@Component({
  selector: 'app-company',
  imports: [
    AlertSettings,
    Facts,
    Papers,
    Partners,
    People,
    ReaderSettings,
    RouterLink,
    SearchSettings,
    Works,
  ],
  templateUrl: './company.html',
  styleUrl: './company.css',
})
export class Company {
  protected readonly texts = texts.empresa;
  protected readonly session = inject(Session);
  protected readonly company = inject(CompanyStore);
  private readonly router = inject(Router);
  protected readonly companies = computed(() => this.session.user()?.companies ?? []);

  protected async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/entrar');
  }
}
