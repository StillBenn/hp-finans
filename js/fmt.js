/* Turkish number formatting and forgiving number parsing. */
const nf = (d) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const F0 = nf(0), F1 = nf(1), F2 = nf(2);
const MINUS = '−';

export function n0(v) { return v == null || !isFinite(v) ? '—' : fix(F0.format(Math.round(v) === 0 ? 0 : v)); }
export function n2(v) { return v == null || !isFinite(v) ? '—' : fix(F2.format(v)); }
function fix(s) { return s.replace('-', MINUS); }

/* money: whole euros, two decimals only below 100 € where cents matter */
export function eur(v, opts = {}) {
  if (v == null || !isFinite(v)) return '—';
  const a = Math.abs(v);
  const s = opts.exact ? F2.format(a) : a < 100 && Math.round(a * 100) % 100 !== 0 ? F2.format(a) : F0.format(Math.round(a));
  const sign = Math.round(v * 100) < 0 ? MINUS : opts.sign && Math.round(v) > 0 ? '+' : '';
  return `${sign}${s}\u00a0€`;
}
export function tl(v) { return v == null || !isFinite(v) ? '—' : `${fix(F0.format(v))}\u00a0₺`; }
export function compact(v) {
  if (v == null || !isFinite(v)) return '—';
  const a = Math.abs(v), sign = v < 0 ? MINUS : '';
  if (a >= 1e6) return `${sign}${F1.format(a / 1e6)}\u00a0mn\u00a0€`;
  if (a >= 1e4) return `${sign}${F0.format(a / 1e3)}\u00a0bin\u00a0€`;
  if (a >= 1e3) return `${sign}${F1.format(a / 1e3)}\u00a0bin\u00a0€`;
  return `${sign}${F0.format(a)}\u00a0€`;
}
export function pct(v, d = 1) {
  if (v == null || !isFinite(v)) return '—';
  const s = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(Math.abs(v * 100));
  return `${v < 0 ? MINUS : ''}%${s}`;
}
export function months(v) { return v == null || !isFinite(v) ? '—' : `${F1.format(v)} ay`; }
export function count(v) { return v == null || !isFinite(v) ? '—' : fix(F0.format(v)); }

/* "1.200,50" / "1200.5" / "1 200" / "%3,15" / "15.000 ₺" -> number (or null when empty / unreadable) */
export function parse(str) {
  if (typeof str === 'number') return str;
  let s = String(str ?? '').trim().replace(/[€₺%\s ]/g, '').replace(MINUS, '-');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^-?\d*\.?\d+$/.test(s) && !/^-?\d+\.?$/.test(s)) return null;
  const v = Number(s);
  return isFinite(v) ? v : null;
}

/* value shown inside an editable field: plain Turkish number without currency */
export function field(v, d = 2) {
  if (v == null || !isFinite(v)) return '';
  const r = Math.round(v * 10 ** d) / 10 ** d;
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: d, useGrouping: Math.abs(r) >= 10000 }).format(r);
}

export function when(ts) {
  if (!ts) return '—';
  const d = new Date(ts), diff = (Date.now() - ts) / 1000;
  if (diff < 45) return 'az önce';
  if (diff < 3600) return `${Math.round(diff / 60)} dk önce`;
  if (diff < 86400 && d.getDate() === new Date().getDate()) return `bugün ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
  return d.toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
