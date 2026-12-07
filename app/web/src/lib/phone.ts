// EDN-03 the phone app feels native: works with a weak signal, keeps entries made offline and sends them later, opens instantly
// from the last figures it saw, and turns on push notifications. Used by screens/mobile.tsx only.
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

/* ---------------- a tiny IndexedDB store (entries waiting, last figures seen) ---------------- */
const DB = 'numera-phone';
let dbp: Promise<IDBDatabase> | null = null;
const idb = () => dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('queue', { keyPath: 'id' }); r.result.createObjectStore('cache', { keyPath: 'url' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const d = await idb();
  return new Promise((ok, no) => { const t = d.transaction(store, mode); const s = t.objectStore(store); const r = fn(s); t.oncomplete = () => ok((r as IDBRequest | undefined)?.result as T); t.onerror = () => no(t.error); });
}
const hasIdb = () => typeof indexedDB !== 'undefined';

/* ---------------- who is signed in (the app opens offline as the last person) ---------------- */
let user = '';
export function setPhoneUser(me: { email: string; name: string; role: string | null }) { user = me.email; try { localStorage.setItem('nm_m_me', JSON.stringify(me)); } catch { /* private mode */ } }
/** The last signed-in person on this phone, used only when the server cannot be reached at all. */
export function offlineMe() { try { const s = localStorage.getItem('nm_m_me'); return s ? JSON.parse(s) : null; } catch { return null; } }
/** Sign-out and company change: forget figures; entries waiting stay only if the person chose to keep them. */
export async function forgetPhone(keepQueue = false) {
  try { localStorage.removeItem('nm_m_me'); } catch { /* */ }
  if (!hasIdb()) return;
  await tx('cache', 'readwrite', s => s.clear()).catch(() => {});
  if (!keepQueue) { await tx('queue', 'readwrite', s => s.clear()).catch(() => {}); changed(); }
}
export const clearFigures = () => hasIdb() ? tx('cache', 'readwrite', s => s.clear()).catch(() => {}) : Promise.resolve();

/* ---------------- last figures seen: show them at once, then refresh ---------------- */
/** Like useLoad, but opens with the figures last seen on this phone and says when they are from if the server cannot be reached. */
export function useCached<T = any>(url: string | null) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState(''); const [stale, setStale] = useState<number | null>(null);
  const reload = useCallback(() => {
    if (!url) return;
    const k = user + ' ' + url; let fresh = false;
    if (hasIdb()) tx<any>('cache', 'readonly', s => s.get(k)).then(c => { if (c && !fresh) { setData(c.data); setStale(c.at); } }).catch(() => {});
    api<T>(url).then(d => { fresh = true; setData(d); setErr(''); setStale(null); if (hasIdb()) tx('cache', 'readwrite', s => s.put({ url: k, at: Date.now(), data: d })).catch(() => {}); })
      .catch(e => { if (netDown(e)) { if (hasIdb()) tx<any>('cache', 'readonly', s => s.get(k)).then(c => { if (c) { setData(c.data); setStale(c.at); } else setErr('No signal. Open this once with signal to keep a copy on the phone.'); }).catch(() => setErr(e.message)); else setErr('No signal'); } else setErr(e.message); });
  }, [url]);
  useEffect(reload, [reload]);
  return { data, err, reload, stale };
}
/** A fetch that never reached the server (no signal, server down), as opposed to the server saying no. */
export const netDown = (e: any) => (typeof navigator !== 'undefined' && navigator.onLine === false) || e instanceof TypeError || /Failed to fetch|NetworkError|Load failed|: (502|503|504)$/.test(String(e?.message || ''));

/* ---------------- entries waiting to be sent ---------------- */
/** One request of an entry. `{0}` in the address is the id the first step got back (a claim, then its receipts, then submit). */
export type Step = { method: 'POST' | 'PUT'; url: string; body?: unknown; key: string };
export type Job = { id: string; user: string; at: number; label: string; steps: Step[]; done: any[]; error?: string; tries: number };
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(f => f());
const newKey = () => (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^A-Za-z0-9_-]/g, '');
export const queued = async (): Promise<Job[]> => hasIdb() ? ((await tx<Job[]>('queue', 'readonly', s => s.getAll()).catch(() => [])) || []).filter(j => j.user === user).sort((a, b) => a.at - b.at) : [];
const save = (j: Job) => tx('queue', 'readwrite', s => s.put(j)).then(changed);
export const removeJob = (id: string) => tx('queue', 'readwrite', s => s.delete(id)).then(changed);
export function useQueue() {
  const [jobs, setJobs] = useState<Job[]>([]);
  useEffect(() => { const f = () => { queued().then(setJobs); }; f(); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return jobs;
}

class HttpError extends Error { constructor(msg: string, public status: number) { super(msg); } }
async function runStep(st: Step, done: any[]) {
  const url = st.url.replace(/\{(\d+)\}/g, (_, i) => encodeURIComponent(done[Number(i)]?.id ?? ''));
  const r = await fetch(url, { method: st.method, headers: { 'content-type': 'application/json', 'x-numera-key': st.key }, body: JSON.stringify(st.body ?? {}) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 409 && j.busy) throw new TypeError('busy');   // the first send is still being saved: like no signal, try later
  if ([502, 503, 504].includes(r.status)) throw new TypeError('server away');
  if (!r.ok) throw new HttpError(r.status === 401 ? 'Sign in again to send this' : j.error || `Failed (${r.status})`, r.status);
  return j;
}
async function runJob(j: Job) { while (j.done.length < j.steps.length) j.done.push(await runStep(j.steps[j.done.length], j.done)); return j.done; }

/**
 * Saves an entry now, or keeps it on the phone when there is no signal and sends it by itself later.
 * Every step carries a key, so an entry is never saved twice however often it is sent. Returns the server's answers, or null when kept.
 * The server saying no (a wrong amount, a closed period) is thrown as now, so the person can correct it.
 */
export async function saveOrKeep(label: string, steps: Omit<Step, 'key'>[]): Promise<any[] | null> {
  const j: Job = { id: newKey(), user, at: Date.now(), label, steps: steps.map(s => ({ ...s, key: newKey() })), done: [], tries: 0 };
  if (navigator.onLine === false) { await keep(j); return null; }
  try { return await runJob(j); }
  catch (e: any) {
    if (e instanceof HttpError) { if (j.done.length) { j.error = e.message; await keep(j); } throw e; }   // a later step refused: keep the rest for the person to see
    await keep(j); return null;
  }
}
async function keep(j: Job) {
  if (!hasIdb()) throw new Error('No signal, and this browser cannot keep entries. Try again with signal.');
  await save(j);
  try { const reg: any = await navigator.serviceWorker?.ready; await reg?.sync?.register('numera-queue'); } catch { /* background sync not offered */ }
}

let flushing: Promise<{ sent: number; failed: number }> | null = null;
/** Sends what is waiting, oldest first. Stops at the first sign of no signal; a refused entry stays with its reason. */
export function flushQueue(): Promise<{ sent: number; failed: number }> {
  return flushing ??= (async () => {
    let sent = 0, failed = 0;
    try {
      for (const j of await queued()) {
        if (j.error) continue;   // BUG-38: a refused entry waits for the person (Send Now or Remove), not every minute
        try { await runJob(j); await removeJob(j.id); sent++; }
        catch (e: any) {
          if (!(e instanceof HttpError)) { await save(j); break; }
          j.error = e.message; j.tries++; await save(j); failed++;
          if (e.status === 401) break;
        }
      }
    } finally { flushing = null; }
    return { sent, failed };
  })();
}
/** Clears a refused entry's reason so the next send tries it again. */
export async function retryJob(j: Job) { j.error = undefined; await save(j); return flushQueue(); }

/** Sends waiting entries when the signal comes back, when the app comes to the front, when the service worker asks, and every minute. */
export function startQueue(onSent: (r: { sent: number; failed: number }) => void) {
  const go = () => { if (navigator.onLine !== false) flushQueue().then(r => { if (r.sent || r.failed) onSent(r); }).catch(() => {}); };
  const vis = () => { if (document.visibilityState === 'visible') go(); };
  const msg = (e: MessageEvent) => { if (e.data === 'numera-flush') go(); else if (typeof e.data?.go === 'string' && e.data.go.startsWith(location.origin + '/')) location.href = e.data.go; };
  addEventListener('online', go); document.addEventListener('visibilitychange', vis); navigator.serviceWorker?.addEventListener('message', msg);
  const t = setInterval(go, 60000); go();
  return () => { removeEventListener('online', go); document.removeEventListener('visibilitychange', vis); navigator.serviceWorker?.removeEventListener('message', msg); clearInterval(t); };
}
export function useOnline() {
  const [on, setOn] = useState(typeof navigator === 'undefined' || navigator.onLine !== false);
  useEffect(() => { const a = () => setOn(true), b = () => setOn(false); addEventListener('online', a); addEventListener('offline', b); return () => { removeEventListener('online', a); removeEventListener('offline', b); }; }, []);
  return on;
}

/* ---------------- push notifications ---------------- */
export type PushState = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on';
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
export async function pushState(): Promise<PushState> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return ios() && !standalone() ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}
const keyBytes = (b64: string) => { const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)); return Uint8Array.from(s, c => c.charCodeAt(0)); };
async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Failed (${r.status})`); return j;
}
export async function pushOn() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications were not allowed. Allow them for Numera in the phone\'s settings.');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api<{ key: string }>('/api/push/key');
  let sub = await reg.pushManager.getSubscription();
  const same = sub && (sub.options?.applicationServerKey ? btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === key : true);
  if (sub && !same) { await sub.unsubscribe(); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  await post('/api/push/subscribe', { ...sub.toJSON(), device: deviceName() });
}
export async function pushOff() {
  const reg = await navigator.serviceWorker.getRegistration(); const sub = await reg?.pushManager.getSubscription();
  if (sub) { await post('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
}
export const pushTest = () => post('/api/push/test', {});
const deviceName = () => { const u = navigator.userAgent; return (/iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android phone' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows computer' : 'Browser') + (/Chrome\//.test(u) ? ' · Chrome' : /Firefox\//.test(u) ? ' · Firefox' : /Safari\//.test(u) ? ' · Safari' : ''); };

/* ---------------- install as an app ---------------- */
let installEvt: any = null;
const installListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e: any) => { e.preventDefault(); installEvt = e; installListeners.forEach(f => f()); });
  addEventListener('appinstalled', () => { installEvt = null; installListeners.forEach(f => f()); });
}
/** 'prompt' = Android/desktop can install with one tap; 'ios' = show the Share › Add to Home Screen steps; null = installed or not possible. */
export function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick(n => n + 1); installListeners.add(f); return () => { installListeners.delete(f); }; }, []);
  const kind: 'prompt' | 'ios' | null = standalone() ? null : installEvt ? 'prompt' : ios() ? 'ios' : null;
  return { kind, install: async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; tick(n => n + 1); } };
}
export const isStandalone = standalone;
export const buzz = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* */ } };
