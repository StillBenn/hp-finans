import { h, icon, card, stepper, segmented, select, badge, kpi } from '../ui.js?v=33';
import * as fmt from '../fmt.js?v=33';
import * as store from '../store.js?v=33';
import { MONTHS, compute, firstNegative } from '../model.js?v=33';
import { lineChart, barChart, catBars, legend, PALETTE, C } from '../charts.js?v=33';
import { page, monthTable, note, sum, monthOptions } from './common.js?v=33';
import { openMembersMonth } from './members.js?v=33';

/* the scenario calculator keeps its numbers while you move around (not saved to the plan).
   null = the plan's own number for that month */
const calc = { month: null, doctor: null, hospital: null, clinic: null, share: 'plan' };
const KINDS = [['doctor', 'Ödeme yapan doktor'], ['hospital', 'Ödeme yapan hastane'], ['clinic', 'Ödeme yapan klinik']];

export function totalCost(r) {
  return r.pnl.operatingCost.map((v, m) => v + r.fees.stripe[m] + r.fees.commissionTotal[m]);
}

/* members who pay in month m according to the plan, by kind */
function planCounts(r, m) {
  const out = {};
  for (const [k] of KINDS) out[k] = r.members.sources.reduce((a, s) => a + s.paid[k][m], 0);
  return out;
}

/* the plan's share of paying members that carry a sales commission (by revenue) */
function planShare(plan, r, m) {
  const pr = plan.prices;
  const value = (s, mm, key) => KINDS.reduce((a, [k]) => a + s[key][k][mm] * (Number(pr[k]) || 0), 0);
  const total = r.members.sources.reduce((a, s) => a + value(s, m, 'paid'), 0);
  if (total > 0) return r.members.sources.reduce((a, s) => a + (s.commission ? value(s, m, 'paid') : 0), 0) / total;
  const act = r.members.sources.reduce((a, s) => a + value(s, m, 'active'), 0);
  return act > 0 ? r.members.sources.reduce((a, s) => a + (s.commission ? value(s, m, 'active') : 0), 0) / act : 1;
}

/* the plan's month m, changed only by the difference between the scenario's members and the plan's.
   With the plan's own numbers every line equals the cash-flow page exactly. */
function scenarioMonth(plan, r, m) {
  const base = planCounts(r, m);
  const cur = Object.fromEntries(KINDS.map(([k]) => [k, calc[k] ?? base[k]]));
  const share = calc.share === 'plan' ? planShare(plan, r, m) : calc.share === 'all' ? 1 : 0;
  const run = (c) => compute({ ...plan, scenarios: [{ id: 'q', name: 'Senaryo', ...c, packages: 0, perPackage: 10, commissionShare: share }] }).scenarios[0];
  const k = r.members.coll[m];
  const b = run(base), now = run(cur);
  const dRev = (now.revenue - b.revenue) * k, dFees = (now.stripe + now.commission - b.stripe - b.commission) * k;
  const c = r.cash;
  const closing = c.closing[m] + dRev - dFees;
  let need = 0;
  if (closing < 0) {
    const per = (run({ ...cur, doctor: cur.doctor + 1 }).contribution - now.contribution) * k;
    if (per > 0) {
      need = Math.ceil(-closing / per - 1e-9);
      const at = (n) => closing + (run({ ...cur, doctor: cur.doctor + n }).contribution - now.contribution) * k;
      for (let i = 0; i < 4 && at(need) < 0; i++) need++;
    } else need = null;
  }
  return { base, cur, changed: KINDS.some(([kk]) => calc[kk] != null && calc[kk] !== base[kk]), opening: c.opening[m], moves: c.afterMoves[m] - c.opening[m],
    revenue: r.members.revenue[m] + dRev, fees: c.stripe[m] + c.commissions[m] + dFees,
    bills: c.operatingPay[m] + c.taxPayments[m] - c.vatRefund[m], financing: c.financing[m], closing, planClosing: c.closing[m], need };
}

function scenarioCard(plan, r, neg) {
  const m = calc.month ?? (neg ?? 0);
  const sm = scenarioMonth(plan, r, m);
  const ok = sm.closing >= 0;
  const diff = sm.closing - sm.planClosing;
  const field = (key, label) => h('div.qc-field', h('span', label), stepper({ value: sm.cur[key], key: `qc:${key}:${m}`, label, onCommit: (v) => { calc[key] = v; rerender(); } }));
  const row = (label, v, first) => h('div.qc-row', h('span', label), h('b', { class: tone(v) }, fmt.eur(v, { sign: !first })));
  const next = m < 11 ? `${MONTHS[m + 1]} ayında` : '2028 Ocak ayında';
  return card(`${MONTHS[m]} ayında kaç üye ödeme yaparsa kasa nasıl değişir?`, { icon: 'bolt', cls: 'qc key',
    sub: `Plandaki sayılarla başlar; ödeme yapan üyeleri değiştirerek dene. ${MONTHS[m]} ayında yeni katılanlar ${next} ödeme yapar.`,
    actions: badge('Plana kaydedilmez', 'info') },
    h('div.qc-grid',
      h('div.qc-inputs',
        h('div.qc-field', h('span', 'Ay'), select({ value: m + 1, options: monthOptions, key: 'qc:month', label: 'Ay', cls: 'qc-month',
          onChange: (v) => { calc.month = Number(v) - 1; for (const [k] of KINDS) calc[k] = null; rerender(); } })),
        KINDS.map(([k, l]) => field(k, l)),
        h('div.qc-field', h('span', 'Satış primi'), segmented([{ value: 'plan', label: 'Plandaki gibi' }, { value: 'all', label: 'Hepsi primli' }, { value: 'none', label: 'Primsiz' }],
          calc.share, (v) => { calc.share = v; rerender(); }, { key: 'qc:share', small: true })),
        sm.changed ? h('button.link.qc-reset', { type: 'button', onclick: () => { for (const [k] of KINDS) calc[k] = null; rerender(); } }, icon('undo'), 'Plan değerlerine dön') : null),
      h('div.qc-out',
        h('div.qc-flow-title', `${MONTHS[m]} ayı${sm.changed ? ', bu üyelerle' : ', plandaki gibi'}`),
        row(m === 0 ? 'Ay başı kasa (devreden)' : 'Ay başı kasa', sm.opening, true),
        sm.moves ? row('Sermaye, iade ve kuruluş', sm.moves) : null,
        row('Üye tahsilatı', sm.revenue),
        row('Stripe ve satış primi', -sm.fees),
        row('Giderler ve vergiler', -sm.bills),
        sm.financing ? row('Ek finansman', sm.financing) : null,
        h('div.qc-final', { class: ok ? 'good' : 'bad' },
          h('div.qc-close', h('span', `${MONTHS[m]} sonu kasa`), h('b', fmt.eur(sm.closing))),
          h('div.qc-result', icon(ok ? 'ok' : 'warning'),
            h('div',
              h('b', ok ? `${MONTHS[m]} sonunda kasada ${fmt.eur(sm.closing)} kalır.`
                : sm.need == null ? `${MONTHS[m]} sonunda kasa ${fmt.eur(-sm.closing)} eksikte kalır.`
                  : `Kasanın eksiye düşmemesi için ${fmt.count(sm.need)} ödeme yapan doktor daha gerekiyor.`),
              h('span', sm.changed ? `Plandaki ${MONTHS[m]} sonu kasa ${fmt.eur(sm.planClosing)}. Bu denemenin farkı ${fmt.eur(diff, { sign: true })}.`
                : 'Ay başı kasa, giderler ve vergiler planın kendi rakamlarıdır.'),
              !ok && sm.need && m > 0 ? h('span.qc-plan', `Bu doktorların ${MONTHS[m - 1]} ayında katılmış olması gerekir.`) : null,
              !ok && sm.need && m > 0 ? h('button.link.qc-open', { type: 'button', onclick: () => openMembersMonth(m - 1) },
                `${MONTHS[m - 1]} ayı üye planını aç`, icon('chevron')) : null))))));
}

let rerender = () => {};
/* sign of a money value → colour class (positive green, negative red, zero neutral) */
export const tone = (v) => (v > 0.5 ? 'pos' : v < -0.5 ? 'neg' : '');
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

  /* the one-glance answer: is the cash enough for the whole year? Statement on the left, the year's cash line on the right. */
  const low = cash.closing.indexOf(Math.min(...cash.closing));
  const docUnit = r.breakeven.units.find((u) => u.kind === 'doctor');
  const toScenario = () => document.getElementById('senaryo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const marks = [];
  if (neg != null && neg < 10) marks.push({ index: neg, label: `${MONTHS[neg]} ${fmt.eur(cash.closing[neg])}` });
  if (neg != null && cash.closing[low] < 0 && low < 10 && Math.abs(low - neg) >= 2) marks.push({ index: low, label: `En derin: ${fmt.eur(cash.closing[low])}` });
  marks.push({ index: 11, label: `Yıl sonu ${fmt.eur(cash.closing[11])}`, color: cash.closing[11] < 0 ? C.bad : C.good, end: true });
  const hero = h('section.horizon', { class: neg != null ? 'tone-bad' : 'tone-good' },
    h('div.hz-lead',
      h('span.hz-eyebrow', h('i'), 'Finansal durum'),
      h('h2', neg != null ? `Kasa ilk kez ${MONTHS[neg]} ayında eksiye düşüyor.` : 'Kasa yıl boyunca artıda.'),
      neg != null ? h('p.hz-first', `${MONTHS[neg]} sonu açık `, h('b', fmt.eur(-cash.closing[neg]))) : null,
      h('div.hz-figure',
        h('span', neg != null ? `Yılın en büyük açığı · ${MONTHS[low]} sonu` : 'Aralık sonunda kasada kalan'),
        h('b', fmt.eur(neg != null ? -cash.peakGap : cash.closing[11]))),
      h('p.hz-text', neg != null
        ? (cash.extraFinancing > 0
          ? 'Girilen ek finansmana rağmen açık kalıyor. Daha fazla ödeme yapan üye ya da ek finansman gerekiyor.'
          : 'Açığı kapatmak için ek finansman ya da daha fazla ödeme yapan üye gerekiyor.')
        : `Kasanın en düşük olduğu ay ${MONTHS[low]}: ${fmt.eur(cash.closing[low])}.`)),
    h('div.hz-act',
      h('button.btn.btn-primary', { type: 'button', onclick: toScenario }, 'Senaryo dene', icon('chevron'))),
    h('div.hz-chart',
      h('div.hz-chart-head', h('span', 'Ay sonu kasa', h('em', ' · her ay sonunda bankada kalan para')), h('a.link', { href: '#/nakit' }, 'Nakit akışı', icon('chevron'))),
      lineChart({ series: [{ name: 'Ay sonu kasa', color: C.line, values: cash.closing, area: true, width: 2.6 }], negative: true, height: window.innerWidth < 640 ? 210 : 300, cls: 'hz-plot', markers: marks,
        extraRows: (m) => [{ sep: true }, { name: 'Tahsilat', value: fmt.eur(cash.collections[m]) }, { name: 'Ödemeler', value: fmt.eur(-(cash.operatingPay[m] + cash.stripe[m] + cash.commissions[m] + cash.taxPayments[m])) }] })));

  const totalGroups = sum(groups.map((x) => x.value)) || 1;
  return page('Genel Bakış', `${plan.meta.title} • ${fmt.when(store.state.updatedAt)} güncellendi${store.state.updatedBy ? ' • ' + store.state.updatedBy : ''}`, null,
    alerts.length ? h('div.alerts', alerts) : null,
    hero,
    h('div.kpis.kpis-6',
      kpi({ label: 'Ocak başı kasa', value: fmt.eur(r.capital.janCash), sub: 'Sermaye, iade ve kuruluş sonrası' }),
      kpi({ label: 'Yıllık gelir', value: fmt.eur(r.year.revenue), sub: `Aralık ayı ${fmt.eur(M.revenue[11])}` }),
      kpi({ label: 'Yıllık gider', value: fmt.eur(-sum(cost)), sub: 'İşletme, Stripe ve prim dahil' }),
      kpi({ label: 'Net kâr / zarar', value: fmt.eur(r.year.net), sub: r.year.margin == null ? 'Gelir yok' : `Marj ${fmt.pct(r.year.margin)}` }),
      kpi({ label: 'Aktif üye', value: fmt.count(activeAll[11]), sub: `Aralık sonu • ${fmt.count(M.activeDoctors[11])} bireysel doktor` }),
      kpi({ label: 'Başabaş doktor', value: fmt.count(docUnit?.monthly), sub: `Aylık bütçe ${fmt.eur(r.year.netBudget / 12)} için` })),
    ests ? h('a.ov-pending', { href: '#/giderler' }, icon('info'), h('span', h('b', `${ests} gider kalemi teyit bekliyor.`), ' Tutarları tahmini; teyit edildikçe plan netleşir.'), icon('chevron')) : null,
    h('div#senaryo', scenarioCard(plan, r, neg)),
    h('div.grid-2',
      card('Gelir ve gider', { sub: 'Aylık, vergi öncesi • gelir yukarı, gider aşağı', actions: legend([{ name: 'Gelir', color: C.revenue }, { name: 'Gider', color: C.cost }, { name: 'Kâr / zarar', color: C.net }]) },
        barChart({ series: [{ name: 'Gelir', color: C.revenue, values: M.revenue }, { name: 'Gider', color: C.cost, values: cost.map((v) => -v) }], stacked: true,
          totalLabel: 'Kâr / zarar', totalSigned: true, line: { name: 'Kâr / zarar', color: C.net, values: r.pnl.pretax }, lineInTip: false, height: 280 })),
      card('Giderlerin dağılımı', { sub: `Yıllık, KDV hariç • toplam ${fmt.eur(totalGroups)}`, actions: h('a.link', { href: '#/giderler' }, 'Giderler', icon('chevron')) },
        catBars(groups.map((g) => ({ ...g, href: '#/giderler/' + g.id })))),
    ),
    card('Ay ay özet', { cls: 'quiet', fold: 'ov', sub: 'Üye, gelir, gider ve kasa; 12 ay tek tabloda' },
      monthTable('ov', [
        { label: 'Yeni üye', values: M.newSubs, format: fmt.count, negRed: false },
        { label: 'Aktif üye', values: activeAll, format: fmt.count, total: 'last', negRed: false },
        { label: 'Gelir', values: M.revenue, cls: 'strong' },
        { label: 'Gider', values: cost.map((v) => -v) },
        { label: 'Kâr / zarar', values: r.pnl.pretax, cls: 'strong' },
        { label: 'Ay sonu kasa', values: cash.closing, total: 'last', cls: 'strong total' },
      ])));
}
