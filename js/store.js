// Camada de dados: Supabase (produção) ou localStorage (modo demonstração)
export const TABLES = ['categories', 'sources', 'tags', 'months', 'incomes', 'transactions', 'extras'];
// Tabelas acrescentadas depois da primeira versão: se faltarem, a app funciona na mesma e avisa
const OPTIONAL = ['sources', 'tags'];

const num = (v) => (v === null || v === undefined ? null : Number(v));
function normalize(table, r) {
  const o = { ...r };
  if ('amount' in o) o.amount = num(o.amount);
  if ('opening_override' in o) o.opening_override = num(o.opening_override);
  if (table === 'transactions' && !Array.isArray(o.tags)) o.tags = [];
  return o;
}

export class LocalStore {
  constructor(key = 'money-demo-db') {
    this.key = key;
    this.db = JSON.parse(localStorage.getItem(key) || 'null') || {};
    for (const t of TABLES) this.db[t] ||= [];
  }
  save() { localStorage.setItem(this.key, JSON.stringify(this.db)); }
  async loadAll() { return { ...structuredClone(this.db), _missing: [] }; }
  async insert(table, rows) {
    const arr = (Array.isArray(rows) ? rows : [rows]).map((r) =>
      normalize(table, { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...r }));
    this.db[table].push(...arr);
    this.save();
    return structuredClone(arr);
  }
  async update(table, id, patch) {
    const r = this.db[table].find((x) => x.id === id);
    Object.assign(r, patch);
    this.save();
    return normalize(table, structuredClone(r));
  }
  async remove(table, id) {
    this.db[table] = this.db[table].filter((x) => x.id !== id);
    this.save();
  }
  async setMonth(year, month, patch) {
    let r = this.db.months.find((x) => x.year === year && x.month === month);
    if (!r) { r = { year, month, opening_override: null, notes: null }; this.db.months.push(r); }
    Object.assign(r, patch);
    this.save();
    return normalize('months', structuredClone(r));
  }
}

const ORDER = { categories: 'id', sources: 'id', tags: 'id', months: 'year', incomes: 'id', transactions: 'id', extras: 'id' };

export class SupaStore {
  constructor(sb, userId) { this.sb = sb; this.userId = userId; }
  async loadAll() {
    const out = { _missing: [] };
    await Promise.all(TABLES.map(async (t) => {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await this.sb.from(t).select('*').order(ORDER[t]).range(from, from + 999);
        if (error && OPTIONAL.includes(t)) { out._missing.push(t); break; }
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) break;
      }
      out[t] = rows.map((r) => normalize(t, r));
    }));
    return out;
  }
  async insert(table, rows) {
    const arr = Array.isArray(rows) ? rows : [rows];
    const res = [];
    for (let i = 0; i < arr.length; i += 500) {
      const { data, error } = await this.sb.from(table).insert(arr.slice(i, i + 500)).select();
      if (error) throw error;
      res.push(...data);
    }
    return res.map((r) => normalize(table, r));
  }
  async update(table, id, patch) {
    const { data, error } = await this.sb.from(table).update(patch).eq('id', id).select().single();
    if (error) throw error;
    return normalize(table, data);
  }
  async remove(table, id) {
    const { error } = await this.sb.from(table).delete().eq('id', id);
    if (error) throw error;
  }
  async setMonth(year, month, patch) {
    const { data, error } = await this.sb.from('months')
      .upsert({ user_id: this.userId, year, month, ...patch }, { onConflict: 'user_id,year,month' })
      .select().single();
    if (error) throw error;
    return normalize('months', data);
  }
}
