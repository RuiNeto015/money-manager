// Gráficos em SVG, feitos à mão (sem dependências), com toque/hover para ver valores
const NS = 'http://www.w3.org/2000/svg';
const fmt = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
const fmt0 = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 0 });
const money = (v) => (v < 0 ? '−' : '') + fmt.format(Math.abs(v));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Escala "redonda": passo 1/2/2,5/5 × 10^n, no máximo 4 intervalos
function niceScale(v) {
  if (v <= 0) return { max: 100, step: 25 };
  const raw = v / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw);
  return { max: step * Math.ceil(v / step), step };
}
const fmt1 = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 });
const short = (v) => (Math.abs(v) >= 1000 ? fmt1.format(v / 1000) + ' mil' : fmt0.format(v));

function frame(el, height) {
  el.innerHTML = '';
  el.classList.add('chart');
  const W = Math.max(260, el.clientWidth || 320);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${height}`);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', height);
  el.appendChild(svg);
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  el.appendChild(tip);
  return { svg, tip, W };
}
function add(parent, tag, attrs, text) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text;
  parent.appendChild(n);
  return n;
}
function showTip(tip, el, x, html) {
  tip.innerHTML = html;
  tip.hidden = false;
  const w = tip.offsetWidth;
  const left = Math.min(Math.max(x - w / 2, 0), el.clientWidth - w);
  tip.style.left = left + 'px';
}
function axes(svg, { W, H, pad, max, step }) {
  for (let i = 0; i <= Math.round(max / step); i++) {
    const v = step * i;
    const y = H - pad.b - (v / max) * (H - pad.t - pad.b);
    add(svg, 'line', { x1: pad.l, x2: W - pad.r, y1: y, y2: y, class: i === 0 ? 'axis' : 'grid' });
    add(svg, 'text', { x: pad.l - 6, y: y + 4, class: 'tick', 'text-anchor': 'end' }, short(v));
  }
}

// Barras verticais, empilhadas se houver mais de uma série
export function barChart(el, { labels, series, height = 190 }) {
  const { svg, tip, W } = frame(el, height);
  const pad = { t: 10, r: 4, b: 22, l: 44 };
  const totals = labels.map((_, i) => series.reduce((s, se) => s + Math.max(0, se.values[i] || 0), 0));
  const { max, step } = niceScale(Math.max(...totals, 0));
  axes(svg, { W, H: height, pad, max, step });
  const n = labels.length;
  const slot = (W - pad.l - pad.r) / n;
  const bw = Math.max(6, Math.min(28, slot * 0.6));
  const sy = (v) => (v / max) * (height - pad.t - pad.b);
  const marks = add(svg, 'g', {});
  labels.forEach((lab, i) => {
    const cx = pad.l + slot * i + slot / 2;
    let base = height - pad.b;
    const visible = series.filter((se) => (se.values[i] || 0) > 0);
    visible.forEach((se, k) => {
      const h = sy(se.values[i]);
      const top = k === visible.length - 1;
      const gap = k > 0 ? 2 : 0;
      const y = base - h;
      const hh = Math.max(0, h - gap);
      const r = top ? Math.min(4, hh / 2, bw / 2) : 0;
      const x0 = cx - bw / 2, x1 = cx + bw / 2, yb = base - gap;
      add(marks, 'path', {
        d: `M${x0},${yb} V${y + r} Q${x0},${y} ${x0 + r},${y} H${x1 - r} Q${x1},${y} ${x1},${y + r} V${yb} Z`,
        fill: `var(${se.color})`,
      });
      base = y;
    });
    add(svg, 'text', { x: cx, y: height - 6, class: 'tick', 'text-anchor': 'middle' }, lab);
    const hit = add(svg, 'rect', { x: pad.l + slot * i, y: 0, width: slot, height, fill: 'transparent', class: 'hit' });
    const html = `<b>${esc(lab)}</b>` + series.map((se) =>
      `<div><i style="background:var(${se.color})"></i>${esc(se.name)} <span>${money(se.values[i] || 0)}</span></div>`).join('') +
      (series.length > 1 ? `<div class="tip-total">Total <span>${money(totals[i])}</span></div>` : '');
    const on = () => {
      svg.querySelectorAll('.hit').forEach((h) => h.classList.remove('on'));
      hit.classList.add('on');
      showTip(tip, el, (cx / W) * el.clientWidth, html);
    };
    hit.addEventListener('pointerenter', on);
    hit.addEventListener('pointerdown', on);
  });
  el.addEventListener('pointerleave', (ev) => { if (ev.pointerType !== 'mouse') return; tip.hidden = true; svg.querySelectorAll('.hit').forEach((h) => h.classList.remove('on')); });
}

// Linha (ex.: evolução do saldo), com cruz e tooltip
export function lineChart(el, { labels, values, height = 190, name = 'Saldo' }) {
  const { svg, tip, W } = frame(el, height);
  const pad = { t: 12, r: 10, b: 22, l: 44 };
  const { max, step: tick } = niceScale(Math.max(...values, 0));
  axes(svg, { W, H: height, pad, max, step: tick });
  const n = labels.length;
  const step = n > 1 ? (W - pad.l - pad.r) / (n - 1) : 0;
  const x = (i) => (n > 1 ? pad.l + step * i : (W + pad.l) / 2);
  const y = (v) => height - pad.b - (Math.max(0, v) / max) * (height - pad.t - pad.b);
  const pts = values.map((v, i) => [x(i), y(v)]);
  add(svg, 'path', { d: 'M' + pts.map((p) => p.join(',')).join(' L'), class: 'line' });
  const cross = add(svg, 'line', { y1: pad.t, y2: height - pad.b, class: 'cross', visibility: 'hidden' });
  const dot = add(svg, 'circle', { r: 5, class: 'dot', visibility: 'hidden' });
  labels.forEach((lab, i) => {
    if (n <= 12 || i % Math.ceil(n / 12) === 0)
      add(svg, 'text', { x: x(i), y: height - 6, class: 'tick', 'text-anchor': 'middle' }, lab);
  });
  if (pts.length) {
    const [lx, ly] = pts[pts.length - 1];
    add(svg, 'circle', { cx: lx, cy: ly, r: 4, class: 'dot-end' });
  }
  const pick = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round((px - pad.l) / (step || 1))));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(values[i]));
    dot.setAttribute('visibility', 'visible');
    showTip(tip, el, (x(i) / W) * el.clientWidth, `<b>${esc(labels[i])}</b><div>${esc(name)} <span>${money(values[i])}</span></div>`);
  };
  svg.addEventListener('pointermove', pick);
  svg.addEventListener('pointerdown', pick);
  el.addEventListener('pointerleave', (ev) => { if (ev.pointerType !== 'mouse') return; tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); });
}

// Barras horizontais com rótulo e valor (ex.: gastos por categoria)
export function hbars(rows, { onClickAttr } = {}) {
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1);
  return `<div class="hbars">${rows.map((r) => `
    <div class="hbar" ${onClickAttr ? onClickAttr(r) : ''}>
      <div class="hbar-top"><span>${esc(r.label)}</span><span class="${r.value > 0 ? 'pos' : ''}">${r.value > 0 ? '+' : ''}${money(r.value)}</span></div>
      <div class="hbar-track"><div class="hbar-fill ${r.value > 0 ? 'pos' : ''}" style="width:${(Math.abs(r.value) / max) * 100}%"></div></div>
    </div>`).join('')}</div>`;
}
