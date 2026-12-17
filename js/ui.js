/* Small DOM toolkit: element builder, filled icons, toasts, dialogs and the editable fields. */
import * as fmt from './fmt.js?v=31';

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
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    // styles go through CSSOM: the page's CSP forbids style attributes
    if (k === 'style') { for (const decl of String(v).split(';')) { const i = decl.indexOf(':'); if (i > 0) el.style.setProperty(decl.slice(0, i).trim(), decl.slice(i + 1).trim()); } }
    else el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}

/* Filled icons in the Healthperia panel style: solid bodies, details cut out with evenodd, 24 px grid. */
const P = {
  dashboard: "<rect x=\"3\" y=\"3\" width=\"8\" height=\"8\" rx=\"2.2\"/><rect x=\"13\" y=\"3\" width=\"8\" height=\"8\" rx=\"2.2\"/><rect x=\"3\" y=\"13\" width=\"8\" height=\"8\" rx=\"2.2\"/><rect x=\"13\" y=\"13\" width=\"8\" height=\"8\" rx=\"2.2\"/>",
  doctor: "<circle cx=\"12\" cy=\"6\" r=\"4\"/><path fill-rule=\"evenodd\" d=\"M19.43 22L4.57 22L4.29 21.97L4.08 21.9L3.85 21.76L3.71 21.62L3.61 21.49L3.47 21.2L3.42 20.9L3.43 16.3L3.46 16.01L3.55 15.56L3.67 15.18L3.81 14.82L4.02 14.43L4.17 14.19L4.42 13.86L4.95 13.32L5.37 12.98L5.9 12.64L6.45 12.34L7.14 12.05L7.51 11.93L7.32 12.74L7.2 13.41L7.11 14.23L7.07 14.99L6.67 15.13L6.5 15.23L6.26 15.39L5.96 15.7L5.74 16.03L5.62 16.32L5.54 16.6L5.51 16.82L5.51 17.59L5.39 17.74L5.33 17.89L5.3 18.03L5.33 18.28L5.39 18.43L5.5 18.57L5.62 18.68L5.82 18.77L5.96 18.79L6.17 18.78L6.35 18.71L6.5 18.6L6.59 18.49L6.66 18.36L6.72 18.14L6.71 17.99L6.67 17.84L6.61 17.71L6.51 17.59L6.51 16.86L6.55 16.68L6.6 16.55L6.76 16.3L6.89 16.17L7.04 16.07L7.33 15.96L7.49 15.93L7.69 15.94L8 16.02L8.15 16.11L8.26 16.19L8.46 16.43L8.57 16.68L8.62 16.91L8.62 17.59L8.54 17.68L8.47 17.81L8.41 18.03L8.43 18.24L8.5 18.43L8.63 18.6L8.83 18.73L9.02 18.79L9.25 18.78L9.46 18.71L9.63 18.57L9.77 18.36L9.83 18.14L9.82 17.99L9.78 17.84L9.72 17.71L9.62 17.59L9.61 16.82L9.58 16.6L9.53 16.38L9.42 16.11L9.3 15.88L9.11 15.63L8.93 15.45L8.74 15.3L8.5 15.16L8.31 15.07L8.07 14.99L8.11 14.21L8.2 13.52L8.35 12.73L8.62 11.65L9.21 11.56L9.71 11.5L12 14.06L14.29 11.5L15.28 11.63L16.09 11.81L16.85 12.05L17.48 12.31L18.09 12.64L18.61 12.97L19.05 13.32L19.54 13.82L19.82 14.19L20.04 14.54L20.18 14.82L20.33 15.19L20.48 15.72L20.54 16.05L20.57 16.55L20.57 20.9L20.56 21.05L20.5 21.26L20.42 21.44L20.28 21.62L20.14 21.76L20 21.85L19.82 21.93L19.71 21.97ZM17.23 19.07L17.23 17.63L18.67 17.63L18.67 16.77L17.23 16.77L17.23 15.32L16.37 15.32L16.37 16.77L14.93 16.77L14.93 17.62L16.36 17.63L16.37 19.07Z\"/>",
  receipt: "<path fill-rule=\"evenodd\" d=\"M6 2.5h12A1.5 1.5 0 0 1 19.5 4v17l-2.5-1.6-2.5 1.6-2.5-1.6-2.5 1.6-2.5-1.6L4.5 21V4A1.5 1.5 0 0 1 6 2.5zM8.2 7a.9.9 0 0 0 0 1.8h7.6a.9.9 0 0 0 0-1.8zm0 3.8a.9.9 0 0 0 0 1.8h7.6a.9.9 0 0 0 0-1.8zm0 3.8a.9.9 0 0 0 0 1.8h4.2a.9.9 0 0 0 0-1.8z\"/>",
  bank: "<path d=\"M11.4 2.2a1.3 1.3 0 0 1 1.2 0l8.2 4.3c.9.5.6 1.9-.5 1.9H3.7c-1.1 0-1.4-1.4-.5-1.9z\"/><rect x=\"4.6\" y=\"9.8\" width=\"2.8\" height=\"7.4\" rx=\"1\"/><rect x=\"10.6\" y=\"9.8\" width=\"2.8\" height=\"7.4\" rx=\"1\"/><rect x=\"16.6\" y=\"9.8\" width=\"2.8\" height=\"7.4\" rx=\"1\"/><rect x=\"2.8\" y=\"18.6\" width=\"18.4\" height=\"2.8\" rx=\"1.2\"/>",
  trend: "<rect x=\"3\" y=\"13\" width=\"4.4\" height=\"8\" rx=\"1.5\"/><rect x=\"9.8\" y=\"8.6\" width=\"4.4\" height=\"12.4\" rx=\"1.5\"/><rect x=\"16.6\" y=\"3.6\" width=\"4.4\" height=\"17.4\" rx=\"1.5\"/>",
  scale: "<rect x=\"11\" y=\"2.6\" width=\"2\" height=\"16.4\" rx=\"1\"/><rect x=\"6\" y=\"18.8\" width=\"12\" height=\"2.6\" rx=\"1.3\"/><rect x=\"3.4\" y=\"5.4\" width=\"17.2\" height=\"2\" rx=\"1\"/><path d=\"M5 7.6l3 5.6H2zM1.8 14h6.4a3.2 3.2 0 0 1-6.4 0zM19 7.6l3 5.6h-6zM15.8 14h6.4a3.2 3.2 0 0 1-6.4 0z\"/>",
  target: "<path fill-rule=\"evenodd\" d=\"M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm0 3.3a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4z\"/><circle cx=\"12\" cy=\"12\" r=\"3.1\"/>",
  percent: "<path fill-rule=\"evenodd\" d=\"M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zM16.44 7.84 7.84 16.44 6.56 15.16 15.16 6.56zM10.6 9a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM16.6 15a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0z\"/>",
  wallet: "<path d=\"M5.4 6.4 15.7 3.2a1.2 1.2 0 0 1 1.55 1.15V6.4z\"/><path fill-rule=\"evenodd\" d=\"M5.5 7.6h13A2.5 2.5 0 0 1 21 10.1v8.4a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5v-8.4a2.5 2.5 0 0 1 2.5-2.5zm11 4.6a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z\"/>",
  cash: "<path fill-rule=\"evenodd\" d=\"M4.5 6h15A2.5 2.5 0 0 1 22 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 15.5v-7A2.5 2.5 0 0 1 4.5 6zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z\"/>",
  tune: "<path fill-rule=\"evenodd\" d=\"M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 0 1-4 0v-.1A1.7 1.7 0 0 0 7 19.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1A1.7 1.7 0 0 0 4.7 8a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.6a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z\"/>",
  verified: "<path fill-rule=\"evenodd\" d=\"M12 1.8l8.2 3.6v6.1c0 5.2-3.5 9.4-8.2 10.7-4.7-1.3-8.2-5.5-8.2-10.7V5.4zM15.3 8.6l-4.4 4.4-2.2-2.2-1.4 1.4 3.6 3.6 5.8-5.8z\"/>",
  users: "<circle cx=\"9\" cy=\"7.6\" r=\"3.8\"/><path d=\"M1.8 19.8c0-3.7 3.2-6 7.2-6s7.2 2.3 7.2 6c0 .7-.5 1.2-1.2 1.2H3c-.7 0-1.2-.5-1.2-1.2z\"/><circle cx=\"16.8\" cy=\"8.2\" r=\"3.1\"/><path d=\"M14.6 13.6c.7-.2 1.4-.3 2.2-.3 3.3 0 5.9 2 5.9 5.3 0 .7-.5 1.3-1.2 1.3h-3.9c.1-.3.2-.7.2-1.1 0-2.2-1.2-4-3.2-5.2z\"/>",
  person: "<circle cx=\"12\" cy=\"6.6\" r=\"4\"/><path d=\"M9.71 12.11h4.58c3.31.27 6.28 2.06 6.28 5.12v2.83c0 .64-.5 1.14-1.14 1.14H4.57c-.64 0-1.14-.5-1.14-1.14v-2.83c0-3.06 2.97-4.85 6.28-5.12z\"/>",
  logout: "<path d=\"M5.5 3H12a1 1 0 0 1 0 2H6v14h6a1 1 0 0 1 0 2H5.5A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3z\"/><path d=\"M15.3 7.3a1 1 0 0 1 1.4 0l4 4a1 1 0 0 1 0 1.4l-4 4a1 1 0 0 1-1.4-1.4l2.3-2.3H10a1 1 0 0 1 0-2h7.6l-2.3-2.3a1 1 0 0 1 0-1.4z\"/>",
  add: "<rect x=\"11\" y=\"4.5\" width=\"2\" height=\"15\" rx=\"1\"/><rect x=\"4.5\" y=\"11\" width=\"15\" height=\"2\" rx=\"1\"/>",
  remove: "<rect x=\"4.5\" y=\"11\" width=\"15\" height=\"2\" rx=\"1\"/>",
  delete: "<path d=\"M9.5 2.5h5a1 1 0 0 1 1 1v1H19a1 1 0 0 1 0 2H5a1 1 0 0 1 0-2h3.5v-1a1 1 0 0 1 1-1z\"/><path fill-rule=\"evenodd\" d=\"M6 8h12l-.8 11.2A2 2 0 0 1 15.2 21H8.8a2 2 0 0 1-2-1.8zm4 2.8a.8.8 0 0 0-.8.8v5.6a.8.8 0 0 0 1.6 0v-5.6a.8.8 0 0 0-.8-.8zm4 0a.8.8 0 0 0-.8.8v5.6a.8.8 0 0 0 1.6 0v-5.6a.8.8 0 0 0-.8-.8z\"/>",
  check: "<path d=\"M19.7 6.3a1 1 0 0 1 0 1.4l-10 10a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4l3.3 3.3 9.3-9.3a1 1 0 0 1 1.4 0z\"/>",
  close: "<path d=\"M6.3 6.3a1 1 0 0 1 1.4 0l4.3 4.3 4.3-4.3a1 1 0 1 1 1.4 1.4L13.4 12l4.3 4.3a1 1 0 0 1-1.4 1.4L12 13.4l-4.3 4.3a1 1 0 0 1-1.4-1.4l4.3-4.3-4.3-4.3a1 1 0 0 1 0-1.4z\"/>",
  warning: "<path fill-rule=\"evenodd\" d=\"M10.3 3.4a2 2 0 0 1 3.4 0l8 13.8a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 8.3a1 1 0 0 0-1 1v4.4a1 1 0 0 0 2 0V9.3a1 1 0 0 0-1-1zm0 7.5a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3z\"/>",
  info: "<path fill-rule=\"evenodd\" d=\"M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm0 8.2a1 1 0 0 0-1 1v4.6a1 1 0 0 0 2 0v-4.6a1 1 0 0 0-1-1zm0-3.7a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z\"/>",
  undo: "<path d=\"M9.3 4.3a1 1 0 0 1 0 1.4L7.4 7.6H14a6.5 6.5 0 0 1 0 13H9a1 1 0 0 1 0-2h5a4.5 4.5 0 0 0 0-9H7.4l1.9 1.9a1 1 0 1 1-1.4 1.4L4.3 9.3a1 1 0 0 1 0-1.4l3.6-3.6a1 1 0 0 1 1.4 0z\"/>",
  ok: "<path fill-rule=\"evenodd\" d=\"M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm4.7 6.1a1 1 0 0 0-1.4.1l-4.4 5.2-2.2-2.2a1 1 0 0 0-1.4 1.4l3 3a1 1 0 0 0 1.47-.06l5.1-6.04a1 1 0 0 0-.17-1.4z\"/>",
  menu: "<rect x=\"3\" y=\"5\" width=\"18\" height=\"2.2\" rx=\"1.1\"/><rect x=\"3\" y=\"10.9\" width=\"18\" height=\"2.2\" rx=\"1.1\"/><rect x=\"3\" y=\"16.8\" width=\"18\" height=\"2.2\" rx=\"1.1\"/>",
  lock: "<path fill-rule=\"evenodd\" d=\"M12 2a5 5 0 0 1 5 5v2.2h.5a2.5 2.5 0 0 1 2.5 2.5v7.8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 19.5v-7.8a2.5 2.5 0 0 1 2.5-2.5H7V7a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v2.2h6V7a3 3 0 0 0-3-3zm0 9.3a1.6 1.6 0 0 0-.9 2.92V18h1.8v-1.78A1.6 1.6 0 0 0 12 13.3z\"/>",
  mail: "<path fill-rule=\"evenodd\" d=\"M5 4.5h14A2.5 2.5 0 0 1 21.5 7v10a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 17V7A2.5 2.5 0 0 1 5 4.5zm.9 3.1a.9.9 0 0 0-.5 1.65l6.1 3.9a.9.9 0 0 0 1 0l6.1-3.9a.9.9 0 0 0-1-1.5L12 11.4 6.4 7.75a.9.9 0 0 0-.5-.15z\"/>",
  eye: "<path fill-rule=\"evenodd\" d=\"M12 5c4.6 0 8.3 3 9.8 6.4a1.5 1.5 0 0 1 0 1.2C20.3 16 16.6 19 12 19s-8.3-3-9.8-6.4a1.5 1.5 0 0 1 0-1.2C3.7 8 7.4 5 12 5zm0 3.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z\"/><circle cx=\"12\" cy=\"12\" r=\"1.7\"/>",
  chevron: "<path d=\"M9.3 6.3a1 1 0 0 1 1.4 0l5 5a1 1 0 0 1 0 1.4l-5 5a1 1 0 0 1-1.4-1.4l4.3-4.3-4.3-4.3a1 1 0 0 1 0-1.4z\"/>",
  down: "<path d=\"M6.3 9.3a1 1 0 0 1 1.4 0l4.3 4.3 4.3-4.3a1 1 0 1 1 1.4 1.4l-5 5a1 1 0 0 1-1.4 0l-5-5a1 1 0 0 1 0-1.4z\"/>",
  edit: "<path d=\"M16.6 3.2a2.3 2.3 0 0 1 3.2 3.2L8.2 18l-4.6 1.6a.6.6 0 0 1-.76-.76L4.4 14.4z\"/><rect x=\"12.5\" y=\"18.6\" width=\"9\" height=\"2\" rx=\"1\"/>",
  calendar: "<rect x=\"6.5\" y=\"2.4\" width=\"2\" height=\"4.6\" rx=\"1\"/><rect x=\"15.5\" y=\"2.4\" width=\"2\" height=\"4.6\" rx=\"1\"/><path d=\"M6 4.6h12a3 3 0 0 1 3 3v1.2H3V7.6a3 3 0 0 1 3-3z\"/><path fill-rule=\"evenodd\" d=\"M3 10.6h18V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm4 2.6v2.6h2.6v-2.6zm3.7 0v2.6h2.6v-2.6z\"/>",
  sync: "<path d=\"M12 4a8 8 0 0 1 7.4 5H17a1 1 0 0 0 0 2h4a1 1 0 0 0 1-1V6a1 1 0 0 0-2 0v1.3A10 10 0 0 0 2.1 10.9a1 1 0 0 0 2 .2A8 8 0 0 1 12 4z\"/><path d=\"M20.9 12.9a1 1 0 0 0-1.1.9A8 8 0 0 1 4.6 15H7a1 1 0 0 0 0-2H3a1 1 0 0 0-1 1v4a1 1 0 0 0 2 0v-1.3a10 10 0 0 0 17.9-3.6 1 1 0 0 0-1-1.2z\"/>",
  grid: "<rect x=\"3\" y=\"3.5\" width=\"18\" height=\"4.6\" rx=\"1.6\"/><rect x=\"3\" y=\"9.8\" width=\"8\" height=\"4.6\" rx=\"1.4\"/><rect x=\"13\" y=\"9.8\" width=\"8\" height=\"4.6\" rx=\"1.4\"/><rect x=\"3\" y=\"16.1\" width=\"8\" height=\"4.6\" rx=\"1.4\"/><rect x=\"13\" y=\"16.1\" width=\"8\" height=\"4.6\" rx=\"1.4\"/>",
  cards: "<rect x=\"3\" y=\"3.5\" width=\"18\" height=\"7.6\" rx=\"2.2\"/><rect x=\"3\" y=\"12.9\" width=\"18\" height=\"7.6\" rx=\"2.2\"/>",
  shield: "<path fill-rule=\"evenodd\" d=\"M12 1.8l8.2 3.6v6.1c0 5.2-3.5 9.4-8.2 10.7-4.7-1.3-8.2-5.5-8.2-10.7V5.4zM15.3 8.6l-4.4 4.4-2.2-2.2-1.4 1.4 3.6 3.6 5.8-5.8z\"/>",
  bolt: "<path d=\"M13.2 2.3a.6.6 0 0 1 1.05.5L13 10h5.4a.6.6 0 0 1 .47.97l-8.1 10.7a.6.6 0 0 1-1.06-.5L11 14H5.6a.6.6 0 0 1-.47-.97z\"/>",
  download: "<path d=\"M12 3a1 1 0 0 1 1 1v8.6l2.8-2.8a1 1 0 1 1 1.4 1.4l-4.5 4.5a1 1 0 0 1-1.4 0l-4.5-4.5a1 1 0 0 1 1.4-1.4l2.8 2.8V4a1 1 0 0 1 1-1z\"/><rect x=\"4\" y=\"18\" width=\"16\" height=\"2.6\" rx=\"1.3\"/>",
  flag: "<rect x=\"4\" y=\"3\" width=\"2\" height=\"19\" rx=\"1\"/><path d=\"M7 4h11.4a.8.8 0 0 1 .65 1.27L16.4 9l2.65 3.73A.8.8 0 0 1 18.4 14H7z\"/>",
  clock: "<path fill-rule=\"evenodd\" d=\"M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zM11 6.8v5.6l3.6 3.6 1.4-1.4-3-3V6.8z\"/>",
  external: "<path d=\"M14 3h6a1 1 0 0 1 1 1v6a1 1 0 0 1-2 0V6.4l-7.3 7.3a1 1 0 0 1-1.4-1.4L17.6 5H14a1 1 0 0 1 0-2z\"/><path d=\"M5 6h5a1 1 0 0 1 0 2H6v10h10v-4a1 1 0 0 1 2 0v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z\"/>",
  magic: "<path d=\"M5.2 15.4 15.4 5.2a1.6 1.6 0 0 1 2.3 0l1.1 1.1a1.6 1.6 0 0 1 0 2.3L8.6 18.8a1.6 1.6 0 0 1-2.3 0l-1.1-1.1a1.6 1.6 0 0 1 0-2.3z\"/><path d=\"M6.5 2.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8L4 5l1.8-.7zM19 13.5l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6zM11.5 2l.45 1.15 1.15.45-1.15.45-.45 1.15-.45-1.15-1.15-.45 1.15-.45z\"/>",
};
export function icon(name, cls = '') {
  const el = s('svg', { viewBox: '0 0 24 24', fill: 'currentColor', class: 'ic ' + cls, 'aria-hidden': 'true', focusable: 'false' });
  el.innerHTML = P[name] || P.info;
  return el;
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
    h('button.step-btn', { type: 'button', disabled: !!disabled || (Number(value) || 0) <= min, 'aria-label': label + ' azalt', onclick: () => bump(-1), tabindex: '-1' }, icon('remove')),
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

/* fold: a key; the card starts closed and only its header shows, so long tables don't crowd the page */
const openFolds = new Set();
export function card(title, opts = {}, ...body) {
  const { sub, actions, cls, icon: ic, fold } = opts;
  const open = !fold || openFolds.has(fold);
  const sec = h('section.card', { class: [cls || '', fold ? 'fold' : '', fold && !open ? 'closed' : ''].join(' ').trim() });
  const toggle = fold ? h('button.btn.btn-ghost.btn-sm.fold-btn', { type: 'button', 'aria-expanded': open ? 'true' : 'false', onclick: () => {
    if (openFolds.has(fold)) openFolds.delete(fold); else openFolds.add(fold);
    const nx = card(title, opts, ...body); sec.replaceWith(nx);
  } }, open ? 'Gizle' : 'Göster', icon('down', open ? 'flip' : '')) : null;
  sec.append(
    title ? h('header.card-head', h('div.card-title', ic ? h('span.card-ic', icon(ic)) : null, h('div', h('h2', title), sub ? h('p', sub) : null)),
      actions || toggle ? h('div.card-actions', actions, toggle) : null) : null);
  if (open) for (const b of body.flat(Infinity)) if (b != null && b !== false) sec.append(b);
  return sec;
}

export function badge(text, kind = '') { return h('span.badge', { class: kind ? 'badge-' + kind : '' }, text); }

/* money values colour themselves by sign unless a tone is given ('none' = stay neutral) */
const autoTone = (v) => (typeof v !== 'string' || !/€$/.test(v) ? '' : v.startsWith('−') ? 'neg' : /^0(\s€)?$/.test(v) ? '' : 'pos');
export function kpi({ label, value, sub, tone, icon: ic, spark, hint }) {
  const t = tone === 'none' ? '' : tone || autoTone(value);
  return h('div.kpi', { class: t ? 'tone-' + t : '', title: hint || null },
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
