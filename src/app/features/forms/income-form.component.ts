// Formulário de rendimento (salário de uma empresa, num mês)
import { Component, computed, inject, input, signal } from '@angular/core';
import { DataService } from '../../core/data.service';
import { SheetService, ToastService } from '../../core/ui.service';
import { Income } from '../../core/models';
import { MESES, toInput, ymParts } from '../../core/format';
import { SheetFrameComponent } from '../../shared/sheet-frame.component';
import { AmountFieldComponent, readAmount } from '../../shared/amount-field.component';
import { ChipsComponent } from '../../shared/chips.component';
import { TypeSwitchComponent } from './type-switch.component';
import { NewNameComponent } from './new-name.component';
import { ConfirmSheetComponent } from './dialogs.component';

@Component({
  selector: 'app-income-form',
  imports: [SheetFrameComponent, AmountFieldComponent, ChipsComponent, TypeSwitchComponent, NewNameComponent],
  template: `
    <app-sheet-frame [title]="income() ? 'Editar rendimento' : 'Novo rendimento'" [busy]="busy()" (save)="save()">
      @if (!income()) { <app-type-switch current="income" /> }
      <app-amount-field [(value)]="amount" [allowSign]="false" [autofocus]="!income()" />
      <div class="field"><span>Empresa</span>
        <app-chips [options]="sourceOptions()" [(value)]="source" />
        <app-new-name label="+ Nova empresa" (added)="addSource($event)" />
      </div>
      <p class="muted small">Mês: <b>{{ monthLabel() }}</b>. Se recebeste em várias transferências, soma-as: <code>1500+500</code></p>
      @if (income()) { <button type="button" class="btn danger block" (click)="remove()">Apagar rendimento</button> }
    </app-sheet-frame>`,
})
export class IncomeFormComponent {
  private data = inject(DataService);
  private sheets = inject(SheetService);
  private toast = inject(ToastService);
  readonly income = input<Income | null>(null);
  readonly preset = input<string | null>(null, { alias: 'source' });

  protected busy = signal(false);
  protected amount = signal('');
  protected source = signal<string | null>(null);
  private extraSources = signal<string[]>([]);
  private y = 0; private m = 0;
  protected sourceOptions = computed(() => [...new Set([...this.data.sourceNames(this.income()?.source ?? null), ...this.extraSources()])]);
  protected monthLabel = computed(() => `${MESES[(this.income()?.month ?? ymParts(this.data.ym())[1]) - 1]} ${this.income()?.year ?? ymParts(this.data.ym())[0]}`);

  ngOnInit() {
    const i = this.income();
    if (i) {
      this.amount.set(i.expr || toInput(i.amount));
      this.source.set(i.source);
      this.y = i.year; this.m = i.month;
    } else {
      this.source.set(this.preset() || this.data.sourceNames()[0] || null);
      [this.y, this.m] = ymParts(this.data.ym());
    }
  }
  addSource(name: string) {
    this.extraSources.update((a) => (a.includes(name) ? a : [...a, name]));
    this.source.set(name);
  }

  async save() {
    const a = readAmount(this.amount(), null);
    if (!a) return this.toast.show('Valor inválido', true);
    const source = this.source();
    if (!source) return this.toast.show('Escolhe a empresa', true);
    const row = { ...a, source, year: this.y, month: this.m };
    this.busy.set(true);
    try {
      await this.data.ensureSource(source);
      const i = this.income();
      if (i) await this.data.update('incomes', i.id, row);
      else await this.data.insert('incomes', row);
      this.sheets.close();
    } catch { /* erro já mostrado */ } finally { this.busy.set(false); }
  }

  remove() {
    const i = this.income()!;
    this.sheets.open(ConfirmSheetComponent, {
      title: 'Apagar rendimento', message: `Apagar o rendimento de ${i.source}?`, confirmLabel: 'Apagar',
      confirm: async () => { await this.data.remove('incomes', i.id); },
    }, { stack: true });
  }
}
