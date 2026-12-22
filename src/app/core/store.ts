// Acesso aos dados: Supabase (produção) ou localStorage (modo demonstração)
import type { SupabaseClient } from '@supabase/supabase-js';
import { DB, Table } from './models';

export const TABLES: Table[] = ['categories', 'sources', 'tags', 'months', 'incomes', 'transactions', 'extras', 'notes'];
/** Tabelas acrescentadas depois da primeira versão: se faltarem, a app funciona e avisa */
const OPTIONAL: Table[] = ['sources', 'tags', 'notes'];
const ORDER: Record<Table, string> = {
  categories: 'id', sources: 'id', tags: 'id', months: 'year', incomes: 'id', transactions: 'id', extras: 'id', notes: 'id',
};

type Row = Record<string, any>;

function normalize(table: Table, r: Row): Row {
  const o = { ...r };
  if ('amount' in o) o['amount'] = o['amount'] === null ? null : Number(o['amount']);
  if ('opening_override' in o) o['opening_override'] = o['opening_override'] === null ? null : Number(o['opening_override']);
  if (table === 'transactions' && !Array.isArray(o['tags'])) o['tags'] = [];
  return o;
}

export interface Store {
  loadAll(): Promise<DB>;
  insert<T = Row>(table: Table, rows: Row | Row[]): Promise<T[]>;
  update<T = Row>(table: Table, id: string, patch: Row): Promise<T>;
  remove(table: Table, id: string): Promise<void>;
  /** Atualiza todas as linhas em que field = value (ex.: mudar o nome de uma categoria) */
  updateWhere(table: Table, field: string, value: string, patch: Row): Promise<void>;
  /** Apaga todas as linhas em que field = value */
  removeWhere(table: Table, field: string, value: string): Promise<void>;
  setMonth(year: number, month: number, patch: Row): Promise<Row>;
}

export class LocalStore implements Store {
  private db: Record<string, Row[]>;
  constructor(private key = 'money-demo-db') {
    this.db = JSON.parse(localStorage.getItem(key) || 'null') || {};
    for (const t of TABLES) this.db[t] ||= [];
  }
  private save() { localStorage.setItem(this.key, JSON.stringify(this.db)); }
  async loadAll(): Promise<DB> {
    return { ...(structuredClone(this.db) as unknown as DB), _missing: [] };
  }
  async insert<T>(table: Table, rows: Row | Row[]): Promise<T[]> {
    const arr = (Array.isArray(rows) ? rows : [rows]).map((r) =>
      normalize(table, { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...r }));
    this.db[table].push(...arr);
    this.save();
    return structuredClone(arr) as T[];
  }
  async update<T>(table: Table, id: string, patch: Row): Promise<T> {
    const r = this.db[table].find((x) => x['id'] === id)!;
    Object.assign(r, patch);
    this.save();
    return normalize(table, structuredClone(r)) as T;
  }
  async remove(table: Table, id: string) {
    this.db[table] = this.db[table].filter((x) => x['id'] !== id);
    this.save();
  }
  async updateWhere(table: Table, field: string, value: string, patch: Row) {
    this.db[table].filter((x) => x[field] === value).forEach((x) => Object.assign(x, patch));
    this.save();
  }
  async removeWhere(table: Table, field: string, value: string) {
    this.db[table] = this.db[table].filter((x) => x[field] !== value);
    this.save();
  }
  async setMonth(year: number, month: number, patch: Row) {
    let r = this.db['months'].find((x) => x['year'] === year && x['month'] === month);
    if (!r) { r = { year, month, opening_override: null, notes: null }; this.db['months'].push(r); }
    Object.assign(r, patch);
    this.save();
    return normalize('months', structuredClone(r));
  }
}

export class SupaStore implements Store {
  constructor(private sb: SupabaseClient, private userId: string) {}
  async loadAll(): Promise<DB> {
    const out: Row = { _missing: [] };
    await Promise.all(TABLES.map(async (t) => {
      const rows: Row[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await this.sb.from(t).select('*').order(ORDER[t]).range(from, from + 999);
        if (error && OPTIONAL.includes(t)) { out['_missing'].push(t); break; }
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) break;
      }
      out[t] = rows.map((r) => normalize(t, r));
    }));
    return out as DB;
  }
  async insert<T>(table: Table, rows: Row | Row[]): Promise<T[]> {
    const arr = Array.isArray(rows) ? rows : [rows];
    const res: Row[] = [];
    for (let i = 0; i < arr.length; i += 500) {
      const { data, error } = await this.sb.from(table).insert(arr.slice(i, i + 500)).select();
      if (error) throw error;
      res.push(...data);
    }
    return res.map((r) => normalize(table, r)) as T[];
  }
  async update<T>(table: Table, id: string, patch: Row): Promise<T> {
    const { data, error } = await this.sb.from(table).update(patch).eq('id', id).select().single();
    if (error) throw error;
    return normalize(table, data) as T;
  }
  async remove(table: Table, id: string) {
    const { error } = await this.sb.from(table).delete().eq('id', id);
    if (error) throw error;
  }
  async updateWhere(table: Table, field: string, value: string, patch: Row) {
    const { error } = await this.sb.from(table).update(patch).eq(field, value);
    if (error) throw error;
  }
  async removeWhere(table: Table, field: string, value: string) {
    const { error } = await this.sb.from(table).delete().eq(field, value);
    if (error) throw error;
  }
  async setMonth(year: number, month: number, patch: Row) {
    const { data, error } = await this.sb.from('months')
      .upsert({ user_id: this.userId, year, month, ...patch }, { onConflict: 'user_id,year,month' })
      .select().single();
    if (error) throw error;
    return normalize('months', data);
  }
}
