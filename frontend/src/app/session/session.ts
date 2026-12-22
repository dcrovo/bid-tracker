import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom, tap } from 'rxjs';

const SESSION_URL = '/api/session';
const INVITATION_URL = '/api/invitation';

export interface Invitation {
  email: string;
  companyName: string;
}

export interface User extends Invitation {
  alertLevel: 'none' | 'full_fit' | 'sector';
}

/** Who is signed in. The browser keeps the session in a cookie that scripts cannot read. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly http = inject(HttpClient);
  private readonly current = signal<User | null>(null);
  readonly user = this.current.asReadonly();

  async load(): Promise<User | null> {
    if (!this.current()) {
      const user = await firstValueFrom(this.http.get<User>(SESSION_URL)).catch(() => null);
      this.current.set(user);
    }
    return this.current();
  }

  async signIn(email: string, password: string): Promise<void> {
    await firstValueFrom(this.http.post(SESSION_URL, { email, password }));
  }

  invitation(secret: string): Promise<Invitation> {
    return firstValueFrom(
      this.http.post<Invitation>(`${INVITATION_URL}/check`, { invitation: secret }),
    );
  }

  async accept(secret: string, password: string): Promise<void> {
    await firstValueFrom(this.http.post(INVITATION_URL, { invitation: secret, password }));
    this.forget();
  }

  async signOut(): Promise<void> {
    await firstValueFrom(this.http.delete(SESSION_URL));
    this.forget();
  }

  forget(): void {
    this.current.set(null);
  }
}

export const signedIn: CanActivateFn = async () => {
  const router = inject(Router);
  return (await inject(Session).load()) ? true : router.parseUrl('/entrar');
};

/** Ask people to sign in again when their session ends while they work. */
export const leaveWhenSessionEnds: HttpInterceptorFn = (request, next) => {
  const [session, router] = [inject(Session), inject(Router)];
  return next(request).pipe(
    tap({
      error: (error: HttpErrorResponse) => {
        if (error.status !== 401 || request.url === SESSION_URL) return;
        session.forget();
        void router.navigateByUrl('/entrar');
      },
    }),
  );
};
