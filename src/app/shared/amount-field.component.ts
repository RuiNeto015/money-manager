// Campo do valor: sinal (gasto/entrada), contas ("36,2-24,6") e resultado
import { AfterViewInit, Component, ElementRef, computed, input, model, output, viewChild } from '@angular/core';
import { evalExpr, hasOps } from '../core/expr';
import { money } from '../core/format';

@Component({
  selector: 'app-amount-field',
  template: `
    <div class="amount-field">
      @if (allowSign()) {
        <button type="button" class="sign" [class.neg]="sign() < 0" [class.pos]="sign() > 0"
          [attr.aria-label]="sign() < 0 ? 'Gasto (toca para mudar para entrada)' : 'Entrada (toca para mudar para gasto)'"
          (click)="toggleSign()">{{ sign() < 0 ? '−' : '+' }}</button>
      }
      <input #input class="amount" inputmode="decimal" autocomplete="off" placeholder="0,00"
        [value]="value()" (input)="value.set(input.value)">
      <span class="cur">€</span>
    </div>
    <div class="amount-tools">
      <button type="button" (click)="append('+')" aria-label="Somar">+</button>
      <button type="button" (click)="append('-')" aria-label="Subtrair">−</button>
      <span class="amount-result">{{ result() }}</span>
    </div>`,
})
export class AmountFieldComponent implements AfterViewInit {
  readonly value = model('');
  readonly sign = model<1 | -1>(-1);
  readonly allowSign = input(true);
  readonly autofocus = input(false);
  /** quando o utilizador muda o sinal à mão */
  readonly signToggled = output<void>();
  private input = viewChild.required<ElementRef<HTMLInputElement>>('input');

  protected result = computed(() => {
    const raw = this.value();
    if (!hasOps(raw)) return '';
    const v = evalExpr(raw);
    return v === null ? 'conta inválida' : '= ' + money(Math.abs(v));
  });

  ngAfterViewInit() { if (this.autofocus()) this.input().nativeElement.focus(); }
  toggleSign() { this.sign.update((s) => (s < 0 ? 1 : -1)); this.signToggled.emit(); }
  append(op: string) { this.value.update((v) => v + op); this.input().nativeElement.focus(); }
}

/** Lê o valor final: { amount, expr } ou null se for inválido */
export function readAmount(raw: string, sign: 1 | -1 | null): { amount: number; expr: string | null } | null {
  const v = evalExpr(raw.trim());
  if (v === null || v === 0) return null;
  const amount = Math.round((sign === null ? v : sign * Math.abs(v)) * 100) / 100;
  return { amount, expr: hasOps(raw) ? raw.replace(/\s+/g, '') : null };
}
