// HR-06 Expense claims. An employee (or the office for them) lists what they spent, with bills attached; the manager or the
// office approves; accounts books it (Dr each expense, Cr Employee Reimbursements Payable) and repays it from the bank or
// with the next salary (a non-taxable "Reimbursement" line on the payslip).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { sysLedger } from './gst.ts';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from './common.ts';
import { setting } from './settings.ts';
import { statutoryHooks, type SlipLine } from './payroll.ts';
import { approvalRule, requestApproval } from './approvals.ts';
import { settleTripAdvance } from './travel.ts';

type Db = pg.Pool | pg.PoolClient;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const OFFICE = ['owner', 'accountant'];

/** Posted claims to be repaid with salary: a reimbursement line on the payslip. */
export async function claimLines(db: Db, c: string, emp: any, month: string): Promise<SlipLine[]> {
  // HR-31: what is left after a trip advance is set off
  const rows = (await db.query(`select x.id, x.number, (x.total - x.advance_adjusted)::float total from expense_claim x join voucher v on v.id = x.voucher_id
    where x.employee_id = $1 and x.status = 'posted' and x.pay_mode = 'salary' and v.date <= $2 and x.total - x.advance_adjusted > 0 order by x.number`, [emp.id, monthEnd(month)])).rows;
  return rows.map((r: any) => ({ code: 'REIMB', name: `Reimbursement ${r.number}`, kind: 'earning' as const, full: r.total, amount: r.total, taxable: false, pf_wage: false, esi_wage: false, auto: true, ref: r.id }));
}
statutoryHooks.push((db, c, emp, month) => claimLines(db, c, emp, month));

export function registerClaims(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, url: string, payload: any) => { const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body; };
  const ledgerFor = async (c: string, code: string, name: string, group: string) => sysLedger(db, c, code, name, group);
  const selfOf = async (c: string, userId: string) => (await db.query(`select id from employee where company_id = $1 and user_id = $2`, [c, userId])).rows[0]?.id ?? null;
  const load = async (c: string, id: string) => {
    const x = (await db.query(`select x.*, x.total::float total, e.name employee, e.code employee_code, e.user_id emp_user, e.manager_id, u.name decided_name, v.number voucher, pv.number pay_voucher, pr.month pay_month,
        to_char(x.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on
      from expense_claim x join employee e on e.id = x.employee_id left join app_user u on u.id = x.decided_by left join voucher v on v.id = x.voucher_id left join voucher pv on pv.id = x.pay_voucher_id left join payroll_run pr on pr.id = x.pay_run_id
      where x.id = $1 and x.company_id = $2`, [id, c])).rows[0];
    if (!x) throw new Bad('No such claim', 404);
    x.advance_adjusted = Number(x.advance_adjusted); x.payable = Math.round((x.total - x.advance_adjusted) * 100) / 100;
    x.lines = (await db.query(`select l.line_no, to_char(l.date,'YYYY-MM-DD') date, l.ledger_id, g.name ledger, l.amount::float amount, l.bill_no, l.note, l.km::float km, l.vehicle, l.over_policy, l.allowance from expense_claim_line l join ledger g on g.id = l.ledger_id where l.claim_id = $1 order by l.line_no`, [id])).rows;
    x.receipts = (await db.query(`select id, line_no, name, mime, size from expense_receipt where claim_id = $1 order by created_at`, [id])).rows;
    return x;
  };
  const canSee = (req: any, x: any, self: string | null) => OFFICE.includes(req.user.role) || x.employee_id === self || x.created_by === req.user.id;
  const saveLines = async (cl: Db, c: string, id: string, list: any[], doj: string) => {
    if (!list.length || list.length > 50) throw new Bad('Add the expenses (up to 50 lines)');
    const today = todayIst(); let total = 0;
    await cl.query('delete from expense_claim_line where claim_id = $1', [id]);
    for (const [i, l] of list.entries()) {
      if (!isDate(l.date) || l.date > today) throw new Bad(`Line ${i + 1}: give a date, not in the future`);
      if (l.date < doj) throw new Bad(`Line ${i + 1}: before the date of joining`);
      const amt = Math.round(Number(l.amount) * 100) / 100; if (!(amt > 0)) throw new Bad(`Line ${i + 1}: give the amount`);
      const led = (await cl.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.nature = 'E'`, [l.ledger_id, c])).rows[0];
      if (!led) throw new Bad(`Line ${i + 1}: choose what it was for (an expense head)`);
      await cl.query(`insert into expense_claim_line (claim_id, line_no, date, ledger_id, amount, bill_no, note, km, vehicle, over_policy, allowance) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [id, i + 1, l.date, led.id, amt, str(l.bill_no, 40) || null, str(l.note, 200) || null, Number(l.km) > 0 ? Number(l.km) : null, ['two', 'four'].includes(l.vehicle) ? l.vehicle : null, str(l.over_policy, 200) || null, l.allowance === true]);
      total += amt;
    }
    await cl.query('update expense_claim set total = $2 where id = $1', [id, Math.round(total * 100) / 100]);
  };

  app.get('/api/claims', h(async (req) => {
    const c = companyOf(req); const q = req.query || {}; const self = await selfOf(c, req.user.id); const office = OFFICE.includes(req.user.role);
    return (await db.query(`select x.id, x.number, x.title, x.status, x.pay_mode, x.total::float, e.name employee, e.code, to_char(x.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') created_on,
        (select count(*)::int from expense_receipt r where r.claim_id = x.id) receipts, exists (select 1 from approval_request q where q.doc_id = x.id and q.status = 'pending') in_approval, (e.manager_id is not null and m.user_id = $4) mine_to_approve
      from expense_claim x join employee e on e.id = x.employee_id left join employee m on m.id = e.manager_id
      where x.company_id = $1 and ($2 = '' or x.status = $2) and ($3::uuid is null or x.employee_id = $3)
        and ($5 or x.employee_id = $6 or x.created_by = $4 or m.user_id = $4) order by x.created_at desc limit 500`,
      [c, str(q.status, 12), q.employee_id || null, req.user.id, office, self])).rows;
  }));
  app.get('/api/claims/:id', h(async (req) => { const c = companyOf(req); const x = await load(c, req.params.id); const self = await selfOf(c, req.user.id);
    const mgr = x.manager_id ? (await db.query('select user_id from employee where id = $1', [x.manager_id])).rows[0]?.user_id : null;
    if (!canSee(req, x, self) && mgr !== req.user.id) throw new Bad('No such claim', 404); return x; }));
  app.post('/api/claims', h(async (req) => {
    const c = companyOf(req); const b: any = req.body || {}; const self = await selfOf(c, req.user.id);
    const empId = b.employee_id || self; if (!empId) throw new Bad('Choose the employee'); if (empId !== self) mustEdit(req);
    const e = (await db.query(`select id, name, to_char(doj,'YYYY-MM-DD') doj from employee where id = $1 and company_id = $2`, [empId, c])).rows[0]; if (!e) throw new Bad('No such employee', 404);
    const title = str(b.title, 120); if (!title) throw new Bad('Give the claim a title (e.g. "Mumbai trip, 3-5 Dec")');
    const cl = await db.connect();
    try { await cl.query('begin');
      const n = Number((await cl.query(`select count(*) n from expense_claim where company_id = $1`, [c])).rows[0].n) + 1;
      // HR-31: a claim for an approved trip of the same employee (one claim per trip)
      let trip: string | null = null;
      if (b.trip_id) { const t = (await cl.query(`select id, status from trip where id = $1 and company_id = $2 and employee_id = $3`, [b.trip_id, c, e.id])).rows[0];
        if (!t) throw new Bad('Choose a trip of this employee'); if (t.status !== 'approved') throw new Bad(t.status === 'claimed' ? 'This trip already has a claim' : 'The trip must be approved first', 409); trip = t.id; }
      const id = (await cl.query(`insert into expense_claim (company_id, employee_id, number, title, pay_mode, created_by, trip_id) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
        [c, e.id, 'EC/' + String(n).padStart(4, '0'), title, b.pay_mode === 'salary' ? 'salary' : 'bank', req.user.id, trip])).rows[0].id;
      if (trip) await cl.query(`update trip set status = 'claimed' where id = $1`, [trip]);
      await saveLines(cl, c, id, Array.isArray(b.lines) ? b.lines : [], e.doj); await cl.query('commit');
      await audit(db, req, 'expense_claim', id, 'insert', null, { employee: e.name, title }); return load(c, id);
    } catch (x) { await cl.query('rollback'); throw x; } finally { cl.release(); }
  }));
  app.put('/api/claims/:id', h(async (req) => {
    const c = companyOf(req); const x = await load(c, req.params.id); const self = await selfOf(c, req.user.id); const b: any = req.body || {};
    if (!canSee(req, x, self)) throw new Bad('No such claim', 404); if (x.employee_id !== self) mustEdit(req);
    if (!['draft', 'rejected'].includes(x.status)) throw new Bad(`This claim is ${x.status}; it cannot be changed`, 409);
    const doj = (await db.query(`select to_char(doj,'YYYY-MM-DD') d from employee where id = $1`, [x.employee_id])).rows[0].d;
    const cl = await db.connect();
    try { await cl.query('begin'); await cl.query(`update expense_claim set title = coalesce(nullif($2,''), title), pay_mode = $3, status = 'draft' where id = $1`, [x.id, str(b.title, 120), b.pay_mode === 'salary' ? 'salary' : 'bank']);
      if (Array.isArray(b.lines)) await saveLines(cl, c, x.id, b.lines, doj); await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await audit(db, req, 'expense_claim', x.id, 'update', { total: x.total }, { title: b.title }); return load(c, x.id);
  }));
  // Bill or receipt: image or PDF up to 2 MB, sent as base64.
  app.post('/api/claims/:id/receipts', { bodyLimit: 4 * 1024 * 1024 }, h(async (req) => {
    const c = companyOf(req); const x = await load(c, req.params.id); const self = await selfOf(c, req.user.id); const b: any = req.body || {};
    if (!canSee(req, x, self)) throw new Bad('No such claim', 404); if (!['draft', 'rejected', 'submitted'].includes(x.status)) throw new Bad(`This claim is ${x.status}`, 409);
    if (!MIME.has(b.mime)) throw new Bad('Attach a photo (JPG, PNG, WebP) or a PDF');
    const data = Buffer.from(String(b.data || ''), 'base64'); if (!data.length) throw new Bad('The file is empty'); if (data.length > 2 * 1024 * 1024) throw new Bad('Files up to 2 MB');
    const line = Number(b.line_no); if (!x.lines.some((l: any) => l.line_no === line)) throw new Bad('Which line is this bill for?');
    const r = (await db.query(`insert into expense_receipt (claim_id, line_no, name, mime, size, data) values ($1,$2,$3,$4,$5,$6) returning id`, [x.id, line, str(b.name, 120) || 'receipt', b.mime, data.length, data])).rows[0];
    return { id: r.id };
  }));
  app.get('/api/claims/:id/receipts/:rid', h(async (req, reply) => {
    const c = companyOf(req); const x = await load(c, req.params.id); const self = await selfOf(c, req.user.id);
    const mgr = x.manager_id ? (await db.query('select user_id from employee where id = $1', [x.manager_id])).rows[0]?.user_id : null;
    if (!canSee(req, x, self) && mgr !== req.user.id) throw new Bad('No such claim', 404);
    const r = (await db.query('select name, mime, data from expense_receipt where id = $1 and claim_id = $2', [req.params.rid, x.id])).rows[0]; if (!r) throw new Bad('No such file', 404);
    reply.header('content-type', r.mime).header('content-disposition', `inline; filename="${r.name.replace(/[^\w.\- ]/g, '_')}"`); return r.data;
  }));

  app.post('/api/claims/:id/:action', h(async (req) => {
    const c = companyOf(req); const x = await load(c, req.params.id); const act = req.params.action; const b: any = req.body || {};
    const self = await selfOf(c, req.user.id); const office = OFFICE.includes(req.user.role);
    const mgr = x.manager_id ? (await db.query('select user_id from employee where id = $1', [x.manager_id])).rows[0]?.user_id : null;
    const set = async (status: string, extra = '', vals: any[] = []) => db.query(`update expense_claim set status = $2${extra} where id = $1`, [x.id, status, ...vals]);
    if (act === 'submit') {
      if (!canSee(req, x, self)) throw new Bad('No such claim', 404); if (!['draft', 'rejected'].includes(x.status)) throw new Bad(`This claim is already ${x.status}`, 409);
      const limit = Number(await setting(db, c, 'hr.claim_receipt_above')) || 0;
      const missing = x.lines.filter((l: any) => l.amount > limit && !l.allowance && !(l.km > 0) && !x.receipts.some((r: any) => r.line_no === l.line_no));
      if (missing.length) throw new Bad(`Attach the bill for line ${missing.map((l: any) => l.line_no).join(', ')} (above ₹${limit})`, 422);
      await set('submitted', ', submitted_at = now(), reason = null');
      // PLT-32: a claim at or above a rule's amount waits in Approvals (AQ01) for the rule's approvers.
      const rule = await approvalRule(db, c, 'expense_claim', x.total);
      if (rule) await requestApproval(db, req, c, { doc_type: 'expense_claim', doc_table: 'expense_claim', doc_id: x.id, number: x.number, amount: x.total, rule, reason: `Expense claim of ₹${x.total} by ${x.employee}` });
    } else if (act === 'approve' || act === 'reject') {
      if (x.status !== 'submitted') throw new Bad(`Only a submitted claim can be ${act === 'approve' ? 'approved' : 'rejected'}`, 409);
      if ((await db.query(`select 1 from approval_request where doc_id = $1 and status = 'pending'`, [x.id])).rowCount) throw new Bad('This claim waits for approval under the approval rules: decide it in Approvals (AQ01)', 409);
      if (!(office || (mgr && mgr === req.user.id))) throw new Bad('Only the manager or the office can decide claims', 403);
      if (x.emp_user && x.emp_user === req.user.id) throw new Bad('You cannot approve your own claim', 403);
      if (act === 'reject' && !str(b.reason, 200)) throw new Bad('Say why it is rejected');
      await set(act === 'approve' ? 'approved' : 'rejected', ', decided_by = $3, decided_at = now(), reason = $4', [req.user.id, str(b.reason, 200) || null]);
    } else if (act === 'post') {
      mustEdit(req); if (x.status !== 'approved') throw new Bad('Approve the claim first', 409);
      const pay = await ledgerFor(c, 'emp_reimb', 'Employee Reimbursements Payable', 'cl');
      const by = new Map<string, number>(); for (const l of x.lines) by.set(l.ledger_id, (by.get(l.ledger_id) ?? 0) + l.amount);
      const date = isDate(b.date) ? b.date : todayIst();
      const v = await call(req, '/api/vouchers', { type: 'journal', date, narration: `Expense claim ${x.number} of ${x.employee}: ${x.title}`, lines: [...[...by].map(([ledger_id, a]) => ({ ledger_id, dr: Math.round(a * 100) / 100 })), { ledger_id: pay, cr: x.total }] });
      await set('posted', ', voucher_id = $3', [v.id]);
      if (x.trip_id) await settleTripAdvance(db, req, c, { ...x, voucher_id: v.id }, date, call);
    } else if (act === 'pay') {
      mustEdit(req); if (x.status !== 'posted') throw new Bad(x.status === 'paid' ? 'Already paid' : 'Book the claim first', 409);
      if (x.pay_mode === 'salary') throw new Bad('This claim is repaid with salary', 409);
      const bank = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','cash','bod')`, [b.bank_ledger_id, c])).rows[0];
      if (!bank) throw new Bad('Choose the bank or cash account');
      const pay = await ledgerFor(c, 'emp_reimb', 'Employee Reimbursements Payable', 'cl');
      const due = Math.round((x.total - x.advance_adjusted) * 100) / 100; if (!(due > 0)) throw new Bad('Nothing to repay: the trip advance covered it', 409);
      const v = await call(req, '/api/vouchers', { type: 'payment', date: isDate(b.date) ? b.date : todayIst(), narration: `Expense claim ${x.number} repaid to ${x.employee}`, lines: [{ ledger_id: pay, dr: due }, { ledger_id: bank.id, cr: due }] });
      await set('paid', ', pay_voucher_id = $3', [v.id]);
    } else if (act === 'cancel') {
      if (['paid', 'cancelled'].includes(x.status)) throw new Bad(`This claim is ${x.status}`, 409);
      if (x.status === 'posted') { mustEdit(req); await call(req, `/api/vouchers/${x.voucher_id}/cancel`, { reason: `Claim ${x.number} cancelled` });
        if (x.adjust_voucher_id) await call(req, `/api/vouchers/${x.adjust_voucher_id}/cancel`, { reason: `Claim ${x.number} cancelled` }); }
      else if (!(office || x.employee_id === self || x.created_by === req.user.id)) throw new Bad('No such claim', 404);
      await set('cancelled', ', advance_adjusted = 0');
      if (x.trip_id) await db.query(`update trip set status = 'approved', recover_amount = 0 where id = $1 and status in ('claimed','settled','to_recover')`, [x.trip_id]);
    } else throw new Bad('Unknown action', 404);
    await audit(db, req, 'expense_claim', x.id, act === 'approve' || act === 'post' ? 'post' : act === 'reject' || act === 'cancel' ? 'cancel' : 'update', { status: x.status }, { action: act });
    return load(c, x.id);
  }));
}
