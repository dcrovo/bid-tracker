import { Resource, effect, signal, untracked } from '@angular/core';

/**
 * Reads a resource again after a change, also when it is already being read.
 *
 * Angular drops a second reload while the first is on its way, and that one may have left before the change.
 */
export function refresher(resource: Pick<Resource<unknown>, 'isLoading'> & { reload(): boolean }) {
  const isStale = signal(false);
  effect(() => {
    if (!isStale() || resource.isLoading()) return;
    untracked(() => {
      isStale.set(false);
      resource.reload();
    });
  });
  return () => isStale.set(true);
}
