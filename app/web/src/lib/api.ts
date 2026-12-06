// Data access for screens. Normally calls the Numera API.
// In the published one-file copy (no server) it reads embedded data, then live updates
// pushed to the page's data store (doc progress/current) replace the progress figures.
declare global {
  interface Window { NUMERA_SNAPSHOT?: Record<string, any>; claude?: { use(name: string): Promise<any> } }
}

export const snapshot = () => window.NUMERA_SNAPSHOT;

export async function api<T = any>(path: string): Promise<T> {
  const s = snapshot();
  if (s && s[path]) return s[path];
  const r = await fetch(path, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

type Listener = () => void;
const listeners = new Set<Listener>();
export const onLive = (fn: Listener) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

function applyLive(d: any) {
  const S = snapshot(); if (!S || !d?.summary || !Array.isArray(d.stages)) return;
  const base = S['/api/progress'];
  const empty = () => Object.fromEntries(base.steps.map((x: any) => [x.key, { done: false, detail: [], missing: [] }]));
  const f = d.f || {};
  const { f: _f, ...rest } = d;
  S['/api/progress'] = {
    steps: base.steps, source: base.source, ...rest,
    tests: { ranAt: d.tests?.ranAt, results: (d.tests?.results || []).map((t: any) => ({ ms: 0, ...t })) },
    features: base.features.map((x: any) => f[x.id]
      ? { ...x, pct: f[x.id].pct, status: f[x.id].status, steps: { ...empty(), ...f[x.id].steps } }
      : { ...x, pct: 0, status: 'not_started', steps: empty() }),
  };
  S.at = d.generatedAt; S.live = true;
  listeners.forEach(fn => fn());
}

export async function startLive() {
  if (!snapshot()) return;
  try {
    const db = await window.claude?.use?.('db'); if (!db) return;
    db.doc('progress/current').onSnapshot((s: any) => { if (s.exists) applyLive(s.data()); }, () => {});
    // small, frequent: what Claude is working on right now
    db.doc('progress/now').onSnapshot((s: any) => {
      const S = snapshot(); if (!s.exists || !S) return;
      S['/api/progress'] = { ...S['/api/progress'], now: s.data() }; S.live = true;
      listeners.forEach(fn => fn());
    }, () => {});
  } catch { /* stays on embedded figures */ }
}

export const inr = (n: number, d = 0) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
/** UX-06: money with the minus before the rupee sign: -₹3,54,509, never ₹-3,54,509. */
export const rupee = (n: number, d = 0) => (Number(n) < 0 ? '-₹' : '₹') + inr(Math.abs(Number(n) || 0), d);
