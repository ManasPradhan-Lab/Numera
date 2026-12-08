// CON-01..08 Numera Console: the admin portal above every customer account. Customers (tenants) and their companies,
// subscriptions and plans (no prices yet), trials, demos, module activation per company, and a log of every action.
// Only a sign-in with app_user.console_role may use /api/console (admin changes, support looks).
// Also the gate on every other /api call: a suspended account or ended demo is turned away, a trial that ended is
// read-only, and a switched-off module's own /api paths answer 403 so nothing half-works.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { randomBytes } from 'node:crypto';
import { Bad, h, str } from './common.ts';
import { hashPassword, passwordProblem } from '../auth.ts';
import { MODULE_DEFS, MODULE_BY_KEY, TOGGLEABLE, PRESETS, moduleOfApi, requirements, dependents } from '../../../shared/modules.ts';
import { accountState, companyLimitProblem, userLimitProblem, currentSubscription, forget, moduleTable, modulesOff, todayIn } from '../lib/console.ts';
import { makeBackup, readBackup, restoreAsCopy } from '../lib/backup.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONS = ['proprietor', 'partnership', 'llp', 'pvt_ltd', 'public_ltd', 'opc', 'huf', 'trust', 'society', 'aop'];
const plus = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const id = (v: any, what = 'record') => { const s = String(v || ''); if (!UUID.test(s)) throw new Bad(`No such ${what}`, 404); return s; };
const lim = (v: any) => v === '' || v == null ? null : (Number.isInteger(+v) && +v > 0 && +v < 100000 ? +v : (() => { throw new Bad('A limit must be a whole number above 0, or blank for no limit'); })());
/** A password a person can read out on the phone: 12 letters and digits without look-alikes. */
export const tempPassword = () => { const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ'; const d = '23456789'; const b = randomBytes(12);
  return [...b].map((x, i) => (i % 4 === 3 ? d[x % d.length] : a[x % a.length])).join(''); };

type Admin = { id: string; email: string; role: 'admin' | 'support' };

export function registerConsole(app: FastifyInstance, db: pg.Pool) {
  // ---- the gate on every signed-in /api call ----
  app.addHook('preHandler', async (req, reply) => {
    const u = req.user; const path = req.routeOptions.url || '';
    if (!u || !path.startsWith('/api') || path.startsWith('/api/console') || path.startsWith('/api/auth/')) return;
    const st = await accountState(db, u.tenant_id);
    if (st.blocked) return reply.code(401).send({ error: st.blocked, account_blocked: true });
    if (st.read_only && req.method !== 'GET' && !['/api/session/company', '/api/alerts/snooze', '/api/push/subscribe', '/api/push/unsubscribe'].includes(path))
      return reply.code(402).send({ error: st.read_only, read_only: true });
    if (u.company_id) {
      const owner = moduleOfApi(path);
      if (owner && (await modulesOff(db, u.company_id)).includes(owner))
        return reply.code(403).send({ error: `${MODULE_BY_KEY[owner].name} is not switched on for this company. Ask Numera to switch it on.`, module_off: owner });
    }
    if (req.method === 'POST' && ['/api/companies', '/api/backups/restore', '/api/company/split'].includes(path)) {
      const p = await companyLimitProblem(db, u.tenant_id); if (p) return reply.code(403).send({ error: p, limit: 'companies' });
    }
    if (req.method === 'POST' && /^\/api\/(users\/invites|users|access\/users)$/.test(path)) {
      const p = await userLimitProblem(db, u.tenant_id); if (p) return reply.code(403).send({ error: p, limit: 'users' });
    }
  });

  // ---- Console access ----
  const admin = async (req: FastifyRequest, write = false): Promise<Admin> => {
    const u = req.user; if (!u) throw new Bad('Not signed in', 401);
    const r = (await db.query('select console_role from app_user where id = $1', [u.id])).rows[0]?.console_role;
    if (!r) throw new Bad('Only Numera staff can open the Console', 403);
    if (write && r !== 'admin') throw new Bad('Support sign-ins can look but not change anything', 403);
    return { id: u.id, email: u.email, role: r };
  };
  const log = async (q: pg.Pool | pg.PoolClient, a: Admin, action: string, tenant: string | null, company: string | null, detail: unknown) => {
    await q.query('insert into console_log (admin_id, admin_email, action, tenant_id, company_id, detail) values ($1,$2,$3,$4,$5,$6)', [a.id, a.email, action, tenant, company, JSON.stringify(detail ?? null)]);
    forget();
  };
  const tx = async <T>(fn: (cl: pg.PoolClient) => Promise<T>) => { const cl = await db.connect(); try { await cl.query('begin'); const r = await fn(cl); await cl.query('commit'); return r; } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } };
  const plan = async (code: string) => { const p = (await db.query('select * from console_plan where code = $1', [code])).rows[0]; if (!p) throw new Bad('Choose a plan'); return p; };
  const tenantRow = async (tid: string) => { const t = (await db.query('select * from tenant where id = $1', [id(tid, 'customer')])).rows[0]; if (!t) throw new Bad('No such customer', 404); return t; };

  /** A company in an account, with its first owner. Same set-up as New Company (create_company). */
  const makeCompany = async (cl: pg.PoolClient, tid: string, ownerId: string | null, b: any) => {
    const name = str(b?.name, 120).replace(/\s+/g, ' '); if (name.length < 2) throw new Bad('Enter the company name');
    const cons = CONS.includes(b?.constitution) ? b.constitution : 'proprietor';
    const state = /^\d{2}$/.test(String(b?.state || '')) ? String(b.state) : '';
    if (!state || !(await cl.query('select 1 from state where code = $1', [state])).rowCount) throw new Bad('Choose the state of the company');
    const from = isDate(b?.books_from) ? b.books_from : (() => { const t = todayIn(); const y = +t.slice(0, 4) - (+t.slice(5, 7) < 4 ? 1 : 0); return `${y}-04-01`; })();
    const ind = ['trade', 'mfg', 'svc', 'retail'].includes(b?.industry) ? b.industry : 'trade';
    if ((await cl.query('select 1 from company where tenant_id = $1 and lower(name) = lower($2)', [tid, name])).rowCount) throw new Bad('This customer already has a company with that name', 409);
    const c = (await cl.query('select create_company($1,$2,$3,$4,$5,$6) id', [tid, name, cons, state, from, ind])).rows[0].id;
    if (ownerId) await cl.query(`insert into user_company (user_id, company_id, role_id) select $1, $2, id from role where tenant_id is null and code = 'owner'`, [ownerId, c]);
    return { id: c as string, name };
  };
  const makeOwner = async (cl: pg.PoolClient, tid: string, b: any) => {
    const email = str(b?.email, 200).toLowerCase(); if (!EMAIL.test(email)) throw new Bad('Enter the owner\'s email');
    if ((await cl.query('select 1 from app_user where email = $1', [email])).rowCount) throw new Bad('That email already has a Numera sign-in', 409);
    const name = str(b?.name, 120) || email.split('@')[0];
    const pw = b?.password ? String(b.password) : tempPassword();
    const bad = passwordProblem(pw, 10); if (bad) throw new Bad(bad);
    const u = (await cl.query(`insert into app_user (tenant_id, email, name, phone, status, password_hash, password_changed_at) values ($1,$2,$3,$4,'active',$5, now()) returning id`,
      [tid, email, name, str(b?.phone, 20) || null, await hashPassword(pw)])).rows[0].id;
    return { id: u as string, email, password: b?.password ? null : pw };
  };
  const subscribe = async (cl: pg.PoolClient, a: Admin, tid: string, b: any) => {
    const p = await plan(str(b?.plan_code, 20));
    const kind = ['paid', 'trial', 'demo', 'free'].includes(b?.kind) ? b.kind : 'paid';
    const starts = isDate(b?.starts_on) ? b.starts_on : todayIn();
    const ends = kind === 'trial' ? (isDate(b?.ends_on) ? b.ends_on : plus(starts, Math.max(1, Math.min(90, Number(b?.days) || p.trial_days)))) : (isDate(b?.ends_on) ? b.ends_on : null);
    if (ends && ends < starts) throw new Bad('The end date is before the start date');
    await cl.query(`update console_subscription set status = $2, closed_at = now() where tenant_id = $1 and status = 'active'`, [tid, kind === 'paid' ? 'converted' : 'cancelled']);
    const s = (await cl.query(`insert into console_subscription (tenant_id, plan_code, kind, starts_on, ends_on, max_companies, max_users, notes, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [tid, p.code, kind, starts, ends, lim(b?.max_companies), lim(b?.max_users), str(b?.notes, 500) || null, a.id])).rows[0].id;
    await cl.query(`update tenant set account_type = $2 where id = $1 and account_type <> 'internal'`, [tid, kind === 'trial' ? 'trial' : kind === 'demo' ? 'demo' : 'customer']);
    // a new plan brings its own modules: switches made in the grid are cleared unless asked to keep them
    if (b?.keep_switches !== true) await cl.query('delete from company_module where company_id in (select id from company where tenant_id = $1)', [tid]);
    return { id: s as string, plan: p.code, kind, starts_on: starts, ends_on: ends };
  };

  // ---- overview ----
  app.get('/api/console/me', h(async (req) => { const a = await admin(req); return { email: a.email, role: a.role, name: req.user!.name }; }));
  app.get('/api/console/overview', h(async (req) => {
    await admin(req); const t = todayIn();
    const c = (await db.query(`select
        count(*) filter (where t.account_type = 'customer' and t.status = 'active')::int customers,
        count(*) filter (where t.account_type = 'trial' and t.status = 'active')::int trials,
        count(*) filter (where t.account_type = 'demo' and t.status = 'active')::int demos,
        count(*) filter (where t.status = 'suspended')::int suspended,
        (select count(*)::int from company) companies, (select count(*)::int from app_user where status = 'active') users,
        (select count(*)::int from app_session where revoked_at is null and expires_at > now() and last_seen_at > now() - interval '30 minutes') online
      from tenant t`)).rows[0];
    const soon = (await db.query(`select t.id, t.name, t.account_type, s.kind, s.plan_code, to_char(coalesce(d.expires_on, s.ends_on),'YYYY-MM-DD') ends_on
      from tenant t left join lateral (select * from console_subscription s where s.tenant_id = t.id and s.status = 'active' order by s.created_at desc limit 1) s on true
      left join demo_account d on d.tenant_id = t.id
      where t.status = 'active' and coalesce(d.expires_on, s.ends_on) is not null and coalesce(d.expires_on, s.ends_on) <= $1::date + 7 order by 6`, [t])).rows;
    const recent = (await db.query(`select l.id, l.at, l.admin_email, l.action, t.name customer, c.name company, l.detail from console_log l left join tenant t on t.id = l.tenant_id left join company c on c.id = l.company_id order by l.at desc limit 12`)).rows;
    const modules = (await moduleTable(db, (await db.query('select id from company')).rows.map(r => r.id)));
    const use: Record<string, number> = {}; for (const m of modules.values()) for (const k of TOGGLEABLE) if (m[k].on) use[k] = (use[k] || 0) + 1;
    return { today: t, counts: c, ending: soon, recent, module_use: MODULE_DEFS.filter(m => !m.core).map(m => ({ key: m.key, name: m.name, companies: use[m.key] || 0 })) };
  }));

  // ---- customers ----
  app.get('/api/console/customers', h(async (req) => {
    await admin(req);
    return (await db.query(`select t.id, t.name, t.kind, t.status, t.account_type, t.contact_name, t.contact_email, t.contact_phone, t.city, t.created_at,
        s.plan_code, p.name plan_name, s.kind sub_kind, to_char(s.starts_on,'YYYY-MM-DD') starts_on, to_char(coalesce(d.expires_on, s.ends_on),'YYYY-MM-DD') ends_on,
        coalesce(s.max_companies, p.max_companies) max_companies, coalesce(s.max_users, p.max_users) max_users,
        (select count(*)::int from company c where c.tenant_id = t.id) companies, (select count(*)::int from app_user u where u.tenant_id = t.id and u.status <> 'disabled') users,
        (select max(x.last_seen_at) from app_session x join app_user u on u.id = x.user_id where u.tenant_id = t.id) last_seen
      from tenant t left join lateral (select * from console_subscription s where s.tenant_id = t.id order by (s.status = 'active') desc, s.created_at desc limit 1) s on true
      left join console_plan p on p.code = s.plan_code left join demo_account d on d.tenant_id = t.id
      order by t.created_at desc`)).rows;
  }));

  app.post('/api/console/customers', h(async (req) => {
    const a = await admin(req, true); const b: any = req.body || {};
    const name = str(b.name, 120).replace(/\s+/g, ' '); if (name.length < 2) throw new Bad('Enter the customer name');
    const type = ['customer', 'trial'].includes(b.account_type) ? b.account_type : 'customer';
    const out = await tx(async cl => {
      const tid = (await cl.query(`insert into tenant (name, kind, account_type, contact_name, contact_email, contact_phone, city, notes, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
        [name, b.kind === 'ca_firm' ? 'ca_firm' : 'business', type, str(b.contact_name, 120) || str(b.owner?.name, 120) || null, str(b.contact_email, 200) || str(b.owner?.email, 200) || null,
          str(b.contact_phone, 20) || null, str(b.city, 60) || null, str(b.notes, 1000) || null, a.id])).rows[0].id;
      const sub = await subscribe(cl, a, tid, { ...b.subscription, plan_code: b.subscription?.plan_code || b.plan_code, kind: type === 'trial' ? 'trial' : (b.subscription?.kind || 'paid') });
      const owner = await makeOwner(cl, tid, b.owner);
      const co = await makeCompany(cl, tid, owner.id, b.company || { name });
      if (Array.isArray(b.modules)) await setSwitches(cl, [co.id], b.modules);
      await log(cl, a, type === 'trial' ? 'trial.create' : 'customer.create', tid, co.id, { name, plan: sub.plan, ends_on: sub.ends_on, owner: owner.email, company: co.name });
      return { id: tid, company_id: co.id, owner_email: owner.email, temp_password: owner.password, subscription: sub };
    });
    forget(); return out;
  }));

  /** A whole set of switches for some companies: keys listed are on, the rest off (needed modules added). */
  const setSwitches = async (cl: pg.PoolClient, companies: string[], on: string[]) => {
    const want = new Set(on.filter(k => TOGGLEABLE.includes(k))); for (const k of [...want]) for (const r of requirements(k)) want.add(r);
    for (const c of companies) for (const k of TOGGLEABLE)
      await cl.query(`insert into company_module (company_id, module_key, enabled) values ($1,$2,$3) on conflict (company_id, module_key) do update set enabled = excluded.enabled, changed_at = now()`, [c, k, want.has(k)]);
  };

  app.get('/api/console/customers/:id', h(async (req) => {
    await admin(req); const t = await tenantRow(req.params.id);
    const subs = (await db.query(`select s.id, s.plan_code, p.name plan_name, s.kind, s.status, to_char(s.starts_on,'YYYY-MM-DD') starts_on, to_char(s.ends_on,'YYYY-MM-DD') ends_on,
        s.max_companies, s.max_users, s.notes, s.created_at, u.email by from console_subscription s join console_plan p on p.code = s.plan_code left join app_user u on u.id = s.created_by where s.tenant_id = $1 order by s.created_at desc`, [t.id])).rows;
    const companies = (await db.query(`select c.id, c.name, c.state_code, c.industry, c.created_at, c.is_demo_source,
        (select count(*)::int from voucher v where v.company_id = c.id) vouchers from company c where c.tenant_id = $1 order by c.created_at`, [t.id])).rows;
    const mt = await moduleTable(db, companies.map(c => c.id));
    for (const c of companies) c.modules_on = TOGGLEABLE.filter(k => mt.get(c.id)?.[k].on);
    const users = (await db.query(`select u.id, u.name, u.email, u.status, u.last_login_at, (select string_agg(distinct r.name, ', ') from user_company uc join role r on r.id = uc.role_id where uc.user_id = u.id) roles
      from app_user u where u.tenant_id = $1 order by u.created_at`, [t.id])).rows;
    const demo = (await db.query(`select d.*, to_char(d.expires_on,'YYYY-MM-DD') expires_on, c.name source_name from demo_account d left join company c on c.id = d.source_company where d.tenant_id = $1`, [t.id])).rows[0] || null;
    const logRows = (await db.query(`select l.at, l.admin_email, l.action, c.name company, l.detail from console_log l left join company c on c.id = l.company_id where l.tenant_id = $1 order by l.at desc limit 50`, [t.id])).rows;
    return { customer: t, state: await accountState(db, t.id), subscriptions: subs, companies, users, demo, log: logRows };
  }));

  app.put('/api/console/customers/:id', h(async (req) => {
    const a = await admin(req, true); const t = await tenantRow(req.params.id); const b: any = req.body || {};
    const name = str(b.name ?? t.name, 120).replace(/\s+/g, ' '); if (name.length < 2) throw new Bad('Enter the customer name');
    await db.query(`update tenant set name = $2, contact_name = $3, contact_email = $4, contact_phone = $5, city = $6, notes = $7 where id = $1`,
      [t.id, name, str(b.contact_name, 120) || null, str(b.contact_email, 200) || null, str(b.contact_phone, 20) || null, str(b.city, 60) || null, str(b.notes, 1000) || null]);
    await log(db, a, 'customer.update', t.id, null, { name }); return { ok: true };
  }));

  app.post('/api/console/customers/:id/status', h(async (req) => {
    const a = await admin(req, true); const t = await tenantRow(req.params.id); const s = String(req.body?.status || '');
    if (!['active', 'suspended', 'closed'].includes(s)) throw new Bad('Choose Active, On hold or Closed');
    if (s !== 'active') { const mine = (await db.query('select tenant_id from app_user where id = $1', [a.id])).rows[0].tenant_id; if (mine === t.id) throw new Bad('You cannot put your own account on hold'); }
    await db.query('update tenant set status = $2 where id = $1', [t.id, s]);
    if (s !== 'active') await db.query(`update app_session set revoked_at = now() where revoked_at is null and user_id in (select id from app_user where tenant_id = $1)`, [t.id]);
    await log(db, a, 'customer.' + (s === 'active' ? 'reactivate' : s === 'suspended' ? 'suspend' : 'close'), t.id, null, { from: t.status, to: s, reason: str(req.body?.reason, 300) || null });
    return { ok: true };
  }));

  app.post('/api/console/customers/:id/subscription', h(async (req) => {
    const a = await admin(req, true); const t = await tenantRow(req.params.id);
    const s = await tx(async cl => { const s = await subscribe(cl, a, t.id, req.body || {}); await log(cl, a, 'subscription.set', t.id, null, s); return s; });
    forget(); return s;
  }));

  // limits or end date of the current subscription, without starting a new one
  app.put('/api/console/customers/:id/subscription', h(async (req) => {
    const a = await admin(req, true); const t = await tenantRow(req.params.id); const b: any = req.body || {};
    const s = await currentSubscription(db, t.id); if (!s) throw new Bad('This customer has no subscription yet');
    const ends = b.ends_on === '' || b.ends_on === null ? null : isDate(b.ends_on) ? b.ends_on : s.ends_on;
    if (ends && ends < s.starts_on) throw new Bad('The end date is before the start date');
    await db.query(`update console_subscription set ends_on = $2, max_companies = $3, max_users = $4, notes = $5, status = case when status = 'expired' and ($2::date is null or $2::date >= current_date) then 'active' else status end where id = $1`,
      [s.id, ends, 'max_companies' in b ? lim(b.max_companies) : s.max_companies, 'max_users' in b ? lim(b.max_users) : s.max_users, 'notes' in b ? str(b.notes, 500) || null : s.notes]);
    await log(db, a, 'subscription.update', t.id, null, { ends_on: ends, max_companies: b.max_companies, max_users: b.max_users }); return { ok: true };
  }));

  // trials: extend, convert to a paid plan, or end now
  app.post('/api/console/customers/:id/trial', h(async (req) => {
    const a = await admin(req, true); const t = await tenantRow(req.params.id); const b: any = req.body || {};
    const s = await currentSubscription(db, t.id); if (!s || s.kind !== 'trial') throw new Bad('This customer is not on a trial');
    if (b.action === 'extend') {
      const days = Math.round(Number(b.days)); if (!(days >= 1 && days <= 90)) throw new Bad('Extend by 1 to 90 days');
      const base = s.ends_on && s.ends_on > todayIn() ? s.ends_on : todayIn(); const ends = plus(base, days);
      await db.query(`update console_subscription set ends_on = $2, status = 'active', closed_at = null where id = $1`, [s.id, ends]);
      await log(db, a, 'trial.extend', t.id, null, { days, ends_on: ends }); return { ends_on: ends };
    }
    if (b.action === 'end') {
      const y = plus(todayIn(), -1); await db.query(`update console_subscription set ends_on = greatest(starts_on, $2::date), status = 'expired', closed_at = now() where id = $1`, [s.id, y]);
      await log(db, a, 'trial.end', t.id, null, {}); return { ok: true };
    }
    if (b.action === 'convert') {
      const r = await tx(async cl => { const r = await subscribe(cl, a, t.id, { plan_code: b.plan_code || s.plan_code, kind: 'paid', ends_on: b.ends_on, max_companies: b.max_companies, max_users: b.max_users, keep_switches: true });
        await log(cl, a, 'trial.convert', t.id, null, r); return r; });
      forget(); return r;
    }
    throw new Bad('Choose extend, convert or end');
  }));

  app.post('/api/console/customers/:id/companies', h(async (req) => {
    const a = await admin(req, true); const t = await tenantRow(req.params.id);
    const owner = (await db.query(`select uc.user_id from user_company uc join company c on c.id = uc.company_id join role r on r.id = uc.role_id where c.tenant_id = $1 and r.code = 'owner' order by c.created_at limit 1`, [t.id])).rows[0]?.user_id
      ?? (await db.query('select id from app_user where tenant_id = $1 order by created_at limit 1', [t.id])).rows[0]?.id ?? null;
    const co = await tx(async cl => { const co = await makeCompany(cl, t.id, owner, req.body); if (Array.isArray(req.body?.modules)) await setSwitches(cl, [co.id], req.body.modules);
      await log(cl, a, 'company.create', t.id, co.id, { name: co.name }); return co; });
    forget(); return co;
  }));

  app.post('/api/console/customers/:id/owner', h(async (req) => {   // add a sign-in to a customer that has none, or a second owner
    const a = await admin(req, true); const t = await tenantRow(req.params.id);
    const p = await userLimitProblem(db, t.id); if (p && !req.body?.over_limit) throw new Bad(p);
    const u = await tx(async cl => { const u = await makeOwner(cl, t.id, req.body);
      await cl.query(`insert into user_company (user_id, company_id, role_id) select $1, c.id, r.id from company c, role r where c.tenant_id = $2 and r.tenant_id is null and r.code = 'owner'`, [u.id, t.id]);
      await log(cl, a, 'user.create', t.id, null, { email: u.email }); return u; });
    return { email: u.email, temp_password: u.password };
  }));

  app.post('/api/console/users/:id/password', h(async (req) => {
    const a = await admin(req, true); const u = (await db.query('select id, tenant_id, email, console_role from app_user where id = $1', [id(req.params.id, 'user')])).rows[0]; if (!u) throw new Bad('No such user', 404);
    if (u.console_role && u.id !== a.id) throw new Bad('Staff sign-ins change their own password');
    const pw = tempPassword();
    await db.query(`update app_user set password_hash = $2, password_changed_at = now(), failed_logins = 0, status = case when status = 'locked' then 'active' else status end where id = $1`, [u.id, await hashPassword(pw)]);
    await db.query('update app_session set revoked_at = now() where user_id = $1 and revoked_at is null', [u.id]);
    await log(db, a, 'user.password_reset', u.tenant_id, null, { email: u.email }); return { email: u.email, temp_password: pw };
  }));

  // ---- companies ----
  app.get('/api/console/companies', h(async (req) => {
    await admin(req);
    const rows = (await db.query(`select c.id, c.name, c.tenant_id, t.name customer, t.status, t.account_type, c.state_code, c.industry, c.created_at, c.is_demo_source,
        (select count(*)::int from voucher v where v.company_id = c.id) vouchers, (select count(*)::int from user_company uc where uc.company_id = c.id) users
      from company c join tenant t on t.id = c.tenant_id order by t.name, c.created_at`)).rows;
    const mt = await moduleTable(db, rows.map(r => r.id)); for (const r of rows) r.modules_on = TOGGLEABLE.filter(k => mt.get(r.id)?.[k].on).length;
    return { rows, total_modules: TOGGLEABLE.length };
  }));

  // ---- module activation ----
  app.get('/api/console/modules', h(async (req) => {
    await admin(req);
    const cos = (await db.query(`select c.id, c.name, c.tenant_id, t.name customer, t.account_type, t.status,
        (select s.plan_code from console_subscription s where s.tenant_id = t.id order by (s.status = 'active') desc, s.created_at desc limit 1) plan
      from company c join tenant t on t.id = c.tenant_id order by t.name, c.created_at`)).rows;
    const mt = await moduleTable(db, cos.map(c => c.id));
    return { defs: MODULE_DEFS.map(m => ({ key: m.key, name: m.name, area: m.area, about: m.about, core: !!m.core, needs: m.needs || [], needed_by: dependents(m.key), groups: m.groups })),
      presets: PRESETS, plans: (await db.query('select code, name, modules from console_plan where active order by sort, name')).rows,
      rows: cos.map(c => ({ ...c, modules: mt.get(c.id) })) };
  }));

  // changes: [{ company_id, module_key, enabled }]. Switching one on switches on what it needs; switching one off switches off what needs it.
  app.post('/api/console/modules', h(async (req) => {
    const a = await admin(req, true); const ch: any[] = Array.isArray(req.body?.changes) ? req.body.changes : [];
    if (!ch.length) throw new Bad('Nothing to change'); if (ch.length > 5000) throw new Bad('Too many changes at once');
    const byCo = new Map<string, Map<string, boolean>>();
    for (const c of ch) { const co = id(c.company_id, 'company'); const k = String(c.module_key || '');
      if (!MODULE_BY_KEY[k]) throw new Bad(`No module called ${k}`); if (MODULE_BY_KEY[k].core) throw new Bad(`${MODULE_BY_KEY[k].name} is always on`);
      if (!byCo.has(co)) byCo.set(co, new Map()); byCo.get(co)!.set(k, !!c.enabled); }
    const known = new Set((await db.query('select id from company where id = any($1)', [[...byCo.keys()]])).rows.map(r => r.id));
    for (const co of byCo.keys()) if (!known.has(co)) throw new Bad('No such company', 404);
    const cur = await moduleTable(db, [...byCo.keys()]);
    const applied: { company_id: string; module_key: string; enabled: boolean; why?: string }[] = [];
    await tx(async cl => {
      for (const [co, want] of byCo) {
        const now = Object.fromEntries(TOGGLEABLE.map(k => [k, cur.get(co)![k].on]));
        const next = { ...now } as Record<string, boolean>; const why: Record<string, string> = {};
        for (const [k, on] of want) next[k] = on;
        for (const [k, on] of want) {
          if (on) for (const r of requirements(k)) if (!next[r]) { next[r] = true; why[r] = `needed by ${MODULE_BY_KEY[k].name}`; }
          if (!on) for (const d of dependents(k)) if (next[d]) { next[d] = false; why[d] = `needs ${MODULE_BY_KEY[k].name}`; }
        }
        for (const k of TOGGLEABLE) if (next[k] !== now[k] || want.has(k)) {
          await cl.query(`insert into company_module (company_id, module_key, enabled, changed_by) values ($1,$2,$3,$4)
            on conflict (company_id, module_key) do update set enabled = excluded.enabled, changed_by = excluded.changed_by, changed_at = now()`, [co, k, next[k], a.id]);
          if (next[k] !== now[k]) applied.push({ company_id: co, module_key: k, enabled: next[k], why: why[k] });
        }
        const t = (await cl.query('select tenant_id from company where id = $1', [co])).rows[0].tenant_id;
        const on = applied.filter(x => x.company_id === co && x.enabled).map(x => x.module_key), off = applied.filter(x => x.company_id === co && !x.enabled).map(x => x.module_key);
        if (on.length || off.length) await log(cl, a, 'modules.set', t, co, { on, off });
      }
    });
    forget(); return { applied };
  }));

  // back to what the plan gives: the grid's switches for these companies are removed
  app.post('/api/console/modules/reset', h(async (req) => {
    const a = await admin(req, true); const ids: string[] = (Array.isArray(req.body?.company_ids) ? req.body.company_ids : []).map((x: any) => id(x, 'company'));
    if (!ids.length) throw new Bad('Choose the companies');
    const r = await db.query('delete from company_module where company_id = any($1) returning company_id', [ids]);
    for (const c of ids) { const t = (await db.query('select tenant_id from company where id = $1', [c])).rows[0]?.tenant_id; if (t) await log(db, a, 'modules.reset', t, c, { removed: r.rows.filter(x => x.company_id === c).length }); }
    forget(); return { ok: true };
  }));

  // ---- plans ----
  app.get('/api/console/plans', h(async (req) => {
    await admin(req);
    return (await db.query(`select p.*, (select count(*)::int from console_subscription s where s.plan_code = p.code and s.status = 'active') customers from console_plan p order by p.sort, p.name`)).rows;
  }));
  const planBody = (b: any) => {
    const name = str(b.name, 80); if (name.length < 2) throw new Bad('Enter the plan name');
    const mods = (Array.isArray(b.modules) ? b.modules : []).filter((k: string) => TOGGLEABLE.includes(k)); const all = new Set<string>(mods); for (const k of mods) for (const r of requirements(k)) all.add(r);
    const td = Math.round(Number(b.trial_days ?? 14)); if (!(td >= 1 && td <= 90)) throw new Bad('Trial days must be 1 to 90');
    return [name, str(b.description, 300) || null, b.all_modules ? ['*'] : TOGGLEABLE.filter(k => all.has(k)), lim(b.max_companies), lim(b.max_users), td, b.active !== false, Math.round(Number(b.sort) || 0)];
  };
  app.post('/api/console/plans', h(async (req) => {
    const a = await admin(req, true); const code = str(req.body?.code, 20).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!/^[A-Z0-9_]{2,20}$/.test(code)) throw new Bad('Enter a plan code: 2 to 20 letters, digits or _');
    if ((await db.query('select 1 from console_plan where code = $1', [code])).rowCount) throw new Bad('That plan code is taken', 409);
    await db.query('insert into console_plan (code, name, description, modules, max_companies, max_users, trial_days, active, sort) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [code, ...planBody(req.body || {})]);
    await log(db, a, 'plan.create', null, null, { code }); return { code };
  }));
  app.put('/api/console/plans/:code', h(async (req) => {
    const a = await admin(req, true); const code = String(req.params.code); await plan(code);
    await db.query('update console_plan set name = $2, description = $3, modules = $4, max_companies = $5, max_users = $6, trial_days = $7, active = $8, sort = $9 where code = $1', [code, ...planBody(req.body || {})]);
    await log(db, a, 'plan.update', null, null, { code, modules: (req.body as any)?.modules }); return { ok: true };
  }));

  // ---- trials ----
  app.get('/api/console/trials', h(async (req) => {
    await admin(req); const t = todayIn();
    const rows = (await db.query(`select t.id, t.name, t.status, t.contact_name, t.contact_email, t.contact_phone, s.plan_code, p.name plan_name, s.status sub_status,
        to_char(s.starts_on,'YYYY-MM-DD') starts_on, to_char(s.ends_on,'YYYY-MM-DD') ends_on, (s.ends_on - $1::date) days_left,
        (select count(*)::int from voucher v join company c on c.id = v.company_id where c.tenant_id = t.id) vouchers,
        (select max(x.last_seen_at) from app_session x join app_user u on u.id = x.user_id where u.tenant_id = t.id) last_seen
      from tenant t join lateral (select * from console_subscription s where s.tenant_id = t.id order by (s.status = 'active') desc, s.created_at desc limit 1) s on true join console_plan p on p.code = s.plan_code
      where s.kind = 'trial' or t.account_type = 'trial' order by s.ends_on nulls last`, [t])).rows;
    return { today: t, rows: rows.map(r => ({ ...r, state: r.sub_status === 'converted' ? 'converted' : r.sub_status !== 'active' || (r.days_left ?? 0) < 0 ? 'ended' : r.days_left <= 3 ? 'ending' : 'running' })) };
  }));

  // ---- demos ----
  app.get('/api/console/demos', h(async (req) => {
    await admin(req); const t = todayIn();
    const rows = (await db.query(`select d.id, d.tenant_id, d.prospect, d.email, to_char(d.expires_on,'YYYY-MM-DD') expires_on, (d.expires_on - $1::date) days_left, d.resets, d.last_reset_at, d.created_at,
        c.name source_name, t.status, (select max(x.last_seen_at) from app_session x join app_user u on u.id = x.user_id where u.tenant_id = d.tenant_id) last_seen,
        (select string_agg(name, ', ') from company where tenant_id = d.tenant_id) companies
      from demo_account d join tenant t on t.id = d.tenant_id left join company c on c.id = d.source_company order by d.expires_on`, [t])).rows;
    const sources = (await db.query(`select c.id, c.name, t.name customer, c.is_demo_source, (select count(*)::int from voucher v where v.company_id = c.id) vouchers
      from company c join tenant t on t.id = c.tenant_id where t.account_type <> 'demo' order by c.is_demo_source desc, vouchers desc limit 200`)).rows;
    return { today: t, rows, sources };
  }));
  app.post('/api/console/demo-sources', h(async (req) => {
    const a = await admin(req, true); const c = id(req.body?.company_id, 'company');
    const r = await db.query('update company set is_demo_source = $2 where id = $1 returning tenant_id, name', [c, !!req.body?.on]); if (!r.rowCount) throw new Bad('No such company', 404);
    await log(db, a, req.body?.on ? 'demo.source_add' : 'demo.source_remove', r.rows[0].tenant_id, c, { name: r.rows[0].name }); return { ok: true };
  }));

  /** Copies the source company into the demo account, as its only company, with the demo sign-in as owner. */
  const fillDemo = async (cl: pg.PoolClient, tid: string, userId: string, source: string, plan_code: string | null) => {
    const src = (await cl.query('select id, name from company where id = $1', [source])).rows[0]; if (!src) throw new Bad('The demo company to copy is gone; choose another');
    const doc = readBackup((await makeBackup(db, source)).buf);   // read outside the transaction (makeBackup may probe tables that are not there)
    const r = await restoreAsCopy(cl, doc, tid, src.name, userId, { otherAccount: true });
    await cl.query('update company set is_demo_source = false where id = $1', [r.companyId]);
    await cl.query(`insert into user_company (user_id, company_id, role_id) select $1, $2, id from role where tenant_id is null and code = 'owner' on conflict do nothing`, [userId, r.companyId]);
    if (plan_code) await cl.query('delete from company_module where company_id = $1', [r.companyId]);
    return r;
  };

  app.post('/api/console/demos', h(async (req) => {
    const a = await admin(req, true); const b: any = req.body || {};
    const prospect = str(b.prospect, 120); if (prospect.length < 2) throw new Bad('Enter who the demo is for');
    const source = id(b.source_company, 'demo company');
    const days = Math.round(Number(b.days ?? 7)); if (!(days >= 1 && days <= 60)) throw new Bad('A demo runs 1 to 60 days');
    const p = await plan(str(b.plan_code, 20) || 'ENTERPRISE');
    const out = await tx(async cl => {
      const tid = (await cl.query(`insert into tenant (name, account_type, contact_name, contact_email, contact_phone, notes, created_by) values ($1,'demo',$2,$3,$4,$5,$6) returning id`,
        [`Demo: ${prospect}`, prospect, str(b.email, 200) || null, str(b.phone, 20) || null, str(b.notes, 500) || null, a.id])).rows[0].id;
      const ends = plus(todayIn(), days);
      await cl.query(`insert into console_subscription (tenant_id, plan_code, kind, ends_on, created_by) values ($1,$2,'demo',$3,$4)`, [tid, p.code, ends, a.id]);
      const owner = await makeOwner(cl, tid, { email: b.email, name: prospect, password: b.password });
      const r = await fillDemo(cl, tid, owner.id, source, p.code);
      const d = (await cl.query(`insert into demo_account (tenant_id, source_company, prospect, email, expires_on, created_by) values ($1,$2,$3,$4,$5,$6) returning id`, [tid, source, prospect, owner.email, ends, a.id])).rows[0].id;
      await log(cl, a, 'demo.create', tid, r.companyId, { prospect, email: owner.email, ends_on: ends, rows: r.rows });
      return { id: d, tenant_id: tid, email: owner.email, temp_password: owner.password, expires_on: ends, rows: r.rows };
    });
    forget(); return out;
  }));

  const demoRow = async (did: string) => { const d = (await db.query('select * from demo_account where id = $1', [id(did, 'demo')])).rows[0]; if (!d) throw new Bad('No such demo', 404); return d; };
  app.post('/api/console/demos/:id/reset', h(async (req) => {
    const a = await admin(req, true); const d = await demoRow(req.params.id);
    if (!d.source_company) throw new Bad('The company this demo was copied from is gone; make a new demo');
    const r = await tx(async cl => {
      const user = (await cl.query('select id from app_user where tenant_id = $1 order by created_at limit 1', [d.tenant_id])).rows[0]?.id; if (!user) throw new Bad('The demo sign-in is gone; make a new demo');
      const old = (await cl.query('select id from company where tenant_id = $1', [d.tenant_id])).rows.map(r => r.id);
      // the old companies go with everything in them, then a fresh copy (one transaction: a failed copy keeps the old)
      const s = await currentSubscription(cl, d.tenant_id);
      await cl.query('update app_session set company_id = null where company_id = any($1)', [old]);
      await removeCompanies(cl, old);
      const r = await fillDemo(cl, d.tenant_id, user, d.source_company, s?.plan_code || null);
      await cl.query('update app_session set company_id = $2 where user_id = $1 and revoked_at is null', [user, r.companyId]);
      await cl.query('update demo_account set resets = resets + 1, last_reset_at = now() where id = $1', [d.id]);
      await log(cl, a, 'demo.reset', d.tenant_id, r.companyId, { rows: r.rows }); return r;
    });
    forget(); return { ok: true, rows: r.rows };
  }));
  app.post('/api/console/demos/:id/extend', h(async (req) => {
    const a = await admin(req, true); const d = await demoRow(req.params.id);
    const days = Math.round(Number(req.body?.days)); if (!(days >= 1 && days <= 60)) throw new Bad('Extend by 1 to 60 days');
    const t = todayIn(); const from = d.expires_on.toISOString().slice(0, 10) > t ? d.expires_on.toISOString().slice(0, 10) : t; const ends = plus(from, days);
    await db.query('update demo_account set expires_on = $2 where id = $1', [d.id, ends]);
    await db.query(`update console_subscription set ends_on = $2 where tenant_id = $1 and status = 'active'`, [d.tenant_id, ends]);
    await log(db, a, 'demo.extend', d.tenant_id, null, { days, ends_on: ends }); return { expires_on: ends };
  }));
  app.post('/api/console/demos/:id/end', h(async (req) => {
    const a = await admin(req, true); const d = await demoRow(req.params.id); const y = plus(todayIn(), -1);
    await db.query('update demo_account set expires_on = $2 where id = $1', [d.id, y]);
    await db.query('update app_session set revoked_at = now() where revoked_at is null and user_id in (select id from app_user where tenant_id = $1)', [d.tenant_id]);
    await log(db, a, 'demo.end', d.tenant_id, null, {}); return { ok: true };
  }));
  app.delete('/api/console/demos/:id', h(async (req) => {
    const a = await admin(req, true); const d = await demoRow(req.params.id);
    await tx(async cl => { await removeCompanies(cl, (await cl.query('select id from company where tenant_id = $1', [d.tenant_id])).rows.map(r => r.id));
      await log(cl, a, 'demo.delete', null, null, { prospect: d.prospect, email: d.email, tenant: d.tenant_id });
      await cl.query('delete from tenant where id = $1', [d.tenant_id]); });
    forget(); return { ok: true };
  }));

  // ---- log ----
  app.get('/api/console/log', h(async (req) => {
    await admin(req); const q: any = req.query || {};
    return (await db.query(`select l.id, l.at, l.admin_email, l.action, l.tenant_id, t.name customer, c.name company, l.detail from console_log l
      left join tenant t on t.id = l.tenant_id left join company c on c.id = l.company_id
      where ($1::uuid is null or l.tenant_id = $1) and ($2 = '' or l.action like $2 || '%') order by l.at desc limit 500`, [UUID.test(q.tenant || '') ? q.tenant : null, str(q.action, 40)])).rows;
  }));
}

/** Removes companies with everything in them (demo reset and delete only). The account's own rows stay. */
async function removeCompanies(cl: pg.PoolClient, ids: string[]) {
  if (!ids.length) return;
  await cl.query('delete from company where id = any($1)', [ids]);
}
