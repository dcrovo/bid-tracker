import { DestroyRef, ElementRef, Signal, inject, signal } from '@angular/core';

/** The width of the component's own element, kept up to date. */
export function hostWidth(): Signal<number> {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const width = signal(element.clientWidth);
  const observer = new ResizeObserver(() => width.set(element.clientWidth));
  observer.observe(element);
  inject(DestroyRef).onDestroy(() => observer.disconnect());
  return width.asReadonly();
}
