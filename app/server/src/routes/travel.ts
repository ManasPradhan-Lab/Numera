// HR-31 Travel and expense. Before travel an employee asks for a trip (purpose, cities, dates, mode, cost, advance) from
// the phone; the manager or the office approves; accounts pay the advance (Dr Employee Travel Advances, Cr bank). After the
// trip, one claim for it: daily allowance by the company's travel policy for the employee's grade, kilometres by own
// vehicle at the policy rate, and bills photographed on the phone; lines above the policy are marked for the approver.
// Booking the claim sets the advance off: what is left is repaid from the bank or with salary; an advance larger than
// the claim is recovered through the next salary (a "Travel advance recovery" deduction).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from './common.ts';
import { sysLedger } from './gst.ts';
import { statutoryHooks, type SlipLine } from './payroll.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const OFFICE = ['owner', 'accountant'];
const MODES: Record<string, string> = { bus: 'Bus', train: 'Train', air: 'Air', cab: 'Taxi or cab', own_two: 'Own two-wheeler', own_four: 'Own car' };
const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
/** The advance ledger: its system code lets the payroll deduction TRADV credit it. */
const advLedger = (db: Db, c: string) => sysLedger(db, c, 'pay_tradv', 'Employee Travel Advances', 'la');

/** The policy for an employee: their grade's, else the company's 'all' row, else nothing (no limits). */
export async function policyFor(db: Db, c: string, empId: string) {
  return (await db.query(`select p.grade, p.da_per_day::float da, p.hotel_per_night::float hotel, p.rate_two::float two, p.rate_four::float four, p.modes
    from travel_policy p left join employee e on e.id = $2 where p.company_id = $1 and (p.grade = coalesce(e.travel_grade, '') or p.grade = 'all') order by p.grade = 'all' limit 1`, [c, empId])).rows[0] ?? null;
}

/** Advance still recoverable through salary for an employee's trips: what was set, less what posted payslips took. */
export async function recoveryLines(db: Db, c: string, emp: any, month: string): Promise<SlipLine[]> {
  const rows = (await db.query(`select t.id, t.number, t.recover_amount::float amt,
      coalesce((select sum((l->>'amount')::numeric) from payslip s join payroll_run r on r.id = s.run_id, jsonb_array_elements(s.lines) l
        where s.employee_id = t.employee_id and r.status = 'posted' and l->>'code' = 'TRADV' and l->>'ref' = t.id::text), 0)::float done
    from trip t join expense_claim x on x.trip_id = t.id and x.status in ('posted','paid') join voucher v on v.id = x.voucher_id
    where t.employee_id = $1 and t.status = 'to_recover' and v.date <= $2`, [emp.id, monthEnd(month)])).rows;
  return rows.filter((r: any) => r.amt - r.done > 0.004).map((r: any) => ({ code: 'TRADV', name: `Travel advance recovery ${r.number}`, kind: 'deduction' as const, full: r2(r.amt - r.done), amount: r2(r.amt - r.done), auto: true, ref: r.id }));
}
statutoryHooks.push((db, c, emp, month) => recoveryLines(db, c, emp, month));

/** On booking a trip's claim: set the advance off against what the claim owes the employee. */
export async function settleTripAdvance(db: pg.Pool, req: any, c: string, x: any, date: string, call: (req: any, url: string, body: any) => Promise<any>) {
  const t = (await db.query(`select id, number, advance_paid::float paid from trip where id = $1 and company_id = $2`, [x.trip_id, c])).rows[0]; if (!t) return;
  if (!(t.paid > 0)) { await db.query(`update trip set status = 'settled' where id = $1`, [t.id]); return; }
  const set = r2(Math.min(t.paid, x.total)); const reimb = await sysLedger(db, c, 'emp_reimb', 'Employee Reimbursements Payable', 'cl'); const adv = await advLedger(db, c);
  const v = await call(req, '/api/vouchers', { type: 'journal', date, narration: `Trip ${t.number}: advance ₹${t.paid} set off against claim ${x.number}`, lines: [{ ledger_id: reimb, dr: set }, { ledger_id: adv, cr: set }] });
  const over = r2(t.paid - set);
  await db.query(`update expense_claim set advance_adjusted = $2, adjust_voucher_id = $3, status = case when $4 then 'paid' else status end where id = $1`, [x.id, set, v.id, x.total - set <= 0.004]);
  await db.query(`update trip set status = $2, recover_amount = $3 where id = $1`, [t.id, over > 0 ? 'to_recover' : 'settled', over]);
}

export function registerTravel(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, url: string, payload: any, method: 'POST' | 'PUT' = 'POST') => { const r = await app.inject({ method, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(r.body || '{}'); if (r.statusCode !== 200) throw new Bad(body.error || 'Could not save', r.statusCode); return body; };
  const selfOf = async (c: string, u: string) => (await db.query(`select id from employee where company_id = $1 and user_id = $2`, [c, u])).rows[0]?.id ?? null;
  const load = async (c: string, id: string) => {
    const t = (await db.query(`select t.*, to_char(t.start_date,'YYYY-MM-DD') start_date, to_char(t.end_date,'YYYY-MM-DD') end_date, t.est_cost::float est_cost, t.advance::float advance,
        t.advance_paid::float advance_paid, t.recover_amount::float recover_amount, e.name employee, e.user_id emp_user, m.user_id mgr_user, u.name decided_name, v.number advance_voucher,
        (select id from expense_claim x where x.trip_id = t.id and x.status <> 'cancelled' limit 1) claim_id
      from trip t join employee e on e.id = t.employee_id left join employee m on m.id = e.manager_id left join app_user u on u.id = t.decided_by left join voucher v on v.id = t.advance_voucher_id
      where t.id = $1 and t.company_id = $2`, [id, c])).rows[0];
    if (!t) throw new Bad('No such trip', 404); t.days = Math.round((Date.parse(t.end_date) - Date.parse(t.start_date)) / 864e5) + 1; t.mode_name = MODES[t.mode] || t.mode; return t;
  };
  const canSee = async (req: any, t: any) => OFFICE.includes(req.user.role) || t.emp_user === req.user.id || t.mgr_user === req.user.id || t.created_by === req.user.id;

  // ---- policy ----
  app.get('/api/travel/policy', h(async (req) => ({ modes: MODES, rows: (await db.query(`select id, grade, da_per_day::float, hotel_per_night::float, rate_two::float, rate_four::float, modes from travel_policy where company_id = $1 order by grade = 'all' desc, grade`, [companyOf(req)])).rows,
    grades: (await db.query(`select distinct travel_grade g from employee where company_id = $1 and travel_grade is not null order by 1`, [companyOf(req)])).rows.map((r: any) => r.g) })));
  app.put('/api/travel/policy', h(async (req) => {
    const c = companyOf(req); if (!OFFICE.includes(req.user.role)) throw new Bad('Only the owner or accountant sets the travel policy', 403);
    const rows: any[] = Array.isArray(req.body?.rows) ? req.body.rows : []; if (rows.length > 20) throw new Bad('Up to 20 grades');
    const seen = new Set<string>(); const cl = await db.connect();
    try { await cl.query('begin'); await cl.query('delete from travel_policy where company_id = $1', [c]);
      for (const r of rows) { const g = str(r.grade, 40) || 'all'; if (seen.has(g.toLowerCase())) throw new Bad(`Grade ${g} appears twice`); seen.add(g.toLowerCase());
        const n = (k: string) => { const v = Number(r[k] || 0); if (!(v >= 0 && v < 1e6)) throw new Bad(`${g}: ${k.replace(/_/g, ' ')} is not a sensible amount`); return v; };
        const modes = (Array.isArray(r.modes) ? r.modes : Object.keys(MODES)).filter((m: string) => MODES[m]);
        await cl.query(`insert into travel_policy (company_id, grade, da_per_day, hotel_per_night, rate_two, rate_four, modes) values ($1,$2,$3,$4,$5,$6,$7)`, [c, g, n('da_per_day'), n('hotel_per_night'), n('rate_two'), n('rate_four'), modes]); }
      await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await audit(db, req, 'travel_policy', c, 'update', null, { rows: rows.length }); return { ok: true };
  }));
  app.get('/api/me/travel', h(async (req) => { const c = companyOf(req); const e = await selfOf(c, req.user.id); if (!e) return { policy: null, trips: [] };
    return { policy: await policyFor(db, c, e), modes: MODES, trips: (await db.query(`select id from trip where employee_id = $1 order by created_at desc limit 20`, [e])).rows.length ? await Promise.all((await db.query(`select id from trip where employee_id = $1 order by created_at desc limit 20`, [e])).rows.map((r: any) => load(c, r.id))) : [] }; }));

  // ---- trips ----
  app.get('/api/trips', h(async (req) => {
    const c = companyOf(req); const self = await selfOf(c, req.user.id); const office = OFFICE.includes(req.user.role); const q: any = req.query || {};
    return (await db.query(`select t.id, t.number, t.purpose, t.from_city, t.to_city, to_char(t.start_date,'YYYY-MM-DD') start_date, to_char(t.end_date,'YYYY-MM-DD') end_date, t.mode, t.status,
        t.est_cost::float est_cost, t.advance::float advance, t.advance_paid::float advance_paid, t.recover_amount::float recover_amount, e.name employee, (m.user_id = $3) mine_to_approve
      from trip t join employee e on e.id = t.employee_id left join employee m on m.id = e.manager_id
      where t.company_id = $1 and ($2 = '' or t.status = $2) and ($4 or t.employee_id = $5 or m.user_id = $3 or t.created_by = $3) order by t.start_date desc limit 300`,
      [c, str(q.status, 12), req.user.id, office, self])).rows.map((t: any) => ({ ...t, mode_name: MODES[t.mode] }));
  }));
  app.get('/api/trips/:id', h(async (req) => { const c = companyOf(req); const t = await load(c, req.params.id); if (!(await canSee(req, t))) throw new Bad('No such trip', 404); return { ...t, policy: await policyFor(db, c, t.employee_id) }; }));
  app.post('/api/trips', h(async (req) => {
    const c = companyOf(req); const b: any = req.body || {}; const self = await selfOf(c, req.user.id);
    const emp = b.employee_id || self; if (!emp) throw new Bad('Choose the employee'); if (emp !== self) mustEdit(req);
    if (!(await db.query('select 1 from employee where id = $1 and company_id = $2', [emp, c])).rowCount) throw new Bad('No such employee', 404);
    const purpose = str(b.purpose, 200), from = str(b.from_city, 60), to = str(b.to_city, 60);
    if (!purpose) throw new Bad('Say what the trip is for'); if (!from || !to) throw new Bad('Give the cities from and to');
    if (!isDate(b.start_date) || !isDate(b.end_date)) throw new Bad('Give the travel dates'); if (b.end_date < b.start_date) throw new Bad('The trip ends before it starts');
    const pol = await policyFor(db, c, emp); if (!MODES[b.mode]) throw new Bad('Choose how you will travel'); if (pol && !pol.modes.includes(b.mode)) throw new Bad(`${MODES[b.mode]} is not allowed by the travel policy for this grade`);
    const est = r2(Number(b.est_cost || 0)), adv = r2(Number(b.advance || 0)); if (!(est >= 0) || !(adv >= 0)) throw new Bad('Amounts cannot be below nil'); if (adv > est && est > 0) throw new Bad('The advance cannot be more than the estimated cost');
    const n = Number((await db.query(`select count(*) n from trip where company_id = $1`, [c])).rows[0].n) + 1;
    const r = (await db.query(`insert into trip (company_id, employee_id, number, purpose, from_city, to_city, start_date, end_date, mode, est_cost, advance, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [c, emp, 'TR/' + String(n).padStart(4, '0'), purpose, from, to, b.start_date, b.end_date, b.mode, est, adv, req.user.id])).rows[0];
    if (b.submit) await db.query(`update trip set status = 'submitted' where id = $1`, [r.id]);
    await audit(db, req, 'trip', r.id, 'insert', null, { purpose, from, to, start: b.start_date, end: b.end_date, advance: adv }); return load(c, r.id);
  }));

  app.post('/api/trips/:id/:action', h(async (req) => {
    const c = companyOf(req); const t = await load(c, req.params.id); const b: any = req.body || {}; const act = req.params.action; const office = OFFICE.includes(req.user.role);
    if (!(await canSee(req, t))) throw new Bad('No such trip', 404);
    if (act === 'submit') { if (!['draft', 'rejected'].includes(t.status)) throw new Bad(`This trip is ${t.status}`, 409); await db.query(`update trip set status = 'submitted', reason = null where id = $1`, [t.id]); }
    else if (act === 'approve' || act === 'reject') {
      if (t.status !== 'submitted') throw new Bad('Only a trip sent for approval can be decided', 409);
      if (!(office || t.mgr_user === req.user.id)) throw new Bad('Only the manager or the office can decide trips', 403);
      if (t.emp_user === req.user.id) throw new Bad('You cannot approve your own trip', 403);
      const reason = str(b.reason, 200); if (act === 'reject' && !reason) throw new Bad('Say why it is rejected');
      await db.query(`update trip set status = $2, decided_by = $3, decided_at = now(), reason = $4 where id = $1`, [t.id, act === 'approve' ? 'approved' : 'rejected', req.user.id, reason || null]);
    } else if (act === 'advance') {
      mustEdit(req); if (t.status !== 'approved') throw new Bad('Approve the trip first', 409); if (t.advance_paid > 0) throw new Bad(`The advance is already paid (${t.advance_voucher})`, 409);
      const amt = r2(Number(b.amount ?? t.advance)); if (!(amt > 0)) throw new Bad('Give the advance amount');
      const bank = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','cash','bod')`, [b.bank_ledger_id, c])).rows[0];
      if (!bank) throw new Bad('Choose the bank or cash account');
      const v = await call(req, '/api/vouchers', { type: 'payment', date: isDate(b.date) ? b.date : todayIst(), narration: `Travel advance for trip ${t.number} (${t.employee}): ${t.from_city} to ${t.to_city}`, lines: [{ ledger_id: await advLedger(db, c), dr: amt }, { ledger_id: bank.id, cr: amt }] });
      await db.query(`update trip set advance_paid = $2, advance_voucher_id = $3 where id = $1`, [t.id, amt, v.id]);
    } else if (act === 'cancel') {
      if (!['draft', 'submitted', 'approved', 'rejected'].includes(t.status)) throw new Bad(`A ${t.status} trip cannot be cancelled`, 409);
      if (t.advance_voucher_id) { mustEdit(req); await call(req, `/api/vouchers/${t.advance_voucher_id}/cancel`, { reason: `Trip ${t.number} cancelled` }); }
      await db.query(`update trip set status = 'cancelled', advance_paid = 0 where id = $1`, [t.id]);
    } else if (act === 'claim') {
      // The trip's claim: daily allowance for each day, kilometres at the policy rate, other bills as given; lines above the policy are marked.
      if (t.status !== 'approved') throw new Bad(t.status === 'claimed' ? 'This trip already has a claim' : 'The trip must be approved first', 409);
      const pol = await policyFor(db, c, t.employee_id); const travel = await sysLedger(db, c, 'travel_exp', 'Travelling Expenses', 'ie');
      const lines: any[] = [];
      if (b.daily_allowance !== false && pol?.da > 0) lines.push({ date: t.end_date > todayIst() ? todayIst() : t.end_date, ledger_id: travel, amount: r2(pol.da * t.days), allowance: true, note: `Daily allowance ${t.days} day${t.days > 1 ? 's' : ''} × ₹${pol.da}` });
      for (const [i, l] of (Array.isArray(b.lines) ? b.lines : []).entries()) {
        const x: any = { date: l.date, ledger_id: l.ledger_id || travel, amount: Number(l.amount), bill_no: l.bill_no, note: l.note };
        if (Number(l.km) > 0) { const veh = l.vehicle === 'four' ? 'four' : 'two'; const rate = pol ? (veh === 'four' ? pol.four : pol.two) : 0;
          if (!(rate > 0)) throw new Bad(`Line ${i + 1}: the travel policy has no rate for an own ${veh === 'four' ? 'car' : 'two-wheeler'}`);
          Object.assign(x, { km: Number(l.km), vehicle: veh, amount: r2(Number(l.km) * rate), ledger_id: travel, note: [l.note, `${l.km} km × ₹${rate}`].filter(Boolean).join(' · ') }); }
        if (pol?.hotel > 0 && l.kind === 'hotel') { const nights = Math.max(1, Number(l.nights) || t.days - 1 || 1); if (x.amount > pol.hotel * nights) x.over_policy = `Hotel ₹${x.amount} is above ₹${pol.hotel} a night × ${nights}`; }
        lines.push(x);
      }
      const cl = await call(req, '/api/claims', { employee_id: t.employee_id, trip_id: t.id, title: str(b.title, 120) || `Trip ${t.number}: ${t.from_city} to ${t.to_city}`, pay_mode: b.pay_mode === 'salary' ? 'salary' : 'bank', lines });
      await audit(db, req, 'trip', t.id, 'update', { status: t.status }, { claim: cl.number }); return { id: cl.id, number: cl.number, trip: await load(c, t.id), claim: cl };
    } else throw new Bad('Unknown action', 404);
    await audit(db, req, 'trip', t.id, act === 'cancel' || act === 'reject' ? 'cancel' : 'update', { status: t.status }, { action: act });
    return load(c, t.id);
  }));
}
