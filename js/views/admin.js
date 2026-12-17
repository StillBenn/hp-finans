import { h, icon, card, numField, textField, toggle, select, modal, confirmBox, toast, badge } from '../ui.js?v=6';
import * as fmt from '../fmt.js?v=6';
import * as store from '../store.js?v=6';
import { page, note, editable } from './common.js?v=6';

/* ---------- Ayarlar ---------- */
const PARAMS = [
  ['Kur ve tahsilat', 'cash', [['fx', 'Avro kuru', 'num', '1 € kaç TL'], ['collectionRate', 'Varsayılan tahsilat oranı', 'pct'], ['refundShare', 'Kişisel harcama iade oranı', 'pct']]],
  ['Stripe', 'percent', [['cardRate', 'Kart ücreti', 'pct'], ['txFee', 'İşlem başı ücret', 'eur'], ['billing', 'Billing', 'pct'], ['fxConv', 'Kur dönüşümü', 'pct']]],
  ['Satış primi', 'users', [['commission', 'Prim oranı', 'pct'], ['commissionLoad', 'Prim üzerindeki ek yük', 'pct']]],
  ['KDV', 'receipt', [['deVat', 'Almanya KDV', 'pct'], ['trVat', 'Türkiye KDV', 'pct'], ['deVatDeductible', 'Almanya KDV indirilebilir pay', 'pct'], ['trVatDeductible', 'Türkiye KDV indirilebilir pay', 'pct']]],
  ['Almanya vergileri', 'scale', [['corpTax', 'Kurumlar vergisi', 'pct'], ['solidarity', 'Dayanışma payı', 'pct'], ['tradeBase', 'Ticari kazanç baz oranı', 'pct'],
    ['tradeMultiplier', 'Korb çarpanı', 'pct'], ['lossCarryforward', 'Devreden zarar', 'eur'], ['taxBaseAdj', 'Matrah düzeltmesi', 'eur', null, true]]],
  ['Banka', 'bank', [['dynamicTransfer', 'Transfer ücretini dinamik hesapla', 'toggle'], ['transferRate', 'Transfer oranı', 'pct'], ['recipientFee', 'Alıcı banka ücreti (aylık)', 'eur'], ['otherBankFees', 'Diğer banka ücretleri (aylık)', 'eur']]],
];
const PRICES = [['doctor', 'Bireysel doktor'], ['hospital', 'Hastane'], ['clinic', 'Klinik'], ['packageDoctor', 'Paket doktoru']];

export function settings() {
  const { plan } = store.state;
  const can = editable();
  const est = new Set(plan.paramEstimates || []);
  const paramRow = ([k, label, kind, hint, allowNeg]) => {
    const v = plan.params[k];
    const control = kind === 'toggle'
      ? toggle({ value: Number(v) === 1, key: 'p:' + k, disabled: !can, label, onChange: (on) => store.set(['params', k], on ? 1 : 0, `Ayar • ${label}: ${on ? 'açık' : 'kapalı'}`) })
      : numField({ value: v, kind, key: 'p:' + k, disabled: !can, label, min: allowNeg ? undefined : 0, max: kind === 'pct' && k !== 'tradeMultiplier' ? 1 : undefined,
        onCommit: (nv) => store.set(['params', k], nv ?? 0, `Ayar • ${label}: ${kind === 'pct' ? fmt.pct(nv ?? 0, 3) : kind === 'eur' ? fmt.eur(nv ?? 0, { exact: true }) : fmt.n2(nv ?? 0)}`) });
    return h('div.set-row',
      h('div.set-label', h('b', label, est.has(k) ? badge('Teyit bekliyor', 'warn') : null), h('span', hint || (plan.paramNotes || {})[k] || '')),
      h('div.set-ctl', control));
  };
  return page('Ayarlar', 'Oranlar, fiyatlar ve satış kaynakları. Burada yapılan her değişiklik bütün sayfalara anında yansır.', null,
    !can ? note('İzleyici yetkisiyle ayarları yalnızca görebilirsin.') : null,
    card('Abonelik fiyatları', { icon: 'cash', sub: 'Aylık, avro' },
      h('div.set-list', PRICES.map(([k, l]) => h('div.set-row', h('div.set-label', h('b', l), h('span', 'Aylık ücret')),
        h('div.set-ctl', numField({ value: plan.prices[k], kind: 'eur', key: 'pr:' + k, disabled: !can, min: 0, label: l, onCommit: (v) => store.set(['prices', k], v ?? 0, `Fiyat • ${l}: ${fmt.eur(v ?? 0)}`) })))))),
    card('Satış kaynakları', { icon: 'users', sub: 'Primli kaynaklar kendi tahsilatlarından prim alır' },
      h('div.set-list', plan.sources.map((s) => h('div.set-row',
        h('div.set-label', can ? textField({ value: s.name, key: 'sn:' + s.id, label: 'Kaynak adı', onCommit: (v) => store.set(['sources', '#' + s.id, 'name'], v || s.name, `Kaynak adı: ${s.name} → ${v}`) }) : h('b', s.name)),
        h('div.set-ctl', h('span.muted', 'Prim alır'), toggle({ value: s.commission, key: 'sc:' + s.id, disabled: !can, label: `${s.name} prim alır`,
          onChange: (v) => store.set(['sources', '#' + s.id, 'commission'], v, `${s.name}: ${v ? 'prim alır' : 'primsiz'}`) })))))),
    h('div.set-grid', PARAMS.map(([title, ic, rows]) => card(title, { icon: ic }, h('div.set-list', rows.map(paramRow))))));
}

/* ---------- Kontrol ---------- */
function safeLink(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    return h('a', { href: u.href, target: '_blank', rel: 'noopener noreferrer' }, u.hostname.replace('www.', ''), icon('chevron'));
  } catch { return null; }
}
export function checks() {
  const { plan, result: r } = store.state;
  const rows = r.checks.map((c) => {
    const ok = c.diff == null || Math.abs(c.diff) < 0.5;
    return h('tr', { class: ok ? '' : 'warn' },
      h('td', h('span.st', { class: ok ? 'ok' : 'warn' }, icon(ok ? 'ok' : 'warning'), h('span', ok ? 'Tutuyor' : 'Fark var'))),
      h('td', h('b', c.label), h('em.muted', c.basis)),
      h('td.r', c.key === 'invalid' ? fmt.count(c.model) : fmt.eur(c.model, { exact: true })),
      h('td.r', c.ref == null ? '—' : c.key === 'invalid' ? fmt.count(c.ref) : fmt.eur(c.ref, { exact: true })),
      h('td.r', { class: ok ? '' : 'neg' }, c.diff == null ? '—' : c.key === 'invalid' ? fmt.count(c.diff) : fmt.eur(c.diff, { exact: true, sign: true })));
  });
  const meta = plan.groups.flatMap((g) => g.items).find((i) => i.months && i.months.some((v) => v === 0));
  return page('Kontrol', 'Planın kendi içinde ve onaylı bütçeyle tutarlı olup olmadığını gösterir.', null,
    card('Mutabakat', { icon: 'verified' },
      h('div.mt-wrap', h('table.lt', h('thead', h('tr', h('th', 'Durum'), h('th', 'Kontrol'), h('th.r', 'Plan'), h('th.r', 'Referans'), h('th.r', 'Fark'))), h('tbody', rows)))),
    meta ? note(`“${meta.name}” bazı aylarda 0 girildiği için net bütçe, ${plan.checks.refDate} tarihli onaylı bütçeden farklı çıkabilir. Bu fark Excel dosyasında da aynen var; aylık tutarlar Giderler sayfasından düzenlenebilir.`) : null,
    card('Kaynaklar ve açık konular', { icon: 'info' },
      h('div.refs', (plan.refs || []).map((x) => h('div.ref', h('b', x.title), h('p', x.text),
        safeLink(x.url))))));
}

/* ---------- Kullanıcılar ---------- */
const ROLES = [
  { value: 'admin', label: 'Yönetici', desc: 'Her şeyi görür ve değiştirir, kullanıcı ekler' },
  { value: 'editor', label: 'Düzenleyici', desc: 'Planı görür ve değiştirir' },
  { value: 'viewer', label: 'İzleyici', desc: 'Yalnızca görür' },
];
export const roleLabel = (r) => (ROLES.find((x) => x.value === r) || {}).label || r;

export function genPassword() {
  const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', d = '23456789';
  const rnd = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  const chars = Array.from({ length: 12 }, (_, i) => (i % 4 === 3 ? rnd(d) : rnd(a + d)));
  if (!chars.some((c) => /\d/.test(c))) chars[5] = rnd(d);
  if (!chars.some((c) => /[a-z]/i.test(c))) chars[0] = rnd(a);
  return chars.join('');
}

const users = { list: null, loading: false, error: null };
async function loadUsers(rerender) {
  users.loading = true;
  try { users.list = (await store.api('/api/users')).users; users.error = null; } catch (e) { users.error = e.message; }
  users.loading = false; rerender();
}

function passField(id, value = '') {
  const inp = h('input.txt', { id, type: 'text', value, autocomplete: 'new-password', spellcheck: 'false', minlength: 10 });
  return h('div.pass-gen', inp, h('button.btn.btn-ghost.btn-sm', { type: 'button', onclick: () => { inp.value = genPassword(); inp.focus(); } }, icon('sync'), 'Üret'));
}

function addUser(rerender) {
  const body = h('form.form', { onsubmit: (e) => e.preventDefault() },
    h('label.field', h('span.lbl', 'Ad soyad'), h('input.txt#nu-name', { type: 'text', maxlength: 80, autocomplete: 'off' })),
    h('label.field', h('span.lbl', 'E-posta'), h('input.txt#nu-email', { type: 'email', maxlength: 120, autocomplete: 'off' })),
    h('div.field', h('span.lbl', 'Yetki'), h('div.role-pick', ROLES.map((r, i) => h('label.role', h('input', { type: 'radio', name: 'nu-role', value: r.value, checked: i === 1 }), h('b', r.label), h('span', r.desc))))),
    h('div.field', h('span.lbl', 'Geçici şifre', h('em', 'en az 10 karakter, harf ve rakam')), passField('nu-pass', genPassword())),
    h('p.hint', icon('info'), 'Kişi ilk girişte kendi şifresini belirler. E-posta ve geçici şifreyi ona sen ilet.'));
  modal({ title: 'Kullanıcı ekle', body, actions: [{ label: 'Vazgeç' }, { label: 'Ekle', kind: 'btn-primary', onClick: async () => {
    const v = (id) => body.querySelector('#' + id).value.trim();
    const payload = { name: v('nu-name'), email: v('nu-email'), role: body.querySelector('input[name=nu-role]:checked').value, password: v('nu-pass') };
    try {
      await store.api('/api/users', { method: 'POST', body: payload });
      toast(`${payload.name} eklendi. Geçici şifre: ${payload.password}`, 'ok', 9000);
      loadUsers(rerender);
    } catch (e) { toast(e.message, 'error', 5000); return false; }
  } }] });
}

function resetPass(u, rerender) {
  const body = h('div.form', h('p.muted', `${u.name} için yeni bir geçici şifre belirle. Açık oturumları kapanır, ilk girişte şifresini değiştirir.`),
    h('div.field', h('span.lbl', 'Yeni geçici şifre'), passField('rp-pass', genPassword())));
  modal({ title: 'Şifre yenile', body, actions: [{ label: 'Vazgeç' }, { label: 'Şifreyi yenile', kind: 'btn-primary', onClick: async () => {
    const password = body.querySelector('#rp-pass').value.trim();
    try { await store.api('/api/users/' + u.id, { method: 'PATCH', body: { password } }); toast(`${u.name} için yeni şifre: ${password}`, 'ok', 9000); loadUsers(rerender); }
    catch (e) { toast(e.message, 'error', 5000); return false; }
  } }] });
}

async function patchUser(u, body, msg, rerender) {
  try { await store.api('/api/users/' + u.id, { method: 'PATCH', body }); toast(msg, 'ok'); }
  catch (e) { toast(e.message, 'error', 5000); }
  loadUsers(rerender);
}

export function usersView(ctx) {
  if (!store.isAdmin()) return page('Kullanıcılar', null, null, note('Bu sayfayı yalnızca yöneticiler görebilir.', 'warn'));
  if (!users.list && !users.loading && !users.error) loadUsers(ctx.rerender);
  const me = store.state.user;
  const list = users.list || [];
  return page('Kullanıcılar', 'Siteye kimlerin girebileceğini ve neler yapabileceğini buradan yönetirsin.',
    h('button.btn.btn-primary', { type: 'button', onclick: () => addUser(ctx.rerender) }, icon('add'), 'Kullanıcı ekle'),
    users.error ? note(users.error, 'warn') : null,
    h('div.roles-info', ROLES.map((r) => h('div', h('b', r.label), h('span', r.desc)))),
    users.loading && !users.list ? h('div.loading', h('span.spin'), 'Yükleniyor') : null,
    h('div.users', list.map((u) => h('article.user', { class: u.active ? '' : 'off' },
      h('div.user-id', h('span.avatar', (u.name || '?').trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase()),
        h('div', h('b', u.name, u.id === me.id ? h('em.me', 'sen') : null), h('span', u.email),
          h('span.muted', u.lastLogin ? `Son giriş ${fmt.when(u.lastLogin)}` : 'Henüz giriş yapmadı', u.mustChange ? ' • şifre değiştirmesi bekleniyor' : ''))),
      h('div.user-ctl',
        select({ value: u.role, options: ROLES, key: 'ur:' + u.id, label: 'Yetki', disabled: u.id === me.id,
          onChange: (v) => patchUser(u, { role: v }, `${u.name}: ${roleLabel(v)}`, ctx.rerender) }),
        h('div.tog', h('span.muted', u.active ? 'Açık' : 'Kapalı'), toggle({ value: u.active, key: 'ua:' + u.id, label: 'Hesap açık', disabled: u.id === me.id,
          onChange: (v) => patchUser(u, { active: v }, `${u.name}: hesap ${v ? 'açıldı' : 'kapatıldı'}`, ctx.rerender) })),
        h('button.icon-btn', { type: 'button', title: 'Şifre yenile', 'aria-label': 'Şifre yenile', onclick: () => resetPass(u, ctx.rerender) }, icon('lock')),
        u.id !== me.id ? h('button.icon-btn.danger', { type: 'button', title: 'Kullanıcıyı sil', 'aria-label': 'Kullanıcıyı sil', onclick: async () => {
          if (!(await confirmBox('Kullanıcı silinsin mi?', `${u.name} (${u.email}) artık giriş yapamayacak. Geçmişteki değişiklikleri kayıtta kalır.`))) return;
          try { await store.api('/api/users/' + u.id, { method: 'DELETE' }); toast(`${u.name} silindi`, 'ok'); } catch (e) { toast(e.message, 'error'); }
          loadUsers(ctx.rerender);
        } }, icon('delete')) : null)))));
}
export function resetUsersCache() { users.list = null; users.error = null; }

/* ---------- Değişiklik geçmişi ---------- */
const log = { items: null, loading: false, error: null, at: 0, open: new Set() };
export async function loadLog(rerender) {
  log.loading = true;
  try { log.items = (await store.api('/api/log?limit=150')).items; log.error = null; } catch (e) { log.error = e.message; }
  log.at = Date.now();
  log.loading = false; rerender();
}
const showVal = (v) => (v == null ? 'boş' : typeof v === 'number' ? fmt.n2(v).replace(/,00$/, '') : typeof v === 'boolean' ? (v ? 'evet' : 'hayır') : typeof v === 'object' ? (v.name || v.company || (Array.isArray(v) ? 'liste' : 'kayıt')) : String(v));
export function history(ctx) {
  if (!log.loading && Date.now() - log.at > 10000) loadLog(ctx.rerender);
  const kindIcon = { plan: 'edit', user: 'users', auth: 'lock' };
  return page('Değişiklik Geçmişi', 'Kim, ne zaman, neyi değiştirdi. Her kayıt saklanır.',
    h('button.btn.btn-ghost', { type: 'button', onclick: () => loadLog(ctx.rerender) }, icon('sync'), 'Yenile'),
    log.error ? note(log.error, 'warn') : null,
    !log.items ? h('div.loading', h('span.spin'), 'Yükleniyor') : null,
    h('ol.log', (log.items || []).map((it) => {
      const isOpen = log.open.has(it.id);
      return h('li', { class: 'k-' + it.kind },
        h('span.log-ic', icon(kindIcon[it.kind] || 'info')),
        h('div.log-body',
          h('div.log-top', h('b', it.by || 'Silinmiş kullanıcı'), h('time', { datetime: new Date(it.at).toISOString(), title: new Date(it.at).toLocaleString('tr-TR') }, fmt.when(it.at))),
          h('p', it.kind === 'user' ? it.summary.replace(/\b(admin|editor|viewer)\b/g, roleLabel) : it.summary),
          it.detail && it.detail.ops && it.detail.ops.length ? h('button.link', { type: 'button', onclick: () => { if (isOpen) log.open.delete(it.id); else log.open.add(it.id); ctx.rerender(); } },
            isOpen ? 'Ayrıntıyı gizle' : `${it.detail.ops.length} değişikliği göster`) : null,
          isOpen ? h('ul.log-ops', it.detail.ops.map((o) => h('li', o.op === 'remove' ? `Silindi: ${showVal(o.before)}` : o.op === 'insert' ? `Eklendi: ${showVal(o.value)}`
            : h('span', h('s', showVal(o.before)), ' → ', h('b', showVal(o.value)))))) : null));
    })));
}

/* ---------- Hesabım ---------- */
export function account(ctx) {
  const u = store.state.user;
  const form = h('form.form.pw-form', { onsubmit: async (e) => {
    e.preventDefault();
    const cur = form.querySelector('#pw-cur').value, nx = form.querySelector('#pw-new').value, nx2 = form.querySelector('#pw-new2').value;
    if (nx !== nx2) { toast('Yeni şifreler birbirini tutmuyor.', 'error'); return; }
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      await store.api('/api/me/password', { method: 'POST', body: { current: cur, next: nx } });
      toast('Şifren değişti.', 'ok');
      u.mustChange = false;
      form.reset();
      if (!store.state.plan) { try { await store.loadPlan(); } catch { /* shown on the next page */ } }
      ctx.rerender(true);
    } catch (err) { toast(err.message, 'error', 5000); }
    btn.disabled = false;
  } },
  h('label.field', h('span.lbl', u.mustChange ? 'Geçici şifre' : 'Mevcut şifre'), h('input.txt#pw-cur', { type: 'password', autocomplete: 'current-password', required: true })),
  h('label.field', h('span.lbl', 'Yeni şifre', h('em', 'en az 10 karakter, harf ve rakam')), h('input.txt#pw-new', { type: 'password', autocomplete: 'new-password', minlength: 10, required: true })),
  h('label.field', h('span.lbl', 'Yeni şifre (tekrar)'), h('input.txt#pw-new2', { type: 'password', autocomplete: 'new-password', minlength: 10, required: true })),
  h('button.btn.btn-primary', { type: 'submit' }, icon('check'), 'Şifreyi değiştir'));
  return page('Hesabım', null, null,
    u.mustChange ? note('Devam etmeden önce kendine yeni bir şifre belirle. Geçici şifreyi yalnızca sen bilmelisin.', 'warn') : null,
    h('div.grid-2',
      card('Bilgilerin', { icon: 'person' },
        h('dl.facts', h('div', h('dt', 'Ad soyad'), h('dd', u.name)), h('div', h('dt', 'E-posta'), h('dd', u.email)), h('div', h('dt', 'Yetki'), h('dd', roleLabel(u.role))))),
      card('Şifre değiştir', { icon: 'lock' }, form)));
}
