// Gráficos: saldo no fim de cada mês, gastos por mês, por categoria e uma categoria ao longo do ano
import { Component, computed, inject } from '@angular/core';
import { DataService } from '../../core/data.service';
import { MES3, money, round2, sum, todayYM, ymParts } from '../../core/format';
import { PageHeadComponent } from '../../shared/page-head.component';
import { BarChartComponent, HbarsComponent, LineChartComponent } from '../../shared/charts.component';

@Component({
  selector: 'app-charts-page',
  imports: [PageHeadComponent, BarChartComponent, LineChartComponent, HbarsComponent],
  template: `
    <app-page-head title="Gráficos" />
    <div class="chips-row">
      @for (y of years(); track y) { <button class="chip" [class.on]="y === year()" (click)="data.chartYear.set(y)">{{ y }}</button> }
    </div>
    <div class="tiles">
      <div class="tile"><span>Gastos em {{ year() }}</span><b>{{ fmt(totalSpend()) }}</b></div>
      <div class="tile"><span>Média por mês</span><b>{{ fmt(rows().length ? totalSpend() / rows().length : 0) }}</b></div>
      <div class="tile"><span>Rendimentos</span><b>{{ fmt(incYear()) }}</b></div>
      <div class="tile"><span>Investido</span><b>{{ fmt(invYear()) }}</b></div>
    </div>
    <section class="card"><div class="card-head"><h2>Saldo no fim de cada mês</h2></div>
      <app-line-chart [labels]="labels()" [values]="balances()" /></section>
    <section class="card"><div class="card-head"><h2>Gastos por mês</h2></div>
      <div class="legend"><span><i style="background:var(--series-1)"></i>Variável</span><span><i style="background:var(--series-2)"></i>Fixo</span></div>
      <app-bar-chart [labels]="labels()" [series]="spendSeries()" />
      <p class="muted small">Sem a categoria Recebimentos. Toca numa barra para ver os valores.</p></section>
    <section class="card"><div class="card-head"><h2>Por categoria</h2>
      <div class="seg mini">
        <button [class.on]="data.catPeriod() === 'mes'" (click)="data.catPeriod.set('mes')">{{ monthShort() }}</button>
        <button [class.on]="data.catPeriod() === 'ano'" (click)="data.catPeriod.set('ano')">{{ year() }}</button>
      </div></div>
      @if (byCat().length) { <app-hbars [rows]="byCat()" /> } @else { <p class="empty">Sem movimentos.</p> }
    </section>
    <section class="card"><div class="card-head"><h2>Uma categoria ao longo do ano</h2></div>
      <select class="select" [value]="cat()" (change)="data.chartCat.set($any($event.target).value)">
        @for (c of cats(); track c) { <option [value]="c" [selected]="c === cat()">{{ c }}</option> }
      </select>
      <app-bar-chart [labels]="labels()" [series]="catSeries()" />
    </section>
    <div class="spacer"></div>`,
})
export class ChartsPage {
  protected data = inject(DataService);

  private firstMonth = computed(() => this.data.bounds().min);
  protected years = computed(() => [...new Set(this.data.ledger().rows.filter((r) => r.key >= this.firstMonth()).map((r) => r.y))]);
  protected year = computed(() => (this.years().includes(this.data.chartYear()) ? this.data.chartYear() : this.years().at(-1)!));
  protected rows = computed(() => this.data.ledger().rows.filter((r) => r.y === this.year() && r.key <= todayYM() && r.key >= this.firstMonth()));
  protected labels = computed(() => this.rows().map((r) => MES3[r.m - 1]));
  protected balances = computed(() => this.rows().map((r) => r.closing));

  /** Gasto de um mês (sem a categoria Recebimentos), opcionalmente só fixo ou variável */
  private spend(k: string, kind?: 'fixo' | 'variavel') {
    const txs = this.data.db().transactions.filter((t) => t.date.startsWith(k) && t.category !== 'Recebimentos'
      && (!kind || (kind === 'fixo') === (t.kind === 'fixo')));
    return Math.max(0, -sum(txs));
  }
  protected totalSpend = computed(() => round2(this.rows().reduce((s, r) => s + this.spend(r.key), 0)));
  protected incYear = computed(() => sum(this.data.db().incomes.filter((i) => i.year === this.year())));
  protected invYear = computed(() => -sum(this.data.db().extras.filter((e) => e.type === 'investimento' && e.date.startsWith(String(this.year())))));
  protected spendSeries = computed(() => [
    { name: 'Variável', color: '--series-1', values: this.rows().map((r) => this.spend(r.key, 'variavel')) },
    { name: 'Fixo', color: '--series-2', values: this.rows().map((r) => this.spend(r.key, 'fixo')) },
  ]);

  protected monthShort = computed(() => { const [y, m] = ymParts(this.data.ym()); return `${MES3[m - 1]} ${y}`; });
  protected byCat = computed(() => {
    const prefix = this.data.catPeriod() === 'mes' ? this.data.ym() : String(this.year());
    const by: Record<string, number> = {};
    this.data.db().transactions.filter((t) => t.date.startsWith(prefix)).forEach((t) => { by[t.category] = round2((by[t.category] || 0) + t.amount); });
    return Object.entries(by).map(([label, value]) => ({ label, value })).sort((a, b) => a.value - b.value);
  });

  protected cats = computed(() => this.data.categoryNames());
  protected cat = computed(() => { const c = this.data.chartCat(); return c && this.cats().includes(c) ? c : this.cats()[0]; });
  protected catSeries = computed(() => [{
    name: this.cat(), color: '--series-1',
    values: this.rows().map((r) => Math.max(0, -sum(this.data.db().transactions.filter((t) => t.date.startsWith(r.key) && t.category === this.cat())))),
  }]);

  protected fmt = (v: number) => money(v);
}
