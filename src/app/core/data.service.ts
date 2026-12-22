// Estado da app: todos os dados do utilizador, cálculo do saldo e todas as alterações
import { Injectable, computed, inject, signal } from '@angular/core';
import {
  DB, EMPTY_DB, Table, Category, Source, Tag, Tx, Extra, Income, MonthRow, DEFAULT_CATEGORIES,
} from './models';
import { Store } from './store';
import { ToastService } from './ui.service';
import { round2, sum, todayYM, ymKey, ymParts, ymAdd, byDateDesc } from './format';

export interface LedgerRow {
  key: string; y: number; m: number;
  opening: number; auto: number; override: number | null;
  /** rendimentos, movimentos (líquido) e acertos do mês */
  inc: number; tx: number; ex: number;
  closing: number;
  prevKey?: string;
}

/** Categorias e empresas funcionam da mesma forma */
export type ListKind = 'categories' | 'sources';
const LIST_USAGE: Record<ListKind, { table: Table; field: string }> = {
  categories: { table: 'transactions', field: 'category' },
  sources: { table: 'incomes', field: 'source' },
};

@Injectable({ providedIn: 'root' })
export class DataService {
  private toast = inject(ToastService);
  private store!: Store;
  demo = false;

  readonly db = signal<DB>(EMPTY_DB);
  readonly loaded = signal(false);

  // Estado de navegação que se mantém ao mudar de página
  private rawYm = signal(todayYM());
  readonly monthTab = signal<'mov' | 'cat' | 'fv'>('mov');
  readonly search = signal('');
  readonly chartYear = signal(new Date().getFullYear());
  readonly catPeriod = signal<'mes' | 'ano'>('mes');
  readonly chartCat = signal<string | null>(null);
  readonly acertosYear = signal(new Date().getFullYear());

  /* ───────────── Leituras ───────────── */

  /** Meses com alguma coisa registada */
  readonly dataMonths = computed(() => {
    const d = this.db(), keys = new Set<string>();
    d.transactions.forEach((t) => keys.add(t.date.slice(0, 7)));
    d.incomes.forEach((i) => keys.add(ymKey(i.year, i.month)));
    d.extras.forEach((e) => { keys.add(e.date.slice(0, 7)); if (e.settled_date) keys.add(e.settled_date.slice(0, 7)); });
    d.months.forEach((m) => keys.add(ymKey(m.year, m.month)));
    return keys;
  });
  /** Só se navega entre o primeiro mês com dados e o mês atual */
  readonly bounds = computed(() => {
    const first = [...this.dataMonths()].sort()[0];
    const max = todayYM();
    return { min: first && first < max ? first : max, max };
  });
  readonly ym = computed(() => {
    const b = this.bounds(), k = this.rawYm();
    return k < b.min ? b.min : k > b.max ? b.max : k;
  });
  setYm(k: string) { this.rawYm.set(k); this.search.set(''); }
  moveMonth(n: number) { this.setYm(ymAdd(this.ym(), n)); }

  /** Efeito dos acertos no saldo de um mês (as dívidas voltam no mês em que são pagas) */
  private extrasEffect(k: string) {
    let s = 0;
    for (const e of this.db().extras) {
      if (e.date.startsWith(k)) s += e.amount;
      if (e.type === 'divida' && e.settled_date?.startsWith(k)) s -= e.amount;
    }
    return round2(s);
  }

  /** Saldo mês a mês: inicial (automático ou fixado) + rendimentos + movimentos + acertos */
  readonly ledger = computed(() => {
    const d = this.db();
    const keys = new Set(this.dataMonths());
    keys.add(todayYM());
    const sorted = [...keys].sort();
    const rows: LedgerRow[] = [], map: Record<string, LedgerRow> = {};
    let prev: LedgerRow | null = null;
    for (let k = sorted[0]; k <= sorted[sorted.length - 1]; k = ymAdd(k, 1)) {
      const [y, m] = ymParts(k);
      const mo = d.months.find((x) => x.year === y && x.month === m);
      const inc = sum(d.incomes.filter((i) => i.year === y && i.month === m));
      const tx = sum(d.transactions.filter((t) => t.date.startsWith(k)));
      const ex = this.extrasEffect(k);
      const auto = prev ? prev.closing : 0;
      const override = mo?.opening_override ?? null;
      const opening = override ?? auto;
      const row: LedgerRow = { key: k, y, m, opening, auto, override, inc, tx, ex, closing: round2(opening + inc + tx + ex), prevKey: prev?.key };
      rows.push(row); map[k] = row; prev = row;
    }
    return { rows, map };
  });
  readonly current = computed(() => this.ledger().map[this.ym()]);

  readonly categories = computed(() => [...this.db().categories].sort((a, b) => a.position - b.position));
  readonly sources = computed(() => [...this.db().sources].sort((a, b) => a.position - b.position));
  readonly missing = computed(() => this.db()._missing);

  /** Empresas visíveis (+ a indicada, mesmo que esteja escondida) */
  sourceNames(include: string | null = null): string[] {
    if (this.missing().includes('sources')) return [...new Set(this.db().incomes.map((i) => i.source))];
    const names = this.sources().filter((x) => !x.archived || x.name === include).map((x) => x.name);
    if (include && !names.includes(include)) names.push(include);
    return names;
  }
  categoryNames(include: string | null = null): string[] {
    const names = this.categories().filter((c) => !c.archived || c.name === include).map((c) => c.name);
    if (include && !names.includes(include)) names.push(include);
    return names;
  }

  /** Todas as etiquetas, das usadas mais recentemente para as mais antigas */
  readonly tagNames = computed(() => {
    const d = this.db(), last: Record<string, string> = {};
    d.tags.forEach((t) => (last[t.name] ??= ''));
    d.transactions.forEach((t) => t.tags.forEach((g) => { if (!last[g] || t.date > last[g]) last[g] = t.date; }));
    d.extras.forEach((e) => { const g = e.group_name; if (g && (!last[g] || e.date > last[g])) last[g] = e.date; });
    return Object.keys(last).sort((a, b) => last[b].localeCompare(last[a]) || a.localeCompare(b));
  });
  tagStats(name: string) {
    const d = this.db();
    const txs = d.transactions.filter((t) => t.tags.includes(name)).sort(byDateDesc);
    const exs = d.extras.filter((e) => e.group_name === name).sort(byDateDesc);
    const dates = [...txs.map((t) => t.date), ...exs.map((e) => e.date)].sort();
    return { txs, exs, total: round2(sum(txs) + sum(exs)), count: txs.length + exs.length, first: dates[0], last: dates[dates.length - 1] };
  }

  /** Sugestões ao escrever o motivo, com a última categoria e tipo usados */
  suggestions(q: string, norm: (s: string) => string) {
    const nq = norm(q);
    if (nq.length < 2) return [];
    const idx: Record<string, { description: string; category: string; kind: Tx['kind']; count: number; date: string }> = {};
    for (const t of this.db().transactions) {
      const k = norm(t.description);
      const o = (idx[k] ??= { description: t.description, category: t.category, kind: t.kind, count: 0, date: '' });
      o.count++;
      if (t.date >= o.date) Object.assign(o, { date: t.date, category: t.category, kind: t.kind, description: t.description });
    }
    return Object.entries(idx)
      .filter(([k]) => k.includes(nq) && k !== nq)
      .map(([k, o]) => ({ ...o, starts: k.startsWith(nq) }))
      .sort((a, b) => Number(b.starts) - Number(a.starts) || b.count - a.count)
      .slice(0, 5);
  }

  /* ───────────── Carregar ───────────── */

  async init(store: Store, demo: boolean) {
    this.store = store;
    this.demo = demo;
    await this.reload();
    if (!this.db().categories.length) {
      await this.insert('categories', DEFAULT_CATEGORIES.map((name, i) => ({ name, position: i })));
    }
    await this.syncNames();
    this.loaded.set(true);
  }
  async reload() {
    try { this.db.set(await this.store.loadAll()); }
    catch (e: any) { this.toast.show('Sem ligação à base de dados: ' + e.message, true); }
  }
  /** Garante que as etiquetas e empresas usadas nos movimentos existem nas respetivas listas */
  async syncNames() {
    try {
      const d = this.db();
      if (!d._missing.includes('tags')) {
        const used = new Set([...d.transactions.flatMap((t) => t.tags), ...d.extras.map((e) => e.group_name).filter((x): x is string => !!x)]);
        const missing = [...used].filter((n) => !d.tags.some((t) => t.name === n));
        if (missing.length) await this.insert('tags', missing.map((name) => ({ name })));
      }
      if (!d._missing.includes('sources')) {
        const missing = [...new Set(d.incomes.map((i) => i.source))].filter((n) => !this.db().sources.some((x) => x.name === n));
        if (missing.length) await this.insert('sources', missing.map((name, i) => ({ name, position: this.db().sources.length + i })));
      }
    } catch (e) { console.warn(e); }
  }

  /* ───────────── Escrever (Supabase + estado local) ───────────── */

  private async guard<T>(fn: () => Promise<T>): Promise<T> {
    try { return await fn(); }
    catch (e: any) { console.error(e); this.toast.show('Erro: ' + (e?.message || e), true); throw e; }
  }
  private patch(table: Table, fn: (rows: any[]) => any[]) {
    this.db.update((d) => ({ ...d, [table]: fn(d[table] as any[]) }));
  }
  async insert<T>(table: Table, rows: object | object[]): Promise<T[]> {
    const res = await this.guard(() => this.store.insert<T>(table, rows as any));
    this.patch(table, (r) => [...r, ...res]);
    return res;
  }
  async update<T extends { id: string }>(table: Table, id: string, patch: object): Promise<T> {
    const u = await this.guard(() => this.store.update<T>(table, id, patch as any));
    this.patch(table, (r) => r.map((x) => (x.id === id ? u : x)));
    return u;
  }
  async remove(table: Table, id: string) {
    await this.guard(() => this.store.remove(table, id));
    this.patch(table, (r) => r.filter((x) => x.id !== id));
  }
  private async updateWhere(table: Table, field: string, value: string, patch: object) {
    await this.guard(() => this.store.updateWhere(table, field, value, patch as any));
    this.patch(table, (r) => r.map((x) => (x[field] === value ? { ...x, ...patch } : x)));
  }
  private async removeWhere(table: Table, field: string, value: string) {
    await this.guard(() => this.store.removeWhere(table, field, value));
    this.patch(table, (r) => r.filter((x) => x[field] !== value));
  }

  async setOpening(ym: string, override: number | null) {
    const [y, m] = ymParts(ym);
    const row = await this.guard(() => this.store.setMonth(y, m, { opening_override: override })) as unknown as MonthRow;
    this.patch('months', (r) => [...r.filter((x) => !(x.year === y && x.month === m)), row]);
  }
  settleDebt(id: string, date: string | null) { return this.update<Extra>('extras', id, { settled_date: date }); }

  async ensureTag(name: string | null) {
    if (!name || this.missing().includes('tags') || this.db().tags.some((t) => t.name === name)) return;
    await this.insert<Tag>('tags', { name });
  }
  async ensureSource(name: string | null) {
    if (!name || this.missing().includes('sources') || this.db().sources.some((x) => x.name === name)) return;
    await this.insert<Source>('sources', { name, position: this.db().sources.length });
  }

  /* Categorias e empresas */
  listItems(kind: ListKind): (Category | Source)[] { return kind === 'categories' ? this.categories() : this.sources(); }
  usageCount(kind: ListKind, name: string) {
    const u = LIST_USAGE[kind];
    return (this.db()[u.table] as any[]).filter((r) => r[u.field] === name).length;
  }
  async listAdd(kind: ListKind, name: string) {
    await this.insert(kind, { name, position: this.listItems(kind).length });
  }
  async listRename(kind: ListKind, id: string, name: string) {
    const item = this.listItems(kind).find((x) => x.id === id)!;
    const u = LIST_USAGE[kind];
    await this.update(kind, id, { name });
    await this.updateWhere(u.table, u.field, item.name, { [u.field]: name });
  }
  async listMove(kind: ListKind, id: string, d: number) {
    const items = [...this.listItems(kind)];
    const i = items.findIndex((x) => x.id === id), j = i + d;
    [items[i], items[j]] = [items[j], items[i]];
    for (const [k, c] of items.entries()) if (c.position !== k) await this.update(kind, c.id, { position: k });
  }
  async listArchive(kind: ListKind, id: string) {
    const item = this.listItems(kind).find((x) => x.id === id)!;
    await this.update(kind, id, { archived: !item.archived });
  }
  /** Apaga uma categoria/empresa. Os movimentos passam para `moveTo`, ou são apagados se moveTo = null */
  async listDelete(kind: ListKind, id: string, moveTo: string | null) {
    const item = this.listItems(kind).find((x) => x.id === id)!;
    const u = LIST_USAGE[kind];
    if (this.usageCount(kind, item.name)) {
      if (moveTo) await this.updateWhere(u.table, u.field, item.name, { [u.field]: moveTo });
      else await this.removeWhere(u.table, u.field, item.name);
    }
    await this.remove(kind, id);
  }

  /* Etiquetas */
  async tagRename(oldName: string, name: string) {
    const t = this.db().tags.find((x) => x.name === oldName);
    if (t) await this.update('tags', t.id, { name }); else await this.ensureTag(name);
    for (const tx of this.db().transactions.filter((x) => x.tags.includes(oldName))) {
      await this.update('transactions', tx.id, { tags: tx.tags.map((g) => (g === oldName ? name : g)) });
    }
    await this.updateWhere('extras', 'group_name', oldName, { group_name: name });
  }
  async tagDelete(name: string) {
    for (const tx of this.db().transactions.filter((x) => x.tags.includes(name))) {
      await this.update('transactions', tx.id, { tags: tx.tags.filter((g) => g !== name) });
    }
    await this.updateWhere('extras', 'group_name', name, { group_name: null });
    const t = this.db().tags.find((x) => x.name === name);
    if (t) await this.remove('tags', t.id);
  }

  /* Notas */
  readonly notes = computed(() => [...this.db().notes].sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
  async noteCreate(): Promise<string> {
    const now = new Date().toISOString();
    const [n] = await this.insert<{ id: string }>('notes', { content: '', updated_at: now });
    return n.id;
  }
  noteSave(id: string, content: string) {
    return this.update('notes', id, { content, updated_at: new Date().toISOString() });
  }

  /* ───────────── Cópia de segurança ───────────── */

  exportJSON(): string {
    const d = this.db();
    const strip = ({ id, user_id, created_at, ...r }: any) => r;
    const months = [...this.dataMonths()].sort().map((k) => {
      const [y, m] = ymParts(k);
      return {
        year: y, month: m,
        opening_override: d.months.find((x) => x.year === y && x.month === m)?.opening_override ?? null,
        incomes: d.incomes.filter((i) => i.year === y && i.month === m).map(({ year, month, ...r }) => strip(r)),
        transactions: d.transactions.filter((t) => t.date.startsWith(k)).sort((a, b) => a.date.localeCompare(b.date)).map(strip),
        extras: d.extras.filter((e) => e.date.startsWith(k)).map(strip),
      };
    });
    return JSON.stringify({
      version: 3, exported_at: new Date().toISOString(),
      categories: this.categories().map((c) => c.name),
      sources: this.sources().map((c) => c.name),
      tags: d.tags.map((t) => t.name),
      notes: d.notes.map(({ content, created_at, updated_at }) => ({ content, created_at, updated_at })),
      months,
    }, null, 1);
  }

  /** Resumo de um ficheiro antes de importar */
  inspectImport(data: any) {
    if (!Array.isArray(data?.months) || !data.months.length) return null;
    const first = ymKey(data.months[0].year, data.months[0].month);
    const last = ymKey(data.months.at(-1).year, data.months.at(-1).month);
    const nTx = data.months.reduce((s: number, m: any) => s + (m.transactions?.length || 0), 0);
    const overlap = this.db().transactions.some((t) => t.date.slice(0, 7) >= first && t.date.slice(0, 7) <= last);
    return { first, last, nMonths: data.months.length, nTx, overlap };
  }
  async importJSON(data: any) {
    const has = (n: string, list: { name: string }[]) => list.some((c) => c.name === n);
    const newCats = (data.categories || []).filter((n: string) => !has(n, this.db().categories));
    if (newCats.length) await this.insert('categories', newCats.map((name: string, i: number) => ({ name, position: this.db().categories.length + i })));
    const txs: object[] = [], incs: object[] = [], exs: object[] = [];
    for (const m of data.months) {
      if (m.opening_override !== null && m.opening_override !== undefined) await this.setOpening(ymKey(m.year, m.month), m.opening_override);
      (m.incomes || []).forEach((i: Income) => incs.push({ source: i.source, amount: i.amount, expr: i.expr ?? null, year: m.year, month: m.month }));
      (m.transactions || []).forEach((t: Tx) => txs.push({ date: t.date, description: t.description, category: t.category, amount: t.amount, expr: t.expr ?? null, kind: t.kind || 'variavel', tags: t.tags || [] }));
      (m.extras || []).forEach((e: Extra) => exs.push({ date: e.date, type: e.type, description: e.description, amount: e.amount, expr: e.expr ?? null, group_name: e.group_name ?? null, settled_date: e.settled_date ?? null }));
    }
    const extraCats = [...new Set(txs.map((t: any) => t.category as string))].filter((n) => !has(n, this.db().categories));
    if (extraCats.length) await this.insert('categories', extraCats.map((name, i) => ({ name, position: this.db().categories.length + i })));
    if (incs.length) await this.insert('incomes', incs);
    if (txs.length) await this.insert('transactions', txs);
    if (exs.length) await this.insert('extras', exs);
    for (const n of data.sources || []) await this.ensureSource(n);
    for (const n of data.tags || []) await this.ensureTag(n);
    const notes = (data.notes || []).filter((n: any) => n?.content?.trim() && !this.db().notes.some((x) => x.content === n.content));
    if (notes.length && !this.missing().includes('notes')) await this.insert('notes', notes);
    await this.syncNames();
  }
}
