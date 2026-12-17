/* Session, the shared plan and the save queue.
   Every edit is a small operation: applied locally at once (instant numbers), then sent in a batch.
   The server applies the same operations to the latest plan, so two people editing different
   fields never overwrite each other. */
import { compute } from './model.js';

export const API = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  ? (new URLSearchParams(location.search).get('api') || 'https://hp-finans-api.healthperiaglobal.workers.dev')
  : 'https://hp-finans-api.healthperiaglobal.workers.dev';
const TOKEN_KEY = 'hpf.token';

const listeners = new Set();
export const state = { user: null, plan: null, result: null, version: 0, updatedAt: null, updatedBy: null,
  saving: 'idle', lastError: null, online: true };
export function on(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(kind, info) { for (const fn of listeners) fn(kind, info); }

export class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
export async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  let res;
  try {
    res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.');
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (res.status === 401 && path !== '/api/login') { localStorage.removeItem(TOKEN_KEY); state.user = null; emit('logout'); }
  if (!res.ok) throw new ApiError(res.status, data.error || 'Beklenmeyen bir hata oldu.');
  return data;
}

/* ---------- auth ---------- */
export const hasToken = () => !!localStorage.getItem(TOKEN_KEY);
export async function login(email, password) {
  const r = await api('/api/login', { method: 'POST', body: { email, password } });
  localStorage.setItem(TOKEN_KEY, r.token);
  state.user = r.user;
  return r.user;
}
export async function logout() {
  try { await api('/api/logout', { method: 'POST' }); } catch { /* already gone */ }
  localStorage.removeItem(TOKEN_KEY);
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

let queue = [], summaries = [], timer = null, inflight = null;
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
  const ops = queue, sums = summaries;
  queue = []; summaries = [];
  state.saving = 'saving'; emit('saving');
  inflight = (async () => {
    try {
      const uniq = [...new Set(sums)];
      const summary = uniq.length <= 2 ? uniq.join(' • ') : `${uniq.slice(0, 2).join(' • ')} ve ${uniq.length - 2} değişiklik daha`;
      const r = await api('/api/plan/ops', { method: 'POST', body: { ops, summary: summary || 'Plan güncellendi' } });
      state.version = r.version; state.updatedAt = r.updatedAt; state.updatedBy = state.user && state.user.name;
      state.saving = queue.length ? 'pending' : 'saved';
      emit('saved');
    } catch (e) {
      state.saving = 'error';
      emit('error');
      if (e.status === 409 || e.status === 400) { await loadPlan(); emit('conflict', e.message); }
      else { queue = ops.concat(queue); summaries = sums.concat(summaries); timer = setTimeout(flush, 4000); emit('retry', e.message); }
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
      if (v.version > state.version) { const by = v.updatedBy; await loadPlan(); emit('remote', by); }
    } catch { /* offline for a moment */ }
  }, 15000);
}
window.addEventListener('beforeunload', (e) => { if (queue.length || inflight) { flush(); e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

export const uid = (p) => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
