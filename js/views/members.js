import { h, icon, card, stepper, segmented, numField, badge, toast } from '../ui.js?v=9';
import * as fmt from '../fmt.js?v=9';
import * as store from '../store.js?v=9';
import { MONTHS, MONTHS_SHORT, MEMBER_TYPES } from '../model.js?v=9';
import { barChart, legend, PALETTE } from '../charts.js?v=9';
import { page, monthTable, note, sum, editable } from './common.js?v=9';
import { totalCost } from './overview.js?v=9';

const ui = { month: 0, mode: 'new', view: 'cards' };
/** Opens the members page on a given month in "new members" mode (used by the overview scenario). */
export function openMembersMonth(m) { ui.month = m; ui.mode = 'new'; location.hash = '#/uyeler'; }

const typeLabel = { doctor: 'Bireysel doktor', hospital: 'Hastane', clinic: 'Klinik', packageOrg: 'Paket kurumu', packageDoctor: 'Paket doktoru' };
const typeHint = {
  doctor: (p) => `${fmt.eur(p.doctor)} / ay`, hospital: (p) => `${fmt.eur(p.hospital)} / ay`, clinic: (p) => `${fmt.eur(p.clinic)} / ay`,
  packageOrg: () => 'Kurum sayısı', packageDoctor: (p) => `Kurumların doktoru • ${fmt.eur(p.packageDoctor)} / ay`,
};

function setCount(si, key, m, value, mode) {
  const { plan, result: r } = store.state;
  const s = plan.sources[si];
  const label = `${s.name} • ${typeLabel[key]} • ${MONTHS[m]}`;
  if (mode === 'new') return store.set(['sources', '#' + s.id, 'new', key, m], value, `${label}: ${value} yeni`);
  const act = r.members.sources[si].active[key];
  const before = m ? act[m - 1] : 0; // total at the end of the previous month
  const nv = value - before;
  if (nv < 0) {
    toast(`${MONTHS[m]} sonunda en az ${fmt.count(before)} olabilir. Planda üye ayrılışı yok, sayı önceki aydan az olamaz.`, 'error', 5200);
    rerender(true);
    return;
  }
  store.set(['sources', '#' + s.id, 'new', key, m], nv, `${label}: toplam ${value} (${nv} yeni)`);
}

function sourceCard(si) {
  const { plan, result: r } = store.state;
  const s = plan.sources[si], rs = r.members.sources[si], m = ui.month;
  const can = editable();
  const bad = rs.invalid[m];
  const rows = MEMBER_TYPES.map((t) => {
    const nw = s.new[t.key][m], act = rs.active[t.key][m];
    const val = ui.mode === 'new' ? nw : act;
    return h('div.mrow', { class: t.key.startsWith('package') ? 'pkg' : '' },
      h('div.mrow-label', h('b', typeLabel[t.key]), h('span', typeHint[t.key](plan.prices))),
      stepper({ value: val, key: `m:${s.id}:${t.key}:${m}:${ui.mode}`, label: `${s.name} ${typeLabel[t.key]}`, disabled: !can, onCommit: ((mode) => (v) => setCount(si, t.key, m, v, mode))(ui.mode) }),
      h('div.mrow-side', ui.mode === 'new' ? h('span', 'Toplam ', h('b', fmt.count(act))) : h('span', 'Bu ay ', h('b', (nw > 0 ? '+' : '') + fmt.count(nw)))));
  });
  return h('section.card.src-card', { style: { '--src': PALETTE[si % PALETTE.length] } },
    h('header.src-head', h('span.src-dot'), h('h3', s.name), s.commission ? badge(`${fmt.pct(plan.params.commission, 2)} prim`, 'info') : badge('Primsiz', ''),
      h('span.src-total', `${MONTHS[m]} tahsilatı `, h('b', fmt.eur(rs.revenue[m])))),
    bad ? note('Bu ayın paket kaydı geçersiz: paket doktoru, kurum sayısının en az 10 katı olmalı (kurum yoksa paket doktoru da 0). Geçersiz paket hesaba katılmaz.', 'warn') : null,
    h('div.mrows', rows));
}

/* desktop: one matrix for the month. Rows are member types, columns are sources and the total */
function matrix() {
  const { plan, result: r } = store.state;
  const m = ui.month, M = r.members;
  const can = editable();
  const bad = plan.sources.filter((_, si) => r.members.sources[si].invalid[m]).map((s) => s.name);
  const head = h('tr', h('th.mx-type', ui.mode === 'new' ? `${MONTHS[m]} ayında katılan` : `${MONTHS[m]} sonunda toplam`),
    plan.sources.map((s, si) => h('th.mx-src', { style: { '--src': PALETTE[si % PALETTE.length] } },
      h('div', h('span.src-dot'), h('b', s.name)), h('em', s.commission ? `${fmt.pct(plan.params.commission, 2)} prim` : 'Primsiz'))),
    h('th.mx-tot', 'Toplam'));
  const body = MEMBER_TYPES.map((t) => {
    const nwAll = plan.sources.reduce((a, s) => a + (Number(s.new[t.key][m]) || 0), 0);
    const actAll = r.members.sources.reduce((a, rs) => a + rs.active[t.key][m], 0);
    return h('tr', { class: t.key.startsWith('package') ? 'pkg' : '' },
      h('th.mx-type', h('b', typeLabel[t.key]), h('span', typeHint[t.key](plan.prices))),
      plan.sources.map((s, si) => {
        const val = ui.mode === 'new' ? s.new[t.key][m] : r.members.sources[si].active[t.key][m];
        return h('td', stepper({ value: val, key: `m:${s.id}:${t.key}:${m}:${ui.mode}`, label: `${s.name} ${typeLabel[t.key]}`, disabled: !can,
          onCommit: ((mode) => (v) => setCount(si, t.key, m, v, mode))(ui.mode) }));
      }),
      h('td.mx-tot', h('b', fmt.count(ui.mode === 'new' ? nwAll : actAll)), h('span', ui.mode === 'new' ? `toplam ${fmt.count(actAll)}` : `bu ay +${fmt.count(nwAll)}`)));
  });
  const foot = h('tr.mx-foot', h('th.mx-type', h('b', 'Tahsilat'), h('span', 'Bu ay bankaya giren')),
    plan.sources.map((_, si) => h('td', fmt.eur(r.members.sources[si].revenue[m]))), h('td.mx-tot', h('b', fmt.eur(M.revenue[m]))));
  return h('section.card.mx-card',
    bad.length ? note(`${bad.join(', ')}: bu ayın paket kaydı geçersiz. Paket doktoru, kurum sayısının en az 10 katı olmalı (kurum yoksa paket doktoru da 0). Geçersiz paket hesaba katılmaz.`, 'warn') : null,
    h('div.mx-wrap', h('table.mx', h('thead', head), h('tbody', body), h('tfoot', foot))));
}

function impact(wide) {
  const { plan, result: r } = store.state;
  const m = ui.month, M = r.members, cost = totalCost(r);
  const activeAll = M.activeSubs[m] + M.activePkgDoctors[m];
  const paying = M.paidSubs[m] + M.paidPkgDoctors[m];
  const collection = plan.collection[m];
  const big = (label, v, tone) => h('div.imp-big', { class: tone || '' }, h('span', label), h('b', v));
  const row = (label, v, tone) => h('div.imp-row', { class: tone || '' }, h('span', label), h('b', v));
  return h('section.card.impact', { class: wide ? 'wide' : '' },
    h('header.imp-head', h('span.card-ic', icon('bolt')), h('div', h('h2', `${MONTHS[m]} ayının sonucu`), h('p', 'Sayıları değiştirdikçe anında güncellenir'))),
    h('div.imp-bigs', big('Tahsilat', fmt.eur(M.revenue[m])), big('Ay sonu kasa', fmt.eur(r.cash.closing[m]), r.cash.closing[m] < 0 ? 'bad' : 'good')),
    h('div.imp-rows',
      row('Ay sonu aktif üye', fmt.count(activeAll)), row('Bu ay ödeme yapan', fmt.count(paying)),
      row('Gider', fmt.eur(-cost[m])), row('Kâr / zarar', fmt.eur(r.pnl.pretax[m]), r.pnl.pretax[m] < 0 ? 'bad' : 'good')),
    h('div.coll', h('span', 'Tahsilat oranı', h('em', collection == null ? `Varsayılan %${fmt.n0(plan.params.collectionRate * 100)}` : 'Bu aya özel')),
      numField({ value: collection, kind: 'pct', key: 'coll:' + m, compact: true, min: 0, max: 1, disabled: !editable(), label: `${MONTHS[m]} tahsilat oranı`,
        placeholder: fmt.field(plan.params.collectionRate * 100, 2),
        onCommit: (v) => store.set(['collection', m], v, `${MONTHS[m]} tahsilat oranı: ${v == null ? 'varsayılan' : fmt.pct(v)}`) })));
}

/* phones: the month's two key results stay pinned to the bottom while you type */
function dock() {
  const { result: r } = store.state;
  const m = ui.month, close = r.cash.closing[m];
  return h('button.imp-dock', { type: 'button', 'aria-label': `${MONTHS[m]} ayının sonucuna git`,
    onclick: () => document.querySelector('.members-grid .impact')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
    h('span', h('em', `${MONTHS[m]} tahsilatı`), h('b', fmt.eur(r.members.revenue[m]))),
    h('span', h('em', 'Ay sonu kasa'), h('b', { class: close < 0 ? 'bad' : 'good' }, fmt.eur(close))),
    icon('chevron'));
}

function payStart() {
  const m = ui.month;
  return h('p.pay-start', icon('info'), m < 11
    ? h('span', h('b', `${MONTHS[m]} ayında katılanlar ${MONTHS[m + 1]} ayından itibaren ödeme yapar.`), ' Tahsilat bir ay sonra başlar.')
    : h('span', h('b', 'Aralıkta katılanların ödemesi 2028 Ocak ayında başlar,'), ' bu plana girmez.'));
}

function rail() {
  const { result: r } = store.state;
  const M = r.members;
  const el = h('div.rail', { role: 'tablist', 'aria-label': 'Ay seç', 'data-scroll': 'rail' }, MONTHS_SHORT.map((mm, i) =>
    h('button.rail-m', { type: 'button', role: 'tab', 'aria-selected': i === ui.month ? 'true' : 'false', class: [i === ui.month ? 'on' : '', M.invalid[i] ? 'bad' : ''].join(' '),
      onclick: () => { ui.month = i; rerender(); } },
      h('span.rail-name', mm), h('b', '+' + fmt.count(M.newSubs[i] + M.sources.reduce((a, s) => a + (s.invalid[i] ? 0 : s.active.packageDoctor[i] - (i ? s.active.packageDoctor[i - 1] : 0)), 0))),
      h('em', fmt.count(M.activeSubs[i] + M.activePkgDoctors[i]) + ' aktif'))));
  const update = () => el.classList.toggle('more', el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  el.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(el);
  return el;
}

function table() {
  const { plan, result: r } = store.state;
  const rows = [];
  plan.sources.forEach((s, si) => {
    rows.push({ section: `${s.name}${s.commission ? ' • primli' : ''}` });
    for (const t of MEMBER_TYPES) {
      const values = ui.mode === 'new' ? s.new[t.key] : r.members.sources[si].active[t.key];
      rows.push({ key: `${s.id}:${t.key}`, label: typeLabel[t.key], values, format: fmt.count, negRed: false, total: ui.mode === 'new' ? 'sum' : 'last',
        edit: ui.mode === 'new' ? { kind: 'int', integer: true, min: 0, path: (m) => ['sources', '#' + s.id, 'new', t.key, m], what: (m, v) => `${s.name} • ${typeLabel[t.key]} • ${MONTHS[m]}: ${v} yeni` } : null });
    }
    rows.push({ label: 'Tahsilat', values: r.members.sources[si].revenue, cls: 'strong' });
  });
  rows.push({ section: 'Toplam' });
  rows.push({ label: 'Yeni üye', values: r.members.newSubs, format: fmt.count, negRed: false });
  rows.push({ label: 'Aktif üye', values: r.members.activeSubs, format: fmt.count, total: 'last', negRed: false, hint: 'paket doktorları hariç' });
  rows.push({ label: 'Aktif paket doktoru', values: r.members.activePkgDoctors, format: fmt.count, total: 'last', negRed: false });
  rows.push({ label: 'Tahsilat', values: r.members.revenue, cls: 'strong total' });
  return card(ui.mode === 'new' ? 'Her ay katılan yeni üyeler' : 'Ay sonunda toplam aktif üye', { icon: 'grid', sub: ui.mode === 'new' ? 'Hücreye tıkla, sayıyı yaz, Enter' : 'Bu görünüm okuma içindir. Düzenlemek için kartları kullan.' },
    monthTable('mt-members', rows, { highlight: ui.month }));
}

/* the matrix needs room: wide screens get it, narrower ones the per-source cards */
const WIDE = matchMedia('(min-width: 1320px)');
const wide = () => WIDE.matches;
let rerender = () => {};
WIDE.addEventListener('change', () => { if (location.hash.startsWith('#/uyeler')) rerender(); });
export function members(ctx) {
  rerender = ctx.rerender;
  const { plan, result: r } = store.state;
  const M = r.members;
  const series = plan.sources.map((s, i) => ({ name: s.name, color: PALETTE[i % PALETTE.length], values: M.sources[i].revenue }));
  const can = editable();
  return page('Doktor ve Üyeler', 'Her ay kaç doktor, hastane ve klinik katılacağını yaz; gelir, gider ve kasa anında hesaplanır.',
    h('div.page-actions-row',
      segmented([{ value: 'new', label: 'Yeni katılan' }, { value: 'active', label: 'Toplam aktif' }], ui.mode, (v) => { ui.mode = v; rerender(); }, { key: 'mode' }),
      segmented([{ value: 'cards', label: 'Aylık giriş', icon: 'cards' }, { value: 'table', label: 'Yıllık tablo', icon: 'grid' }], ui.view, (v) => { ui.view = v; rerender(); }, { key: 'view' })),
    !can ? note('İzleyici yetkisiyle girdin. Rakamları görebilirsin, değiştiremezsin.') : null,
    ui.mode === 'active' && ui.view === 'cards' ? note('Toplam aktif modunda ay sonundaki toplam sayıyı yazarsın. Bir ayı değiştirmek, sonraki ayları da aynı farkla kaydırır.') : null,
    h('div.rail-block', rail(), payStart()),
    ui.view === 'table' ? table()
      : wide() ? [impact(true), matrix()]
        : [h('div.members-grid', h('div.src-cards', plan.sources.map((_, i) => sourceCard(i))), impact(false)), dock()],
    card('Kaynağa göre tahsilat', { icon: 'trend', sub: 'Ödeme, katılımdan sonraki ay başlar', actions: legend(series) },
      barChart({ series, stacked: true, height: 250, totalLabel: 'Toplam tahsilat' })),
    card('Fiyatlar', { icon: 'cash', sub: 'Aylık abonelik ücretleri. Değiştirmek için Ayarlar sayfası.', actions: h('a.link', { href: '#/ayarlar' }, 'Ayarlar', icon('chevron')) },
      h('div.price-row', [['doctor', 'Bireysel doktor'], ['hospital', 'Hastane'], ['clinic', 'Klinik'], ['packageDoctor', 'Paket doktoru']].map(([k, l]) =>
        h('div.price', h('span', l), h('b', fmt.eur(plan.prices[k])), h('em', '/ ay'))))),
    h('p.foot-note', `Yıllık toplam: ${fmt.eur(sum(M.revenue))} tahsilat • Aralık MRR ${fmt.eur(M.mrr[11])} • ARR ${fmt.eur(M.arr[11])}`));
}
