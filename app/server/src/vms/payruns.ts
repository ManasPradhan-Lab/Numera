// VMS-07 Payment runs. A proposal of supplier bills to pay by a date:
//  - bills due up to the chosen date; micro and small enterprises at most 45 days from the bill (MSMED Act s.15 / 43B(h)), and paid first;
//  - bills on payment hold (VMS-04) and blocked suppliers (VMS-02) are left out, with the reason;
//  - the supplier's unadjusted advances are set off against its bills, oldest first;
//  - a cash limit takes bills in priority order (MSME, then overdue, then due) until the money runs out;
//  - a second person approves: one payment voucher per supplier (bills settled, advances adjusted) and one e-payment batch (ACC-21).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { pendingBills } from '../routes/vouchers.ts';
import { paymentStops } from './compliance.ts';
import { paymentHolds } from './match.ts';
import { books } from './books.ts';
import { vpSession } from '../routes/vendorportal.ts';

export const PAYRUN_OPEN = ['/api/vp/scheduled-payments'];

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const MSME_DAYS = 45;
/** pg gives date columns as local-midnight Dates. */
const ymd = (d: any) => d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : String(d).slice(0, 10);

export type RunBill = { ledger_id: string; supplier: string; msme: boolean; bill_name: string; bill_date: string; due_date: string | null; amount: number; held?: string | null; blocked?: string | null };
export type RunLine = RunBill & { due: string; priority: number; advance: number; include: boolean; reason: string | null };

/** Due date used for a bill: its own, but for micro/small enterprises never later than 45 days from the bill. */
export const dueOf = (b: { msme: boolean; bill_date: string; due_date: string | null }) => {
  const own = b.due_date ?? b.bill_date; if (!b.msme) return own; const cap = addDays(b.bill_date, MSME_DAYS); return own < cap ? own : cap; };

/** The proposal: which bills, in what order, how much advance is set off, what the cash limit leaves out. */
export function planRun(bills: RunBill[], advances: Record<string, number>, o: { date: string; due_by: string; cash_limit?: number | null }) {
  const lines: RunLine[] = bills.map(b => { const due = dueOf(b); return { ...b, due, priority: b.msme ? 1 : due < o.date ? 2 : 3, advance: 0, include: false, reason: null }; })
    .filter(l => l.due <= o.due_by)
    .sort((a, b) => a.priority - b.priority || a.due.localeCompare(b.due) || a.bill_date.localeCompare(b.bill_date) || a.bill_name.localeCompare(b.bill_name));
  const adv = { ...advances }; let spent = 0;
  for (const l of lines) {
    if (l.blocked) { l.reason = l.blocked; continue; }
    if (l.held) { l.reason = l.held; continue; }
    const a = r2(Math.min(adv[l.ledger_id] ?? 0, l.amount)); const cash = r2(l.amount - a);
    if (o.cash_limit != null && spent + cash > o.cash_limit + 0.004) { l.reason = `Over the cash limit of ₹${o.cash_limit}`; continue; }
    l.advance = a; adv[l.ledger_id] = r2((adv[l.ledger_id] ?? 0) - a); spent = r2(spent + cash); l.include = true;
  }
  const inc = lines.filter(l => l.include);
  return { lines, totals: { bills: inc.length, gross: r2(inc.reduce((s, l) => s + l.amount, 0)), advance: r2(inc.reduce((s, l) => s + l.advance, 0)), cash: spent,
    msme: r2(inc.filter(l => l.msme).reduce((s, l) => s + l.amount - l.advance, 0)), left_out: lines.filter(l => !l.include).length, suppliers: new Set(inc.map(l => l.ledger_id)).size } };
}

export function registerVmsPayRuns(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  /** Supplier bills pending, with holds and blocks, and each supplier's advances. */
  const gather = async (c: string) => {
    const sups = (await db.query(`select l.id, l.name, l.msme_type from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and l.is_bill_wise and (g.code = 'sc' or l.party_type in ('supplier','both')) order by l.name`, [c])).rows;
    const bills: RunBill[] = []; const advances: Record<string, number> = {}; const advRefs: Record<string, { bill_name: string; amount: number }[]> = {};
    for (const s of sups) {
      const pend = await pendingBills(db, s.id); const pay = pend.filter(p => p.pending < -0.004), adv = pend.filter(p => p.pending > 0.004);
      // advances are references of type 'advance' left on the debit side
      const advNames = new Set((await db.query(`select distinct b.bill_name from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id where vl.ledger_id = $1 and b.ref_type = 'advance'`, [s.id])).rows.map((r: any) => r.bill_name));
      const a = adv.filter(p => advNames.has(p.bill_name)); if (a.length) { advances[s.id] = r2(a.reduce((x, p) => x + p.pending, 0)); advRefs[s.id] = a.map(p => ({ bill_name: p.bill_name, amount: p.pending })); }
      if (!pay.length) continue;
      const blocked = await paymentStops(db, c, [s.id]);
      for (const p of pay) bills.push({ ledger_id: s.id, supplier: s.name, msme: s.msme_type === 'micro' || s.msme_type === 'small', bill_name: p.bill_name, bill_date: ymd(p.bill_date),
        due_date: p.due_date ? ymd(p.due_date) : null, amount: r2(-p.pending), blocked: blocked ? 'Supplier blocked' : null,
        held: blocked ? null : await paymentHolds(db, c, [{ ledger_id: s.id, bills: [{ ref_type: 'against', bill_name: p.bill_name }] }]).then(x => x ? 'On payment hold' : null) });
    }
    return { bills, advances, advRefs };
  };
  const bankOk = async (c: string, id: string) => { const b = isUuid(id) && (await db.query(`with recursive g(id) as (select id from account_group where company_id = $2 and code in ('bank','bod') union all select a.id from account_group a join g on a.parent_id = g.id)
    select l.id, l.name from ledger l where l.id = $1 and l.company_id = $2 and l.group_id in (select id from g)`, [id, c])).rows[0];
    if (!b) throw new Bad('Choose the bank account to pay from'); return b; };
  const opts = (b: any) => { const date = isDate(b.date) ? b.date : todayIst(); const due_by = isDate(b.due_by) ? b.due_by : date; const lim = b.cash_limit === '' || b.cash_limit == null ? null : Number(b.cash_limit);
    if (lim != null && !(lim > 0)) throw new Bad('The cash limit must be more than 0, or left empty'); if (due_by < date) throw new Bad('"Bills due by" cannot be before the payment date'); return { date, due_by, cash_limit: lim }; };
  const runOf = async (c: string, id: string) => { const r = isUuid(id) && (await db.query(`select r.*, to_char(r.date,'YYYY-MM-DD') date, to_char(r.due_by,'YYYY-MM-DD') due_by, r.cash_limit::float cash_limit, b.name bank, e.number batch, a.name created_by_name, p.name approved_by_name
      from vms_pay_run r join ledger b on b.id = r.bank_ledger_id left join epay_batch e on e.id = r.epay_batch_id left join app_user a on a.id = r.created_by left join app_user p on p.id = r.approved_by where r.id = $1 and r.company_id = $2`, [id, c])).rows[0];
    if (!r) throw new Bad('No payment run like that', 404);
    r.lines = (await db.query(`select x.id, x.ledger_id, l.name supplier, x.bill_name, to_char(x.bill_date,'YYYY-MM-DD') bill_date, to_char(x.due_date,'YYYY-MM-DD') due, x.msme, x.priority, x.amount::float amount, x.advance::float advance, x.include, x.reason, v.number voucher
      from vms_pay_run_line x join ledger l on l.id = x.ledger_id left join voucher v on v.id = x.voucher_id where x.run_id = $1 order by x.priority, x.due_date, l.name, x.bill_name`, [r.id])).rows;
    const inc = r.lines.filter((l: any) => l.include);
    r.totals = { bills: inc.length, gross: r2(inc.reduce((s: number, l: any) => s + l.amount, 0)), advance: r2(inc.reduce((s: number, l: any) => s + l.advance, 0)), cash: r2(inc.reduce((s: number, l: any) => s + l.amount - l.advance, 0)),
      msme: r2(inc.filter((l: any) => l.msme).reduce((s: number, l: any) => s + l.amount - l.advance, 0)), suppliers: new Set(inc.map((l: any) => l.ledger_id)).size, left_out: r.lines.length - inc.length };
    return r; };

  app.post('/api/vms/pay-runs/propose', h(async (req) => { const c = companyOf(req); const o = opts(req.body || {}); const g = await gather(c); return planRun(g.bills, g.advances, o); }));
  app.get('/api/vms/pay-runs', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select r.id, r.number, to_char(r.date,'YYYY-MM-DD') date, to_char(r.due_by,'YYYY-MM-DD') due_by, r.status, b.name bank, e.number batch,
        (select count(*)::int from vms_pay_run_line x where x.run_id = r.id and x.include) bills, (select coalesce(sum(amount - advance), 0)::float from vms_pay_run_line x where x.run_id = r.id and x.include) cash
      from vms_pay_run r join ledger b on b.id = r.bank_ledger_id left join epay_batch e on e.id = r.epay_batch_id where r.company_id = $1 order by r.created_at desc limit 200`, [c])).rows; }));
  app.get('/api/vms/pay-runs/:id', h(async (req) => runOf(companyOf(req), (req.params as any).id)));
  app.post('/api/vms/pay-runs', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {}; const o = opts(b); const bank = await bankOk(c, b.bank_ledger_id);
    const mode = ['neft', 'rtgs', 'imps'].includes(b.mode) ? b.mode : 'neft'; const g = await gather(c); const plan = planRun(g.bills, g.advances, o);
    if (!plan.lines.length) throw new Bad('No supplier bill is due by then');
    const cl = await db.connect();
    try { await cl.query('begin'); await cl.query('select pg_advisory_xact_lock(hashtext($1))', ['payrun' + c]);
      const number = 'PR/' + String(+(await cl.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from vms_pay_run where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
      const r = (await cl.query(`insert into vms_pay_run (company_id, number, date, due_by, bank_ledger_id, mode, cash_limit, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
        [c, number, o.date, o.due_by, bank.id, mode, o.cash_limit, str(b.note, 300) || null, req.user?.id ?? null])).rows[0];
      for (const l of plan.lines) await cl.query(`insert into vms_pay_run_line (run_id, company_id, ledger_id, bill_name, bill_date, due_date, msme, priority, amount, advance, include, reason) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [r.id, c, l.ledger_id, l.bill_name, l.bill_date, l.due, l.msme, l.priority, l.amount, l.advance, l.include, l.reason]);
      await audit(cl, req, 'vms_pay_run', r.id, 'insert', null, { number, ...plan.totals }); await cl.query('commit'); return { id: r.id, number, totals: plan.totals };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } }));
  /** Take a bill out of the run or put it back (draft only). Advances are spread again. */
  app.put('/api/vms/pay-runs/:id/lines/:line', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const r = await runOf(c, (req.params as any).id); if (r.status !== 'draft') throw new Bad('Only a draft run can be changed', 409);
    const l = r.lines.find((x: any) => x.id === (req.params as any).line); if (!l) throw new Bad('No such bill in this run', 404); const inc = (req.body as any)?.include === true;
    if (inc && l.reason && /hold|blocked/i.test(l.reason)) throw new Bad(`${l.bill_name}: ${l.reason}. Release it first`);
    await db.query(`update vms_pay_run_line set include = $2, reason = $3 where id = $1`, [l.id, inc, inc ? null : str((req.body as any)?.reason, 200) || 'Taken out by hand']);
    // spread the supplier's advance again over its included bills, oldest first
    const g = await gather(c); let left = g.advances[l.ledger_id] ?? 0;
    for (const x of (await db.query(`select id, amount::float amount, include from vms_pay_run_line where run_id = $1 and ledger_id = $2 order by priority, due_date, bill_name`, [r.id, l.ledger_id])).rows) {
      const a = x.include ? r2(Math.min(left, x.amount)) : 0; left = r2(left - a); await db.query(`update vms_pay_run_line set advance = $2 where id = $1`, [x.id, a]); }
    return runOf(c, r.id); }));
  app.post('/api/vms/pay-runs/:id/cancel', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const r = await runOf(c, (req.params as any).id); if (r.status !== 'draft') throw new Bad('Only a draft run can be cancelled', 409);
    await db.query(`update vms_pay_run set status = 'cancelled' where id = $1`, [r.id]); await audit(db, req, 'vms_pay_run', r.id, 'update', { status: 'draft' }, { status: 'cancelled' }); return { ok: true }; }));
  /** Approve: by someone other than the maker. One payment voucher per supplier, then one e-payment batch. */
  app.post('/api/vms/pay-runs/:id/approve', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const r = await runOf(c, (req.params as any).id);
    if (r.status !== 'draft') throw new Bad(`${r.number} is already ${r.status}`, 409);
    if (r.created_by && r.created_by === req.user?.id) throw new Bad('The person who made the run cannot approve it: ask another owner or accountant', 403);
    const g = await gather(c); const result: any = { vouchers: [], failed: [], waiting_approval: [] }; const forBatch: string[] = [];
    const bySup = new Map<string, any[]>(); for (const l of r.lines.filter((x: any) => x.include)) bySup.set(l.ledger_id, [...(bySup.get(l.ledger_id) ?? []), l]);
    for (const [sup, ls] of bySup) {
      // amounts as pending now (a bill may have been part-paid since the proposal)
      const now = new Map((await pendingBills(db, sup)).map(p => [p.bill_name, -p.pending]));
      const bills = ls.map((l: any) => ({ ...l, amount: r2(Math.min(l.amount, now.get(l.bill_name) ?? 0)) })).filter((l: any) => l.amount > 0.004);
      if (!bills.length) { result.failed.push({ supplier: ls[0].supplier, error: 'Already paid' }); continue; }
      let adv = r2(Math.min(bills.reduce((s: number, l: any) => s + l.advance, 0), g.advances[sup] ?? 0, bills.reduce((s: number, l: any) => s + l.amount, 0)));
      const advLines: { bill_name: string; amount: number }[] = []; for (const a of g.advRefs[sup] ?? []) { if (adv <= 0.004) break; const x = r2(Math.min(a.amount, adv)); advLines.push({ bill_name: a.bill_name, amount: x }); adv = r2(adv - x); }
      try { const v = await B.createSupplierPayment(req, { date: r.date, bank_ledger_id: r.bank_ledger_id, mode: r.mode, party_id: sup, bills: bills.map((l: any) => ({ bill_name: l.bill_name, amount: l.amount })), advances: advLines, narration: `Payment run ${r.number}` });
        await db.query(`update vms_pay_run_line set voucher_id = $2 where run_id = $1 and ledger_id = $3 and include`, [r.id, v.id, sup]);
        result.vouchers.push({ supplier: ls[0].supplier, voucher: v.number, amount: v.cash });
        if (v.approval === 'pending') result.waiting_approval.push(v.number); else if (v.cash > 0) forBatch.push(v.id);
      } catch (e: any) { result.failed.push({ supplier: ls[0].supplier, error: e.message }); }
    }
    let batch: any = null;
    if (forBatch.length) try { batch = await B.call(req, 'POST', '/api/epay/batches', { voucher_ids: forBatch, date: r.date }); } catch (e: any) { result.batch_error = e.message; }
    await db.query(`update vms_pay_run set status = 'approved', approved_by = $2, approved_at = now(), epay_batch_id = $3, result = $4 where id = $1`, [r.id, req.user?.id ?? null, batch?.id ?? null, JSON.stringify(result)]);
    await audit(db, req, 'vms_pay_run', r.id, 'update', { status: 'draft' }, { status: 'approved', vouchers: result.vouchers.length, failed: result.failed.length, batch: batch?.number ?? null });
    return { ...result, batch: batch?.number ?? null, batch_id: batch?.id ?? null }; }));
  const sched = vpScheduled(db);
  app.get('/api/vp/scheduled-payments', h(async (req) => { const v = await vpSession(req); return sched(v.company_id, v.ledger_id); }));
}

export function vpScheduled(db: pg.Pool) {
  /** For the supplier's portal: bills in approved runs, with the payment voucher and e-payment status. */
  return async (company: string, ledger: string) => (await db.query(`select r.number run, to_char(r.date,'YYYY-MM-DD') date, x.bill_name, (x.amount - x.advance)::float amount, x.advance::float advance, v.number voucher, coalesce(i.status, case when v.is_optional then 'approval' else 'booked' end) status, i.utr
    from vms_pay_run_line x join vms_pay_run r on r.id = x.run_id left join voucher v on v.id = x.voucher_id left join epay_item i on i.voucher_id = v.id
    where x.company_id = $1 and x.ledger_id = $2 and x.include and r.status = 'approved' and x.voucher_id is not null and r.date >= current_date - 60 order by r.date desc, x.bill_name`, [company, ledger])).rows;
}
