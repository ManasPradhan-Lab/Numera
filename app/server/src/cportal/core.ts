// CPT-01 Customer sign-ins and the shared pieces of the customer portal (Sales › Customer Portal).
// A customer's people sign in with e-mail and password at #/customer (separate from the business's users): staff invite them
// (one-time link to set the password, 7 days), a customer admin adds colleagues (up to 10), one e-mail may sign in to several
// companies of the seller (choose one). Lockout after 5 wrong tries for 15 minutes; session 12 hours, ends after 60 idle minutes.
// Each session carries its own portal link (portal_link.session) so the subscription and rental pieces, built on private links,
// work in the same sign-in without the browser ever holding a link token (the cookie is httpOnly).
// Everything a customer may call is under /api/cp/ (no business sign-in; checked here). Staff calls are under /api/cportal/.
// The portal talks to the books only through cportal/books.ts, so it can be sold alone (with a connector) or in the full ERP.
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { hashPassword, verifyPassword, passwordProblem } from '../auth.ts';
import { moduleOn } from '../lib/console.ts';
import { sealP12 as seal } from '../lib/invoicepdf.ts';

export const CCOOKIE = 'nm_csid';
export const CP_PREFIX = '/api/cp/';
const HOURS = 12, IDLE_MIN = 60, LOCK_AFTER = 5, MAX_USERS = 10;
export const sha = (t: string) => createHash('sha256').update(t).digest('hex');
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isUuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export const r2 = (n: number) => Math.round(n * 100) / 100;

/** The signed-in customer of a request. */
export type Cust = { login_id: string; company_id: string; ledger_id: string; name: string; email: string; is_admin: boolean; company: string; customer: string; token: string; link_id: string | null };
export type Settings = { portal_on: boolean; show_quotes: boolean; show_orders: boolean; allow_disputes: boolean; allow_tds: boolean; pay_on: boolean; gateway: string; key_id: string | null; key_secret: Buffer | null;
  webhook_secret: Buffer | null; hook_key: string; clearing_ledger: string | null; fee_ledger: string | null; fee_pct: number; min_pay: number; welcome: string | null };

/** Portal settings of a company (made with defaults on first use). */
export async function cpSettings(db: pg.Pool | pg.PoolClient, c: string): Promise<Settings> {
  await db.query(`insert into cp_setting (company_id, hook_key) values ($1, $2) on conflict (company_id) do nothing`, [c, randomBytes(18).toString('base64url')]);
  const s = (await db.query(`select *, fee_pct::float fee_pct, min_pay::float min_pay from cp_setting where company_id = $1`, [c])).rows[0];
  if (!s.hook_key) { s.hook_key = randomBytes(18).toString('base64url'); await db.query(`update cp_setting set hook_key = $2 where company_id = $1`, [c, s.hook_key]); }
  return s;
}

/** Numbers like DSP/0001, unique per company. */
export async function nextNo(db: pg.Pool | pg.PoolClient, c: string, table: string, pre: string) {
  return `${pre}/${String(+(await db.query(`select coalesce(max((regexp_match(number, '(\\d+)$'))[1]::int), 0) n from ${table} where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0')}`;
}

/** Filled by registerCpCore: the signed-in customer of a request (401 when none). */
export let cpOf: (req: FastifyRequest) => Promise<Cust> = async () => { throw new Bad('Customer portal not ready', 503); };
/** Filled by registerCpCore: write to the portal's activity log. */
export let cpLog: (x: Cust | { company_id: string; ledger_id: string | null; login_id?: string | null }, what: string, ref?: string | null) => Promise<void> = async () => undefined;

export function registerCpCore(app: FastifyInstance, db: pg.Pool) {
  const cookieOpts = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' };

  const open = async (c: string) => (await moduleOn(db, c, 'customerportal')) && (await cpSettings(db, c)).portal_on;
  cpOf = async (req: FastifyRequest): Promise<Cust> => {
    const tok = (req as any).cookies?.[CCOOKIE]; if (!tok || !/^[A-Za-z0-9_-]{30,60}$/.test(tok)) throw new Bad('Please sign in', 401);
    const r = (await db.query(`update cp_session s set last_seen_at = now() from cp_login v join company c on c.id = v.company_id join ledger l on l.id = v.ledger_id
      where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now() and s.last_seen_at > now() - make_interval(mins => $2) and v.id = s.login_id and v.status = 'active'
      returning v.id login_id, v.company_id, v.ledger_id, v.name, v.email, v.is_admin, c.name company, l.name customer, s.link_id`, [sha(tok), IDLE_MIN])).rows[0];
    if (!r) throw new Bad('Your sign-in has ended. Please sign in again.', 401);
    if (!(await open(r.company_id))) throw new Bad('The customer portal is closed just now', 404);
    return { ...r, token: tok };
  };
  cpLog = async (x, what, ref = null) => { await db.query(`insert into cp_event (company_id, ledger_id, login_id, what, ref) values ($1,$2,$3,$4,$5)`, [x.company_id, x.ledger_id, (x as any).login_id ?? null, what, ref]); };

  // ---------- sign-in ----------
  const loginsOf = async (email: string) => (await db.query(`select v.id, v.company_id, c.name company, l.name customer, v.password_hash, v.locked_until > now() locked from cp_login v
      join company c on c.id = v.company_id join ledger l on l.id = v.ledger_id where lower(v.email) = $1 and v.status = 'active' and v.password_hash is not null order by c.name`, [email])).rows;
  app.post('/api/cp/login', async (req: any, reply: FastifyReply) => {
    const b: any = req.body || {}; const email = str(b.email, 200).toLowerCase(), pw = String(b.password || '');
    let rows = (await loginsOf(email)).filter((x: any) => !b.company_id || x.company_id === b.company_id);
    const live: any[] = []; for (const x of rows) if (await open(x.company_id)) live.push(x); rows = live;
    if (!rows.length) return reply.code(401).send({ error: 'E-mail or password is wrong' });
    if (rows.every((x: any) => x.locked)) return reply.code(423).send({ error: 'Too many wrong tries. Try again in 15 minutes.' });
    const ok: any[] = [];
    for (const x of rows) { if (x.locked) continue; if (await verifyPassword(pw, x.password_hash)) ok.push(x);
      else await db.query(`update cp_login set failed = failed + 1, locked_until = case when failed + 1 >= $2 then now() + interval '15 minutes' end where id = $1`, [x.id, LOCK_AFTER]); }
    if (!ok.length) return reply.code(401).send({ error: 'E-mail or password is wrong' });
    if (ok.length > 1) return { choose: ok.map(x => ({ company_id: x.company_id, company: x.company, customer: x.customer })) };
    const x = ok[0]; const tok = randomBytes(32).toString('base64url');
    const L = (await db.query(`select company_id, ledger_id from cp_login where id = $1`, [x.id])).rows[0];
    await db.query(`update cp_login set failed = 0, locked_until = null, last_login_at = now() where id = $1`, [x.id]);
    const link = (await db.query(`insert into portal_link (company_id, ledger_id, token_hash, expires_on, session) values ($1,$2,$3, current_date + 1, true) returning id`, [L.company_id, L.ledger_id, sha(tok)])).rows[0].id;
    await db.query(`insert into cp_session (token_hash, login_id, link_id, expires_at) values ($1,$2,$3, now() + make_interval(hours => $4))`, [sha(tok), x.id, link, HOURS]);
    await cpLog({ company_id: L.company_id, ledger_id: L.ledger_id, login_id: x.id }, 'sign_in');
    reply.setCookie(CCOOKIE, tok, { ...cookieOpts, maxAge: HOURS * 3600 }); return { ok: true, company: x.company, customer: x.customer };
  });
  app.post('/api/cp/logout', async (req: any, reply: FastifyReply) => {
    const tok = req.cookies?.[CCOOKIE];
    if (tok) { const s = (await db.query(`update cp_session set revoked_at = now() where token_hash = $1 returning link_id`, [sha(tok)])).rows[0];
      if (s?.link_id) await db.query(`update portal_link set revoked_at = now() where id = $1`, [s.link_id]); }
    reply.clearCookie(CCOOKIE, { path: '/' }); return { ok: true };
  });
  app.get('/api/cp/me', h(async (req) => { const v = await cpOf(req); const s = await cpSettings(db, v.company_id);
    const mods: Record<string, boolean> = {}; for (const k of ['subscriptions', 'rental', 'helpdesk', 'sales']) mods[k] = await moduleOn(db, v.company_id, k);
    return { name: v.name, email: v.email, is_admin: v.is_admin, company: v.company, customer: v.customer, welcome: s.welcome,
      show: { quotes: s.show_quotes, orders: s.show_orders, disputes: s.allow_disputes, tds: s.allow_tds, pay: s.pay_on, ...mods } }; }));
  app.post('/api/cp/password', h(async (req) => { const v = await cpOf(req); const b: any = req.body || {};
    const row = (await db.query(`select password_hash from cp_login where id = $1`, [v.login_id])).rows[0];
    if (!(await verifyPassword(String(b.old || ''), row.password_hash))) throw new Bad('Your present password is wrong');
    const p = passwordProblem(String(b.password || ''), 10); if (p) throw new Bad(p);
    await db.query(`update cp_login set password_hash = $2 where id = $1`, [v.login_id, await hashPassword(String(b.password))]);
    await db.query(`update cp_session set revoked_at = now() where login_id = $1 and token_hash <> $2 and revoked_at is null`, [v.login_id, sha(v.token)]); return { ok: true }; }));

  // ---------- invitations ----------
  const invite = async (id: string) => { const tok = randomBytes(24).toString('base64url');
    await db.query(`update cp_login set invite_hash = $2, invite_expires = now() + interval '7 days' where id = $1`, [id, sha(tok)]); return { invite_path: `#/customer-invite/${tok}`, invite_token: tok }; };
  const addLogin = async (c: string, ledger: string, b: any, by: string | null) => {
    const email = str(b.email, 200).toLowerCase(), name = str(b.name, 100); if (!EMAIL.test(email)) throw new Bad('Enter a valid e-mail'); if (!name) throw new Bad('Enter the person\'s name');
    if ((await db.query(`select count(*)::int n from cp_login where company_id = $1 and ledger_id = $2 and status = 'active'`, [c, ledger])).rows[0].n >= MAX_USERS) throw new Bad(`Up to ${MAX_USERS} sign-ins for a customer`);
    const r = (await db.query(`insert into cp_login (company_id, ledger_id, email, name, phone, is_admin, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, ledger, email, name, str(b.phone, 20) || null, !!b.is_admin, by])
      .catch(e => { if (e.code === '23505') throw new Bad(`${email} already has a customer sign-in here`, 409); throw e; })).rows[0];
    return { id: r.id, ...(await invite(r.id)) };
  };
  const inviteOf = async (token: string) => { if (!/^[A-Za-z0-9_-]{30,50}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const r = (await db.query(`select v.id, v.name, v.email, v.company_id, c.name company, l.name customer, v.invite_expires < now() expired from cp_login v join company c on c.id = v.company_id join ledger l on l.id = v.ledger_id
      where v.invite_hash = $1 and v.status = 'active'`, [sha(token)])).rows[0];
    if (!r) throw new Bad('This link is not valid or has been used. Ask for a new one.', 404); if (r.expired) throw new Bad('This link has expired. Ask for a new one.', 410);
    if (!(await open(r.company_id))) throw new Bad('The customer portal is closed just now', 404); return r; };
  app.get('/api/cp/invite/:token', h(async (req) => { const r = await inviteOf(req.params.token); return { name: r.name, email: r.email, company: r.company, customer: r.customer }; }));
  app.post('/api/cp/invite/:token', h(async (req) => { const r = await inviteOf(req.params.token); const pw = String(req.body?.password || '');
    const p = passwordProblem(pw, 10); if (p) throw new Bad(p);
    await db.query(`update cp_login set password_hash = $2, invite_hash = null, invite_expires = null, failed = 0, locked_until = null where id = $1`, [r.id, await hashPassword(pw)]);
    await db.query(`insert into cp_event (company_id, ledger_id, login_id, what) select company_id, ledger_id, id, 'password_set' from cp_login where id = $1`, [r.id]); return { ok: true }; }));

  // ---------- customer admin: own colleagues ----------
  app.get('/api/cp/users', h(async (req) => { const v = await cpOf(req);
    return (await db.query(`select id, name, email, phone, is_admin, status, password_hash is not null signed_up, to_char(last_login_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_login
      from cp_login where company_id = $1 and ledger_id = $2 order by name`, [v.company_id, v.ledger_id])).rows; }));
  app.post('/api/cp/users', h(async (req) => { const v = await cpOf(req); if (!v.is_admin) throw new Bad('Only your administrator can add people', 403);
    const r = await addLogin(v.company_id, v.ledger_id, { ...(req.body || {}), is_admin: false }, null); await cpLog(v, 'user_add', str(req.body?.email, 200)); return r; }));
  app.post('/api/cp/users/:id/disable', h(async (req) => { const v = await cpOf(req); if (!v.is_admin) throw new Bad('Only your administrator can remove people', 403);
    if (req.params.id === v.login_id) throw new Bad('You cannot remove yourself');
    const r = await db.query(`update cp_login set status = 'disabled', invite_hash = null where id = $1 and company_id = $2 and ledger_id = $3 and status = 'active'`, [isUuid(req.params.id) ? req.params.id : null, v.company_id, v.ledger_id]);
    if (!r.rowCount) throw new Bad('No such person', 404); await db.query(`update cp_session set revoked_at = now() where login_id = $1 and revoked_at is null`, [req.params.id]);
    await cpLog(v, 'user_remove', req.params.id); return { ok: true }; }));

  // ---------- staff: sign-ins (CPU1) ----------
  const isCustomer = async (c: string, id: unknown) => { const l = isUuid(id) ? (await db.query(`with recursive g(id) as (select id from account_group where company_id = $1 and code = 'sd' union all select a.id from account_group a join g on a.parent_id = g.id)
      select l.id, l.name, l.contact from ledger l where l.id = $2 and l.company_id = $1 and l.group_id in (select id from g)`, [c, id])).rows[0] : null;
    if (!l) throw new Bad('Choose a customer (a ledger under Sundry Debtors)'); return l; };
  app.get('/api/cportal/logins', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select v.id, v.ledger_id, l.name customer, v.email, v.name, v.phone, v.is_admin, v.status, v.password_hash is not null signed_up, v.invite_expires > now() invite_live,
        to_char(v.last_login_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_login from cp_login v join ledger l on l.id = v.ledger_id where v.company_id = $1 order by l.name, v.name`, [c])).rows; }));
  app.post('/api/cportal/logins', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const l = await isCustomer(c, b.ledger_id);
    const r = await addLogin(c, l.id, { ...b, email: b.email || l.contact?.email, is_admin: b.is_admin ?? true }, req.user?.id ?? null);
    await audit(db, req, 'cp_login', r.id, 'insert', null, { customer: l.name, email: b.email }); return r; }));
  app.post('/api/cportal/logins/:id/:act', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const x = isUuid(req.params.id) ? (await db.query(`select id, status from cp_login where id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null; if (!x) throw new Bad('No sign-in like that', 404);
    const act = req.params.act;
    if (act === 'invite') { if (x.status !== 'active') throw new Bad('Enable the sign-in first'); return invite(x.id); }
    if (act === 'disable' || act === 'enable') {
      await db.query(`update cp_login set status = $2, invite_hash = case when $2 = 'disabled' then null else invite_hash end, failed = 0, locked_until = null where id = $1`, [x.id, act === 'disable' ? 'disabled' : 'active']);
      if (act === 'disable') await db.query(`update cp_session set revoked_at = now() where login_id = $1 and revoked_at is null`, [x.id]);
      await audit(db, req, 'cp_login', x.id, 'update', { status: x.status }, { status: act }); return { ok: true }; }
    throw new Bad('Unknown action', 404); }));

  // ---------- staff: settings (CPG1) and activity (CPL1) ----------
  const view = (s: Settings) => ({ portal_on: s.portal_on, show_quotes: s.show_quotes, show_orders: s.show_orders, allow_disputes: s.allow_disputes, allow_tds: s.allow_tds, pay_on: s.pay_on, gateway: s.gateway, key_id: s.key_id,
    has_secret: !!s.key_secret, has_webhook_secret: !!s.webhook_secret, hook_path: `/api/cp/gateway/${s.hook_key}`, clearing_ledger: s.clearing_ledger, fee_ledger: s.fee_ledger, fee_pct: s.fee_pct, min_pay: s.min_pay, welcome: s.welcome });
  app.get('/api/cportal/settings', h(async (req) => view(await cpSettings(db, companyOf(req)))));
  app.put('/api/cportal/settings', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const s = await cpSettings(db, c);
    const gw = ['test', 'razorpay'].includes(b.gateway) ? b.gateway : s.gateway;
    const fee = Number(b.fee_pct ?? s.fee_pct); if (!(fee >= 0 && fee <= 10)) throw new Bad('Gateway charges are 0 to 10%');
    const min = Number(b.min_pay ?? s.min_pay); if (!(min >= 1)) throw new Bad('The smallest payment is at least ₹1');
    const led = async (id: unknown, groups: string[], what: string) => { if (id == null || id === '') return null;
      const r = isUuid(id) ? (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code = any($3)`, [id, c, groups])).rows[0] : null;
      if (!r) throw new Bad(`Choose ${what}`); return r.id; };
    const clearing = await led(b.clearing_ledger ?? s.clearing_ledger, ['bank', 'bod', 'cash'], 'the bank or gateway account the money lands in');
    const feeL = await led(b.fee_ledger ?? s.fee_ledger, ['ie', 'de'], 'an expense ledger for gateway charges');
    if (gw === 'razorpay' && !(str(b.key_id, 60) || s.key_id)) throw new Bad('Give the Razorpay key id');
    await db.query(`update cp_setting set portal_on = $2, show_quotes = $3, show_orders = $4, allow_disputes = $5, allow_tds = $6, pay_on = $7, gateway = $8, key_id = $9,
        key_secret = coalesce($10, key_secret), webhook_secret = coalesce($11, webhook_secret), clearing_ledger = $12, fee_ledger = $13, fee_pct = $14, min_pay = $15, welcome = $16, updated_at = now() where company_id = $1`,
      [c, b.portal_on ?? s.portal_on, b.show_quotes ?? s.show_quotes, b.show_orders ?? s.show_orders, b.allow_disputes ?? s.allow_disputes, b.allow_tds ?? s.allow_tds, b.pay_on ?? s.pay_on, gw,
        str(b.key_id, 60) || s.key_id, b.key_secret ? seal(Buffer.from(String(b.key_secret))) : null, b.webhook_secret ? seal(Buffer.from(String(b.webhook_secret))) : null, clearing, feeL, fee, min, str(b.welcome, 500) || null]);
    await audit(db, req, 'cp_setting', c, 'update', { gateway: s.gateway, portal_on: s.portal_on }, { gateway: gw, portal_on: b.portal_on ?? s.portal_on, secret_changed: !!b.key_secret });
    return view(await cpSettings(db, c)); }));
  app.get('/api/cportal/activity', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select e.id, e.what, e.ref, to_char(e.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, l.name customer, v.name person, v.email from cp_event e left join ledger l on l.id = e.ledger_id left join cp_login v on v.id = e.login_id
      where e.company_id = $1 and ($2::uuid is null or e.ledger_id = $2) order by e.at desc, e.id desc limit 500`, [c, isUuid(q.ledger) ? q.ledger : null])).rows; }));
}
