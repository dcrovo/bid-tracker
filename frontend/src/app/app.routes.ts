import { Routes } from '@angular/router';
import { signedIn } from './session/session';
import { texts } from './texts';

const title = (name: string) => `${name} · IO Bid`;
const pending = () => import('./ui/pending').then((file) => file.Pending);

export const routes: Routes = [
  {
    path: 'entrar',
    title: title(texts.entrar.boton),
    loadComponent: () => import('./session/entry').then((file) => file.Entry),
  },
  {
    path: '',
    canActivate: [signedIn],
    loadComponent: () => import('./shell/shell').then((file) => file.Shell),
    children: [
      {
        path: 'hoy',
        title: title(texts.nav.hoy),
        loadComponent: () => import('./today/today').then((file) => file.Today),
      },
      { path: 'buscar', title: title(texts.nav.buscar), loadComponent: pending },
      { path: 'mercado', title: title(texts.nav.mercado), loadComponent: pending },
      { path: 'resultados', title: title(texts.nav.resultados), loadComponent: pending },
      {
        path: 'empresa',
        title: 'IO Bid',
        loadComponent: () => import('./company/company').then((file) => file.Company),
      },
      { path: '**', redirectTo: 'hoy' },
    ],
  },
];
