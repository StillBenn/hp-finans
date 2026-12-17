/* Small DOM toolkit: element builder, filled icons, toasts, dialogs and the editable fields. */
import * as fmt from './fmt.js?v=9';

export function h(tag, attrs, ...kids) {
  // 'tag.class.class#id'
  const [base, id] = tag.split('#');
  const [name, ...cls] = base.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (id) el.id = id;
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') { for (const [p, x] of Object.entries(v)) if (x != null) { if (p.startsWith('--')) el.style.setProperty(p, x); else el.style[p] = x; } }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export const svgNS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}

/* filled icons (Material, 24 px grid) */
const P = {
  dashboard: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
  doctor: 'M20 6h-4V4c0-1.1-.9-2-2-2h-4c-1.1 0-2 .9-2 2v2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zM10 4h4v2h-4V4zm6 11h-3v3h-2v-3H8v-2h3v-3h2v3h3v2z',
  receipt: 'M18 17H6v-2h12v2zm0-4H6v-2h12v2zm0-4H6V7h12v2zM3 22l1.5-1.5L6 22l1.5-1.5L9 22l1.5-1.5L12 22l1.5-1.5L15 22l1.5-1.5L18 22l1.5-1.5L21 22V2l-1.5 1.5L18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2 4.5 3.5 3 2v20z',
  bank: 'M4 10v7h3v-7H4zm6 0v7h3v-7h-3zM2 22h19v-3H2v3zm14-12v7h3v-7h-3zm-4.5-9L2 6v2h19V6l-9.5-5z',
  trend: 'M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z',
  wallet: 'M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
  cash: 'M19 14V6c0-1.1-.9-2-2-2H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zm-9-1c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm13-6v11c0 1.1-.9 2-2 2H4v-2h17V7h2z',
  scale: 'M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z',
  percent: 'M7.5 11C9.43 11 11 9.43 11 7.5S9.43 4 7.5 4 4 5.57 4 7.5 5.57 11 7.5 11zm9 9c1.93 0 3.5-1.57 3.5-3.5S18.43 13 16.5 13 13 14.57 13 16.5s1.57 3.5 3.5 3.5zM5.41 20L4 18.59 18.59 4 20 5.41 5.41 20z',
  tune: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
  verified: 'M23 12l-2.44-2.79.34-3.69-3.61-.82-1.89-3.2L12 2.96 8.6 1.5 6.71 4.69 3.1 5.5l.34 3.7L1 12l2.44 2.79-.34 3.7 3.61.82L8.6 22.5l3.4-1.47 3.4 1.46 1.89-3.19 3.61-.82-.34-3.69L23 12zm-12.91 4.72l-3.8-3.81 1.48-1.48 2.32 2.33 5.85-5.87 1.48 1.48-7.33 7.35z',
  users: 'M16.5 12c1.38 0 2.49-1.12 2.49-2.5S17.88 7 16.5 7C15.12 7 14 8.12 14 9.5s1.12 2.5 2.5 2.5zM9 11c1.66 0 2.99-1.34 2.99-3S10.66 5 9 5C7.34 5 6 6.34 6 8s1.34 3 3 3zm7.5 3c-1.83 0-5.5.92-5.5 2.75V19h11v-2.25c0-1.83-3.67-2.75-5.5-2.75zM9 13c-2.33 0-7 1.17-7 3.5V19h7v-2.25c0-.85.33-2.34 2.37-3.47C10.5 13.1 9.66 13 9 13z',
  history: 'M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
  logout: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  remove: 'M19 13H5v-2h14v2z',
  delete: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  warning: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
  info: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
  undo: 'M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z',
  ok: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  menu: 'M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
  mail: 'M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z',
  eye: 'M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z',
  chevron: 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
  down: 'M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  calendar: 'M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z',
  sync: 'M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
  grid: 'M3 3v18h18V3H3zm8 16H5v-6h6v6zm0-8H5V5h6v6zm8 8h-6v-6h6v6zm0-8h-6V5h6v6z',
  cards: 'M4 11h5V5H4v6zm0 7h5v-6H4v6zm6 0h5v-6h-5v6zm6 0h5v-6h-5v6zm-6-7h5V5h-5v6zm6-6v6h5V5h-5z',
  shield: 'M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
  person: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  bolt: 'M7 2v11h3v9l7-12h-4l4-8z',
  download: 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z',
  flag: 'M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z',
  target: 'M12 2C6.49 2 2 6.49 2 12s4.49 10 10 10 10-4.49 10-10S17.51 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zm0 8c-1.65 0-3-1.35-3-3s1.35-3 3-3 3 1.35 3 3-1.35 3-3 3z',
};
export function icon(name, cls = '') {
  return s('svg', { viewBox: '0 0 24 24', class: 'ic ' + cls, 'aria-hidden': 'true', focusable: 'false' }, s('path', { d: P[name] || P.info }));
}

/* ---------- toasts ---------- */
export function toast(msg, kind = 'info', ms = 3800) {
  let host = document.getElementById('toasts');
  if (!host) { host = h('div#toasts'); host.id = 'toasts'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.append(host); }
  const t = h('div.toast', { class: 'toast-' + kind }, icon(kind === 'ok' ? 'ok' : kind === 'error' ? 'warning' : 'info'), h('span', msg));
  host.append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, ms);
}

/* ---------- dialogs ---------- */
export function modal({ title, body, actions = [], wide = false, onClose }) {
  const prev = document.activeElement;
  const close = () => { wrap.classList.remove('in'); setTimeout(() => wrap.remove(), 200); document.removeEventListener('keydown', esc); if (prev && prev.focus) prev.focus(); onClose && onClose(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const box = h('div.modal', { class: wide ? 'modal-wide' : '', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div.modal-head', h('h3', title), h('button.icon-btn', { type: 'button', 'aria-label': 'Kapat', onclick: close }, icon('close'))),
    h('div.modal-body', body),
    actions.length ? h('div.modal-foot', actions.map((a) => h('button', { type: 'button', class: 'btn ' + (a.kind || 'btn-ghost'),
      onclick: async (e) => { if (a.onClick) { const r = await a.onClick(e); if (r === false) return; } close(); } }, a.label))) : null);
  const wrap = h('div.modal-wrap', { onclick: (e) => { if (e.target === wrap) close(); } }, box);
  document.body.append(wrap);
  document.addEventListener('keydown', esc);
  requestAnimationFrame(() => { wrap.classList.add('in'); const f = box.querySelector('input,select,textarea,button.btn-primary'); if (f) f.focus(); });
  return { close, box };
}
export function confirmBox(title, text, okLabel = 'Evet, sil', kind = 'btn-danger') {
  return new Promise((res) => {
    let done = false;
    modal({ title, body: h('p.muted', text), onClose: () => { if (!done) res(false); },
      actions: [{ label: 'Vazgeç', onClick: () => { done = true; res(false); } }, { label: okLabel, kind, onClick: () => { done = true; res(true); } }] });
  });
}

/* ---------- editable number field ----------
   kind: eur | tl | int | pct | num.  Commits on Enter, on leaving the field and after a short pause while typing. */
export function numField({ value, onCommit, kind = 'eur', key, disabled, min, max, label, placeholder, compact, integer }) {
  const isPct = kind === 'pct';
  const shown = (v) => (v == null ? '' : fmt.field(isPct ? v * 100 : v, kind === 'int' || integer ? 0 : isPct ? 3 : 2));
  const input = h('input', { type: 'text', inputmode: kind === 'int' || integer ? 'numeric' : 'decimal', value: shown(value), 'data-k': key, 'data-v': shown(value),
    disabled: !!disabled, placeholder: placeholder || '', 'aria-label': label || key || '', autocomplete: 'off', spellcheck: 'false' });
  const suffix = { eur: '€', tl: '₺', pct: '%', int: '', num: '' }[kind];
  const wrap = h('label.num', { class: (compact ? 'num-compact ' : '') + (disabled ? 'is-off' : '') }, isPct ? h('span.num-pre', '%') : null, input,
    suffix && !isPct ? h('span.num-suf', suffix) : null);
  let last = value, t = null;
  const commit = () => {
    clearTimeout(t);
    const raw = input.value;
    let v = fmt.parse(raw);
    if (raw.trim() === '') v = placeholder != null && placeholder !== '' ? null : 0;
    if (v === null && raw.trim() !== '') { wrap.classList.add('bad'); setTimeout(() => wrap.classList.remove('bad'), 900); return; }
    if (v != null) {
      if (isPct) v = Math.round(v * 1e6) / 1e8;
      if (kind === 'int' || integer) { if (!Number.isInteger(v)) { wrap.classList.add('bad'); toast('Burada yalnız tam sayı girilebilir.', 'error'); setTimeout(() => wrap.classList.remove('bad'), 900); return; } }
      if (min != null && v < min) { wrap.classList.add('bad'); toast(`En az ${min} olabilir.`, 'error'); setTimeout(() => wrap.classList.remove('bad'), 900); return; }
      if (max != null && v > max) { wrap.classList.add('bad'); toast(`En çok ${isPct ? '%' + max * 100 : max} olabilir.`, 'error'); setTimeout(() => wrap.classList.remove('bad'), 900); return; }
    }
    if (v === last || (v != null && last != null && Math.abs(v - last) < 1e-12)) return;
    last = v;
    onCommit(v);
  };
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(commit, 700); });
  input.addEventListener('change', commit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && (kind === 'int' || integer)) {
      e.preventDefault(); const cur = fmt.parse(input.value) || 0; const nv = Math.max(min ?? -Infinity, cur + (e.key === 'ArrowUp' ? 1 : -1));
      input.value = shown(nv); commit();
    }
  });
  input.addEventListener('focus', () => { if (!input.dataset.restoring) setTimeout(() => input.select(), 0); });
  return wrap;
}

/* big +/- stepper for counts (doctors, hospitals …) */
export function stepper({ value, onCommit, key, disabled, min = 0, label }) {
  const field = numField({ value, onCommit, kind: 'int', key, disabled, min, label, compact: true });
  const inp = field.querySelector('input');
  const bump = (d) => { const cur = fmt.parse(inp.value) || 0; const nv = Math.max(min, cur + d); inp.value = fmt.field(nv, 0); inp.dispatchEvent(new Event('change')); };
  return h('div.stepper', { class: disabled ? 'is-off' : '' },
    h('button.step-btn', { type: 'button', disabled: !!disabled, 'aria-label': label + ' azalt', onclick: () => bump(-1), tabindex: '-1' }, icon('remove')),
    field,
    h('button.step-btn', { type: 'button', disabled: !!disabled, 'aria-label': label + ' artır', onclick: () => bump(1), tabindex: '-1' }, icon('add')));
}

export function textField({ value, onCommit, key, disabled, placeholder, label, multiline }) {
  const el = h(multiline ? 'textarea' : 'input', { type: 'text', value: value || '', 'data-k': key, disabled: !!disabled, placeholder: placeholder || '',
    'aria-label': label || placeholder || key, class: 'txt', rows: multiline ? 2 : null, maxlength: 400 });
  if (multiline) el.value = value || '';
  let last = value || '';
  const commit = () => { const v = el.value.trim(); if (v === last) return; last = v; onCommit(v); };
  el.addEventListener('change', commit);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !multiline) { e.preventDefault(); commit(); el.blur(); } });
  return el;
}

export function select({ value, options, onChange, key, disabled, label, cls = '' }) {
  const el = h('select.sel', { 'data-k': key, disabled: !!disabled, 'aria-label': label || key, class: cls },
    options.map((o) => h('option', { value: String(o.value), selected: String(o.value) === String(value) }, o.label)));
  el.addEventListener('change', () => {
    const o = options.find((x) => String(x.value) === el.value);
    onChange(o ? o.value : el.value);
  });
  return h('div.sel-wrap', el, icon('down', 'sel-ic'));
}

export function toggle({ value, onChange, key, disabled, label }) {
  const b = h('button.switch', { type: 'button', role: 'switch', 'aria-checked': value ? 'true' : 'false', 'data-k': key, disabled: !!disabled,
    'aria-label': label, onclick: () => onChange(!value) }, h('span'));
  return b;
}

export function segmented(options, value, onChange, { key, small } = {}) {
  return h('div.seg', { role: 'tablist', class: small ? 'seg-sm' : '' }, options.map((o) =>
    h('button', { type: 'button', role: 'tab', 'aria-selected': o.value === value ? 'true' : 'false', 'data-k': key ? `${key}:${o.value}` : null,
      class: o.value === value ? 'on' : '', onclick: () => onChange(o.value) }, o.icon ? icon(o.icon) : null, h('span', o.label),
      o.badge != null ? h('em', o.badge) : null)));
}

export function card(title, opts = {}, ...body) {
  const { sub, actions, cls, icon: ic } = opts;
  return h('section.card', { class: cls || '' },
    title ? h('header.card-head', h('div.card-title', ic ? h('span.card-ic', icon(ic)) : null, h('div', h('h2', title), sub ? h('p', sub) : null)),
      actions ? h('div.card-actions', actions) : null) : null,
    body);
}

export function badge(text, kind = '') { return h('span.badge', { class: kind ? 'badge-' + kind : '' }, text); }

export function kpi({ label, value, sub, tone, icon: ic, spark, hint }) {
  return h('div.kpi', { class: tone ? 'tone-' + tone : '', title: hint || null },
    h('div.kpi-top', h('span.kpi-label', label), ic ? h('span.kpi-ic', icon(ic)) : null),
    h('div.kpi-value', value),
    sub ? h('div.kpi-sub', sub) : null,
    spark || null);
}

/* restore focus/caret and horizontal scroll after a view re-renders */
export function snapshot(root) {
  const a = document.activeElement;
  const snap = { key: null, scroll: [] };
  if (a && root.contains(a) && a.dataset && a.dataset.k) {
    snap.key = a.dataset.k;
    // keep what the person typed, but not a stale value they never touched
    snap.value = 'value' in a && (a.dataset.v === undefined || a.value !== a.dataset.v) ? a.value : null;
    try { snap.sel = [a.selectionStart, a.selectionEnd]; } catch { /* not a text field */ }
  }
  root.querySelectorAll('[data-scroll]').forEach((el) => snap.scroll.push([el.dataset.scroll, el.scrollLeft, el.scrollTop]));
  return snap;
}
export function restore(root, snap) {
  for (const [k, l, t] of snap.scroll) { const el = root.querySelector(`[data-scroll="${CSS.escape(k)}"]`); if (el) { el.scrollLeft = l; el.scrollTop = t; } }
  if (!snap.key) return;
  const el = root.querySelector(`[data-k="${CSS.escape(snap.key)}"]`);
  if (!el) return;
  if (snap.value != null && 'value' in el && el.tagName !== 'SELECT') el.value = snap.value;
  el.dataset.restoring = '1';
  el.focus({ preventScroll: true });
  delete el.dataset.restoring;
  if (snap.sel && el.setSelectionRange) { try { el.setSelectionRange(snap.sel[0], snap.sel[1]); } catch { /* ignore */ } }
}
