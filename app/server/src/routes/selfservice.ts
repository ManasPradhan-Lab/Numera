// EDN-02 phone app, server side. /api/me/* is what one person sees of themselves: their employee record, payslips,
// leave (with the requests of people who report to them) and a home summary for the phone (what is waiting for them).
// It also keeps pay private: salary, employee and attendance records are for the owner, accountant and CA reviewer only,
// and the "employee" role (staff who only use the phone app for themselves) reaches only its own things.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h } from './common.ts';
import { leaveBalance } from './hr.ts';

const OFFICE_HR = ['owner', 'accountant', 'ca_reviewer'];
/** Pay and personnel records: office roles only (the person's own come through /api/me). */
export const HR_PRIVATE = /^\/api\/(payroll(\/|$)|hrms(\/|$)|hr\/(employees|attendance|leave-opening|leave-balance)(\/|$))/;
/** What the employee role may call: itself, its claims and leave, the lists those forms need, and choosing a company. */
// FLT-09: a driver with the Employee role uses his own Drive tab (the routes check he is linked to a fleet driver).
export const EMPLOYEE_OPEN = /^\/api\/(me(\/|$)|push\/|auth\/|companies$|session\/company$|claims(\/|$)|trips(\/|$)|fleet-driver\/|travel\/policy$|hr\/leaves(\/[^/]+\/(approve|reject|cancel|:action))?$|hr\/leave-types$|hr\/holidays$|ai\/status$|approvals\/(mine|[^/]+(\/decide)?)$|approval-delegates(\/[^/]+)?$|approval-users$)/;
/** The guard: the gate register, plus the same own things as staff. */
export const GUARD_OPEN = /^\/api\/visitors(\/|$)/;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const monthName = (m: string) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };

export function registerSelfService(app: FastifyInstance, db: pg.Pool) {
  app.addHook('preHandler', async (req: any, reply) => {
    const path = req.routeOptions?.url || ''; const role = req.user?.role;
    if (!req.user || !path.startsWith('/api/')) return;
    if (role === 'guard' && !GUARD_OPEN.test(path) && !EMPLOYEE_OPEN.test(path)) return reply.code(403).send({ error: 'Your login is for the gate register' });
    if (role === 'employee') {
      if (!EMPLOYEE_OPEN.test(path)) return reply.code(403).send({ error: 'Your login is for your own payslips, leave and claims' });
      if (path === '/api/hr/leaves' && req.method === 'GET') return reply.code(403).send({ error: 'See your leave under Me' });
    }
    if (HR_PRIVATE.test(path) && !OFFICE_HR.includes(role)) return reply.code(403).send({ error: 'Pay and staff records are for the owner and accountant' });
    if (path === '/api/hr/leaves' && req.method === 'GET' && !OFFICE_HR.includes(role)) return reply.code(403).send({ error: 'See leave under Me in the phone app' });
  });

  const selfOf = async (c: string, userId: string) => (await db.query(`select e.id, e.code, e.name, e.designation, e.department, to_char(e.doj,'YYYY-MM-DD') doj, m.name manager
      from employee e left join employee m on m.id = e.manager_id where e.company_id = $1 and e.user_id = $2`, [c, userId])).rows[0] || null;

  app.get('/api/me/employee', h(async (req) => {
    const c = companyOf(req); const e = await selfOf(c, req.user.id);
    if (!e) return { employee: null };
    return { employee: e, leave: await leaveBalance(db, c, e.id, today()) };
  }));

  app.get('/api/me/payslips', h(async (req) => {
    const c = companyOf(req); const e = await selfOf(c, req.user.id); if (!e) return [];
    return (await db.query(`select s.id, p.month, s.gross::float gross, s.deductions::float deductions, s.net::float net, s.paid_days::float paid_days from payslip s join payroll_run p on p.id = s.run_id
      where s.company_id = $1 and s.employee_id = $2 and p.status = 'posted' order by p.month desc limit 36`, [c, e.id])).rows.map((r: any) => ({ ...r, month_name: monthName(r.month) }));
  }));
  app.get('/api/me/payslips/:id', h(async (req) => {
    const c = companyOf(req); const e = await selfOf(c, req.user.id); if (!e) throw new Bad('No such payslip', 404);
    const s = (await db.query(`select s.id, s.lines, s.paid_days::float paid_days, s.lop_days::float lop_days, s.month_days, s.gross::float gross, s.deductions::float deductions, s.net::float net, p.month,
        e.code, e.name, e.designation, e.department, e.uan, e.bank from payslip s join payroll_run p on p.id = s.run_id join employee e on e.id = s.employee_id
      where s.id = $1 and s.company_id = $2 and s.employee_id = $3 and p.status = 'posted'`, [req.params.id, c, e.id])).rows[0];
    if (!s) throw new Bad('No such payslip', 404);
    return { ...s, month_name: monthName(s.month), bank: s.bank?.acno ? { name: s.bank.name || null, acno: '…' + String(s.bank.acno).slice(-4) } : null };
  }));

  // Expense heads for a claim: names only (the ledger list carries balances, which staff should not see).
  app.get('/api/me/expense-heads', h(async (req) => {
    const c = companyOf(req);
    return (await db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.nature = 'E' and l.is_active
        and g.code not in ('pur') and coalesce(l.system_code, '') not in ('round_off', 'disc_alwd', 'salary_exp', 'dep_exp', 'grat_exp', 'asset_loss', 'cash_short') order by l.name limit 300`, [c])).rows;
  }));

  // Own requests, and pending requests of the people who report to this person.
  app.get('/api/me/leaves', h(async (req) => {
    const c = companyOf(req); const e = await selfOf(c, req.user.id);
    const sel = `select r.id, e.name employee, t.code type, t.name type_name, to_char(r.from_date,'YYYY-MM-DD') from_date, to_char(r.to_date,'YYYY-MM-DD') to_date, r.half_day, r.days::float days, r.reason, r.status
      from leave_request r join employee e on e.id = r.employee_id join leave_type t on t.id = r.leave_type_id`;
    const mine = e ? (await db.query(`${sel} where r.company_id = $1 and r.employee_id = $2 order by r.from_date desc limit 50`, [c, e.id])).rows : [];
    const team = e ? (await db.query(`${sel} where r.company_id = $1 and e.manager_id = $2 and r.status = 'pending' order by r.from_date`, [c, e.id])).rows : [];
    return { mine, team };
  }));

  // What is waiting for this person, for the phone's home.
  app.get('/api/me/home', h(async (req) => {
    const c = companyOf(req); const u = req.user; const e = await selfOf(c, u.id);
    const co = (await db.query(`select name from company where id = $1`, [c])).rows[0];
    // PLT-32: what this person can decide (their role, the claimant's manager, or someone they stand in for)
    const mine = await app.inject({ method: 'GET', url: '/api/approvals/mine', headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const approvals = mine.statusCode === 200 ? (JSON.parse(mine.body || '[]') as any[]).length : 0;
    const leaves = e ? (await db.query(`select count(*)::int n from leave_request r join employee x on x.id = r.employee_id where r.company_id = $1 and x.manager_id = $2 and r.status = 'pending'`, [c, e.id])).rows[0].n : 0;
    const claims = (await db.query(`select count(*)::int n from expense_claim x join employee e on e.id = x.employee_id left join employee m on m.id = e.manager_id
        where x.company_id = $1 and x.status = 'submitted' and (m.user_id = $2 or ($3 and e.manager_id is null))`, [c, u.id, ['owner', 'accountant'].includes(u.role)])).rows[0].n;
    const attendance = e ? (await db.query(`select count(*)::int n from att_request r join employee x on x.id = r.employee_id where r.company_id = $1 and x.manager_id = $2 and r.status = 'pending'`, [c, e.id]).catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n : 0;
    const visitors = ['guard', 'owner'].includes(u.role) ? (await db.query(`select count(*)::int n from gate_entry where company_id = $1 and status = 'in'`, [c]).catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n : null;
    return { company: co?.name, user: { name: u.name, role: u.role }, employee: e, waiting: { approvals, leaves, claims, attendance, visitors } };
  }));
}
