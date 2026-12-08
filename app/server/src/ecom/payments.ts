// ECM-06 settlements (payout reports: import, match to orders, one journal), ECM-07 payment reconciliation (short paid, unsettled,
// overdue, fee check against the rate card).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import type { Books } from './books.ts';
import type { Engine } from './engine.ts';
import { FEE_KINDS, LINE_KINDS, addDays, feeCheck, isDate, orderPayout, parseCsv, r2, settlementsFromCsv } from './core.ts';

export function registerEcomPayments(app: FastifyInstance, db: pg.Pool, B: Books, E: Engine) {
  const lines = async (id: string) => (await db.query(`select l.id, l.order_no, l.order_id, l.kind, l.amount::float amount, l.gst::float gst, l.note, o.status order_status
    from ecom_settlement_line l left join ecom_order o on o.id = l.order_id where l.settlement_id = $1 order by l.order_no nulls last, l.kind`, [id])).rows;

  /** The journal for a payout: bank gets the payout; fees and their GST (input credit), TCS and TDS receivable are debited;
   *  the channel receivable is credited with sales less refunds; reimbursements are income; any gap goes to differences. */
  const entry = async (c: string, ch: any, s: any, ls: any[], bankId: string) => {
    const sum = (k: string[]) => r2(ls.filter(l => k.includes(l.kind)).reduce((a, l) => a + l.amount, 0));
    const gstOf = (k: string[]) => r2(ls.filter(l => k.includes(l.kind)).reduce((a, l) => a + (l.gst || 0), 0));
    const sales = sum(['sale', 'refund']); const feesAll = -sum(['commission', 'fixed_fee', 'other_fee']), ship = -sum(['shipping']);
    const gst = gstOf(FEE_KINDS); const tcs = -sum(['tcs']), tds = -sum(['tds']), reimb = sum(['reimbursement', 'adjustment']);
    const net = r2(sales - feesAll - ship - tcs - tds + reimb); const diff = r2(s.payout - net);
    const L: { ledger_id: string; dr?: number; cr?: number; narration?: string }[] = [];
    const add = (id: string, amt: number, narration?: string) => { if (Math.abs(amt) < 0.005) return; L.push(amt > 0 ? { ledger_id: id, dr: r2(amt), narration } : { ledger_id: id, cr: r2(-amt), narration }); };
    add(bankId, s.payout, `Payout ${s.ref}`);
    const feeGstShare = (feesAll + ship) ? gst : 0;
    const feesGst = feesAll + ship ? r2(feeGstShare * feesAll / (feesAll + ship)) : 0;
    add(await B.ledger(c, 'fees'), r2(feesAll - feesGst), 'Commission and fees'); add(await B.ledger(c, 'shipping'), r2(ship - (feeGstShare - feesGst)), 'Shipping and fulfilment');
    if (gst) { const opState = (ch.operator_gstin ?? '').slice(0, 2); const ours = await B.ourState(c);
      if (!opState || opState === ours) { const half = r2(gst / 2); add(await sysIn(c, 'cgst_in'), half, 'CGST on channel fees'); add(await sysIn(c, 'sgst_in'), r2(gst - half), 'SGST on channel fees'); }
      else add(await sysIn(c, 'igst_in'), gst, 'IGST on channel fees'); }
    add(await B.ledger(c, 'tcs'), tcs, 'GST TCS (s.52)'); add(await B.ledger(c, 'tds'), tds, 'TDS (s.393(1))');
    add(await B.receivable(c, ch), -sales, 'Sales less refunds'); add(await B.ledger(c, 'reimb'), -reimb, 'Reimbursements and adjustments');
    add(await B.ledger(c, 'diff'), -diff, 'Payout differs from the report lines');
    return { lines: L, sales, fees: r2(feesAll + ship), gst, tcs, tds, reimb, net, diff };
  };
  const sysIn = async (c: string, code: string) => (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id as string;

  app.get('/api/ecom/settlements', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select s.id, s.channel_id, ch.name channel, s.ref, to_char(s.date,'YYYY-MM-DD') date, to_char(s.period_from,'YYYY-MM-DD') period_from, to_char(s.period_to,'YYYY-MM-DD') period_to, s.payout::float payout, s.status, s.source, v.number voucher,
        (select count(distinct l.order_no) from ecom_settlement_line l where l.settlement_id = s.id and l.order_no is not null)::int orders,
        (select count(distinct l.order_no) from ecom_settlement_line l where l.settlement_id = s.id and l.order_no is not null and l.order_id is null)::int unmatched,
        (select coalesce(sum(l.amount),0) from ecom_settlement_line l where l.settlement_id = s.id)::float lines_total
      from ecom_settlement s join ecom_channel ch on ch.id = s.channel_id left join voucher v on v.id = s.voucher_id where s.company_id = $1 and ($2::uuid is null or s.channel_id = $2) order by s.date desc limit 300`, [c, q.channel_id || null])).rows; }));
  app.get('/api/ecom/settlements/:id', h(async (req) => { const c = companyOf(req);
    const s = (await db.query(`select s.*, s.payout::float payout, to_char(s.date,'YYYY-MM-DD') date, ch.name channel, v.number voucher from ecom_settlement s join ecom_channel ch on ch.id = s.channel_id left join voucher v on v.id = s.voucher_id where s.id = $1 and s.company_id = $2`, [req.params.id, c])).rows[0];
    if (!s) throw new Bad('No such settlement', 404); const ls = await lines(s.id); const ch = await E.channel(c, s.channel_id);
    const by = Object.fromEntries(Object.keys(LINE_KINDS).map(k => [k, r2(ls.filter((l: any) => l.kind === k).reduce((a: number, l: any) => a + l.amount, 0))]));
    let preview: any = null; if (ch.bank_ledger_id || (req.query as any)?.bank_ledger_id) { const e = await entry(c, ch, s, ls, (req.query as any)?.bank_ledger_id || ch.bank_ledger_id);
      const names = new Map((await db.query(`select id, name from ledger where id = any($1)`, [e.lines.map(l => l.ledger_id)])).rows.map((r: any) => [r.id, r.name]));
      preview = { ...e, lines: e.lines.map(l => ({ ...l, ledger: names.get(l.ledger_id) })) }; }
    return { ...s, lines: ls, by_kind: by, preview, bank_ledger_id: ch.bank_ledger_id }; }));

  app.post('/api/ecom/settlements/import', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const ch = await E.channel(c, req.body?.channel_id);
    const rows = parseCsv(String(req.body?.csv ?? '')); if (!rows.length) throw new Bad('Paste or choose the payout report (CSV with a header row)');
    const { settlements, skipped } = settlementsFromCsv(rows, str(req.body?.ref, 60) || `UPLOAD-${todayIst()}`);
    const made: string[] = [], dup: string[] = [];
    for (const s of settlements) {
      if ((await db.query(`select 1 from ecom_settlement where company_id = $1 and channel_id = $2 and ref = $3`, [c, ch.id, s.ref])).rowCount) { dup.push(s.ref); continue; }
      const payout = req.body?.payout != null && req.body.payout !== '' && settlements.length === 1 ? r2(Number(req.body.payout)) : undefined;
      made.push(await E.saveSettlement(c, ch, { ...s, payout }, 'upload', req.user?.id ?? null));
    }
    await E.log(c, ch.id, 'settlements', true, made.length, `Upload: ${made.length} payouts${dup.length ? `, ${dup.length} already in (${dup.join(', ')})` : ''}${skipped.length ? `, ${skipped.length} rows skipped` : ''}`);
    return { added: made.length, ids: made, duplicates: dup, skipped }; }));

  app.post('/api/ecom/settlements/:id/post', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req);
    const s = (await db.query(`select s.*, s.payout::float payout, to_char(s.date,'YYYY-MM-DD') d from ecom_settlement s where s.id = $1 and s.company_id = $2`, [req.params.id, c])).rows[0]; if (!s) throw new Bad('No such settlement', 404);
    if (s.status === 'posted') throw new Bad(`Payout ${s.ref} is already in the books`, 409);
    const ch = await E.channel(c, s.channel_id); const bank = req.body?.bank_ledger_id || ch.bank_ledger_id; if (!bank) throw new Bad(`Choose the bank account where ${ch.name} pays`);
    if (!(await db.query(`select 1 from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','bod','cash')`, [bank, c])).rowCount) throw new Bad('Choose a bank account of this company');
    const ls = await lines(s.id); const e = await entry(c, ch, s, ls, bank);
    if (!ch.bank_ledger_id) await db.query(`update ecom_channel set bank_ledger_id = $2 where id = $1`, [ch.id, bank]);
    const v = await B.journal(req, { date: s.d, narration: `${ch.name} payout ${s.ref}: sales ₹${e.sales}, fees ₹${e.fees}, TCS ₹${e.tcs}, TDS ₹${e.tds}`, lines: e.lines });
    await db.query(`update ecom_settlement set status = 'posted', voucher_id = $2 where id = $1`, [s.id, v.id]);
    await audit(db, req, 'ecom_settlement', s.id, 'post', null, { voucher: v.number, ...e, lines: undefined });
    return { voucher: v.number, voucher_id: v.id, approval: v.approval, diff: e.diff }; }));
  app.delete('/api/ecom/settlements/:id', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req);
    const r = await db.query(`delete from ecom_settlement where id = $1 and company_id = $2 and status = 'draft' returning id`, [req.params.id, c]);
    if (!r.rowCount) throw new Bad('Only a payout not yet in the books can be removed (cancel its journal first)', 409);
    await audit(db, req, 'ecom_settlement', req.params.id, 'delete', null, null); return { ok: true }; }));
  /** Re-matches lines to orders that came in after the payout (an order report uploaded later). */
  app.post('/api/ecom/settlements/rematch', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req);
    const r = await db.query(`update ecom_settlement_line l set order_id = o.id from ecom_settlement s, ecom_order o where l.settlement_id = s.id and s.company_id = $1 and l.order_id is null and l.order_no is not null
      and o.channel_id = s.channel_id and o.order_no = l.order_no`, [c]); return { matched: r.rowCount }; }));

  // ---------- ECM-07 reconciliation ----------
  app.get('/api/ecom/recon', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -60);
    const chs = (await db.query(`select id, name, settle_days, commission_pct::float commission_pct, fixed_fee::float fixed_fee from ecom_channel where company_id = $1 and ($2::uuid is null or id = $2)`, [c, q.channel_id || null])).rows;
    const os = (await db.query(`select o.id, o.channel_id, o.order_no, to_char(o.order_date,'YYYY-MM-DD') order_date, o.status, o.total::float total, o.taxable::float taxable, v.number invoice from ecom_order o left join voucher v on v.id = o.invoice_id
      where o.company_id = $1 and o.order_date between $2 and $3 and o.channel_id = any($4) order by o.order_date, o.order_no`, [c, from, to, chs.map((x: any) => x.id)])).rows;
    const ls = (await db.query(`select l.order_id, l.kind, l.amount::float amount from ecom_settlement_line l where l.company_id = $1 and l.order_id = any($2)`, [c, os.map((o: any) => o.id)])).rows;
    const byO = new Map<string, any[]>(); for (const l of ls) { if (!byO.has(l.order_id)) byO.set(l.order_id, []); byO.get(l.order_id)!.push(l); }
    const today = todayIst(); const rows = os.map((o: any) => { const ch = chs.find((x: any) => x.id === o.channel_id); const L = byO.get(o.id) ?? []; const p = orderPayout(o, L, today, ch.settle_days);
      const fc = L.length && p.sale > 0 ? feeCheck(p.sale, -p.commission, ch.commission_pct, ch.fixed_fee) : null;
      return { ...o, channel: ch.name, ...p, fee_expected: fc?.expected ?? null, fee_over: fc?.flag ? fc.over : 0 }; });
    const count = (s: string) => rows.filter(r => r.status === s).length; const amt = (s: string, k: string) => r2(rows.filter(r => r.status === s).reduce((a, r: any) => a + r[k], 0));
    const unmatched = (await db.query(`select s.ref, ch.name channel, l.order_no, l.kind, l.amount::float amount from ecom_settlement_line l join ecom_settlement s on s.id = l.settlement_id join ecom_channel ch on ch.id = s.channel_id
      where l.company_id = $1 and l.order_id is null and l.order_no is not null and s.date between $2 and $3 order by s.date desc limit 200`, [c, from, addDays(to, 60)])).rows;
    return { from, to, rows, unmatched, summary: { orders: rows.length, settled: count('settled'), short: count('short'), short_amount: r2(rows.reduce((a, r) => a + r.short, 0)), unsettled: count('unsettled'), unsettled_amount: amt('unsettled', 'total'),
      overdue: count('overdue'), overdue_amount: amt('overdue', 'total'), refunded: count('refunded'), fee_flags: rows.filter(r => r.fee_over > 0).length, fee_over: r2(rows.reduce((a, r) => a + r.fee_over, 0)) } }; }));
}
