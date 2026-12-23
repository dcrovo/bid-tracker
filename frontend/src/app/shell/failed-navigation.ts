import { DOCUMENT } from '@angular/common';
import { inject, signal } from '@angular/core';
import { NavigationError } from '@angular/router';

/** Whether the last screen could not be opened because the server does not answer. */
export const isOffline = signal(false);

/**
 * The code of a screen is downloaded when someone opens it. After a new version is published, the
 * files of the page that is open no longer exist: loading the page again brings the new ones.
 */
export function recover({ url }: NavigationError): void {
  const { location } = inject(DOCUMENT);
  fetch('/api/health')
    .then((answer) => (answer.ok ? location.assign(url) : isOffline.set(true)))
    .catch(() => isOffline.set(true));
}
