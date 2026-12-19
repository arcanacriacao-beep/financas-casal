// Persistência: cache local (funciona offline) + sincronização com Supabase quando configurado.
// Cada registro é um objeto { id, rt (tipo), ...dados }, gravado na tabela `records`.
import { CONFIG } from './config.js';

const CACHE = 'fin:cache:v1', QUEUE = 'fin:queue:v1', META = 'fin:meta:v1';
let sb = null, user = null, household = null, channel = null;
const listeners = new Set();
const recs = new Map();
let queue = [];
let meta = { lastSync: null };

function load() {
  try { for (const r of JSON.parse(localStorage.getItem(CACHE) || '[]')) recs.set(r.id, r); } catch {}
  try { queue = JSON.parse(localStorage.getItem(QUEUE) || '[]'); } catch {}
  try { meta = { ...meta, ...JSON.parse(localStorage.getItem(META) || '{}') }; } catch {}
}
function save() {
  localStorage.setItem(CACHE, JSON.stringify([...recs.values()]));
  localStorage.setItem(QUEUE, JSON.stringify(queue));
  localStorage.setItem(META, JSON.stringify(meta));
}
const emit = () => listeners.forEach((f) => f());
export const onChange = (f) => listeners.add(f);

export const online = () => !!sb;
export const currentUser = () => user;
export const syncState = () => ({ pending: queue.length, lastSync: meta.lastSync, remote: !!sb, household });

export function uid(prefix = 'x') {
  return prefix + '_' + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 16) : Math.random().toString(36).slice(2));
}

export function all(rt) { return [...recs.values()].filter((r) => r.rt === rt && !r.deleted); }
export function get(id) { const r = recs.get(id); return r && !r.deleted ? r : null; }
export function isEmpty() { return ![...recs.values()].some((r) => !r.deleted); }

export function put(rec, { silent = false } = {}) {
  const prev = recs.get(rec.id);
  const now = new Date().toISOString();
  const r = { ...rec, updatedAt: now, updatedBy: user?.email || 'local', createdAt: prev?.createdAt || rec.createdAt || now, createdBy: prev?.createdBy || rec.createdBy || user?.email || 'local' };
  recs.set(r.id, r);
  queue = queue.filter((q) => q.id !== r.id); queue.push(r);
  save(); if (!silent) emit(); flush();
  return r;
}
export function putMany(list) { list.forEach((r) => put(r, { silent: true })); emit(); }
export function remove(id) { const r = recs.get(id); if (r) put({ ...r, deleted: true }); }

let flushing = false;
export async function flush() {
  if (!sb || !household || flushing || !queue.length || !navigator.onLine) return;
  flushing = true;
  try {
    while (queue.length) {
      const batch = queue.slice(0, 200);
      const rows = batch.map((r) => ({ household_id: household, id: r.id, kind: r.rt, data: r, deleted: !!r.deleted, updated_by: user?.id }));
      const { error } = await sb.from('records').upsert(rows, { onConflict: 'household_id,id' });
      if (error) { console.warn('sync', error); break; }
      const sent = new Set(batch.map((b) => b.id + b.updatedAt));
      queue = queue.filter((q) => !sent.has(q.id + q.updatedAt));
      save();
    }
  } finally { flushing = false; emit(); }
}

function merge(row) {
  const r = row.data; if (!r || !r.id) return false;
  const cur = recs.get(r.id);
  if (queue.some((q) => q.id === r.id)) return false; // alteração local ainda não enviada vence
  if (cur && cur.updatedAt && r.updatedAt && cur.updatedAt > r.updatedAt) return false;
  recs.set(r.id, { ...r, deleted: row.deleted || r.deleted });
  return true;
}

export async function pull() {
  if (!sb || !household) return;
  let q = sb.from('records').select('id,data,deleted,updated_at').eq('household_id', household).order('updated_at', { ascending: true }).limit(5000);
  if (meta.lastSync) q = q.gt('updated_at', meta.lastSync);
  const { data, error } = await q;
  if (error) { console.warn(error); return; }
  let changed = false;
  for (const row of data) { changed = merge(row) || changed; if (!meta.lastSync || row.updated_at > meta.lastSync) meta.lastSync = row.updated_at; }
  if (!data.length) meta.lastSync = meta.lastSync || new Date(0).toISOString();
  save(); if (changed) emit();
}

// ---------- autenticação ----------
export async function init() {
  load();
  if (!CONFIG.supabaseUrl || !CONFIG.supabaseAnonKey) return { mode: 'local' };
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.47.10');
  sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  const { data } = await sb.auth.getSession();
  user = data.session?.user || null;
  if (!user) return { mode: 'login' };
  return afterLogin();
}

async function afterLogin() {
  const { data, error } = await sb.rpc('join_household');
  if (error || !data) return { mode: 'denied', error: error?.message };
  if (household && household !== data) { recs.clear(); queue = []; meta = { lastSync: null }; save(); }
  household = data;
  localStorage.setItem('fin:household', household);
  await pull(); await flush();
  if (channel) sb.removeChannel(channel);
  channel = sb.channel('records-' + household)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: `household_id=eq.${household}` }, (p) => { if (p.new && merge(p.new)) { save(); emit(); } })
    .subscribe();
  window.addEventListener('online', () => { flush(); pull(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { pull(); flush(); } });
  return { mode: 'ok' };
}

export async function signIn(email, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(traduz(error.message));
  user = data.user; return afterLogin();
}
export async function signUp(email, password) {
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('#')[0] } });
  if (error) throw new Error(traduz(error.message));
  if (!data.session) return { mode: 'confirm' };
  user = data.user; return afterLogin();
}
export async function resetPassword(email) {
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] });
  if (error) throw new Error(traduz(error.message));
}
export async function updatePassword(pw) { const { error } = await sb.auth.updateUser({ password: pw }); if (error) throw new Error(traduz(error.message)); }
export async function signOut() { await sb?.auth.signOut(); localStorage.removeItem(CACHE); localStorage.removeItem(QUEUE); localStorage.removeItem(META); location.reload(); }
export function onAuthRecovery(cb) { sb?.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') cb(); }); }

function traduz(m) {
  if (/Invalid login/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(m)) return 'Este e-mail já tem cadastro. Use "Entrar".';
  if (/Password should be/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/Email not confirmed/i.test(m)) return 'Confirme o e-mail pelo link que chegou na sua caixa de entrada.';
  return m;
}

// ---------- exportação ----------
export function exportAll() { return [...recs.values()]; }
export function importAll(list) {
  const valid = list.filter((r) => r && r.id && r.rt);
  putMany(valid.map((r) => ({ ...r })));
  return valid.length;
}
