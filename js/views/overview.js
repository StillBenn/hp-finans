import { h, icon, card, stepper, segmented, select, badge } from '../ui.js?v=5';
import * as fmt from '../fmt.js?v=5';
import * as store from '../store.js?v=5';
import { MONTHS, compute, firstNegative } from '../model.js?v=5';
import { lineChart, barChart, donut, legend, PALETTE, C } from '../charts.js?v=5';
import { page, monthTable, note, sum, monthOptions } from './common.js?v=5';

/* the scenario calculator keeps its numbers while you move around (not saved to the plan) */
const calc = { doctor: 100, hospital: 0, clinic: 0, share: 'all', month: null };

export function totalCost(r) {
  return r.pnl.operatingCost.map((v, m) => v + r.fees.stripe[m] + r.fees.commissionTotal[m]);
}

const SHARES = { all: 1, half: 0.5, none: 0 };
function runScenario(plan, counts) {
  const sc = { id: 'q', name: 'Senaryo', doctor: counts.doctor, hospital: counts.hospital, clinic: counts.clinic, packages: 0, perPackage: 10, commissionShare: SHARES[calc.share] };
  return compute({ ...plan, scenarios: [sc] }).scenarios[0];
}

/* one month of the real plan, with this month's collections, Stripe and commission replaced by the scenario's.
   Same formula as the cash flow: closing = after moves + net operating + financing */
function monthWith(r, m, out) {
  const c = r.cash;
  const bills = c.operatingPay[m] + c.taxPayments[m] - c.vatRefund[m];
  return { opening: c.opening[m], moves: c.afterMoves[m] - c.opening[m], bills, financing: c.financing[m],
    closing: c.afterMoves[m] + out.revenue - out.stripe - out.commission - bills + c.financing[m] };
}

/* how many more paying doctors this month needs so the closing cash is not below zero */
function doctorsNeeded(plan, r, m, closing) {
  if (closing >= 0) return 0;
  const base = runScenario(plan, calc), next = runScenario(plan, { ...calc, doctor: calc.doctor + 1 });
  const per = next.contribution - base.contribution;
  if (!(per > 0)) return null;
  let n = Math.ceil(-closing / per - 1e-9);
  for (let i = 0; i < 4 && monthWith(r, m, runScenario(plan, { ...calc, doctor: calc.doctor + n })).closing < 0; i++) n++;
  return n;
}

function scenarioCard(plan, r, neg) {
  const m = calc.month ?? (neg ?? 0);
  const out = runScenario(plan, calc);
  const mw = monthWith(r, m, out);
  const ok = mw.closing >= 0;
  const need = ok ? 0 : doctorsNeeded(plan, r, m, mw.closing);
  const budgetGap = out.gap;
  const field = (key, label) => h('div.qc-field', h('span', label), stepper({ value: calc[key], key: 'qc:' + key, label, onCommit: (v) => { calc[key] = v; rerender(); } }));
  const row = (label, v, cls = '') => h('div.qc-row', { class: cls }, h('span', label), h('b', fmt.eur(v, { sign: cls !== 'strong' && cls !== 'first' })));
  return card('Bu ay kaç üye ödeme yaparsa kasa ne olur?', { icon: 'bolt', cls: 'qc', sub: 'Seçtiğin ayda ödeme yapan üye sayısını değiştir. Denemen mevcut planı etkilemez.',
    actions: badge('Plana kaydedilmez', '') },
    h('div.qc-grid',
      h('div.qc-inputs',
        h('div.qc-field', h('span', 'Ay'), select({ value: m + 1, options: monthOptions, key: 'qc:month', label: 'Ay', cls: 'qc-month', onChange: (v) => { calc.month = Number(v) - 1; rerender(); } })),
        field('doctor', 'Doktor'), field('hospital', 'Hastane'), field('clinic', 'Klinik'),
        h('div.qc-field', h('span', 'Primli satış payı'), segmented([{ value: 'all', label: 'Hepsi' }, { value: 'half', label: 'Yarısı' }, { value: 'none', label: 'Yok' }],
          calc.share, (v) => { calc.share = v; rerender(); }, { key: 'qc:share', small: true }))),
      h('div.qc-out',
        h('div.qc-flow-title', `${MONTHS[m]} ayı, bu üyelerle`),
        row(m === 0 ? 'Ay başı kasa (devreden)' : 'Ay başı kasa', mw.opening, 'first'),
        mw.moves ? row('Sermaye, iade ve kuruluş', mw.moves) : null,
        row('Üye tahsilatı', out.revenue),
        row('Stripe ve satış primi', -(out.stripe + out.commission)),
        row('Giderler ve vergiler', -mw.bills),
        mw.financing ? row('Ek finansman', mw.financing) : null,
        h('div.qc-final', { class: ok ? 'good' : 'bad' },
          h('div.qc-close', h('span', `${MONTHS[m]} sonu kasa`), h('b', fmt.eur(mw.closing))),
          h('div.qc-result', icon(ok ? 'ok' : 'warning'),
          h('div',
            h('b', ok ? `${MONTHS[m]} sonunda kasada ${fmt.eur(mw.closing)} kalır.`
              : need == null ? `${MONTHS[m]} sonunda kasa ${fmt.eur(-mw.closing)} eksikte kalır.`
                : `Kasanın eksiye düşmemesi için ${fmt.count(need)} doktor daha gerekiyor.`),
            h('span', `Ay başı kasa planındaki gerçek rakam. Aylık ortalama bütçeye göre bu üyeler ${fmt.eur(budgetGap, { sign: true })} ${budgetGap >= 0 ? 'fazla' : 'eksik'} bırakıyor.`)))))));
}

let rerender = () => {};
export function overview(ctx) {
  rerender = ctx.rerender;
  const { plan, result: r } = store.state;
  const M = r.members, cash = r.cash;
  const cost = totalCost(r);
  const neg = firstNegative(cash.closing);
  const activeAll = M.activeSubs.map((v, m) => v + M.activePkgDoctors[m]);

  const alerts = [];
  if (r.invalidTotal) alerts.push(note(h('span', h('b', `${r.invalidTotal} geçersiz üye kaydı var.`), ' Paket kurumu girilen ayda paket doktoru en az kurum sayısının 10 katı olmalı. ', h('a', { href: '#/uyeler' }, 'Düzelt')), 'warn'));
  const ests = plan.groups.flatMap((g) => g.items).filter((i) => i.estimate).length;

  const groups = r.expenses.groups.map((g, i) => ({ name: g.short || g.name, value: sum(g.period), color: PALETTE[i % PALETTE.length], id: g.id }));

  /* the one-glance answer: is the cash enough for the whole year? */
  const low = cash.closing.indexOf(Math.min(...cash.closing));
  const docUnit = r.breakeven.units.find((u) => u.kind === 'doctor');
  const toScenario = () => document.getElementById('senaryo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const stat = (label, value, sub, tone) => h('div.hero-stat', { class: tone ? 'tone-' + tone : '' }, h('dt', label), h('dd', value), sub ? h('span', sub) : null);
  const hero = h('section.hero', { class: neg != null ? 'tone-bad' : 'tone-good' },
    h('div.hero-main',
      h('span.hero-eyebrow', icon(neg != null ? 'warning' : 'ok'), 'Finansal durum'),
      h('h2', neg != null ? `Kasa ${MONTHS[neg]} ayında eksiye düşüyor` : 'Kasa yıl boyunca artıda'),
      h('div.hero-figure',
        h('b', fmt.eur(neg != null ? -cash.peakGap : cash.closing[11])),
        h('span', neg != null ? `En büyük açık, ${MONTHS[low]} sonunda` : 'Aralık sonunda kasada kalan')),
      h('p.hero-text', neg != null
        ? (cash.extraFinancing > 0
          ? `Girilen ${fmt.eur(cash.extraFinancing)} ek finansmana rağmen açık kalıyor. Daha fazla üye ya da ek finansman gerekiyor.`
          : `Planın aksamaması için en az ${fmt.eur(cash.peakGap)} ek finansman ya da daha fazla ödeme yapan üye gerekiyor.`)
        : `Kasanın en düşük olduğu ay ${MONTHS[low]}: ${fmt.eur(cash.closing[low])}.`),
      h('div.hero-actions',
        h('button.btn.btn-primary', { type: 'button', onclick: toScenario }, icon('bolt'), 'Senaryo dene'),
        h('a.btn.btn-ghost.hero-link', { href: '#/nakit' }, 'Nakit akışını incele', icon('chevron')))),
    h('dl.hero-stats',
      stat('Ocak başında kasa', fmt.eur(r.capital.janCash), 'Sermaye, iade ve kuruluş sonrası'),
      stat('Yıllık gelir', fmt.eur(r.year.revenue), `Aralık ayı ${fmt.eur(M.revenue[11])}`),
      stat('Yıllık gider', fmt.eur(sum(cost)), 'İşletme, Stripe ve prim dahil'),
      stat('Net kâr / zarar', fmt.eur(r.year.net), r.year.margin == null ? 'Gelir yok' : `Marj ${fmt.pct(r.year.margin)}`, r.year.net < 0 ? 'bad' : 'good'),
      stat('Aralık sonu aktif üye', fmt.count(activeAll[11]), `${fmt.count(M.activeDoctors[11])} bireysel doktor`),
      stat('Başabaş için doktor', fmt.count(docUnit?.monthly), `Aylık bütçe ${fmt.eur(r.year.netBudget / 12)}`)),
    ests ? h('a.hero-foot', { href: '#/giderler' }, icon('info'), `${ests} gider kalemi teyit bekliyor`, icon('chevron')) : null);

  return page('Genel Bakış', `${plan.meta.title} • ${fmt.when(store.state.updatedAt)} güncellendi${store.state.updatedBy ? ' • ' + store.state.updatedBy : ''}`, null,
    alerts.length ? h('div.alerts', alerts) : null,
    hero,
    card('Kasa', { icon: 'bank', sub: 'Her ay sonunda bankada kalan para', actions: h('a.link', { href: '#/nakit' }, 'Ayrıntı', icon('chevron')) },
      lineChart({ series: [{ name: 'Ay sonu kasa', color: C.line, values: cash.closing, area: true }], negative: true, height: 280,
        markers: [...(neg != null && neg < 10 ? [{ index: neg, label: `${MONTHS[neg]}: eksiye düşer` }] : []),
          { index: 11, label: `Yıl sonu ${fmt.eur(cash.closing[11])}`, color: cash.closing[11] < 0 ? C.bad : C.good, end: true }],
        extraRows: (m) => [{ sep: true }, { name: 'Tahsilat', value: fmt.eur(cash.collections[m]) }, { name: 'Ödemeler', value: fmt.eur(-(cash.operatingPay[m] + cash.stripe[m] + cash.commissions[m] + cash.taxPayments[m])) }] })),
    h('div#senaryo', scenarioCard(plan, r, neg)),
    h('div.grid-2',
      card('Gelir ve gider', { icon: 'scale', sub: 'Aylık, vergi öncesi', actions: legend([{ name: 'Gelir', color: C.revenue }, { name: 'Gider', color: C.cost }, { name: 'Kâr / zarar', color: C.net }]) },
        barChart({ series: [{ name: 'Gelir', color: C.revenue, values: M.revenue }, { name: 'Gider', color: C.cost, values: cost }],
          line: { name: 'Kâr / zarar', color: C.net, values: r.pnl.pretax }, height: 260 })),
      card('Giderlerin dağılımı', { icon: 'receipt', sub: 'Yıllık, KDV hariç', actions: h('a.link', { href: '#/giderler' }, 'Giderler', icon('chevron')) },
        h('div.donut-row', donut({ items: groups, size: 196, sub: 'Yıllık gider' }),
          h('ul.donut-legend', groups.map((g) => h('li', h('a', { href: '#/giderler/' + g.id }, h('i', { style: { background: g.color } }), h('span', g.name), h('b', fmt.eur(g.value)),
            h('em', fmt.pct(g.value / (sum(groups.map((x) => x.value)) || 1))))))))),
    ),
    card('Ay ay özet', { icon: 'calendar', sub: 'Bir sayıya tıklayıp ayrıntısına ilgili sayfadan bakabilirsin' },
      monthTable('ov', [
        { label: 'Yeni üye', values: M.newSubs, format: fmt.count, negRed: false },
        { label: 'Aktif üye', values: activeAll, format: fmt.count, total: 'last', negRed: false },
        { label: 'Gelir', values: M.revenue, cls: 'strong' },
        { label: 'Gider', values: cost.map((v) => -v) },
        { label: 'Kâr / zarar', values: r.pnl.pretax, cls: 'strong' },
        { label: 'Ay sonu kasa', values: cash.closing, total: 'last', cls: 'strong total' },
      ])));
}
