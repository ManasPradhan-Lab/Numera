// SR01 Sales return (credit note) and PR01 Purchase return (debit note) against an invoice or bill: items back, GST reversed, linked to the original.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { moveStock, serialList } from '../lib/stockmove.ts';
import { Bad, companyOf, mustEdit, audit, str, h } from './common.ts';
import { saveVoucher, voucherType, pendingBills } from './vouchers.ts';
import { inWords } from '../lib/words.ts';
import { checkNegative } from './stock.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const dmy = (d: string) => d.split('-').reverse().join('-');

/** Last date a GST credit or debit note can be issued for an invoice: 30 November after the end of its financial year (s.34(2) CGST Act). */
export const noteDeadline = (invDate: string) => { const [y, m] = invDate.split('-').map(Number); const fyEnd = m >= 4 ? y + 1 : y; return `${fyEnd}-11-30`; };

export function registerReturns(app: FastifyInstance, db: pg.Pool) {
  /** Lines of the original that can still be returned, with what was already returned. */
  const returnable = async (cl: pg.Pool | pg.PoolClient, c: string, id: string) => {
    const o = (await cl.query(`select v.id, v.number, v.ref_no, to_char(v.date,'YYYY-MM-DD') date, v.status, v.doc, v.party_ledger_id, v.branch_id, vt.base_type from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.id = $1 and v.company_id = $2 and v.doc is not null and vt.base_type in ('sales','purchase')`, [id, c])).rows[0];
    if (!o) throw new Bad('Choose the invoice or bill being returned', 404);
    if (o.status !== 'posted') throw new Bad(`${o.number} is ${o.status}; only a posted invoice can have a return`);
    const lines = (await cl.query(`select vi.*, vi.qty::float qty, vi.rate::float rate, vi.discount_pct::float disc, vi.gst_rate::float gst, vi.factor::float factor, vi.taxable::float taxable, vi.cess::float cess_amt, i.name item, i.is_service, i.is_kit, i.serials_on,
        coalesce((select sum(r.qty) from voucher_item r join voucher rv on rv.id = r.voucher_id where rv.doc->'against'->>'id' = $2 and rv.status = 'posted' and r.line_no = vi.line_no), 0)::float returned
      from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = $1 order by vi.line_no`, [o.id, String(o.id)])).rows;
    return { o, lines };
  };

  app.get('/api/returns/source/:id', h(async (req) => { const r = await returnable(db, companyOf(req), req.params.id);
    return { invoice: { id: r.o.id, number: r.o.number, ref_no: r.o.ref_no, date: r.o.date, kind: r.o.base_type, party: r.o.doc.party, totals: r.o.doc.totals, deadline: noteDeadline(r.o.date) },
      lines: r.lines.map((l: any) => ({ line_no: l.line_no, item: l.item, uqc: l.uqc, qty: l.qty, returned: l.returned, left: r3(l.qty - l.returned), rate: l.rate, gst: l.gst, serials_on: l.serials_on })) }; }));

  app.post('/api/returns', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date of the return');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const { o, lines: src } = await returnable(cl, c, b.against_id);
      const S = o.base_type === 'sales';
      if (b.date < o.date) throw new Bad(`The return cannot be dated before ${o.number} (${dmy(o.date)})`);
      const dl = noteDeadline(o.date);
      if (b.date > dl && o.doc.totals.cgst + o.doc.totals.sgst + o.doc.totals.igst > 0) throw new Bad(`A GST ${S ? 'credit' : 'debit'} note for ${o.number} had to be issued by ${dmy(dl)} (section 34); record it as a plain ${S ? 'credit' : 'debit'} note without GST instead`);
      const want: any[] = Array.isArray(b.lines) ? b.lines.filter((l: any) => l && Number(l.qty) > 0) : [];
      if (!want.length) throw new Bad('Give the quantity returned for at least one line');
      const intra = !!o.doc.intra; const lines: any[] = [];
      for (const w of want) {
        const s = src.find((x: any) => x.line_no === Number(w.line_no));
        if (!s) throw new Bad(`Line ${w.line_no} is not on ${o.number}`);
        const qty = r3(Number(w.qty)); const left = r3(s.qty - s.returned);
        if (qty > left + 0.0005) throw new Bad(`${s.item}: only ${left} ${s.uqc} of ${s.qty} can still be returned`);
        // Same rate, discount and GST as the original line.
        const taxable = qty === s.qty && !s.returned ? s.taxable : r2(qty * s.rate * (1 - s.disc / 100));
        const g = o.doc.lut || o.doc.kind === 'bill_of_supply' ? 0 : s.gst; // zero-rated under LUT, or a composition dealer's bill of supply: the rate is kept for reporting, no tax
        const half = r2(taxable * g / 200);
        lines.push({ line_no: lines.length + 1, src: s, qty, serials: w.serials, taxable, cgst: intra ? half : 0, sgst: intra ? half : 0, igst: intra ? 0 : r2(taxable * g / 100), cess: s.cess_amt ? r2(s.cess_amt * qty / s.qty) : 0, itc: s.itc || 'eligible', rcm: !!s.rcm });
      }
      const sum = (k: string) => r2(lines.reduce((a, l) => a + l[k], 0));
      const t = { taxable: sum('taxable'), cgst: sum('cgst'), sgst: sum('sgst'), igst: sum('igst'), cess: sum('cess') };
      // Blocked credit (section 17(5)) went into cost on the bill; it comes back out of cost, not input tax.
      const blk: any = Object.fromEntries(['cgst', 'sgst', 'igst', 'cess'].map(k => [k, r2(lines.filter(l => l.itc === 'blocked').reduce((a, l) => a + l[k], 0))]));
      const blkTax = r2(blk.cgst + blk.sgst + blk.igst + blk.cess);
      // Reverse charge tax was never on the supplier's bill: it comes off the RCM payable, not the supplier.
      const rc: any = Object.fromEntries(['cgst', 'sgst', 'igst', 'cess'].map(k => [k, r2(lines.filter(l => l.rcm).reduce((a, l) => a + l[k], 0))]));
      const rcTax = r2(rc.cgst + rc.sgst + rc.igst + rc.cess);
      const exact = r2(t.taxable + t.cgst + t.sgst + t.igst + t.cess - rcTax), total = Math.round(exact), round = r2(total - exact);
      const sys = async (code: string) => (await cl.query('select id from ledger where company_id = $1 and system_code = $2', [c, code])).rows[0]?.id;
      // Reverse of the original: sales return debits sales and output tax, credits the customer.
      const side = (amt: number, debit: boolean) => debit ? { dr: amt } : { cr: amt };
      const main = (await cl.query(`select vl.ledger_id from voucher_line vl where vl.voucher_id = $1 and vl.ledger_id <> $2 order by vl.line_no limit 1 offset 0`, [o.id, o.party_ledger_id])).rows[0].ledger_id;
      // Against the original bill as far as it is still pending; the rest stays on account (refund or adjust later).
      const billName = S ? o.number : o.ref_no;
      const pend = (await pendingBills(cl, o.party_ledger_id)).find(p => p.bill_name === billName);
      const open = pend ? Math.abs(pend.pending) : 0;
      const party = (await cl.query('select is_bill_wise from ledger where id = $1', [o.party_ledger_id])).rows[0];
      const bills = !party.is_bill_wise ? [] : [...(Math.min(open, total) > 0 ? [{ ref_type: 'against', bill_name: billName, amount: r2(Math.min(open, total)) }] : []),
        ...(total - open > 0.004 ? [{ ref_type: 'on_account', bill_name: '', amount: r2(total - Math.min(open, total)) }] : [])];
      const acc: any[] = [{ ledger_id: o.party_ledger_id, ...side(total, !S), bills }, { ledger_id: main, ...side(r2(t.taxable + blkTax), S) }];
      for (const [k, out, inn] of [['cgst', 'cgst_out', 'cgst_in'], ['sgst', 'sgst_out', 'sgst_in'], ['igst', 'igst_out', 'igst_in'], ['cess', 'cess_out', 'cess_in']] as const)
        if (r2((t as any)[k] - blk[k])) acc.push({ ledger_id: await sys(S ? out : inn), ...side(r2((t as any)[k] - blk[k]), S) });
      for (const k of ['cgst', 'sgst', 'igst', 'cess']) if (rc[k]) acc.push({ ledger_id: await sys(k + '_rcm'), dr: rc[k] });
      if (round) acc.push({ ledger_id: await sys('round_off'), ...side(Math.abs(round), S ? round > 0 : round < 0) });
      const vt = await voucherType(cl, c, S ? 'creditnote' : 'debitnote');
      const v = await saveVoucher(cl, req, c, vt, { date: b.date, branch_id: o.branch_id, ref_no: S ? o.number : o.ref_no, narration: str(b.reason, 300) || `${S ? 'Sales' : 'Purchase'} return against ${o.number}`, status: 'posted', lines: acc }, null);
      const doc = { ...o.doc, charges: undefined, blocked_itc: undefined, rcm: rcTax ? { ...rc, total: rcTax } : undefined, kind: S ? 'credit_note' : 'debit_note', against: { id: o.id, number: o.number, ref_no: o.ref_no, date: o.date }, reason: str(b.reason, 300) || null, totals: { ...t, exact, round, total }, words: inWords(total) };
      await cl.query('update voucher set place_of_supply = $2, doc = $3, party_ledger_id = $4 where id = $1', [v.id, o.doc.pos, JSON.stringify(doc), o.party_ledger_id]);
      for (const l of lines) {
        const s = l.src;
        // keep the original line number so returned quantities can be tracked per line
        await cl.query(`insert into voucher_item (voucher_id, line_no, item_id, description, hsn, godown_id, qty, uqc, factor, rate, discount_pct, taxable, gst_rate, cgst, sgst, igst, cess, itc, rcm)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`, [v.id, s.line_no, s.item_id, s.description, s.hsn, s.godown_id, l.qty, s.uqc, s.factor, s.rate, s.disc, l.taxable, s.gst, l.cgst, l.sgst, l.igst, l.cess, l.itc, l.rcm]);
        if (s.godown_id && !s.is_service && l.serials) {
          // Only serials that went out (or came in) on the original invoice or bill can come back against it.
          const onIt = new Set((await cl.query(`select se.serial_no from serial_move sm join serial se on se.id = sm.serial_id join stock_move m on m.id = sm.stock_move_id
            where (m.voucher_id = $1 and m.line_no = $2) or (m.trade_doc_id = $3 and m.line_no = $4)`, [o.id, s.line_no, s.from_doc_id, s.from_line_no])).rows.map((x: any) => x.serial_no));
          for (const no of serialList(l.serials)) if (!onIt.has(no)) throw new Bad(`${s.item} serial ${no} is not on ${o.number}`);
        }
        if (s.godown_id && !s.is_service) {
          // Batch items go back to (or out of) the batches the original line moved, in that order.
          const orig = s.is_kit ? [] : (await cl.query(`select m.batch_id, abs(sum(m.qty))::float q from stock_move m join batch bt on bt.id = m.batch_id where ((m.voucher_id = $1 and m.line_no = $2) or (m.trade_doc_id = $3 and m.line_no = $4)) group by m.batch_id, bt.expiry_date, bt.batch_no order by bt.expiry_date nulls last, bt.batch_no`,
            [o.id, s.line_no, s.from_doc_id, s.from_line_no])).rows;
          let left = r3(l.qty * s.factor);
          const parts = orig.length ? orig.map((x: any) => { const t = Math.min(left, x.q); left = r3(left - t); return { batch_id: x.batch_id, qty: t }; }).filter((x: any) => x.qty > 0) : [{ batch_id: null, qty: left }];
          if (orig.length && left > 0.0005) parts[parts.length - 1].qty = r3(parts[parts.length - 1].qty + left);
          for (const p of parts) await moveStock(cl, { company_id: c, voucher_id: v.id, line_no: s.line_no, item_id: s.item_id, godown_id: s.godown_id, date: b.date,
            qty: S ? p.qty : -p.qty, value: null, kind: S ? 'sales_return' : 'purchase_return', batch_id: p.batch_id, serials: parts.length === 1 ? l.serials : undefined });
        }
      }
      if (!S) await checkNegative(cl, c, lines.filter(l => l.src.godown_id && !l.src.is_service).map(l => ({ item_id: l.src.item_id, godown_id: l.src.godown_id })), b.date);
      await audit(cl, req, 'voucher', v.id, 'insert', null, { return_of: o.number, total });
      await cl.query('commit');
      return { id: v.id, number: v.number, total, against: o.number };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
}
