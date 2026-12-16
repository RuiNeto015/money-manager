// Linhas das listas: movimento e acerto. Tocar abre o formulário de edição.
import { Component, computed, inject, input } from '@angular/core';
import { Extra, EXTRA_TYPES, Tx } from '../core/models';
import { dayLabel, money } from '../core/format';
import { SheetService } from '../core/ui.service';

@Component({
  selector: 'app-tx-row',
  host: { class: 'row-host' },
  template: `
    <button class="row" (click)="sheets.openForm('mov', { tx: tx() })">
      <div class="row-main">
        <div class="row-title">{{ tx().description }}</div>
        <div class="row-sub">
          @if (withDate()) { {{ day(tx().date) }} · }
          {{ tx().category }}
          @if (tx().kind === 'fixo') { · <em class="badge">Fixo</em> }
          @for (g of tx().tags; track g) { <em class="tag">#{{ g }}</em> }
          @if (tx().expr) { · <span class="expr">{{ tx().expr }}</span> }
        </div>
      </div>
      <span class="amt" [class.pos]="tx().amount > 0">{{ fmt(tx().amount) }}</span>
    </button>`,
})
export class TxRowComponent {
  protected sheets = inject(SheetService);
  readonly tx = input.required<Tx>();
  readonly withDate = input(false);
  protected day = (d: string) => dayLabel(d, true);
  protected fmt = (v: number) => money(v, true);
}

@Component({
  selector: 'app-extra-row',
  host: { class: 'row-host' },
  template: `
    <button class="row" (click)="sheets.openForm('extra', { extra: extra() })">
      <div class="row-main">
        <div class="row-title">{{ returned() ? 'Pagou: ' : '' }}{{ extra().description }}</div>
        <div class="row-sub">
          @if (extra().type === 'divida' && !returned() && !extra().settled_date) { <em class="badge warn">por pagar</em> · }
          @else if (returned()) { Dívida paga · }
          @else if (showType()) { {{ typeLabel() }} · }
          @if (extra().group_name) { <em class="tag">#{{ extra().group_name }}</em> · }
          {{ day() }}
        </div>
      </div>
      <span class="amt" [class.pos]="value() > 0">{{ fmt(value()) }}</span>
    </button>`,
})
export class ExtraRowComponent {
  protected sheets = inject(SheetService);
  readonly extra = input.required<Extra>();
  /** true = linha do mês em que a dívida foi paga (o dinheiro volta) */
  readonly returned = input(false);
  readonly showType = input(true);
  readonly withYear = input(false);
  protected value = computed(() => (this.returned() ? -this.extra().amount : this.extra().amount));
  protected typeLabel = computed(() => EXTRA_TYPES[this.extra().type].label);
  protected day = computed(() => dayLabel(this.returned() ? this.extra().settled_date! : this.extra().date, this.withYear()));
  protected fmt = (v: number) => money(v, true);
}
