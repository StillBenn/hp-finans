/* Hand-built SVG charts: line/area, bars (grouped or stacked), donut and sparkline.
   They size themselves to their box, redraw on resize, and every chart has a hover tooltip. */
import { h, s } from './ui.js?v=9';
import * as fmt from './fmt.js?v=9';
import { MONTHS } from './model.js?v=9';

/* validated categorical order (dark surface #061544) */
export const PALETTE = ['#338ced', '#e76624', '#00a888', '#d28e05', '#9887ef', '#e24d8b'];
export const C = { revenue: '#338ced', cost: '#e76624', net: '#00a888', bad: '#f87171', good: '#34d399', warn: '#fbbf24', line: '#7dc1ff' };

function niceStep(range, count) {
  const raw = range / Math.max(1, count);
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
export function ticks(min, max, count = 4) {
  if (min === max) { if (min === 0) { max = 1; } else { min = Math.min(0, min); max = Math.max(0, max); } }
  const st = niceStep(max - min, count);
  const lo = Math.floor(min / st) * st, hi = Math.ceil(max / st) * st;
  const out = [];
  for (let v = lo; v <= hi + st / 2; v += st) out.push(Math.round(v / st) * st);
  return out;
}

/* a chart box that redraws itself at its real width */
function frame(cls, height, draw) {
  const box = h('div.chart', { class: cls || '', style: { height: height + 'px' } });
  const tip = h('div.chart-tip', { role: 'presentation' });
  let w = 0;
  const render = () => {
    const nw = Math.round(box.clientWidth);
    if (!nw || nw === w) return;
    w = nw;
    box.querySelectorAll('svg').forEach((n) => n.remove());
    const svg = draw(w, height, tip, box);
    box.prepend(svg);
  };
  box.append(tip);
  const ro = new ResizeObserver(() => render());
  ro.observe(box);
  requestAnimationFrame(render);
  return box;
}

function showTip(tip, box, x, title, rows) {
  tip.replaceChildren(h('div.tip-title', title), ...rows.map((r) =>
    r.sep ? h('div.tip-sep') : h('div.tip-row', { class: r.strong ? 'strong' : '' },
      r.color ? h('i', { style: { background: r.color } }) : h('i.blank'), h('span', r.name), h('b', r.value))));
  tip.classList.add('on');
  const bw = box.clientWidth, tw = tip.offsetWidth;
  let left = x + 14;
  if (left + tw > bw - 4) left = x - tw - 14;
  tip.style.left = Math.max(4, left) + 'px';
}
const hideTip = (tip) => tip.classList.remove('on');

const PAD = { t: 14, r: 12, b: 28, l: 70 };

/* ---------- line / area ----------
   series: [{ name, color, values, area, dash, width }]   labels default: month short names */
export function lineChart({ series, labels, height = 260, format = fmt.compact, tipFormat = fmt.eur, negative = false, extraRows, markers = [], min, cls }) {
  return frame('chart-line ' + (cls || ''), height, (W, H, tip, box) => {
    const n = series[0].values.length;
    const all = series.flatMap((x) => x.values).filter((v) => v != null);
    let lo = Math.min(0, ...all), hi = Math.max(0, ...all);
    if (min != null) lo = Math.min(lo, min);
    const T = ticks(lo, hi, H < 200 ? 3 : 4);
    lo = T[0]; hi = T[T.length - 1];
    const pl = W < 420 ? 60 : PAD.l;
    const iw = W - pl - PAD.r, ih = H - PAD.t - PAD.b;
    const X = (i) => pl + (n === 1 ? iw / 2 : (i * iw) / (n - 1));
    const Y = (v) => PAD.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
    const lab = labels || MONTHS.map((m) => m.slice(0, 3));
    const id = 'g' + Math.random().toString(36).slice(2, 8);
    const svg = s('svg', { width: W, height: H, class: 'ch', role: 'img', 'aria-label': series.map((x) => x.name).join(', ') });
    const defs = s('defs');
    svg.append(defs);
    // grid + y axis
    const g = s('g', { class: 'ch-grid' });
    for (const t of T) {
      g.append(s('line', { x1: pl, x2: W - PAD.r, y1: Y(t), y2: Y(t), class: t === 0 ? 'zero' : '' }));
      g.append(s('text', { x: pl - 8, y: Y(t) + 4, 'text-anchor': 'end' }, format(t)));
    }
    const step = W < 520 ? 2 : 1;
    lab.forEach((l, i) => { if (i % step === 0 || (i === n - 1 && step === 1)) g.append(s('text', { x: X(i), y: H - 8, 'text-anchor': 'middle' }, l)); });
    svg.append(g);
    // series
    series.forEach((se, k) => {
      const pts = se.values.map((v, i) => [X(i), Y(v ?? 0)]);
      const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
      if (se.area) {
        const gid = `${id}a${k}`;
        defs.append(s('linearGradient', { id: gid, x1: 0, x2: 0, y1: 0, y2: 1 },
          s('stop', { offset: '0%', 'stop-color': se.color, 'stop-opacity': 0.32 }), s('stop', { offset: '100%', 'stop-color': se.color, 'stop-opacity': 0.02 })));
        const base = Y(Math.max(lo, Math.min(hi, 0)));
        const area = s('path', { d: `${d}L${pts[n - 1][0]},${base}L${pts[0][0]},${base}Z`, fill: `url(#${gid})`, class: 'ch-area' });
        if (negative) {
          // below zero the fill turns into the warning red
          const cu = `${id}u${k}`, cd = `${id}d${k}`;
          defs.append(s('clipPath', { id: cu }, s('rect', { x: 0, y: 0, width: W, height: Math.max(0, base) })));
          defs.append(s('clipPath', { id: cd }, s('rect', { x: 0, y: base, width: W, height: Math.max(0, H - base) })));
          const rid = `${id}r${k}`;
          defs.append(s('linearGradient', { id: rid, x1: 0, x2: 0, y1: 1, y2: 0 },
            s('stop', { offset: '0%', 'stop-color': C.bad, 'stop-opacity': 0.34 }), s('stop', { offset: '100%', 'stop-color': C.bad, 'stop-opacity': 0.04 })));
          area.setAttribute('clip-path', `url(#${cu})`);
          svg.append(area, s('path', { d: `${d}L${pts[n - 1][0]},${base}L${pts[0][0]},${base}Z`, fill: `url(#${rid})`, 'clip-path': `url(#${cd})`, class: 'ch-area' }));
        } else svg.append(area);
      }
      const line = s('path', { d, fill: 'none', stroke: se.color, 'stroke-width': se.width || 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
        'stroke-dasharray': se.dash ? '5 5' : null, class: 'ch-line' });
      if (negative && se.area) {
        const cd = `${id}d${k}`;
        svg.append(line, s('path', { d, fill: 'none', stroke: C.bad, 'stroke-width': se.width || 2, 'clip-path': `url(#${cd})`, class: 'ch-line' }));
      } else svg.append(line);
    });
    // markers (e.g. "kasa eksiye düşüyor")
    for (const mk of markers) {
      if (mk.index == null) continue;
      const se = series[mk.series || 0];
      const cx = X(mk.index), cy = Y(se.values[mk.index]);
      svg.append(s('circle', { cx, cy, r: mk.end ? 5 : 5.5, fill: mk.color || C.bad, stroke: '#061544', 'stroke-width': mk.end ? 3 : 2 }));
      if (mk.label) {
        const right = cx > W - 140;
        svg.append(s('text', { x: right ? cx - 10 : cx + 10, y: cy - 12, 'text-anchor': right ? 'end' : 'start', class: 'ch-mark' + (mk.color === C.good ? ' good' : '') }, mk.label));
      }
    }
    // hover
    const cross = s('line', { class: 'ch-cross', y1: PAD.t, y2: PAD.t + ih, x1: 0, x2: 0, visibility: 'hidden' });
    const dots = series.map((se) => s('circle', { r: 4.5, fill: se.color, stroke: '#061544', 'stroke-width': 2, class: 'ch-dot', cx: 0, cy: 0, visibility: 'hidden' }));
    svg.append(cross, ...dots);
    const hit = s('rect', { x: pl, y: 0, width: iw, height: H, fill: 'transparent', class: 'ch-hit' });
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      const i = Math.max(0, Math.min(n - 1, Math.round(((px - pl) / iw) * (n - 1))));
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      series.forEach((se, k) => { dots[k].setAttribute('cx', X(i)); dots[k].setAttribute('cy', Y(se.values[i] ?? 0)); dots[k].setAttribute('visibility', 'visible'); });
      const rows = series.map((se) => ({ name: se.name, value: tipFormat(se.values[i]), color: se.color }));
      if (extraRows) rows.push(...extraRows(i));
      showTip(tip, box, X(i), MONTHS[i] || lab[i], rows);
    };
    const leave = () => { cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); hideTip(tip); };
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', leave);
    svg.append(hit);
    return svg;
  });
}

/* ---------- bars ----------
   series: [{ name, color, values }]   stacked: segments on one bar per month */
export function barChart({ series, labels, height = 260, stacked = false, format = fmt.compact, tipFormat = fmt.eur, totalLabel = 'Toplam', line, cls, titles }) {
  return frame('chart-bar ' + (cls || ''), height, (W, H, tip, box) => {
    const n = series[0].values.length;
    let lo = 0, hi = 0;
    for (let i = 0; i < n; i++) {
      if (stacked) {
        let p = 0, q = 0;
        for (const se of series) { const v = se.values[i] || 0; if (v >= 0) p += v; else q += v; }
        hi = Math.max(hi, p); lo = Math.min(lo, q);
      } else for (const se of series) { const v = se.values[i] || 0; hi = Math.max(hi, v); lo = Math.min(lo, v); }
    }
    if (line) for (const v of line.values) { hi = Math.max(hi, v); lo = Math.min(lo, v); }
    const T = ticks(lo, hi, H < 200 ? 3 : 4);
    lo = T[0]; hi = T[T.length - 1];
    const pl = W < 420 ? 60 : PAD.l;
    const iw = W - pl - PAD.r, ih = H - PAD.t - PAD.b;
    const band = iw / n;
    const Y = (v) => PAD.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
    const lab = labels || MONTHS.map((m) => m.slice(0, 3));
    const svg = s('svg', { width: W, height: H, class: 'ch', role: 'img', 'aria-label': series.map((x) => x.name).join(', ') });
    const g = s('g', { class: 'ch-grid' });
    for (const t of T) {
      g.append(s('line', { x1: pl, x2: W - PAD.r, y1: Y(t), y2: Y(t), class: t === 0 ? 'zero' : '' }));
      g.append(s('text', { x: pl - 8, y: Y(t) + 4, 'text-anchor': 'end' }, format(t)));
    }
    const step = W < 520 && n > 6 ? 2 : 1;
    lab.forEach((l, i) => { if (i % step === 0) g.append(s('text', { x: pl + band * (i + 0.5), y: H - 8, 'text-anchor': 'middle' }, l)); });
    svg.append(g);
    const groupW = Math.min(band * 0.72, stacked ? 34 : 18 * series.length + 4);
    const bw = stacked ? groupW : Math.max(3, (groupW - 2 * (series.length - 1)) / series.length);
    const hl = s('rect', { class: 'ch-band', x: pl, y: PAD.t, width: band, height: ih, rx: 8, visibility: 'hidden' });
    svg.append(hl);
    const z = Y(0);
    const bar = (x, y0, y1, color, round) => {
      const top = Math.min(y0, y1), hgt = Math.max(0, Math.abs(y1 - y0));
      if (hgt < 0.5) return null;
      const r = Math.min(4, bw / 2, hgt);
      // rounded data-end only, flat at the baseline
      const up = y1 < y0;
      let d;
      if (!round) d = `M${x},${top}h${bw}v${hgt}h${-bw}Z`;
      else if (up) d = `M${x},${top + hgt}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${top + hgt}Z`;
      else d = `M${x},${top}V${top + hgt - r}Q${x},${top + hgt} ${x + r},${top + hgt}H${x + bw - r}Q${x + bw},${top + hgt} ${x + bw},${top + hgt - r}V${top}Z`;
      return s('path', { d, fill: color, class: 'ch-bar' });
    };
    for (let i = 0; i < n; i++) {
      const cx = pl + band * i + (band - groupW) / 2;
      if (stacked) {
        let p = 0, q = 0;
        const pos = series.map((se) => se.values[i] || 0);
        const lastPos = pos.map((v, k) => (v > 0 ? k : -1)).filter((k) => k >= 0).pop();
        const lastNeg = pos.map((v, k) => (v < 0 ? k : -1)).filter((k) => k >= 0).pop();
        series.forEach((se, k) => {
          const v = pos[k];
          if (!v) return;
          const a = v > 0 ? p : q, b = a + v;
          if (v > 0) p = b; else q = b;
          // 2px surface gap between segments
          const gap = 1;
          const y0 = Y(a) + (v > 0 ? (a === 0 ? 0 : -gap) : gap), y1 = Y(b);
          const el = bar(cx, y0, y1, se.color, k === (v > 0 ? lastPos : lastNeg));
          if (el) svg.append(el);
        });
      } else {
        series.forEach((se, k) => {
          const v = se.values[i] || 0;
          const el = bar(cx + k * (bw + 2), z, Y(v), se.color, true);
          if (el) svg.append(el);
        });
      }
    }
    if (line) {
      const X = (i) => pl + band * (i + 0.5);
      const d = line.values.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join('');
      svg.append(s('path', { d, fill: 'none', stroke: line.color, 'stroke-width': 2, 'stroke-linejoin': 'round', class: 'ch-line' }));
      line.values.forEach((v, i) => svg.append(s('circle', { cx: X(i), cy: Y(v), r: 3, fill: line.color, stroke: '#061544', 'stroke-width': 1.5 })));
    }
    const hit = s('rect', { x: pl, y: 0, width: iw, height: H, fill: 'transparent', class: 'ch-hit' });
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      const i = Math.max(0, Math.min(n - 1, Math.floor((px - pl) / band)));
      hl.setAttribute('x', pl + band * i); hl.setAttribute('visibility', 'visible');
      const rows = series.filter((se) => !stacked || (se.values[i] || 0) !== 0).map((se) => ({ name: se.name, value: tipFormat(se.values[i] || 0), color: se.color }));
      if (stacked && rows.length > 1) rows.push({ sep: true }, { name: totalLabel, value: tipFormat(series.reduce((a, se) => a + (se.values[i] || 0), 0)), strong: true });
      if (stacked && !rows.length) rows.push({ name: 'Gider yok', value: tipFormat(0) });
      if (line) rows.push({ sep: true }, { name: line.name, value: tipFormat(line.values[i]), color: line.color, strong: true });
      showTip(tip, box, pl + band * (i + 0.5), titles ? titles[i] : MONTHS[i] || lab[i], rows);
    };
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', () => { hl.setAttribute('visibility', 'hidden'); hideTip(tip); });
    svg.append(hit);
    return svg;
  });
}

/* ---------- horizontal bars (ranking) ---------- */
export function hbars(items, { format = fmt.eur, max } = {}) {
  const top = max ?? Math.max(1, ...items.map((i) => Math.abs(i.value)));
  return h('div.hbars', items.map((it) => h('div.hbar', { title: `${it.name}: ${format(it.value)}` },
    h('div.hbar-head', h('span', it.name), h('b', format(it.value))),
    h('div.hbar-track', h('div.hbar-fill', { style: { width: Math.max(it.value ? 1.5 : 0, (Math.abs(it.value) / top) * 100) + '%', background: it.color } })))));
}

/* ---------- donut ---------- */
export function donut({ items, size = 200, center, sub, format = fmt.eur }) {
  const total = items.reduce((a, i) => a + Math.max(0, i.value), 0);
  const R = size / 2, r = R - 22, cx = R, cy = R;
  const svg = s('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, class: 'donut', role: 'img', 'aria-label': 'Dağılım' });
  const label = h('div.donut-center', h('b', center ?? format(total)), h('span', sub || 'Toplam'));
  let a0 = -Math.PI / 2;
  const gapA = total > 0 && items.filter((i) => i.value > 0).length > 1 ? 0.018 : 0;
  const paths = [];
  for (const it of items) {
    if (!(it.value > 0)) continue;
    const frac = it.value / total;
    const a1 = a0 + frac * Math.PI * 2;
    const s0 = a0 + gapA / 2, s1 = Math.max(s0 + 0.0001, a1 - gapA / 2);
    const large = s1 - s0 > Math.PI ? 1 : 0;
    const p = (a, rr) => `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
    let d;
    if (frac > 0.9999) d = `M${cx},${cy - R + 2}A${R - 2},${R - 2} 0 1,1 ${cx - 0.01},${cy - R + 2}ZM${cx},${cy - r}A${r},${r} 0 1,0 ${cx + 0.01},${cy - r}Z`;
    else d = `M${p(s0, R - 2)}A${R - 2},${R - 2} 0 ${large},1 ${p(s1, R - 2)}L${p(s1, r)}A${r},${r} 0 ${large},0 ${p(s0, r)}Z`;
    const el = s('path', { d, fill: it.color, class: 'donut-seg', 'fill-rule': 'evenodd' });
    el.addEventListener('pointerenter', () => { label.replaceChildren(h('b', format(it.value)), h('span', `${it.name} • ${fmt.pct(frac)}`)); el.classList.add('on'); });
    el.addEventListener('pointerleave', () => { label.replaceChildren(h('b', center ?? format(total)), h('span', sub || 'Toplam')); el.classList.remove('on'); });
    paths.push(el);
    a0 = a1;
  }
  if (!paths.length) svg.append(s('circle', { cx, cy, r: (R + r) / 2 - 1, fill: 'none', stroke: 'rgba(255,255,255,.08)', 'stroke-width': R - r - 2 }));
  svg.append(...paths);
  return h('div.donut-wrap', { style: { width: size + 'px', height: size + 'px' } }, svg, label);
}

/* ---------- sparkline ---------- */
export function sparkline(values, color = C.line, { w = 120, hgt = 34 } = {}) {
  const lo = Math.min(...values), hi = Math.max(...values);
  const X = (i) => (i * (w - 4)) / (values.length - 1 || 1) + 2;
  const Y = (v) => hgt - 3 - ((v - lo) / (hi - lo || 1)) * (hgt - 6);
  const d = values.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join('');
  return s('svg', { width: w, height: hgt, viewBox: `0 0 ${w} ${hgt}`, class: 'spark', 'aria-hidden': 'true' },
    s('path', { d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    s('circle', { cx: X(values.length - 1), cy: Y(values[values.length - 1]), r: 2.6, fill: color }));
}

export function legend(items) {
  return h('div.legend', items.map((i) => h('span.leg', h('i', { class: i.dash ? 'dash' : '', style: { background: i.dash ? 'none' : i.color, borderColor: i.color } }), i.name)));
}
