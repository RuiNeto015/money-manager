// Escolha por "chips": uma opção (value) ou várias (values)
import { Component, computed, input, model } from '@angular/core';

export type ChipOption = string | { value: string; label: string };

@Component({
  selector: 'app-chips',
  template: `
    <div class="chips" role="group">
      @for (o of opts(); track o.value) {
        <button type="button" class="chip" [class.on]="isOn(o.value)" [attr.aria-pressed]="isOn(o.value)" (click)="toggle(o.value)">{{ o.label }}</button>
      }
    </div>`,
})
export class ChipsComponent {
  readonly options = input.required<ChipOption[]>();
  readonly multiple = input(false);
  /** numa escolha única, tocar outra vez na opção escolhida tira a seleção */
  readonly optional = input(false);
  readonly value = model<string | null>(null);
  readonly values = model<string[]>([]);

  protected opts = computed(() => this.options().map((o) => (typeof o === 'string' ? { value: o, label: o } : o)));
  protected isOn(v: string) { return this.multiple() ? this.values().includes(v) : this.value() === v; }
  protected toggle(v: string) {
    if (this.multiple()) this.values.update((arr) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]));
    else if (this.optional() && this.value() === v) this.value.set(null);
    else this.value.set(v);
  }
}
