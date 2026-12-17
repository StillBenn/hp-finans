/* Hand-built SVG charts: line/area, bars (grouped or stacked), donut and category bars.
   They size themselves to their box, redraw on resize, and every chart has a hover tooltip. */
import { h, s, icon } from './ui.js?v=34';
import * as fmt from './fmt.js?v=34';
import { MONTHS } from './model.js?v=34';

/* Categorical order for groups and sources, validated on the card surface (#0a1a4f, dark mode):
   lightness band, chroma, CVD and normal-vision separation all pass. Red and green are not in it:
   they are reserved for the sign of a number (positive = green, negative = red). */
export const PALETTE = ['#3b8ef0', '#bf8e26', '#8b6cf0', '#1aa6c2', '#d9773f', '#c95aa8'];
export const C = { pos: '#2fd497', neg: '#ff6b7d', revenue: '#2fd497', cost: '#ff6b7d', net: '#e3ecff', line: '#5aa9ff', warn: '#e9b949', good: '#2fd497', bad: '#ff6b7d' };

const f1 = (v) => (Math.round(v * 10) / 10).toString();
/* lighten a #rrggbb colour toward white */
function tint(hex, k) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = (c) => Math.round(c + (255 - c) * k).toString(16).padStart(2, '0');
  return '#' + m(r) + m(g) + m(b);
}
/* monotone cubic path (Fritsch-Carlson): smooth, never overshoots, so a zero clip stays exact */
function smooth(pts) {
  const n = pts.length;
  if (n < 3) return pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ',' + f1(p[1])).join('');
  const dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1); }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const q = dx[i] / 3;
    d += `C${f1(pts[i][0] + q)},${f1(pts[i][1] + t[i] * q)} ${f1(pts[i + 1][0] - q)},${f1(pts[i + 1][1] - t[i + 1] * q)} ${f1(pts[i + 1][0])},${f1(pts[i + 1][1])}`;
  }
  return d;
}
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

/* a chart box that redraws itself at its real width; only the first draw animates */
function frame(cls, height, draw) {
  const box = h('div.chart', { class: cls || '', style: { height: height + 'px' } });
  const tip = h('div.chart-tip', { role: 'presentation' });
  let w = 0, first = true;
  const render = () => {
    const nw = Math.round(box.clientWidth);
    if (!nw || nw === w) return;
    w = nw;
    box.querySelectorAll('svg').forEach((n) => n.remove());
    const svg = draw(w, height, tip, box);
    if (first && !reduced()) svg.classList.add('anim');
    first = false;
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
    r.sep ? h('div.tip-sep') : h('div.tip-row', { class: (r.strong ? 'strong ' : '') + (r.sign || '') },
      r.color ? h('i', { style: { background: r.color } }) : h('i.blank'), h('span', r.name), h('b', r.value))));
  tip.classList.add('on');
  const bw = box.clientWidth, tw = tip.offsetWidth;
  let left = x + 16;
  if (left + tw > bw - 4) left = x - tw - 16;
  tip.style.left = Math.max(4, left) + 'px';
}
const hideTip = (tip) => tip.classList.remove('on');
const signOf = (v) => (v > 0.005 ? 'pos' : v < -0.005 ? 'neg' : '');

const PAD = { t: 16, r: 14, b: 30, l: 70 };

function axes(svg, { T, Y, pl, W, H, format }) {
  const g = s('g', { class: 'ch-grid' });
  for (const t of T) {
    g.append(s('line', { x1: pl, x2: W - PAD.r, y1: Y(t), y2: Y(t), class: t === 0 ? 'zero' : '' }));
    g.append(s('text', { x: pl - 10, y: Y(t) + 4, 'text-anchor': 'end' }, format(t)));
  }
  svg.append(g);
  return g;
}

/* ---------- line / area ----------
   series: [{ name, color, values, area, dash, width }]   labels default: month short names
   negative: the first area series is drawn green above zero and red below it */
export function lineChart({ series, labels, height = 260, format = fmt.compact, tipFormat = fmt.eur, negative = false, extraRows, markers = [], min, cls }) {
  return frame('chart-line ' + (cls || ''), height, (W, H, tip, box) => {
    const n = series[0].values.length;
    const all = series.flatMap((x) => x.values).filter((v) => v != null);
    let lo = Math.min(0, ...all), hi = Math.max(0, ...all);
    if (min != null) lo = Math.min(lo, min);
    const T = ticks(lo, hi, H < 240 ? 3 : 4);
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
    const g = axes(svg, { T, Y, pl, W, H, format });
    const step = W < 420 ? 3 : W < 560 ? 2 : 1;
    lab.forEach((l, i) => { if (i % step === 0 || (i === n - 1 && (step === 1 || (n - 1) % step >= 2))) g.append(s('text', { x: X(i), y: H - 8, 'text-anchor': 'middle' }, l)); });
    const base = Y(Math.max(lo, Math.min(hi, 0)));
    // zero clips: everything above the zero line, everything below it
    defs.append(s('clipPath', { id: id + 'up' }, s('rect', { x: 0, y: 0, width: W, height: Math.max(0, base) })),
      s('clipPath', { id: id + 'dn' }, s('rect', { x: 0, y: base, width: W, height: Math.max(0, H - base) })));
    const grad = (gid, color, from, to, flip) => defs.append(s('linearGradient', { id: gid, x1: 0, x2: 0, y1: flip ? 1 : 0, y2: flip ? 0 : 1 },
      s('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': from }), s('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': to })));
    const signed = (se) => negative && se.area;
    series.forEach((se, k) => {
      const pts = se.values.map((v, i) => [X(i), Y(v ?? 0)]);
      const d = smooth(pts);
      const closed = `${d}L${f1(pts[n - 1][0])},${f1(base)}L${f1(pts[0][0])},${f1(base)}Z`;
      if (se.area) {
        if (signed(se)) {
          grad(`${id}p${k}`, C.pos, 0.16, 0); grad(`${id}n${k}`, C.neg, 0.17, 0, true);
          svg.append(s('path', { d: closed, fill: `url(#${id}p${k})`, 'clip-path': `url(#${id}up)`, class: 'ch-area' }),
            s('path', { d: closed, fill: `url(#${id}n${k})`, 'clip-path': `url(#${id}dn)`, class: 'ch-area' }));
        } else {
          grad(`${id}a${k}`, se.color, 0.2, 0);
          svg.append(s('path', { d: closed, fill: `url(#${id}a${k})`, class: 'ch-area' }));
        }
      }
      const line = (color, clip) => s('path', { d, fill: 'none', stroke: color, 'stroke-width': se.width || 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
        'stroke-dasharray': se.dash ? '6 6' : null, 'clip-path': clip ? `url(#${id}${clip})` : null, pathLength: se.dash ? null : 1,
        class: 'ch-line' + (se.dash ? ' dash' : ''), style: `--glow:${color}` });
      if (signed(se)) svg.append(line(C.pos, 'up'), line(C.neg, 'dn'));
      else svg.append(line(se.color));
    });
    const colorAt = (se, v) => (signed(se) ? (v < 0 ? C.neg : C.pos) : se.color);
    // markers (e.g. "kasa eksiye düşüyor", year end)
    for (const mk of markers) {
      if (mk.index == null) continue;
      const se = series[mk.series || 0];
      const v = se.values[mk.index], cx = X(mk.index), cy = Y(v);
      const col = mk.color || colorAt(se, v);
      svg.append(s('circle', { cx, cy, r: mk.end ? 5 : 4.5, fill: col, stroke: '#030c38', 'stroke-width': 2.5, class: 'ch-pt' }));
      // on a narrow chart the end label would sit on the line; the dot and the tooltip carry it
      if (mk.label && !(mk.end && W < 480)) {
        const right = cx > W - 160;
        // put the label on the side away from the incoming line, if it fits
        const prev = mk.index > 0 ? Y(se.values[mk.index - 1] ?? v) : cy;
        const fitsUp = cy > PAD.t + 26, fitsDown = cy + 26 < H - PAD.b;
        const up = right ? (prev > cy ? fitsUp : !fitsDown) : fitsUp;
        const tx = s('text', { x: right ? cx - 14 : cx + 14, y: up ? cy - 14 : cy + 22, 'text-anchor': right ? 'end' : 'start', class: 'ch-mark ' + (v < 0 ? 'neg' : 'pos') }, mk.label);
        const pill = s('rect', { class: 'ch-pill', rx: 7, ry: 7 });
        svg.append(pill, tx);
        // size the pill to the text once it is laid out
        requestAnimationFrame(() => { try { const b = tx.getBBox(); pill.setAttribute('x', b.x - 8); pill.setAttribute('y', b.y - 4); pill.setAttribute('width', b.width + 16); pill.setAttribute('height', b.height + 8); } catch { /* not rendered */ } });
      }
    }
    // hover
    const cross = s('line', { class: 'ch-cross', y1: PAD.t, y2: PAD.t + ih, x1: 0, x2: 0, visibility: 'hidden' });
    const dots = series.map(() => s('circle', { r: 5, stroke: '#020a33', 'stroke-width': 2.5, class: 'ch-dot', cx: 0, cy: 0, visibility: 'hidden' }));
    svg.append(cross, ...dots);
    const hit = s('rect', { x: pl, y: 0, width: iw, height: H, fill: 'transparent', class: 'ch-hit' });
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      const i = Math.max(0, Math.min(n - 1, Math.round(((px - pl) / iw) * (n - 1))));
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      series.forEach((se, k) => {
        const v = se.values[i] ?? 0;
        dots[k].setAttribute('cx', X(i)); dots[k].setAttribute('cy', Y(v)); dots[k].setAttribute('fill', colorAt(se, v)); dots[k].setAttribute('visibility', 'visible');
      });
      const rows = series.map((se) => ({ name: se.name, value: tipFormat(se.values[i]), color: colorAt(se, se.values[i] ?? 0), sign: signed(se) ? signOf(se.values[i]) : '' }));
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
   series: [{ name, color, values }]   stacked: segments on one bar per month
   line: an overlay series (e.g. profit) drawn smooth, its points coloured by sign */
export function barChart({ series, labels, height = 260, stacked = false, format = fmt.compact, tipFormat = fmt.eur, totalLabel = 'Toplam', totalSigned = false, line, lineInTip = true, cls, titles }) {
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
    const id = 'b' + Math.random().toString(36).slice(2, 8);
    const svg = s('svg', { width: W, height: H, class: 'ch', role: 'img', 'aria-label': series.map((x) => x.name).join(', ') });
    const defs = s('defs');
    svg.append(defs);
    const g = axes(svg, { T, Y, pl, W, H, format });
    const step = W < 520 && n > 6 ? 2 : 1;
    lab.forEach((l, i) => { if (i % step === 0) g.append(s('text', { x: pl + band * (i + 0.5), y: H - 8, 'text-anchor': 'middle' }, l)); });
    // one vertical gradient per colour: brighter at the data end, deeper at the baseline
    const fills = new Map();
    const fillFor = (color, down) => {
      const key = color + (down ? 'd' : 'u');
      if (!fills.has(key)) {
        const gid = id + 'f' + fills.size;
        defs.append(s('linearGradient', { id: gid, x1: 0, x2: 0, y1: down ? 1 : 0, y2: down ? 0 : 1 },
          s('stop', { offset: '0%', 'stop-color': tint(color, 0.13) }), s('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0.9 })));
        fills.set(key, `url(#${gid})`);
      }
      return fills.get(key);
    };
    const groupW = Math.min(band * 0.7, stacked ? 30 : 13 * series.length + 3 * (series.length - 1));
    const bw = stacked ? groupW : Math.max(3, (groupW - 3 * (series.length - 1)) / series.length);
    const hl = s('rect', { class: 'ch-band', x: pl, y: PAD.t, width: band, height: ih, rx: 10, visibility: 'hidden' });
    svg.append(hl);
    const z = Y(0);
    const bars = s('g', { class: 'ch-bars', style: `transform-origin: 0px ${f1(z)}px` });
    svg.append(bars);
    const bar = (x, y0, y1, color, round) => {
      const top = Math.min(y0, y1), hgt = Math.max(0, Math.abs(y1 - y0));
      if (hgt < 0.5) return null;
      const r = Math.min(stacked ? 5 : 6, bw / 2, hgt);
      // rounded data-end only, flat at the baseline
      const up = y1 < y0;
      let d;
      if (!round) d = `M${x},${top}h${bw}v${hgt}h${-bw}Z`;
      else if (up) d = `M${x},${top + hgt}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${top + hgt}Z`;
      else d = `M${x},${top}V${top + hgt - r}Q${x},${top + hgt} ${x + r},${top + hgt}H${x + bw - r}Q${x + bw},${top + hgt} ${x + bw},${top + hgt - r}V${top}Z`;
      return s('path', { d, fill: fillFor(color, !up), class: 'ch-bar' });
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
          // a 2px surface gap between segments, and a 1.5px gap off the zero line when bars go both ways
          const gap = a === 0 ? (lo < 0 && hi > 0 ? 1.5 : 0) : 2;
          const y0 = Y(a) + (v > 0 ? -gap : gap), y1 = Y(b);
          const el = bar(cx, y0, y1, se.color, k === (v > 0 ? lastPos : lastNeg));
          if (el) bars.append(el);
        });
      } else {
        series.forEach((se, k) => {
          const v = se.values[i] || 0;
          const el = bar(cx + k * (bw + 3), z, Y(v), se.color, true);
          if (el) bars.append(el);
        });
      }
    }
    if (line) {
      const X = (i) => pl + band * (i + 0.5);
      const d = smooth(line.values.map((v, i) => [X(i), Y(v)]));
      // a dark casing under the result line keeps it legible where it crosses light bars
      svg.append(s('path', { d, fill: 'none', stroke: '#07143b', 'stroke-width': 5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: 'ch-case' }));
      svg.append(s('path', { d, fill: 'none', stroke: line.color || C.net, 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', pathLength: 1, class: 'ch-line', style: `--glow:${line.color || C.net}` }));
      line.values.forEach((v, i) => svg.append(s('circle', { cx: X(i), cy: Y(v), r: 3, fill: '#07143b', stroke: line.color || C.net, 'stroke-width': 1.5, class: 'ch-pt' })));
    }
    const hit = s('rect', { x: pl, y: 0, width: iw, height: H, fill: 'transparent', class: 'ch-hit' });
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      const i = Math.max(0, Math.min(n - 1, Math.floor((px - pl) / band)));
      hl.setAttribute('x', pl + band * i); hl.setAttribute('visibility', 'visible');
      const rows = series.filter((se) => !stacked || (se.values[i] || 0) !== 0).map((se) => ({ name: se.name, value: tipFormat(se.values[i] || 0), color: se.color, sign: totalSigned ? signOf(se.values[i] || 0) : '' }));
      const tot = series.reduce((a, se) => a + (se.values[i] || 0), 0);
      if (stacked && rows.length > 1) rows.push({ sep: true }, { name: totalLabel, value: tipFormat(tot), strong: true, sign: totalSigned ? signOf(tot) : '' });
      if (stacked && !rows.length) rows.push({ name: 'Gider yok', value: tipFormat(0) });
      if (line && lineInTip) rows.push({ sep: true }, { name: line.name, value: tipFormat(line.values[i]), color: line.values[i] < 0 ? C.neg : C.pos, strong: true, sign: signOf(line.values[i]) });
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
    h('div.hbar-track', h('div.hbar-fill', { style: { width: Math.max(it.value ? 1.5 : 0, (Math.abs(it.value) / top) * 100) + '%', '--c': it.color } })))));
}

/* ---------- donut ----------
   a thin segmented ring; hovering a segment (or its legend row) lifts it and shows it in the centre */
export function donut({ items, size = 200, center, sub, format = fmt.eur }) {
  const total = items.reduce((a, i) => a + Math.max(0, i.value), 0);
  const R = size / 2, th = Math.round(size * 0.085), r = R - th - 6, cx = R, cy = R;
  const svg = s('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, class: 'donut', role: 'img', 'aria-label': 'Dağılım' });
  const label = h('div.donut-center', h('b', center ?? format(total)), h('span', sub || 'Toplam'));
  svg.append(s('circle', { cx, cy, r: r + th / 2, fill: 'none', stroke: 'rgba(255,255,255,.05)', 'stroke-width': th + 8 }));
  let a0 = -Math.PI / 2;
  const live = items.filter((i) => i.value > 0).length;
  const gapA = total > 0 && live > 1 ? 3.2 / (r + th) : 0;
  const paths = [];
  const p = (a, rr) => `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
  for (const it of items) {
    if (!(it.value > 0)) continue;
    const frac = it.value / total;
    const a1 = a0 + frac * Math.PI * 2;
    const s0 = a0 + gapA / 2, s1 = Math.max(s0 + 0.0001, a1 - gapA / 2);
    const large = s1 - s0 > Math.PI ? 1 : 0;
    const Ro = r + th;
    let d;
    if (frac > 0.9999) d = `M${cx},${cy - Ro}A${Ro},${Ro} 0 1,1 ${cx - 0.01},${cy - Ro}ZM${cx},${cy - r}A${r},${r} 0 1,0 ${cx + 0.01},${cy - r}Z`;
    else d = `M${p(s0, Ro)}A${Ro},${Ro} 0 ${large},1 ${p(s1, Ro)}L${p(s1, r)}A${r},${r} 0 ${large},0 ${p(s0, r)}Z`;
    const el = s('path', { d, fill: it.color, class: 'donut-seg', 'fill-rule': 'evenodd', style: `--glow:${it.color}; transform-origin: ${cx}px ${cy}px` });
    const on = () => { label.replaceChildren(h('b', format(it.value)), h('span', `${it.name} • ${fmt.pct(frac)}`)); el.classList.add('on'); };
    const off = () => { label.replaceChildren(h('b', center ?? format(total)), h('span', sub || 'Toplam')); el.classList.remove('on'); };
    el.addEventListener('pointerenter', on);
    el.addEventListener('pointerleave', off);
    it.hover = { on, off };
    paths.push(el);
    a0 = a1;
  }
  svg.append(...paths);
  return h('div.donut-wrap', { style: { width: size + 'px', height: size + 'px' } }, svg, label);
}

/* ---------- category bars ----------
   one row per group on a shared scale: colour key, name, bar, amount, share. Rows link when href is given. */
export function catBars(items, { format = fmt.eur, max } = {}) {
  const total = items.reduce((a, i) => a + Math.max(0, i.value), 0) || 1;
  const top = max ?? Math.max(1, ...items.map((i) => Math.abs(i.value)));
  return h('ul.cbars', items.map((it) => {
    const w = it.value ? Math.max(1.2, (Math.abs(it.value) / top) * 100) : 0;
    const kids = [h('span.cb-name', h('i', { style: { background: it.color } }), h('span', it.name)),
      h('span.cb-track', h('span.cb-fill', { style: { width: w + '%', '--c': it.color } })),
      h('b.cb-val', format(it.value)), h('em.cb-pct', fmt.pct(Math.max(0, it.value) / total))];
    return h('li', it.href ? h('a.cb-row.go', { href: it.href, title: `${it.name}: ${format(it.value)}` }, kids, icon('chevron', 'cb-go')) : h('div.cb-row', kids));
  }));
}

export function legend(items) {
  return h('div.legend', items.map((i) => h('span.leg', h('i', { class: i.dash ? 'dash' : '', style: { background: i.dash ? 'none' : i.color, borderColor: i.color } }), i.name)));
}
