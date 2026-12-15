// TRD-06 dues, calendar and alerts (buyer dues to the platform, units waiting, MSME 45-day limit, registration renewals, the
// ₹250 crore buyer mandate) and TRD-07 the dashboard: receivables on TReDS, cost of discounting against the cash credit,
// and which open invoices are worth putting on TReDS.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, todayIst } from '../routes/common.ts';
import { books, type Db } from './common.ts';
import { unitList, trdSettings } from './units.ts';
import { PLATFORMS, msmeCheck, mustBeOnTreds, candidates, effectiveRate, versusCc, discountFor, chargesFor, daysBetween, addDays, r2 } from './core.ts';

export async function tredsCalendar(db: Db, c: string, from: string, to: string) {
  const items: any[] = [];
  for (const u of await unitList(db as pg.Pool, c)) {
    if (u.side === 'buy' && ['financed', 'settled'].includes(u.status) && u.due_date >= from && u.due_date <= to)
      items.push({ key: `TRDPAY|${u.id}`, date: u.due_date, area: 'TReDS', title: `Pay TReDS ${u.platform_name}: ${u.number}`, detail: `${u.party} · ₹${u.amount.toLocaleString('en-IN')}${u.platform_ref ? ' · ' + u.platform_ref : ''}`, go: 'TRB1', auto: true,
        status: u.status === 'settled' ? 'done' : undefined, done_on: u.settled_on, ref: u.paid_voucher });
    if (u.side === 'buy' && u.status === 'uploaded' && u.msme_type && u.msme_type !== 'medium') { const by = addDays(u.invoice_date, 45);
      if (by >= from && by <= to) items.push({ key: `TRDACC|${u.id}`, date: by, area: 'TReDS', title: `Accept ${u.party}'s TReDS unit (45-day MSME limit)`, detail: `${u.number} · ₹${u.amount.toLocaleString('en-IN')}`, go: 'TRB1', auto: true }); }
  }
  for (const p of (await db.query(`select platform, to_char(renew_on,'YYYY-MM-DD') renew_on from trd_platform where company_id = $1 and status = 'active' and renew_on between $2 and $3`, [c, from, to])).rows)
    items.push({ key: `TRDREN|${p.platform}|${p.renew_on}`, date: p.renew_on, area: 'TReDS', title: `Renew ${PLATFORMS[p.platform].name} registration`, detail: 'Annual fee and KYC update', go: 'TRP1', auto: true });
  return items;
}

export function registerTrdDashboard(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  async function dashboard(c: string) {
    const on = todayIst(); const fyFrom = (+on.slice(5, 7) < 4 ? +on.slice(0, 4) - 1 : +on.slice(0, 4)) + '-04-01';
    const us = await unitList(db, c); const s = await trdSettings(db, c); const cc = await B.ccRate(c);
    const sell = us.filter(u => u.side === 'sell'), buy = us.filter(u => u.side === 'buy');
    const sum = (xs: any[]) => r2(xs.reduce((t, u) => t + u.amount, 0));
    const fin = sell.filter(u => u.financed_on && u.financed_on >= fyFrom);
    const cost = r2(fin.reduce((t, u) => t + u.discount + u.charges + u.charges_gst, 0)), got = r2(fin.reduce((t, u) => t + u.net, 0));
    const wdays = fin.reduce((t, u) => t + u.net * Math.max(1, daysBetween(u.financed_on, u.due_date)), 0) / (got || 1);
    const dues = buy.filter(u => u.status === 'financed').map(u => ({ ...u, days: daysBetween(on, u.due_date) }));
    const waiting = buy.filter(u => u.status === 'uploaded').map(u => ({ ...u, msme: u.msme_type && u.msme_type !== 'medium' ? msmeCheck(u.invoice_date, null, on) : null }));
    // invoices worth putting on TReDS: buyers registered with us on a platform, still 15 days or more to run
    const buyers = (await db.query(`select distinct x.ledger_id, l.name, x.max_days, p.fee_pct::float, p.fee_min::float from trd_counterparty x join trd_platform p on p.id = x.platform_id join ledger l on l.id = x.ledger_id
        where x.company_id = $1 and x.side = 'buyer' and p.status = 'active' and p.role in ('seller','both')`, [c])).rows;
    const bills: any[] = []; const usedBills = new Set(sell.filter(u => ['draft', 'uploaded', 'accepted', 'financed'].includes(u.status)).flatMap(u => u.bills.map((b: any) => u.party_ledger_id + '|' + b.bill)));
    for (const b of buyers) for (const x of await B.bills(b.ledger_id, 'buyer')) if (!usedBills.has(b.ledger_id + '|' + x.bill))
      bills.push({ party_ledger_id: b.ledger_id, party: b.name, bill: x.bill, date: x.date, due: x.due ?? addDays(x.date, Math.min(90, b.max_days)), pending: x.pending, on_treds: true, fee_pct: b.fee_pct, fee_min: b.fee_min });
    const rate = fin.length ? r2(fin.reduce((t, u) => t + (u.rate ?? 0) * u.amount, 0) / sum(fin)) : 9;   // our usual rate, else a typical 9%
    const suggest = candidates(bills, on).slice(0, 15).map(x => { const d = discountFor(x.pending, rate, on, x.due); const ch = chargesFor(x.pending, x.fee_pct, x.fee_min, s.gst_on_fee); const c2 = r2(d + ch.charges + ch.gst);
      return { ...x, est_cost: c2, est_net: r2(x.pending - c2), vs_cc: versusCc(x.pending, x.days, c2, cc) }; });
    const turnover = await B.lastYearSales(c, on); const platforms = (await db.query(`select platform, role, status, to_char(renew_on,'YYYY-MM-DD') renew_on from trd_platform where company_id = $1`, [c])).rows;
    const asBuyer = platforms.some((p: any) => p.status === 'active' && p.role !== 'seller');
    return { on, fy_from: fyFrom, cc_rate: cc,
      sell: { draft: sell.filter(u => u.status === 'draft').length, waiting: sum(sell.filter(u => u.status === 'uploaded')), open_for_bids: sum(sell.filter(u => u.status === 'accepted')), financed_fy: sum(fin), received_fy: got, cost_fy: cost,
        effective: effectiveRate(cost, got, Math.round(wdays)), saving_vs_cc: cc != null ? r2(fin.reduce((t, u) => t + (versusCc(u.amount, daysBetween(u.financed_on, u.due_date), u.discount + u.charges + u.charges_gst, cc)?.saving ?? 0), 0)) : null,
        rejected: sell.filter(u => u.status === 'rejected').length },
      buy: { waiting: waiting.length, waiting_amount: sum(waiting), due_30: sum(dues.filter(u => u.days <= 30)), overdue: dues.filter(u => u.days < 0), msme_late: waiting.filter(u => u.msme && u.msme.left != null && u.msme.left < 0).length },
      dues: dues.sort((a, b) => a.days - b.days).slice(0, 15), waiting: waiting.slice(0, 15), suggest,
      mandate: { turnover: turnover.sales, from: turnover.from, to: turnover.to, limit: s.mandate_turnover, must: mustBeOnTreds(turnover.sales, s.mandate_turnover), registered_as_buyer: asBuyer }, platforms };
  }
  app.get('/api/trd/dashboard', h(async (req) => dashboard(companyOf(req))));
  app.get('/api/trd/alerts', h(async (req) => { const d = await dashboard(companyOf(req)); const out: any[] = [];
    const add = (code: string, level: string, n: number, title: string, detail: string, go: string) => { if (n > 0) out.push({ code, level, title, detail, count: n, go }); };
    add('trd_overdue', 'error', d.buy.overdue.length, `${d.buy.overdue.length} TReDS due${d.buy.overdue.length > 1 ? 's' : ''} to the platform overdue`, d.buy.overdue.slice(0, 3).map((u: any) => `${u.number} ${u.party}`).join(', ') + '. A missed TReDS due is reported as a default', 'TRB1');
    const soon = d.dues.filter((u: any) => u.days >= 0 && u.days <= 3);
    add('trd_due_soon', 'warn', soon.length, `${soon.length} TReDS payment${soon.length > 1 ? 's' : ''} due within 3 days`, soon.map((u: any) => `${u.number} ₹${u.amount}`).join(', ') + '. Keep the money in the designated account', 'TRB1');
    add('trd_msme', 'warn', d.buy.msme_late, `${d.buy.msme_late} MSME supplier unit${d.buy.msme_late > 1 ? 's' : ''} past 45 days and not accepted`, 'Accept or pay: 43B(h) disallows unpaid MSE dues past 45 days', 'TRB1');
    add('trd_accept', 'info', d.buy.waiting, `${d.buy.waiting} supplier unit${d.buy.waiting > 1 ? 's' : ''} waiting for our acceptance on TReDS`, `₹${d.buy.waiting_amount}`, 'TRB1');
    add('trd_mandate', 'warn', d.mandate.must && !d.mandate.registered_as_buyer ? 1 : 0, 'Turnover over ₹250 crore: register on a TReDS platform as a buyer', `Sales ${d.mandate.from} to ${d.mandate.to}: ₹${d.mandate.turnover}`, 'TRP1');
    return out; }));
}
