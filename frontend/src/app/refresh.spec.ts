import { ApplicationRef, Injector, resource, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { refresher } from './refresh';

describe('reading again after a change', () => {
  it('sees the last of two changes made while it was reading', async () => {
    const injector = TestBed.inject(Injector);
    const app = TestBed.inject(ApplicationRef);
    let saved = 1;
    const data = resource({
      loader: async () => {
        const read = saved;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return read;
      },
      injector,
    });
    const refresh = runInInjectionContext(injector, () => refresher(data));
    await app.whenStable();
    expect(data.value()).toBe(1);

    saved = 2;
    refresh();
    await new Promise((resolve) => setTimeout(resolve, 2));
    saved = 3;
    refresh();
    await app.whenStable();
    await vi.waitFor(() => expect(data.value()).toBe(3));
  });
});
