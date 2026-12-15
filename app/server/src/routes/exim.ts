// EXM-01..04 Exports and imports: LUT and shipping bills with packing list (EXM-01), export incentives RoDTEP and duty drawback (EXM-02),
// export proceeds and import payments tracking for EDPMS / IDPMS with IRM and BRC (EXM-03), Advance Authorisation and EPCG licences (EXM-04).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const addMonths = (d: string, n: number) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(dd, last)).padStart(2, '0')}`; };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
/** Financial year label of a date: '2026-27'. */
export const fyOf = (d: string) => { const y = +d.slice(0, 4) - (d.slice(5) < '04-01' ? 1 : 0); return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
/** Export proceeds must come in within 9 months of the shipping bill date (FEMA export regulations). Imports are paid within 6 months. */
export const REALISE_MONTHS = 9, IMPORT_PAY_MONTHS = 6;
/** Status of a shipping bill's proceeds: realised in foreign currency against the invoice value. */
export function realisation(fob_fc: number, invoice_fc: number, realised: { amount_fc: number }[], realise_by: string, on: string) {
  const got = r2(realised.reduce((a, x) => a + (+x.amount_fc || 0), 0)), due = r2(Math.max(invoice_fc, fob_fc));
  const pending = r2(Math.max(0, due - got)), left = days(on, realise_by);
  return { realised_fc: got, pending_fc: pending, days_left: left, state: pending <= 0.005 ? 'realised' : left < 0 ? 'overdue' : left <= 30 ? 'due_soon' : 'open' };
}

export function registerExim(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  const ledgerFor = async (c: string, code: string, name: string, group: string) => (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id
    ?? (await db.query(`select id from ledger where company_id = $1 and lower(name) = lower($2)`, [c, name])).rows[0]?.id
    ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, $2, $3 from account_group where company_id = $1 and code = $4 returning id`, [c, code, name, group])).rows[0].id;
  const bankOf = async (c: string, id: any) => { const g = id && (await db.query(`select g.code from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!g || !['bank', 'cash', 'bod'].includes(g.code)) throw new Bad('Choose the bank account'); return id as string; };

  // ---------- EXM-01 LUT ----------
  const luts = async (c: string) => (await db.query(`select id, fy, arn, to_char(filed_on,'YYYY-MM-DD') filed_on, to_char(valid_from,'YYYY-MM-DD') valid_from, to_char(valid_to,'YYYY-MM-DD') valid_to from exim_lut where company_id = $1 order by fy desc`, [c])).rows;
  app.get('/api/exim/lut', h(async (req) => { const c = companyOf(req); const on = todayIst(); const rows = await luts(c);
    return { luts: rows, current: rows.find((r: any) => r.valid_from <= on && r.valid_to >= on) ?? null, fy: fyOf(on) }; }));
  app.post('/api/exim/lut', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const arn = str(b.arn); if (!arn || arn.length < 10) throw new Bad('Give the ARN the GST portal gave for the LUT');
    if (!isDate(b.filed_on)) throw new Bad('Give the date the LUT was filed'); const fy = /^\d{4}-\d{2}$/.test(b.fy || '') ? b.fy : fyOf(b.filed_on);
    const y = +fy.slice(0, 4), from = isDate(b.valid_from) ? b.valid_from : `${y}-04-01`, to = isDate(b.valid_to) ? b.valid_to : `${y + 1}-03-31`;
    if (to < from) throw new Bad('The LUT ends before it starts');
    const r = (await db.query(`insert into exim_lut (company_id, fy, arn, filed_on, valid_from, valid_to) values ($1,$2,$3,$4,$5,$6)
      on conflict (company_id, fy) do update set arn = excluded.arn, filed_on = excluded.filed_on, valid_from = excluded.valid_from, valid_to = excluded.valid_to returning id`, [c, fy, arn, b.filed_on, from, to])).rows[0];
    await audit(db, req, 'exim_lut', r.id, 'insert', null, { fy, arn }); return { id: r.id, fy }; }));

  // ---------- EXM-01 export invoices and shipping bills ----------
  const exportsOf = async (c: string, where = '', args: any[] = []) => (await db.query(`select v.id voucher_id, v.number, to_char(v.date,'YYYY-MM-DD') date, l.name party,
      v.doc->'supplier' exporter, v.doc->'party' buyer, l.contact buyer_contact, (select iec from company where id = v.company_id) iec, (select address from company where id = v.company_id) co_address, v.doc->'fx' fx, (v.doc->>'lut')::boolean lut,
      (v.doc->'totals'->>'total')::float total, s.id, s.sb_no, to_char(s.sb_date,'YYYY-MM-DD') sb_date, s.port_code, to_char(s.leo_date,'YYYY-MM-DD') leo_date, s.currency, s.fob_fc::float fob_fc, s.exch_rate::float exch_rate,
      s.fob_inr::float fob_inr, s.packages, s.origin, s.scheme, s.rodtep_pct::float rodtep_pct, s.drawback_pct::float drawback_pct, s.rodtep_amount::float rodtep_amount, s.drawback_amount::float drawback_amount,
      case when iv.status = 'posted' then s.incentive_voucher_id end incentive_voucher_id,
      (s.rodtep_received - coalesce((select sum((x->>'amount')::numeric) from jsonb_array_elements(s.incentive_receipts) x where x->>'kind' = 'rodtep'), 0)
        + coalesce((select sum((x->>'amount')::numeric) from jsonb_array_elements(s.incentive_receipts) x join voucher rv on rv.id = (x->>'voucher_id')::uuid where x->>'kind' = 'rodtep' and rv.status = 'posted'), 0))::float rodtep_received,
      (s.drawback_received - coalesce((select sum((x->>'amount')::numeric) from jsonb_array_elements(s.incentive_receipts) x where x->>'kind' = 'drawback'), 0)
        + coalesce((select sum((x->>'amount')::numeric) from jsonb_array_elements(s.incentive_receipts) x join voucher rv on rv.id = (x->>'voucher_id')::uuid where x->>'kind' = 'drawback' and rv.status = 'posted'), 0))::float drawback_received, s.licence_id, to_char(s.realise_by,'YYYY-MM-DD') realise_by, s.realised, s.edpms_status
    from voucher v join ledger l on l.id = v.party_ledger_id left join shipping_bill s on s.voucher_id = v.id left join voucher iv on iv.id = s.incentive_voucher_id
    where v.company_id = $1 and v.status = 'posted' and v.doc->>'kind' = 'export_invoice' ${where} order by v.date desc, v.number desc`, [c, ...args])).rows.map((r: any) => {
      const inv_fc = +(r.fx?.total ?? 0); const out: any = { ...r, invoice_fc: inv_fc, invoice_inr: +(r.fx?.inr ?? r.total), currency: r.currency ?? r.fx?.currency ?? 'INR' };
      if (r.id) Object.assign(out, realisation(r.fob_fc, inv_fc, r.realised, r.realise_by, todayIst()));
      return out; });
  app.get('/api/exim/exports', h(async (req) => exportsOf(companyOf(req))));
  const sbOf = async (c: string, id: string) => { const r = (await exportsOf(c, 'and s.id = $2', [id]).catch(() => []))[0]; if (!r) throw new Bad('No shipping bill like that', 404); return r; };
  const cleanPackages = (p: any) => (Array.isArray(p) ? p : []).filter((x: any) => x && (x.description || x.marks)).map((x: any) => ({ marks: str(x.marks) || '', description: str(x.description) || '',
    qty: +x.qty || 0, net_kg: +x.net_kg || 0, gross_kg: +x.gross_kg || 0, size: str(x.size) || '' }));
  app.post('/api/exim/shipping-bills', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const inv = (await exportsOf(c, 'and v.id = $2', [b.voucher_id]).catch(() => []))[0]; if (!inv) throw new Bad('Choose a posted export invoice');
    const sb_no = str(b.sb_no), port = str(b.port_code)?.toUpperCase(); if (!sb_no) throw new Bad('Give the shipping bill number'); if (!port || !/^[A-Z0-9]{6}$/.test(port)) throw new Bad('Give the 6-character port code, like INNSA1');
    if (!isDate(b.sb_date)) throw new Bad('Give the shipping bill date'); if (b.sb_date < inv.date) throw new Bad('The shipping bill is dated before the invoice');
    const leo = isDate(b.leo_date) ? b.leo_date : null; if (leo && leo < b.sb_date) throw new Bad('The let export order is dated before the shipping bill');
    const fob_fc = r2(b.fob_fc != null && b.fob_fc !== '' ? +b.fob_fc : inv.invoice_fc || inv.invoice_inr); const rate = +(b.exch_rate || inv.fx?.rate || 1);
    if (!(fob_fc > 0)) throw new Bad('Give the FOB value'); if (!(rate > 0)) throw new Bad('Give the exchange rate notified by customs');
    const scheme = ['none', 'rodtep', 'drawback', 'both'].includes(b.scheme) ? b.scheme : 'none'; const fob_inr = r2(fob_fc * rate);
    const rp = ['rodtep', 'both'].includes(scheme) ? +b.rodtep_pct || 0 : 0, dp = ['drawback', 'both'].includes(scheme) ? +b.drawback_pct || 0 : 0;
    if (rp < 0 || rp > 10 || dp < 0 || dp > 30) throw new Bad('That incentive rate looks wrong: RoDTEP is up to 10% and drawback up to 30% of FOB');
    const licence = b.licence_id || null; if (licence && licence !== inv.licence_id && !(await db.query(`select 1 from exim_licence where id = $1 and company_id = $2 and status = 'open'`, [licence, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose an open licence');
    const vals = [str(b.sb_no), b.sb_date, port, leo, inv.currency, fob_fc, rate, fob_inr, JSON.stringify(cleanPackages(b.packages)), str(b.origin) || null, scheme, rp, dp, r2(fob_inr * rp / 100), r2(fob_inr * dp / 100), licence, inv.id && inv.edpms_status === 'extension' ? inv.realise_by : addMonths(b.sb_date, REALISE_MONTHS)];
    let id: string;
    if (inv.id) { if (inv.incentive_voucher_id && (r2(fob_inr * rp / 100) !== inv.rodtep_amount || r2(fob_inr * dp / 100) !== inv.drawback_amount)) throw new Bad('The incentive is already booked: the FOB and rates cannot change now');
      await db.query(`update shipping_bill set sb_no=$2, sb_date=$3, port_code=$4, leo_date=$5, currency=$6, fob_fc=$7, exch_rate=$8, fob_inr=$9, packages=$10, origin=$11, scheme=$12, rodtep_pct=$13, drawback_pct=$14, rodtep_amount=$15, drawback_amount=$16, licence_id=$17, realise_by=$18 where id = $1`, [inv.id, ...vals])
        .catch(e => { if (e.code === '23505') throw new Bad('That shipping bill number is already used at this port', 409); throw e; }); id = inv.id; }
    else id = (await db.query(`insert into shipping_bill (company_id, voucher_id, sb_no, sb_date, port_code, leo_date, currency, fob_fc, exch_rate, fob_inr, packages, origin, scheme, rodtep_pct, drawback_pct, rodtep_amount, drawback_amount, licence_id, realise_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning id`, [c, inv.voucher_id, ...vals])
      .catch(e => { if (e.code === '23505') throw new Bad('That shipping bill number is already used at this port', 409); throw e; })).rows[0].id;
    await audit(db, req, 'shipping_bill', id, inv.id ? 'update' : 'insert', null, { sb_no, invoice: inv.number, fob_inr, scheme }); return { id, fob_inr, realise_by: vals[16] }; }));
  // A shipping bill entered on the wrong invoice can be taken off while nothing hangs on it (needed before the invoice can be cancelled).
  app.delete('/api/exim/shipping-bills/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const s = await sbOf(c, req.params.id);
    if (s.incentive_voucher_id) throw new Bad(`The incentive on this shipping bill is booked; cancel that journal first`, 409);
    if (s.realised.length) throw new Bad('Money has come in against this shipping bill; it cannot be removed', 409);
    await db.query(`delete from shipping_bill where id = $1`, [s.id]); await audit(db, req, 'shipping_bill', s.id, 'delete', { sb_no: s.sb_no, port_code: s.port_code, invoice: s.number }, null); return { ok: true }; }));
  app.get('/api/exim/shipping-bills/:id', h(async (req) => sbOf(companyOf(req), req.params.id)));

  // ---------- EXM-02 incentives ----------
  const RECV = { rodtep: ['rodtep_recv', 'RoDTEP Receivable'], drawback: ['drawback_recv', 'Duty Drawback Receivable'] } as const;
  app.get('/api/exim/incentives', h(async (req) => { const c = companyOf(req); const rows = (await exportsOf(c, `and s.scheme <> 'none'`));
    const t = (k: string) => r2(rows.reduce((a: number, r: any) => a + (+r[k] || 0), 0));
    return { rows, totals: { rodtep: t('rodtep_amount'), drawback: t('drawback_amount'), rodtep_received: t('rodtep_received'), drawback_received: t('drawback_received'),
      to_book: r2(rows.filter((r: any) => !r.incentive_voucher_id).reduce((a: number, r: any) => a + r.rodtep_amount + r.drawback_amount, 0)) } }; }));
  // Book the incentive earned on a shipping bill: Dr RoDTEP / Drawback Receivable, Cr Export Incentives (income).
  app.post('/api/exim/shipping-bills/:id/accrue', h(async (req) => { mustEdit(req); const c = companyOf(req); const s = await sbOf(c, req.params.id);
    if (s.incentive_voucher_id) throw new Bad('The incentive for this shipping bill is already booked', 409); if (!(s.rodtep_amount + s.drawback_amount > 0)) throw new Bad('No incentive claimed on this shipping bill');
    const date = isDate(req.body?.date) ? req.body.date : s.leo_date || s.sb_date; const inc = await ledgerFor(c, 'export_incentive', 'Export Incentives', 'ii');
    const lines: any[] = []; if (s.rodtep_amount) lines.push({ ledger_id: await ledgerFor(c, ...RECV.rodtep, 'ca'), dr: s.rodtep_amount }); if (s.drawback_amount) lines.push({ ledger_id: await ledgerFor(c, ...RECV.drawback, 'ca'), dr: s.drawback_amount });
    lines.push({ ledger_id: inc, cr: r2(s.rodtep_amount + s.drawback_amount) });
    const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date, narration: `Export incentive on shipping bill ${s.sb_no} (${s.port_code}): ${s.rodtep_amount ? `RoDTEP ₹${s.rodtep_amount}` : ''}${s.rodtep_amount && s.drawback_amount ? ', ' : ''}${s.drawback_amount ? `drawback ₹${s.drawback_amount}` : ''}`, lines });
    await db.query(`update shipping_bill set incentive_voucher_id = $2 where id = $1`, [s.id, v.id]); await audit(db, req, 'shipping_bill', s.id, 'update', null, { incentive: r2(s.rodtep_amount + s.drawback_amount), voucher: v.number });
    return { voucher_id: v.id, number: v.number }; }));
  // Drawback paid into the bank, or RoDTEP scrip credited and used to pay customs duty.
  app.post('/api/exim/shipping-bills/:id/receive', h(async (req) => { mustEdit(req); const c = companyOf(req); const s = await sbOf(c, req.params.id); const b: any = req.body || {};
    if (!s.incentive_voucher_id) throw new Bad('Book the incentive first'); const kind = b.kind === 'drawback' ? 'drawback' : 'rodtep'; const amount = r2(+b.amount || 0);
    const left = r2(s[kind + '_amount'] - s[kind + '_received']); if (!(amount > 0)) throw new Bad('Give the amount'); if (amount > left + 0.005) throw new Bad(`Only ₹${left} is still due on this shipping bill`);
    const date = isDate(b.date) ? b.date : todayIst(); const recv = await ledgerFor(c, RECV[kind][0], RECV[kind][1], 'ca'); let v: any;
    if (kind === 'drawback') v = await call(req, 'POST', '/api/vouchers', { type: 'receipt', date, narration: `Duty drawback received on shipping bill ${s.sb_no}`, lines: [{ ledger_id: await bankOf(c, b.bank_ledger_id), dr: amount }, { ledger_id: recv, cr: amount }] });
    else v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date, narration: `RoDTEP scrip of shipping bill ${s.sb_no} used for customs duty${b.ref ? ' ' + str(b.ref) : ''}`, lines: [{ ledger_id: await ledgerFor(c, 'customs_payable', 'Customs Duty Payable', 'cl'), dr: amount }, { ledger_id: recv, cr: amount }] });
    await db.query(`update shipping_bill set ${kind}_received = ${kind}_received + $2, incentive_receipts = incentive_receipts || $3::jsonb where id = $1`, [s.id, amount, JSON.stringify([{ voucher_id: v.id, kind, amount }])]); await audit(db, req, 'shipping_bill', s.id, 'update', null, { [kind + '_received']: amount, voucher: v.number });
    return { voucher_id: v.id, number: v.number }; }));

  // ---------- EXM-03 export proceeds (EDPMS) and import payments (IDPMS) ----------
  app.post('/api/exim/shipping-bills/:id/realise', h(async (req) => { mustEdit(req); const c = companyOf(req); const s = await sbOf(c, req.params.id); const b: any = req.body || {};
    const amount_fc = r2(+b.amount_fc || 0); if (!(amount_fc > 0)) throw new Bad('Give the amount received in ' + s.currency); if (!isDate(b.date)) throw new Bad('Give the date the money came in');
    if (amount_fc > s.pending_fc + 0.005) throw new Bad(`Only ${s.currency} ${s.pending_fc} is still to come on this shipping bill`);
    const irm = str(b.irm); if (!irm) throw new Bad('Give the inward remittance (IRM) number from the bank');
    if (s.realised.some((x: any) => String(x.irm).toLowerCase() === irm.toLowerCase())) throw new Bad(`Remittance ${irm} is already entered on this shipping bill`, 409);
    const entry = { date: b.date, amount_fc, inr: b.inr ? r2(+b.inr) : null, irm, brc: str(b.brc) || null };
    const realised = [...s.realised, entry]; const st = realisation(s.fob_fc, s.invoice_fc, realised, s.realise_by, todayIst());
    await db.query(`update shipping_bill set realised = $2, edpms_status = $3 where id = $1`, [s.id, JSON.stringify(realised), st.state === 'realised' ? 'closed' : s.edpms_status === 'closed' ? 'open' : s.edpms_status]);
    await audit(db, req, 'shipping_bill', s.id, 'update', null, { realised_fc: amount_fc, irm }); return st; }));
  app.post('/api/exim/shipping-bills/:id/edpms', h(async (req) => { mustEdit(req); const c = companyOf(req); const s = await sbOf(c, req.params.id); const st = String(req.body?.status || '');
    if (!['open', 'extension', 'written_off'].includes(st)) throw new Bad('Choose open, extension or written off'); const until = isDate(req.body?.realise_by) ? req.body.realise_by : null;
    if (st === 'extension' && !until) throw new Bad('Give the extended date the bank allowed');
    await db.query(`update shipping_bill set edpms_status = $2, realise_by = coalesce($3, realise_by) where id = $1`, [s.id, st, until]); await audit(db, req, 'shipping_bill', s.id, 'update', { edpms_status: s.edpms_status }, { edpms_status: st, realise_by: until });
    return { ok: true }; }));
  const imports = async (c: string, one?: string) => (await db.query(`select b.id, b.be_no, to_char(b.be_date,'YYYY-MM-DD') be_date, b.port_code, l.name supplier, b.assessable::float assessable, (b.bcd + b.sws)::float duty,
      s.currency, s.invoice_fc::float invoice_fc, to_char(s.pay_by,'YYYY-MM-DD') pay_by, s.idpms_status, s.licence_id,
      coalesce((select json_agg(json_build_object('id', p.id, 'date', to_char(p.paid_on,'YYYY-MM-DD'), 'amount_fc', p.amount_fc::float, 'inr', p.inr::float, 'ref', p.ref) order by p.paid_on) from import_payment p where p.bill_of_entry_id = b.id), '[]') payments
    from bill_of_entry b left join ledger l on l.id = b.supplier_id left join import_settlement s on s.bill_of_entry_id = b.id
    where b.company_id = $1 and b.status = 'posted' ${one ? 'and b.id = $2' : ''} order by b.be_date desc`, one ? [c, one] : [c])).rows.map((r: any) => {
      const paid = r2(r.payments.reduce((a: number, p: any) => a + p.amount_fc, 0)), due = r.invoice_fc ?? 0, left = r.pay_by ? days(todayIst(), r.pay_by) : null;
      return { ...r, paid_fc: paid, pending_fc: r2(Math.max(0, due - paid)), days_left: left,
        state: !r.invoice_fc ? 'not_set' : paid >= due - 0.005 ? 'paid' : left! < 0 ? 'overdue' : left! <= 30 ? 'due_soon' : 'open' }; });
  app.get('/api/exim/imports', h(async (req) => imports(companyOf(req))));
  app.put('/api/exim/imports/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const be = (await imports(c, req.params.id).catch(() => []))[0]; if (!be) throw new Bad('No bill of entry like that', 404);
    const b: any = req.body || {}; const cur = (str(b.currency) || 'USD').toUpperCase(); const inv = r2(+b.invoice_fc || 0); if (!/^[A-Z]{3}$/.test(cur)) throw new Bad('Give the currency code, like USD');
    if (!(inv > 0)) throw new Bad('Give the supplier invoice value in ' + cur); const licence = b.licence_id || null;
    if (licence && !(await db.query(`select 1 from exim_licence where id = $1 and company_id = $2`, [licence, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('No licence like that');
    if (be.payments.length && be.currency && cur !== be.currency) throw new Bad(`Payments are entered in ${be.currency}; the currency cannot change now`);
    if (inv < be.paid_fc - 0.005) throw new Bad(`${be.currency} ${be.paid_fc} is already paid; the invoice value cannot be less`);
    const pay_by = isDate(b.pay_by) ? b.pay_by : addMonths(be.be_date, IMPORT_PAY_MONTHS);
    await db.query(`insert into import_settlement (bill_of_entry_id, company_id, currency, invoice_fc, pay_by, licence_id) values ($1,$2,$3,$4,$5,$6)
      on conflict (bill_of_entry_id) do update set currency = excluded.currency, invoice_fc = excluded.invoice_fc, pay_by = excluded.pay_by, licence_id = excluded.licence_id`, [be.id, c, cur, inv, pay_by, licence]);
    await audit(db, req, 'import_settlement', be.id, be.invoice_fc ? 'update' : 'insert', null, { be_no: be.be_no, invoice_fc: inv, currency: cur }); return { ok: true, pay_by }; }));
  app.post('/api/exim/imports/:id/payments', h(async (req) => { mustEdit(req); const c = companyOf(req); const be = (await imports(c, req.params.id).catch(() => []))[0]; if (!be) throw new Bad('No bill of entry like that', 404);
    if (!be.invoice_fc) throw new Bad('Give the supplier invoice value first'); const b: any = req.body || {}; const amt = r2(+b.amount_fc || 0);
    if (!(amt > 0)) throw new Bad('Give the amount paid'); if (!isDate(b.date)) throw new Bad('Give the date paid'); if (amt > be.pending_fc + 0.005) throw new Bad(`Only ${be.currency} ${be.pending_fc} is still to pay on this bill of entry`);
    const id = (await db.query(`insert into import_payment (company_id, bill_of_entry_id, paid_on, currency, amount_fc, inr, ref) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, be.id, b.date, be.currency, amt, b.inr ? r2(+b.inr) : null, str(b.ref) || null])).rows[0].id;
    const closed = be.paid_fc + amt >= be.invoice_fc - 0.005; if (closed) await db.query(`update import_settlement set idpms_status = 'closed' where bill_of_entry_id = $1`, [be.id]);
    await audit(db, req, 'import_payment', id, 'insert', null, { be_no: be.be_no, amount_fc: amt }); return { id, closed }; }));

  // ---------- EXM-04 Advance Authorisation and EPCG ----------
  const licences = async (c: string, one?: string) => (await db.query(`select x.id, x.kind, x.number, to_char(x.issued_on,'YYYY-MM-DD') issued_on, to_char(x.import_until,'YYYY-MM-DD') import_until, to_char(x.obligation_until,'YYYY-MM-DD') obligation_until,
      x.duty_saved::float duty_saved, x.obligation::float obligation, x.imports, x.status, to_char(x.closed_on,'YYYY-MM-DD') closed_on, x.note,
      coalesce((select json_agg(json_build_object('id', s.id, 'sb_no', s.sb_no, 'sb_date', to_char(s.sb_date,'YYYY-MM-DD'), 'fob_inr', s.fob_inr::float) order by s.sb_date) from shipping_bill s where s.licence_id = x.id), '[]') exports
    from exim_licence x where x.company_id = $1 ${one ? 'and x.id = $2' : ''} order by x.status, x.obligation_until`, one ? [c, one] : [c])).rows.map((r: any) => {
      const done = r2(r.exports.reduce((a: number, s: any) => a + s.fob_inr, 0)), left = days(todayIst(), r.obligation_until);
      const saved = r.kind === 'advance' ? r2(r.imports.reduce((a: number, i: any) => a + (+i.duty_saved || 0), 0)) || r.duty_saved : r.duty_saved;
      return { ...r, duty_saved: saved, fulfilled: done, fulfilled_pct: r.obligation ? Math.min(100, Math.round(done / r.obligation * 100)) : 100, shortfall: r2(Math.max(0, r.obligation - done)), days_left: left,
        state: r.status !== 'open' ? r.status : done >= r.obligation ? 'met' : left < 0 ? 'overdue' : left <= 90 ? 'due_soon' : 'open' }; });
  const licOf = async (c: string, id: string) => { const r = (await licences(c, id).catch(() => []))[0]; if (!r) throw new Bad('No licence like that', 404); return r; };
  app.get('/api/exim/licences', h(async (req) => licences(companyOf(req))));
  app.post('/api/exim/licences', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const kind = b.kind === 'epcg' ? 'epcg' : 'advance', number = str(b.number); if (!number) throw new Bad('Give the authorisation number'); if (!isDate(b.issued_on)) throw new Bad('Give the date of issue');
    const duty = r2(+b.duty_saved || 0); if (duty < 0) throw new Bad('The duty saved cannot be negative');
    // EPCG: export obligation is 6 times the duty saved, within 6 years. Advance Authorisation: exports of the value on the licence within 18 months.
    const obligation = r2(b.obligation != null && b.obligation !== '' ? +b.obligation : kind === 'epcg' ? duty * 6 : 0); if (!(obligation > 0)) throw new Bad('Give the export obligation value');
    const until = isDate(b.obligation_until) ? b.obligation_until : addMonths(b.issued_on, kind === 'epcg' ? 72 : 18);
    const imp = isDate(b.import_until) ? b.import_until : addMonths(b.issued_on, kind === 'epcg' ? 24 : 12);
    if (until < b.issued_on || imp < b.issued_on) throw new Bad('The import and export obligation dates must be after the date of issue');
    const r = (await db.query(`insert into exim_licence (company_id, kind, number, issued_on, import_until, obligation_until, duty_saved, obligation, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [c, kind, number, b.issued_on, imp, until, duty, obligation, str(b.note) || null]).catch(e => { if (e.code === '23505') throw new Bad('That licence is already entered', 409); throw e; })).rows[0];
    await audit(db, req, 'exim_licence', r.id, 'insert', null, { kind, number, obligation }); return { id: r.id, obligation, obligation_until: until }; }));
  app.post('/api/exim/licences/:id/imports', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = await licOf(c, req.params.id); const b: any = req.body || {};
    if (x.status !== 'open') throw new Bad('This licence is closed'); if (!isDate(b.date)) throw new Bad('Give the import date'); if (x.import_until && b.date > x.import_until) throw new Bad('The import period of this licence is over'); if (b.date < x.issued_on) throw new Bad('The import is dated before the licence was issued');
    const row = { date: b.date, be_no: str(b.be_no) || '', item: str(b.item) || '', qty: +b.qty || 0, value: r2(+b.value || 0), duty_saved: r2(+b.duty_saved || 0) };
    if (!row.item || !(row.value > 0)) throw new Bad('Give the item and its value'); if (row.duty_saved < 0 || row.qty < 0) throw new Bad('The quantity and duty saved cannot be negative');
    await db.query(`update exim_licence set imports = imports || $2::jsonb, duty_saved = case when kind = 'epcg' then duty_saved else duty_saved + $3 end where id = $1`, [x.id, JSON.stringify([row]), row.duty_saved]);
    await audit(db, req, 'exim_licence', x.id, 'update', null, { import: row.item, value: row.value }); return { ok: true }; }));
  app.post('/api/exim/licences/:id/close', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = await licOf(c, req.params.id); const st = req.body?.status === 'lapsed' ? 'lapsed' : 'redeemed';
    if (x.status !== 'open') throw new Bad('This licence is already closed'); if (st === 'redeemed' && x.fulfilled < x.obligation - 0.5) throw new Bad(`The export obligation is not met yet: ₹${x.shortfall} still to export`);
    const date = isDate(req.body?.date) ? req.body.date : todayIst();
    await db.query(`update exim_licence set status = $2, closed_on = $3, note = coalesce($4, note) where id = $1`, [x.id, st, date, str(req.body?.note) || null]);
    await audit(db, req, 'exim_licence', x.id, 'update', { status: 'open' }, { status: st }); return { ok: true }; }));

  app.get('/api/exim/summary', h(async (req) => { const c = companyOf(req); const [ex, im, lic] = await Promise.all([exportsOf(c), imports(c), licences(c)]); const on = todayIst();
    const lut = (await luts(c)).find((r: any) => r.valid_from <= on && r.valid_to >= on) ?? null;
    return { lut, no_sb: ex.filter((r: any) => !r.id).length, proceeds_due: ex.filter((r: any) => r.id && r.state !== 'realised').length, proceeds_overdue: ex.filter((r: any) => r.state === 'overdue').length,
      imports_overdue: im.filter((r: any) => r.state === 'overdue').length, licences_open: lic.filter((r: any) => r.status === 'open').length, licences_due: lic.filter((r: any) => ['due_soon', 'overdue'].includes(r.state)).length }; }));
}
