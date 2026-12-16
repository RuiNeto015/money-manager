// Página inicial: um mês (gasto, valor atual, rendimentos, movimentos e acertos)
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { SheetService } from '../../core/ui.service';
import { Extra } from '../../core/models';
import { byDateDesc, dayLabel, money, norm, round2, sum, todayYM, ymLabel } from '../../core/format';
import { IconComponent } from '../../shared/icon.component';
import { HbarsComponent } from '../../shared/charts.component';
import { TxRowComponent, ExtraRowComponent } from '../../shared/rows.component';
import { OpeningSheetComponent, BankSheetComponent, bankCheck } from '../forms/month-sheets.component';

@Component({
  selector: 'app-month-page',
  imports: [RouterLink, IconComponent, HbarsComponent, TxRowComponent, ExtraRowComponent],
  template: `
    <header class="mhead">
      <button class="icon-btn" aria-label="Mês anterior" [disabled]="data.ym() <= data.bounds().min" (click)="data.moveMonth(-1)">‹</button>
      <h1>{{ title() }}</h1>
      <button class="icon-btn" aria-label="Mês seguinte" [disabled]="data.ym() >= data.bounds().max" (click)="data.moveMonth(1)">›</button>
      <a class="icon-btn gear" routerLink="/definicoes" aria-label="Definições"><app-icon name="gear" /></a>
    </header>

    <section class="hero">
      <div class="hero-label">{{ isCurrent() ? 'Gasto este mês' : 'Gasto no mês' }}</div>
      <div class="hero-value">{{ spentText() }}</div>
      <div class="hero-sub">Fixo {{ fmt(fixo()) }} · Variável {{ fmt(vari()) }}</div>
      <div class="flow">
        <div class="flow-main"><span>Valor atual</span><b>{{ fmt(row().closing) }}</b></div>
        <button (click)="sheets.open(opening)"><span>Saldo inicial @if (row().override !== null) { <em class="badge">fixado</em> }</span><b>{{ fmt(row().opening) }}</b></button>
        <div><span>Rendimentos</span><b>{{ fmtS(row().inc) }}</b></div>
        <div><span>Acertos</span><b>{{ fmtS(row().ex) }}</b></div>
      </div>
      @let b = bank();
      @if (!b) { <button class="bank" (click)="sheets.open(bankSheet)">Conferir com o banco</button> }
      @else if (b.ok) { <button class="bank ok" (click)="sheets.open(bankSheet)">✓ Bate certo com o banco</button> }
      @else { <button class="bank warn" (click)="sheets.open(bankSheet)">Banco {{ fmt(b.value) }} · diferença {{ fmtS(b.diff) }}</button> }
    </section>

    <section class="card">
      <div class="card-head"><h2>Rendimentos</h2><span class="muted">{{ fmt(row().inc) }}</span></div>
      @for (i of incomes(); track i.id) {
        <button class="row" (click)="sheets.openForm('income', { income: i })">
          <div class="row-main"><div class="row-title">{{ i.source }}</div>@if (i.expr) { <div class="row-sub">{{ i.expr }}</div> }</div>
          <span class="amt pos">{{ fmtS(i.amount) }}</span>
        </button>
      }
      <div class="quick">
        @for (s of sources(); track s) { <button class="chip" (click)="sheets.openForm('income', { source: s })">+ {{ s }}</button> }
        @empty { <a class="chip" routerLink="/definicoes">+ Adicionar empresa</a> }
      </div>
    </section>

    <div class="seg" role="tablist">
      <button [class.on]="data.monthTab() === 'mov'" (click)="data.monthTab.set('mov')">Movimentos</button>
      <button [class.on]="data.monthTab() === 'cat'" (click)="data.monthTab.set('cat')">Categorias</button>
      <button [class.on]="data.monthTab() === 'fv'" (click)="data.monthTab.set('fv')">Fixo/Variável</button>
    </div>
    <section class="card">
      @switch (data.monthTab()) {
        @case ('mov') {
          <input class="search" type="search" placeholder="Procurar" [value]="data.search()" (input)="data.search.set($any($event.target).value)">
          @for (d of days(); track d.date) {
            <div class="day">{{ d.label }}</div>
            @for (t of d.txs; track t.id) { <app-tx-row [tx]="t" /> }
          } @empty {
            <p class="empty">{{ data.search() ? 'Nada encontrado.' : 'Ainda sem movimentos. Toca em + para adicionar.' }}</p>
          }
        }
        @case ('cat') {
          @if (byCategory().length) {
            <app-hbars [rows]="byCategory()" />
            <div class="total-row"><span>Total geral</span><span class="amt">{{ fmtS(row().tx) }}</span></div>
          } @else { <p class="empty">Sem movimentos.</p> }
        }
        @case ('fv') {
          <app-hbars [rows]="[{ label: 'Fixo', value: -fixo() }, { label: 'Variável', value: -vari() }]" />
          <div class="total-row"><span>Total geral</span><span class="amt">{{ fmtS(row().tx) }}</span></div>
        }
      }
    </section>

    <section class="card">
      <div class="card-head"><h2>Acertos</h2><span class="muted">{{ fmtS(row().ex) }}</span></div>
      @for (x of extras(); track x.e.id + x.returned) {
        <app-extra-row [extra]="x.e" [returned]="x.returned" />
      } @empty { <p class="empty">Sem acertos este mês.</p> }
      <div class="quick"><button class="chip" (click)="sheets.openForm('extra')">+ Acerto</button></div>
    </section>
    <div class="spacer"></div>`,
})
export class MonthPage {
  protected data = inject(DataService);
  protected sheets = inject(SheetService);
  protected opening = OpeningSheetComponent;
  protected bankSheet = BankSheetComponent;

  protected row = this.data.current;
  protected title = computed(() => ymLabel(this.data.ym()));
  protected isCurrent = computed(() => this.data.ym() === todayYM());
  private txs = computed(() => this.data.db().transactions.filter((t) => t.date.startsWith(this.data.ym())).sort(byDateDesc));
  protected fixo = computed(() => -sum(this.txs().filter((t) => t.kind === 'fixo')));
  protected vari = computed(() => -sum(this.txs().filter((t) => t.kind !== 'fixo')));
  protected spentText = computed(() => { const s = -this.row().tx; return (s < 0 ? '+' : '') + money(Math.abs(s)); });
  protected incomes = computed(() => { const r = this.row(); return this.data.db().incomes.filter((i) => i.year === r.y && i.month === r.m); });
  protected sources = computed(() => this.data.sourceNames());

  protected days = computed(() => {
    const q = norm(this.data.search());
    const list = q ? this.txs().filter((t) => norm(`${t.description} ${t.category} ${t.tags.join(' ')}`).includes(q)) : this.txs();
    const map = new Map<string, typeof list>();
    list.forEach((t) => map.set(t.date, [...(map.get(t.date) || []), t]));
    return [...map].map(([date, txs]) => ({ date, label: dayLabel(date), txs }));
  });
  protected byCategory = computed(() => {
    const by: Record<string, number> = {};
    this.txs().forEach((t) => { by[t.category] = round2((by[t.category] || 0) + t.amount); });
    return Object.entries(by).map(([label, value]) => ({ label, value })).sort((a, b) => a.value - b.value);
  });
  /** Acertos do mês + dívidas pagas neste mês (o dinheiro volta) */
  protected extras = computed(() => {
    const k = this.data.ym(), all = this.data.db().extras;
    const own = all.filter((e) => e.date.startsWith(k)).map((e) => ({ e, returned: false, d: e.date }));
    const back = all.filter((e) => e.type === 'divida' && e.settled_date?.startsWith(k)).map((e) => ({ e, returned: true, d: e.settled_date! }));
    return [...own, ...back].sort((a, b) => b.d.localeCompare(a.d)) as { e: Extra; returned: boolean }[];
  });
  protected bank = computed(() => {
    this.data.db();
    const b = bankCheck(this.data.ym());
    if (!b) return null;
    const diff = round2(b.value - this.row().closing);
    return { value: b.value, diff, ok: Math.abs(diff) < 0.005 };
  });

  protected fmt = (v: number) => money(v);
  protected fmtS = (v: number) => money(v, true);
}
