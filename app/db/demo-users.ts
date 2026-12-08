// APP-02 Demo sign-ins, one per job and module (shared/apps.ts DEMO_USERS), added to the demo company by db:migrate.
// Runs only where the demo owner (demo@numera.local) exists. Safe to run again: a sign-in that exists keeps its password,
// role and links; only what is missing is added. Password: DEMO_USERS_PASSWORD, else the default Manas chose.
// Where the demo books have no employee, driver, salesman or supplier for a sign-in to be linked to, a demo one is added.
import type pg from 'pg';
import { DEMO_USERS, DEMO_USERS_PASSWORD } from '../shared/apps.ts';
import { hashPassword, passwordProblem, verifyPassword } from '../server/src/auth.ts';

export async function seedDemoUsers(client: pg.Client) {
  if (process.env.DEMO_USERS === 'off') return;
  const demo = (await client.query(`select u.id, u.tenant_id from app_user u where u.email = 'demo@numera.local'`)).rows[0];
  if (!demo) return;
  const co = (await client.query(`select uc.company_id id from user_company uc join company c on c.id = uc.company_id where uc.user_id = $1 order by c.created_at limit 1`, [demo.id])).rows[0]?.id;
  if (!co) return;
  let pw = process.env.DEMO_USERS_PASSWORD || DEMO_USERS_PASSWORD;
  if (passwordProblem(pw, 10)) { console.warn('DEMO_USERS_PASSWORD not used: ' + passwordProblem(pw, 10)); pw = DEMO_USERS_PASSWORD; }
  const hash = await hashPassword(pw);
  let added = 0;
  const step = async (what: string, f: () => Promise<void>) => {
    await client.query('savepoint demo_user');
    try { await f(); await client.query('release savepoint demo_user'); }
    catch (e: any) { await client.query('rollback to savepoint demo_user'); console.warn(`demo sign-in ${what} skipped: ${e.message}`); }
  };
  await client.query('begin');
  try {
    for (const d of DEMO_USERS) await step(d.email, async () => {
      if (d.link === 'vendor') {   // the supplier portal has its own sign-ins, per supplier ledger
        if ((await client.query('select 1 from vendor_login where company_id = $1 and lower(email) = $2', [co, d.email])).rowCount) return;
        let led = (await client.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'sc' and l.is_active order by l.created_at limit 1`, [co])).rows[0]?.id;
        if (!led) led = (await client.query(`insert into ledger (company_id, group_id, name, is_bill_wise) select $1, id, 'Demo Supplier Pvt Ltd', true from account_group where company_id = $1 and code = 'sc' returning id`, [co])).rows[0]?.id;
        if (!led) throw new Error('no Sundry Creditors group');
        await client.query(`insert into vendor_login (company_id, ledger_id, email, name, is_admin, password_hash, created_by) values ($1,$2,$3,$4,true,$5,$6)`, [co, led, d.email, d.name, hash, demo.id]);
        added++; return;
      }
      if (d.link === 'customer') {   // CPT-01: the customer portal has its own sign-ins, per customer ledger
        if ((await client.query('select 1 from cp_login where company_id = $1 and lower(email) = $2', [co, d.email])).rowCount) return;
        let led = (await client.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'sd' and l.is_active order by l.created_at limit 1`, [co])).rows[0]?.id;
        if (!led) led = (await client.query(`insert into ledger (company_id, group_id, name, is_bill_wise) select $1, id, 'Demo Customer Pvt Ltd', true from account_group where company_id = $1 and code = 'sd' returning id`, [co])).rows[0]?.id;
        if (!led) throw new Error('no Sundry Debtors group');
        await client.query(`insert into cp_login (company_id, ledger_id, email, name, is_admin, password_hash, created_by) values ($1,$2,$3,$4,true,$5,$6)`, [co, led, d.email, d.name, hash, demo.id]);
        added++; return;
      }
      const u = (await client.query(`insert into app_user (tenant_id, email, name, status, password_hash, password_changed_at) values ($1,$2,$3,'active',$4, now())
        on conflict (email) do nothing returning id`, [demo.tenant_id, d.email, d.name, hash])).rows[0]?.id;
      if (!u) return;   // already there: leave it as it is
      added++;
      let profile: string | null = null;
      if (d.profile) profile = (await client.query(`insert into access_profile (tenant_id, name, description, base_role, perms, created_by) values ($1,$2,$3,$4,$5,$6)
        on conflict (tenant_id, name) do update set perms = excluded.perms returning id`, [demo.tenant_id, d.profile.name, 'Demo sign-in ' + d.email, d.role, JSON.stringify(d.profile.perms), demo.id])).rows[0].id;
      await client.query(`insert into user_company (user_id, company_id, role_id, profile_id) values ($1,$2,(select id from role where tenant_id is null and code = $3),$4) on conflict do nothing`, [u, co, d.role, profile]);
      if (d.console) await client.query(`update app_user set console_role = 'admin' where id = $1 and console_role is null`, [u]);
      if (d.link === 'employee' || d.link === 'driver') {
        let emp = (await client.query(`select id from employee where company_id = $1 and user_id is null and dol is null order by code limit 1`, [co])).rows[0]?.id;
        if (!emp || d.link === 'driver') emp = (await client.query(`insert into employee (company_id, code, name, doj, department, designation, email) values ($1,$2,$3,'2026-04-01',$4,$5,$6) returning id`,
          [co, d.link === 'driver' ? 'DEMO-DRV' : 'DEMO-EMP', d.name, d.link === 'driver' ? 'Logistics' : 'Sales', d.link === 'driver' ? 'Driver' : 'Executive', d.email])).rows[0].id;
        await client.query('update employee set user_id = $2 where id = $1', [emp, u]);
        if (d.link === 'driver') {
          const drv = (await client.query('select id from fleet_driver where company_id = $1 and user_id is null and active order by created_at limit 1', [co])).rows[0]?.id;
          if (drv) await client.query('update fleet_driver set user_id = $2, employee_id = coalesce(employee_id, $3) where id = $1', [drv, u, emp]);
          else await client.query(`insert into fleet_driver (company_id, name, employee_id, user_id, licence_class) values ($1,$2,$3,$4,'LMV')`, [co, d.name, emp, u]);
        }
      }
      if (d.link === 'salesman') {
        const s = (await client.query('select id from salesman where company_id = $1 and user_id is null and is_active order by created_at limit 1', [co])).rows[0]?.id;
        if (s) await client.query('update salesman set user_id = $2 where id = $1', [s, u]);
        else await client.query('insert into salesman (company_id, name, user_id) values ($1,$2,$3)', [co, d.name, u]);
      }
    });
    // BUG-103: the default password is in the public repo. Once DEMO_USERS_PASSWORD is set, any demo sign-in still on the
    // default moves to it and its open sessions end, so a live demo is not open to anyone who reads the code.
    if (pw !== DEMO_USERS_PASSWORD) {
      const emails = DEMO_USERS.map(d => d.email.toLowerCase()); let moved = 0;
      for (const t of ['app_user', 'vendor_login', 'cp_login']) {
        const rows = (await client.query(`select id, password_hash from ${t} where lower(email) = any($1)`, [emails])).rows;
        for (const r of rows) if (r.password_hash && await verifyPassword(DEMO_USERS_PASSWORD, r.password_hash)) {
          await client.query(`update ${t} set password_hash = $2 where id = $1`, [r.id, hash]); moved++;
          await client.query(t === 'app_user' ? 'delete from app_session where user_id = $1' : `delete from ${t === 'cp_login' ? 'cp_session' : 'vendor_session'} where login_id = $1`, [r.id]);
        }
      }
      if (moved) console.log(`demo sign-ins moved off the default password: ${moved}`);
    }
    await client.query('commit');
  } catch (e) { await client.query('rollback'); throw e; }
  if (added) console.log(`demo sign-ins added: ${added} (password ${process.env.DEMO_USERS_PASSWORD ? 'from DEMO_USERS_PASSWORD' : 'default'})`);
}
