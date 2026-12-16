// Formatação de valores e datas, e funções de meses ("2026-12")

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const fmtEUR = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });

export const round2 = (v: number) => Math.round(v * 100) / 100;
export const sum = <T extends { amount: number }>(arr: T[]) => round2(arr.reduce((s, x) => s + (Number(x.amount) || 0), 0));

/** "1 234,56 €", com "−" nos negativos e "+" opcional nos positivos */
export function money(v: number, sign = false): string {
  if (Math.abs(v) < 0.005) return fmtEUR.format(0);
  return (v < 0 ? '−' : sign ? '+' : '') + fmtEUR.format(Math.abs(v));
}
/** Valor para pôr num campo de texto: 12.5 → "12,5" */
export const toInput = (v: number | null | undefined) => (v ? String(v).replace('.', ',') : '');

export const pad2 = (n: number) => String(n).padStart(2, '0');
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
export const todayYM = () => todayISO().slice(0, 7);
export const ymKey = (y: number, m: number) => `${y}-${pad2(m)}`;
export const ymParts = (k: string) => k.split('-').map(Number) as [number, number];
export function ymAdd(k: string, n: number): string {
  let [y, m] = ymParts(k);
  m += n;
  while (m > 12) { m -= 12; y++; }
  while (m < 1) { m += 12; y--; }
  return ymKey(y, m);
}
export const ymLabel = (k: string) => { const [y, m] = ymParts(k); return `${MESES[m - 1]} ${y}`; };
export const ymShort = (k: string) => { const [y, m] = ymParts(k); return `${MES3[m - 1]} ${y}`; };
export const endOfMonthISO = (k: string) => { const [y, m] = ymParts(k); return `${k}-${pad2(new Date(y, m, 0).getDate())}`; };

/** "15 dez, segunda" (ou "15 dez 2026, segunda" com o ano) */
export function dayLabel(iso: string, withYear = false): string {
  const d = new Date(iso + 'T12:00');
  return `${d.getDate()} ${MES3[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}, ${DIAS[d.getDay()]}`;
}
/** "15 dez 2026" */
export function shortDate(iso: string): string {
  const d = new Date(iso + 'T12:00');
  return `${d.getDate()} ${MES3[d.getMonth()]} ${d.getFullYear()}`;
}

/** Texto normalizado para pesquisas (sem acentos nem maiúsculas) */
export const norm = (s: string) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

export const byDateDesc = (a: { date: string; created_at?: string }, b: { date: string; created_at?: string }) =>
  (b.date + (b.created_at || '')).localeCompare(a.date + (a.created_at || ''));
