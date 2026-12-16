// Avalia expressões simples no campo do valor: "36,2-24,6", "(95.55-32)/2", "1709.74+1484.09"
export function evalExpr(input: unknown): number | null {
  const s = String(input ?? '')
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .replace(/[−–]/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/^=/, '');
  if (!s) return null;
  let i = 0;
  const peek = () => s[i];
  function num(): number {
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (!m) throw new Error('num');
    i += m[0].length;
    return parseFloat(m[0]);
  }
  function factor(): number {
    if (peek() === '-') { i++; return -factor(); }
    if (peek() === '+') { i++; return factor(); }
    if (peek() === '(') {
      i++;
      const v = expr();
      if (peek() !== ')') throw new Error(')');
      i++;
      return v;
    }
    return num();
  }
  function term(): number {
    let v = factor();
    while (peek() === '*' || peek() === '/') {
      const op = s[i++];
      const r = factor();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function expr(): number {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const op = s[i++];
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  try {
    const v = expr();
    if (i !== s.length || !Number.isFinite(v)) return null;
    return Math.round(v * 100) / 100;
  } catch {
    return null;
  }
}

// true se o texto tem contas (e não é só um número)
export const hasOps = (s: unknown) => /[\d.,)]\s*[-+*/×÷−]/.test(String(s ?? ''));
