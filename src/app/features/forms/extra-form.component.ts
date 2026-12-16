// Formulário de acerto (dívida, investimento, recebido, gasto à parte, ajuste)
import { Component, computed, inject, input, signal } from '@angular/core';
import { DataService } from '../../core/data.service';
import { SheetService, ToastService } from '../../core/ui.service';
import { Extra, ExtraType, EXTRA_TYPES } from '../../core/models';
import { endOfMonthISO, todayISO, todayYM, toInput } from '../../core/format';
import { SheetFrameComponent } from '../../shared/sheet-frame.component';
import { AmountFieldComponent, readAmount } from '../../shared/amount-field.component';
import { ChipsComponent } from '../../shared/chips.component';
import { TypeSwitchComponent } from './type-switch.component';
import { NewNameComponent } from './new-name.component';
import { ConfirmSheetComponent } from './dialogs.component';

@Component({
  selector: 'app-extra-form',
  imports: [SheetFrameComponent, AmountFieldComponent, ChipsComponent, TypeSwitchComponent, NewNameComponent],
  template: `
    <app-sheet-frame [title]="extra() ? 'Editar acerto' : 'Novo acerto'" [busy]="busy()" (save)="save()">
      @if (!extra()) { <app-type-switch current="extra" /> }
      <div class="field"><span>Tipo</span>
        <app-chips [options]="typeOptions" [value]="type()" (valueChange)="setType($any($event))" />
        <small class="hint">{{ hint() }}</small></div>
      <app-amount-field [(value)]="amount" [(sign)]="sign" (signToggled)="signTouched = true" />
      <label class="field"><span>Descrição</span>
        <input autocomplete="off" [value]="description()" (input)="description.set($any($event.target).value)"></label>
      <div class="field"><span>Etiqueta <small>(opcional)</small></span>
        <app-chips [options]="tagOptions()" [optional]="true" [(value)]="tag" />
        <app-new-name label="+ Nova etiqueta" placeholder="ex.: Paris" (added)="addTag($event)" />
      </div>
      <label class="field"><span>Data</span>
        <input type="date" [value]="date()" [max]="maxDate" (input)="date.set($any($event.target).value)"></label>
      @if (type() === 'divida') {
        <div class="settle-box">
          <label class="field"><span>Paga em <small>(vazio se ainda não pagou)</small></span>
            <input type="date" [value]="settled() || ''" (input)="settled.set($any($event.target).value || null)"></label>
          <button type="button" class="chip" (click)="settled.set(today)">Pagou hoje</button>
        </div>
      }
      @if (extra()) { <button type="button" class="btn danger block" (click)="remove()">Apagar acerto</button> }
    </app-sheet-frame>`,
})
export class ExtraFormComponent {
  private data = inject(DataService);
  private sheets = inject(SheetService);
  private toast = inject(ToastService);
  readonly extra = input<Extra | null>(null);
  readonly type0 = input<ExtraType | null>(null, { alias: 'type' });

  protected busy = signal(false);
  protected type = signal<ExtraType>('divida');
  protected amount = signal('');
  protected sign = signal<1 | -1>(-1);
  protected description = signal('');
  protected tag = signal<string | null>(null);
  private extraTags = signal<string[]>([]);
  protected date = signal(todayISO());
  protected settled = signal<string | null>(null);
  protected signTouched = false;
  protected today = todayISO();
  protected maxDate = endOfMonthISO(todayYM());
  protected typeOptions = Object.entries(EXTRA_TYPES).map(([value, t]) => ({ value, label: t.label }));
  protected hint = computed(() => EXTRA_TYPES[this.type()].hint);
  protected tagOptions = computed(() => {
    const t = this.tag();
    return [...new Set([...this.data.tagNames().slice(0, 12), ...(t ? [t] : []), ...this.extraTags()])];
  });

  ngOnInit() {
    const e = this.extra();
    if (e) {
      this.type.set(e.type);
      this.amount.set(e.expr || toInput(Math.abs(e.amount)));
      this.sign.set(e.amount > 0 ? 1 : -1);
      this.signTouched = true;
      this.description.set(e.description);
      this.tag.set(e.group_name);
      this.date.set(e.date);
      this.settled.set(e.settled_date);
    } else {
      this.setType(this.type0() || 'divida');
      const ym = this.data.ym();
      this.date.set(ym === todayYM() ? todayISO() : `${ym}-01`);
    }
  }
  setType(t: ExtraType | null) {
    if (!t) return;
    this.type.set(t);
    if (!this.signTouched) this.sign.set(EXTRA_TYPES[t].sign);
  }
  addTag(name: string) {
    this.extraTags.update((a) => (a.includes(name) ? a : [...a, name]));
    this.tag.set(name);
  }

  async save() {
    const a = readAmount(this.amount(), this.sign());
    if (!a) return this.toast.show('Valor inválido', true);
    const description = this.description().trim();
    if (!description) return this.toast.show('Falta a descrição', true);
    const date = this.date();
    if (!date) return this.toast.show('Falta a data', true);
    if (date.slice(0, 7) > todayYM()) return this.toast.show('A data não pode ser de um mês futuro', true);
    const row = {
      ...a, type: this.type(), description, date, group_name: this.tag(),
      settled_date: this.type() === 'divida' ? this.settled() : null,
    };
    this.busy.set(true);
    try {
      await this.data.ensureTag(row.group_name);
      const e = this.extra();
      if (e) await this.data.update('extras', e.id, row);
      else { await this.data.insert('extras', row); this.toast.show('Guardado'); }
      this.sheets.close();
    } catch { /* erro já mostrado */ } finally { this.busy.set(false); }
  }

  remove() {
    const e = this.extra()!;
    this.sheets.open(ConfirmSheetComponent, {
      title: 'Apagar acerto', message: `Apagar "${e.description}"?`, confirmLabel: 'Apagar',
      confirm: async () => { await this.data.remove('extras', e.id); this.toast.show('Apagado'); },
    }, { stack: true });
  }
}
