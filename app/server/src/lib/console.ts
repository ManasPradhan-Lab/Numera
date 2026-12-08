// CON-02..07: what the Console decides for an account and a company, read on every request (cached a few seconds):
// switched-off modules of a company, a suspended or expired account, a trial that ended (read-only), plan limits.
import type pg from 'pg';
import { MODULE_DEFS, TOGGLEABLE, effectiveOff, groupsOff } from '../../../shared/modules.ts';

type Db = pg.Pool | pg.PoolClient;
export type AccountState = {
  kind: 'customer' | 'trial' | 'demo' | 'internal'; status: string; plan: string | null; plan_name: string | null;
  ends_on: string | null; days_left: number | null; max_companies: number | null; max_users: number | null;
  blocked: string | null;      // cannot sign in or use the API
  read_only: string | null;    // can look, cannot change (trial ended)
};

const TTL = 5000;
const cache = new Map<string, { at: number; v: any }>();
const cached = async <T>(k: string, f: () => Promise<T>): Promise<T> => {
  const c = cache.get(k); if (c && Date.now() - c.at < TTL) return c.v;
  const v = await f(); cache.set(k, { at: Date.now(), v }); if (cache.size > 2000) cache.clear(); return v;
};
/** Call after any Console change so the next request sees it at once. */
export const forget = () => cache.clear();

/** Today in India as YYYY-MM-DD. */
export const todayIn = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const dmy = (d: string) => d.split('-').reverse().join('-');

/** The current subscription of an account: the latest one still active (or the latest of any status). */
export async function currentSubscription(db: Db, tenantId: string) {
  return (await db.query(`select s.*, to_char(s.starts_on,'YYYY-MM-DD') starts_on, to_char(s.ends_on,'YYYY-MM-DD') ends_on, p.name plan_name, p.modules plan_modules,
      coalesce(s.max_companies, p.max_companies) lim_companies, coalesce(s.max_users, p.max_users) lim_users
    from console_subscription s join console_plan p on p.code = s.plan_code where s.tenant_id = $1
    order by (s.status = 'active') desc, s.created_at desc limit 1`, [tenantId])).rows[0] || null;
}

export function accountState(db: Db, tenantId: string): Promise<AccountState> {
  return cached('acct:' + tenantId, async () => {
    const t = (await db.query(`select t.status, t.account_type, to_char(d.expires_on,'YYYY-MM-DD') demo_ends from tenant t left join demo_account d on d.tenant_id = t.id where t.id = $1`, [tenantId])).rows[0];
    if (!t) return { kind: 'customer', status: 'closed', plan: null, plan_name: null, ends_on: null, days_left: null, max_companies: null, max_users: null, blocked: 'This account no longer exists', read_only: null } as AccountState;
    const s = await currentSubscription(db, tenantId);
    const today = todayIn();
    const ends = t.account_type === 'demo' ? (t.demo_ends || s?.ends_on || null) : (s?.ends_on || null);
    const days = ends ? Math.round((Date.parse(ends) - Date.parse(today)) / 86400000) : null;
    let blocked: string | null = null, ro: string | null = null;
    if (t.status === 'suspended') blocked = 'This Numera account is on hold. Please contact Numera.';
    else if (t.status === 'closed') blocked = 'This Numera account is closed.';
    else if (t.account_type === 'demo' && days != null && days < 0) blocked = `This demo ended on ${dmy(ends!)}. Please contact Numera to continue.`;
    else if (t.account_type === 'trial' && (s?.status !== 'active' || (days != null && days < 0))) ro = `Your free trial ended${ends ? ' on ' + dmy(ends) : ''}. You can still look at your books; ask Numera to extend the trial or start a subscription to make changes.`;
    return { kind: t.account_type, status: t.status, plan: s?.plan_code || null, plan_name: s?.plan_name || null, ends_on: ends, days_left: days,
      max_companies: s?.lim_companies ?? null, max_users: s?.lim_users ?? null, blocked, read_only: ro };
  });
}

/** Module switches of many companies at once: company -> key -> { on, set } (set = a switch made in the grid; else from the plan). */
export async function moduleTable(db: Db, companyIds: string[]) {
  if (!companyIds.length) return new Map<string, Record<string, { on: boolean; set: boolean }>>();
  const plans = (await db.query(`select c.id, (select p.modules from console_subscription s join console_plan p on p.code = s.plan_code
      where s.tenant_id = c.tenant_id order by (s.status = 'active') desc, s.created_at desc limit 1) modules from company c where c.id = any($1)`, [companyIds])).rows;
  const rows = (await db.query('select company_id, module_key, enabled from company_module where company_id = any($1)', [companyIds])).rows;
  const out = new Map<string, Record<string, { on: boolean; set: boolean }>>();
  for (const p of plans) {
    const m: Record<string, { on: boolean; set: boolean }> = {};
    for (const k of TOGGLEABLE) m[k] = { on: p.modules ? (p.modules.includes('*') || p.modules.includes(k)) : true, set: false };
    out.set(p.id, m);
  }
  for (const r of rows) { const m = out.get(r.company_id); if (m && m[r.module_key]) m[r.module_key] = { on: r.enabled, set: true }; }
  // a module whose needed module is off is off too
  for (const m of out.values()) { const off = effectiveOff(Object.keys(m).filter(k => !m[k].on)); for (const k of off) m[k].on = false; }
  return out;
}

/** Switched-off module keys of one company (after dependencies). */
export function modulesOff(db: Db, companyId: string): Promise<string[]> {
  return cached('mods:' + companyId, async () => { const m = (await moduleTable(db, [companyId])).get(companyId); return m ? TOGGLEABLE.filter(k => !m[k].on) : []; });
}

/** What /api/auth/me adds for the screens: switched-off modules and menu groups, the account's state, Console access. */
export async function sessionExtras(db: Db, u: { id: string; tenant_id: string; company_id: string | null }) {
  const off = u.company_id ? await modulesOff(db, u.company_id) : [];
  const st = await accountState(db, u.tenant_id);
  const cr = (await db.query('select console_role from app_user where id = $1', [u.id])).rows[0]?.console_role || null;
  return { modules_off: off, groups_off: groupsOff(off), console_role: cr,
    account: { kind: st.kind, plan: st.plan_name, ends_on: st.ends_on, days_left: st.days_left, read_only: st.read_only } };
}

export const moduleName = (k: string) => MODULE_DEFS.find(m => m.key === k)?.name || k;

/** null when the account may add one more company, else why not. */
export async function companyLimitProblem(db: Db, tenantId: string) {
  const st = await accountState(db, tenantId); if (st.max_companies == null) return null;
  const n = (await db.query('select count(*)::int n from company where tenant_id = $1', [tenantId])).rows[0].n;
  return n >= st.max_companies ? `Your plan allows ${st.max_companies} compan${st.max_companies === 1 ? 'y' : 'ies'}. Ask Numera to raise the limit.` : null;
}
/** null when the account may add one more user, else why not. */
export async function userLimitProblem(db: Db, tenantId: string) {
  const st = await accountState(db, tenantId); if (st.max_users == null) return null;
  const n = (await db.query(`select count(*)::int n from app_user where tenant_id = $1 and status <> 'disabled'`, [tenantId])).rows[0].n;
  return n >= st.max_users ? `Your plan allows ${st.max_users} user${st.max_users === 1 ? '' : 's'}. Ask Numera to raise the limit.` : null;
}

/** Is a module switched on for a company? For scheduler jobs and no-login (public) pages, which the request gate does not cover. */
export async function moduleOn(db: Db, companyId: string, key: string): Promise<boolean> {
  return !(await modulesOff(db, companyId)).includes(key);
}
