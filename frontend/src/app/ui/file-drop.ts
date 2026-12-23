import { Component, input, output, signal } from '@angular/core';

/** An area to drop files, or to look for them in the computer. */
@Component({
  selector: 'app-file-drop',
  template: `
    <label
      [class.over]="isOver()"
      [class.busy]="isBusy()"
      (dragover)="$event.preventDefault(); isOver.set(true)"
      (dragleave)="isOver.set(false)"
      (drop)="drop($event)"
    >
      <input
        #field
        type="file"
        [multiple]="multiple()"
        [accept]="accept()"
        [disabled]="isBusy()"
        (change)="choose(field.files); field.value = ''"
      />
      <b>{{ isBusy() ? busyText() : text() }}</b>
      @if (hint() && !isBusy()) {
        <span class="muted">{{ hint() }}</span>
      }
    </label>
  `,
  styles: `
    :host {
      display: block;
    }

    label {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: var(--drop-height, 180px);
      padding: 20px 40px;
      border: 1px dashed var(--color-bronze);
      border-radius: 90px;
      font-size: var(--text-lead);
      text-align: center;
      cursor: pointer;
      transition: background var(--time-touch);
    }

    label:hover,
    .over {
      background: color-mix(in srgb, var(--color-bronze) 16%, transparent);
    }

    label:focus-within {
      outline: 2px solid var(--color-focus);
      outline-offset: 3px;
    }

    .busy {
      cursor: progress;
      opacity: 0.7;
    }

    span {
      font-size: var(--text-small);
    }

    input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
    }
  `,
})
export class FileDrop {
  readonly text = input.required<string>();
  readonly hint = input('');
  readonly busyText = input('');
  readonly isBusy = input(false);
  readonly multiple = input(false);
  readonly accept = input('');
  readonly chosen = output<File[]>();

  protected readonly isOver = signal(false);

  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.isOver.set(false);
    if (!this.isBusy()) this.choose(event.dataTransfer?.files ?? null);
  }

  protected choose(files: FileList | null): void {
    const list = [...(files ?? [])];
    if (list.length) this.chosen.emit(this.multiple() ? list : list.slice(0, 1));
  }
}
