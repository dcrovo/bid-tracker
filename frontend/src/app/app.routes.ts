import { Routes } from '@angular/router';
import { signedIn } from './session/session';
import { texts } from './texts';

const title = (name: string) => `${name} · IO Bid`;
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
      {
        path: 'buscar',
        title: title(texts.nav.buscar),
        loadComponent: () => import('./search/search').then((file) => file.Search),
      },
      {
        path: 'licitacion/:id',
        loadComponent: () => import('./bid/bid-page').then((file) => file.BidPage),
        children: [
          {
            path: 'decidir',
            title: title(texts.nav.decidir),
            loadComponent: () => import('./bid/decide').then((file) => file.Decide),
          },
          {
            path: 'requisitos',
            title: title(texts.nav.preparar),
            loadComponent: () => import('./bid/requirements').then((file) => file.Requirements),
          },
          {
            path: 'documentos',
            title: title(texts.nav.preparar),
            loadComponent: () => import('./bid/documents').then((file) => file.Documents),
          },
          {
            path: 'presentar',
            title: title(texts.nav.presentar),
            loadComponent: () => import('./bid/submit').then((file) => file.Submit),
          },
          { path: '', pathMatch: 'full', redirectTo: 'decidir' },
        ],
      },
      {
        path: 'mercado',
        title: title(texts.nav.mercado),
        loadComponent: () => import('./market/market').then((file) => file.Market),
      },
      {
        path: 'resultados',
        title: title(texts.nav.resultados),
        loadComponent: () => import('./results/results').then((file) => file.Results),
      },
      {
        path: 'empresa/nueva',
        title: title(texts.empresa.nueva),
        loadComponent: () => import('./company/new-company').then((file) => file.NewCompany),
      },
      {
        path: 'empresa',
        title: 'IO Bid',
        loadComponent: () => import('./company/company').then((file) => file.Company),
      },
      { path: '**', redirectTo: 'hoy' },
    ],
  },
];
