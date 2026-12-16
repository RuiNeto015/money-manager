// Folhas da página do mês: saldo inicial e conferir com o banco
import { Component, computed, inject, signal } from '@angular/core';
import { DataService } from '../../core/data.service';
import { SheetService, ToastService } from '../../core/ui.service';
import { evalExpr } from '../../core/expr';
import { money, round2, toInput, ymLabel } from '../../core/format';
import { SheetFrameComponent } from '../../shared/sheet-frame.component';
import { AmountFieldComponent } from '../../shared/amount-field.component';

@Component({
  selector: 'app-opening-sheet',
  imports: [SheetFrameComponent, AmountFieldComponent],
  template: `
    <app-sheet-frame title="Saldo inicial" [busy]="busy()" (save)="save()">
      <p class="muted">{{ label }}</p>
      <label class="radio"><input type="radio" name="mode" [checked]="mode() === 'auto'" (change)="mode.set('auto')">
        <span><b>Automático</b><br><small>{{ prevText }}</small></span></label>
      <label class="radio"><input type="radio" name="mode" [checked]="mode() === 'fixed'" (change)="mode.set('fixed')">
        <span><b>Fixar um valor</b><br><small>Para transferências para outra conta, ou para acertar com o banco.</small></span></label>
      @if (mode() === 'fixed') { <app-amount-field [(value)]="amount" [allowSign]="false" [autofocus]="true" /> }
    </app-sheet-frame>`,
})
export class OpeningSheetComponent {
  private data = inject(DataService);
  private sheets = inject(SheetService);
  private toast = inject(ToastService);
  private row = this.data.current();
  protected label = ymLabel(this.row.key);
  protected prevText = this.row.prevKey ? `Fecho de ${ymLabel(this.row.prevKey)}: ${money(this.row.auto)}` : 'Sem mês anterior';
  protected mode = signal<'auto' | 'fixed'>(this.row.override === null ? 'auto' : 'fixed');
  protected amount = signal(toInput(this.row.override));
  protected busy = signal(false);

  async save() {
    let override: number | null = null;
    if (this.mode() === 'fixed') {
      override = evalExpr(this.amount());
      if (override === null) return this.toast.show('Valor inválido', true);
    }
    this.busy.set(true);
    try { await this.data.setOpening(this.row.key, override); this.sheets.close(); }
    catch { /* erro já mostrado */ } finally { this.busy.set(false); }
  }
}

/** O saldo do banco que escreveste fica guardado neste dispositivo, por mês */
export function bankCheck(k: string): { value: number; at: string } | null {
  try { return JSON.parse(localStorage.getItem('bank:' + k) || 'null'); } catch { return null; }
}

@Component({
  selector: 'app-bank-sheet',
  imports: [SheetFrameComponent, AmountFieldComponent],
  template: `
    <app-sheet-frame title="Conferir com o banco" (save)="save()">
      <p class="muted">Escreve o saldo que a app do banco mostra agora.</p>
      <app-amount-field [(value)]="amount" [allowSign]="false" [autofocus]="true" />
      @if (diff() !== null) {
        <div class="bank-result">
          @if (Math.abs(diff()!) < 0.005) { <div class="ok">✓ Bate certo!</div> }
          @else {
            <div class="warn">Diferença de {{ fmt(diff()!) }}<br>
              <small>{{ diff()! > 0 ? 'Tens mais no banco do que na app: falta registar alguma entrada?' : 'Tens menos no banco: falta registar algum gasto?' }}</small></div>
          }
        </div>
      }
      <p class="muted small">Valor atual na app: <b>{{ fmt0(closing) }}</b></p>
    </app-sheet-frame>`,
})
export class BankSheetComponent {
  private data = inject(DataService);
  private sheets = inject(SheetService);
  private key = this.data.ym();
  protected closing = this.data.current().closing;
  protected amount = signal(toInput(bankCheck(this.key)?.value));
  protected diff = computed(() => {
    const v = evalExpr(this.amount());
    return v === null ? null : round2(v - this.closing);
  });
  protected Math = Math;
  protected fmt = (v: number) => money(v, true);
  protected fmt0 = (v: number) => money(v);

  save() {
    const v = evalExpr(this.amount());
    if (v === null) localStorage.removeItem('bank:' + this.key);
    else localStorage.setItem('bank:' + this.key, JSON.stringify({ value: v, at: new Date().toISOString() }));
    this.data.db.update((d) => ({ ...d })); // volta a desenhar a página do mês
    this.sheets.close();
  }
}
