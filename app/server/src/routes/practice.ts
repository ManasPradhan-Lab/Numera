// PLT-13 CA multi-client access. "My Clients" (CA01): every company this login can open, across business accounts, with what needs
// Paths sit under /api/users so API keys cannot reach them (auth.ts refuses /api/users* for keys).
// doing in each (returns overdue or due this week, held entries, last entry, lock date), one click to open it.
// "Company Users" (US02): the owner gives people access to this company: a new user with a first password, or an existing login
// (a CA who already uses Numera for other clients) found by e-mail. Roles can be changed and access removed; the last owner stays.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { audit, Bad, companyOf, h, str } from './common.ts';
import { calendar } from './compliance.ts';
import { hashPassword, passwordProblem } from '../auth.ts';

const ROLES = ['owner', 'accountant', 'ca_reviewer', 'sales', 'purchase', 'store', 'viewer', 'guard'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function registerPractice(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/users/me/clients', h(async (req) => {
    const rows = (await db.query(`select c.id, c.name, c.state_code, r.code role, r.name role_name, t.name account, c.id = $2 as current,
        (select string_agg(g.gstin, ', ' order by g.gstin) from gst_registration g where g.company_id = c.id) gstin,
        (select label from fiscal_year f where f.company_id = c.id order by starts_on desc limit 1) fy,
        (select to_char(max(v.date),'YYYY-MM-DD') from voucher v where v.company_id = c.id and v.status = 'posted') last_entry,
        (select to_char(max(v.created_at at time zone 'Asia/Kolkata'),'YYYY-MM-DD') from voucher v where v.company_id = c.id) last_saved,
        (select count(*)::int from voucher v where v.company_id = c.id and v.status = 'posted' and v.is_optional) held,
        (select value #>> '{}' from company_setting s where s.company_id = c.id and s.key = 'acc.lock_date') lock_date
      from user_company uc join company c on c.id = uc.company_id join role r on r.id = uc.role_id join tenant t on t.id = c.tenant_id
      where uc.user_id = $1 order by c.name`, [req.user!.id, req.user!.company_id])).rows;
    for (const x of rows) {
      const cal = await calendar(db, x.id, {});
      const open = cal.items.filter((i: any) => i.status === 'overdue' || i.status === 'due_soon');
      x.overdue = cal.counts.overdue; x.due_soon = cal.counts.due_soon;
      x.next = open[0] ? { date: open[0].date, title: open[0].title, detail: open[0].detail, status: open[0].status } : null;
    }
    const n = (f: (x: any) => boolean) => rows.filter(f).length;
    return { clients: rows, totals: { clients: rows.length, overdue: n(x => x.overdue > 0), due_soon: n(x => x.due_soon > 0), held: n(x => x.held > 0) } };
  }));

  // ---------- Company users ----------
  const owner = (req: any) => { if (req.user?.role !== 'owner') throw new Bad('Only the owner can give or change access to this company', 403); };
  const list = async (c: string) => (await db.query(`select u.id, u.name, u.email, u.status, r.code role, r.name role_name, to_char(u.last_login_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_login,
      u.tenant_id <> c.tenant_id as outside
    from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id join company c on c.id = uc.company_id
    where uc.company_id = $1 order by r.code = 'owner' desc, u.name`, [c])).rows;
  const roleId = async (code: string) => { if (!ROLES.includes(code)) throw new Bad('Pick a role'); return (await db.query(`select id from role where tenant_id is null and code = $1`, [code])).rows[0].id; };
  const owners = async (c: string) => +(await db.query(`select count(*) n from user_company uc join role r on r.id = uc.role_id where uc.company_id = $1 and r.code = 'owner'`, [c])).rows[0].n;
  // A user taken off a company (or moved) must not keep working there on an open sign-in.
  const closeSessions = (u: string, c: string) => db.query(`update app_session set company_id = null where user_id = $1 and company_id = $2 and revoked_at is null`, [u, c]);

  app.get('/api/users', h(async (req) => {
    const c = companyOf(req); if (!['owner', 'accountant'].includes(req.user.role)) throw new Bad('Your role cannot see the users of this company', 403);
    return { users: await list(c), roles: (await db.query(`select code, name, description from role where tenant_id is null and code = any($1) order by array_position($1, code)`, [ROLES])).rows, me: req.user.id };
  }));

  app.post('/api/users', h(async (req) => {
    owner(req); const c = companyOf(req); const b = req.body || {};
    const email = str(b.email, 120).toLowerCase(); if (!EMAIL.test(email)) throw new Bad('Enter a valid e-mail');
    const rid = await roleId(str(b.role, 20));
    let u = (await db.query('select id, name from app_user where email = $1', [email])).rows[0]; let created = false;
    if (u && (await db.query('select 1 from user_company where user_id = $1 and company_id = $2', [u.id, c])).rowCount) throw new Bad(`${email} already has access to this company`);
    if (!u) {
      const name = str(b.name, 80); if (!name) throw new Bad('Enter the person\'s name (this e-mail has no Numera login yet)');
      const min = +((await db.query(`select value from setting_default where key = 'sec.password_min_length'`)).rows[0]?.value ?? 10);
      const bad = passwordProblem(String(b.password || ''), min); if (bad) throw new Bad(bad + ' (first password for the new user)');
      const t = (await db.query('select tenant_id from company where id = $1', [c])).rows[0].tenant_id;
      u = (await db.query(`insert into app_user (tenant_id, email, name, password_hash) values ($1,$2,$3,$4) returning id, name`, [t, email, name, await hashPassword(String(b.password))])).rows[0];
      created = true;
    }
    await db.query('insert into user_company (user_id, company_id, role_id) values ($1,$2,$3)', [u.id, c, rid]);
    await audit(db, req, 'user_company', u.id, 'insert', null, { email, role: b.role, new_login: created });
    return { ok: true, id: u.id, created, users: await list(c) };
  }));

  app.put('/api/users/:id', h(async (req) => {
    owner(req); const c = companyOf(req); const id = String(req.params.id); const b = req.body || {};
    const cur = (await list(c)).find(x => x.id === id); if (!cur) throw new Bad('No such user in this company', 404);
    if (b.unlock) {
      if (cur.outside) throw new Bad('This login belongs to another business account; its own owner can unlock it');
      await db.query(`update app_user set status = 'active', failed_logins = 0 where id = $1 and status = 'locked'`, [id]);
      await audit(db, req, 'app_user', id, 'update', { status: cur.status }, { status: 'active' });
    }
    if (b.role && b.role !== cur.role) {
      if (id === req.user.id) throw new Bad('You cannot change your own role');
      if (cur.role === 'owner' && (await owners(c)) < 2) throw new Bad('The company needs at least one owner');
      await db.query('update user_company set role_id = $3 where user_id = $1 and company_id = $2', [id, c, await roleId(str(b.role, 20))]);
      await closeSessions(id, c);
      await audit(db, req, 'user_company', id, 'update', { role: cur.role }, { role: b.role });
    }
    return { ok: true, users: await list(c) };
  }));

  app.delete('/api/users/:id', h(async (req) => {
    owner(req); const c = companyOf(req); const id = String(req.params.id);
    const cur = (await list(c)).find(x => x.id === id); if (!cur) throw new Bad('No such user in this company', 404);
    if (id === req.user.id) throw new Bad('You cannot remove yourself');
    if (cur.role === 'owner' && (await owners(c)) < 2) throw new Bad('The company needs at least one owner');
    await db.query('delete from user_godown where user_id = $1 and company_id = $2', [id, c]);
    await db.query('delete from user_company where user_id = $1 and company_id = $2', [id, c]);
    await closeSessions(id, c);
    await audit(db, req, 'user_company', id, 'delete', { email: cur.email, role: cur.role }, null);
    return { ok: true, users: await list(c) };
  }));
}
