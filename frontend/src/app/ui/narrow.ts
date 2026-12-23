import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** Whether the screen is one of a phone or a small tablet, known before anything is drawn. */
export function isNarrowScreen(): Signal<boolean> {
  const query = matchMedia('(max-width: 900px)');
  const isNarrow = signal(query.matches);
  const update = () => isNarrow.set(query.matches);
  query.addEventListener('change', update);
  inject(DestroyRef).onDestroy(() => query.removeEventListener('change', update));
  return isNarrow.asReadonly();
}
