// Sign-in: scrypt password hashes, server-side sessions in an httpOnly cookie,
// lockout after repeated failures, login history. Settings come from setting_default (sec.*).
import { PORTAL_OPEN } from './routes/portal.ts';
import { SYNC_OPEN } from './routes/sync.ts';
import { DESKTOP_OPEN } from './routes/desktop.ts';
import { MKT_OPEN } from './mkt/index.ts';
import { WA_OPEN } from './wa/index.ts';
import { APT_OPEN } from './apt/index.ts';
import { scrypt as _scrypt, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { scope } from './lib/scope.ts';
import { accountState, sessionExtras } from './lib/console.ts';
import { loginBlock, accessSummary } from './routes/access.ts';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const N = 16384, R = 8, P = 1, LEN = 64;
export const COOKIE = 'nm_sid';

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, LEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function verifyPassword(pw: string, stored: string | null): Promise<boolean> {
  if (!stored?.startsWith('scrypt$')) return false;
  const [, n, r, p, s, k] = stored.split('$');
  const want = Buffer.from(k, 'base64');
  const got = await scrypt(pw, Buffer.from(s, 'base64'), want.length, { N: +n, r: +r, p: +p, maxmem: 64 * 1024 * 1024 });
  return timingSafeEqual(want, got);
}
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

async function policy(db: pg.Pool) {
  const r = await db.query(`select key, value from setting_default where key like 'sec.%'`);
  const v = Object.fromEntries(r.rows.map(x => [x.key, x.value]));
  return { minLen: +(v['sec.password_min_length'] ?? 10), lockAfter: +(v['sec.lockout_after'] ?? 5), idleMin: +(v['sec.session_timeout_min'] ?? 30) };
}
export function passwordProblem(pw: string, minLen: number): string | null {
  if (typeof pw !== 'string' || pw.length < minLen) return `Password must be at least ${minLen} characters`;
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Password must have letters and numbers';
  return null;
}

export type SessionUser = { id: string; email: string; name: string; tenant_id: string; company_id: string | null; role: string | null; session_id: string; api_scope?: 'read' | 'write' };
declare module 'fastify' { interface FastifyRequest { user?: SessionUser } }

export async function currentUser(db: pg.Pool, req: FastifyRequest): Promise<SessionUser | undefined> {
  const tok = req.cookies?.[COOKIE];
  // PLT-08: an API key (Authorization: Bearer nmk_...) acts as the user who made it, in its company, with its scope.
  const bearer = /^Bearer (nmk_[A-Za-z0-9_-]{20,})$/.exec(String(req.headers.authorization || ''))?.[1];
  if (!tok && bearer) {
    const r = await db.query(`update api_key k set last_used_at = now() from app_user u
        where k.token_hash = $1 and k.revoked_at is null and u.id = k.user_id and u.status = 'active'
        returning u.id, u.email, u.name, u.tenant_id, k.company_id, null::uuid session_id, k.scope api_scope,
          (select r.code from user_company uc join role r on r.id = uc.role_id where uc.user_id = u.id and uc.company_id = k.company_id) role`, [sha(bearer)]);
    return r.rows[0];
  }
  if (!tok) return;
  const { idleMin } = await policy(db);
  const r = await db.query(`
    update app_session s set last_seen_at = now()
    from app_user u
    where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now()
      and s.last_seen_at > now() - make_interval(mins => $2) and u.id = s.user_id and u.status = 'active'
    returning u.id, u.email, u.name, u.tenant_id, s.company_id, s.id session_id,
      (select r.code from user_company uc join role r on r.id = uc.role_id where uc.user_id = u.id and uc.company_id = s.company_id) role`, [sha(tok), idleMin]);
  return r.rows[0];
}

export function registerAuth(app: FastifyInstance, db: pg.Pool) {
  const cookieOpts = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' };

  app.post<{ Body: { email?: string; password?: string } }>('/api/auth/login', async (req, reply) => {
    const email = String(req.body?.email || '').trim().toLowerCase(), pw = String(req.body?.password || '');
    const { lockAfter } = await policy(db);
    const u = (await db.query('select * from app_user where email = $1', [email])).rows[0];
    const log = (ok: boolean, reason: string | null) => db.query('insert into login_event (email, user_id, ok, reason, ip) values ($1,$2,$3,$4,$5)', [email || '-', u?.id ?? null, ok, reason, req.ip]);
    const fail = async (reason: string, msg: string) => { await log(false, reason); return reply.code(401).send({ error: msg }); };
    if (!u) return fail('unknown_user', 'Email or password is wrong');
    if (u.status === 'locked') return fail('locked', 'This user is locked after too many wrong passwords. Ask the owner to unlock it.');
    if (u.status !== 'active') return fail('disabled', 'This user cannot sign in');
    { const st = await accountState(db, u.tenant_id); if (st.blocked) return fail('account_blocked', st.blocked); }   // CON-02: account on hold or demo ended
    if (!(await verifyPassword(pw, u.password_hash))) {
      const n = (await db.query(`update app_user set failed_logins = failed_logins + 1,
        status = case when failed_logins + 1 >= $2 then 'locked' else status end where id = $1 returning failed_logins, status`, [u.id, lockAfter])).rows[0];
      if (n.status === 'locked') {
        await db.query(`insert into audit_log (tenant_id, user_id, entity, entity_id, action, after) values ($1,$2::uuid,'app_user',$2::text,'update','{"status":"locked","reason":"failed sign-ins"}')`, [u.tenant_id, u.id]);
        return fail('locked', 'Too many wrong passwords. This user is now locked.');
      }
      return fail('bad_password', `Email or password is wrong (${lockAfter - n.failed_logins} tries left)`);
    }
    // USR-01: validity dates, days, hours and allowed addresses set by the owner
    const blocked = await loginBlock(db, u.id, req.ip); if (blocked) return fail('not_allowed', blocked);
    // Open the company used last; else the first one the user was given.
    const company = (await db.query(`select uc.company_id from user_company uc join company c on c.id = uc.company_id where uc.user_id = $1
      order by (select max(s.created_at) from app_session s where s.user_id = $1 and s.company_id = uc.company_id) desc nulls last, c.created_at limit 1`, [u.id])).rows[0]?.company_id ?? null;
    const token = randomBytes(32).toString('base64url');
    await db.query(`insert into app_session (token_hash, user_id, company_id, expires_at, ip, user_agent) values ($1,$2,$3, now() + interval '12 hours', $4, $5)`,
      [sha(token), u.id, company, req.ip, String(req.headers['user-agent'] || '').slice(0, 300)]);
    await db.query('update app_user set failed_logins = 0, last_login_at = now() where id = $1', [u.id]);
    await db.query(`insert into audit_log (tenant_id, company_id, user_id, entity, entity_id, action) values ($1,$2,$3::uuid,'app_user',$3::text,'login')`, [u.tenant_id, company, u.id]);
    await log(true, null);
    reply.setCookie(COOKIE, token, { ...cookieOpts, maxAge: 12 * 3600 });
    return { ok: true, user: { email: u.email, name: u.name } };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const tok = req.cookies?.[COOKIE];
    if (tok) await db.query('update app_session set revoked_at = now() where token_hash = $1', [sha(tok)]);
    reply.clearCookie(COOKIE, cookieOpts);
    return { ok: true };
  });

  app.get('/api/auth/me', async (req, reply) => {
    const u = await currentUser(db, req);
    if (!u) return reply.code(401).send({ error: 'Not signed in' });
    const st = await accountState(db, u.tenant_id); if (st.blocked) return reply.code(401).send({ error: st.blocked, account_blocked: true });
    return { user: { ...u, ...(await sessionExtras(db, u)) }, access: await accessSummary(db, u) };   // CON-03: modules_off, groups_off, account, console_role
  });

  app.post<{ Body: { current?: string; next?: string } }>('/api/auth/password', async (req, reply) => {
    const u = await currentUser(db, req); if (!u) return reply.code(401).send({ error: 'Not signed in' });
    const row = (await db.query('select password_hash from app_user where id = $1', [u.id])).rows[0];
    if (!(await verifyPassword(String(req.body?.current || ''), row.password_hash))) return reply.code(400).send({ error: 'Current password is wrong' });
    const { minLen } = await policy(db);
    const bad = passwordProblem(String(req.body?.next || ''), minLen); if (bad) return reply.code(400).send({ error: bad });
    await db.query('update app_user set password_hash = $2, password_changed_at = now() where id = $1', [u.id, await hashPassword(String(req.body!.next))]);
    await db.query('update user_setting set must_change = false where user_id = $1', [u.id]);
    await db.query('update app_session set revoked_at = now() where user_id = $1 and id <> $2 and revoked_at is null', [u.id, u.session_id]);
    await db.query(`insert into audit_log (tenant_id, user_id, entity, entity_id, action, after) values ($1,$2::uuid,'app_user',$2::text,'update','{"password":"changed"}')`, [u.tenant_id, u.id]);
    return { ok: true };
  });

  // Every /api route except these needs a signed-in user
  const open = new Set(['/api/health', '/api/progress', '/api/auth/login', '/api/auth/logout', '/api/auth/me', ...PORTAL_OPEN, ...SYNC_OPEN, ...DESKTOP_OPEN, ...MKT_OPEN, ...WA_OPEN, ...APT_OPEN]);
  // INV-14: a request runs in its own scope; a user limited to some godowns carries that list down to every stock move.
  app.addHook('onRequest', (_req, _reply, done) => scope.run({}, done));
  app.addHook('preHandler', async (req, reply) => {
    const path = req.routeOptions.url || '';
    if (!path.startsWith('/api') || open.has(path) || path.startsWith('/api/cp/')) return;   // CPT: the customer portal checks its own sign-in (cportal/core.ts)
    const u = await currentUser(db, req);
    if (!u) return reply.code(401).send({ error: 'Not signed in' });
    req.user = u;
    if (u.api_scope) {   // keys cannot manage keys or users; a read key only reads
      if (!u.role) return reply.code(403).send({ error: 'The user of this key no longer has access to the company' });
      if (/^\/api\/(integrations|users|access|auth|session|backups|sync|desktop|split|company\/split|dsc|inventory\/access)/.test(path) || /^\/api\/companies$/.test(path) || (path === '/api/period/lock' && req.method !== 'GET')) return reply.code(403).send({ error: 'Not available with an API key' });
      if (u.api_scope === 'read' && req.method !== 'GET') return reply.code(403).send({ error: 'This API key can only read' });
    }
    if (u.company_id && u.role !== 'owner') {
      const g = (await db.query('select array_agg(godown_id) g from user_godown where user_id = $1 and company_id = $2', [u.id, u.company_id])).rows[0].g;
      const st = scope.getStore(); if (st) st.godowns = g?.length ? g : null;
    }
  });
}
