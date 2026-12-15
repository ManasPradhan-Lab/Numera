// BFU-05 payment gateway and UPI PSP settlements (Razorpay, PhonePe, Paytm, Cashfree, PayU, Pine Labs ...): the
// settlement report read line by line, customer payments in it posted as receipts into the gateway clearing account
// against the invoice they name, and the payout posted as one journal (bank for the net, gateway charges, GST on the
// charges, clearing for the gross less refunds), tied to the bank statement line it arrived as.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { books, edit, CLEARING, FEES, FEE_GST } from './common.ts';
import { parseSettlement, settlementTotals, isDate, r2 } from './core.ts';
import { settings, mark } from './engine.ts';

export const PROVIDERS = ['Razorpay', 'PhonePe', 'Paytm', 'Cashfree', 'PayU', 'Pine Labs', 'CCAvenue', 'BharatPe', 'Juspay', 'Other'];

export function registerBfuSettlements(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const one = async (c: string, id: unknown) => { const r = (await db.query(`select s.*, to_char(s.settled_on,'YYYY-MM-DD') son, l.name bank, v.number voucher from bfu_settlement s join ledger l on l.id = s.bank_ledger_id
      left join voucher v on v.id = s.voucher_id where s.id = $1 and s.company_id = $2`, [String(id || ''), c]).catch(() => ({ rows: [] as any[] }))).rows[0]; if (!r) throw new Bad('No such settlement', 404); return r; };
  const ledgers = async (c: string) => { const s = await settings(db, c);
    return { clearing: s.clearing_ledger_id || await B.ledger(c, CLEARING), fee: s.fee_ledger_id || await B.ledger(c, FEES), gst: await B.ledger(c, FEE_GST) }; };
  /** The bank statement credit a payout arrived as: same bank, the net amount, the UTR in it or the closest date within 3 days. */
  const findLine = async (c: string, s: any) => (await db.query(`select s.id, to_char(s.txn_date,'YYYY-MM-DD') date from bank_statement_line s left join bfu_line b on b.statement_line_id = s.id
      where s.company_id = $1 and s.ledger_id = $2 and s.deposit = $3 and s.matched_line_id is null and abs(s.txn_date - $4::date) <= 3
      order by ($5::text is not null and (b.utr = $5 or s.description like '%' || $5 || '%' or s.ref = $5)) desc, abs(s.txn_date - $4::date) limit 1`, [c, s.bank_ledger_id, s.net, s.son, s.utr])).rows[0] ?? null;

  app.get('/api/bfu/settlements', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select s.id, s.provider, s.settlement_id, to_char(s.settled_on,'YYYY-MM-DD') settled_on, l.name bank, s.utr, s.gross::float, s.fee::float, s.tax::float, s.refunds::float, s.net::float,
        s.status, v.number voucher, s.statement_line_id is not null in_bank, (select count(*)::int from bfu_settlement_line x where x.settlement_id = s.id) lines,
        case when s.gross > 0 then round(s.fee / s.gross * 100, 2)::float else 0 end mdr_pct
      from bfu_settlement s join ledger l on l.id = s.bank_ledger_id left join voucher v on v.id = s.voucher_id where s.company_id = $1 order by s.settled_on desc, s.created_at desc limit 300`, [c])).rows; }));
  app.get('/api/bfu/settlements/:id', h(async (req) => { const c = companyOf(req); const s = await one(c, req.params.id);
    const ls = (await db.query(`select payment_id, kind, method, to_char(paid_on,'YYYY-MM-DD') paid_on, customer, invoice_ref, gross::float, fee::float, tax::float, net::float from bfu_settlement_line where settlement_id = $1 order by paid_on, payment_id`, [s.id])).rows;
    return { id: s.id, provider: s.provider, settlement_id: s.settlement_id, settled_on: s.son, bank: s.bank, bank_ledger_id: s.bank_ledger_id, utr: s.utr, gross: +s.gross, fee: +s.fee, tax: +s.tax, refunds: +s.refunds, net: +s.net,
      status: s.status, voucher: s.voucher, in_bank: !!s.statement_line_id, bank_line: s.status === 'open' ? await findLine(c, s) : null, lines: ls }; }));
  app.post('/api/bfu/settlements/import', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    const provider = str(b.provider, 40); if (!PROVIDERS.includes(provider)) throw new Bad('Choose the payment gateway');
    const bank = await B.bankLedger(c, b.bank_ledger_id);
    let p; try { p = parseSettlement(String(b.text || '')); } catch (e: any) { throw new Bad(e.message); }
    const sid = str(b.settlement_id, 80) || p.settlement_id; if (!sid) throw new Bad('Give the settlement id (the file has no settlement id column)');
    const son = isDate(b.settled_on) ? b.settled_on : p.settled_on; if (!son) throw new Bad('Give the date the money reached the bank');
    const t = settlementTotals(p.lines); if (!(t.net > 0)) throw new Bad('The settlement pays nothing into the bank (net is zero or less)');
    const cl = await db.connect();
    try { await cl.query('begin');
      const id = (await cl.query(`insert into bfu_settlement (company_id, provider, settlement_id, settled_on, bank_ledger_id, utr, gross, fee, tax, refunds, net, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
        [c, provider, sid, son, bank.id, str(b.utr, 40) || p.utr, t.gross, t.fee, t.tax, t.refunds, t.net, req.user.id])).rows[0].id;
      for (const l of p.lines) await cl.query(`insert into bfu_settlement_line (settlement_id, payment_id, kind, method, paid_on, customer, invoice_ref, gross, fee, tax, net) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [id, l.payment_id, l.kind, l.method, l.paid_on, l.customer, l.invoice_ref, l.gross, l.fee, l.tax, l.net]);
      await cl.query('commit'); await audit(db, req, 'bfu_settlement', id, 'insert', null, { provider, sid, net: t.net });
      return { id, ...t, lines: p.lines.length };
    } catch (e: any) { await cl.query('rollback').catch(() => {}); if (e.code === '23505') throw new Bad(`Settlement ${sid} of ${provider} is already in`, 409); throw e; } finally { cl.release(); } }));

  /** Customer payments in the settlement that name an open invoice: receipt into the clearing account against it. */
  app.post('/api/bfu/settlements/:id/receipts', h(async (req) => { edit(req); const c = companyOf(req); const s = await one(c, req.params.id); const L = await ledgers(c);
    const bills = await B.openBills(c); const done: string[] = [], skipped: string[] = [];
    const posted = new Set((await db.query(`select ref_no from voucher where company_id = $1 and ref_no is not null and status = 'posted'`, [c])).rows.map((r: any) => r.ref_no));
    for (const l of (await db.query(`select payment_id, to_char(paid_on,'YYYY-MM-DD') paid_on, invoice_ref, gross::float from bfu_settlement_line where settlement_id = $1 and kind = 'payment'`, [s.id])).rows) {
      if (posted.has(l.payment_id.slice(0, 30))) { skipped.push(`${l.payment_id}: already in the books`); continue; }
      const ref = String(l.invoice_ref || '').toUpperCase().replace(/\s+/g, '');
      const fit = bills.filter(b => ref && ref.includes(b.bill.toUpperCase().replace(/\s+/g, '')) && b.pending >= l.gross - 0.004);
      if (fit.length !== 1) { skipped.push(`${l.payment_id}: ${fit.length ? 'more than one invoice fits' : 'no open invoice named'}`); continue; }
      await B.receipt(req, { date: l.paid_on || s.son, into: L.clearing, party: fit[0].ledger_id, amount: l.gross, bill: fit[0].bill, ref: l.payment_id.slice(0, 30), narration: `${s.provider} payment ${l.payment_id} for ${fit[0].bill}` });
      fit[0].pending = r2(fit[0].pending - l.gross); done.push(`${l.payment_id} → ${fit[0].party} ${fit[0].bill}`);
    }
    return { posted: done.length, done, skipped }; }));

  /** The payout: bank Dr net, charges Dr, GST on charges Dr, clearing Cr gross less refunds. Ties the bank line when found. */
  app.post('/api/bfu/settlements/:id/post', h(async (req) => { edit(req); const c = companyOf(req); const s = await one(c, req.params.id);
    if (s.status === 'posted') throw new Bad('This settlement is already in the books', 409);
    const L = await ledgers(c);
    const v = await B.journal(req, { date: s.son, ref: str(s.utr || s.settlement_id, 30), narration: `${s.provider} settlement ${s.settlement_id}: gross ₹${+s.gross}${+s.refunds ? `, refunds ₹${+s.refunds}` : ''}, charges ₹${+s.fee} + GST ₹${+s.tax}`,
      lines: [{ ledger_id: s.bank_ledger_id, dr: +s.net }, { ledger_id: L.fee, dr: +s.fee }, { ledger_id: L.gst, dr: +s.tax }, { ledger_id: L.clearing, cr: r2(+s.gross - +s.refunds) }] });
    const line = await findLine(c, s);
    if (line) { await B.matchVoucher(line.id, v.id, s.bank_ledger_id, line.date); await mark(db, c, line.id, 'settlement'); }
    await db.query(`update bfu_settlement set status = 'posted', voucher_id = $2, statement_line_id = $3 where id = $1`, [s.id, v.id, line?.id ?? null]);
    return { voucher: v.number, matched: !!line }; }));
  app.delete('/api/bfu/settlements/:id', h(async (req) => { edit(req); const c = companyOf(req); const s = await one(c, req.params.id);
    if (s.status === 'posted') throw new Bad('Cancel the journal first: a posted settlement stays', 409); await db.query(`delete from bfu_settlement where id = $1`, [s.id]); return { ok: true }; }));
  app.get('/api/bfu/settlements-summary', h(async (req) => { const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : todayIst(); const from = isDate(req.query?.from) ? req.query.from : to.slice(0, 4) + '-01-01';
    return (await db.query(`select provider, count(*)::int n, sum(gross)::float gross, sum(fee)::float fee, sum(tax)::float tax, sum(refunds)::float refunds, sum(net)::float net,
        case when sum(gross) > 0 then round(sum(fee) / sum(gross) * 100, 2)::float else 0 end mdr_pct from bfu_settlement where company_id = $1 and settled_on between $2 and $3 group by provider order by 2 desc`, [c, from, to])).rows; }));
}
