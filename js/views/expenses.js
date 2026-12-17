import { h, icon, card, kpi, numField, textField, select, toggle, segmented, confirmBox, badge } from '../ui.js?v=30';
import * as fmt from '../fmt.js?v=30';
import * as store from '../store.js?v=30';
import { MONTHS } from '../model.js?v=30';
import { barChart, donut, legend, PALETTE } from '../charts.js?v=30';
import { page, monthTable, note, sum, editable, monthOptions } from './common.js?v=30';

const open = new Set();
const filter = { est: false };
const PAY = [{ value: 'monthly', label: 'Her ay, 12 eşit' }, { value: 'quarterly', label: '3 ayda bir' }, { value: 'annual', label: 'Yılda bir, tek ödeme' }];
const VAT = [{ value: '', label: 'KDV yok' }, { value: 'de', label: 'Almanya KDV' }, { value: 'tr', label: 'Türkiye KDV' }];

function itemCard(g, gi, it, ri) {
  const can = editable();
  const base = ['groups', '#' + g.id, 'items', '#' + it.id];
  const P = store.state.plan.params;
  const what = (t) => `${g.short || g.name} • ${it.name}: ${t}`;
  const isOpen = open.has(it.id);
  const pay = it.pay || { type: 'monthly', month: 1 };
  const vatLabel = it.vat === 'de' ? `Almanya KDV ${fmt.pct(P.deVat)}` : it.vat === 'tr' ? `Türkiye KDV ${fmt.pct(P.trVat)}` : null;
  const perMonth = ri.annualEur / 12;
  const dynamic = it.kind === 'transfer' && Number(P.dynamicTransfer) === 1;

  const head = h('div.item-main',
    h('div.item-name', can ? textField({ value: it.name, key: `in:${it.id}`, label: 'Kalem adı', onCommit: (v) => store.set([...base, 'name'], v || 'Adsız kalem', `${g.short || g.name}: “${it.name}” adı “${v}” oldu`) }) : h('b', it.name),
      h('div.item-tags', it.estimate ? badge('Teyit bekliyor', 'warn') : null, vatLabel ? badge(vatLabel, 'info') : null,
        it.advance ? badge(`Avans ${fmt.eur(store.state.result.expenses.rentAdvance)} düşülür`, '') : null, dynamic ? badge('Dinamik hesap', 'info') : null)),
    h('div.item-amount',
      h('label.lbl', 'Yıllık toplam'),
      h('div.amount-row',
        numField({ value: it.annual, kind: 'num', key: `ia:${it.id}`, disabled: !can || dynamic, min: 0, label: `${it.name} yıllık tutar`,
          onCommit: (v) => store.set([...base, 'annual'], v, what(`yıllık ${it.currency === 'TRY' ? fmt.tl(v) : fmt.eur(v)}`)) }),
        select({ value: it.currency, key: `ic:${it.id}`, disabled: !can, label: 'Para birimi', cls: 'sel-cur',
          options: [{ value: 'EUR', label: '€ EUR' }, { value: 'TRY', label: '₺ TL' }], onChange: (v) => store.set([...base, 'currency'], v, what(`para birimi ${v === 'TRY' ? 'TL' : 'avro'}`)) })),
      h('span.sub', it.currency === 'TRY' ? `${fmt.eur(ri.annualEur)} • ` : '',
        pay.type === 'monthly' ? `Aylık ödeme ${fmt.eur(perMonth)}` : `Aylık ortalama ${fmt.eur(perMonth)} • `,
        pay.type === 'annual' ? h('span.pay-when', icon('calendar'), `${MONTHS[(pay.month || 1) - 1]} ayında tek ödeme`)
          : pay.type === 'quarterly' ? h('span.pay-when', icon('calendar'), `3 ayda bir ${fmt.eur(ri.annualEur / 4)}`) : null)),
    h('div.item-pay',
      h('label.lbl', 'Ödeme sıklığı'),
      h('div.amount-row',
        select({ value: pay.type, key: `ip:${it.id}`, disabled: !can, label: 'Ödeme sıklığı', options: PAY,
          onChange: (v) => store.set([...base, 'pay'], { type: v, month: pay.month || 1 }, what(`ödeme ${PAY.find((p) => p.value === v).label.toLowerCase()}`)) }),
        pay.type !== 'monthly' ? select({ value: pay.month || 1, key: `im:${it.id}`, disabled: !can, label: pay.type === 'quarterly' ? 'İlk ödeme ayı' : 'Ödeme ayı', options: monthOptions,
          onChange: (v) => store.set([...base, 'pay'], { type: pay.type, month: Number(v) }, what(`ödeme ayı ${MONTHS[v - 1]}`)) }) : null),
      null),
    h('div.item-actions',
      h('button.icon-btn', { type: 'button', 'aria-expanded': isOpen ? 'true' : 'false', title: 'Aylık ayrıntı', 'aria-label': 'Aylık ayrıntı',
        onclick: () => { if (isOpen) open.delete(it.id); else open.add(it.id); rerender(); } }, icon('down', isOpen ? 'flip' : ''))));

  let detail = null;
  if (isOpen) {
    const overrides = it.months || null;
    detail = h('div.item-detail',
      h('div.detail-grid',
        h('div', h('label.lbl', 'KDV'), select({ value: it.vat || '', key: `iv:${it.id}`, disabled: !can, label: 'KDV', options: VAT,
          onChange: (v) => store.set([...base, 'vat'], v || null, what(VAT.find((x) => x.value === v).label)) })),
        h('div.tog', h('label.lbl', 'Tahmini tutar'), toggle({ value: !!it.estimate, key: `ie:${it.id}`, disabled: !can, label: 'Tahmini tutar',
          onChange: (v) => store.set([...base, 'estimate'], v, what(v ? 'teyit bekliyor' : 'teyit edildi')) })),
        h('div.tog', h('label.lbl', 'Saha gideri', h('em', 'başabaş hesabına girer')), toggle({ value: !!it.field, key: `if:${it.id}`, disabled: !can, label: 'Saha gideri',
          onChange: (v) => store.set([...base, 'field'], v, what(v ? 'saha gideri' : 'saha gideri değil')) })),
        h('div.grow', h('label.lbl', 'Not'), textField({ value: it.note, key: `inote:${it.id}`, disabled: !can, placeholder: 'Kısa not', label: 'Not',
          onCommit: (v) => store.set([...base, 'note'], v, what('not güncellendi')) })),
        can ? h('div.del', h('label.lbl', 'Kalem'), h('button.btn.btn-sm.btn-danger', { type: 'button', onclick: async () => {
          if (await confirmBox('Kalem silinsin mi?', `“${it.name}” (${fmt.eur(ri.annualEur)} / yıl) plandan çıkarılacak. Değişiklik geçmişinde kaydı kalır.`)) {
            open.delete(it.id);
            store.change({ op: 'remove', path: ['groups', '#' + g.id, 'items'], id: it.id }, `${g.short || g.name}: “${it.name}” silindi`);
          }
        } }, icon('delete'), 'Sil')) : null),
      dynamic ? note('Dinamik transfer açık: bu kalem her ay Türkiye ödemeleri ve prim üzerinden hesaplanır. Ayarlar › Banka bölümünden kapatılabilir.') : null,
      monthTable('it:' + it.id, [
        { label: 'Aylık gider', hint: 'boş = eşit dağılım', values: ri.period,
          edit: dynamic ? null : { kind: 'eur', min: 0, placeholder: () => fmt.field(perMonth, 2),
            // the first override writes the whole 12-month list
            commit: (m, v) => {
              const t = what(`${MONTHS[m]} ${v == null ? 'eşit dağılıma döndü' : fmt.eur(v)}`);
              if (overrides) store.set([...base, 'months', m], v, t);
              else { const list = new Array(12).fill(null); list[m] = v; store.set([...base, 'months'], list, t); }
            } } },
        { label: 'Ödenen nakit', values: ri.cash },
        it.vat ? { label: 'Ödenen KDV', values: ri.vatCash } : null,
      ], { neutral: true }));
  }
  return h('article.item', { class: isOpen ? 'open' : '' }, head, detail);
}

function groupView(gi) {
  const { plan, result: r } = store.state;
  const g = plan.groups[gi], rg = r.expenses.groups[gi];
  const can = editable();
  const ests = g.items.filter((i) => i.estimate).length;
  const flat = Math.max(...rg.cash) - Math.min(...rg.cash) < 1;
  const onlyEst = filter.est && ests > 0;
  return h('div.stack',
    h('div.kpis.kpis-sm',
      kpi({ label: 'Yıllık gider', value: fmt.eur(sum(rg.period)), sub: `Ayda ortalama ${fmt.eur(sum(rg.period) / 12)}`, tone: 'none', icon: 'receipt' }),
      kpi({ label: 'Ödenen KDV', value: fmt.eur(sum(rg.vatCash)), sub: 'Nakitten çıkan', tone: 'none', icon: 'percent' }),
      kpi({ label: 'Kalem', value: fmt.count(g.items.length), sub: ests ? `${ests} tanesi teyit bekliyor` : 'Hepsi teyitli', icon: 'cards' }),
      kpi({ label: 'En yüksek ödeme ayı', value: flat ? 'Her ay eşit' : MONTHS[rg.cash.indexOf(Math.max(...rg.cash))], sub: `${fmt.eur(Math.max(...rg.cash))}${flat ? ' / ay' : ''}`, icon: 'calendar' })),
    card(`${g.name} • aylık ödeme`, { icon: 'calendar', sub: 'Bankadan çıkan nakit, KDV dahil' },
      barChart({ series: [{ name: g.short || g.name, color: PALETTE[gi % PALETTE.length], values: rg.cash }], height: 200 })),
    h('section.items',
      h('header.items-bar',
        h('div.items-title', h('h2', 'Kalemler'), h('span', `${fmt.count(g.items.length)} kalem`)),
        ests ? segmented([{ value: 'all', label: 'Tümü' }, { value: 'est', label: `Teyit bekleyen (${ests})` }], onlyEst ? 'est' : 'all',
          (v) => { filter.est = v === 'est'; rerender(); }, { key: 'expfilter', small: true }) : null,
        can ? h('button.btn.btn-primary.btn-sm', { type: 'button', onclick: () => {
          const id = store.uid(g.id);
          open.add(id);
          filter.est = false;
          store.change({ op: 'insert', path: ['groups', '#' + g.id, 'items'], value: { id, name: 'Yeni kalem', annual: 0, currency: 'EUR', pay: { type: 'monthly', month: 1 }, vat: null, estimate: false, note: '' } },
            `${g.short || g.name}: yeni kalem eklendi`);
          setTimeout(() => { const el = document.querySelector(`[data-k="in:${id}"]`); if (el) { el.focus(); el.select(); } }, 60);
        } }, icon('add'), 'Kalem ekle') : null),
      h('div.items-head', { 'aria-hidden': 'true' }, h('span', 'Kalem'), h('span', 'Yıllık toplam'), h('span', 'Ödeme sıklığı'), h('span')),
      g.items.map((it, k) => (!onlyEst || it.estimate ? itemCard(g, gi, it, rg.items[k]) : null))));
}

function summaryView() {
  const { plan, result: r } = store.state;
  const G = r.expenses.groups;
  const series = G.map((g, i) => ({ name: g.short || g.name, color: PALETTE[i % PALETTE.length], values: g.period }));
  const items = G.map((g, i) => ({ name: g.short || g.name, value: sum(g.period), color: PALETTE[i % PALETTE.length] }));
  const top = G.flatMap((g, gi) => g.items.map((it) => ({ ...it, group: g.short || g.name, gid: plan.groups[gi].id, total: sum(it.period), color: PALETTE[gi % PALETTE.length] })))
    .sort((a, b) => b.total - a.total).slice(0, 6);
  const can = editable();
  return h('div.stack',
    h('div.kpis.kpis-sm',
      kpi({ label: 'Net bütçe', value: fmt.eur(r.year.netBudget), sub: `Rezerv ${fmt.eur(plan.reserve.annual)} dahil, KDV hariç`, tone: 'none', icon: 'receipt' }),
      kpi({ label: 'Bilinen KDV', value: fmt.eur(r.year.knownVat), sub: 'Faturalarda görünen', tone: 'none', icon: 'percent' }),
      kpi({ label: 'Brüt bütçe', value: fmt.eur(r.year.grossBudget), sub: `Ayda ${fmt.eur(r.year.grossBudget / 12)}`, tone: 'none', icon: 'wallet' }),
      kpi({ label: 'Teyit bekleyen', value: fmt.count(plan.groups.flatMap((g) => g.items).filter((i) => i.estimate).length) + ' kalem', sub: 'Tutarı tahmini olanlar', tone: 'warn', icon: 'warning' })),
    h('div.grid-2',
      card('Aylık gider', { icon: 'receipt', sub: 'Gruplara göre, KDV hariç', cls: 'span-2', actions: legend(series) },
        barChart({ series, stacked: true, height: 270, totalLabel: 'Toplam gider' })),
      card('Gruplar', { icon: 'cards', sub: 'Yıllık toplam' },
        h('div.donut-row', donut({ items, size: 184, sub: 'Yıllık gider' }),
          h('ul.donut-legend', items.map((g, i) => h('li', h('a', { href: '#/giderler/' + plan.groups[i].id }, h('i', { style: { background: g.color } }), h('span', g.name), h('b', fmt.eur(g.value)))))))),
      card('En büyük kalemler', { icon: 'trend', sub: 'Yıllık' },
        h('ol.top-list', top.map((t) => h('li', h('a', { href: '#/giderler/' + t.gid, style: { '--c': t.color, '--w': (top[0].total ? (t.total / top[0].total) * 100 : 0) + '%' } },
          h('span', t.name, h('em', t.group)), h('b', fmt.eur(t.total)), h('i.top-bar'))))))),
    card('Rezerv, gerçekleşen ek gider ve amortisman', { icon: 'shield', sub: 'Rezerv bütçeye girer; gerçekleşen ek gider rezervden düşer' },
      h('div.inline-field', h('span', 'Yıllık beklenmeyen gider rezervi'),
        numField({ value: plan.reserve.annual, kind: 'eur', key: 'reserve', disabled: !can, min: 0, label: 'Rezerv',
          onCommit: (v) => store.set(['reserve', 'annual'], v, `Rezerv: ${fmt.eur(v)}`) })),
      monthTable('reserve', [
        { label: 'Gerçekleşen ek gider', values: plan.reserve.actual.map((v) => v || 0),
          edit: { kind: 'eur', min: 0, path: (m) => ['reserve', 'actual', m], what: (m, v) => `${MONTHS[m]} gerçekleşen ek gider: ${fmt.eur(v)}` } },
        { label: 'Kalan rezerv', values: r.cash.reserveLeft, total: 'last' },
        { label: 'Amortisman', values: plan.depreciation.map((v) => v || 0),
          edit: { kind: 'eur', min: 0, path: (m) => ['depreciation', m], what: (m, v) => `${MONTHS[m]} amortisman: ${fmt.eur(v)}` } },
      ], { neutral: true })),
    card('Tüm giderler ay ay', { icon: 'grid', cls: 'quiet', fold: 'exp-all', sub: 'Gruplar, rezerv ve KDV; 12 ay tek tabloda' },
      monthTable('exp-all', [
        ...G.map((g, i) => ({ label: g.short || g.name, values: g.period, color: PALETTE[i % PALETTE.length] })),
        { label: 'Rezerv', values: r.pnl.reserveMonthly },
        { label: 'Net bütçe', values: r.pnl.netBudget, cls: 'strong' },
        { label: 'Bilinen KDV', values: r.pnl.knownVat },
        { label: 'Brüt bütçe', values: r.pnl.grossBudget, cls: 'strong total' },
      ], { neutral: true })));
}

let rerender = () => {};
export function expenses(ctx, sub) {
  rerender = ctx.rerender;
  const { plan } = store.state;
  const gi = plan.groups.findIndex((g) => g.id === sub);
  const tabs = [{ value: 'tum', label: 'Özet' }, ...plan.groups.map((g) => ({ value: g.id, label: g.short || g.name }))];
  return page('Giderler', 'Almanya, Türkiye, teknoloji, personel, reklam ve diğer giderler. Tutarı yaz, gerisi otomatik.',
    null,
    h('div.tabs-wrap', { 'data-scroll': 'exp-tabs' }, segmented(tabs, gi < 0 ? 'tum' : sub, (v) => { location.hash = v === 'tum' ? '#/giderler' : '#/giderler/' + v; }, { key: 'exptab' })),
    gi < 0 ? summaryView() : groupView(gi));
}
