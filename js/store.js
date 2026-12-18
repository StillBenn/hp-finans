/* Session, the shared plan and the save queue.
   Every edit is a small operation: applied locally at once (instant numbers), then sent in a batch.
   The server applies the same operations to the latest plan, so two people editing different
   fields never overwrite each other. */
import { compute } from './model.js?v=37';

export const API = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  ? (new URLSearchParams(location.search).get('api') || 'https://hp-finans-api.healthperiaglobal.workers.dev')
  : 'https://hp-finans-api.healthperiaglobal.workers.dev';
const TOKEN_KEY = 'hpf.token';
/* the session lives in this tab only, unless "keep me signed in" was ticked */
const getToken = () => sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
const dropToken = () => { sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY); };

const listeners = new Set();
export const state = { user: null, plan: null, result: null, version: 0, updatedAt: null, updatedBy: null,
  saving: 'idle', lastError: null, online: true };
export function on(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(kind, info) { for (const fn of listeners) fn(kind, info); }

export class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
export async function api(path, { method = 'GET', body, keepalive } = {}) {
  const token = getToken();
  const headers = { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: 'Bearer ' + token } : {}) };
  // a request that hangs must not leave the screen spinning forever
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive: !!keepalive, signal: ctl.signal });
  } catch (e) {
    throw new ApiError(0, e.name === 'AbortError' ? 'Sunucu yanıt vermedi. Biraz sonra yeniden dene.' : 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.');
  } finally {
    clearTimeout(timer);
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (res.status === 401 && path !== '/api/login' && state.user) { dropToken(); clearQueue(); state.user = null; emit('logout'); }
  if (!res.ok) throw new ApiError(res.status, data.error || 'Beklenmeyen bir hata oldu.');
  return data;
}

/* ---------- auth ---------- */
export const hasToken = () => !!getToken();
export async function login(email, password, remember = false) {
  const r = await api('/api/login', { method: 'POST', body: { email, password } });
  dropToken();
  (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, r.token);
  state.user = r.user;
  return r.user;
}
/* single sign-on from the Healthperia admin panel: a one-time code becomes a session for this tab only */
export async function ssoLogin(code) {
  const r = await api('/api/sso/redeem', { method: 'POST', body: { code } });
  // this tab only: a remembered password session on this device stays untouched
  sessionStorage.setItem(TOKEN_KEY, r.token);
  state.user = r.user;
  return r.user;
}
export async function logout() {
  try { await api('/api/logout', { method: 'POST' }); } catch { /* already gone */ }
  dropToken(); clearQueue();
  state.user = null; state.plan = null; state.result = null;
  emit('logout');
}
export async function me() { const r = await api('/api/me'); state.user = r.user; return r.user; }
export const canEdit = () => state.user && (state.user.role === 'admin' || state.user.role === 'editor');
export const isAdmin = () => state.user && state.user.role === 'admin';

/* ---------- plan ---------- */
function recompute() {
  try { state.result = compute(state.plan); state.lastError = null; }
  catch (e) { console.error(e); state.lastError = 'Hesaplama hatası: ' + e.message; }
}
export async function loadPlan() {
  const r = await api('/api/plan');
  // edits not yet confirmed by the server stay on screen: replay them on the fresh plan
  for (const op of [...sending, ...queue]) { try { applyLocal(r.doc, op); } catch { /* row gone: the server will reject it */ } }
  state.plan = r.doc; state.version = r.version; state.updatedAt = r.updatedAt; state.updatedBy = r.updatedBy;
  recompute();
  emit('plan');
}

const BAD = new Set(['__proto__', 'constructor', 'prototype']);
/* a path step '#id' picks the array element with that id, so edits never land on a shifted row */
const step = (o, k) => (typeof k === 'string' && k[0] === '#' && Array.isArray(o) ? o.find((x) => x && x.id === k.slice(1)) : o[k]);
function walk(doc, path) {
  let o = doc;
  for (const k of path) { if (BAD.has(k)) throw new Error('bad path'); if (o == null) throw new Error('missing'); o = step(o, k); }
  return o;
}
function applyLocal(doc, op) {
  if (op.op === 'set') { const p = walk(doc, op.path.slice(0, -1)); p[op.path[op.path.length - 1]] = op.value; }
  else if (op.op === 'insert') { const a = walk(doc, op.path); a.splice(Number.isInteger(op.index) ? op.index : a.length, 0, op.value); }
  else if (op.op === 'remove') { const a = walk(doc, op.path); const i = a.findIndex((x) => x && x.id === op.id); if (i >= 0) a.splice(i, 1); }
}
export const get = (path) => walk(state.plan, path);

let queue = [], summaries = [], timer = null, inflight = null, sending = [];
function clearQueue() { queue = []; summaries = []; sending = []; clearTimeout(timer); }
export function change(ops, summary) {
  if (!canEdit()) return;
  ops = Array.isArray(ops) ? ops : [ops];
  try { for (const op of ops) applyLocal(state.plan, op); }
  catch (e) { console.error(e); loadPlan(); return; }
  recompute();
  queue.push(...ops);
  if (summary) summaries.push(summary);
  state.saving = 'pending';
  emit('change');
  clearTimeout(timer);
  timer = setTimeout(flush, 650);
}
export const set = (path, value, summary) => change({ op: 'set', path, value }, summary);

export async function flush() {
  clearTimeout(timer);
  if (inflight) { await inflight; if (queue.length) return flush(); return; }
  if (!queue.length) return;
  const ops = queue, sums = summaries, prev = state.version;
  queue = []; summaries = []; sending = ops;
  state.saving = 'saving'; emit('saving');
  inflight = (async () => {
    try {
      const uniq = [...new Set(sums)];
      const summary = uniq.length <= 2 ? uniq.join(' • ') : `${uniq.slice(0, 2).join(' • ')} ve ${uniq.length - 2} değişiklik daha`;
      const r = await api('/api/plan/ops', { method: 'POST', body: { ops, summary: summary || 'Plan güncellendi' }, keepalive: unloading });
      sending = [];
      const missed = r.version !== prev + 1; // someone else saved in between: pull their changes too
      state.version = r.version; state.updatedAt = r.updatedAt; state.updatedBy = state.user && state.user.name;
      state.saving = queue.length ? 'pending' : 'saved';
      emit('saved');
      if (missed && !unloading) { try { await loadPlan(); } catch { /* next poll */ } }
    } catch (e) {
      sending = [];
      if (e.status === 401 || e.status === 403) { clearQueue(); state.saving = 'idle'; emit('denied', e.message); }
      else if (e.status === 409 || e.status === 400) { state.saving = 'idle'; try { await loadPlan(); } catch { /* offline */ } emit('conflict', e.message); }
      else { queue = ops.concat(queue); summaries = sums.concat(summaries); state.saving = 'error'; timer = setTimeout(flush, 4000); emit('retry', e.message); }
    } finally { inflight = null; }
  })();
  await inflight;
}

/* someone else saved? pull the new plan when we have nothing pending */
let poll = null;
export function startPolling() {
  clearInterval(poll);
  poll = setInterval(async () => {
    if (document.hidden || queue.length || inflight || !state.user) return;
    try {
      const v = await api('/api/plan/version');
      if (v.version > state.version && !queue.length && !inflight) { const by = v.updatedBy; await loadPlan(); emit('remote', by); }
    } catch { /* offline for a moment */ }
  }, 15000);
}
let unloading = false;
window.addEventListener('beforeunload', (e) => {
  // a field still being typed in commits on blur
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (queue.length || inflight) { unloading = true; flush(); e.preventDefault(); e.returnValue = ''; setTimeout(() => { unloading = false; }, 3000); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

export const uid = (p) => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
