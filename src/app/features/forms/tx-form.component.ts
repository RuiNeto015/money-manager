// Formulário de movimento (gasto ou entrada da tabela principal)
import { Component, computed, inject, input, signal } from '@angular/core';
import { DataService } from '../../core/data.service';
import { SheetService, ToastService } from '../../core/ui.service';
import { Kind, Tx } from '../../core/models';
import { endOfMonthISO, norm, todayISO, todayYM, toInput } from '../../core/format';
import { SheetFrameComponent } from '../../shared/sheet-frame.component';
import { AmountFieldComponent, readAmount } from '../../shared/amount-field.component';
import { ChipsComponent } from '../../shared/chips.component';
import { TypeSwitchComponent } from './type-switch.component';
import { ConfirmSheetComponent } from './dialogs.component';
import { NewNameComponent } from './new-name.component';

@Component({
  selector: 'app-tx-form',
  imports: [SheetFrameComponent, AmountFieldComponent, ChipsComponent, TypeSwitchComponent, NewNameComponent],
  template: `
    <app-sheet-frame [title]="tx() ? 'Editar movimento' : 'Novo movimento'" [busy]="busy()" (save)="save()">
      @if (!tx()) { <app-type-switch current="mov" /> }
      <app-amount-field [(value)]="amount" [(sign)]="sign" [autofocus]="!tx()" />

      <div class="field ac-wrap"><span>Motivo</span>
        <input autocomplete="off" placeholder="ex.: gasóleo" [value]="description()"
          (input)="onDescription($any($event.target).value)" (blur)="hideSuggestions()">
        @if (suggest().length) {
          <div class="ac">
            @for (o of suggest(); track o.description) {
              <button type="button" (pointerdown)="pick(o)"><b>{{ o.description }}</b><span>{{ o.category }} · {{ o.kind === 'fixo' ? 'Fixo' : 'Variável' }}</span></button>
            }
          </div>
        }
      </div>
      <div class="field"><span>Categoria</span><app-chips [options]="categories()" [(value)]="category" /></div>
      <div class="field"><span>Tipo</span>
        <app-chips [options]="kinds" [value]="kind()" (valueChange)="kind.set($any($event) || 'variavel')" /></div>
      <label class="field"><span>Data</span>
        <input type="date" [value]="date()" [max]="maxDate" (input)="date.set($any($event.target).value)" required></label>
      <div class="field"><span>Etiquetas</span>
        <app-chips [options]="tagOptions()" [multiple]="true" [(values)]="tags" />
        <app-new-name label="+ Nova etiqueta" placeholder="ex.: Natal" (added)="addTag($event)" />
      </div>
      @if (tx()) { <button type="button" class="btn danger block" (click)="remove()">Apagar movimento</button> }
    </app-sheet-frame>`,
})
export class TxFormComponent {
  private data = inject(DataService);
  private sheets = inject(SheetService);
  private toast = inject(ToastService);
  readonly tx = input<Tx | null>(null);

  protected busy = signal(false);
  protected amount = signal('');
  protected sign = signal<1 | -1>(-1);
  protected description = signal('');
  protected category = signal<string | null>(null);
  protected kind = signal<Kind>('variavel');
  protected date = signal(todayISO());
  protected tags = signal<string[]>([]);
  private extraTags = signal<string[]>([]);
  protected suggest = signal<ReturnType<DataService['suggestions']>>([]);
  protected maxDate = endOfMonthISO(todayYM());
  protected kinds = [{ value: 'variavel', label: 'Variável' }, { value: 'fixo', label: 'Fixo' }];

  protected categories = computed(() => this.data.categoryNames(this.tx()?.category ?? null));
  protected tagOptions = computed(() => [...new Set([...this.data.tagNames().slice(0, 12), ...this.tags(), ...this.extraTags()])]);

  ngOnInit() {
    const t = this.tx();
    if (t) {
      this.amount.set(t.expr || toInput(Math.abs(t.amount)));
      this.sign.set(t.amount > 0 ? 1 : -1);
      this.description.set(t.description);
      this.category.set(t.category);
      this.kind.set(t.kind);
      this.date.set(t.date);
      this.tags.set([...t.tags]);
    } else {
      const ym = this.data.ym();
      this.date.set(ym === todayYM() ? todayISO() : `${ym}-01`);
    }
  }

  onDescription(v: string) {
    this.description.set(v);
    this.suggest.set(this.data.suggestions(v, norm));
  }
  hideSuggestions() { setTimeout(() => this.suggest.set([]), 150); }
  pick(o: { description: string; category: string; kind: Kind }) {
    this.description.set(o.description);
    this.category.set(o.category);
    this.kind.set(o.kind);
    this.suggest.set([]);
  }
  addTag(name: string) {
    this.extraTags.update((a) => (a.includes(name) ? a : [...a, name]));
    this.tags.update((a) => (a.includes(name) ? a : [...a, name]));
  }

  async save() {
    const a = readAmount(this.amount(), this.sign());
    if (!a) return this.toast.show('Valor inválido', true);
    const description = this.description().trim();
    if (!description) return this.toast.show('Falta o motivo', true);
    if (!this.category()) return this.toast.show('Escolhe uma categoria', true);
    const date = this.date();
    if (!date) return this.toast.show('Falta a data', true);
    if (date.slice(0, 7) > todayYM()) return this.toast.show('A data não pode ser de um mês futuro', true);
    const row = { ...a, description, category: this.category()!, date, kind: this.kind(), tags: this.tags() };
    this.busy.set(true);
    try {
      for (const g of row.tags) await this.data.ensureTag(g);
      const t = this.tx();
      if (t) await this.data.update('transactions', t.id, row);
      else {
        await this.data.insert('transactions', row);
        this.data.setYm(date.slice(0, 7));
        this.toast.show('Guardado');
      }
      this.sheets.close();
    } catch { /* o erro já foi mostrado */ } finally { this.busy.set(false); }
  }

  remove() {
    const t = this.tx()!;
    this.sheets.open(ConfirmSheetComponent, {
      title: 'Apagar movimento', message: `Apagar "${t.description}"?`, confirmLabel: 'Apagar',
      confirm: async () => { await this.data.remove('transactions', t.id); this.toast.show('Apagado'); },
    }, { stack: true });
  }
}
