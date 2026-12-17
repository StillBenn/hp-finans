/* Pieces every page uses: page header, the 12-month table and small edit helpers. */
import { h, icon, numField, badge } from '../ui.js?v=31';
import * as fmt from '../fmt.js?v=31';
import * as store from '../store.js?v=31';
import { MONTHS, MONTHS_SHORT } from '../model.js?v=31';
import { sparkline, C } from '../charts.js?v=31';

export const sum = (a) => a.reduce((s, v) => s + (v || 0), 0);
export const editable = () => store.canEdit();

export function page(title, sub, actions, ...body) {
  return h('div.page',
    h('header.page-head', h('div', h('h1', title), sub ? h('p.page-sub', sub) : null), actions ? h('div.page-actions', actions) : null),
    body);
}

/* set one value in the plan; `what` becomes the change-log line */
export function put(path, what) {
  return (v) => store.set(path, v, what(v));
}

export function estimateBadge(on) { return on ? badge('Teyit bekliyor', 'warn') : null; }

/* money is coloured by its sign: negative red, positive green, zero quiet.
   Counts (negRed: false) stay neutral; posGreen: false keeps a positive-but-not-good number neutral. */
export function signClass(r, v, text) {
  if (r.negRed === false || typeof v !== 'number' || !isFinite(v)) return '';
  if (text.startsWith('−')) return 'neg';
  if (/^0([.,]0+)?(\s?[€%])?$/.test(text.replace('%', '').trim()) || text === '0') return 'zero';
  return v > 0 && r.posGreen !== false ? 'pos' : '';
}

/* ---------- 12-month table ----------
   rows: { label, values, format, total: 'sum'|'last'|'max'|'none'|number, cls, hint, edit:{ path(m), kind, what(m,v), min }, tone } | { section } */
export function monthTable(key, rows, { yearLabel = 'Yıl', highlight, neutral } = {}) {
  if (neutral) rows = rows.map((r) => (r && !r.section ? { posGreen: false, ...r } : r));
  const can = editable();
  const head = h('tr', h('th.mt-label', h('span.mt-unit', 'Tutarlar €')), MONTHS_SHORT.map((m, i) => h('th', { class: i === highlight ? 'hl' : '' , title: MONTHS[i] }, m)), h('th.mt-year', yearLabel));
  const body = rows.filter(Boolean).map((r) => {
    if (r.section) return h('tr.mt-section', h('th', { colspan: 14, scope: 'colgroup' }, r.section));
    const f = r.format || fmt.n0;
    const tot = r.total === 'none' ? null : typeof r.total === 'number' ? r.total
      : r.total === 'last' ? r.values[11] : r.total === 'max' ? Math.max(...r.values) : r.total === 'first' ? r.values[0] : sum(r.values);
    const totTone = typeof tot === 'number' ? signClass(r, tot, f(tot)) : '';
    // a small trend line beside the label when the row actually moves through the year
    const nums = r.values.map((v) => (typeof v === 'number' && isFinite(v) ? v : 0));
    const moves = !r.edit && (r.spark || (r.spark !== false && /\b(strong|total)\b/.test(r.cls || ''))) && Math.max(...nums) - Math.min(...nums) > 0.5 && nums.filter((v) => Math.abs(v) > 0.5).length >= 3;
    const spark = moves ? sparkline(nums, r.color || (totTone === 'neg' ? C.neg : totTone === 'pos' ? C.pos : '#7fb6ff'), { w: 40, hgt: 16 }) : null;
    const cells = r.values.map((v, m) => {
      if (r.edit && can) {
        const e = r.edit;
        return h('td.mt-edit', { class: m === highlight ? 'hl' : '' }, numField({ value: v, kind: e.kind || 'eur', key: `${key}:${r.key ?? r.label}:${m}`, compact: true, min: e.min,
          integer: e.integer, label: `${r.label} • ${MONTHS[m]}`, placeholder: e.placeholder ? e.placeholder(m) : undefined,
          onCommit: (nv) => (e.commit ? e.commit(m, nv) : store.set(e.path(m), nv, e.what(m, nv))) }));
      }
      const text = f(v);
      const tone = (r.tone ? r.tone(v) : null) || signClass(r, v, text);
      const zero = tone === 'zero' || (typeof v === 'number' && Math.abs(v) < 0.005);
      return h('td', { class: [zero ? 'zero' : tone, m === highlight ? 'hl' : ''].filter(Boolean).join(' ') }, zero ? '–' : text);
    });
    return h('tr', { class: [r.cls, r.edit && can ? 'mt-editrow' : ''].filter(Boolean).join(' ') },
      h('th.mt-label', { scope: 'row', title: r.hint || null },
        h('div.mt-lab', r.color ? h('i.mt-dot', { style: { background: r.color } }) : null,
          h('div.mt-txt', h('span', r.label), r.hint ? h('em.mt-hint', r.hint) : null, r.badge || null), spark)),
      cells, h('td.mt-year', { class: totTone }, tot == null ? '' : typeof tot === 'number' && Math.abs(tot) < 0.005 ? h('span.zero', '–') : f(tot)));
  });
  const wrap = h('div.mt-wrap', { 'data-scroll': key }, h('table.mt', h('thead', head), h('tbody', body)));
  return scrollHint(wrap);
}

/* a soft shadow on the right edge while a wide table still has columns hidden to the right */
export function scrollHint(wrap) {
  const next = h('button.link.mt-next', { type: 'button', onclick: () => wrap.scrollBy({ left: Math.max(200, wrap.clientWidth * 0.6), behavior: 'smooth' }) },
    'Diğer aylar için sağa kaydır', icon('chevron'));
  const box = h('div.mt-box', wrap, next);
  const update = () => box.classList.toggle('more', wrap.scrollLeft + wrap.clientWidth < wrap.scrollWidth - 2);
  wrap.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(wrap);
  return box;
}

/* a small "label: value" list */
export function facts(items) {
  return h('dl.facts', items.filter(Boolean).map((i) => h('div', { class: i.cls || '' }, h('dt', i.label, i.hint ? h('em', i.hint) : null),
    h('dd', { class: typeof i.value === 'string' && /^−.*€$/.test(i.value) ? 'neg' : '' }, i.value))));
}

export function empty(text, ic = 'info') { return h('div.empty', icon(ic), h('p', text)); }

export function note(text, kind = 'info') {
  return h('div.note', { class: 'note-' + kind }, icon(kind === 'warn' ? 'warning' : kind === 'ok' ? 'ok' : 'info'), h('div', text));
}

export const monthOptions = MONTHS.map((m, i) => ({ value: i + 1, label: m }));
