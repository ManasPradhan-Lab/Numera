// PUR-05 Import bill of entry. Goods imported: the overseas supplier's bill carries no GST; customs charges Basic Customs
// Duty (BCD) on the assessable value, Social Welfare Surcharge (SWS, 10% of BCD unless exempt), and IGST (and any
// compensation cess) on assessable value + BCD + SWS. The bill of entry posts a journal: Dr Customs Duty (Purchase
// Accounts) for BCD + SWS, Dr Input IGST / Input Cess (credit, shown in GSTR-3B 4(A)(1) Import of goods), Cr the bank it
// was paid from or Customs Duty Payable. The duty is also added to the stock value of the supplier's bill (landed cost).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { sysLedger } from './gst.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const RATES = [0, 0.1, 0.25, 1, 1.5, 3, 5, 12, 18, 28, 40];

/** Duty and tax for each line of a bill of entry. */
export function computeBoe(raw: any[]) {
  const lines = (Array.isArray(raw) ? raw : []).filter(l => l && Number(l.assessable) > 0).map((l: any) => {
    const assessable = r2(Number(l.assessable)); const bcd_rate = Number(l.bcd_rate || 0); const igst_rate = Number(l.igst_rate || 0); const cess_rate = Number(l.cess_rate || 0);
    if (!(bcd_rate >= 0 && bcd_rate <= 150)) throw new Bad('Basic customs duty rate is from 0 to 150%');
    if (!RATES.includes(igst_rate)) throw new Bad(`IGST rate ${igst_rate}% is not a GST rate`);
    if (!(cess_rate >= 0 && cess_rate <= 300)) throw new Bad('Cess rate is not valid');
    const bcd = r2(assessable * bcd_rate / 100); const sws = l.sws_exempt ? 0 : r2(bcd * 0.1);
    const igst = r2((assessable + bcd + sws) * igst_rate / 100); const cess = r2((assessable + bcd + sws) * cess_rate / 100);
    const hsn = str(l.hsn, 8); if (hsn && !/^\d{4,8}$/.test(hsn)) throw new Bad('HSN has 4 to 8 digits');
    return { description: str(l.description, 120), hsn, assessable, bcd_rate, sws_exempt: !!l.sws_exempt, igst_rate, cess_rate, bcd, sws, igst, cess };
  });
  if (!lines.length) throw new Bad('Enter at least one line with its assessable value');
  const sum = (k: string) => r2(lines.reduce((a, l: any) => a + l[k], 0));
  const t = { assessable: sum('assessable'), bcd: sum('bcd'), sws: sum('sws'), igst: sum('igst'), cess: sum('cess') };
  return { lines, totals: { ...t, duty: r2(t.bcd + t.sws), payable: r2(t.bcd + t.sws + t.igst + t.cess) } };
}

/** IGST and cess paid on imports in a period (for GSTR-3B 4(A)(1)). */
export async function boeItc(db: pg.Pool | pg.PoolClient, c: string, from: string, to: string) {
  return (await db.query(`select coalesce(sum(b.igst), 0)::float igst, coalesce(sum(b.cess), 0)::float cess, count(*)::int n from bill_of_entry b join voucher v on v.id = b.voucher_id
    where b.company_id = $1 and b.status = 'posted' and v.status = 'posted' and b.be_date between $2 and $3`, [c, from, to])).rows[0];
}

export function registerBillOfEntry(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/bills-of-entry', h(async (req) => (await db.query(`select b.id, b.be_no, to_char(b.be_date,'YYYY-MM-DD') be_date, b.port_code, b.status, l.name supplier, p.number purchase, p.ref_no purchase_ref, v.number voucher,
      b.assessable::float, b.bcd::float, b.sws::float, b.igst::float, b.cess::float, b.lines
    from bill_of_entry b left join ledger l on l.id = b.supplier_id left join voucher p on p.id = b.purchase_id left join voucher v on v.id = b.voucher_id
    where b.company_id = $1 order by b.be_date desc, b.be_no desc`, [companyOf(req)])).rows));

  /** Overseas suppliers' bills not yet covered by a bill of entry. */
  app.get('/api/bills-of-entry/purchases', h(async (req) => (await db.query(`select v.id, v.number, v.ref_no, to_char(v.date,'YYYY-MM-DD') date, l.id supplier_id, l.name supplier, (v.doc->'totals'->>'taxable')::float taxable
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join ledger l on l.id = v.party_ledger_id
    where v.company_id = $1 and vt.base_type = 'purchase' and v.status = 'posted' and l.gst_treatment = 'overseas'
      and not exists (select 1 from bill_of_entry b where b.purchase_id = v.id and b.status = 'posted') order by v.date desc`, [companyOf(req)])).rows));

  app.post('/api/bills-of-entry/preview', h(async (req) => computeBoe(req.body?.lines)));

  app.post('/api/bills-of-entry', h(async (req) => {
    mustEdit(req, 'pur'); const c = companyOf(req); const b = req.body || {};
    const be_no = str(b.be_no, 20); if (!/^\d{6,8}$/.test(be_no)) throw new Bad('Bill of entry number has 6 to 8 digits');
    if (!isDate(b.be_date)) throw new Bad('Enter the bill of entry date');
    const port = str(b.port_code, 6).toUpperCase(); if (!/^[A-Z]{3}[A-Z0-9]{3}$/.test(port)) throw new Bad('Port code has 6 letters or digits, e.g. INNSA1');
    const r = computeBoe(b.lines);
    let purchase: any = null;
    if (b.purchase_id) {
      purchase = (await db.query(`select v.id, v.number, v.party_ledger_id, l.gst_treatment from voucher v join voucher_type vt on vt.id = v.voucher_type_id join ledger l on l.id = v.party_ledger_id
        where v.id = $1 and v.company_id = $2 and vt.base_type = 'purchase' and v.status = 'posted'`, [b.purchase_id, c])).rows[0];
      if (!purchase) throw new Bad('Choose a posted purchase bill');
      if (purchase.gst_treatment !== 'overseas') throw new Bad(`${purchase.number} is not from an overseas supplier`);
      if ((await db.query(`select 1 from bill_of_entry where purchase_id = $1 and status = 'posted'`, [purchase.id])).rowCount) throw new Bad(`${purchase.number} already has a bill of entry`, 409);
    }
    if ((await db.query(`select 1 from bill_of_entry where company_id = $1 and port_code = $2 and be_no = $3 and extract(year from be_date) = extract(year from $4::date) and status = 'posted'`, [c, port, be_no, b.be_date])).rowCount)
      throw new Bad(`Bill of entry ${be_no} at ${port} is already entered`, 409);
    let pay = b.pay_ledger_id ? (await db.query(`select l.id from ledger l where l.id = $1 and l.company_id = $2`, [b.pay_ledger_id, c])).rows[0]?.id : null;
    if (b.pay_ledger_id && !pay) throw new Bad('Choose the bank the duty was paid from');
    const call = async (url: string, payload: any) => { const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
      const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body; };
    const duty = r.totals.duty ? await sysLedger(db, c, 'customs_duty', 'Customs Duty on Imports', 'pur') : null;
    const igst = r.totals.igst ? await sysLedger(db, c, 'igst_in', 'Input IGST') : null;
    const cess = r.totals.cess ? await sysLedger(db, c, 'cess_in', 'Input Cess') : null;
    if (!pay) pay = await sysLedger(db, c, 'customs_payable', 'Customs Duty Payable', 'cl');
    const lines = [...(duty ? [{ ledger_id: duty, dr: r.totals.duty }] : []), ...(igst ? [{ ledger_id: igst, dr: r.totals.igst }] : []), ...(cess ? [{ ledger_id: cess, dr: r.totals.cess }] : []), { ledger_id: pay, cr: r.totals.payable }];
    const v = await call('/api/vouchers', { type: 'journal', date: b.be_date, ref_no: be_no, narration: `Bill of entry ${be_no} dated ${b.be_date.split('-').reverse().join('-')}, ${port}: BCD ${r.totals.bcd}, SWS ${r.totals.sws}, IGST ${r.totals.igst}${r.totals.cess ? ', cess ' + r.totals.cess : ''}${purchase ? ' on ' + purchase.number : ''}`, lines });
    let landed: any = null;
    try {
      if (purchase && r.totals.duty) landed = await call('/api/landed-costs', { date: b.be_date, amount: r.totals.duty, basis: 'value', bill_ids: [purchase.id], source_voucher_id: v.id, narration: `Customs duty, bill of entry ${be_no}` });
      const row = (await db.query(`insert into bill_of_entry (company_id, be_no, be_date, port_code, supplier_id, purchase_id, voucher_id, landed_id, lines, assessable, bcd, sws, igst, cess)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`, [c, be_no, b.be_date, port, purchase?.party_ledger_id || null, purchase?.id || null, v.id, landed?.id || null, JSON.stringify(r.lines),
        r.totals.assessable, r.totals.bcd, r.totals.sws, r.totals.igst, r.totals.cess])).rows[0];
      await audit(db, req, 'bill_of_entry', row.id, 'insert', null, { be_no, port, ...r.totals });
      return { id: row.id, voucher: v.number, ...r.totals };
    } catch (e) {   // undo the journal (and landed cost) if the rest fails
      if (landed?.id) await app.inject({ method: 'POST', url: `/api/landed-costs/${landed.id}/cancel`, payload: { reason: 'Bill of entry not saved' }, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
      await app.inject({ method: 'POST', url: `/api/vouchers/${v.id}/cancel`, payload: { reason: 'Bill of entry not saved' }, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
      throw e;
    }
  }));

  app.post('/api/bills-of-entry/:id/cancel', h(async (req) => {
    mustEdit(req, 'pur'); const c = companyOf(req); const reason = str(req.body?.reason, 300); if (!reason) throw new Bad('Give a reason for cancelling');
    const d = (await db.query(`select * from bill_of_entry where id = $1 and company_id = $2`, [req.params.id, c])).rows[0];
    if (!d) throw new Bad('No such bill of entry', 404); if (d.status === 'cancelled') throw new Bad('Already cancelled', 409);
    const paid = (await db.query(`select count(*)::int n from import_payment where bill_of_entry_id = $1`, [d.id])).rows[0].n;
    if (paid) throw new Bad(`Bill of entry ${d.be_no} has ${paid} import payment${paid > 1 ? 's' : ''} recorded for IDPMS; it cannot be cancelled`, 409);
    const go = async (url: string) => { const x = await app.inject({ method: 'POST', url, payload: { reason }, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
      if (x.statusCode !== 200 && !/Already cancelled|already cancelled/.test(x.body)) throw new Bad(JSON.parse(x.body || '{}').error || 'Could not cancel', x.statusCode); };
    if (d.landed_id) await go(`/api/landed-costs/${d.landed_id}/cancel`);
    if (d.voucher_id) await go(`/api/vouchers/${d.voucher_id}/cancel`);
    await db.query(`update bill_of_entry set status = 'cancelled' where id = $1`, [d.id]);
    await audit(db, req, 'bill_of_entry', d.id, 'cancel', { status: 'posted' }, { status: 'cancelled', reason }); return { ok: true };
  }));
}
