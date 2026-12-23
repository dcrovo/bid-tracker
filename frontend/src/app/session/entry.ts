import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { problemOf } from '../problem';
import { counted, fill, texts } from '../texts';
import { Invitation, Session } from './session';

const MIN_PASSWORD = 12;

/** Sign in, or choose a password when opened from an invitation. */
@Component({
  selector: 'app-entry',
  templateUrl: './entry.html',
  styleUrl: './entry.css',
})
export class Entry {
  protected readonly texts = texts.entrar;
  protected readonly fill = fill;
  protected readonly segments = Array.from({ length: MIN_PASSWORD }, (_, index) => index);

  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly secret = new URLSearchParams(inject(ActivatedRoute).snapshot.fragment ?? '').get(
    'invitacion',
  );

  protected readonly invitation = signal<Invitation | null>(null);
  protected readonly isExplaining = signal(false);
  protected readonly isForgotten = signal(false);
  protected readonly isSent = signal(false);
  protected readonly isReady = signal(!this.secret);
  protected readonly isSending = signal(false);
  protected readonly problem = signal('');

  protected readonly newPassword = signal('');
  protected readonly missing = computed(() =>
    Math.max(MIN_PASSWORD - this.newPassword().length, 0),
  );
  protected readonly passwordHint = computed(() => {
    if (!this.newPassword()) return this.texts.claveMinimo;
    const missing = this.missing();
    return missing ? counted(this.texts.claveFaltan, missing) : this.texts.claveLista;
  });

  constructor() {
    if (this.secret) void this.openInvitation(this.secret);
  }

  protected signIn(event: Event, email: string, password: string): void {
    event.preventDefault();
    void this.enter(() => this.session.signIn(email, password));
  }

  protected accept(event: Event): void {
    event.preventDefault();
    const secret = this.secret;
    if (secret && !this.missing()) {
      void this.enter(() => this.session.accept(secret, this.newPassword()));
    }
  }

  protected async sendLink(email: string): Promise<void> {
    this.isSending.set(true);
    this.problem.set('');
    try {
      await this.session.sendLink(email);
      this.isSent.set(true);
    } catch (error) {
      this.problem.set(problemOf(error));
    }
    this.isSending.set(false);
  }

  private async openInvitation(secret: string): Promise<void> {
    try {
      this.invitation.set(await this.session.invitation(secret));
    } catch (error) {
      this.problem.set(problemOf(error));
    }
    this.isReady.set(true);
  }

  private async enter(send: () => Promise<void>): Promise<void> {
    this.isSending.set(true);
    this.problem.set('');
    try {
      await send();
      await this.router.navigateByUrl('/hoy', { replaceUrl: true });
    } catch (error) {
      this.problem.set(problemOf(error));
    }
    this.isSending.set(false);
  }
}
