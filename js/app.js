/* App shell: login, header, navigation, router and live re-rendering. */
import { h, icon, toast, snapshot, restore } from './ui.js?v=33';
import * as fmt from './fmt.js?v=33';
import * as store from './store.js?v=33';
import { overview } from './views/overview.js?v=33';
import { members } from './views/members.js?v=33';
import { expenses } from './views/expenses.js?v=33';
import { revenue, cashflow, pnl, taxes } from './views/money.js?v=33';
import { breakeven, capital } from './views/plan.js?v=33';
import { settings, checks, usersView, account, roleLabel, resetUsersCache } from './views/admin.js?v=33';

const NAV = [
  { title: 'Özet', items: [{ id: 'genel', label: 'Genel Bakış', icon: 'dashboard', view: overview }] },
  { title: 'Plan', items: [
    { id: 'uyeler', label: 'Doktor ve Üyeler', icon: 'doctor', view: members },
    { id: 'giderler', label: 'Giderler', icon: 'receipt', view: expenses },
    { id: 'nakit', label: 'Nakit Akışı', icon: 'bank', view: cashflow },
  ] },
  { title: 'Analiz', items: [
    { id: 'gelirler', label: 'Gelirler', icon: 'trend', view: revenue },
    { id: 'karzarar', label: 'Kâr ve Zarar', icon: 'scale', view: pnl },
    { id: 'basabas', label: 'Başabaş ve Senaryolar', icon: 'target', view: breakeven },
    { id: 'vergi', label: 'Vergi ve KDV', icon: 'percent', view: taxes },
    { id: 'sermaye', label: 'Sermaye ve Geçmiş', icon: 'wallet', view: capital },
  ] },
  { title: 'Yönetim', items: [
    { id: 'ayarlar', label: 'Ayarlar', icon: 'tune', view: settings },
    { id: 'kontrol', label: 'Kontrol', icon: 'verified', view: checks },
    { id: 'kullanicilar', label: 'Kullanıcılar', icon: 'users', view: usersView, admin: true },
    { id: 'hesabim', label: 'Hesabım', icon: 'person', view: account },
  ] },
];
const HP_PANEL = 'https://healthperia.com/admin';
const ROUTES = Object.fromEntries(NAV.flatMap((g) => g.items).map((i) => [i.id, i]));
const app = document.getElementById('app');
let shell = null, viewEl = null, pill = null, current = '';

function route() {
  const [, id = 'genel', sub] = (location.hash || '#/genel').split('/');
  let s = null;
  try { s = sub ? decodeURIComponent(sub) : null; } catch { /* broken link */ }
  return { id: ROUTES[id] ? id : 'genel', sub: s };
}

/* ---------- login ---------- */
function loginScreen(msg) {
  document.title = 'Giriş | Finans | Healthperia';
  const err = h('p.login-err', { role: 'alert' }, msg || '');
  const email = h('input.txt', { type: 'email', id: 'email', autocomplete: 'username', required: true, maxlength: 120, placeholder: 'ornek@healthperia.com' });
  const pass = h('input.txt', { type: 'password', id: 'password', autocomplete: 'current-password', required: true, maxlength: 200 });
  const eye = h('button.eye', { type: 'button', 'aria-label': 'Şifreyi göster', onclick: () => { pass.type = pass.type === 'password' ? 'text' : 'password'; eye.setAttribute('aria-label', pass.type === 'password' ? 'Şifreyi göster' : 'Şifreyi gizle'); } }, icon('eye'));
  const remember = h('input', { type: 'checkbox', id: 'remember' });
  const btn = h('button.btn.btn-primary.btn-block', { type: 'submit' }, 'Giriş yap');
  const form = h('form.login-card', { onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = ''; btn.disabled = true; btn.textContent = 'Kontrol ediliyor…';
    try { await store.login(email.value, pass.value, remember.checked); await start(); }
    catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = 'Giriş yap'; pass.select(); }
  } },
  h('img.login-logo', { src: 'assets/healthperia-logo.svg', alt: 'Healthperia', width: 200, height: 39 }),
  h('h1', 'Finans Paneli'),
  h('p.muted', 'Yalnızca yetkili ekip üyeleri giriş yapabilir.'),
  h('label.field', h('span.lbl', 'E-posta'), email),
  h('label.field', h('span.lbl', 'Şifre'), h('div.pass-wrap', pass, eye)),
  h('label.remember', remember, h('span', 'Bu cihazda oturumum açık kalsın', h('em', 'Yalnız kendi cihazında işaretle'))),
  err, btn);
  app.replaceChildren(h('main.login', form, h('p.login-foot', icon('lock'), 'Bağlantı şifreli. 5 hatalı denemede giriş 15 dakika kilitlenir.')));
  setTimeout(() => email.focus(), 30);
  shell = null;
}

/* ---------- shell ---------- */
function savePill() {
  const s = store.state;
  if (!store.canEdit()) return { cls: 'ro', text: 'Salt okunur', ic: 'eye' };
  return ({
    pending: { cls: 'busy', text: 'Kaydediliyor', ic: 'sync' },
    saving: { cls: 'busy', text: 'Kaydediliyor', ic: 'sync' },
    error: { cls: 'err', text: 'Kaydedilemedi, yeniden deneniyor', ic: 'warning' },
    saved: { cls: 'ok', text: 'Kaydedildi', ic: 'check' },
  })[s.saving] || { cls: 'ok', text: s.updatedAt ? `Son kayıt ${fmt.when(s.updatedAt)}` : 'Güncel', ic: 'check' };
}
function paintPill() {
  if (!pill) return;
  const p = savePill();
  pill.className = 'save-pill ' + p.cls;
  pill.replaceChildren(icon(p.ic), h('span', p.text));
}

function buildShell() {
  const u = store.state.user;
  pill = h('div.save-pill', { role: 'status', 'aria-live': 'polite' });
  const close = () => document.body.classList.remove('nav-open');
  const nav = h('nav.side', { 'aria-label': 'Sayfalar' },
    NAV.map((g) => h('div.nav-group', h('p.nav-title', g.title),
      g.items.filter((i) => !i.admin || store.isAdmin()).map((i) => h('a.nav-link', { href: '#/' + i.id, 'data-id': i.id, onclick: close }, icon(i.icon), h('span', i.label))))),
    // accounts tied to Healthperia get a way back: a new tab, the Healthperia session there is still open
    u.hp ? h('a.nav-link.nav-ext', { href: HP_PANEL, target: '_blank', rel: 'noopener noreferrer', onclick: close },
      icon('dashboard'), h('span', 'Healthperia Paneli'), icon('external', 'ext')) : null,
    h('div.nav-foot', h('span', 'Healthperia 2027')));
  viewEl = h('main.view', { id: 'view', tabindex: '-1' });
  shell = h('div.shell',
    h('header.top',
      h('div.top-left',
        h('button.icon-btn.menu-btn', { type: 'button', 'aria-label': 'Menü', onclick: () => document.body.classList.toggle('nav-open') }, icon('menu')),
        h('a.brand', { href: '#/genel', 'aria-label': 'Genel Bakış' }, h('img', { src: 'assets/healthperia-logo.svg', alt: 'Healthperia', width: 150, height: 29 }), h('span.brand-tag', 'Finans'))),
      h('div.top-right', pill,
        h('div.user-chip', h('span.avatar', (u.name || '?').trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase()),
          h('div.user-meta', h('b', u.name), h('span', roleLabel(u.role)))),
        h('button.icon-btn', { type: 'button', 'aria-label': 'Çıkış yap', title: 'Çıkış yap', onclick: async () => { await store.flush(); await store.logout(); } }, icon('logout')))),
    h('div.body', nav, h('div.scrim', { onclick: close }), viewEl));
  app.replaceChildren(shell);
  paintPill();
}

function render(keepFocus = true) {
  if (!shell || !store.state.user) return;
  let { id, sub } = route();
  if (store.state.user.mustChange) id = 'hesabim';
  else if (!store.state.plan) return;
  const r = ROUTES[id];
  if (r.admin && !store.isAdmin()) { location.hash = '#/genel'; return; }
  const changed = current !== id + '/' + (sub || '');
  current = id + '/' + (sub || '');
  shell.querySelectorAll('.nav-link').forEach((a) => a.toggleAttribute('aria-current', a.dataset.id === id));
  shell.classList.toggle('locked', !!store.state.user.mustChange);
  document.title = `${r.label} | Finans | Healthperia`;
  const snap = keepFocus && !changed ? snapshot(viewEl) : null;
  let node;
  try {
    if (store.state.lastError) throw new Error(store.state.lastError);
    node = r.view({ rerender: (force) => render(!force) }, sub);
  } catch (e) {
    console.error(e);
    node = h('div.page', h('div.note.note-warn', icon('warning'), h('div', h('b', 'Bu sayfa gösterilemedi. '), e.message, ' Sayfayı yenilemeyi dene.')));
  }
  viewEl.replaceChildren(node);
  if (snap) restore(viewEl, snap);
  if (changed) { window.scrollTo(0, 0); }
}

/* ---------- start ---------- */
async function start() {
  app.replaceChildren(h('div.boot', h('img', { src: 'assets/healthperia-logo.svg', alt: 'Healthperia', width: 180, height: 35 }), h('span.spin')));
  if (!store.state.user && !store.hasToken()) return loginScreen();
  try {
    if (!store.state.user) await store.me();
    // a temporary password only opens the account page
    if (!store.state.user.mustChange) await store.loadPlan();
  } catch (e) {
    if (e.status === 401 || !store.hasToken()) return loginScreen();
    app.replaceChildren(h('div.boot', h('p', e.message), h('button.btn.btn-primary', { type: 'button', onclick: start }, 'Yeniden dene')));
    return;
  }
  buildShell();
  current = '';
  render(false);
  store.startPolling();
}

store.on((kind, info) => {
  if (kind === 'logout') { resetUsersCache(); return loginScreen(); }
  paintPill();
  // the account page holds half-typed passwords: a colleague's save must not wipe them
  if ((kind === 'change' || kind === 'plan') && !(kind === 'plan' && route().id === 'hesabim')) render();
  if (kind === 'denied') toast(info || 'Bu işlem için yetkin yok.', 'error', 6000);
  if (kind === 'remote') toast(`${info || 'Bir ekip üyesi'} planı güncelledi. Rakamlar yenilendi.`, 'info');
  if (kind === 'conflict') toast(info || 'Plan başka biri tarafından değiştirildi, son hâli yüklendi.', 'error', 6000);
  if (kind === 'retry') toast(info, 'error');
});
window.addEventListener('hashchange', () => render(false));
setInterval(paintPill, 30000);

/* ---------- single sign-on from Healthperia ----------
   The Healthperia panel opens this page as '#sso=<one-time code>'. The code is taken out of the
   address before anything else runs (it never stays in history or reaches a server log), then
   traded once for a session that lives in this tab only. */
function takeSsoCode() {
  if (!/^#sso=/.test(location.hash)) return null;
  const m = /^#sso=([\w-]{43})$/.exec(location.hash);
  history.replaceState(null, '', location.pathname + location.search + '#/genel');
  return m ? m[1] : '';
}
async function ssoStart(code) {
  app.replaceChildren(h('div.boot', h('img', { src: 'assets/healthperia-logo.svg', alt: 'Healthperia', width: 180, height: 35 }), h('span.spin'), h('p.muted', 'Healthperia hesabınla giriş yapılıyor…')));
  try {
    if (!code) throw new store.ApiError(401, 'Geçiş bağlantısı geçersiz. Healthperia panelindeki Finans bağlantısına yeniden bas.');
    await store.ssoLogin(code);
  } catch (e) {
    if (store.hasToken()) { await start(); toast(e.message, 'error', 6000); }
    else loginScreen(e.message);
    return;
  }
  await start();
}

const ssoCode = takeSsoCode();
if (ssoCode !== null) ssoStart(ssoCode);
else if (store.hasToken()) start(); else loginScreen();
