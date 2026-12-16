// Página Acertos: dívidas por pagar e, para o ano escolhido, a lista de cada tipo
import { Component, computed, inject } from '@angular/core';
import { DataService } from '../../core/data.service';
import { SheetService, ToastService } from '../../core/ui.service';
import { EXTRA_TYPES, ExtraType } from '../../core/models';
import { byDateDesc, money, shortDate, sum, todayISO } from '../../core/format';
import { PageHeadComponent } from '../../shared/page-head.component';
import { ExtraRowComponent } from '../../shared/rows.component';

@Component({
  selector: 'app-acertos-page',
  imports: [PageHeadComponent, ExtraRowComponent],
  template: `
    <app-page-head title="Acertos" sub="Mexem no saldo, mas não contam como gasto." />
    <section class="card">
      <div class="card-head"><h2>Dívidas por pagar</h2><span class="muted">{{ fmt(-sumPending()) }}</span></div>
      @for (e of pending(); track e.id) {
        <div class="row">
          <button class="row-main plain" (click)="sheets.openForm('extra', { extra: e })">
            <div class="row-title">{{ e.description }}</div><div class="row-sub">{{ date(e.date) }}</div>
          </button>
          <span class="amt">{{ fmt(-e.amount) }}</span>
          <button class="btn small" (click)="settle(e.id, e.amount)">Paga</button>
        </div>
      } @empty { <p class="empty">Ninguém te deve nada.</p> }
      <div class="quick"><button class="chip" (click)="sheets.openForm('extra', { type: 'divida' })">+ Dívida</button></div>
    </section>

    <div class="chips-row">
      @for (y of years(); track y) { <button class="chip" [class.on]="y === data.acertosYear()" (click)="data.acertosYear.set(y)">{{ y }}</button> }
    </div>
    @for (s of sections(); track s.type) {
      <section class="card">
        <div class="card-head"><h2>{{ s.title }}</h2><span class="muted">{{ s.items.length ? fmtS(s.total) : '' }}</span></div>
        @for (e of s.items; track e.id) { <app-extra-row [extra]="e" [showType]="false" /> }
        @empty { <p class="empty">Nada em {{ data.acertosYear() }}.</p> }
        <div class="quick"><button class="chip" (click)="sheets.openForm('extra', { type: s.type })">+ {{ s.label }}</button></div>
      </section>
    }
    <div class="spacer"></div>`,
})
export class AcertosPage {
  protected data = inject(DataService);
  protected sheets = inject(SheetService);
  private toast = inject(ToastService);

  protected pending = computed(() => this.data.db().extras.filter((e) => e.type === 'divida' && !e.settled_date).sort(byDateDesc));
  protected sumPending = computed(() => sum(this.pending()));
  protected years = computed(() => [...new Set([...this.data.db().extras.map((e) => Number(e.date.slice(0, 4))), new Date().getFullYear()])].sort());
  /** Um bloco por tipo (as dívidas já aparecem em cima, nas por pagar) */
  protected sections = computed(() => {
    const yr = String(this.data.acertosYear());
    return (Object.keys(EXTRA_TYPES) as ExtraType[]).filter((t) => t !== 'divida').map((type) => {
      const items = this.data.db().extras.filter((e) => e.type === type && e.date.startsWith(yr)).sort(byDateDesc);
      return { type, title: EXTRA_TYPES[type].plural, label: EXTRA_TYPES[type].label, items, total: sum(items) };
    });
  });

  async settle(id: string, amount: number) {
    await this.data.settleDebt(id, todayISO());
    this.toast.show(`Paga: ${money(-amount)} voltaram ao saldo`);
  }
  protected date = shortDate;
  protected fmt = (v: number) => money(v);
  protected fmtS = (v: number) => money(v, true);
}
