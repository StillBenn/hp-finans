import { h, icon, card, kpi, numField, textField, select, toggle, confirmBox } from '../ui.js?v=28';
import * as fmt from '../fmt.js?v=28';
import * as store from '../store.js?v=28';
import { MONTHS } from '../model.js?v=28';
import { lineChart, legend, C } from '../charts.js?v=28';
import { page, note, sum, editable, facts, monthOptions } from './common.js?v=28';

/* ---------- a small editable list (ledger, bank costs …) ---------- */
export function listEditor({ key, path, rows, columns, newRow, title, total = 'eur' }) {
  const can = editable();
  const cell = (row, c) => {
    const p = [...path, '#' + row.id, c.key];
    const what = (v) => `${title}: “${row[columns[0].key] || row.name || row.company || ''}” ${c.label.toLowerCase()} → ${c.type === 'eur' ? fmt.eur(v) : c.type === 'toggle' ? (v ? 'evet' : 'hayır') : v}`;
    if (!can) return c.type === 'eur' ? fmt.eur(row[c.key]) : c.type === 'toggle' ? (row[c.key] ? 'Evet' : '') : c.type === 'select' ? (c.options.find((o) => o.value === row[c.key]) || {}).label || row[c.key] : row[c.key] || '';
    if (c.type === 'eur') return numField({ value: row[c.key] || 0, kind: 'eur', key: `${key}:${row.id}:${c.key}`, compact: true, label: c.label, onCommit: (v) => store.set(p, v, what(v)) });
    if (c.type === 'toggle') return toggle({ value: !!row[c.key], key: `${key}:${row.id}:${c.key}`, label: c.label, onChange: (v) => store.set(p, v, what(v)) });
    if (c.type === 'select') return select({ value: row[c.key], options: c.options, key: `${key}:${row.id}:${c.key}`, label: c.label, onChange: (v) => store.set(p, v, what(v)) });
    return textField({ value: row[c.key], key: `${key}:${row.id}:${c.key}`, label: c.label, placeholder: c.placeholder, onCommit: (v) => store.set(p, v, what(v)) });
  };
  const tot = sum(rows.map((r) => Number(r.eur) || 0));
  return h('div.list-ed',
    h('div.mt-wrap', { 'data-scroll': key },
      h('table.lt', h('thead', h('tr', columns.map((c) => h('th', { class: c.type === 'eur' ? 'r' : '', style: c.width ? { width: c.width } : null }, c.label)), can ? h('th', { style: { width: '44px' } }, '') : null)),
        h('tbody', rows.length ? rows.map((row) => h('tr', columns.map((c) => h('td', { class: c.type === 'eur' ? 'r' : '' }, cell(row, c))),
          can ? h('td', h('button.icon-btn.danger', { type: 'button', 'aria-label': 'Satırı sil', title: 'Satırı sil', onclick: async () => {
            if (await confirmBox('Satır silinsin mi?', `“${row[columns[0].key] || row.name || ''}” ${fmt.eur(row.eur)} silinecek.`)) store.change({ op: 'remove', path, id: row.id }, `${title}: satır silindi (${row.company || row.name || ''} ${fmt.eur(row.eur)})`);
          } }, icon('delete'))) : null))
          : h('tr', h('td.muted', { colspan: columns.length + 1 }, 'Henüz kayıt yok.'))),
        total ? h('tfoot', h('tr', h('th', { colspan: columns.length - 1 }, 'Toplam'), h('th.r', fmt.eur(tot)), can ? h('th') : null)) : null)),
    can ? h('button.btn.btn-ghost.add-row', { type: 'button', onclick: () => {
      const row = newRow();
      store.change({ op: 'insert', path, value: row }, `${title}: yeni satır eklendi`);
      setTimeout(() => { const el = document.querySelector(`[data-k="${key}:${row.id}:${columns[0].key}"]`); if (el) el.focus(); }, 60);
    } }, icon('add'), 'Satır ekle') : null);
}

/* ---------- Başabaş ve senaryolar ---------- */
const kindLabel = { doctor: 'Bireysel doktor', hospital: 'Hastane', clinic: 'Klinik', package: 'Paket' };

export function breakeven() {
  const { plan, result: r } = store.state;
  const B = r.breakeven, can = editable();
  const budget = r.year.netBudget / 12;
  const units = B.units.map((u) => h('div.unit',
    h('div.unit-head', h('b', u.kind === 'package' ? `${fmt.count(u.qty)} doktorlu paket` : kindLabel[u.kind]),
      u.kind === 'package' && can ? numField({ value: u.qty, kind: 'int', integer: true, min: 1, key: `uq:${u.id}`, compact: true, label: 'Paketteki doktor',
        onCommit: (v) => store.set(['breakeven', 'units', '#' + u.id, 'qty'], v, `Başabaş: paket ${u.qty} → ${v} doktor`) }) : null),
    h('div.unit-big', u.monthly == null ? '—' : fmt.count(u.monthly), h('span', ' / ay')),
    h('p.unit-sub', u.yearly == null ? 'Ödeme yapan sayı' : `Ödeme yapan sayı • yıl boyunca ${fmt.count(u.yearly)}`),
    h('div.unit-net', h('span', 'Üye başı katkı'), h('b', { class: u.contribution > 0 ? 'pos' : u.contribution < 0 ? 'neg' : '' }, fmt.eur(u.contribution, { exact: true }))),
    h('details.unit-more', h('summary', 'Hesabı gör', icon('down')), facts([
      { label: 'Aylık ücret', value: fmt.eur(u.price) },
      { label: 'Stripe', value: fmt.eur(-u.stripe, { exact: true }) },
      { label: 'Prim', value: fmt.eur(-u.commission, { exact: true }) },
      { label: 'Katkı', value: fmt.eur(u.contribution, { exact: true }), cls: 'strong' },
      { label: 'Yıl boyunca gereken', value: u.yearly == null ? '—' : fmt.count(u.yearly) },
    ]))));
  const threshold = new Array(12).fill(B.threshold);
  return page('Başabaş ve Senaryolar', 'Kaç üyeyle giderleri karşılarız, yatırım ne zaman geri döner, farklı üye sayılarında ay sonu ne olur.', null,
    h('div.kpis',
      kpi({ label: 'Aylık ortalama bütçe', value: fmt.eur(budget), icon: 'receipt', sub: 'Net, KDV hariç', tone: 'none' }),
      kpi({ label: 'Saha giderleri için', value: B.fieldDoctors == null ? '—' : fmt.count(B.fieldDoctors) + ' doktor', icon: 'doctor', sub: `Yıllık saha gideri ${fmt.eur(B.fieldYear)}` }),
      kpi({ label: 'Yatırımın geri dönüşü (kâr)', value: B.paybackNet == null ? '2027 içinde yok' : MONTHS[B.paybackNet], icon: 'target', tone: B.paybackNet == null ? 'warn' : 'good' }),
      kpi({ label: 'Yatırımın geri dönüşü (nakit)', value: B.paybackCash == null ? '2027 içinde yok' : MONTHS[B.paybackCash], icon: 'cash', tone: B.paybackCash == null ? 'warn' : 'good' })),
    h('div.units', units),
    card('Geri dönüş', { icon: 'trend', sub: `Hedef: kuruluş bütçesi ${fmt.eur(B.threshold)}`, actions: legend([{ name: 'Birikimli net', color: C.net }, { name: 'Birikimli nakit', color: C.line }, { name: 'Kuruluş bütçesi', color: C.warn, dash: true }]) },
      lineChart({ series: [{ name: 'Birikimli net', color: C.net, values: B.cumNet }, { name: 'Birikimli nakit', color: C.line, values: B.cumOperatingCash },
        { name: 'Kuruluş bütçesi', color: C.warn, values: threshold, dash: true }], height: 260 })),
    card('Senaryolar', { icon: 'bolt', sub: 'Tüm üyelerin bir ay boyunca ödeme yaptığı sabit bir ay. Sayıları değiştir, sonuç anında hesaplanır.' },
      scenarioTable(plan, r)));
}

function scenarioTable(plan, r) {
  const can = editable();
  const cols = [['doctor', 'Doktor'], ['hospital', 'Hastane'], ['clinic', 'Klinik'], ['packages', 'Paket'], ['perPackage', 'Doktor / paket']];
  const rows = r.scenarios.map((sc) => {
    const p = (k) => ['scenarios', '#' + sc.id, k];
    const what = (k, v) => `Senaryo “${sc.name}”: ${k} ${v}`;
    return h('tr', { class: sc.gap >= 0 ? 'ok' : '' },
      h('td', can ? textField({ value: sc.name, key: `sn:${sc.id}`, label: 'Senaryo adı', onCommit: (v) => store.set(p('name'), v || 'Senaryo', `Senaryo adı: ${v}`) }) : sc.name),
      cols.map(([k, l]) => h('td.r', can ? numField({ value: sc[k], kind: 'int', integer: true, min: 0, compact: true, key: `s:${sc.id}:${k}`, label: l, onCommit: (v) => store.set(p(k), v, what(l.toLowerCase(), v)) }) : fmt.count(sc[k]))),
      h('td.r', can ? numField({ value: sc.commissionShare, kind: 'pct', min: 0, max: 1, compact: true, key: `s:${sc.id}:cs`, label: 'Primli pay', onCommit: (v) => store.set(p('commissionShare'), v, what('primli pay', fmt.pct(v))) }) : fmt.pct(sc.commissionShare)),
      h('td.r.res', fmt.eur(sc.revenue)), h('td.r.res', fmt.eur(sc.contribution)),
      h('td.r.res', h('span.gap-pill', { class: sc.gap < 0 ? 'neg' : 'pos' }, fmt.eur(sc.gap, { sign: true }))),
      can ? h('td', h('button.icon-btn.danger', { type: 'button', 'aria-label': 'Senaryoyu sil', title: 'Senaryoyu sil', onclick: async () => {
        if (await confirmBox('Senaryo silinsin mi?', `“${sc.name}” silinecek.`)) store.change({ op: 'remove', path: ['scenarios'], id: sc.id }, `Senaryo “${sc.name}” silindi`);
      } }, icon('delete'))) : null);
  });
  return h('div.list-ed',
    h('div.mt-wrap', { 'data-scroll': 'scen' }, h('table.lt.scen',
      h('thead', h('tr', h('th', 'Senaryo'), cols.map(([, l]) => h('th.r', l)), h('th.r', 'Primli pay'), h('th.r.res', 'Tahsilat'), h('th.r.res', 'Katkı'), h('th.r.res', 'Bütçe farkı'), can ? h('th') : null)),
      h('tbody', rows))),
    can ? h('button.btn.btn-ghost.add-row', { type: 'button', onclick: () => {
      const id = store.uid('sc');
      store.change({ op: 'insert', path: ['scenarios'], value: { id, name: `Senaryo ${plan.scenarios.length + 1}`, doctor: 100, hospital: 0, clinic: 0, packages: 0, perPackage: 10, commissionShare: 1 } }, 'Yeni senaryo eklendi');
    } }, icon('add'), 'Senaryo ekle') : null);
}

/* ---------- Sermaye ve geçmiş yatırımlar ---------- */
export function capital() {
  const { plan, result: r } = store.state;
  const K = r.capital, C0 = plan.capital, H = plan.history, can = editable();
  const capField = (k, label) => h('div.field', h('label.lbl', label), numField({ value: C0[k], kind: 'eur', key: 'cap:' + k, disabled: !can, min: 0, label,
    onCommit: (v) => store.set(['capital', k], v, `Sermaye • ${label}: ${fmt.eur(v)}`) }));
  const monthField = (k, label) => h('div.field', h('label.lbl', label), select({ value: C0[k], options: monthOptions, key: 'cap:' + k, disabled: !can, label,
    onChange: (v) => store.set(['capital', k], Number(v), `Sermaye • ${label}: ${MONTHS[v - 1]}`) }));
  return page('Sermaye ve Geçmiş Yatırımlar', 'Taahhüt edilen sermaye, yatırılan para, kurucuların kişisel harcamaları ve Ocak ayına devreden kasa.', null,
    h('div.kpis',
      kpi({ label: 'Ocak başında kasa', value: fmt.eur(K.janCash), icon: 'wallet' }),
      kpi({ label: 'Kuruluş bütçesi', value: fmt.eur(K.foundingBudget), sub: 'Geri dönüş hedefi', icon: 'target', tone: 'none' }),
      kpi({ label: 'Kişisel harcamalar', value: fmt.eur(K.personalTotal), sub: `İade ${fmt.eur(K.refund)}`, icon: 'person', tone: 'none' }),
      kpi({ label: 'Kalan sermaye', value: fmt.eur(K.remaining), sub: `${MONTHS[C0.remainingMonth - 1]} ayında girer`, icon: 'bank' })),
    h('div.grid-2',
      card('Sermaye', { icon: 'bank' },
        h('div.form-grid', capField('commitment', 'Taahhüt edilen sermaye'), capField('paidIn', 'Yatırılan sermaye'),
          monthField('remainingMonth', 'Kalan sermayenin geleceği ay'), monthField('refundMonth', 'Kişisel iadenin ödeneceği ay'), monthField('setupMonth', 'Kuruluş giderlerinin ödeneceği ay')),
        C0.paidInNote ? h('p.hint', icon('info'), C0.paidInNote) : null,
        C0.refundNote ? note(C0.refundNote, 'warn') : null),
      card('Ocak kasası nasıl oluşuyor?', { icon: 'wallet' },
        facts([
          { label: 'Yatırılan sermaye', value: fmt.eur(C0.paidIn) },
          { label: 'Banka masrafları', value: fmt.eur(-K.bankTotal) },
          { label: 'Bankada devreden', value: fmt.eur(K.carriedBank), cls: 'strong' },
          { label: 'Kalan sermaye girişi', value: fmt.eur(C0.remainingMonth === 1 ? K.remaining : 0), hint: C0.remainingMonth === 1 ? '' : `${MONTHS[C0.remainingMonth - 1]} ayında` },
          { label: 'Kişisel harcama iadesi', value: fmt.eur(C0.refundMonth === 1 ? -K.refund : 0), hint: C0.refundMonth === 1 ? '' : `${MONTHS[C0.refundMonth - 1]} ayında` },
          { label: 'Kuruluş giderleri', value: fmt.eur(C0.setupMonth === 1 ? -K.setupTotal : 0), hint: C0.setupMonth === 1 ? '' : `${MONTHS[C0.setupMonth - 1]} ayında` },
          { label: 'Ocak başında kasa', value: fmt.eur(K.janCash), cls: 'strong total' },
        ]))),
    card('Kişisel harcamalar • kaynak dosya', { icon: 'receipt', fold: 'ledger', sub: `Yazılım ${fmt.eur(K.software)} • Genel ${fmt.eur(K.general)} • Kira avansı işaretli satırlar ofis kirasından düşülür` },
      listEditor({ key: 'led', path: ['history', 'ledger'], rows: H.ledger, title: 'Kaynak dosya',
        columns: [{ key: 'company', label: 'Firma' }, { key: 'desc', label: 'Açıklama' }, { key: 'tab', label: 'Sekme', type: 'select', options: [{ value: 'YAZILIM', label: 'Yazılım' }, { value: 'GENEL', label: 'Genel' }], width: '130px' },
          { key: 'date', label: 'Tarih', placeholder: 'GG.AA.YYYY', width: '120px' }, { key: 'plan', label: 'Plan', width: '100px' }, { key: 'rentAdvance', label: 'Kira avansı', type: 'toggle', width: '96px' },
          { key: 'eur', label: 'Tutar', type: 'eur', width: '130px' }],
        newRow: () => ({ id: store.uid('k'), tab: 'GENEL', date: new Date().toLocaleDateString('tr-TR'), company: '', desc: '', plan: '', eur: 0 }) })),
    h('div.grid-2',
      card('Ek harcamalar', { icon: 'add', sub: 'Kaynak dosyada olmayanlar' },
        listEditor({ key: 'ext', path: ['history', 'extras'], rows: H.extras, title: 'Ek harcama',
          columns: [{ key: 'name', label: 'Kalem' }, { key: 'note', label: 'Not' }, { key: 'eur', label: 'Tutar', type: 'eur', width: '130px' }],
          newRow: () => ({ id: store.uid('x'), name: '', eur: 0, note: '' }) })),
      card('Banka masrafları', { icon: 'bank', sub: H.bankNote || '' },
        listEditor({ key: 'bank', path: ['history', 'bank'], rows: H.bank, title: 'Banka masrafı',
          columns: [{ key: 'name', label: 'Kalem' }, { key: 'eur', label: 'Tutar', type: 'eur', width: '130px' }],
          newRow: () => ({ id: store.uid('b'), name: '', eur: 0 }) })),
      card('Kuruluş giderleri', { icon: 'flag', sub: `${MONTHS[C0.setupMonth - 1]} ayında ödenir` },
        listEditor({ key: 'setup', path: ['history', 'setup'], rows: H.setup, title: 'Kuruluş gideri',
          columns: [{ key: 'name', label: 'Kalem' }, { key: 'eur', label: 'Tutar', type: 'eur', width: '130px' }],
          newRow: () => ({ id: store.uid('s'), name: '', eur: 0 }) })),
      card('Özet', { icon: 'scale' },
        facts([
          { label: 'Kaynak dosya toplamı', value: fmt.eur(K.ledgerTotal) },
          { label: 'Ek harcamalar', value: fmt.eur(K.extras) },
          { label: 'Kişisel harcama toplamı', value: fmt.eur(K.personalTotal), cls: 'strong' },
          { label: 'Kira avansı', value: fmt.eur(-K.rentAdvance) },
          { label: 'Banka masrafları', value: fmt.eur(K.bankTotal) },
          { label: 'Geçmiş yatırım', value: fmt.eur(K.pastInvestment), cls: 'strong' },
          { label: 'Kuruluş giderleri', value: fmt.eur(K.setupTotal) },
          { label: 'Kuruluş bütçesi', value: fmt.eur(K.foundingBudget), cls: 'strong total' },
        ]))));
}
