import { Component, input, model } from '@angular/core';

let nextId = 0;

/** An editable list of terms that reads as part of a sentence. */
@Component({
  selector: 'app-tag-list',
  template: `
    @for (tag of tags(); track tag) {
      <button type="button" [attr.aria-label]="'Quitar ' + tag" (click)="remove(tag)">
        {{ tag }} <span aria-hidden="true">×</span>
      </button>
    }
    <input
      #entry
      [attr.aria-label]="label()"
      [attr.list]="listId"
      [placeholder]="tags().length ? 'agregar' : emptyText()"
      (keydown.enter)="$event.preventDefault(); add(entry)"
      (change)="add(entry)"
    />
    <datalist [id]="listId">
      @for (suggestion of suggestions(); track suggestion) {
        <option [value]="suggestion"></option>
      }
    </datalist>
  `,
  styles: `
    :host {
      display: inline;
    }
    button {
      margin: 0.15rem 0.35rem 0.15rem 0;
      padding: 0.1rem 0.6rem;
      border: 1px solid var(--color-bronze);
      border-radius: 4px;
      background: none;
      color: var(--color-bronze);
    }
    button:hover {
      background: var(--color-surface-raised);
    }
    input {
      width: 9rem;
      padding: 0.1rem 0.3rem;
      border: 0;
      border-bottom: 1px dashed var(--color-mark-muted);
      background: none;
    }
  `,
})
export class TagList {
  readonly tags = model.required<string[]>();
  readonly label = input.required<string>();
  readonly emptyText = input('agregar');
  readonly suggestions = input<string[]>([]);

  protected readonly listId = `tag-suggestions-${nextId++}`;

  protected add(entry: HTMLInputElement): void {
    const tag = entry.value.trim();
    entry.value = '';
    if (tag && !this.tags().includes(tag)) this.tags.update((tags) => [...tags, tag]);
  }

  protected remove(tag: string): void {
    this.tags.update((tags) => tags.filter((existing) => existing !== tag));
  }
}
