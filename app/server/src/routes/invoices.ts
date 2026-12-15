// SI01 Sales invoice and PI01 Purchase bill with items: GST split by place of supply, round off, posting to the books, stock movement.
import { sysLedger as gstSysLedger } from './gst.ts';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { shipToOf } from './flow.ts';
import { moveStock } from '../lib/stockmove.ts';
import { Bad, companyOf, mustEdit, audit, str, h } from './common.ts';
import { saveVoucher, voucherType, pendingBills } from './vouchers.ts';
import { approvalRule, requestApproval } from './approvals.ts';
import { salesmanOf } from './salesmen.ts';
import { checkNegative } from './stock.ts';
import { belowListCheck } from './prices.ts';
import { marginCheck, marginOf } from '../lib/margin.ts';
import { irnGuard } from './einvoice.ts';
import { ewbGuard } from './ewaybill.ts';
import { itemRate } from './items.ts';
import { inWords } from '../lib/words.ts';
import { checkLinks, creditCheck, revalueReceipt } from './orders.ts';
import { landedUsing } from './landed.ts';
import { setting } from './settings.ts';
import { tdsFor, recordTds, type TdsCalc } from './tds.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
type Kind = 'sales' | 'purchase';

/** Our GST registration for a branch (or the default one) and its state. */
export async function supplier(db: pg.Pool | pg.PoolClient, c: string, branchId: string | null, d: string) {
  const reg = branchId ? (await db.query(`select g.* from branch b join gst_registration g on g.id = b.gst_registration_id where b.id = $1`, [branchId])).rows[0] : null;
  const r = reg ?? (await db.query(`select * from gst_registration where company_id = $1 and valid_from <= $2 and (valid_to is null or valid_to >= $2) order by valid_from limit 1`, [c, d])).rows[0];
  const co = (await db.query('select name, legal_name, state_code, address, phone, email from company where id = $1', [c])).rows[0];
  return { gstin: r?.gstin ?? null, state: r?.state_code ?? co.state_code, regType: r?.reg_type ?? 'unregistered', name: r?.legal_name || co.legal_name || co.name, trade: co.name, address: co.address, phone: co.phone, email: co.email };
}
const sysLedger = (db: pg.Pool | pg.PoolClient, c: string, code: string, name: string, group = 'dt') => gstSysLedger(db, c, code, name, group);

/** Work out every line, the tax split and the accounting lines. Nothing is written here. */
export async function computeInvoice(db: pg.Pool | pg.PoolClient, c: string, kind: Kind, b: any) {
  if (!isDate(b?.date)) throw new Bad('Enter the invoice date');
  const party = (await db.query(`
    with recursive chain(gid, code, parent_id) as (select g.id, g.code, g.parent_id from ledger l join account_group g on g.id = l.group_id where l.id = $2 and l.company_id = $1
      union all select p.id, p.code, p.parent_id from chain ch join account_group p on p.id = ch.parent_id)
    select l.id, l.name, l.gstin, l.state_code, l.gst_treatment, l.credit_days, l.is_bill_wise, l.contact, nullif(l.currency,'INR') currency, l.tds_section, l.tcs_code, array_agg(ch.code) codes
    from ledger l, chain ch where l.id = $2 and l.company_id = $1 group by l.id`, [c, b?.party_id])).rows[0];
  if (!party) throw new Bad(kind === 'sales' ? 'Choose the customer' : 'Choose the supplier');
  const isCash = party.codes.includes('cash') || party.codes.includes('bank');
  if (!isCash && !party.codes.includes(kind === 'sales' ? 'sd' : 'sc') && !party.codes.includes(kind === 'sales' ? 'sc' : 'sd')) throw new Bad(`${party.name} is not a customer, supplier, cash or bank ledger`);
  // GAP-01: a sales invoice to a customer kept in a foreign currency. Rates and charges are entered in that currency; the books,
  // stock and GST returns get rupees at the invoice's exchange rate (Rule 34: the RBI reference / customs notified rate the user picks).
  let fxRate = 0; const cur: string | null = party.currency;
  if (cur) {
    if (kind !== 'sales') throw new Bad(`${party.name} is kept in ${cur}; bills in a foreign currency come later. Book the import by journal for now`);
    fxRate = Number(b?.fx_rate) || Number((await db.query('select fx_rate_on($1, $2, $3::date)::float r', [c, cur, b.date])).rows[0]?.r) || 0;
    if (!(fxRate > 0) || fxRate > 100000) throw new Bad(`Give the exchange rate: rupees for 1 ${cur} (Currencies and Rates, FX01)`);
  }
  const toInr = (n: number) => cur ? n * fxRate : n;
  // FLW-12 Our branch: its GST registration bills; on the purchase side it is also where the goods are to be delivered.
  const br = b?.branch_id ? (await db.query(`select b.id, b.name, b.address, b.state_code, g.gstin, s.name state_name from branch b left join gst_registration g on g.id = b.gst_registration_id
      left join state s on s.code = b.state_code where b.id::text = $1 and b.company_id = $2`, [String(b.branch_id), c])).rows[0] : null;
  if (b?.branch_id && !br) throw new Bad('Choose one of your branches');
  const us = await supplier(db, c, br?.id || null, b.date);
  // PRN-03: an export (overseas buyer) is a supply to place of supply 96 Foreign Country unless one is given.
  const abroad = kind === 'sales' && party.gst_treatment === 'overseas';
  const pos = str(b?.place_of_supply, 2) || (kind === 'sales' ? party.state_code || (abroad ? '96' : null) : us.state) || us.state;
  if (!(await db.query('select 1 from state where code = $1', [pos])).rowCount) throw new Bad('Choose the place of supply (state)');
  const theirState = kind === 'sales' ? pos : (party.state_code || pos);
  // PRN-03: supplies to an SEZ and exports are inter-State supplies (IGST Act s.7(5)), even inside our own state.
  const zeroRated = kind === 'sales' && ['sez', 'overseas'].includes(party.gst_treatment);
  const intra = zeroRated ? false : kind === 'sales' ? pos === us.state : theirState === us.state;
  const exportLut = kind === 'sales' && ['sez', 'overseas'].includes(party.gst_treatment) && !!b?.lut;
  // Suppliers under composition or not registered charge no GST on their bills.
  const partyNoTax = kind === 'purchase' && ['composition', 'unregistered', 'consumer'].includes(party.gst_treatment);
  // Composition dealer (section 10): sells on a bill of supply without tax, only within the state; pays GST on its purchases
  // like anyone else but takes no credit, so that tax is part of cost (treated as blocked below).
  const comp = us.regType === 'composition';
  if (comp && kind === 'sales' && !intra) throw new Bad('A composition dealer cannot make supplies to another state (section 10(2)(c)). Change the place of supply or opt out of composition');
  const noTax = (comp && kind === 'sales') || exportLut || us.regType === 'unregistered' || partyNoTax;
  const docKind = comp && kind === 'sales' ? 'bill_of_supply' : ['sez', 'overseas'].includes(party.gst_treatment) && kind === 'sales' ? 'export_invoice' : 'tax_invoice';
  if (kind === 'purchase' && !str(b?.ref_no, 40)) throw new Bad("Enter the supplier's bill number");

  const raw: any[] = Array.isArray(b?.lines) ? b.lines.filter((l: any) => l && l.item_id) : [];
  if (!raw.length) throw new Bad('Add at least one item');
  const godownDefault = (await db.query(`select id from godown where company_id = $1 and not is_wip and not is_rejected and job_ledger_id is null order by parent_id nulls first, name limit 1`, [c])).rows[0]?.id;
  const lines: any[] = [];
  for (const [i, l] of raw.entries()) {
    const it = (await db.query(`select i.id, i.name, i.hsn, i.uqc, i.is_service, i.itc_type, i.rcm from item i where i.id = $1 and i.company_id = $2 and i.is_active`, [l.item_id, c])).rows[0];
    if (!it) throw new Bad(`Line ${i + 1}: choose an item`);
    const qty = Number(l.qty), rate = Number(l.rate), disc = Number(l.discount_pct || 0);
    if (!(qty > 0)) throw new Bad(`Line ${i + 1}: enter the quantity of ${it.name}`);
    if (!(rate >= 0) || !Number.isFinite(rate)) throw new Bad(`Line ${i + 1}: enter the rate of ${it.name}`);
    if (!(disc >= 0 && disc <= 100)) throw new Bad(`Line ${i + 1}: discount is a percentage from 0 to 100`);
    const uqc = str(l.uqc, 3).toUpperCase() || it.uqc;
    const u = (await db.query('select factor::float f from item_unit where item_id = $1 and uqc = $2', [it.id, uqc])).rows[0];
    const factor = uqc === it.uqc ? 1 : u?.f; if (!factor) throw new Bad(`Line ${i + 1}: ${it.name} has no unit ${uqc}`);
    const tax = await itemRate(db, it.id, b.date);
    if (!tax) throw new Bad(`Line ${i + 1}: set the GST rate of ${it.name} (Items, IT01)`);
    // Reverse charge: the buyer pays the tax whoever the supplier is (registered or not); a registered buyer only.
    const rcm = kind === 'purchase' && !!it.rcm && us.regType !== 'unregistered';
    const gst = noTax && !rcm ? 0 : tax.gst, cessR = noTax && !rcm ? 0 : tax.cess || 0;
    const fxTaxable = cur ? r2(qty * rate * (1 - disc / 100)) : null;
    const taxable = r2(toInr(qty * rate * (1 - disc / 100)));
    const half = r2(taxable * gst / 200);
    const godown = it.is_service ? null : (l.godown_id || godownDefault);
    if (godown && l.godown_id && !(await db.query('select 1 from godown where id = $1 and company_id = $2', [godown, c])).rowCount) throw new Bad(`Line ${i + 1}: choose a godown of this company`);
    // Zero-rated under LUT: no tax charged, but the rate that would apply is kept (GSTR-1 reports exports and SEZ supplies by rate).
    lines.push({ line_no: i + 1, item: it, description: str(l.description, 200) || null, hsn: it.hsn, godown, qty: r3(qty), uqc, factor, rate: cur ? Math.round(rate * fxRate * 10000) / 10000 : rate, disc, taxable, ...(cur ? { fx_rate_each: rate, fx_taxable: fxTaxable } : {}), gst_rate: exportLut || (comp && kind === 'sales') ? tax.gst : gst,
      cgst: intra ? half : 0, sgst: intra ? half : 0, igst: intra ? 0 : r2(taxable * gst / 100), cess: r2(taxable * cessR / 100),
      // Section 17(5): no credit; the tax becomes part of the cost.
      itc: kind === 'purchase' && (comp || it.itc_type === 'blocked') ? 'blocked' : 'eligible', rcm });
  }
  // Freight, packing, insurance and similar charges on the same invoice: part of the value of supply (CGST Act s.15(2)(c)), taxed at the rate of the main goods unless given.
  const principal = lines.reduce((p: any, l: any) => !p || l.gst_rate > p.gst_rate ? l : p, null);
  const charges: any[] = [];
  for (const [i, x] of (Array.isArray(b?.charges) ? b.charges.filter((x: any) => x && (x.ledger_id || Number(x.amount))) : []).entries()) {
    const led = (await db.query(`select l.id, l.name, g.nature from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [x.ledger_id, c])).rows[0];
    if (!led) throw new Bad(`Charge ${i + 1}: choose the ledger (for example Freight ${kind === 'sales' ? 'Collected' : 'Inward'})`);
    if (!(kind === 'purchase' ? ['E'] : ['I', 'E']).includes(led.nature)) throw new Bad(kind === 'purchase' ? `${led.name} is not an expense ledger; charges on a bill go to one such as Freight Inward` : `${led.name} is not an income or expense ledger; charges go to one`);
    const amt = Number(x.amount); if (!(amt > 0) || !Number.isFinite(amt)) throw new Bad(`Charge ${i + 1}: enter the amount of ${led.name}`);
    const given = x.gst_rate === '' || x.gst_rate == null ? null : Number(x.gst_rate);
    if (given != null && !(given >= 0 && given <= 40)) throw new Bad(`${led.name}: GST rate must be from 0 to 40%`);
    const rate = noTax ? 0 : given ?? principal.gst_rate; const taxable = r2(toInr(amt)); const half = r2(taxable * rate / 200);
    charges.push({ ledger_id: led.id, name: led.name, taxable, ...(cur ? { fx_amount: r2(amt) } : {}), gst_rate: exportLut ? given ?? principal.gst_rate : rate, hsn: principal.hsn, cgst: intra ? half : 0, sgst: intra ? half : 0, igst: intra ? 0 : r2(taxable * rate / 100), cess: 0,
      to_stock: kind === 'purchase' && !!x.to_stock, by: x.by === 'qty' ? 'qty' : 'value' });
  }
  const S0 = kind === 'sales';
  const sum = (k: string) => r2([...lines, ...charges].reduce((a: number, l: any) => a + l[k], 0));
  const t = { taxable: sum('taxable'), cgst: sum('cgst'), sgst: sum('sgst'), igst: sum('igst'), cess: sum('cess') };
  const bl = (k: string) => r2(lines.filter((l: any) => l.itc === 'blocked').reduce((a: number, l: any) => a + l[k], 0) + (comp && !S0 ? charges.reduce((a: number, x: any) => a + x[k], 0) : 0));
  const blocked = { cgst: bl('cgst'), sgst: bl('sgst'), igst: bl('igst'), cess: bl('cess') }; const blockedTax = r2(blocked.cgst + blocked.sgst + blocked.igst + blocked.cess);
  const rc = (k: string) => r2(lines.filter((l: any) => l.rcm).reduce((a: number, l: any) => a + l[k], 0));
  const rcm = { cgst: rc('cgst'), sgst: rc('sgst'), igst: rc('igst'), cess: rc('cess') }; const rcmTax = r2(rcm.cgst + rcm.sgst + rcm.igst + rcm.cess);
  // The supplier's bill leaves out reverse-charge tax: the buyer pays it to the government.
  const exact = r2(t.taxable + t.cgst + t.sgst + t.igst + t.cess - rcmTax);
  const total = b?.no_round || cur ? exact : Math.round(exact), round = r2(total - exact);

  // Accounting lines. Sales: party Dr, income and output tax Cr. Purchase: purchase and input tax Dr, party Cr.
  const S = kind === 'sales';
  const main = b?.ledger_id || (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, S ? 'sales' : 'purchase'])).rows[0].id;
  const tl = async (code: string, name: string) => sysLedger(db, c, code, name);
  const side = (amt: number, debit: boolean) => debit ? { dr: amt } : { cr: amt };
  const due = isDate(b?.due_date) ? b.due_date : (party.credit_days ? addDays(b.date, party.credit_days) : null);
  // TDS on a supplier's bill (on the value before GST) or TCS on a sale (on the invoice value): the party pays or is paid the net.
  // tds / tcs on the request: a nature key to use, 'none' to leave it out, or nothing to use the party's nature.
  let tds: TdsCalc | null = null, tcs: TdsCalc | null = null;
  if (!isCash && !S && b?.tds !== 'none' && String(await setting(db, c, 'tds.on')) === 'true') {
    const nat = str(b?.tds, 30) || party.tds_section;
    if (nat) tds = await tdsFor(db, c, { kind: 'tds', party_id: party.id, nature: nat, amount: t.taxable, date: b.date, excludeVoucher: b?._old_id });
  }
  if (!isCash && S && !cur && b?.tcs !== 'none') {
    const nat = str(b?.tcs, 30) || party.tcs_code;
    if (nat) tcs = await tdsFor(db, c, { kind: 'tcs', party_id: party.id, nature: nat, amount: total, date: b.date, excludeVoucher: b?._old_id });
  }
  const net = r2(total - (tds?.tax || 0) + (tcs?.tax || 0));
  // Foreign currency: the customer owes the value of the goods and charges in its currency. IGST paid on an export (not under LUT)
  // is not charged to the buyer: it waits as a refund due from the government (IGST Act s.16(3)(b)).
  const fxTotal = cur ? r2(lines.reduce((a: number, l: any) => a + l.fx_taxable, 0) + charges.reduce((a: number, x: any) => a + x.fx_amount, 0)) : 0;
  const partyInr = cur ? r2(fxTotal * fxRate) : net;
  const fxTax = cur ? r2(t.cgst + t.sgst + t.igst + t.cess) : 0;
  const acc: any[] = [
    { ledger_id: party.id, ...side(partyInr, S), ...(cur ? { fx: { currency: cur, amount: fxTotal, rate: fxRate } } : {}),
      bills: party.is_bill_wise ? [{ ref_type: 'new', bill_name: S ? '' : str(b.ref_no, 40), due_date: due, amount: cur ? fxTotal : net }] : [] },
    ...(fxTax ? [{ ledger_id: await sysLedger(db, c, 'igst_refund', 'IGST Refund Due (Exports)', 'la'), dr: fxTax }] : []),
    { ledger_id: main, ...side(r2(t.taxable - charges.reduce((a, x) => a + x.taxable, 0) + blockedTax + (cur ? partyInr - r2(t.taxable) : 0)), !S) },
    ...charges.map(x => ({ ledger_id: x.ledger_id, ...side(x.taxable, !S) })),
  ];
  const cr = { cgst: r2(t.cgst - blocked.cgst), sgst: r2(t.sgst - blocked.sgst), igst: r2(t.igst - blocked.igst), cess: r2(t.cess - blocked.cess) };
  if (cr.cgst) acc.push({ ledger_id: await tl(S ? 'cgst_out' : 'cgst_in', S ? 'Output CGST' : 'Input CGST'), ...side(cr.cgst, !S) });
  if (cr.sgst) acc.push({ ledger_id: await tl(S ? 'sgst_out' : 'sgst_in', S ? 'Output SGST' : 'Input SGST'), ...side(cr.sgst, !S) });
  if (cr.igst) acc.push({ ledger_id: await tl(S ? 'igst_out' : 'igst_in', S ? 'Output IGST' : 'Input IGST'), ...side(cr.igst, !S) });
  if (cr.cess) acc.push({ ledger_id: await tl(S ? 'cess_out' : 'cess_in', S ? 'Output Cess' : 'Input Cess'), ...side(cr.cess, !S) });
  for (const [k, n] of [['cgst', 'CGST'], ['sgst', 'SGST'], ['igst', 'IGST'], ['cess', 'Cess']] as const) if ((rcm as any)[k]) acc.push({ ledger_id: await tl(k + '_rcm', n + ' Payable (RCM)'), cr: (rcm as any)[k] });
  if (round) acc.push({ ledger_id: (await db.query(`select id from ledger where company_id = $1 and system_code = 'round_off'`, [c])).rows[0].id, ...side(Math.abs(round), S ? round < 0 : round > 0) });
  if (tds?.tax) acc.push({ ledger_id: await sysLedger(db, c, 'tds_pay', 'TDS Payable'), cr: tds.tax });
  if (tcs?.tax) acc.push({ ledger_id: await sysLedger(db, c, 'tcs_pay', 'TCS Payable'), cr: tcs.tax });
  const doc = { kind: docKind, intra, pos, lut: exportLut, due_date: due, supplier: us, ...(cur ? { fx: { currency: cur, rate: fxRate, total: fxTotal, inr: partyInr, igst_refund: fxTax } } : {}),
    party: { name: party.name, gstin: party.gstin, state: party.state_code, treatment: party.gst_treatment, address: party.contact?.address || null, city: party.contact?.city || null, pin: party.contact?.pin || null, phone: party.contact?.phone || null, email: party.contact?.email || null },
    totals: { ...t, exact, round, total, ...(tds?.tax || tcs?.tax ? { net } : {}) }, ...(tds ? { tds } : {}), ...(tcs ? { tcs } : {}), ...(blockedTax ? { blocked_itc: { ...blocked, total: blockedTax } } : {}), ...(rcmTax ? { rcm: { ...rcm, total: rcmTax } } : {}), words: inWords(total), terms: str(b?.terms, 500) || null, ...(charges.length ? { charges } : {}) };
  // SAL-12: the salesman chosen, else the customer's (its own, or its beat's).
  if (kind === 'sales') {
    const sm = b.salesman_id === 'none' ? null : b.salesman_id ? (await db.query('select id, name from salesman where id::text = $1 and company_id = $2', [String(b.salesman_id), c])).rows[0]
      : (await db.query('select s.id, s.name from salesman s where s.id = $1', [await salesmanOf(db, c, party.id)])).rows[0];
    if (b.salesman_id && b.salesman_id !== 'none' && !sm) throw new Bad('Choose a salesman of this company');
    if (sm) (doc as any).salesman = { id: sm.id, name: sm.name };
  }
  // ACC-19: a cost centre or job on the invoice takes its income or expense lines (goods, services, charges, cost of blocked tax).
  if (b.cost_centre_id) {
    const cc = (await db.query(`select cc.id, cc.name from cost_centre cc where cc.id::text = $1 and cc.company_id = $2`, [String(b.cost_centre_id), c])).rows[0];
    if (!cc) throw new Bad('Choose a cost centre of this company');
    const ie = new Set((await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.id = any($2::uuid[]) and g.nature in ('I','E')`, [c, acc.map((l: any) => l.ledger_id)])).rows.map((x: any) => x.id));
    for (const l of acc as any[]) if (ie.has(l.ledger_id) && (l.dr || l.cr)) l.cost = [{ cost_centre_id: cc.id, amount: l.dr || l.cr }];
    (doc as any).cost_centre = { id: cc.id, name: cc.name };
  }
  // FLW-04 Bill to / Ship to: the delivery address chosen is copied onto the document (Rule 46, e-invoice ShipDtls, e-way bill).
  const ship = await shipToOf(db, c, party.id, b.ship_to_id); if (ship) (doc as any).ship_to = ship;
  if (br) { const a = br.address || {};
    (doc as any).deliver_to = { branch_id: br.id, name: br.name, line1: a.line1 || null, line2: a.line2 || null, city: a.city || null, pin: a.pin || null,
      address: [a.line1, a.line2].filter(Boolean).join(', ') || null, state: br.state_code, state_name: br.state_name, gstin: br.gstin || null }; }
  return { party, lines, charges, acc, doc, totals: doc.totals };
}

/** Save a new invoice for another module (recurring invoices); set when the routes are registered. */
export let raiseInvoice: ((req: any) => Promise<{ id: string; number: string; total: number; warning: string | null }>) | null = null;

export function registerInvoices(app: FastifyInstance, db: pg.Pool) {
  const kindOf = (k: unknown): Kind => k === 'purchase' ? 'purchase' : 'sales';

  app.post('/api/invoices/preview', h(async (req) => { const c = companyOf(req), kind = kindOf(req.body?.kind); const r = await computeInvoice(db, c, kind, req.body);
    // AI-13: sales below cost or minimum margin show while the invoice is being made.
    const margin = kind === 'sales' ? await marginOf(db, c, req.body.date, r.lines.map((l: any) => ({ item_id: l.item.id, qty: l.qty * (l.factor || 1), taxable: l.taxable }))) : [];
    return { lines: r.lines, doc: r.doc, margin }; }));

  /** Save a new invoice or bill, or redo a saved one (books, items and stock together). */
  const write = async (req: any, oldId: string | null) => {
    // SAL-31: salesmen (sales role) raise sales invoices, as on the phone and from the van; purchase bills stay with accounts.
    mustEdit(req, kindOf(req.body?.kind) === 'sales' ? 'sales' : 'acc'); const c = companyOf(req); const kind = kindOf(req.body?.kind);
    const b = { ...(req.body || {}) }; b.lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && l.item_id);
    const cl = await db.connect();
    try {
      await cl.query('begin');
      let old: any = null, oldGrn: string[] = [];
      if (oldId) {
        old = (await cl.query(`select v.*, to_char(v.date,'YYYY-MM-DD') d, vt.base_type from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.id = $1 and v.company_id = $2 and v.doc is not null for update`, [oldId, c])).rows[0];
        if (!old || !['sales', 'purchase'].includes(old.base_type)) throw new Bad('No such invoice or bill', 404);
        if (old.base_type !== kind) throw new Bad('An invoice cannot be changed into a bill or the other way round', 409);
        if (old.status !== 'posted') throw new Bad(`${old.number} is ${old.status} and cannot be changed`, 409);
        await irnGuard(cl, old.id, old.number); await ewbGuard(cl, 'voucher_id', old.id, old.number);
        const ret = (await cl.query(`select number from voucher where company_id = $1 and doc->'against'->>'id' = $2 and status = 'posted' limit 1`, [c, String(old.id)])).rows[0];
        if (ret) throw new Bad(`${old.number} has a return (${ret.number}); cancel the return first or issue a credit/debit note`, 409);
        const lc = await landedUsing(cl, old.id); if (lc) throw new Bad(`${old.number} has landed cost added (${lc}); cancel that entry first`, 409);
        oldGrn = (await cl.query(`select distinct vi.from_doc_id id from voucher_item vi join trade_doc d on d.id = vi.from_doc_id where vi.voucher_id = $1 and d.kind = 'goods_receipt'`, [old.id])).rows.map((x: any) => x.id);
        await cl.query('delete from stock_move where voucher_id = $1', [old.id]);
        await cl.query('delete from voucher_item where voucher_id = $1', [old.id]);
      }
      // Lines pulled from an order, challan or GRN keep its unit and godown.
      for (const l of b.lines) if (l.from_doc_id) {
        const s = (await cl.query('select uqc, godown_id from trade_doc_line where doc_id = $1 and line_no = $2', [l.from_doc_id, Number(l.from_line_no)])).rows[0];
        if (s) { l.uqc = s.uqc; l.godown_id = s.godown_id || l.godown_id; }
      }
      b._old_id = old?.id ?? null;
      const r = await computeInvoice(cl, c, kind, b);
      const links = await checkLinks(cl, c, kind, r.party.id, b.lines);
      const fromChallans = links.reduce((a: number, k: any, i: number) => a + (k?.doc.kind === 'delivery_challan' ? r.lines[i].taxable + r.lines[i].cgst + r.lines[i].sgst + r.lines[i].igst + r.lines[i].cess : 0), 0);
      const already = old && old.party_ledger_id === r.party.id ? Number(old.doc?.totals?.total || 0) : 0;
      const warning = kind === 'sales' ? [await creditCheck(cl, c, req, r.party.id, r.totals.total - fromChallans - already, !!b.allow_over_limit),
        await belowListCheck(cl, c, req, r.party.id, b.date, b.lines, !!b.allow_below_list),
        await marginCheck(cl, c, req, b.date, r.lines, !!b.allow_below_margin)].filter(Boolean).join('. ') || null
        // UX-28: a bill from a blocked vendor is saved (the goods came) but flagged.
        : kind === 'purchase' ? await cl.query(`select blocked_reason from vendor_profile where company_id = $1 and ledger_id = $2 and status = 'blocked'`, [c, r.party.id])
          .then(q => q.rows[0] ? `This vendor is blocked (${q.rows[0].blocked_reason}): check before paying` : null) : null;
      if (kind === 'purchase') {
        const dupe = (await cl.query(`select v.number from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and lower(v.ref_no) = lower($3)
          and vt.base_type = 'purchase' and v.status <> 'cancelled' and v.id is distinct from $5 and v.date between (select starts_on from fiscal_year where company_id = $1 and $4::date between starts_on and ends_on) and (select ends_on from fiscal_year where company_id = $1 and $4::date between starts_on and ends_on)`, [c, r.party.id, str(b.ref_no, 40), b.date, old?.id ?? null])).rows[0];
        if (dupe) throw new Bad(`Bill ${b.ref_no} of ${r.party.name} is already entered (${dupe.number})`, 409);
      }
      const t = await voucherType(cl, c, kind);
      // PLT-03: a purchase bill or a discounted sale may need approval: it is kept as optional (outside the books) until approved.
      let hold: any = null; const maxDisc = Math.max(0, ...r.lines.map((l: any) => Number(l.disc) || 0));
      if (!old) hold = kind === 'purchase' ? await approvalRule(cl, c, 'purchase', r.totals.total) : kind === 'sales' && maxDisc > 0 ? await approvalRule(cl, c, 'sales_discount', r.totals.total, maxDisc) : null;
      const stillHeld = !!old && !!(await cl.query(`select 1 from approval_request where doc_id = $1 and status = 'pending'`, [old.id])).rowCount;
      // A changed invoice keeps its number; if receipts or payments were already set against it, the new total must still cover them.
      const v = await saveVoucher(cl, req, c, t, { date: b.date, branch_id: b.branch_id || null, ref_no: kind === 'purchase' ? b.ref_no : (b.ref_no || null), ref_date: b.ref_date, narration: b.narration, status: 'posted', is_optional: !!hold || stillHeld, lines: r.acc }, old);
      await cl.query('update voucher set place_of_supply = $2, doc = $3, party_ledger_id = $4, salesman_id = $5 where id = $1', [v.id, r.doc.pos, JSON.stringify(r.doc), r.party.id, (r.doc as any).salesman?.id || null]);
      await recordTds(cl, c, v.id, r.party.id, b.date, (r.doc as any).tds ?? null, 'tds'); await recordTds(cl, c, v.id, r.party.id, b.date, (r.doc as any).tcs ?? null, 'tcs');
      if (old) {
        const billName = kind === 'sales' ? old.number : str(b.ref_no, 40);
        const p = (await pendingBills(cl, r.party.id)).find(x => x.bill_name === billName);
        if (p && (kind === 'sales' ? p.pending < -0.004 : p.pending > 0.004)) throw new Bad(`More has already been ${kind === 'sales' ? 'received' : 'paid'} against ${old.number} than the new total; adjust that entry first`, 409);
        if (old.party_ledger_id !== r.party.id && (await cl.query(`select 1 from bill_ref br join voucher_line vl on vl.id = br.voucher_line_id join voucher v on v.id = vl.voucher_id
            where vl.ledger_id = $1 and br.ref_type = 'against' and br.bill_name = $2 and v.status = 'posted' and v.id <> $3 limit 1`, [old.party_ledger_id, kind === 'sales' ? old.number : old.ref_no, old.id])).rowCount)
          throw new Bad(`${old.number} is already settled in part; the party cannot be changed`, 409);
      }
      // Charges marked for stock cost are shared over the goods lines by value or quantity.
      const share = new Map<number, number>(); const goods = r.lines.filter((l: any) => l.godown);
      for (const ch of r.charges.filter((x: any) => x.to_stock)) {
        if (!goods.length) throw new Bad(`${ch.name}: there are no goods on this bill to add it to`);
        const w = goods.map((l: any) => ch.by === 'qty' ? l.qty * l.factor : l.taxable); const tw = w.reduce((a: number, x: number) => a + x, 0) || 1; let left = ch.taxable;
        goods.forEach((l: any, k: number) => { const a = k === goods.length - 1 ? r2(left) : r2(ch.taxable * w[k] / tw); left = r2(left - a); share.set(l.line_no, r2((share.get(l.line_no) || 0) + a)); });
      }
      for (const l of r.lines) {
        const ln = links[l.line_no - 1];
        await cl.query(`insert into voucher_item (voucher_id, line_no, item_id, description, hsn, godown_id, qty, uqc, factor, rate, discount_pct, taxable, gst_rate, cgst, sgst, igst, cess, from_doc_id, from_line_no, charge_share, itc, rcm)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`, [v.id, l.line_no, l.item.id, l.description, l.hsn, l.godown, l.qty, l.uqc, l.factor, l.rate, l.disc, l.taxable, l.gst_rate, l.cgst, l.sgst, l.igst, l.cess, ln?.doc.id ?? null, ln?.line.line_no ?? null, share.get(l.line_no) || 0, l.itc || 'eligible', !!l.rcm]);
        // Goods already went out on a challan or came in on a GRN: no second stock movement.
        const src = b.lines[l.line_no - 1] || {};
        if (l.godown && !['delivery_challan', 'goods_receipt'].includes(ln?.doc.kind)) await moveStock(cl, { company_id: c, voucher_id: v.id, line_no: l.line_no, item_id: l.item.id, godown_id: l.godown, date: b.date,
          qty: kind === 'sales' ? -r3(l.qty * l.factor) : r3(l.qty * l.factor), value: kind === 'sales' ? null : r2(l.taxable + (share.get(l.line_no) || 0) + (l.itc === 'blocked' ? l.cgst + l.sgst + l.igst + l.cess : 0)), kind: kind === 'sales' ? 'sale' : 'purchase', batch_no: src.batch_no, batch_id: src.batch_id, mfg_date: src.mfg_date, expiry_date: src.expiry_date, serials: src.serials });
      }
      for (const g of new Set([...oldGrn, ...links.filter((k: any) => k?.doc.kind === 'goods_receipt').map((k: any) => k.doc.id as string)])) await revalueReceipt(cl, g);
      // Stock may not go below nil (unless the company allows it), from the earlier of the old and new dates.
      const touched = r.lines.filter((l: any) => l.godown).map((l: any) => ({ item_id: l.item.id, godown_id: l.godown }));
      if (old) touched.push(...(await cl.query(`select distinct item_id, godown_id from stock_move where voucher_id = $1`, [old.id])).rows);
      await checkNegative(cl, c, touched, old && old.d < b.date ? old.d : b.date);
      if (old) await audit(cl, req, 'voucher', v.id, 'update', { number: old.number, date: old.d, total: old.doc?.totals?.total, party: old.party_ledger_id }, { number: v.number, date: b.date, total: r.totals.total, party: r.party.id });
      else await audit(cl, req, 'voucher', v.id, 'insert', null, { invoice: kind, number: v.number, total: r.totals.total });
      if (hold) await requestApproval(cl, req, c, { doc_type: kind === 'purchase' ? 'purchase' : 'sales_discount', doc_table: 'voucher', doc_id: v.id, number: v.number, amount: r.totals.total, rule: hold,
        reason: kind === 'purchase' ? `Purchase bill of ₹${r.totals.total}` : `Discount of ${maxDisc}% on a sale of ₹${r.totals.total}` });
      await cl.query('commit');
      return { id: v.id, number: v.number, total: r.totals.total, warning, ...(hold || stillHeld ? { approval: 'pending' } : {}) };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  };
  raiseInvoice = (req) => write(req, null);
  app.post('/api/invoices', h(async (req) => write(req, null)));
  app.put('/api/invoices/:id', h(async (req) => write(req, req.params.id)));

  /** The invoice as entered, for changing it on SI01/PI01. */
  app.get('/api/invoices/:id/edit', h(async (req) => {
    const c = companyOf(req);
    const v = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.status, v.ref_no, to_char(v.ref_date,'YYYY-MM-DD') ref_date, v.narration, v.place_of_supply, v.branch_id, v.doc, p.name party, v.party_ledger_id party_id, vt.base_type kind
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id join ledger p on p.id = v.party_ledger_id where v.id = $1 and v.company_id = $2 and v.doc is not null and vt.base_type in ('sales','purchase')`, [req.params.id, c])).rows[0];
    if (!v) throw new Bad('No such invoice', 404);
    v.lines = (await db.query(`select vi.line_no, vi.item_id, i.name item, vi.qty::float qty, vi.uqc, vi.rate::float rate, vi.discount_pct::float discount_pct, vi.godown_id, vi.from_doc_id, vi.from_line_no, d.number from_number
      from voucher_item vi join item i on i.id = vi.item_id left join trade_doc d on d.id = vi.from_doc_id where vi.voucher_id = $1 order by vi.line_no`, [v.id])).rows;
    return v;
  }));

  app.get('/api/invoices', h(async (req) => {
    const c = companyOf(req); const kind = kindOf(req.query?.kind);
    return (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.status, v.ref_no, p.name party, (v.doc #>> '{totals,total}')::float total,
        (v.doc #>> '{totals,taxable}')::float taxable, v.doc->>'kind' doc_kind
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
      where v.company_id = $1 and vt.base_type = $2 and v.doc is not null order by v.date desc, v.created_at desc limit 300`, [c, kind])).rows;
  }));

  /** The invoice as issued, with an HSN-wise tax summary (as GSTR-1 table 12 needs). */
  app.get('/api/invoices/:id', h(async (req) => {
    const c = companyOf(req);
    const v = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.status, v.ref_no, to_char(v.ref_date,'YYYY-MM-DD') ref_date, v.narration, v.doc, vt.base_type kind, s.name pos_name
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join state s on s.code = v.place_of_supply where v.id = $1 and v.company_id = $2 and v.doc is not null`, [req.params.id, c])).rows[0];
    if (!v) throw new Bad('No such invoice', 404);
    // BUG-02: addresses on the print (Rule 46). Old invoices kept no party address, so the ledger's is used for them.
    const pc = (await db.query(`select l.contact, l.gst_treatment, (select name from state where code = $2) ps, (select name from state where code = $3) ss
      from voucher x left join ledger l on l.id = x.party_ledger_id where x.id = $1`, [v.id, v.doc?.party?.state || null, v.doc?.supplier?.state || null])).rows[0];
    v.party_contact = pc?.contact || {}; v.state_names = { party: pc?.ps || null, supplier: pc?.ss || null }; v.party_treatment = pc?.gst_treatment || null;
    if (v.kind === 'sales') v.bank = (await db.query(`select l.name, l.bank->>'acno' acno, l.bank->>'ifsc' ifsc from ledger l join account_group g on g.id = l.group_id
      where l.company_id = $1 and g.code = 'bank' and l.is_active and coalesce(l.bank->>'acno','') <> '' order by l.created_at limit 1`, [c])).rows[0] || null;
    v.custom = (await db.query(`select f.label, cv.value from custom_field f join custom_value cv on cv.field_id = f.id and cv.record_id = $1 where f.on_print and f.is_active order by f.sort, f.label`, [v.id])).rows;
    v.einvoice = (await db.query(`select irn, ack_no, to_char(ack_dt,'DD-MM-YYYY HH24:MI') ack_dt, signed_qr, mode from einvoice where voucher_id = $1 and status = 'active'`, [v.id])).rows[0] || null;
    v.lines = (await db.query(`select vi.line_no, i.name item, vi.description, vi.hsn, vi.qty::float qty, vi.uqc, vi.rate::float rate, vi.discount_pct::float discount_pct, vi.taxable::float taxable,
        vi.gst_rate::float gst_rate, vi.cgst::float cgst, vi.sgst::float sgst, vi.igst::float igst, vi.cess::float cess, g.name godown,
        (select string_agg(bt.batch_no || coalesce(' exp ' || to_char(bt.expiry_date,'MM/YYYY'), ''), ', ' order by bt.expiry_date) from stock_move m join batch bt on bt.id = m.batch_id
          where (m.voucher_id = vi.voucher_id and m.line_no = vi.line_no) or (m.trade_doc_id = vi.from_doc_id and m.line_no = vi.from_line_no)) batches
      from voucher_item vi join item i on i.id = vi.item_id left join godown g on g.id = vi.godown_id where vi.voucher_id = $1 order by vi.line_no`, [v.id])).rows;
    const hs = new Map<string, any>();
    for (const l of v.lines) { const k = (l.hsn || '') + '|' + l.gst_rate; const x = hs.get(k) || { hsn: l.hsn, gst_rate: l.gst_rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, cess: 0 };
      for (const f of ['taxable', 'cgst', 'sgst', 'igst', 'cess']) x[f] = r2(x[f] + l[f]); hs.set(k, x); }
    for (const ch of v.doc?.charges || []) { const k = (ch.hsn || '') + '|' + ch.gst_rate; const x = hs.get(k) || { hsn: ch.hsn, gst_rate: ch.gst_rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, cess: 0 };
      for (const f of ['taxable', 'cgst', 'sgst', 'igst']) x[f] = r2(x[f] + (ch[f] || 0)); hs.set(k, x); }
    v.hsnSummary = [...hs.values()];
    // SAL-09 UPI QR and SAL-10 sharing: amount still due on a posted sales invoice, and the customer's contact.
    if (v.kind === 'sales' && v.status === 'posted') {
      const upi = String(await setting(db, c, 'sales.upi_id') || ''), on = (await setting(db, c, 'print.upi_qr')) !== false;
      const p = (await db.query(`select l.id, l.contact from voucher x join ledger l on l.id = x.party_ledger_id where x.id = $1`, [v.id])).rows[0];
      const due = p ? (await pendingBills(db, p.id)).find((b: any) => b.bill_name === v.number) : null;
      const amount = due ? r2(due.pending) : Number(v.doc?.totals?.total || 0);
      v.contact = { phone: p?.contact?.phone || null, email: p?.contact?.email || null };
      v.due_amount = amount;
      if (upi && on && amount > 0) {
        const name = String(await setting(db, c, 'sales.upi_name') || '') || v.doc?.supplier?.trade || v.doc?.supplier?.name || '';
        v.upi = { id: upi, name, amount, link: `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Invoice ' + v.number)}` };
      }
    }
    return v;
  }));
}
