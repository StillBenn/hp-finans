import { h, icon, card, kpi, stepper, segmented } from '../ui.js';
import * as fmt from '../fmt.js';
import * as store from '../store.js';
import { MONTHS, compute, firstNegative } from '../model.js';
import { lineChart, barChart, donut, sparkline, legend, PALETTE, C } from '../charts.js';
import { page, monthTable, note, sum } from './common.js';

/* the quick calculator keeps its numbers while you move around (not saved to the plan) */
const calc = { doctor: 100, hospital: 0, clinic: 0, share: 'all' };

export function totalCost(r) {
  return r.pnl.operatingCost.map((v, m) => v + r.fees.stripe[m] + r.fees.commissionTotal[m]);
}

function quickCalc(plan, r) {
  const shares = { all: 1, half: 0.5, none: 0 };
  const sc = { id: 'q', name: 'Hızlı hesap', doctor: calc.doctor, hospital: calc.hospital, clinic: calc.clinic, packages: 0, perPackage: 10, commissionShare: shares[calc.share] };
  const out = compute({ ...plan, scenarios: [sc] }).scenarios[0];
  const budget = r.year.netBudget / 12;
  const field = (key, label) => h('div.qc-field', h('span', label), stepper({ value: calc[key], key: 'qc:' + key, label, onCommit: (v) => { calc[key] = v; rerender(); } }));
  const ok = out.gap >= 0;
  return card('Kaç üyeyle ne kazanırız?', { icon: 'bolt', sub: 'Bir ayın tamamı ödeme yapan üyelerle geçerse. Plana kaydedilmez, sadece hesaplar.', cls: 'qc' },
    h('div.qc-grid',
      h('div.qc-inputs', field('doctor', 'Doktor'), field('hospital', 'Hastane'), field('clinic', 'Klinik'),
        h('div.qc-field', h('span', 'Primli satış payı'), segmented([{ value: 'all', label: 'Hepsi' }, { value: 'half', label: 'Yarısı' }, { value: 'none', label: 'Yok' }],
          calc.share, (v) => { calc.share = v; rerender(); }, { key: 'qc:share', small: true }))),
      h('div.qc-out',
        h('div.qc-row', h('span', 'Aylık tahsilat'), h('b', fmt.eur(out.revenue))),
        h('div.qc-row', h('span', 'Stripe kesintisi'), h('b', fmt.eur(-out.stripe))),
        h('div.qc-row', h('span', 'Satış primi'), h('b', fmt.eur(-out.commission))),
        h('div.qc-row.strong', h('span', 'Elimize kalan'), h('b', fmt.eur(out.contribution))),
        h('div.qc-row', h('span', 'Aylık ortalama bütçe'), h('b', fmt.eur(-budget))),
        h('div.qc-result', { class: ok ? 'good' : 'bad' }, icon(ok ? 'ok' : 'warning'),
          h('div', h('b', `${ok ? 'Ay sonunda artıda' : 'Ay sonunda eksikte'}: ${fmt.eur(out.gap, { sign: true })}`),
            h('span', ok ? 'Bu üye sayısı aylık bütçeyi karşılıyor.' : `Bütçeyi karşılamak için en az ${fmt.count(r.breakeven.units.find((u) => u.kind === 'doctor')?.monthly)} ödeme yapan doktor gerekir.`))))));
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
  if (neg != null) alerts.push(note(h('span', h('b', `Kasa ${MONTHS[neg]} ayında eksiye düşüyor.`), ` Yıl içinde en fazla ${fmt.eur(cash.peakGap)} açık oluşuyor. `,
    h('a', { href: '#/nakit' }, 'Nakit akışına bak')), 'warn'));
  if (r.invalidTotal) alerts.push(note(h('span', h('b', `${r.invalidTotal} geçersiz üye kaydı var.`), ' Paket kurumu girilen ayda paket doktoru en az kurum sayısının 10 katı olmalı. ', h('a', { href: '#/uyeler' }, 'Düzelt')), 'warn'));
  const ests = plan.groups.flatMap((g) => g.items).filter((i) => i.estimate).length;

  const groups = r.expenses.groups.map((g, i) => ({ name: g.short || g.name, value: sum(g.period), color: PALETTE[i % PALETTE.length], id: g.id }));

  return page('Genel Bakış', `${plan.meta.title} • ${fmt.when(store.state.updatedAt)} güncellendi${store.state.updatedBy ? ' • ' + store.state.updatedBy : ''}`, null,
    alerts.length ? h('div.alerts', alerts) : null,
    h('div.kpis',
      kpi({ label: 'Ocak başında kasa', value: fmt.eur(r.capital.janCash), sub: 'Sermaye, iade ve kuruluş sonrası', icon: 'wallet' }),
      kpi({ label: 'Yıllık gelir', value: fmt.eur(r.year.revenue), sub: `Aralık ayı ${fmt.eur(M.revenue[11])}`, icon: 'trend', spark: sparkline(M.revenue, C.revenue) }),
      kpi({ label: 'Yıllık gider', value: fmt.eur(sum(cost)), sub: 'İşletme, Stripe ve prim dahil', icon: 'receipt', spark: sparkline(cost, C.cost) }),
      kpi({ label: 'Yıl sonunda kasa', value: fmt.eur(cash.closing[11]), sub: neg != null ? `${MONTHS[neg]} ayından itibaren eksi` : 'Yıl boyunca artıda', tone: cash.closing[11] < 0 ? 'bad' : 'good', icon: 'bank',
        spark: sparkline(cash.closing, cash.closing[11] < 0 ? C.bad : C.good) })),
    h('div.kpis.kpis-sm',
      kpi({ label: 'Net kâr / zarar', value: fmt.eur(r.year.net), sub: r.year.margin == null ? 'Gelir yok' : `Marj ${fmt.pct(r.year.margin)}`, tone: r.year.net < 0 ? 'bad' : 'good' }),
      kpi({ label: 'Aralık sonu aktif üye', value: fmt.count(activeAll[11]), sub: `${fmt.count(M.activeDoctors[11])} bireysel doktor` }),
      kpi({ label: 'Başabaş için doktor', value: fmt.count(r.breakeven.units.find((u) => u.kind === 'doctor')?.monthly), sub: 'Aylık bütçeyi karşılayan ödeme yapan doktor' }),
      kpi({ label: 'Aylık ortalama bütçe', value: fmt.eur(r.year.netBudget / 12), sub: ests ? `${ests} kalem teyit bekliyor` : 'KDV hariç' })),
    h('div.grid-2',
      card('Kasa', { icon: 'bank', sub: 'Her ay sonunda bankada kalan para', cls: 'span-2', actions: h('a.link', { href: '#/nakit' }, 'Ayrıntı', icon('chevron')) },
        lineChart({ series: [{ name: 'Ay sonu kasa', color: C.line, values: cash.closing, area: true }], negative: true, height: 280,
          markers: neg != null ? [{ index: neg, label: `${MONTHS[neg]}: eksiye düşer` }] : [],
          extraRows: (m) => [{ sep: true }, { name: 'Tahsilat', value: fmt.eur(cash.collections[m]) }, { name: 'Ödemeler', value: fmt.eur(-(cash.operatingPay[m] + cash.stripe[m] + cash.commissions[m] + cash.taxPayments[m])) }] })),
      card('Gelir ve gider', { icon: 'scale', sub: 'Aylık, vergi öncesi', actions: legend([{ name: 'Gelir', color: C.revenue }, { name: 'Gider', color: C.cost }, { name: 'Kâr / zarar', color: C.net }]) },
        barChart({ series: [{ name: 'Gelir', color: C.revenue, values: M.revenue }, { name: 'Gider', color: C.cost, values: cost }],
          line: { name: 'Kâr / zarar', color: C.net, values: r.pnl.pretax }, height: 260 })),
      card('Giderlerin dağılımı', { icon: 'receipt', sub: 'Yıllık, KDV hariç', actions: h('a.link', { href: '#/giderler' }, 'Giderler', icon('chevron')) },
        h('div.donut-row', donut({ items: groups, size: 196, sub: 'Yıllık gider' }),
          h('ul.donut-legend', groups.map((g) => h('li', h('a', { href: '#/giderler/' + g.id }, h('i', { style: { background: g.color } }), h('span', g.name), h('b', fmt.eur(g.value)),
            h('em', fmt.pct(g.value / (sum(groups.map((x) => x.value)) || 1))))))))),
    ),
    quickCalc(plan, r),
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
