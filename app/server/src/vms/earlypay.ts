// VMS-08 Early-payment discounts (dynamic discounting). When the buyer switches it on, a supplier sees its bills that are
// not yet due and can ask to be paid early: the discount is the bill × the buyer's yearly rate × days gained / 365.
// The buyer approves: one payment settles the whole bill, the bank pays the bill less the discount, and the discount is
// booked as income (a cash discount after supply: GST is not reduced unless the supplier issues a GST credit note).
// Bills on payment hold or of blocked suppliers are not offered. A monthly budget caps the money paid early.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { pendingBills } from '../routes/vouchers.ts';
import { vpSession } from '../routes/vendorportal.ts';
import { paymentStops } from './compliance.ts';
import { paymentHolds } from './match.ts';
import { books } from './books.ts';

export const EPD_OPEN = ['/api/vp/early-pay', '/api/vp/early-pay/:id/cancel'];
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const ymd = (d: any) => d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : String(d).slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

/** Discount for paying `amount` on `payOn` instead of `due`, at `apr`% a year. Null when fewer than `minDays` early. */
export function discountOf(amount: number, apr: number, payOn: string, due: string, minDays: number) {
  const days = daysBetween(payOn, due); if (days < minDays) return null;
  const discount = r2(amount * apr / 100 * days / 365); return { days, discount, net: r2(amount - discount) };
}

type Set = { active: boolean; apr: number; min_days: number; monthly_budget: number | null; bank_ledger_id: string | null; discount_ledger_id: string | null; mode: string };
export function registerVmsEarlyPay(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const settings = async (c: string): Promise<Set> => (await db.query(`select active, apr::float apr, min_days, monthly_budget::float monthly_budget, bank_ledger_id, discount_ledger_id, mode from vms_epd_setting where company_id = $1`, [c])).rows[0]
    ?? { active: false, apr: 18, min_days: 7, monthly_budget: null, bank_ledger_id: null, discount_ledger_id: null, mode: 'neft' };
  /** Monthly money paid early (bill less discount) in the month of `d`. */
  const usedIn = async (c: string, d: string) => (await db.query(`select coalesce(sum(amount - discount), 0)::float n from vms_epd_request where company_id = $1 and status = 'paid' and date_trunc('month', pay_on) = date_trunc('month', $2::date)`, [c, d])).rows[0].n as number;
  /** A supplier's bills that can be paid early now, with the discount for paying on `payOn`. */
  const offers = async (c: string, ledger: string, s: Set, payOn: string) => {
    if (await paymentStops(db, c, [ledger])) return [];
    const open = new Set((await db.query(`select bill_name from vms_epd_request where company_id = $1 and ledger_id = $2 and status in ('requested','paid')`, [c, ledger])).rows.map((r: any) => r.bill_name));
    const out: any[] = [];
    for (const p of await pendingBills(db, ledger)) { if (p.pending > -0.004 || !p.due_date || open.has(p.bill_name)) continue;
      const due = ymd(p.due_date), amount = r2(-p.pending); const d = discountOf(amount, s.apr, payOn, due, s.min_days); if (!d) continue;
      if (await paymentHolds(db, c, [{ ledger_id: ledger, bills: [{ ref_type: 'against', bill_name: p.bill_name }] }])) continue;
      out.push({ bill_name: p.bill_name, bill_date: ymd(p.bill_date), due_date: due, amount, pay_on: payOn, ...d }); }
    return out; };

  app.get('/api/vms/early-pay/settings', h(async (req) => settings(companyOf(req))));
  app.put('/api/vms/early-pay/settings', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {}; const old = await settings(c);
    const apr = Number(b.apr); if (!(apr > 0 && apr <= 60)) throw new Bad('The yearly rate must be more than 0 and at most 60%');
    const min = Math.round(Number(b.min_days)); if (!(min >= 1)) throw new Bad('Give the least number of days early (1 or more)');
    const budget = b.monthly_budget === '' || b.monthly_budget == null ? null : Number(b.monthly_budget); if (budget != null && !(budget > 0)) throw new Bad('The monthly budget must be more than 0, or left empty');
    const led = async (id: any, codes: string[], what: string) => { if (!id) return null; const l = isUuid(id) && (await db.query(`with recursive g(id) as (select id from account_group where company_id = $2 and code = any($3) union all select a.id from account_group a join g on a.parent_id = g.id)
        select id from ledger where id = $1 and company_id = $2 and group_id in (select id from g)`, [id, c, codes])).rows[0]; if (!l) throw new Bad(`Choose ${what}`); return l.id; };
    const bank = await led(b.bank_ledger_id, ['bank', 'bod'], 'the bank account to pay from'); const disc = await led(b.discount_ledger_id, ['ii', 'di'], 'an income ledger for the discount');
    const active = b.active === true; if (active && !bank) throw new Bad('Choose the bank account to pay from before switching it on');
    const mode = ['neft', 'rtgs', 'imps'].includes(b.mode) ? b.mode : 'neft';
    await db.query(`insert into vms_epd_setting (company_id, active, apr, min_days, monthly_budget, bank_ledger_id, discount_ledger_id, mode) values ($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict (company_id) do update set active = $2, apr = $3, min_days = $4, monthly_budget = $5, bank_ledger_id = $6, discount_ledger_id = $7, mode = $8, updated_at = now()`, [c, active, apr, min, budget, bank, disc, mode]);
    const now = await settings(c); await audit(db, req, 'vms_epd_setting', c, 'update', old, now); return now; }));
  app.get('/api/vms/early-pay', h(async (req) => { const c = companyOf(req); const s = await settings(c);
    const rows = (await db.query(`select r.id, r.ledger_id, l.name supplier, l.msme_type, r.bill_name, to_char(r.bill_date,'YYYY-MM-DD') bill_date, to_char(r.due_date,'YYYY-MM-DD') due_date, r.amount::float amount, to_char(r.pay_on,'YYYY-MM-DD') pay_on,
        r.days_early, r.apr::float apr, r.discount::float discount, r.status, r.reason, v.number voucher, to_char(r.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') asked_at
      from vms_epd_request r join ledger l on l.id = r.ledger_id left join voucher v on v.id = r.voucher_id where r.company_id = $1 order by r.status = 'requested' desc, r.created_at desc limit 300`, [c])).rows;
    const paid = rows.filter(r => r.status === 'paid'); const T = todayIst();
    return { settings: s, requests: rows, summary: { waiting: rows.filter(r => r.status === 'requested').length, paid_early: r2(paid.reduce((a, r) => a + r.amount - r.discount, 0)), discount: r2(paid.reduce((a, r) => a + r.discount, 0)),
      avg_days: paid.length ? Math.round(paid.reduce((a, r) => a + r.days_early, 0) / paid.length) : 0, budget_left: s.monthly_budget ? r2(s.monthly_budget - await usedIn(c, T)) : null } }; }));
  app.post('/api/vms/early-pay/:id/decline', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const why = str((req.body as any)?.reason, 300); if (!why) throw new Bad('Give the reason: the supplier sees it');
    const r = await db.query(`update vms_epd_request set status = 'declined', reason = $3, decided_by = $4, decided_at = now() where id::text = $1 and company_id = $2 and status = 'requested' returning id`, [(req.params as any).id, c, why, req.user?.id ?? null]);
    if (!r.rowCount) throw new Bad('No request waiting like that', 404); await audit(db, req, 'vms_epd_request', r.rows[0].id, 'update', { status: 'requested' }, { status: 'declined', reason: why }); return { ok: true }; }));
  app.post('/api/vms/early-pay/:id/approve', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const s = await settings(c);
    const x = (await db.query(`select r.*, l.name supplier, to_char(r.due_date,'YYYY-MM-DD') due, to_char(r.pay_on,'YYYY-MM-DD') pay from vms_epd_request r join ledger l on l.id = r.ledger_id where r.id::text = $1 and r.company_id = $2`, [(req.params as any).id, c])).rows[0];
    if (!x) throw new Bad('No request like that', 404); if (x.status !== 'requested') throw new Bad(`This request is ${x.status}`, 409); if (!s.bank_ledger_id) throw new Bad('Choose the bank account in the settings first');
    const stop = await paymentStops(db, c, [x.ledger_id]) ?? await paymentHolds(db, c, [{ ledger_id: x.ledger_id, bills: [{ ref_type: 'against', bill_name: x.bill_name }] }]); if (stop) throw new Bad(stop);
    // the bill as it stands now, paid today if the asked date has passed
    const p = (await pendingBills(db, x.ledger_id)).find(b => b.bill_name === x.bill_name); if (!p || p.pending > -0.004) throw new Bad(`Bill ${x.bill_name} is already paid`, 409);
    const amount = r2(-p.pending); const T = todayIst(); const payOn = x.pay < T ? T : x.pay; const d = discountOf(amount, +x.apr, payOn, x.due, 1);
    if (!d) throw new Bad(`Bill ${x.bill_name} is now due: pay it in a payment run instead`, 409);
    if (s.monthly_budget && (await usedIn(c, payOn)) + d.net > s.monthly_budget + 0.004) throw new Bad(`This would go over the monthly budget for early payments (₹${s.monthly_budget})`);
    let discLedger = s.discount_ledger_id;
    if (!discLedger) { discLedger = (await db.query(`select id from ledger where company_id = $1 and name = 'Early Payment Discount'`, [c])).rows[0]?.id
        ?? (await B.call(req, 'POST', '/api/ledgers', { name: 'Early Payment Discount', group_id: (await db.query(`select id from account_group where company_id = $1 and code = 'ii'`, [c])).rows[0].id })).id;
      await db.query(`update vms_epd_setting set discount_ledger_id = $2 where company_id = $1`, [c, discLedger]); }
    const v = await B.call(req, 'POST', '/api/vouchers', { type: 'payment', date: payOn, narration: `Early payment of bill ${x.bill_name}, ${d.days} days before due, discount ₹${d.discount} at ${x.apr}% a year`.slice(0, 300),
      lines: [{ ledger_id: x.ledger_id, dr: amount, bills: [{ ref_type: 'against', bill_name: x.bill_name, amount }] }, { ledger_id: s.bank_ledger_id, cr: d.net, bank: { mode: s.mode, instrument_date: payOn } }, ...(d.discount > 0 ? [{ ledger_id: discLedger, cr: d.discount }] : [])] });
    await db.query(`update vms_epd_request set status = 'paid', amount = $2, pay_on = $3, days_early = $4, discount = $5, voucher_id = $6, decided_by = $7, decided_at = now() where id = $1`, [x.id, amount, payOn, d.days, d.discount, v.id, req.user?.id ?? null]);
    let batch: any = null; if (!v.approval) batch = await B.call(req, 'POST', '/api/epay/batches', { voucher_ids: [v.id], date: payOn }).catch(() => null);
    await audit(db, req, 'vms_epd_request', x.id, 'update', { status: 'requested' }, { status: 'paid', voucher: v.number, discount: d.discount, net: d.net });
    return { voucher: v.number, net: d.net, discount: d.discount, days: d.days, batch: batch?.number ?? null, approval: v.approval ?? null }; }));

  // ---------- supplier ----------
  app.get('/api/vp/early-pay', h(async (req) => { const v = await vpSession(req); const s = await settings(v.company_id); const q: any = req.query || {}; const T = todayIst();
    const payOn = isDate(q.pay_on) && q.pay_on >= T ? q.pay_on : T;
    const mine = (await db.query(`select id, bill_name, to_char(due_date,'YYYY-MM-DD') due_date, amount::float amount, to_char(pay_on,'YYYY-MM-DD') pay_on, days_early, discount::float discount, status, reason, to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') asked_on
      from vms_epd_request where company_id = $1 and ledger_id = $2 order by created_at desc limit 100`, [v.company_id, v.ledger_id])).rows;
    return { active: s.active, apr: s.apr, min_days: s.min_days, pay_on: payOn, offers: s.active ? await offers(v.company_id, v.ledger_id, s, payOn) : [], requests: mine }; }));
  app.post('/api/vp/early-pay', h(async (req) => { const v = await vpSession(req); const s = await settings(v.company_id); const b: any = req.body || {}; const T = todayIst();
    if (!s.active) throw new Bad('Early payment is not offered just now'); const payOn = isDate(b.pay_on) && b.pay_on >= T ? b.pay_on : T;
    const o = (await offers(v.company_id, v.ledger_id, s, payOn)).find(x => x.bill_name === b.bill_name); if (!o) throw new Bad('This bill cannot be paid early: it is due soon, already asked for, or on hold');
    const r = (await db.query(`insert into vms_epd_request (company_id, ledger_id, bill_name, bill_date, due_date, amount, pay_on, days_early, apr, discount, login_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [v.company_id, v.ledger_id, o.bill_name, o.bill_date, o.due_date, o.amount, payOn, o.days, s.apr, o.discount, v.login_id])).rows[0];
    await db.query(`insert into audit_log (company_id, entity, entity_id, action, after) values ($1,'vms_epd_request',$2,'insert',$3)`, [v.company_id, r.id, JSON.stringify({ bill: o.bill_name, discount: o.discount, pay_on: payOn, by: v.email })]);
    return { id: r.id, ...o }; }));
  app.post('/api/vp/early-pay/:id/cancel', h(async (req) => { const v = await vpSession(req);
    const r = await db.query(`update vms_epd_request set status = 'cancelled' where id::text = $1 and company_id = $2 and ledger_id = $3 and status = 'requested'`, [(req.params as any).id, v.company_id, v.ledger_id]);
    if (!r.rowCount) throw new Bad('No request waiting like that', 404); return { ok: true }; }));
}
