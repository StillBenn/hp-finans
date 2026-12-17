import { h, icon, card, kpi, modal, segmented, toast } from '../ui.js?v=33';
import * as fmt from '../fmt.js?v=33';
import * as store from '../store.js?v=33';
import { MONTHS, firstNegative, compute } from '../model.js?v=33';
import { lineChart, barChart, legend, PALETTE, C } from '../charts.js?v=33';
import { page, monthTable, note, sum, facts, editable } from './common.js?v=33';
import { totalCost } from './overview.js?v=33';

/* ---------- Gelirler ---------- */
export function revenue() {
  const { plan, result: r } = store.state;
  const M = r.members, F = r.fees;
  const series = plan.sources.map((s, i) => ({ name: s.name, color: PALETTE[i], values: M.sources[i].revenue }));
  return page('Gelirler', 'Abonelik tahsilatı, Stripe kesintisi ve satış primleri. Üye sayısı Doktor ve Üyeler sayfasından gelir.', null,
    h('div.kpis',
      kpi({ label: 'Yıllık tahsilat', value: fmt.eur(r.year.revenue), icon: 'trend' }),
      kpi({ label: 'Aralık MRR', value: fmt.eur(M.mrr[11]), sub: `ARR ${fmt.eur(M.arr[11])}`, icon: 'cash', hint: 'Aylık tekrarlayan gelir' }),
      kpi({ label: 'Stripe kesintisi', value: fmt.eur(-r.year.stripe), sub: r.year.revenue ? `Tahsilatın ${fmt.pct(r.year.stripe / r.year.revenue)}` : '—', icon: 'percent' }),
      kpi({ label: 'Satış primi', value: fmt.eur(-r.year.commissionTotal), sub: 'Ekber ve Merve', icon: 'users' })),
    h('div.grid-2',
      card('Aylık tekrarlayan gelir', { icon: 'trend', sub: M.mrr.every((v, i) => Math.abs(v - M.revenue[i]) < 0.5) ? 'MRR ve tahsilat eşit, çizgiler üst üste' : 'Üye değeri ve tahsil edilen', actions: legend([{ name: 'MRR', color: C.line }, { name: 'Tahsilat', color: C.pos, dash: true }]) },
        lineChart({ series: [{ name: 'MRR', color: C.line, values: M.mrr, area: true }, { name: 'Tahsilat', color: C.pos, values: M.revenue, dash: true }], height: 240 })),
      card('Kaynağa göre', { icon: 'users', sub: 'Tahsilat', actions: legend(series) }, barChart({ series, stacked: true, height: 240, totalLabel: 'Toplam' }))),
    card('Gelir tablosu', { icon: 'grid', cls: 'quiet', fold: 'rev', sub: 'Üyeler, tahsilat, Stripe ve prim; ay ay' },
      monthTable('rev', [
        { section: 'Üyeler' },
        { label: 'Ödeme yapan abone', values: M.paidSubs, format: fmt.count, total: 'last', negRed: false },
        { label: 'Ödeme yapan paket doktoru', values: M.paidPkgDoctors, format: fmt.count, total: 'last', negRed: false },
        { label: 'Tahsilat oranı', values: M.coll, format: (v) => fmt.pct(v), total: 'none', posGreen: false },
        { section: 'Gelir' },
        { label: 'MRR', values: M.mrr, total: 'last' },
        { label: 'Gelecek ay eklenecek', values: M.newNextMonth, total: 'last' },
        { label: 'Tahsil edilemeyen', values: M.failed.map((v) => -v) },
        ...plan.sources.map((s, i) => ({ label: s.name, values: M.sources[i].revenue, color: PALETTE[i % PALETTE.length] })),
        { label: 'Toplam tahsilat', values: M.revenue, cls: 'strong' },
        { section: 'Stripe' },
        ...F.perSource.map((s) => ({ label: `Kart ücreti • ${s.name}`, values: s.cardPct.map((v) => -v) })),
        { label: 'İşlem başı ücret', values: F.fixed.map((v) => -v) },
        { label: 'Billing', values: F.billing.map((v) => -v) },
        { label: 'Kur dönüşümü', values: F.conversion.map((v) => -v) },
        { label: 'Stripe toplamı', values: F.stripe.map((v) => -v), cls: 'strong' },
        { section: 'Prim' },
        ...F.perSource.filter((s, i) => plan.sources[i].commission).map((s) => ({ label: `Prim • ${s.name}`, values: s.commission.map((v) => -v) })),
        { label: 'Prim yükü', values: F.extraPayroll.map((v) => -v), hint: 'bordro ek maliyeti' },
        { section: 'Sonuç' },
        { label: 'Katkı payı', values: F.contribution, cls: 'strong total', hint: 'tahsilat − Stripe − prim' },
      ])));
}

/* ---------- automatic financing ----------
   Finds the smallest extra financing that keeps every month-end cash at or above zero, using the
   real engine (no shortcut maths): "spread" adds what each month needs, "once" puts one amount in
   the first short month. Amounts are rounded up to 500 €. */
const ROUND = 500;
const up = (v) => Math.ceil(v / ROUND - 1e-9) * ROUND;
export function neededFinancing(plan, mode) {
  const p = structuredClone(plan);
  const fin = p.financing.map((v) => v || 0);
  /* target: free cash (cash minus the reserve still set aside) never below zero */
  let last;
  const run = () => { p.financing = fin.slice(); last = compute(p).cash; return last.freeCash; };
  let close = run();
  const first = close.findIndex((v) => v < -0.005);
  if (first < 0) return { add: fin.map(() => 0), closing: close, cash: last.closing };
  if (mode === 'once') {
    fin[first] += up(-Math.min(...close.slice(first)));
    for (let i = 0; i < 40 && Math.min(...(close = run()).slice(first)) < -0.005; i++) fin[first] += ROUND;
  } else {
    for (let m = first; m < 12; m++) {
      for (let i = 0; i < 40 && (close = run())[m] < -0.005; i++) fin[m] += up(-close[m]);
    }
    close = run();
  }
  return { add: fin.map((v, m) => v - (plan.financing[m] || 0)), closing: close, cash: last.closing };
}
function autoFinance() {
  const { plan } = store.state;
  let mode = 'spread';
  const out = h('div.af-preview');
  const draw = () => {
    const { add, closing, cash } = neededFinancing(plan, mode);
    const total = sum(add);
    out.replaceChildren(
      h('div.af-months', MONTHS.map((m, i) => h('span', { class: add[i] ? 'on' : 'off' }, h('em', m.slice(0, 3)), h('b', add[i] ? fmt.compact(add[i]) : '–')))),
      h('p.af-total', total ? h('span', 'Eklenecek toplam ', h('b.pos', fmt.eur(total)), '. Böylece en düşük ay sonu kasası ', h('b', fmt.eur(Math.min(...cash))), ', rezerv sonrası serbest nakit en az ', h('b', fmt.eur(Math.min(...closing))), ' olur.')
        : 'Kasa zaten yıl boyunca rezervin üstünde; ek finansman gerekmiyor.'));
    return total;
  };
  const seg = h('div');
  const drawSeg = () => seg.replaceChildren(segmented([{ value: 'spread', label: 'Her ay gerektiği kadar' }, { value: 'once', label: 'Tek seferde' }], mode, (v) => { mode = v; drawSeg(); draw(); }, { key: 'afmode' }));
  drawSeg();
  draw();
  modal({ title: 'Gereken finansmanı hesapla', wide: true,
    body: h('div.af', h('p.muted', 'Sistem kasanın hiçbir ay sonunda eksiye ve ayrılan rezervin altına düşmemesi için gereken en küçük ek finansmanı hesaplar (500 €’ya yuvarlanır). Uygulayınca “Ek finansman” satırına yazılır; istediğin zaman değiştirebilirsin.'), seg, out),
    actions: [{ label: 'Vazgeç' }, { label: 'Ek finansmana yaz', kind: 'btn-primary', onClick: () => {
      const { add } = neededFinancing(plan, mode);
      const ops = add.map((v, m) => (v ? { op: 'set', path: ['financing', m], value: (plan.financing[m] || 0) + v } : null)).filter(Boolean);
      if (!ops.length) return;
      store.change(ops, `Otomatik ek finansman: ${fmt.eur(sum(add))}`);
      toast(`Ek finansman yazıldı: ${fmt.eur(sum(add))}`, 'ok');
    } }] });
}

/* ---------- Nakit akışı ---------- */
export function cashflow() {
  const { plan, result: r } = store.state;
  const c = r.cash;
  const neg = firstNegative(c.closing);
  const lowFree = neg == null ? firstNegative(c.freeCash) : null;
  const withReserve = Math.max(0, ...c.beforeFinancing.map((v, m) => c.reserveLeft[m] - v));
  const hasFin = c.financing.some((v) => v !== 0);
  return page('Nakit Akışı', 'Kasaya ne giriyor, ne çıkıyor, ay sonunda ne kalıyor. Ek finansmanı aşağıdaki tabloya yazabilirsin.', null,
    neg != null ? h('div.fin-cta',
      h('div', h('b', `Kasa ${MONTHS[neg]} ayında eksiye düşüyor.`), h('span', `Ek finansman olmadan en derin açık ${fmt.eur(c.peakNeed)}. Ne kadar ve hangi ayda gerektiğini sistem hesaplasın.`)),
      editable() ? h('button.btn.btn-primary', { type: 'button', onclick: autoFinance }, icon('magic'), 'Gereken finansmanı hesapla') : null)
      : lowFree != null ? h('div.fin-cta',
        h('div', h('b', `Kasa artıda, ama ${MONTHS[lowFree]} ayında ayrılan rezervin altına iniyor.`), h('span', `Rezerv sonrası en düşük serbest nakit ${fmt.eur(Math.min(...c.freeCash))}. Rezervi de karşılayacak tutarı sistem hesaplasın.`)),
        editable() ? h('button.btn.btn-primary', { type: 'button', onclick: autoFinance }, icon('magic'), 'Gereken finansmanı hesapla') : null)
      : note(`Kasa yıl boyunca artıda kalıyor. En düşük ay sonu bakiyesi ${fmt.eur(Math.min(...c.closing))}.`, 'ok'),
    h('div.kpis',
      kpi({ label: 'Ocak başında kasa', value: fmt.eur(r.capital.janCash), icon: 'wallet', sub: `Devreden ${fmt.eur(c.opening[0])}` }),
      kpi({ label: 'Yıl sonunda kasa', value: fmt.eur(c.closing[11]), icon: 'bank' }),
      kpi({ label: 'Gereken finansman', value: fmt.eur(c.peakNeed), sub: withReserve > c.peakNeed + 0.5 ? `En derin açık • rezervle ${fmt.eur(withReserve)}` : 'Ek finansmansız en derin açık', tone: c.peakNeed > 0 ? 'warn' : 'good', icon: 'flag' }),
      kpi({ label: 'Serbest nakit (Aralık)', value: fmt.eur(c.freeCash[11]), sub: `Rezerv sonrası • ${fmt.eur(c.reserveLeft[11])} rezerv`, icon: 'shield' })),
    card('Ay sonu kasa', { icon: 'bank', sub: hasFin ? 'Eksi bölge kırmızı' : 'Eksi bölge kırmızı • Henüz ek finansman girilmedi',
      actions: hasFin ? legend([{ name: 'Kasa', color: C.pos }, { name: 'Ek finansmansız', color: C.warn, dash: true }]) : null },
      lineChart({ series: [{ name: 'Kasa', color: C.line, values: c.closing, area: true },
        ...(hasFin ? [{ name: 'Ek finansmansız', color: C.warn, values: c.beforeFinancing, dash: true }] : [])],
        negative: true, height: 300, markers: [...(neg != null ? [{ index: neg, label: `${MONTHS[neg]} ${fmt.eur(c.closing[neg])}` }] : []), ...(neg !== 11 ? [{ index: 11, label: `Yıl sonu ${fmt.eur(c.closing[11])}`, end: true }] : [])] })),
    card('Giren ve çıkan', { icon: 'scale', sub: 'Aylık nakit', actions: legend([{ name: 'Giren', color: C.revenue }, { name: 'Çıkan', color: C.cost }, { name: 'Net', color: C.net }]) },
      barChart({ series: [{ name: 'Giren', color: C.revenue, values: c.collections.map((v, m) => v + c.vatRefund[m]) },
        { name: 'Çıkan', color: C.cost, values: c.collections.map((v, m) => -(c.stripe[m] + c.commissions[m] + c.operatingPay[m] + c.taxPayments[m])) }], stacked: true,
      totalLabel: 'Net operasyon', totalSigned: true, line: { name: 'Net operasyon', color: C.net, values: c.netOperating }, lineInTip: false, height: 260 })),
    card('Nakit akış tablosu', { icon: 'grid', cls: 'quiet' },
      monthTable('cash', [
        { label: 'Açılış', values: c.opening, total: 'first', cls: 'strong' },
        { label: 'Kalan sermaye girişi', values: c.capitalIn },
        { label: 'Kişisel harcama iadesi', values: c.refundOut.map((v) => -v) },
        { label: 'Kuruluş giderleri', values: c.setupOut.map((v) => -v) },
        { section: 'Operasyon' },
        { label: 'Tahsilat', values: c.collections },
        { label: 'Stripe', values: c.stripe.map((v) => -v) },
        { label: 'Prim', values: c.commissions.map((v) => -v) },
        { label: 'Gider ödemeleri', values: c.operatingPay.map((v) => -v), hint: 'KDV dahil' },
        { label: 'Vergi ödemeleri', values: c.taxPayments.map((v) => -v) },
        { label: 'KDV iadesi', values: c.vatRefund },
        { label: 'Net operasyon', values: c.netOperating, cls: 'strong' },
        { section: 'Finansman' },
        { label: 'Ek finansman', values: plan.financing.map((v) => v || 0), hint: 'ortak katkısı, kredi',
          edit: { kind: 'eur', path: (m) => ['financing', m], what: (m, v) => `${MONTHS[m]} ek finansman: ${fmt.eur(v)}` } },
        { label: 'Ay sonu kasa', values: c.closing, total: 'last', cls: 'strong total' },
        { label: 'Ayrılan rezerv', values: c.reserveLeft, total: 'last', hint: 'kasadan ayrı tutulur', posGreen: false },
        { label: 'Serbest nakit', values: c.freeCash, total: 'last', cls: 'strong' },
        { label: 'Ay içi en derin açık', values: c.gapIntraMonth.map((v) => (v ? -v : 0)), total: -Math.max(0, ...c.gapIntraMonth), hint: 'ödemeler tahsilattan önce' },
      ])));
}

/* ---------- Kâr ve zarar ---------- */
export function pnl() {
  const { result: r } = store.state;
  const p = r.pnl, F = r.fees;
  const cost = totalCost(r);
  return page('Kâr ve Zarar', 'Gelir eksi tüm giderler. Vergi karşılığı Aralık ayında yıllık olarak ayrılır.', null,
    h('div.kpis',
      kpi({ label: 'Gelir', value: fmt.eur(r.year.revenue), icon: 'trend' }),
      kpi({ label: 'Toplam gider', value: fmt.eur(-sum(cost)), icon: 'receipt' }),
      kpi({ label: 'Vergi öncesi', value: fmt.eur(r.year.pretax),  icon: 'scale' }),
      kpi({ label: 'Net kâr / zarar', value: fmt.eur(r.year.net), sub: r.year.margin == null ? '' : `Marj ${fmt.pct(r.year.margin)}`, icon: 'target' })),
    card('Birikimli net sonuç', { icon: 'trend', sub: 'Yıl başından bu yana toplam kâr veya zarar' },
      lineChart({ series: [{ name: 'Birikimli net', color: C.net, values: r.breakeven.cumNet, area: true }], negative: true, height: 260,
        markers: [{ index: 11, label: `Yıl sonu ${fmt.eur(r.breakeven.cumNet[11])}` }] })),
    card('Kâr ve zarar tablosu', { icon: 'grid', cls: 'quiet', fold: 'pnl', sub: 'Gelirden net sonuca, ay ay' },
      monthTable('pnl', [
        { label: 'Gelir', values: r.members.revenue, cls: 'strong' },
        { label: 'İşletme giderleri', values: p.opex.map((v) => -v) },
        { label: 'İndirilemeyen KDV', values: p.nonDeductibleVat.map((v) => -v) },
        { label: 'Gerçekleşen ek gider', values: p.actualExtra.map((v) => -v) },
        { label: 'Amortisman', values: p.depreciation.map((v) => -v) },
        { label: 'Stripe', values: F.stripe.map((v) => -v) },
        { label: 'Prim', values: F.commissionTotal.map((v) => -v) },
        { label: 'Vergi öncesi', values: p.pretax, cls: 'strong' },
        { label: 'Vergi karşılığı', values: p.taxProvision.map((v) => -v) },
        { label: 'Net kâr / zarar', values: p.net, cls: 'strong total' },
        { label: 'Net marj', values: p.margin, format: (v) => (v == null ? '—' : fmt.pct(v)), total: r.year.margin ?? 'none', negRed: true, cls: 'mt-pct' },
        { section: 'Bütçe' },
        { label: 'Net bütçe', values: p.netBudget, hint: 'KDV hariç, rezerv dahil', posGreen: false },
        { label: 'Bilinen KDV', values: p.knownVat, posGreen: false },
        { label: 'Brüt bütçe', values: p.grossBudget, cls: 'strong', posGreen: false },
      ])));
}

/* ---------- Vergi ve KDV ---------- */
export function taxes() {
  const { plan, result: r } = store.state;
  const t = r.tax, P = plan.params;
  return page('Vergi ve KDV', 'Almanya kurumlar vergisi, dayanışma payı, ticari kazanç vergisi ve KDV takibi. Ödemeleri ve iadeleri buraya yaz.', null,
    h('div.kpis',
      kpi({ label: 'Vergi karşılığı', value: fmt.eur(-sum(t.taxProvision)), sub: 'Aralıkta yıllık', icon: 'percent' }),
      kpi({ label: 'Ödenecek vergi (yıl sonu)', value: fmt.eur(-t.taxDue[11]), icon: 'receipt' }),
      kpi({ label: 'Ödenen KDV', value: fmt.eur(-sum(t.vatPaid)), icon: 'cash' }),
      kpi({ label: 'Alınacak KDV (yıl sonu)', value: fmt.eur(t.vatRemaining[11]), sub: 'İndirilebilir KDV − iade', icon: 'wallet' })),
    card('Oranlar', { icon: 'tune', sub: 'Değiştirmek için Ayarlar', actions: h('a.link', { href: '#/ayarlar' }, 'Ayarlar', icon('chevron')) },
      facts([
        { label: 'Kurumlar vergisi', value: fmt.pct(P.corpTax, 2) },
        { label: 'Dayanışma payı', value: fmt.pct(P.solidarity, 2), hint: 'kurumlar vergisi üzerinden' },
        { label: 'Ticari kazanç', value: `${fmt.pct(P.tradeBase, 2)} × ${fmt.pct(P.tradeMultiplier, 0)}` },
        { label: 'Almanya KDV', value: fmt.pct(P.deVat) }, { label: 'Türkiye KDV', value: fmt.pct(P.trVat) },
        { label: 'Devreden zarar', value: fmt.eur(P.lossCarryforward) },
      ])),
    card('Vergi', { icon: 'grid', cls: 'quiet', fold: 'tax', sub: 'Kurumlar, dayanışma ve ticaret vergisi; ay ay' },
      monthTable('tax', [
        { label: 'Vergi öncesi sonuç', values: t.pretax },
        { label: 'Matrah', values: t.base, hint: 'Aralıkta' },
        { label: 'Kurumlar vergisi', values: t.corpTax },
        { label: 'Dayanışma payı', values: t.solidarity },
        { label: 'Ticari kazanç vergisi', values: t.tradeTax },
        { label: 'Vergi karşılığı', values: t.taxProvision, cls: 'strong' },
        { label: 'Vergi ödemesi', values: t.taxPayments, edit: { kind: 'eur', min: 0, path: (m) => ['taxes', 'payments', m], what: (m, v) => `${MONTHS[m]} vergi ödemesi: ${fmt.eur(v)}` } },
        { label: 'Ödenecek vergi', values: t.taxDue, total: 'last', cls: 'strong total' },
      ])),
    card('KDV', { icon: 'grid', cls: 'quiet', fold: 'vat', sub: 'İade tutarları nakit akışına girer' },
      monthTable('vat', [
        { label: 'Ödenen KDV', values: t.vatPaid.map((v) => -v) },
        { label: 'İndirilebilir KDV', values: t.vatDeductible, posGreen: false },
        { label: 'Almanya KDV iadesi', values: t.deVatRefund, edit: { kind: 'eur', min: 0, path: (m) => ['taxes', 'deVatRefund', m], what: (m, v) => `${MONTHS[m]} Almanya KDV iadesi: ${fmt.eur(v)}` } },
        { label: 'Türkiye KDV iadesi', values: t.trVatRefund, edit: { kind: 'eur', min: 0, path: (m) => ['taxes', 'trVatRefund', m], what: (m, v) => `${MONTHS[m]} Türkiye KDV iadesi: ${fmt.eur(v)}` } },
        { label: 'Alınacak KDV', values: t.vatRemaining, total: 'last', cls: 'strong total' },
      ])),
    Math.min(...t.vatRemaining) < -0.005 ? note('İade toplamı, indirilebilir KDV’yi aşıyor. Girilen iade tutarlarını kontrol et.', 'warn') : null);
}
