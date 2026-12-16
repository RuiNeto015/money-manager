import { evalExpr, hasOps } from './expr.js';
import { LocalStore, SupaStore } from './store.js';
import { barChart, lineChart, hbars } from './charts.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

/* ───────────────────────── Constantes ───────────────────────── */
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
// Categorias com que cada conta nova começa (cada pessoa pode depois editar as suas)
const DEFAULT_CATEGORIES = ['Almoço/Jantar', 'Café', 'Carro', 'Diversão', 'Fitness', 'Outros', 'Prendas', 'Recebimentos',
  'Roupa', 'Subscrições', 'Telemóvel', 'Levantamentos', 'Saúde', 'Investimentos', 'Desperdício', 'Necessidades', 'Viagens'];
// A ordem aqui é a ordem das secções na página À parte
const EXTRA_TYPES = {
  divida: { label: 'Dívida', plural: 'Dívidas', hint: 'Alguém me deve. Volta ao saldo quando marcares como paga.', sign: -1 },
  investimento: { label: 'Investimento', plural: 'Investimentos', hint: 'Trade Republic, PPR, ações…', sign: -1 },
  recebido: { label: 'Recebido', plural: 'Recebidos', hint: 'Prendas, apostas, reembolsos', sign: 1 },
  grupo: { label: 'Gasto à parte', plural: 'Gastos à parte', hint: 'Gastos que não queres contar no mês (ex.: viagem)', sign: -1 },
  ajuste: { label: 'Ajuste', plural: 'Ajustes', hint: 'Dinheiro vivo, taxas, transferências entre contas', sign: -1 },
};

/* ───────────────────────── Estado ───────────────────────── */
let store = null, sb = null, user = null, demo = false;
let D = { categories: [], sources: [], tags: [], months: [], incomes: [], transactions: [], extras: [], _missing: [] };
const UI = { ym: todayYM(), tab: 'mov', search: '', chartYear: new Date().getFullYear(), catPeriod: 'mes', chartCat: null, aparteYear: new Date().getFullYear() };

/* ───────────────────────── Utilitários ───────────────────────── */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtEUR = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
const round2 = (v) => Math.round(v * 100) / 100;
const sum = (arr, f = (x) => x.amount) => round2(arr.reduce((s, x) => s + (Number(f(x)) || 0), 0));
function money(v, { sign = false } = {}) {
  if (Math.abs(v) < 0.005) return fmtEUR.format(0);
  return (v < 0 ? '−' : sign ? '+' : '') + fmtEUR.format(Math.abs(v));
}
const amt = (v) => `<span class="amt ${v > 0 ? 'pos' : ''}">${money(v, { sign: true })}</span>`;
function pad2(n) { return String(n).padStart(2, '0'); }
function todayISO() { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function todayYM() { return todayISO().slice(0, 7); }
const ymKey = (y, m) => `${y}-${pad2(m)}`;
const ymParts = (k) => k.split('-').map(Number);
function ymAdd(k, n) { let [y, m] = ymParts(k); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return ymKey(y, m); }
const ymLabel = (k) => { const [y, m] = ymParts(k); return `${MESES[m - 1]} ${y}`; };
const dayLabel = (iso) => { const d = new Date(iso + 'T12:00'); return `${DIAS[d.getDay()]}, ${d.getDate()} ${MES3[d.getMonth()]}`; };
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const byDateDesc = (a, b) => (b.date + (b.created_at || '')).localeCompare(a.date + (a.created_at || ''));

function toast(msg, isError = false) {
  $$('.toast').forEach((x) => x.remove());
  const t = document.createElement('div');
  t.className = 'toast' + (isError ? ' err' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3000);
}
async function guard(fn) {
  try { return await fn(); }
  catch (e) { console.error(e); toast('Erro: ' + (e.message || e), true); throw e; }
}

/* ───────────────────────── Cálculo do saldo ───────────────────────── */
function extrasEffect(k) {
  let s = 0;
  for (const e of D.extras) {
    if (e.date.startsWith(k)) s += e.amount;
    if (e.type === 'divida' && e.settled_date && e.settled_date.startsWith(k)) s -= e.amount; // devolvida
  }
  return round2(s);
}
// Meses que têm alguma coisa registada
function dataMonths() {
  const keys = new Set();
  D.transactions.forEach((t) => keys.add(t.date.slice(0, 7)));
  D.incomes.forEach((i) => keys.add(ymKey(i.year, i.month)));
  D.extras.forEach((e) => { keys.add(e.date.slice(0, 7)); if (e.settled_date) keys.add(e.settled_date.slice(0, 7)); });
  D.months.forEach((m) => keys.add(ymKey(m.year, m.month)));
  return keys;
}
// Só se navega entre o primeiro mês com dados e o mês atual
function monthBounds() {
  const first = [...dataMonths()].sort()[0];
  const max = todayYM();
  return { min: first && first < max ? first : max, max };
}
function clampMonth() {
  const b = monthBounds();
  if (UI.ym < b.min) UI.ym = b.min;
  if (UI.ym > b.max) UI.ym = b.max;
}
const endOfMonthISO = (k) => { const [y, m] = ymParts(k); return `${k}-${pad2(new Date(y, m, 0).getDate())}`; };
function ledger() {
  const keys = dataMonths();
  keys.add(todayYM()); keys.add(UI.ym);
  const sorted = [...keys].sort();
  const rows = [], map = {};
  let prev = null;
  for (let k = sorted[0]; k <= sorted.at(-1); k = ymAdd(k, 1)) {
    const [y, m] = ymParts(k);
    const mo = D.months.find((x) => x.year === y && x.month === m);
    const inc = sum(D.incomes.filter((i) => i.year === y && i.month === m));
    const tx = sum(D.transactions.filter((t) => t.date.startsWith(k)));
    const ex = extrasEffect(k);
    const auto = prev ? prev.closing : 0;
    const override = mo?.opening_override ?? null;
    const opening = override ?? auto;
    const row = { key: k, y, m, opening, auto, override, inc, tx, ex, closing: round2(opening + inc + tx + ex), prevKey: prev?.key };
    rows.push(row); map[k] = row; prev = row;
  }
  return { rows, map };
}

/* ───────────────────────── Arranque ───────────────────────── */
async function boot() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    if (localStorage.getItem('money-demo-on')) return startDemo();
    return renderSetupMissing();
  }
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return renderLogin();
  await start(new SupaStore(sb, session.user.id), session.user);
}
function startDemo() {
  demo = true;
  localStorage.setItem('money-demo-on', '1');
  return start(new LocalStore(), { email: 'modo demonstração' });
}
async function start(s, u) {
  store = s; user = u;
  $('#app').innerHTML = `<main id="view"></main>${tabbarHTML()}`;
  $('#view').innerHTML = '<div class="loading">A carregar…</div>';
  await reload();
  if (!D.categories.length) {
    D.categories = await store.insert('categories', DEFAULT_CATEGORIES.map((name, i) => ({ name, position: i })));
  }
  await syncNames();
  window.addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && !$('.sheet')) { await reload(); render(); }
  });
  render();
}
async function reload() {
  try { D = await store.loadAll(); }
  catch (e) { toast('Sem ligação à base de dados: ' + e.message, true); }
}
// Garante que todas as etiquetas e empresas usadas nos movimentos existem nas respetivas listas
async function syncNames() {
  try {
    if (!D._missing.includes('tags')) {
      const used = new Set([...D.transactions.flatMap((t) => t.tags), ...D.extras.map((e) => e.group_name).filter(Boolean)]);
      const missing = [...used].filter((n) => !D.tags.some((t) => t.name === n));
      if (missing.length) D.tags.push(...await store.insert('tags', missing.map((name) => ({ name }))));
    }
    if (!D._missing.includes('sources')) {
      const missing = [...new Set(D.incomes.map((i) => i.source))].filter((n) => !D.sources.some((x) => x.name === n));
      if (missing.length) D.sources.push(...await store.insert('sources', missing.map((name, i) => ({ name, position: D.sources.length + i }))));
    }
  } catch (e) { console.warn(e); }
}

/* ───────────────────────── Ecrãs de entrada ───────────────────────── */
function renderSetupMissing() {
  $('#app').innerHTML = `
    <div class="auth">
      <div class="logo">€</div>
      <h1>Money</h1>
      <p class="muted">Falta configurar a ligação ao Supabase no ficheiro <code>config.js</code>.</p>
      <button class="btn primary" id="demo">Experimentar em modo demonstração</button>
      <p class="muted small">No modo demonstração os dados ficam só neste dispositivo.</p>
    </div>`;
  $('#demo').onclick = startDemo;
}
function renderLogin(mode = 'login') {
  $('#app').innerHTML = `
    <form class="auth" id="auth">
      <div class="logo">€</div>
      <h1>Money</h1>
      <input name="email" type="email" placeholder="Email" autocomplete="username" required>
      <input name="password" type="password" placeholder="Palavra-passe" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required minlength="6">
      <button class="btn primary" type="submit">${mode === 'login' ? 'Entrar' : 'Criar conta'}</button>
      <button class="btn link" type="button" id="switch">${mode === 'login' ? 'Primeira vez? Criar conta' : 'Já tenho conta'}</button>
      <p class="muted small" id="msg"></p>
    </form>`;
  $('#switch').onclick = () => renderLogin(mode === 'login' ? 'signup' : 'login');
  $('#auth').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const creds = { email: f.get('email'), password: f.get('password') };
    $('#msg').textContent = 'Aguarda…';
    const { data, error } = mode === 'login' ? await sb.auth.signInWithPassword(creds)
      : await sb.auth.signUp({ ...creds, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) {
      $('#msg').textContent = /signups? not allowed/i.test(error.message)
        ? 'Para já, só é possível entrar por convite. Pede a quem gere a app para te adicionar.'
        : /invalid login/i.test(error.message) ? 'Email ou palavra-passe errados.' : error.message;
      return;
    }
    if (!data.session) { $('#msg').textContent = 'Conta criada. Confirma o email e depois entra.'; return; }
    start(new SupaStore(sb, data.session.user.id), data.session.user);
  };
}

/* ───────────────────────── Navegação ───────────────────────── */
const ICONS = {
  mes: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  aparte: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  etiquetas: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.5"/>',
  graficos: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  mais: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>`;
function tabbarHTML() {
  return `<nav class="tabbar">
    <a href="#/" data-tab="mes">${icon('mes')}<span>Mês</span></a>
    <a href="#/aparte" data-tab="aparte">${icon('aparte')}<span>À parte</span></a>
    <button class="fab" data-action="add" aria-label="Adicionar">+</button>
    <a href="#/etiquetas" data-tab="etiquetas">${icon('etiquetas')}<span>Etiquetas</span></a>
    <a href="#/graficos" data-tab="graficos">${icon('graficos')}<span>Gráficos</span></a>
  </nav>`;
}
// Cabeçalho das páginas, com o botão das definições no canto
const settingsBtn = () => `<a class="icon-btn gear" href="#/mais" aria-label="Definições">${icon('mais')}</a>`;
function pageHead(title, sub = '', back = '') {
  return `<header class="phead">
    <div class="phead-top">${back ? `<a class="back" href="${back}">‹ Voltar</a>` : '<span></span>'}${settingsBtn()}</div>
    <h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</header>`;
}
function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const [name, ...rest] = h.split('/');
  return { name: name || 'mes', arg: rest.join('/') };
}
function render() {
  const r = route();
  const view = $('#view');
  if (!view) return;
  clampMonth();
  const tab = { mes: 'mes', aparte: 'aparte', etiquetas: 'etiquetas', etiqueta: 'etiquetas', graficos: 'graficos' }[r.name];
  $$('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  const views = { mes: viewMonth, aparte: viewAparte, etiquetas: viewTags, etiqueta: viewTag, graficos: viewCharts, mais: viewMore };
  const v = (views[r.name] || viewMonth)(r.arg);
  view.innerHTML = migrationBanner() + v.html;
  v.mount?.();
}
function migrationBanner() {
  if (!D._missing?.length) return '';
  return `<div class="banner">Falta correr a atualização <code>supabase/updates/2026-12-16-empresas-etiquetas.sql</code> no Supabase (SQL Editor). Até lá, não dá para gerir empresas nem etiquetas.</div>`;
}

/* ───────────────────────── Vista: Mês ───────────────────────── */
function bankCheck(k) { try { return JSON.parse(localStorage.getItem('bank:' + k) || 'null'); } catch { return null; } }

function monthExtras(k) {
  const own = D.extras.filter((e) => e.date.startsWith(k)).map((e) => ({ e, value: e.amount, returned: false }));
  const back = D.extras.filter((e) => e.type === 'divida' && e.settled_date?.startsWith(k))
    .map((e) => ({ e, value: -e.amount, returned: true }));
  return [...own, ...back].sort((a, b) => (b.returned ? b.e.settled_date : b.e.date).localeCompare(a.returned ? a.e.settled_date : a.e.date));
}

function viewMonth() {
  const L = ledger();
  const r = L.map[UI.ym];
  const b = monthBounds();
  const txs = D.transactions.filter((t) => t.date.startsWith(UI.ym)).sort(byDateDesc);
  const incs = D.incomes.filter((i) => i.year === r.y && i.month === r.m);
  const exs = monthExtras(UI.ym);
  const bank = bankCheck(UI.ym);
  const diff = bank ? round2(bank.value - r.closing) : null;
  const fixo = -sum(txs.filter((t) => t.kind === 'fixo'));
  const vari = -sum(txs.filter((t) => t.kind !== 'fixo'));
  const spent = -r.tx;

  const bankLine = !bank
    ? `<button class="bank" data-action="bank">Conferir com o banco</button>`
    : Math.abs(diff) < 0.005
      ? `<button class="bank ok" data-action="bank">✓ Bate certo com o banco</button>`
      : `<button class="bank warn" data-action="bank">Banco ${money(bank.value)} · diferença ${money(diff, { sign: true })}</button>`;
  const sources = sourcesList();

  const html = `
    <header class="mhead">
      <button class="icon-btn" data-action="month" data-d="-1" aria-label="Mês anterior" ${UI.ym <= b.min ? 'disabled' : ''}>‹</button>
      <h1>${ymLabel(UI.ym)}</h1>
      <button class="icon-btn" data-action="month" data-d="1" aria-label="Mês seguinte" ${UI.ym >= b.max ? 'disabled' : ''}>›</button>
      ${settingsBtn()}
    </header>
    <section class="hero">
      <div class="hero-label">Gasto ${UI.ym === todayYM() ? 'este mês' : 'no mês'}</div>
      <div class="hero-value">${spent < 0 ? '+' : ''}${money(Math.abs(spent))}</div>
      <div class="hero-sub">Fixo ${money(fixo)} · Variável ${money(vari)}</div>
      <div class="flow">
        <div class="flow-main"><span>Valor atual</span><b>${money(r.closing)}</b></div>
        <button data-action="opening"><span>Saldo inicial${r.override !== null ? ' <em class="badge">fixado</em>' : ''}</span><b>${money(r.opening)}</b></button>
        <div><span>Rendimentos</span><b>${money(r.inc, { sign: true })}</b></div>
        <div><span>À parte</span><b>${money(r.ex, { sign: true })}</b></div>
      </div>
      ${bankLine}
    </section>

    <section class="card">
      <div class="card-head"><h2>Rendimentos</h2><span class="muted">${money(r.inc)}</span></div>
      ${incs.map((i) => `
        <button class="row" data-action="edit-income" data-id="${i.id}">
          <div class="row-main"><div class="row-title">${esc(i.source)}</div>${i.expr ? `<div class="row-sub">${esc(i.expr)}</div>` : ''}</div>
          ${amt(i.amount)}
        </button>`).join('')}
      <div class="quick">${sources.length
        ? sources.map((s) => `<button class="chip" data-action="add-income" data-source="${esc(s)}">+ ${esc(s)}</button>`).join('')
        : `<button class="chip" data-action="add-source">+ Adicionar empresa</button>`}</div>
    </section>

    <div class="seg" role="tablist">
      ${[['mov', `Movimentos · ${txs.length}`], ['cat', 'Categorias'], ['fv', 'Fixo/Variável']].map(([k, l]) =>
        `<button class="${UI.tab === k ? 'on' : ''}" data-action="tab" data-tab="${k}">${l}</button>`).join('')}
    </div>
    <section class="card" id="tabbody">${monthTab(txs)}</section>

    <section class="card">
      <div class="card-head"><h2>À parte</h2><span class="muted">${money(r.ex, { sign: true })}</span></div>
      ${exs.length ? exs.map(extraRow).join('') : '<p class="empty">Nada à parte este mês.</p>'}
      <div class="quick"><button class="chip" data-action="add-extra">+ À parte</button></div>
    </section>
    <div class="spacer"></div>`;

  return {
    html,
    mount() {
      const s = $('#search');
      if (s) s.oninput = () => { UI.search = s.value; $('#txlist').innerHTML = txList(txs); };
    },
  };
}

function monthTab(txs) {
  if (UI.tab === 'mov') {
    return `<input id="search" class="search" type="search" placeholder="Procurar" value="${esc(UI.search)}">
            <div id="txlist">${txList(txs)}</div>`;
  }
  if (UI.tab === 'cat') {
    const by = {};
    txs.forEach((t) => { by[t.category] = round2((by[t.category] || 0) + t.amount); });
    const rows = Object.entries(by).map(([label, value]) => ({ label, value })).sort((a, b) => a.value - b.value);
    if (!rows.length) return '<p class="empty">Sem movimentos.</p>';
    return hbars(rows) + `<div class="total-row"><span>Total geral</span>${amt(sum(txs))}</div>`;
  }
  const fixo = sum(txs.filter((t) => t.kind === 'fixo'));
  const vari = sum(txs.filter((t) => t.kind !== 'fixo'));
  return hbars([{ label: 'Fixo', value: fixo }, { label: 'Variável', value: vari }]) +
    `<div class="total-row"><span>Total geral</span>${amt(round2(fixo + vari))}</div>`;
}

function txList(txs) {
  const q = norm(UI.search || '');
  const list = q ? txs.filter((t) => norm(`${t.description} ${t.category} ${t.tags.join(' ')}`).includes(q)) : txs;
  if (!list.length) return `<p class="empty">${q ? 'Nada encontrado.' : 'Ainda sem movimentos. Toca em + para adicionar.'}</p>`;
  const days = {};
  list.forEach((t) => (days[t.date] ||= []).push(t));
  return Object.entries(days).map(([d, ts]) => `<div class="day">${dayLabel(d)}</div>${ts.map((t) => txRow(t)).join('')}`).join('');
}
function txRow(t, { withDate = false } = {}) {
  return `<button class="row" data-action="edit-tx" data-id="${t.id}">
    <div class="row-main">
      <div class="row-title">${esc(t.description)}</div>
      <div class="row-sub">${withDate ? `${dayLabel(t.date)} · ` : ''}${esc(t.category)}${t.kind === 'fixo' ? ' · <em class="badge">Fixo</em>' : ''}${t.tags.map((g) => ` <em class="tag">#${esc(g)}</em>`).join('')}${t.expr ? ` · <span class="expr">${esc(t.expr)}</span>` : ''}</div>
    </div>${amt(t.amount)}</button>`;
}
function extraRow(x, { showType = true } = {}) {
  const e = x.e, T = EXTRA_TYPES[e.type];
  const status = e.type === 'divida'
    ? (x.returned ? 'Devolvida' : e.settled_date ? `Paga a ${dayLabel(e.settled_date)}` : '<em class="badge warn">por pagar</em>')
    : showType ? T.label : '';
  const parts = [status, e.group_name ? `<em class="tag">#${esc(e.group_name)}</em>` : '', dayLabel(x.returned ? e.settled_date : e.date)].filter(Boolean);
  return `<button class="row" data-action="edit-extra" data-id="${e.id}">
    <div class="row-main"><div class="row-title">${x.returned ? 'Pagou: ' : ''}${esc(e.description)}</div>
    <div class="row-sub">${parts.join(' · ')}</div></div>
    ${amt(x.value)}</button>`;
}

/* ───────────────────────── Vista: À parte ───────────────────────── */
function viewAparte() {
  const years = [...new Set([...D.extras.map((e) => Number(e.date.slice(0, 4))), new Date().getFullYear()])].sort();
  if (!years.includes(UI.aparteYear)) UI.aparteYear = years.at(-1);
  const yr = String(UI.aparteYear);
  const pending = D.extras.filter((e) => e.type === 'divida' && !e.settled_date).sort(byDateDesc);
  const sections = Object.entries(EXTRA_TYPES).map(([type, T]) => {
    let items = D.extras.filter((e) => e.type === type && e.date.startsWith(yr));
    if (type === 'divida') items = items.filter((e) => e.settled_date); // as por pagar aparecem em cima
    items.sort(byDateDesc);
    return { type, T, items };
  });
  const html = `
    ${pageHead('À parte', 'Mexe no saldo, mas não conta como gasto.')}
    <section class="card">
      <div class="card-head"><h2>Por pagar</h2><span class="muted">${money(-sum(pending))}</span></div>
      ${pending.length ? pending.map((e) => `
        <div class="row">
          <button class="row-main plain" data-action="edit-extra" data-id="${e.id}">
            <div class="row-title">${esc(e.description)}</div><div class="row-sub">${dayLabel(e.date)} ${e.date.slice(0, 4)}</div>
          </button>
          <span class="amt">${money(-e.amount)}</span>
          <button class="btn small" data-action="settle" data-id="${e.id}">Paga</button>
        </div>`).join('') : '<p class="empty">Ninguém te deve nada.</p>'}
      <div class="quick"><button class="chip" data-action="add-extra" data-type="divida">+ Dívida</button></div>
    </section>
    <div class="chips-row">${years.map((y) => `<button class="chip ${y === UI.aparteYear ? 'on' : ''}" data-action="aparte-year" data-y="${y}">${y}</button>`).join('')}</div>
    ${sections.map(({ type, T, items }) => `
      <section class="card">
        <div class="card-head"><h2>${type === 'divida' ? 'Dívidas pagas' : T.plural}</h2><span class="muted">${items.length ? money(type === 'divida' ? -sum(items) : sum(items), { sign: type !== 'divida' }) : ''}</span></div>
        ${items.length ? items.map((e) => extraRow({ e, value: type === 'divida' ? -e.amount : e.amount, returned: false }, { showType: false })).join('') : `<p class="empty">Nada em ${yr}.</p>`}
        <div class="quick"><button class="chip" data-action="add-extra" data-type="${type}">+ ${T.label}</button></div>
      </section>`).join('')}
    <div class="spacer"></div>`;
  return { html };
}

/* ───────────────────────── Vista: Etiquetas ───────────────────────── */
// Etiquetas juntam movimentos de vários meses (ex.: prendas de Natal em novembro e dezembro)
function tagStats(name) {
  const txs = D.transactions.filter((t) => t.tags.includes(name));
  const exs = D.extras.filter((e) => e.group_name === name);
  const dates = [...txs.map((t) => t.date), ...exs.map((e) => e.date)].sort();
  return { txs, exs, total: round2(sum(txs) + sum(exs)), count: txs.length + exs.length, first: dates[0], last: dates.at(-1) };
}
function tagNames() {
  const names = new Set([...D.tags.map((t) => t.name), ...D.transactions.flatMap((t) => t.tags), ...D.extras.map((e) => e.group_name).filter(Boolean)]);
  return [...names];
}
const periodLabel = (a, b) => {
  if (!a) return 'Sem movimentos';
  const la = `${MES3[ymParts(a)[1] - 1]} ${a.slice(0, 4)}`, lb = `${MES3[ymParts(b)[1] - 1]} ${b.slice(0, 4)}`;
  return la === lb ? la : `${la} – ${lb}`;
};
function viewTags() {
  const list = tagNames().map((name) => ({ name, ...tagStats(name) }))
    .sort((a, b) => (b.last || '9999').localeCompare(a.last || '9999') || a.name.localeCompare(b.name));
  const html = `
    ${pageHead('Etiquetas', 'Juntam gastos de vários meses, ex.: Natal ou uma viagem.')}
    <section class="card">
      ${list.length ? list.map((t) => `
        <a class="row" href="#/etiqueta/${encodeURIComponent(t.name)}">
          <div class="row-main"><div class="row-title">#${esc(t.name)}</div>
          <div class="row-sub">${t.count} movimento${t.count === 1 ? '' : 's'} · ${periodLabel(t.first, t.last)}</div></div>
          ${amt(t.total)}</a>`).join('') : '<p class="empty">Ainda não tens etiquetas.</p>'}
      <div class="quick"><button class="chip" data-action="add-tag">+ Nova etiqueta</button></div>
    </section>
    <div class="spacer"></div>`;
  return { html };
}
function viewTag(name) {
  const s = tagStats(name);
  const byMonth = {};
  s.txs.forEach((t) => { const k = t.date.slice(0, 7); byMonth[k] = round2((byMonth[k] || 0) + t.amount); });
  s.exs.forEach((e) => { const k = e.date.slice(0, 7); byMonth[k] = round2((byMonth[k] || 0) + e.amount); });
  const months = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
  const html = `
    ${pageHead('#' + esc(name), periodLabel(s.first, s.last), '#/etiquetas')}
    <section class="hero small"><div class="hero-label">Total</div><div class="hero-value">${money(s.total)}</div>
      ${s.txs.length && s.exs.length ? `<p class="muted small">Gastos do mês ${money(sum(s.txs))} · À parte ${money(sum(s.exs))}</p>` : ''}</section>
    ${months.length > 1 ? `<section class="card"><div class="card-head"><h2>Por mês</h2></div>
      ${hbars(months.map(([k, v]) => ({ label: ymLabel(k), value: v })))}</section>` : ''}
    ${s.txs.length ? `<section class="card"><div class="card-head"><h2>Movimentos</h2></div>${[...s.txs].sort(byDateDesc).map((t) => txRow(t, { withDate: true })).join('')}</section>` : ''}
    ${s.exs.length ? `<section class="card"><div class="card-head"><h2>À parte</h2></div>${[...s.exs].sort(byDateDesc).map((e) => extraRow({ e, value: e.amount, returned: false })).join('')}</section>` : ''}
    <section class="card">
      <button class="row" data-action="rename-tag" data-name="${esc(name)}"><div class="row-main"><div class="row-title">Mudar o nome</div></div></button>
      <button class="row" data-action="delete-tag" data-name="${esc(name)}"><div class="row-main"><div class="row-title danger">Apagar etiqueta</div><div class="row-sub">Os movimentos não são apagados, só perdem a etiqueta</div></div></button>
    </section>
    <div class="spacer"></div>`;
  return { html };
}

/* ───────────────────────── Vista: Gráficos ───────────────────────── */
function viewCharts() {
  const L = ledger();
  const years = [...new Set(L.rows.filter((r) => r.key >= monthBounds().min).map((r) => r.y))];
  if (!years.includes(UI.chartYear)) UI.chartYear = years.at(-1);
  const yr = String(UI.chartYear);
  const rows = L.rows.filter((r) => r.y === UI.chartYear && r.key <= todayYM() && r.key >= monthBounds().min);
  const spendTx = (t) => t.category !== 'Recebimentos';
  const monthSpend = (k, kind) => Math.max(0, -sum(D.transactions.filter((t) => t.date.startsWith(k) && spendTx(t) && (kind ? (kind === 'fixo') === (t.kind === 'fixo') : true))));
  const totalSpend = round2(rows.reduce((s, r) => s + monthSpend(r.key), 0));
  const incYear = sum(D.incomes.filter((i) => i.year === UI.chartYear));
  const invYear = -sum(D.extras.filter((e) => e.type === 'investimento' && e.date.startsWith(yr)));
  const cats = D.categories.filter((c) => !c.archived).sort((a, b) => a.position - b.position).map((c) => c.name);
  if (!UI.chartCat || !cats.includes(UI.chartCat)) UI.chartCat = cats[0];

  const periodTx = D.transactions.filter((t) => (UI.catPeriod === 'mes' ? t.date.startsWith(UI.ym) : t.date.startsWith(yr)));
  const byCat = {};
  periodTx.forEach((t) => { byCat[t.category] = round2((byCat[t.category] || 0) + t.amount); });
  const catRows = Object.entries(byCat).map(([label, value]) => ({ label, value })).sort((a, b) => a.value - b.value);

  const html = `
    ${pageHead('Gráficos')}
    <div class="chips-row">${years.map((y) => `<button class="chip ${y === UI.chartYear ? 'on' : ''}" data-action="chart-year" data-y="${y}">${y}</button>`).join('')}</div>
    <div class="tiles">
      <div class="tile"><span>Gastos em ${yr}</span><b>${money(totalSpend)}</b></div>
      <div class="tile"><span>Média por mês</span><b>${money(rows.length ? totalSpend / rows.length : 0)}</b></div>
      <div class="tile"><span>Rendimentos</span><b>${money(incYear)}</b></div>
      <div class="tile"><span>Investido</span><b>${money(invYear)}</b></div>
    </div>
    <section class="card"><div class="card-head"><h2>Saldo no fim de cada mês</h2></div><div id="ch-balance"></div></section>
    <section class="card"><div class="card-head"><h2>Gastos por mês</h2></div>
      <div class="legend"><span><i style="background:var(--series-1)"></i>Variável</span><span><i style="background:var(--series-2)"></i>Fixo</span></div>
      <div id="ch-spend"></div><p class="muted small">Sem a categoria Recebimentos. Toca numa barra para ver os valores.</p></section>
    <section class="card"><div class="card-head"><h2>Por categoria</h2>
      <div class="seg mini">
        <button class="${UI.catPeriod === 'mes' ? 'on' : ''}" data-action="cat-period" data-p="mes">${MES3[ymParts(UI.ym)[1] - 1]} ${ymParts(UI.ym)[0]}</button>
        <button class="${UI.catPeriod === 'ano' ? 'on' : ''}" data-action="cat-period" data-p="ano">${yr}</button>
      </div></div>
      ${catRows.length ? hbars(catRows) : '<p class="empty">Sem movimentos.</p>'}</section>
    <section class="card"><div class="card-head"><h2>Uma categoria ao longo do ano</h2></div>
      <select id="chart-cat" class="select">${cats.map((c) => `<option ${c === UI.chartCat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <div id="ch-cat"></div></section>
    <div class="spacer"></div>`;
  return {
    html,
    mount() {
      const labels = rows.map((r) => MES3[r.m - 1]);
      lineChart($('#ch-balance'), { labels, values: rows.map((r) => r.closing), name: 'Saldo' });
      barChart($('#ch-spend'), {
        labels, series: [
          { name: 'Variável', color: '--series-1', values: rows.map((r) => monthSpend(r.key, 'variavel')) },
          { name: 'Fixo', color: '--series-2', values: rows.map((r) => monthSpend(r.key, 'fixo')) },
        ],
      });
      const drawCat = () => barChart($('#ch-cat'), {
        labels, series: [{ name: UI.chartCat, color: '--series-1',
          values: rows.map((r) => Math.max(0, -sum(D.transactions.filter((t) => t.date.startsWith(r.key) && t.category === UI.chartCat)))) }],
      });
      drawCat();
      $('#chart-cat').onchange = (ev) => { UI.chartCat = ev.target.value; drawCat(); };
    },
  };
}

/* ───────────────────────── Vista: Definições ───────────────────────── */
// Lista ordenável e renomeável (usada para categorias e empresas)
function manageList(kind, items, usage) {
  return items.map((c, i) => `
    <div class="row cat-row ${c.archived ? 'archived' : ''}">
      <button class="row-main plain" data-action="rename-${kind}" data-id="${c.id}"><div class="row-title">${esc(c.name)}</div>
        <div class="row-sub">${usage(c.name)}${c.archived ? ' · escondida' : ''}</div></button>
      <button class="icon-btn sm" data-action="move-${kind}" data-id="${c.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
      <button class="icon-btn sm" data-action="move-${kind}" data-id="${c.id}" data-d="1" ${i === items.length - 1 ? 'disabled' : ''} aria-label="Descer">↓</button>
      <button class="btn tiny" data-action="archive-${kind}" data-id="${c.id}">${c.archived ? 'Mostrar' : 'Esconder'}</button>
    </div>`).join('');
}
function viewMore() {
  const cats = [...D.categories].sort((a, b) => a.position - b.position);
  const srcs = [...D.sources].sort((a, b) => a.position - b.position);
  const n = (arr, word) => `${arr.length} ${word}${arr.length === 1 ? '' : 's'}`;
  const html = `
    ${pageHead('Definições', '', 'javascript:history.back()')}
    <section class="card">
      <div class="card-head"><h2>Conta</h2></div>
      <div class="row"><div class="row-main"><div class="row-title">${esc(user?.email)}</div><div class="row-sub">${demo ? 'Dados guardados só neste dispositivo' : 'Sincronizado com o Supabase'}</div></div></div>
      ${demo ? '' : '<button class="row" data-action="password"><div class="row-main"><div class="row-title">Mudar palavra-passe</div></div></button>'}
      <button class="row" data-action="logout"><div class="row-main"><div class="row-title danger">${demo ? 'Sair do modo demonstração' : 'Terminar sessão'}</div></div></button>
    </section>
    <section class="card">
      <div class="card-head"><h2>Empresas</h2><button class="btn small" data-action="add-source">+ Nova</button></div>
      ${srcs.length ? manageList('source', srcs, (name) => n(D.incomes.filter((i) => i.source === name), 'rendimento'))
        : '<p class="empty">Ainda não tens empresas. Adiciona as empresas onde trabalhas para registares os rendimentos.</p>'}
    </section>
    <section class="card">
      <div class="card-head"><h2>Categorias</h2><button class="btn small" data-action="add-cat">+ Nova</button></div>
      ${manageList('cat', cats, (name) => n(D.transactions.filter((t) => t.category === name), 'movimento'))}
      <p class="muted small">Toca no nome para o mudar (os movimentos antigos são atualizados). "Esconder" tira a categoria dos formulários sem apagar o histórico.</p>
    </section>
    <section class="card">
      <div class="card-head"><h2>Dados</h2></div>
      <button class="row" data-action="export"><div class="row-main"><div class="row-title">Exportar cópia de segurança</div><div class="row-sub">Descarrega tudo num ficheiro .json</div></div></button>
      <label class="row"><div class="row-main"><div class="row-title">Importar ficheiro .json</div><div class="row-sub">Junta os dados de uma cópia de segurança ou de um histórico</div></div>
        <input type="file" id="import" accept=".json,application/json" hidden></label>
      <button class="row" data-action="refresh"><div class="row-main"><div class="row-title">Atualizar dados</div><div class="row-sub">Volta a ler tudo da base de dados</div></div></button>
    </section>
    <p class="muted small center">Money · ${D.transactions.length} movimentos guardados</p>
    <div class="spacer"></div>`;
  return { html, mount() { $('#import').onchange = (ev) => importFile(ev.target.files[0]); } };
}

/* ───────────────────────── Folhas (formulários) ───────────────────────── */
function openSheet({ title, body, onSave, saveLabel = 'Guardar', onMount, footer = '' }) {
  closeSheet();
  const root = document.createElement('div');
  root.className = 'sheet-wrap';
  root.innerHTML = `<div class="sheet-bg"></div>
    <form class="sheet" novalidate>
      <div class="sheet-head">
        <button type="button" class="btn link" data-close>Cancelar</button>
        <h3>${title}</h3>
        ${onSave ? `<button type="submit" class="btn link strong">${saveLabel}</button>` : '<span></span>'}
      </div>
      <div class="sheet-body">${body}${footer}</div>
    </form>`;
  document.body.appendChild(root);
  document.body.classList.add('noscroll');
  requestAnimationFrame(() => root.classList.add('open'));
  const form = $('.sheet', root);
  $('.sheet-bg', root).onclick = closeSheet;
  $('[data-close]', root).onclick = closeSheet;
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!onSave) return;
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try { if ((await onSave(form)) !== false) { closeSheet(); render(); } }
    catch { /* toast já mostrado */ }
    finally { btn.disabled = false; }
  };
  onMount?.(form);
  return form;
}
function closeSheet() {
  const w = $('.sheet-wrap');
  if (!w) return;
  w.classList.remove('open');
  document.body.classList.remove('noscroll');
  setTimeout(() => w.remove(), 250);
}

// Campo de valor com sinal (gasto/entrada) e contas
function amountField({ value = '', sign = -1, allowSign = true }) {
  return `
    <div class="amount-field">
      ${allowSign ? `<button type="button" class="sign ${sign < 0 ? 'neg' : 'pos'}" data-sign="${sign}">${sign < 0 ? '−' : '+'}</button>` : ''}
      <input name="amount" class="amount" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(value)}">
      <span class="cur">€</span>
    </div>
    <div class="amount-tools">
      <button type="button" data-op="+">+</button><button type="button" data-op="-">−</button>
      <span class="amount-result"></span>
    </div>`;
}
function wireAmount(form, onSignChange) {
  const input = $('input[name=amount]', form);
  const res = $('.amount-result', form);
  const signBtn = $('.sign', form);
  const upd = () => {
    const v = evalExpr(input.value);
    res.textContent = hasOps(input.value) ? (v === null ? 'conta inválida' : '= ' + money(Math.abs(v))) : '';
  };
  input.oninput = upd;
  $$('[data-op]', form).forEach((b) => b.onclick = () => { input.value += b.dataset.op; input.focus(); upd(); });
  if (signBtn) signBtn.onclick = () => setSign(form, -Number(signBtn.dataset.sign), true);
  form._onSign = onSignChange;
  upd();
}
function setSign(form, s, byUser = false) {
  const b = $('.sign', form);
  if (!b) return;
  b.dataset.sign = s; b.textContent = s < 0 ? '−' : '+';
  b.className = 'sign ' + (s < 0 ? 'neg' : 'pos');
  if (byUser) form._signTouched = true;
  form._onSign?.(s);
}
function readAmount(form) {
  const raw = $('input[name=amount]', form).value.trim();
  const v = evalExpr(raw);
  if (v === null || v === 0) { toast('Valor inválido', true); return null; }
  const b = $('.sign', form);
  const s = b ? Number(b.dataset.sign) : 1;
  const amount = round2(b ? s * Math.abs(v) : v);
  const expr = hasOps(raw) ? raw.replace(/\s+/g, '') : null;
  return { amount, expr };
}
// optional: numa escolha única, tocar outra vez no chip selecionado tira a seleção
function chips(name, options, selected, { multiple = false, optional = false } = {}) {
  return `<div class="chips" data-name="${name}" data-multiple="${multiple}" data-optional="${optional}">${options.map((o) => {
    const val = typeof o === 'string' ? o : o.value;
    const lab = typeof o === 'string' ? o : o.label;
    const on = multiple ? selected.includes(val) : selected === val;
    return `<button type="button" class="chip ${on ? 'on' : ''}" data-value="${esc(val)}">${lab}</button>`;
  }).join('')}</div>`;
}
function wireChips(form, onChange) {
  $$('.chips', form).forEach((g) => g.addEventListener('click', (ev) => {
    const c = ev.target.closest('.chip');
    if (!c || !c.dataset.value && c.dataset.value !== '') return;
    if (c.dataset.new !== undefined) return;
    if (g.dataset.multiple === 'true') c.classList.toggle('on');
    else if (g.dataset.optional === 'true' && c.classList.contains('on')) c.classList.remove('on');
    else { $$('.chip', g).forEach((x) => x.classList.remove('on')); c.classList.add('on'); }
    onChange?.(g.dataset.name, chipVal(form, g.dataset.name));
  }));
}
function chipVal(form, name) {
  const g = $(`.chips[data-name="${name}"]`, form);
  const on = $$('.chip.on', g).map((c) => c.dataset.value).filter((v) => v !== undefined);
  return g.dataset.multiple === 'true' ? on : on[0] ?? null;
}
const field = (label, inner) => `<label class="field"><span>${label}</span>${inner}</label>`;
const defaultDate = () => (UI.ym === todayYM() ? todayISO() : `${UI.ym}-01`);

// Empresas visíveis (as escondidas só aparecem se já estiverem selecionadas)
function sourcesList(include = null) {
  if (D._missing.includes('sources')) return [...new Set(D.incomes.map((i) => i.source))];
  const names = [...D.sources].sort((a, b) => a.position - b.position).filter((x) => !x.archived || x.name === include).map((x) => x.name);
  if (include && !names.includes(include)) names.push(include);
  return names;
}
// Etiquetas, das usadas mais recentemente para as mais antigas
function allTags() {
  const last = {};
  tagNames().forEach((n) => { last[n] = ''; });
  D.transactions.forEach((t) => t.tags.forEach((g) => { if (t.date > last[g]) last[g] = t.date; }));
  D.extras.forEach((e) => { if (e.group_name && e.date > last[e.group_name]) last[e.group_name] = e.date; });
  return Object.keys(last).sort((a, b) => last[b].localeCompare(last[a]) || a.localeCompare(b));
}
async function ensureTag(name) {
  if (!name || D._missing.includes('tags') || D.tags.some((t) => t.name === name)) return;
  const [t] = await store.insert('tags', { name });
  D.tags.push(t);
}
async function ensureSource(name) {
  if (!name || D._missing.includes('sources') || D.sources.some((x) => x.name === name)) return;
  const [x] = await store.insert('sources', { name, position: D.sources.length });
  D.sources.push(x);
}
// Botão "+ Nova …" dentro de um formulário: acrescenta um chip e seleciona-o
function wireNewChip(form, btnSel, chipsName, question, { multiple = false } = {}) {
  $(btnSel, form).onclick = () => {
    const name = prompt(question)?.trim();
    if (!name) return;
    const g = $(`.chips[data-name="${chipsName}"]`, form);
    let c = $$('.chip', g).find((x) => x.dataset.value === name);
    if (!c) { g.insertAdjacentHTML('beforeend', `<button type="button" class="chip" data-value="${esc(name)}">${esc(name)}</button>`); c = g.lastElementChild; }
    if (!multiple) $$('.chip', g).forEach((x) => x.classList.remove('on'));
    c.classList.add('on');
  };
}
function suggestions(q) {
  const nq = norm(q);
  if (nq.length < 2) return [];
  const idx = {};
  for (const t of D.transactions) {
    const k = norm(t.description);
    const o = (idx[k] ||= { description: t.description, category: t.category, kind: t.kind, count: 0, date: '' });
    o.count++;
    if (t.date >= o.date) { o.date = t.date; o.category = t.category; o.kind = t.kind; o.description = t.description; }
  }
  return Object.entries(idx)
    .filter(([k]) => k.includes(nq) && k !== nq)
    .map(([k, o]) => ({ ...o, starts: k.startsWith(nq) }))
    .sort((a, b) => (b.starts - a.starts) || (b.count - a.count))
    .slice(0, 5);
}

/* Formulário: movimento */
function txForm(t = null, preset = {}) {
  const isEdit = !!t;
  t ||= { date: defaultDate(), description: '', category: null, amount: -0, expr: null, kind: 'variavel', tags: [], ...preset };
  const cats = D.categories.filter((c) => !c.archived || c.name === t.category).sort((a, b) => a.position - b.position).map((c) => c.name);
  const tags = [...new Set([...allTags().slice(0, 12), ...t.tags])];
  const valueText = t.expr || (t.amount ? String(Math.abs(t.amount)).replace('.', ',') : '');
  return {
    body: `
      ${isEdit ? '' : typeSwitch('mov')}
      ${amountField({ value: valueText, sign: t.amount > 0 ? 1 : -1 })}
      <div class="field ac-wrap"><span>Motivo</span>
        <input name="description" autocomplete="off" placeholder="ex.: gasóleo golf" value="${esc(t.description)}" required>
        <div class="ac" hidden></div></div>
      <div class="field"><span>Categoria</span>${chips('category', cats, t.category)}</div>
      <div class="field"><span>Tipo</span>${chips('kind', [{ value: 'variavel', label: 'Variável' }, { value: 'fixo', label: 'Fixo' }], t.kind)}</div>
      ${field('Data', `<input name="date" type="date" value="${t.date}" max="${endOfMonthISO(todayYM())}" required>`)}
      <div class="field"><span>Etiquetas</span>${chips('tags', tags, t.tags, { multiple: true })}
        <button type="button" class="chip ghost" data-newtag>+ Nova etiqueta</button></div>`,
    footer: isEdit ? `<button type="button" class="btn danger block" data-delete>Apagar movimento</button>` : '',
    onMount(form) {
      wireAmount(form);
      wireChips(form);
      if (!isEdit) wireTypeSwitch(form);
      const desc = $('input[name=description]', form), ac = $('.ac', form);
      desc.oninput = () => {
        const s = suggestions(desc.value);
        ac.hidden = !s.length;
        ac.innerHTML = s.map((o, i) => `<button type="button" data-i="${i}"><b>${esc(o.description)}</b><span>${esc(o.category)} · ${o.kind === 'fixo' ? 'Fixo' : 'Variável'}</span></button>`).join('');
        ac.onclick = (ev) => {
          const b = ev.target.closest('button'); if (!b) return;
          const o = s[b.dataset.i];
          desc.value = o.description;
          selectChip(form, 'category', o.category);
          selectChip(form, 'kind', o.kind);
          ac.hidden = true;
        };
      };
      desc.onblur = () => setTimeout(() => { ac.hidden = true; }, 200);
      wireNewChip(form, '[data-newtag]', 'tags', 'Nome da etiqueta (ex.: Natal)', { multiple: true });
      $('[data-delete]', form)?.addEventListener('click', async () => {
        if (!confirm('Apagar este movimento?')) return;
        await guard(() => store.remove('transactions', t.id));
        D.transactions = D.transactions.filter((x) => x.id !== t.id);
        closeSheet(); render(); toast('Apagado');
      });
      if (!isEdit) $('input[name=amount]', form).focus();
    },
    async onSave(form) {
      const a = readAmount(form); if (!a) return false;
      const description = $('input[name=description]', form).value.trim();
      const category = chipVal(form, 'category');
      const date = $('input[name=date]', form).value;
      if (!description) { toast('Falta o motivo', true); return false; }
      if (!category) { toast('Escolhe uma categoria', true); return false; }
      if (!date) { toast('Falta a data', true); return false; }
      if (date.slice(0, 7) > todayYM()) { toast('A data não pode ser de um mês futuro', true); return false; }
      const row = { ...a, description, category, date, kind: chipVal(form, 'kind') || 'variavel', tags: chipVal(form, 'tags') };
      for (const g of row.tags) await guard(() => ensureTag(g));
      if (isEdit) {
        const u = await guard(() => store.update('transactions', t.id, row));
        D.transactions = D.transactions.map((x) => (x.id === t.id ? u : x));
      } else {
        const [n] = await guard(() => store.insert('transactions', row));
        D.transactions.push(n);
        if (date.slice(0, 7) !== UI.ym) UI.ym = date.slice(0, 7);
        toast('Guardado');
      }
    },
  };
}
function selectChip(form, name, value) {
  const g = $(`.chips[data-name="${name}"]`, form);
  $$('.chip', g).forEach((c) => c.classList.toggle('on', c.dataset.value === value));
}

/* Formulário: à parte */
function extraForm(e = null, preset = {}) {
  const isEdit = !!e;
  e ||= { type: preset.type || 'divida', date: defaultDate(), description: '', amount: 0, expr: null, group_name: null, settled_date: null };
  const T = EXTRA_TYPES[e.type];
  const tags = [...new Set([...allTags().slice(0, 12), ...(e.group_name ? [e.group_name] : [])])];
  const valueText = e.expr || (e.amount ? String(Math.abs(e.amount)).replace('.', ',') : '');
  return {
    body: `
      ${isEdit ? '' : typeSwitch('extra')}
      <div class="field"><span>Tipo</span>${chips('type', Object.entries(EXTRA_TYPES).map(([value, x]) => ({ value, label: x.label })), e.type)}
        <small class="hint">${T.hint}</small></div>
      ${amountField({ value: valueText, sign: e.amount ? Math.sign(e.amount) : T.sign })}
      ${field('Descrição', `<input name="description" autocomplete="off" value="${esc(e.description)}" required>`)}
      <div class="field"><span>Etiqueta <small>(opcional)</small></span>${chips('tag', tags, e.group_name, { optional: true })}
        <button type="button" class="chip ghost" data-newtag>+ Nova etiqueta</button></div>
      ${field('Data', `<input name="date" type="date" value="${e.date}" max="${endOfMonthISO(todayYM())}" required>`)}
      <div class="settle-box" ${e.type === 'divida' ? '' : 'hidden'}>
        ${field('Paga em <small>(deixa vazio se ainda não pagou)</small>', `<input name="settled_date" type="date" value="${e.settled_date || ''}">`)}
        <button type="button" class="chip" data-paidtoday>Pagou hoje</button>
      </div>`,
    footer: isEdit ? `<button type="button" class="btn danger block" data-delete>Apagar</button>` : '',
    onMount(form) {
      wireAmount(form);
      if (!isEdit) wireTypeSwitch(form);
      wireNewChip(form, '[data-newtag]', 'tag', 'Nome da etiqueta (ex.: Paris)');
      wireChips(form, (name, val) => {
        if (name !== 'type') return;
        $('.hint', form).textContent = EXTRA_TYPES[val].hint;
        $('.settle-box', form).hidden = val !== 'divida';
        if (!form._signTouched) setSign(form, EXTRA_TYPES[val].sign);
      });
      $('[data-paidtoday]', form).onclick = () => { $('input[name=settled_date]', form).value = todayISO(); };
      $('[data-delete]', form)?.addEventListener('click', async () => {
        if (!confirm('Apagar este movimento à parte?')) return;
        await guard(() => store.remove('extras', e.id));
        D.extras = D.extras.filter((x) => x.id !== e.id);
        closeSheet(); render(); toast('Apagado');
      });
      if (!isEdit) $('input[name=amount]', form).focus();
    },
    async onSave(form) {
      const a = readAmount(form); if (!a) return false;
      const type = chipVal(form, 'type');
      const description = $('input[name=description]', form).value.trim();
      const date = $('input[name=date]', form).value;
      if (!description) { toast('Falta a descrição', true); return false; }
      if (!date) { toast('Falta a data', true); return false; }
      if (date.slice(0, 7) > todayYM()) { toast('A data não pode ser de um mês futuro', true); return false; }
      const settled = type === 'divida' ? ($('input[name=settled_date]', form).value || null) : null;
      const row = { ...a, type, description, date, group_name: chipVal(form, 'tag') || null, settled_date: settled };
      await guard(() => ensureTag(row.group_name));
      if (isEdit) {
        const u = await guard(() => store.update('extras', e.id, row));
        D.extras = D.extras.map((x) => (x.id === e.id ? u : x));
      } else {
        const [n] = await guard(() => store.insert('extras', row));
        D.extras.push(n);
        toast('Guardado');
      }
    },
  };
}

/* Formulário: rendimento */
function incomeForm(i = null, preset = {}) {
  const isEdit = !!i;
  const [y, m] = ymParts(UI.ym);
  i ||= { year: y, month: m, source: preset.source || sourcesList()[0] || null, amount: 0, expr: null };
  const valueText = i.expr || (i.amount ? String(i.amount).replace('.', ',') : '');
  return {
    body: `
      ${isEdit ? '' : typeSwitch('income')}
      ${amountField({ value: valueText, allowSign: false })}
      <div class="field"><span>Empresa</span>${chips('source', sourcesList(i.source), i.source)}
        <button type="button" class="chip ghost" data-newsource>+ Nova empresa</button></div>
      <p class="muted small">Mês: <b>${MESES[i.month - 1]} ${i.year}</b>. Se recebeste em várias transferências, soma-as: <code>1500+500</code></p>`,
    footer: isEdit ? `<button type="button" class="btn danger block" data-delete>Apagar rendimento</button>` : '',
    onMount(form) {
      wireAmount(form);
      wireChips(form);
      if (!isEdit) wireTypeSwitch(form);
      wireNewChip(form, '[data-newsource]', 'source', 'Nome da empresa');
      $('[data-delete]', form)?.addEventListener('click', async () => {
        if (!confirm('Apagar este rendimento?')) return;
        await guard(() => store.remove('incomes', i.id));
        D.incomes = D.incomes.filter((x) => x.id !== i.id);
        closeSheet(); render();
      });
      if (!isEdit) $('input[name=amount]', form).focus();
    },
    async onSave(form) {
      const a = readAmount(form); if (!a) return false;
      const source = chipVal(form, 'source');
      if (!source) { toast('Escolhe a empresa', true); return false; }
      const row = { ...a, source, year: i.year, month: i.month };
      await guard(() => ensureSource(source));
      if (isEdit) {
        const u = await guard(() => store.update('incomes', i.id, row));
        D.incomes = D.incomes.map((x) => (x.id === i.id ? u : x));
      } else {
        const [n] = await guard(() => store.insert('incomes', row));
        D.incomes.push(n);
      }
    },
  };
}

function typeSwitch(current) {
  return `<div class="seg type-switch">${[['mov', 'Movimento'], ['extra', 'À parte'], ['income', 'Rendimento']].map(([k, l]) =>
    `<button type="button" class="${k === current ? 'on' : ''}" data-switch="${k}">${l}</button>`).join('')}</div>`;
}
function wireTypeSwitch(form) {
  $$('[data-switch]', form).forEach((b) => b.onclick = () => openForm(b.dataset.switch));
}
const FORM_TITLES = { mov: ['Novo movimento', 'Editar movimento'], extra: ['Novo à parte', 'Editar à parte'], income: ['Novo rendimento', 'Editar rendimento'] };
function openForm(kind, item = null, preset = {}) {
  const f = { mov: txForm, extra: extraForm, income: incomeForm }[kind](item, preset);
  openSheet({ title: FORM_TITLES[kind][item ? 1 : 0], ...f });
}

/* Saldo inicial e conferir com o banco */
function openingSheet() {
  const r = ledger().map[UI.ym];
  const prevLabel = r.prevKey ? `fecho de ${ymLabel(r.prevKey)}` : 'sem mês anterior';
  openSheet({
    title: 'Saldo inicial',
    body: `
      <p class="muted">${ymLabel(UI.ym)}</p>
      <label class="radio"><input type="radio" name="mode" value="auto" ${r.override === null ? 'checked' : ''}>
        <span><b>Automático</b><br><small>${prevLabel}: ${money(r.auto)}</small></span></label>
      <label class="radio"><input type="radio" name="mode" value="fixed" ${r.override !== null ? 'checked' : ''}>
        <span><b>Fixar um valor</b><br><small>Usa isto se transferiste dinheiro para outra conta ou para acertar com o banco.</small></span></label>
      ${amountField({ value: r.override !== null ? String(r.override).replace('.', ',') : '', allowSign: false })}`,
    onMount: (form) => wireAmount(form),
    async onSave(form) {
      const mode = $('input[name=mode]:checked', form).value;
      let override = null;
      if (mode === 'fixed') {
        const v = evalExpr($('input[name=amount]', form).value);
        if (v === null) { toast('Valor inválido', true); return false; }
        override = v;
      }
      const [y, m] = ymParts(UI.ym);
      const row = await guard(() => store.setMonth(y, m, { opening_override: override }));
      D.months = D.months.filter((x) => !(x.year === y && x.month === m)).concat(row);
    },
  });
}
function bankSheet() {
  const r = ledger().map[UI.ym];
  const b = bankCheck(UI.ym);
  openSheet({
    title: 'Conferir com o banco',
    body: `
      <p class="muted">Escreve o saldo que a app do banco mostra agora.</p>
      ${amountField({ value: b ? String(b.value).replace('.', ',') : '', allowSign: false })}
      <div class="bank-result"></div>
      <p class="muted small">Valor atual na app: <b>${money(r.closing)}</b></p>`,
    saveLabel: 'Guardar',
    onMount(form) {
      wireAmount(form);
      const input = $('input[name=amount]', form), out = $('.bank-result', form);
      const upd = () => {
        const v = evalExpr(input.value);
        if (v === null) { out.innerHTML = ''; return; }
        const d = round2(v - r.closing);
        out.innerHTML = Math.abs(d) < 0.005 ? '<div class="ok">✓ Bate certo!</div>'
          : `<div class="warn">Diferença de ${money(d, { sign: true })}<br><small>${d > 0 ? 'Tens mais no banco do que na app: falta registar uma entrada?' : 'Tens menos no banco: falta registar algum gasto?'}</small></div>`;
      };
      input.addEventListener('input', upd); upd();
      input.focus();
    },
    async onSave(form) {
      const v = evalExpr($('input[name=amount]', form).value);
      if (v === null) localStorage.removeItem('bank:' + UI.ym);
      else localStorage.setItem('bank:' + UI.ym, JSON.stringify({ value: v, at: new Date().toISOString() }));
    },
  });
}

/* ───────────────────────── Ações ───────────────────────── */
// Categorias e empresas funcionam da mesma forma: tabela, coleção em D e onde o nome é usado
const LISTS = {
  cat: { table: 'categories', coll: 'categories', label: 'categoria', usedIn: 'transactions', field: 'category' },
  source: { table: 'sources', coll: 'sources', label: 'empresa', usedIn: 'incomes', field: 'source' },
};
async function listAdd(kind) {
  const L = LISTS[kind];
  if (kind === 'source' && D._missing.includes('sources')) return toast('Corre primeiro a atualização do Supabase', true);
  const name = prompt(`Nome da nova ${L.label}`)?.trim(); if (!name) return;
  if (D[L.coll].some((c) => c.name === name)) return toast('Já existe', true);
  const [c] = await guard(() => store.insert(L.table, { name, position: D[L.coll].length }));
  D[L.coll].push(c); render();
}
async function listRename(kind, id) {
  const L = LISTS[kind];
  const c = D[L.coll].find((x) => x.id === id);
  const name = prompt('Novo nome', c.name)?.trim();
  if (!name || name === c.name) return;
  if (D[L.coll].some((x) => x.name === name)) return toast('Já existe', true);
  await guard(async () => {
    await store.update(L.table, id, { name });
    for (const r of D[L.usedIn].filter((r) => r[L.field] === c.name)) await store.update(L.usedIn, r.id, { [L.field]: name });
  });
  D[L.usedIn].forEach((r) => { if (r[L.field] === c.name) r[L.field] = name; });
  c.name = name; render();
}
async function listMove(kind, id, d) {
  const L = LISTS[kind];
  const items = [...D[L.coll]].sort((x, y) => x.position - y.position);
  const i = items.findIndex((x) => x.id === id), j = i + d;
  [items[i], items[j]] = [items[j], items[i]];
  await guard(() => Promise.all(items.map((c, k) => (c.position !== k ? store.update(L.table, c.id, { position: k }) : null))));
  items.forEach((c, k) => { c.position = k; }); render();
}
async function listArchive(kind, id) {
  const L = LISTS[kind];
  const c = D[L.coll].find((x) => x.id === id);
  await guard(() => store.update(L.table, id, { archived: !c.archived }));
  c.archived = !c.archived; render();
}

// Etiquetas
async function tagAdd() {
  if (D._missing.includes('tags')) return toast('Corre primeiro a atualização do Supabase', true);
  const name = prompt('Nome da nova etiqueta (ex.: Natal)')?.trim(); if (!name) return;
  if (tagNames().includes(name)) return toast('Já existe', true);
  await guard(() => ensureTag(name));
  render();
}
async function tagRename(oldName) {
  const name = prompt('Novo nome', oldName)?.trim();
  if (!name || name === oldName) return;
  if (tagNames().includes(name)) return toast('Já existe uma etiqueta com esse nome', true);
  await guard(async () => {
    const t = D.tags.find((x) => x.name === oldName);
    if (t) await store.update('tags', t.id, { name }); else await ensureTag(name);
    for (const tx of D.transactions.filter((x) => x.tags.includes(oldName))) {
      tx.tags = tx.tags.map((g) => (g === oldName ? name : g));
      await store.update('transactions', tx.id, { tags: tx.tags });
    }
    for (const e of D.extras.filter((x) => x.group_name === oldName)) {
      e.group_name = name;
      await store.update('extras', e.id, { group_name: name });
    }
    if (t) t.name = name;
  });
  location.hash = '#/etiqueta/' + encodeURIComponent(name);
}
async function tagDelete(name) {
  const s = tagStats(name);
  if (!confirm(`Apagar a etiqueta #${name}?` + (s.count ? `\n\nOs ${s.count} movimentos com esta etiqueta não são apagados, só ficam sem ela.` : ''))) return;
  await guard(async () => {
    for (const tx of s.txs) { tx.tags = tx.tags.filter((g) => g !== name); await store.update('transactions', tx.id, { tags: tx.tags }); }
    for (const e of s.exs) { e.group_name = null; await store.update('extras', e.id, { group_name: null }); }
    const t = D.tags.find((x) => x.name === name);
    if (t) { await store.remove('tags', t.id); D.tags = D.tags.filter((x) => x.id !== t.id); }
  });
  toast('Etiqueta apagada');
  location.hash = '#/etiquetas';
}

function passwordSheet() {
  openSheet({
    title: 'Mudar palavra-passe',
    body: `${field('Nova palavra-passe', '<input name="pw" type="password" autocomplete="new-password" minlength="6" required>')}
      ${field('Repete', '<input name="pw2" type="password" autocomplete="new-password" minlength="6" required>')}`,
    async onSave(form) {
      const pw = $('input[name=pw]', form).value, pw2 = $('input[name=pw2]', form).value;
      if (pw.length < 6) { toast('Mínimo de 6 caracteres', true); return false; }
      if (pw !== pw2) { toast('As palavras-passe não são iguais', true); return false; }
      const { error } = await sb.auth.updateUser({ password: pw });
      if (error) { toast(error.message, true); return false; }
      toast('Palavra-passe alterada');
    },
  });
}

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action, id = el.dataset.id;
  switch (a) {
    case 'add': return openForm('mov');
    case 'add-extra': return openForm('extra', null, { type: el.dataset.type });
    case 'add-income': return openForm('income', null, { source: el.dataset.source });
    case 'edit-tx': return openForm('mov', D.transactions.find((x) => x.id === id));
    case 'edit-extra': return openForm('extra', D.extras.find((x) => x.id === id));
    case 'edit-income': return openForm('income', D.incomes.find((x) => x.id === id));
    case 'month': UI.ym = ymAdd(UI.ym, Number(el.dataset.d)); UI.search = ''; render(); window.scrollTo(0, 0); return;
    case 'tab': UI.tab = el.dataset.tab; render(); return;
    case 'opening': return openingSheet();
    case 'bank': return bankSheet();
    case 'settle': {
      const e = D.extras.find((x) => x.id === id);
      const u = await guard(() => store.update('extras', id, { settled_date: todayISO() }));
      D.extras = D.extras.map((x) => (x.id === id ? u : x));
      render(); toast(`Paga: ${money(-e.amount)} voltaram ao saldo`); return;
    }
    case 'chart-year': UI.chartYear = Number(el.dataset.y); render(); return;
    case 'aparte-year': UI.aparteYear = Number(el.dataset.y); render(); return;
    case 'cat-period': UI.catPeriod = el.dataset.p; render(); return;
    case 'add-cat': return listAdd('cat');
    case 'add-source': return listAdd('source');
    case 'rename-cat': case 'rename-source': return listRename(a.split('-')[1], id);
    case 'move-cat': case 'move-source': return listMove(a.split('-')[1], id, Number(el.dataset.d));
    case 'archive-cat': case 'archive-source': return listArchive(a.split('-')[1], id);
    case 'add-tag': return tagAdd();
    case 'rename-tag': return tagRename(el.dataset.name);
    case 'delete-tag': return tagDelete(el.dataset.name);
    case 'password': return passwordSheet();
    case 'export': return exportData();
    case 'refresh': await reload(); await syncNames(); render(); toast('Atualizado'); return;
    case 'logout':
      if (demo) { if (!confirm('Sair do modo demonstração? Os dados de demonstração ficam guardados neste dispositivo.')) return; localStorage.removeItem('money-demo-on'); }
      else await sb.auth.signOut();
      location.hash = ''; location.reload(); return;
  }
});

/* ───────────────────────── Exportar / importar ───────────────────────── */
function exportData() {
  const keys = new Set();
  D.transactions.forEach((t) => keys.add(t.date.slice(0, 7)));
  D.incomes.forEach((i) => keys.add(ymKey(i.year, i.month)));
  D.extras.forEach((e) => keys.add(e.date.slice(0, 7)));
  D.months.forEach((m) => keys.add(ymKey(m.year, m.month)));
  const strip = ({ id, user_id, created_at, ...r }) => r;
  const months = [...keys].sort().map((k) => {
    const [y, m] = ymParts(k);
    return {
      year: y, month: m,
      opening_override: D.months.find((x) => x.year === y && x.month === m)?.opening_override ?? null,
      incomes: D.incomes.filter((i) => i.year === y && i.month === m).map(({ year, month, ...r }) => strip(r)),
      transactions: D.transactions.filter((t) => t.date.startsWith(k)).sort((a, b) => a.date.localeCompare(b.date)).map(strip),
      extras: D.extras.filter((e) => e.date.startsWith(k)).map(strip),
    };
  });
  const data = {
    version: 2, exported_at: new Date().toISOString(),
    categories: [...D.categories].sort((a, b) => a.position - b.position).map((c) => c.name),
    sources: [...D.sources].sort((a, b) => a.position - b.position).map((c) => c.name),
    tags: D.tags.map((t) => t.name),
    months,
  };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `money-backup-${todayISO()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function importFile(file) {
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { return toast('Ficheiro inválido', true); }
  if (!Array.isArray(data.months)) return toast('Ficheiro sem meses', true);
  const nTx = data.months.reduce((s, m) => s + (m.transactions?.length || 0), 0);
  const first = ymKey(data.months[0].year, data.months[0].month), last = ymKey(data.months.at(-1).year, data.months.at(-1).month);
  const overlap = D.transactions.some((t) => t.date.slice(0, 7) >= first && t.date.slice(0, 7) <= last);
  if (!confirm(`Importar ${data.months.length} meses (${ymLabel(first)} a ${ymLabel(last)}), com ${nTx} movimentos?` +
    (overlap ? '\n\n⚠️ Já tens movimentos nestes meses. Importar outra vez vai duplicá-los.' : ''))) return;
  toast('A importar…');
  await guard(async () => {
    const newCats = (data.categories || []).filter((n) => !D.categories.some((c) => c.name === n));
    if (newCats.length) D.categories.push(...await store.insert('categories', newCats.map((name, i) => ({ name, position: D.categories.length + i }))));
    const txs = [], incs = [], exs = [];
    for (const m of data.months) {
      if (m.opening_override !== null && m.opening_override !== undefined) {
        const row = await store.setMonth(m.year, m.month, { opening_override: m.opening_override });
        D.months = D.months.filter((x) => !(x.year === m.year && x.month === m.month)).concat(row);
      }
      (m.incomes || []).forEach((i) => incs.push({ source: i.source, amount: i.amount, expr: i.expr ?? null, year: m.year, month: m.month }));
      (m.transactions || []).forEach((t) => txs.push({ date: t.date, description: t.description, category: t.category, amount: t.amount, expr: t.expr ?? null, kind: t.kind || 'variavel', tags: t.tags || [] }));
      (m.extras || []).forEach((e) => exs.push({ date: e.date, type: e.type, description: e.description, amount: e.amount, expr: e.expr ?? null, group_name: e.group_name ?? null, settled_date: e.settled_date ?? null }));
    }
    const extraCats = [...new Set(txs.map((t) => t.category))].filter((n) => !D.categories.some((c) => c.name === n));
    if (extraCats.length) D.categories.push(...await store.insert('categories', extraCats.map((name, i) => ({ name, position: D.categories.length + i }))));
    if (incs.length) D.incomes.push(...await store.insert('incomes', incs));
    if (txs.length) D.transactions.push(...await store.insert('transactions', txs));
    if (exs.length) D.extras.push(...await store.insert('extras', exs));
  });
  await guard(async () => {
    if (!D._missing.includes('sources')) for (const n of data.sources || []) await ensureSource(n);
    if (!D._missing.includes('tags')) for (const n of data.tags || []) await ensureTag(n);
    await syncNames();
  });
  toast(`Importados ${nTx} movimentos`);
  render();
}

boot();
