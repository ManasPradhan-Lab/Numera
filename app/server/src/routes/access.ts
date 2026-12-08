// USR-01..05 User and permission management (Settings › Users and Access).
// USR1 Users: login settings (designation, validity, sign-in hours and days, allowed addresses, must change password),
//   access to this company (system role or permission profile, access end date, back-dated entry limit), password reset,
//   sign out everywhere, disable and enable.
// USR2 Permission Profiles: a named set of rights per menu module or group and action (view, create, edit, delete/cancel,
//   approve, export) on top of a system role, which it can only narrow. Enforced by the preHandler below.
// USR3 External Users: everyone outside the business who can reach this company: CAs and auditors with their own login,
//   supplier portal logins, customer portal links, dealer order links and supplier registration links.
// USR4 Sessions and Sign-ins; USR5 Access Review (who can do what, and what to look at).
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { audit, Bad, companyOf, h, str, todayIst } from './common.ts';
import { hashPassword, passwordProblem } from '../auth.ts';
import { ROLE_DEFAULTS, BASE_ROLES, MODULE_NAMES, checkRequest, checkRole, clampToRole, lettersFor, type Perms } from '../../../shared/access.ts';

const ROLE_NAMES: Record<string, string> = { owner: 'Owner', accountant: 'Accountant', ca_reviewer: 'CA / Auditor', sales: 'Sales', purchase: 'Purchase', store: 'Store', viewer: 'Viewer', guard: 'Front desk / Guard', employee: 'Employee' };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const day = (v: unknown) => { const s = str(v, 10); if (!s) return null; if (!DATE.test(s)) throw new Bad('Dates are YYYY-MM-DD'); return s; };
const time = (v: unknown) => { const s = str(v, 5); if (!s) return null; if (!TIME.test(s)) throw new Bad('Times are HH:MM (24 hours)'); return s; };
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/** Keep only known area keys and action letters. */
export function cleanPerms(p: unknown): Perms {
  const out: Perms = {};
  if (!p || typeof p !== 'object') return out;
  for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
    const [m, g] = k.split('/');
    if (!(MODULE_NAMES as readonly string[]).includes(m) || k.length > 60 || (g !== undefined && !g.trim())) continue;
    out[k] = 'vcedax'.split('').filter(l => String(v ?? '').includes(l)).join('');
  }
  return out;
}

/** The company-level access row of a user (profile, end date, back-dated limit). */
export async function accessRow(db: pg.Pool, userId: string, companyId: string) {
  return (await db.query(`select uc.access_to::text access_to, uc.back_days, p.id profile_id, p.name profile, p.perms, p.active
      from user_company uc left join access_profile p on p.id = uc.profile_id where uc.user_id = $1 and uc.company_id = $2`, [userId, companyId])).rows[0] as
    { access_to: string | null; back_days: number | null; profile_id: string | null; profile: string | null; perms: Perms | null; active: boolean | null } | undefined;
}

/** What /api/auth/me tells the screens: the profile and its rights, and whether the password must be changed. */
export async function accessSummary(db: pg.Pool, u: { id: string; company_id: string | null; role: string | null }) {
  const s = (await db.query('select must_change, home_code, language from user_setting where user_id = $1', [u.id])).rows[0];
  const a = u.company_id ? await accessRow(db, u.id, u.company_id) : undefined;
  return { profile: a?.profile_id ? { id: a.profile_id, name: a.profile, perms: a.perms || {} } : null, access_to: a?.access_to ?? null, back_days: a?.back_days ?? null,
    must_change: !!s?.must_change, home: s?.home_code || null };
}

/** Why this login may not sign in now (validity dates, days, hours, address), or null. */
export async function loginBlock(db: pg.Pool, userId: string, ip: string): Promise<string | null> {
  const s = (await db.query(`select valid_from::text valid_from, valid_to::text valid_to, to_char(login_from,'HH24:MI') login_from, to_char(login_to,'HH24:MI') login_to, login_days, ip_allow
    from user_setting where user_id = $1`, [userId])).rows[0];
  if (!s) return null;
  const now = new Date(), today = todayIst();
  if (s.valid_from && today < s.valid_from) return `This login can be used from ${s.valid_from}`;
  if (s.valid_to && today > s.valid_to) return `This login ended on ${s.valid_to}`;
  const wd = String(((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7) + 1);   // 1 = Monday
  if (s.login_days && !s.login_days.includes(wd)) return 'This login cannot be used today';
  if (s.login_days === '') return 'This login cannot be used on any day';
  const hm = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
  if (s.login_from && s.login_to) {
    const inside = s.login_from <= s.login_to ? hm >= s.login_from && hm <= s.login_to : hm >= s.login_from || hm <= s.login_to;
    if (!inside) return `This login can be used between ${s.login_from} and ${s.login_to} (India time)`;
  }
  if (s.ip_allow) {
    const list = String(s.ip_allow).split(',').map(x => x.trim()).filter(Boolean);
    const addr = ip.replace(/^::ffff:/, '');
    if (list.length && !list.some(x => x.endsWith('.') || x.endsWith(':') ? addr.startsWith(x) : addr === x)) return 'This login cannot be used from this network';
  }
  return null;
}

export function registerAccess(app: FastifyInstance, db: pg.Pool) {
  // ---------- Enforcement: runs after sign-in (auth.ts) for every company request of a non-owner ----------
  app.addHook('preHandler', async (req: FastifyRequest, reply) => {
    const u = req.user; const path = req.routeOptions?.url || '';
    if (!u?.company_id || u.role === 'owner' || !path.startsWith('/api/') || /^\/api\/(auth|session|access\/me)/.test(path)) return;
    const a = await accessRow(db, u.id, u.company_id); if (!a) return;
    const today = todayIst();
    if (a.access_to && today > a.access_to) return reply.code(403).send({ error: `Your access to this company ended on ${a.access_to}. Ask its owner to extend it.` });
    const write = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    const date = (req.body as any)?.date;
    if (write && a.back_days != null && typeof date === 'string' && DATE.test(date) && date < addDays(today, -a.back_days))
      return reply.code(403).send({ error: `You can enter dates from ${addDays(today, -a.back_days)} onwards (back-dated entry limit ${a.back_days} days). Ask the owner for an older date.` });
    if (a.profile_id && a.active !== false) {
      const why = checkRequest(a.perms || {}, req.method, path);
      if (why) return reply.code(403).send({ error: why });
    } else { const why = checkRole(u.role || '', req.method, path); if (why) return reply.code(403).send({ error: why }); }
  });

  const owner = (req: any) => { if (req.user?.role !== 'owner') throw new Bad('Only the owner can manage users and permissions', 403); };
  const reader = (req: any) => { if (!['owner', 'accountant', 'ca_reviewer'].includes(req.user?.role)) throw new Bad('Your role cannot see users and permissions', 403); };
  const inject = async (req: any, method: 'POST' | 'PUT' | 'DELETE', url: string, payload?: any) => {
    const r = await app.inject({ method, url, payload, headers: { cookie: req.headers.cookie || '' } });
    const body = r.body ? JSON.parse(r.body) : {}; if (r.statusCode !== 200) throw new Bad(body.error || 'Refused', r.statusCode); return body;
  };
  const tenantOf = async (c: string) => (await db.query('select tenant_id from company where id = $1', [c])).rows[0].tenant_id as string;
  const profileOf = async (req: any, id: string) => {
    const p = (await db.query('select * from access_profile where id = $1 and tenant_id = $2', [id, await tenantOf(companyOf(req))])).rows[0];
    if (!p) throw new Bad('No such permission profile', 404); return p;
  };
  /** "role:accountant" or "profile:<id>" -> role id and profile id */
  const accessChoice = async (req: any, v: string) => {
    const [kind, val] = String(v || '').split(':');
    if (kind === 'role' && ROLE_NAMES[val]) return { role: val, profile: null as string | null };
    if (kind === 'profile' && /^[0-9a-f-]{36}$/.test(val)) { const p = await profileOf(req, val); if (!p.active) throw new Bad('That profile is switched off'); return { role: p.base_role as string, profile: p.id as string }; }
    throw new Bad('Pick a role or a permission profile');
  };
  const roleId = async (code: string) => (await db.query('select id from role where tenant_id is null and code = $1', [code])).rows[0].id;
  const owners = async (c: string) => +(await db.query(`select count(*) n from user_company uc join role r on r.id = uc.role_id where uc.company_id = $1 and r.code = 'owner'`, [c])).rows[0].n;

  // ---------- Permission profiles (USR2) ----------
  const profiles = async (c: string) => (await db.query(`select p.id, p.name, p.description, p.base_role, p.perms, p.active, to_char(p.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD') updated,
      (select count(*)::int from user_company uc where uc.profile_id = p.id) users, (select count(*)::int from user_company uc where uc.profile_id = p.id and uc.company_id = $1) here
    from access_profile p where p.tenant_id = (select tenant_id from company where id = $1) order by p.name`, [c])).rows;
  app.get('/api/access/profiles', h(async (req) => {
    reader(req); const c = companyOf(req);
    const counts = Object.fromEntries((await db.query(`select r.code, count(*)::int n from user_company uc join role r on r.id = uc.role_id where uc.company_id = $1 and uc.profile_id is null group by r.code`, [c])).rows.map((x: any) => [x.code, x.n]));
    return { profiles: await profiles(c), system: Object.keys(ROLE_NAMES).map(code => ({ code, name: ROLE_NAMES[code], perms: ROLE_DEFAULTS[code], users: counts[code] || 0 })), bases: BASE_ROLES };
  }));
  const saveProfile = async (req: any, id: string | null) => {
    owner(req); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 60); if (!name) throw new Bad('Give the profile a name');
    const base = str(b.base_role, 20); if (!(BASE_ROLES as readonly string[]).includes(base)) throw new Bad('Pick the system role this profile is based on');
    const perms = clampToRole(cleanPerms(b.perms), base);
    const t = await tenantOf(c);
    if (id) {
      const before = await profileOf(req, id);
      await db.query(`update access_profile set name = $2, description = $3, base_role = $4, perms = $5, active = $6, updated_at = now() where id = $1`, [id, name, str(b.description, 300) || null, base, JSON.stringify(perms), b.active !== false]);
      if (before.base_role !== base) {   // users on the profile move to its new base role, and sign in again
        await db.query(`update user_company set role_id = $2 where profile_id = $1`, [id, await roleId(base)]);
        await db.query(`update app_session s set company_id = null from user_company uc where uc.profile_id = $1 and s.user_id = uc.user_id and s.company_id = uc.company_id and s.revoked_at is null`, [id]);
      }
      await audit(db, req, 'access_profile', id, 'update', { name: before.name, base_role: before.base_role, perms: before.perms, active: before.active }, { name, base_role: base, perms, active: b.active !== false });
      return { ok: true, id, perms };
    }
    const r = (await db.query(`insert into access_profile (tenant_id, name, description, base_role, perms, created_by) values ($1,$2,$3,$4,$5,$6) returning id`, [t, name, str(b.description, 300) || null, base, JSON.stringify(perms), req.user.id])).rows[0];
    await audit(db, req, 'access_profile', r.id, 'insert', null, { name, base_role: base, perms });
    return { ok: true, id: r.id, perms };
  };
  app.post('/api/access/profiles', h(async (req) => saveProfile(req, null)));
  app.put('/api/access/profiles/:id', h(async (req) => saveProfile(req, String(req.params.id))));
  app.delete('/api/access/profiles/:id', h(async (req) => {
    owner(req); const p = await profileOf(req, String(req.params.id));
    const n = +(await db.query('select count(*) n from user_company where profile_id = $1', [p.id])).rows[0].n;
    if (n) throw new Bad(`${n} user${n === 1 ? ' has' : 's have'} this profile: give them another first`, 409);
    await db.query('delete from access_profile where id = $1', [p.id]);
    await audit(db, req, 'access_profile', p.id, 'delete', { name: p.name }, null);
    return { ok: true };
  }));

  // ---------- Users (USR1) ----------
  const users = async (c: string) => (await db.query(`select u.id, u.name, u.email, u.phone, u.status, r.code role, p.id profile_id, p.name profile,
      to_char(u.last_login_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_login, u.tenant_id <> co.tenant_id outside,
      uc.access_to::text access_to, uc.back_days, s.designation, s.department, s.employee_code, coalesce(s.language,'en') language, s.home_code, coalesce(s.user_type,'staff') user_type,
      s.valid_from::text valid_from, s.valid_to::text valid_to, to_char(s.login_from,'HH24:MI') login_from, to_char(s.login_to,'HH24:MI') login_to, coalesce(s.login_days,'1234567') login_days,
      s.ip_allow, coalesce(s.must_change,false) must_change, s.notes, to_char(u.password_changed_at at time zone 'Asia/Kolkata','YYYY-MM-DD') password_changed,
      (select count(*)::int from app_session x where x.user_id = u.id and x.revoked_at is null and x.expires_at > now()) sessions
    from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id join company co on co.id = uc.company_id
    left join access_profile p on p.id = uc.profile_id left join user_setting s on s.user_id = u.id
    where uc.company_id = $1 order by r.code = 'owner' desc, u.name`, [c])).rows;
  app.get('/api/access/users', h(async (req) => {
    reader(req); const c = companyOf(req);
    const ps = (await profiles(c)).filter((p: any) => p.active);
    return { users: await users(c), me: req.user.id, today: todayIst(),
      choices: [...Object.keys(ROLE_NAMES).map(k => ({ value: 'role:' + k, label: ROLE_NAMES[k], group: 'System roles' })), ...ps.map((p: any) => ({ value: 'profile:' + p.id, label: `${p.name} (on ${ROLE_NAMES[p.base_role]})`, group: 'Permission profiles' }))] };
  }));
  const saveSettings = async (req: any, id: string, b: any) => {
    const days = b.login_days == null ? '1234567' : String(b.login_days).replace(/[^1-7]/g, '').split('').filter((x, i, a) => a.indexOf(x) === i).sort().join('');
    const vf = day(b.valid_from), vt = day(b.valid_to); if (vf && vt && vt < vf) throw new Bad('The login ends before it starts');
    const lf = time(b.login_from), lt = time(b.login_to); if (!!lf !== !!lt) throw new Bad('Give both sign-in times, or neither');
    const ip = str(b.ip_allow, 300).split(',').map(x => x.trim()).filter(Boolean);
    if (ip.some(x => !/^[0-9a-f.:]+$/i.test(x))) throw new Bad('Allowed addresses are IP addresses, or prefixes ending in a dot, separated by commas');
    const home = str(b.home_code, 8).toUpperCase() || null;
    const lang = b.language === 'hi' ? 'hi' : 'en', type = ['staff', 'service', 'temporary'].includes(b.user_type) ? b.user_type : 'staff';
    const before = (await db.query('select * from user_setting where user_id = $1', [id])).rows[0] || null;
    const row = [id, str(b.designation, 60) || null, str(b.department, 60) || null, str(b.employee_code, 30) || null, lang, home, type, vf, vt, lf, lt, days, ip.join(', ') || null, !!b.must_change, str(b.notes, 500) || null];
    await db.query(`insert into user_setting (user_id, designation, department, employee_code, language, home_code, user_type, valid_from, valid_to, login_from, login_to, login_days, ip_allow, must_change, notes)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      on conflict (user_id) do update set designation = $2, department = $3, employee_code = $4, language = $5, home_code = $6, user_type = $7, valid_from = $8, valid_to = $9,
        login_from = $10, login_to = $11, login_days = $12, ip_allow = $13, must_change = $14, notes = $15, updated_at = now()`, row);
    if (b.name || b.phone !== undefined) await db.query('update app_user set name = coalesce(nullif($2,\'\'), name), phone = $3 where id = $1', [id, str(b.name, 80), str(b.phone, 20) || null]);
    await audit(db, req, 'user_setting', id, before ? 'update' : 'insert', before, { designation: row[1], department: row[2], valid_from: vf, valid_to: vt, login_from: lf, login_to: lt, login_days: days, ip_allow: row[12], must_change: !!b.must_change });
  };
  const saveCompanyAccess = async (req: any, c: string, cur: any, b: any) => {
    const back = b.back_days === '' || b.back_days == null ? null : Math.round(Number(b.back_days));
    if (back != null && !(back >= 0 && back <= 3650)) throw new Bad('Back-dated entries: 0 to 3650 days, or blank for no limit');
    const to = day(b.access_to);
    let role = cur.role, profile = cur.profile_id;
    if (b.access) {
      const ch = await accessChoice(req, b.access);
      if ((ch.role !== cur.role || ch.profile !== cur.profile_id) && cur.id === req.user.id) throw new Bad('You cannot change your own access');
      if (cur.role === 'owner' && ch.role !== 'owner' && (await owners(c)) < 2) throw new Bad('The company needs at least one owner');
      role = ch.role; profile = ch.profile;
    }
    if (role === 'owner' && (to || back != null)) throw new Bad('An owner has no end date or back-dated limit');
    await db.query('update user_company set role_id = $3, profile_id = $4, access_to = $5, back_days = $6 where user_id = $1 and company_id = $2', [cur.id, c, await roleId(role), profile, to, back]);
    if (role !== cur.role || profile !== cur.profile_id) await db.query('update app_session set company_id = null where user_id = $1 and company_id = $2 and revoked_at is null', [cur.id, c]);
    await audit(db, req, 'user_company', cur.id, 'update', { role: cur.role, profile: cur.profile, access_to: cur.access_to, back_days: cur.back_days }, { role, profile_id: profile, access_to: to, back_days: back });
  };
  const userIn = async (c: string, id: string) => { const u = (await users(c)).find((x: any) => x.id === id); if (!u) throw new Bad('No such user in this company', 404); return u; };

  app.post('/api/access/users', h(async (req) => {
    owner(req); const c = companyOf(req); const b = req.body || {};
    const ch = await accessChoice(req, b.access || 'role:accountant');
    const r = await inject(req, 'POST', '/api/users', { email: b.email, name: b.name, password: b.password, role: ch.role });
    if (!r.created) {   // an existing login: an invitation, which carries the profile and end date until accepted
      await db.query(`update company_invite set profile_id = $3, access_to = $4 where company_id = $1 and user_id = (select id from app_user where email = $2)`, [c, str(b.email, 120).toLowerCase(), ch.profile, day(b.access_to)]);
      return { ok: true, invited: true };
    }
    await saveSettings(req, r.id, { ...b, must_change: b.must_change !== false });
    await saveCompanyAccess(req, c, await userIn(c, r.id), { ...b, access: undefined });
    if (ch.profile) await db.query('update user_company set profile_id = $3 where user_id = $1 and company_id = $2', [r.id, c, ch.profile]);
    return { ok: true, id: r.id, created: true };
  }));
  app.put('/api/access/users/:id', h(async (req) => {
    owner(req); const c = companyOf(req); const b = req.body || {}; const cur = await userIn(c, String(req.params.id));
    if (!cur.outside) await saveSettings(req, cur.id, b);
    await saveCompanyAccess(req, c, cur, b);
    return { ok: true };
  }));
  const ownLogin = async (req: any) => { owner(req); const c = companyOf(req); const cur = await userIn(c, String(req.params.id)); if (cur.outside) throw new Bad('This login belongs to another business account; its own owner manages it'); return cur; };
  app.post('/api/access/users/:id/password', h(async (req) => {
    const cur = await ownLogin(req); const pw = String(req.body?.password || '');
    const min = +((await db.query(`select value from setting_default where key = 'sec.password_min_length'`)).rows[0]?.value ?? 10);
    const bad = passwordProblem(pw, min); if (bad) throw new Bad(bad);
    await db.query(`update app_user set password_hash = $2, password_changed_at = now(), failed_logins = 0, status = case when status = 'locked' then 'active' else status end where id = $1`, [cur.id, await hashPassword(pw)]);
    await db.query(`insert into user_setting (user_id, must_change) values ($1,$2) on conflict (user_id) do update set must_change = $2, updated_at = now()`, [cur.id, req.body?.must_change !== false]);
    await db.query('update app_session set revoked_at = now() where user_id = $1 and revoked_at is null and id <> $2', [cur.id, req.user.session_id ?? '00000000-0000-0000-0000-000000000000']);
    await audit(db, req, 'app_user', cur.id, 'update', null, { password: 'reset by owner', must_change: req.body?.must_change !== false });
    return { ok: true };
  }));
  app.post('/api/access/users/:id/signout', h(async (req) => {
    owner(req); const c = companyOf(req); const cur = await userIn(c, String(req.params.id));
    if (cur.id === req.user.id) throw new Bad('Use Sign out for yourself');
    const n = (await db.query(cur.outside ? 'update app_session set company_id = null where user_id = $1 and company_id = $2 and revoked_at is null' : 'update app_session set revoked_at = now() where user_id = $1 and revoked_at is null and $2::uuid is not null', [cur.id, c])).rowCount;
    await audit(db, req, 'app_user', cur.id, 'update', null, { signed_out: n });
    return { ok: true, ended: n };
  }));
  app.post('/api/access/users/:id/status', h(async (req) => {
    const cur = await ownLogin(req); const st = String(req.body?.status);
    if (!['active', 'disabled'].includes(st)) throw new Bad('Status is active or disabled');
    if (cur.id === req.user.id) throw new Bad('You cannot switch off your own login');
    await db.query(`update app_user set status = $2, failed_logins = 0 where id = $1`, [cur.id, st]);
    if (st === 'disabled') await db.query('update app_session set revoked_at = now() where user_id = $1 and revoked_at is null', [cur.id]);
    await audit(db, req, 'app_user', cur.id, 'update', { status: cur.status }, { status: st });
    return { ok: true };
  }));

  // ---------- External users (USR3) ----------
  app.get('/api/access/external', h(async (req) => {
    reader(req); const c = companyOf(req); const t = await tenantOf(c);
    const outside = (await db.query(`select u.id, u.name, u.email, r.code role, p.name profile, uc.access_to::text access_to, u.status,
        to_char(u.last_login_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_login, false pending
      from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id left join access_profile p on p.id = uc.profile_id
      where uc.company_id = $1 and (u.tenant_id <> $2 or r.code = 'ca_reviewer')
      union all select i.id, u.name, u.email, r.code, p.name, i.access_to::text, 'invited', null, true
      from company_invite i join app_user u on u.id = i.user_id join role r on r.id = i.role_id left join access_profile p on p.id = i.profile_id where i.company_id = $1 order by 2`, [c, t])).rows;
    const suppliers = (await db.query(`select v.id, v.name, v.email, l.name party, v.is_admin, v.status, v.invite_hash is not null and v.password_hash is null pending,
        to_char(v.last_login_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_login, v.locked_until > now() locked
      from vendor_login v join ledger l on l.id = v.ledger_id where v.company_id = $1 order by l.name, v.name`, [c])).rows;
    const customers = (await db.query(`select p.id, l.name party, p.expires_on::text expires, p.revoked_at is not null revoked, p.views,
        to_char(p.last_seen_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_seen, p.expires_on < current_date expired
      from portal_link p join ledger l on l.id = p.ledger_id where p.company_id = $1 order by p.revoked_at is null desc, p.created_at desc limit 300`, [c])).rows;
    const dealers = (await db.query(`select d.id, l.name party, d.tier, d.status, d.link_expires::text expires, d.token_hash is not null live, d.link_expires < current_date expired
      from dealer d join ledger l on l.id = d.ledger_id where d.company_id = $1 order by l.name`, [c])).rows;
    const registration = (await db.query(`select id, kind, firm, email, expires::text expires, used_at is not null used, revoked_at is not null revoked, expires < current_date expired
      from supplier_reg_link where company_id = $1 order by revoked_at is null desc, created_at desc limit 200`, [c])).rows;
    const live = (rows: any[], f: (x: any) => boolean) => rows.filter(f).length;
    return { outside, suppliers, customers, dealers, registration, today: todayIst(),
      totals: { outside: outside.length, suppliers: live(suppliers, x => x.status === 'active'), customers: live(customers, x => !x.revoked && !x.expired), dealers: live(dealers, x => x.live && !x.expired), registration: live(registration, x => !x.revoked && !x.expired && !(x.kind === 'invite' && x.used)) } };
  }));
  const KINDS = ['outside', 'supplier', 'customer', 'dealer', 'registration'];
  app.post('/api/access/external/:kind/:id/:act', h(async (req) => {
    owner(req); const c = companyOf(req); const { kind, id, act } = req.params as any;
    if (!KINDS.includes(kind) || !['revoke', 'restore'].includes(act)) throw new Bad('Unknown action', 404);
    let n = 0;
    if (kind === 'outside') {
      if (act !== 'revoke') throw new Bad('Give access again from Users');
      const inv = await db.query('delete from company_invite where id = $1 and company_id = $2', [id, c]); n = inv.rowCount || 0;
      if (!n) { const cur = await userIn(c, id); if (cur.role === 'owner') throw new Bad('Owners are removed from Users'); return inject(req, 'DELETE', '/api/users/' + id); }
    }
    if (kind === 'supplier') {
      n = (await db.query(`update vendor_login set status = $3, failed = 0, locked_until = null where id = $1 and company_id = $2`, [id, c, act === 'revoke' ? 'disabled' : 'active'])).rowCount || 0;
      if (act === 'revoke') await db.query('update vendor_session set revoked_at = now() where login_id = $1 and revoked_at is null', [id]);
    }
    if (kind === 'customer') { if (act !== 'revoke') throw new Bad('Make a new link from Customer Portal (PRT1)'); n = (await db.query('update portal_link set revoked_at = now() where id = $1 and company_id = $2 and revoked_at is null', [id, c])).rowCount || 0; }
    if (kind === 'dealer') { if (act !== 'revoke') throw new Bad('Make a new link from Dealers (DLR1)'); n = (await db.query('update dealer set token_hash = null where id = $1 and company_id = $2', [id, c])).rowCount || 0; }
    if (kind === 'registration') { if (act !== 'revoke') throw new Bad('Make a new link from Registration Links (VRL1)'); n = (await db.query('update supplier_reg_link set revoked_at = now() where id = $1 and company_id = $2 and revoked_at is null', [id, c])).rowCount || 0; }
    if (!n) throw new Bad('Nothing to change: not found, or already done', 404);
    await audit(db, req, 'external_access', id, 'update', null, { kind, act });
    return { ok: true };
  }));
  app.put('/api/access/external/outside/:id', h(async (req) => {
    owner(req); const c = companyOf(req); const to = day(req.body?.access_to); const id = String(req.params.id);
    let n = (await db.query(`update user_company uc set access_to = $3 from role r where r.id = uc.role_id and r.code <> 'owner' and uc.user_id = $1 and uc.company_id = $2`, [id, c, to])).rowCount;
    if (!n) n = (await db.query('update company_invite set access_to = $3 where id = $1 and company_id = $2', [id, c, to])).rowCount;
    if (!n) throw new Bad('No such outside user', 404);
    await audit(db, req, 'user_company', id, 'update', null, { access_to: to });
    return { ok: true };
  }));
  app.post('/api/access/external/invite', h(async (req) => {
    owner(req); const c = companyOf(req); const b = req.body || {};
    const ch = await accessChoice(req, b.access || 'role:ca_reviewer'); if (ch.role === 'owner') throw new Bad('Outside people cannot be owners');
    const to = day(b.access_to);
    const email = str(b.email, 120).toLowerCase();
    await inject(req, 'POST', '/api/users', { email, role: ch.role });
    // Invitation (existing login) or, if already in the company, its access row
    await db.query(`update company_invite set profile_id = $3, access_to = $4 where company_id = $1 and user_id = (select id from app_user where email = $2)`, [c, email, ch.profile, to]);
    return { ok: true };
  }));

  // ---------- Sessions and sign-ins (USR4) ----------
  app.get('/api/access/sessions', h(async (req) => {
    owner(req); const c = companyOf(req);
    const sessions = (await db.query(`select s.id, u.name, u.email, s.ip, s.user_agent, s.company_id = $1 here, to_char(s.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') started,
        to_char(s.last_seen_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_seen, s.id = $2 mine
      from app_session s join app_user u on u.id = s.user_id join user_company uc on uc.user_id = s.user_id and uc.company_id = $1
      where s.revoked_at is null and s.expires_at > now() order by s.last_seen_at desc limit 300`, [c, req.user.session_id ?? null])).rows;
    const signins = (await db.query(`select to_char(e.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, e.email, u.name, e.ok, e.reason, e.ip
      from login_event e left join app_user u on u.id = e.user_id
      where e.user_id in (select user_id from user_company where company_id = $1) order by e.at desc limit 300`, [c])).rows;
    const failed = signins.filter((x: any) => !x.ok).length;
    return { sessions, signins, totals: { sessions: sessions.length, users_on: new Set(sessions.map((s: any) => s.email)).size, failed } };
  }));
  app.post('/api/access/sessions/:id/end', h(async (req) => {
    owner(req); const c = companyOf(req);
    if (req.params.id === req.user.session_id) throw new Bad('That is this sign-in: use Sign out');
    const r = await db.query(`update app_session s set revoked_at = now() from user_company uc, app_user u, company co
      where s.id = $1 and uc.user_id = s.user_id and uc.company_id = $2 and u.id = s.user_id and co.id = $2 and s.revoked_at is null
      and (u.tenant_id = co.tenant_id or s.company_id = $2) returning s.user_id`, [req.params.id, c]);
    if (!r.rowCount) throw new Bad('No such sign-in', 404);
    await audit(db, req, 'app_session', String(req.params.id), 'update', null, { ended: true });
    return { ok: true };
  }));

  // ---------- Access review (USR5) ----------
  app.get('/api/access/review', h(async (req) => {
    reader(req); const c = companyOf(req); const today = todayIst();
    const list = await users(c);
    const ps = new Map((await profiles(c)).map((p: any) => [p.id, p]));
    const rows = list.map((u: any) => {
      const perms: Perms = u.profile_id ? ps.get(u.profile_id)?.perms || {} : ROLE_DEFAULTS[u.role] || {};
      const modules = Object.fromEntries(MODULE_NAMES.map(m => {
        const own = lettersFor(perms, m); const groups = Object.keys(perms).filter(k => k.startsWith(m + '/')).map(k => perms[k]);
        return [m, own || groups.reduce((a, g) => a + g.split('').filter(l => !a.includes(l)).join(''), '')];
      }));
      const flags: string[] = [];
      if (u.role === 'owner') flags.push('Owner: everything');
      for (const [k, v] of Object.entries(perms)) if (v.includes('c') && v.includes('a') && u.role !== 'owner') flags.push(`Makes and approves in ${k.replace('/', ' › ')}`);
      if (u.outside) flags.push('Outside login');
      if (u.access_to && u.access_to < today) flags.push('Access has ended');
      else if (u.access_to) flags.push(`Access ends ${u.access_to}`);
      if (!u.last_login) flags.push('Never signed in');
      else if (u.last_login.slice(0, 10) < addDays(today, -90)) flags.push('No sign-in for 90 days');
      if (u.status !== 'active') flags.push('Login ' + u.status);
      if (!u.outside && u.role !== 'owner' && !u.password_changed) flags.push('Password never changed');
      return { id: u.id, name: u.name, email: u.email, access: u.profile || ROLE_NAMES[u.role], role: u.role, status: u.status, modules, flags };
    });
    return { rows, modules: MODULE_NAMES, totals: { users: rows.length, owners: rows.filter((r: any) => r.role === 'owner').length, flagged: rows.filter((r: any) => r.flags.some((f: string) => !/^Owner|^Access ends/.test(f))).length } };
  }));

  app.get('/api/access/me', h(async (req) => accessSummary(db, req.user)));
}
