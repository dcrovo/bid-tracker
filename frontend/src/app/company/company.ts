import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Session } from '../session/session';
import { texts } from '../texts';
import { Pending } from '../ui/pending';

@Component({
  selector: 'app-company',
  imports: [Pending],
  template: `
    @if (session.user(); as user) {
      <h1>{{ user.companyName }}</h1>
      <p>
        {{ user.email }}
        <button type="button" class="link" (click)="signOut()">{{ texts.cerrarSesion }}</button>
      </p>
    }
    <app-pending />
  `,
  styles: `
    h1,
    p {
      padding: var(--space-s) var(--space-xl);
    }
    p {
      font-size: var(--text-body);
    }
    .link {
      margin-left: var(--space-s);
    }
  `,
})
export class Company {
  protected readonly texts = texts.empresa;
  protected readonly session = inject(Session);
  private readonly router = inject(Router);

  protected async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/entrar');
  }
}
