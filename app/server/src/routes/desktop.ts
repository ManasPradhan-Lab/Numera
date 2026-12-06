// Desktop edition (EDN-03/04/05): routes that exist only when Numera runs as the installed app on a computer.
// - First run: make the owner's sign-in and the first company (the desktop starts with an empty database, no demo data).
// - This computer: where the data is kept, the mode (this computer only, or office server for the LAN), addresses for other PCs.
// - Cloud copy: off unless the owner turns it on with a sync key from the cloud app; uploads an encrypted backup when the
//   books changed, and a new computer can restore the latest copy.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { networkInterfaces, hostname } from 'node:os';
import { Bad, companyOf, audit, h, str } from './common.ts';
import { hashPassword, passwordProblem } from '../auth.ts';
import { makeBackup, readBackup, restoreAsCopy } from '../lib/backup.ts';
import { sealCopy, openCopy } from '../lib/synccrypt.ts';

export type SyncConfig = { on: boolean; url: string; key: string; company_id: string | null; every_hours: number; last_at: string | null; last_marker: string | null; last_error: string | null; last_size: number | null };
export type DeskConfig = { db_password: string; session_secret: string; pg_port: number; app_port: number; mode: 'local' | 'server'; anthropic_api_key: string; sync: SyncConfig };
export type DesktopCtx = { dataDir: string; config: DeskConfig; save: () => void; version: string; port: () => number };
export const DESKTOP_OPEN = ['/api/first-run'];

/** Private (office network) addresses only: 10/8, 172.16/12, 192.168/16, 100.64/10 (CGNAT), loopback, link-local, IPv6 ULA. */
export function isPrivateIp(ip: string) {
  const a = ip.replace(/^::ffff:/, '');
  if (a === '::1' || a === '127.0.0.1' || a.startsWith('127.')) return true;
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(a);
  if (m) { const [x, y] = [+m[1], +m[2]]; return x === 10 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || (x === 169 && y === 254) || (x === 100 && y >= 64 && y <= 127); }
  const l = a.toLowerCase(); return l.startsWith('fe80:') || l.startsWith('fc') || l.startsWith('fd');
}
export const lanAddresses = () => Object.values(networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n!.address);

export async function firstRunNeeded(db: pg.Pool | pg.PoolClient) {
  return !(await db.query(`select 1 from app_user where password_hash is not null limit 1`)).rowCount;
}
/** The first owner and company on a fresh desktop. */
export async function firstOwner(db: pg.Pool, b: any) {
  const name = str(b.name, 80), email = str(b.email, 120).toLowerCase(), company = str(b.company, 120), pw = String(b.password ?? '');
  if (!name || !company) throw new Bad('Enter your name and the business name');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Bad('Enter a valid email: it is your sign-in name');
  const bad = passwordProblem(pw, 10); if (bad) throw new Bad(bad);
  const state = /^\d{2}$/.test(String(b.state)) ? String(b.state) : '27';
  const cons = ['proprietor', 'partnership', 'llp', 'pvt_ltd', 'public_ltd', 'opc', 'huf', 'trust', 'society', 'aop'].includes(b.constitution) ? b.constitution : 'proprietor';
  const from = /^\d{4}-\d{2}-\d{2}$/.test(String(b.books_from)) ? b.books_from : `${new Date().getMonth() < 3 ? new Date().getFullYear() - 1 : new Date().getFullYear()}-04-01`;
  const cl = await db.connect();
  try {
    await cl.query('begin');
    if (!(await firstRunNeeded(cl))) throw new Bad('Numera on this computer is already set up; sign in', 409);
    const t = (await cl.query(`insert into tenant (name) values ($1) returning id`, [company])).rows[0].id;
    const u = (await cl.query(`insert into app_user (tenant_id, email, name, status, password_hash, password_changed_at) values ($1,$2,$3,'active',$4, now()) returning id`, [t, email, name, await hashPassword(pw)])).rows[0].id;
    const c = (await cl.query(`select create_company($1,$2,$3,$4,$5) id`, [t, company, cons, state, from])).rows[0].id;
    await cl.query(`insert into user_company (user_id, company_id, role_id) select $1, $2, id from role where tenant_id is null and code = 'owner'`, [u, c]);
    await cl.query(`insert into audit_log (tenant_id, company_id, user_id, entity, entity_id, action, after) values ($1,$2,$3,'company',$4,'insert',$5)`, [t, c, u, String(c), JSON.stringify({ first_run: true, company })]);
    await cl.query('commit');
    return { tenant_id: t, user_id: u, company_id: c, email };
  } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
}

/** Something that changes whenever the company's books change: the audit trail's count and latest time. */
export async function changeMarker(db: pg.Pool, c: string) {
  return (await db.query(`select count(*) || '/' || coalesce(max(at)::text, '') m from audit_log where company_id = $1`, [c])).rows[0].m as string;
}

export function registerDesktop(app: FastifyInstance, db: pg.Pool, ctx: DesktopCtx) {
  const owner = (req: any) => { if (req.user?.role !== 'owner') throw new Bad('Only the owner can change this', 403); };
  // EDN-04: as an office server, only computers on the office network may connect.
  if (ctx.config.mode === 'server') app.addHook('onRequest', async (req, reply) => { if (!isPrivateIp(req.ip)) return reply.code(403).send({ error: 'Only computers on the office network can use this Numera server' }); });

  app.get('/api/first-run', h(async () => ({ needed: await firstRunNeeded(db), desktop: true })));
  app.post('/api/first-run', h(async (req) => { const r = await firstOwner(db, req.body || {}); return { ok: true, email: r.email }; }));

  const info = () => {
    const s = ctx.config.sync;
    return { desktop: true, ai_key_set: !!ctx.config.anthropic_api_key, version: ctx.version, data_dir: ctx.dataDir, mode: ctx.config.mode, port: ctx.port(), computer: hostname(),
      addresses: ctx.config.mode === 'server' ? lanAddresses().map(a => `http://${a}:${ctx.port()}`) : [],
      sync: { on: s.on, url: s.url, key_set: !!s.key, key_hint: s.key ? s.key.slice(0, 8) + '…' : null, company_id: s.company_id, every_hours: s.every_hours, last_at: s.last_at, last_error: s.last_error, last_size: s.last_size } };
  };
  app.get('/api/desktop', h(async () => info()));
  // The AI service key for this computer (AI helpers): kept in config.json on this computer only.
  app.put('/api/desktop/ai-key', h(async (req) => {
    owner(req); const k = str(req.body?.key, 200);
    if (k && !/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k)) throw new Bad('That does not look like an Anthropic API key (it starts with sk-ant-)');
    ctx.config.anthropic_api_key = k; ctx.save();
    if (k) process.env.ANTHROPIC_API_KEY = k; else delete process.env.ANTHROPIC_API_KEY;
    await audit(db, req, 'desktop', 'ai_key', 'update', null, { set: !!k }); return info();
  }));
  app.put('/api/desktop/mode', h(async (req) => {
    owner(req); const m = req.body?.mode; if (m !== 'local' && m !== 'server') throw new Bad('Choose this computer only, or office server');
    const before = ctx.config.mode; ctx.config.mode = m; ctx.save();
    await audit(db, req, 'desktop', 'mode', 'update', { mode: before }, { mode: m });
    return { ...info(), restart: before !== m };
  }));

  // ---- EDN-05 cloud copy (desktop side) ----
  const cloud = async (s: { url: string; key: string }, method: string, path: string, body?: any) => {
    const base = s.url.replace(/\/+$/, ''); if (!/^https?:\/\//.test(base)) throw new Bad('Enter the cloud address, like https://books.example.com');
    let r: Response;
    try { r = await fetch(base + path, { method, headers: { authorization: `Bearer ${s.key}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(120_000) }); }
    catch { throw new Bad('Could not reach the cloud address. Check the internet connection and the address.', 503); }
    const j: any = await r.json().catch(() => ({})); if (!r.ok) throw new Bad(j.error || `The cloud answered ${r.status}`, r.status === 401 ? 401 : 502); return j;
  };
  async function pushNow(force: boolean) {
    const s = ctx.config.sync; if (!s.key || !s.url || !s.company_id) throw new Bad('Turn the cloud copy on first', 409);
    const marker = await changeMarker(db, s.company_id);
    if (!force && marker === s.last_marker) return { skipped: true, reason: 'No change since the last copy' };
    try {
      const b = await makeBackup(db, s.company_id); const sealed = sealCopy(b.buf, s.key);
      const { createHash } = await import('node:crypto');
      const r = await cloud(s, 'POST', '/api/sync/upload', { data: sealed.toString('base64'), sha256: createHash('sha256').update(sealed).digest('hex'), source_name: b.company, device: hostname(), made_at: new Date().toISOString() });
      Object.assign(s, { last_at: new Date().toISOString(), last_marker: marker, last_error: null, last_size: r.size }); ctx.save();
      return { ok: true, size: r.size, rows: b.rows };
    } catch (e: any) { s.last_error = e.message; ctx.save(); throw e; }
  }
  app.put('/api/desktop/sync', h(async (req) => {
    owner(req); const b: any = req.body || {}; const s = ctx.config.sync;
    if (b.on === false) { s.on = false; ctx.save(); await audit(db, req, 'desktop', 'sync', 'update', null, { on: false }); return info(); }
    const url = str(b.url, 200) || s.url; const key = str(b.key, 120) || s.key;
    if (!url || !key) throw new Bad('Enter the cloud address and the sync key');
    const p = await cloud({ url, key }, 'GET', '/api/sync/ping');
    Object.assign(s, { on: true, url, key, company_id: companyOf(req), every_hours: Math.min(Math.max(Number(b.every_hours) || s.every_hours || 6, 1), 168), last_error: null }); ctx.save();
    await audit(db, req, 'desktop', 'sync', 'update', null, { on: true, url, cloud_company: p.company });
    return { ...info(), cloud_company: p.company };
  }));
  app.post('/api/desktop/sync/now', h(async (req) => { owner(req); return pushNow(true); }));
  // A new computer: fetch the latest copy with a sync key and put it back as a company here.
  app.post('/api/desktop/sync/restore', h(async (req) => {
    owner(req); const b: any = req.body || {}; const s = { url: str(b.url, 200) || ctx.config.sync.url, key: str(b.key, 120) || ctx.config.sync.key };
    if (!s.url || !s.key) throw new Bad('Enter the cloud address and the sync key');
    const got = await cloud(s, 'GET', '/api/sync/latest');
    let doc: any; try { doc = readBackup(openCopy(Buffer.from(got.data, 'base64'), s.key)); } catch (e: any) { throw new Bad(e.message, 422); }
    const name = str(b.name, 120) || `${doc.company.name} (from cloud)`;
    if ((await db.query('select 1 from company where tenant_id = $1 and lower(name) = lower($2)', [req.user.tenant_id, name])).rowCount) throw new Bad(`A company called ${name} is already here; give another name`, 409);
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const r = await restoreAsCopy(cl, doc, req.user.tenant_id, name, req.user.id, { otherAccount: true });
      await cl.query(`insert into user_company (user_id, company_id, role_id) select $1, $2, id from role where tenant_id is null and code = 'owner' on conflict do nothing`, [req.user.id, r.companyId]);
      await cl.query('commit');
      await audit(db, req, 'company', r.companyId, 'insert', null, { restored_from_cloud: doc.company.id, made_at: doc.made_at, rows: r.rows });
      return { company_id: r.companyId, name, rows: r.rows, made_at: doc.made_at };
    } catch (e: any) { await cl.query('rollback').catch(() => {}); throw e instanceof Bad ? e : new Bad('The copy could not be restored: ' + e.message, 422); }
    finally { cl.release(); }
  }));

  // Every 15 minutes: when the copy is on and due, and the books changed, upload.
  const tick = async () => {
    const s = ctx.config.sync; if (!s.on || !s.key || !s.company_id) return;
    if (s.last_at && Date.now() - Date.parse(s.last_at) < s.every_hours * 3600_000) return;
    try { const r: any = await pushNow(false); if (r.ok) app.log.info({ size: r.size }, 'cloud copy uploaded'); } catch (e) { app.log.warn(e, 'cloud copy failed'); }
  };
  const t = setInterval(tick, 15 * 60_000); t.unref(); app.addHook('onClose', async () => clearInterval(t));
}
