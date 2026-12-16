// Etiquetas: juntam movimentos e acertos de vários meses (ex.: prendas de Natal em novembro e dezembro)
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { SheetService, ToastService } from '../../core/ui.service';
import { money, round2, ymLabel, ymShort } from '../../core/format';
import { PageHeadComponent } from '../../shared/page-head.component';
import { IconComponent } from '../../shared/icon.component';
import { HbarsComponent } from '../../shared/charts.component';
import { TxRowComponent, ExtraRowComponent } from '../../shared/rows.component';
import { ConfirmSheetComponent, NameSheetComponent } from '../forms/dialogs.component';

const period = (a?: string, b?: string) => {
  if (!a || !b) return 'Sem movimentos';
  const la = ymShort(a.slice(0, 7)), lb = ymShort(b.slice(0, 7));
  return la === lb ? la : `${la} – ${lb}`;
};

/** Ações partilhadas pela lista e pelo detalhe */
export function tagActions(data: DataService, sheets: SheetService, toast: ToastService, router: Router) {
  return {
    add() {
      sheets.open(NameSheetComponent, {
        title: 'Nova etiqueta', placeholder: 'ex.: Natal',
        submit: async (name: string) => {
          if (data.tagNames().includes(name)) return 'Já existe uma etiqueta com esse nome';
          if (data.missing().includes('tags')) return 'Corre primeiro a atualização do Supabase';
          await data.ensureTag(name);
          return null;
        },
      });
    },
    rename(old: string, goTo = false) {
      sheets.open(NameSheetComponent, {
        title: 'Mudar o nome', initial: old,
        submit: async (name: string) => {
          if (data.tagNames().includes(name)) return 'Já existe uma etiqueta com esse nome';
          await data.tagRename(old, name);
          if (goTo) router.navigate(['/etiquetas', name], { replaceUrl: true });
          return null;
        },
      });
    },
    remove(name: string, goBack = false) {
      const n = data.tagStats(name).count;
      sheets.open(ConfirmSheetComponent, {
        title: 'Apagar etiqueta', confirmLabel: 'Apagar',
        message: `Apagar #${name}?` + (n ? ` Os ${n} movimentos com esta etiqueta não são apagados, só ficam sem ela.` : ''),
        confirm: async () => {
          await data.tagDelete(name);
          toast.show('Etiqueta apagada');
          if (goBack) router.navigate(['/etiquetas']);
        },
      });
    },
  };
}

@Component({
  selector: 'app-tags-page',
  imports: [PageHeadComponent, RouterLink, IconComponent],
  template: `
    <app-page-head title="Etiquetas" sub="Juntam gastos de vários meses, ex.: Natal ou uma viagem." />
    <section class="card">
      <div class="card-head"><span></span>
        @if (list().length) { <button class="btn link" (click)="editing.set(!editing())">{{ editing() ? 'OK' : 'Editar' }}</button> }
      </div>
      @for (t of list(); track t.name) {
        @if (editing()) {
          <div class="row">
            <div class="row-main"><div class="row-title">#{{ t.name }}</div><div class="row-sub">{{ t.count }} movimento{{ t.count === 1 ? '' : 's' }}</div></div>
            <button class="icon-btn sm" aria-label="Mudar o nome" (click)="actions.rename(t.name)"><app-icon name="pencil" /></button>
            <button class="icon-btn sm danger" aria-label="Apagar" (click)="actions.remove(t.name)"><app-icon name="trash" /></button>
          </div>
        } @else {
          <a class="row" [routerLink]="['/etiquetas', t.name]">
            <div class="row-main"><div class="row-title">#{{ t.name }}</div>
              <div class="row-sub">{{ t.count }} movimento{{ t.count === 1 ? '' : 's' }} · {{ t.period }}</div></div>
            <span class="amt" [class.pos]="t.total > 0">{{ fmt(t.total) }}</span>
          </a>
        }
      } @empty { <p class="empty">Ainda não tens etiquetas.</p> }
      <div class="quick"><button class="chip" (click)="actions.add()">+ Nova etiqueta</button></div>
    </section>
    <div class="spacer"></div>`,
})
export class TagsPage {
  private data = inject(DataService);
  protected actions = tagActions(this.data, inject(SheetService), inject(ToastService), inject(Router));
  protected editing = signal(false);
  protected list = computed(() => this.data.tagNames().map((name) => {
    const s = this.data.tagStats(name);
    return { name, total: s.total, count: s.count, last: s.last, period: period(s.first, s.last) };
  }));
  protected fmt = (v: number) => money(v, true);
}

@Component({
  selector: 'app-tag-page',
  imports: [PageHeadComponent, HbarsComponent, TxRowComponent, ExtraRowComponent],
  template: `
    @let s = stats();
    <app-page-head [title]="'#' + name()" [sub]="period(s.first, s.last)" back="/etiquetas" />
    <section class="hero small">
      <div class="hero-label">Total</div><div class="hero-value">{{ fmt(s.total) }}</div>
      @if (s.txs.length && s.exs.length) { <p class="muted small">Movimentos {{ fmt(sumTx()) }} · Acertos {{ fmt(sumEx()) }}</p> }
    </section>
    @if (byMonth().length > 1) {
      <section class="card"><div class="card-head"><h2>Por mês</h2></div><app-hbars [rows]="byMonth()" /></section>
    }
    @if (s.txs.length) {
      <section class="card"><div class="card-head"><h2>Movimentos</h2></div>
        @for (t of s.txs; track t.id) { <app-tx-row [tx]="t" [withDate]="true" /> }</section>
    }
    @if (s.exs.length) {
      <section class="card"><div class="card-head"><h2>Acertos</h2></div>
        @for (e of s.exs; track e.id) { <app-extra-row [extra]="e" [withYear]="true" /> }</section>
    }
    <section class="card">
      <button class="row" (click)="actions.rename(name(), true)"><div class="row-main"><div class="row-title">Mudar o nome</div></div></button>
      <button class="row" (click)="actions.remove(name(), true)"><div class="row-main"><div class="row-title danger">Apagar etiqueta</div>
        <div class="row-sub">Os movimentos não são apagados, só ficam sem a etiqueta</div></div></button>
    </section>
    <div class="spacer"></div>`,
})
export class TagPage {
  private data = inject(DataService);
  protected actions = tagActions(this.data, inject(SheetService), inject(ToastService), inject(Router));
  readonly name = input.required<string>();
  protected stats = computed(() => this.data.tagStats(this.name()));
  protected sumTx = computed(() => round2(this.stats().txs.reduce((s, t) => s + t.amount, 0)));
  protected sumEx = computed(() => round2(this.stats().exs.reduce((s, e) => s + e.amount, 0)));
  protected byMonth = computed(() => {
    const by: Record<string, number> = {};
    const s = this.stats();
    [...s.txs, ...s.exs].forEach((x) => { const k = x.date.slice(0, 7); by[k] = round2((by[k] || 0) + x.amount); });
    return Object.entries(by).sort(([a], [b]) => a.localeCompare(b)).map(([k, value]) => ({ label: ymLabel(k), value }));
  });
  protected period = period;
  protected fmt = (v: number) => money(v, true);
}
