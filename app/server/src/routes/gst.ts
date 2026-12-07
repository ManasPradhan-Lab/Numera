// GST-01 GSTR-1: outward supplies of one GSTIN for a month (or any period), built from sales invoices, credit notes and delivery challans as issued.
// Tables: 4A B2B (with 6B SEZ and 6C deemed exports), 5 B2C large, 6A exports, 7 B2C others, 8 nil rated, 9B credit notes, 12 HSN (B2B and B2C), 13 documents issued.
import type { FastifyInstance } from 'fastify';
import { boeItc } from './billofentry.ts';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h } from './common.ts';
import { setting } from './settings.ts';
import { saveVoucher, voucherType, pendingBills } from './vouchers.ts';

type Db = pg.Pool | pg.PoolClient;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
/** Set-off journals move tax between ledgers; they are not supplies or credit. */
const NOT_SETOFF = `not exists (select 1 from gst_setoff so where so.voucher_id = bl.voucher_id)`;
const TAX = ['txval', 'iamt', 'camt', 'samt', 'csamt'] as const;
type Amt = Record<(typeof TAX)[number], number>;
const zero = (): Amt => ({ txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 });
const add = (a: Amt, b: Amt, sign = 1) => { for (const k of TAX) a[k] = r2(a[k] + sign * b[k]); return a; };
const amt = (l: any): Amt => ({ txval: +l.taxable || 0, iamt: +l.igst || 0, camt: +l.cgst || 0, samt: +l.sgst || 0, csamt: +l.cess || 0 });

/** The months of a period: 'YYYY-MM' gives the whole month. */
export function periodOf(q: any): { from: string; to: string; label: string; months: string[]; quarter?: string } {
  // A quarter (QRMP returns) is named by its first month; it is reported under its last month, as the portal does.
  if (typeof q?.quarter === 'string' && /^\d{4}-(04|07|10|01)$/.test(q.quarter)) {
    const [y, m] = q.quarter.split('-').map(Number);
    const months = [0, 1, 2].map(i => new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7));
    const to = new Date(Date.UTC(y, m + 2, 0)).toISOString().slice(0, 10);
    return { from: `${q.quarter}-01`, to, label: months[2], months, quarter: `${months[0]} to ${months[2]}` };
  }
  if (q?.quarter) throw new Bad('A quarter starts in April, July, October or January');
  if (typeof q?.period === 'string' && /^\d{4}-\d{2}$/.test(q.period)) {
    const [y, m] = q.period.split('-').map(Number); const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${q.period}-01`, to: `${q.period}-${String(last).padStart(2, '0')}`, label: q.period, months: [q.period] };
  }
  if (isDate(q?.from) && isDate(q?.to) && q.from <= q.to) return { from: q.from, to: q.to, label: `${q.from} to ${q.to}`, months: [] };
  throw new Bad('Choose the return period (month)');
}

export async function gstinOf(db: Db, c: string, gstin: unknown) {
  const regs = (await db.query(`select gstin, state_code, reg_type, return_freq from gst_registration where company_id = $1 order by valid_from`, [c])).rows;
  if (!regs.length) throw new Bad('Add the company’s GSTIN first (GS01 GSTINs and Branches)');
  const r = gstin ? regs.find((x: any) => x.gstin === gstin) : regs[0]; if (!r) throw new Bad('That GSTIN is not one of this company’s');
  return { ...r, all: regs.map((x: any) => x.gstin) };
}

/** Lines of an invoice or note, with its charges (freight, packing…) under the main goods' HSN. */
export async function linesOf(db: Db, v: any) {
  const ls = (await db.query(`select vi.hsn, vi.uqc, vi.qty::float qty, vi.factor::float factor, vi.taxable::float taxable, vi.gst_rate::float gst_rate, vi.cgst::float cgst, vi.sgst::float sgst, vi.igst::float igst, vi.cess::float cess, vi.itc, vi.rcm, vi.rate::float rate, i.name item, i.is_service
    from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = $1 order by vi.line_no`, [v.id])).rows;
  for (const ch of v.doc?.charges || []) ls.push({ hsn: ch.hsn, uqc: ls.find((l: any) => l.hsn === ch.hsn)?.uqc || 'OTH', qty: 0, taxable: ch.taxable, gst_rate: ch.gst_rate, cgst: ch.cgst, sgst: ch.sgst, igst: ch.igst, cess: ch.cess || 0, item: ch.name, charge: true });
  return ls;
}
const byRate = (ls: any[]) => { const m = new Map<number, Amt>(); for (const l of ls) add(m.get(l.gst_rate) ?? (m.set(l.gst_rate, zero()), m.get(l.gst_rate)!), amt(l)); return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([rt, a]) => ({ rt, ...a })); };
const sumRows = (rows: any[]) => rows.reduce((a: Amt, r: any) => add(a, r), zero());
const seriesOf = (n: string) => { const m = /^(.*?)(\d+)$/.exec(n || ''); return m ? { pre: m[1], no: Number(m[2]) } : { pre: n || '', no: 0 }; };

export const notComposition = (reg: any) => { if (reg.reg_type === 'composition') throw new Bad('A composition dealer files CMP-08 every quarter and GSTR-4 for the year, not GSTR-1 or GSTR-3B: see CMP1'); };

export async function gstr1(db: Db, c: string, q: any) {
  const reg = await gstinOf(db, c, q?.gstin); notComposition(reg); const p = periodOf(q);
  const limit = Number(await setting(db, c, 'gst.b2cl_limit') ?? 100000) || 100000;
  const digits = Number(await setting(db, c, 'gst.hsn_digits') ?? 4) || 4;
  const vs = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.status, v.is_optional, v.doc, vt.base_type from voucher v join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and v.date between $2 and $3 and v.doc is not null and v.doc->'supplier'->>'gstin' = $4 and (vt.base_type = 'sales' or (vt.base_type = 'creditnote' and v.doc->>'kind' = 'credit_note'))
    order by v.date, v.number`, [c, p.from, p.to, reg.gstin])).rows;
  const b2b: any[] = [], b2cl: any[] = [], exp: any[] = [], cdnr: any[] = [], cdnur: any[] = [];
  const b2cs = new Map<string, any>(), nil = new Map<string, any>(), hsn = { b2b: new Map<string, any>(), b2c: new Map<string, any>() };
  const issues: any[] = []; const docs = new Map<string, any>();
  const issue = (v: any, what: string) => issues.push({ number: v.number, date: v.date, what });
  for (const v of vs) {
    const note = v.base_type === 'creditnote';
    const dk = (note ? '5' : '1') + '|' + seriesOf(v.number).pre;
    const d = docs.get(dk) ?? (docs.set(dk, { doc_num: note ? 5 : 1, doc_typ: note ? 'Credit Note' : 'Invoices for outward supply', prefix: seriesOf(v.number).pre, nums: [], cancel: 0 }), docs.get(dk));
    d.nums.push({ n: v.number, no: seriesOf(v.number).no }); if (v.status === 'cancelled') d.cancel++;
    if (v.status !== 'posted' || v.is_optional) continue;
    const doc = v.doc, party = doc.party || {}, treat = party.treatment, inter = !doc.intra, val = doc.totals?.total ?? 0;
    const ls = await linesOf(db, v);
    for (const l of ls) { if (!l.hsn) issue(v, `${l.item}: no HSN/SAC`); else if (l.hsn.length < digits) issue(v, `${l.item}: HSN ${l.hsn} has fewer than ${digits} digits`); }
    const taxed = ls.filter((l: any) => l.gst_rate > 0 || treat === 'overseas' || treat === 'sez');
    const nilLs = ls.filter((l: any) => !taxed.includes(l));
    const sign = note ? -1 : 1;
    // Table 12: registered buyers on the B2B tab, everyone else (exports included) on B2C.
    const tab = party.gstin && treat !== 'overseas' ? hsn.b2b : hsn.b2c;
    for (const l of ls) {
      const svc = /^99/.test(l.hsn || ''); const uqc = svc ? 'NA' : l.uqc; const k = `${l.hsn || ''}|${uqc}|${l.gst_rate}`;
      const x = tab.get(k) ?? (tab.set(k, { hsn_sc: l.hsn || '', uqc, rt: l.gst_rate, qty: 0, ...zero() }), tab.get(k));
      if (!svc) x.qty = r3(x.qty + sign * l.qty); add(x, amt(l), sign);
    }
    if (!note) {
      for (const l of nilLs) { const k = `${inter ? 'INTR' : 'INTRA'}${party.gstin ? 'B2B' : 'B2C'}`;
        const x = nil.get(k) ?? (nil.set(k, { sply_ty: k, nil_amt: 0, expt_amt: 0, ngsup_amt: 0 }), nil.get(k)); x.nil_amt = r2(x.nil_amt + l.taxable); }
      if (!taxed.length) continue;
      const inv = { inum: v.number, idt: v.date, val, pos: doc.pos, itms: byRate(taxed) };
      if (treat === 'overseas') exp.push({ ...inv, exp_typ: inv.itms.some((r: any) => r.iamt > 0) ? 'WPAY' : 'WOPAY' });
      else if (party.gstin) b2b.push({ ...inv, treat, ctin: party.gstin, party: party.name, inv_typ: treat === 'sez' ? (inv.itms.some((r: any) => r.iamt > 0) ? 'SEWP' : 'SEWOP') : treat === 'deemed_export' ? 'DE' : 'R', rchrg: 'N' });
      else if (inter && val > limit) b2cl.push(inv);
      else for (const r of inv.itms) { const k = `${doc.pos}|${r.rt}`;
        const x = b2cs.get(k) ?? (b2cs.set(k, { sply_ty: inter ? 'INTER' : 'INTRA', pos: doc.pos, rt: r.rt, typ: 'OE', ...zero() }), b2cs.get(k)); add(x, r); }
    } else {
      if (!taxed.length) continue;
      const orig = doc.against?.id ? (await db.query('select (doc->\'totals\'->>\'total\')::float t from voucher where id = $1', [doc.against.id])).rows[0]?.t ?? 0 : 0;
      const nt = { nt_num: v.number, nt_dt: v.date, ntty: 'C', val, pos: doc.pos, against: doc.against?.number, against_dt: doc.against?.date, itms: byRate(taxed) };
      if (party.gstin && treat !== 'overseas') cdnr.push({ ...nt, treat, ctin: party.gstin, party: party.name });
      else if (treat === 'overseas') cdnur.push({ ...nt, typ: nt.itms.some((r: any) => r.iamt > 0) ? 'EXPWP' : 'EXPWOP' });
      else if (inter && orig > limit) cdnur.push({ ...nt, typ: 'B2CL' });
      else for (const r of nt.itms) { const k = `${doc.pos}|${r.rt}`;  // Small B2C notes reduce table 7.
        const x = b2cs.get(k) ?? (b2cs.set(k, { sply_ty: inter ? 'INTER' : 'INTRA', pos: doc.pos, rt: r.rt, typ: 'OE', ...zero() }), b2cs.get(k)); add(x, r, -1); }
    }
  }
  // Table 13 also lists delivery challans issued (other than job work).
  const dcs = (await db.query(`select number, status from trade_doc where company_id = $1 and kind = 'delivery_challan' and date between $2 and $3 and doc->'supplier'->>'gstin' = $4`, [c, p.from, p.to, reg.gstin])).rows;
  for (const t of dcs) { const s = seriesOf(t.number); const k = '12|' + s.pre;
    const d = docs.get(k) ?? (docs.set(k, { doc_num: 12, doc_typ: 'Delivery Challan in cases other than by way of supply', prefix: s.pre, nums: [], cancel: 0 }), docs.get(k));
    d.nums.push({ n: t.number, no: s.no }); if (t.status === 'cancelled') d.cancel++; }
  const docIssue = [...docs.values()].sort((a, b) => a.doc_num - b.doc_num || a.prefix.localeCompare(b.prefix)).map(d => { const s = d.nums.sort((a: any, b: any) => a.no - b.no);
    return { doc_num: d.doc_num, doc_typ: d.doc_typ, from: s[0].n, to: s[s.length - 1].n, totnum: s.length, cancel: d.cancel, net_issue: s.length - d.cancel }; });
  // Sales vouchers without invoice details (entered as plain accounting vouchers) cannot be reported here.
  const plain = (await db.query(`select v.number, to_char(v.date,'YYYY-MM-DD') date from voucher v join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and not v.is_optional and v.doc is null and vt.base_type in ('sales','creditnote')
      and exists (select 1 from voucher_line l join ledger g on g.id = l.ledger_id where l.voucher_id = v.id and g.system_code in ('cgst_out','sgst_out','igst_out','cess_out'))`, [c, p.from, p.to])).rows;
  for (const v of plain) issue(v, 'Sales voucher with output tax but no invoice lines: enter it as a sales invoice (SI01) so it can be reported');

  const tables = {
    b2b: { table: '4A, 6B, 6C', name: 'B2B invoices (incl. SEZ and deemed exports)', rows: b2b },
    b2cl: { table: '5', name: 'B2C large (inter-state above ₹' + limit.toLocaleString('en-IN') + ')', rows: b2cl },
    exp: { table: '6A', name: 'Exports', rows: exp },
    b2cs: { table: '7', name: 'B2C others (net of small credit notes)', rows: [...b2cs.values()].filter(r => TAX.some(k => r[k])).sort((a, b) => a.pos.localeCompare(b.pos) || a.rt - b.rt) },
    nil: { table: '8', name: 'Nil rated, exempt and non-GST', rows: [...nil.values()] },
    cdnr: { table: '9B', name: 'Credit notes to registered buyers', rows: cdnr },
    cdnur: { table: '9B', name: 'Credit notes to unregistered buyers (B2C large, exports)', rows: cdnur },
  };
  const tot = (rows: any[], inner = true) => sumRows(inner ? rows.flatMap((r: any) => r.itms || [r]) : rows);
  const summary = Object.entries(tables).map(([k, t]) => {
    if (k === 'nil') return { key: k, table: t.table, name: t.name, count: 0, ...zero(), txval: r2(t.rows.reduce((a: number, r: any) => a + r.nil_amt, 0)) };
    const s = tot(t.rows); const sign = k === 'cdnr' || k === 'cdnur' ? -1 : 1;
    return { key: k, table: t.table, name: t.name, count: t.rows.length, ...Object.fromEntries(TAX.map(x => [x, r2(sign * s[x])])) };
  });
  const net = summary.filter(s => s.key !== 'nil').reduce((a: Amt, s: any) => add(a, s), zero());
  // Tie to the books: output tax of the period (only when the company has one GSTIN, as the books are not split by GSTIN).
  let tie: any = null;
  if (reg.all.length === 1) {
    const b = (await db.query(`select g.system_code k, sum(bl.cr - bl.dr)::float a from book_line bl join ledger g on g.id = bl.ledger_id
      where bl.company_id = $1 and bl.date between $2 and $3 and g.system_code in ('cgst_out','sgst_out','igst_out','cess_out') and ${NOT_SETOFF} group by 1`, [c, p.from, p.to])).rows;
    const books = { iamt: 0, camt: 0, samt: 0, csamt: 0 } as any; for (const r of b) books[{ cgst_out: 'camt', sgst_out: 'samt', igst_out: 'iamt', cess_out: 'csamt' }[r.k as string]!] = r2(r.a);
    tie = { books, gstr1: { iamt: net.iamt, camt: net.camt, samt: net.samt, csamt: net.csamt }, diff: r2(['iamt', 'camt', 'samt', 'csamt'].reduce((a, k) => a + Math.abs(books[k] - (net as any)[k]), 0)) };
  }
  const hsnRows = (m: Map<string, any>) => [...m.values()].filter(r => TAX.some(k => r[k]) || r.qty).sort((a, b) => a.hsn_sc.localeCompare(b.hsn_sc) || a.rt - b.rt);
  return { gstin: reg.gstin, gstins: reg.all, return_freq: reg.return_freq, period: p.label, months: p.months, quarter: p.quarter ?? null, from: p.from, to: p.to, limit, digits, tables, summary, net,
    hsn: { b2b: hsnRows(hsn.b2b), b2c: hsnRows(hsn.b2c) }, docs: docIssue, issues, tie };
}


const HEADS = [['iamt', 'igst', 'IGST'], ['camt', 'cgst', 'CGST'], ['samt', 'sgst', 'SGST'], ['csamt', 'cess', 'Cess']] as const;
const four = () => ({ iamt: 0, camt: 0, samt: 0, csamt: 0 });

/** Rule 88A order: IGST credit first (IGST, then CGST and SGST where their own credit falls short), then CGST credit (CGST, then IGST), SGST credit (SGST, then IGST); cess only for cess. */
export function setOff(liab: any, credit: any) {
  const L = { ...liab }, C = { ...credit }; const use: any[] = [];
  const take = (from: string, to: string, cap = Infinity) => { const x = r2(Math.max(0, Math.min(C[from], L[to], cap))); if (x > 0) { C[from] = r2(C[from] - x); L[to] = r2(L[to] - x); use.push({ from, to, amt: x }); } };
  take('iamt', 'iamt');
  take('iamt', 'camt', Math.max(0, L.camt - C.camt)); take('iamt', 'samt', Math.max(0, L.samt - C.samt));
  take('iamt', 'camt'); take('iamt', 'samt');
  take('camt', 'camt'); take('camt', 'iamt'); take('samt', 'samt'); take('samt', 'iamt'); take('csamt', 'csamt');
  return { use, cash: L, carry: C };
}

export async function gstr3b(db: Db, c: string, q: any) {
  const r1 = await gstr1(db, c, q); const p = { from: r1.from, to: r1.to };
  const T = r1.tables; const zr = (x: any) => x.inv_typ === 'SEWP' || x.inv_typ === 'SEWOP' || x.treat === 'sez';
  const items = (rows: any[]) => sumRows(rows.flatMap((x: any) => x.itms));
  const a = add(add(add(items(T.b2b.rows.filter((x: any) => !zr(x))), items(T.b2cl.rows)), sumRows(T.b2cs.rows)), add(items(T.cdnr.rows.filter((x: any) => !zr(x))), items(T.cdnur.rows.filter((x: any) => x.typ === 'B2CL'))), -1);
  const b = add(add(items(T.exp.rows), items(T.b2b.rows.filter(zr))), add(items(T.cdnr.rows.filter(zr)), items(T.cdnur.rows.filter((x: any) => x.typ !== 'B2CL'))), -1);
  const nilAmt = r2(T.nil.rows.reduce((s: number, x: any) => s + x.nil_amt, 0));
  const t31 = [
    { key: 'a', name: '(a) Outward taxable supplies (other than zero rated, nil rated and exempted)', ...a },
    { key: 'b', name: '(b) Outward taxable supplies (zero rated)', ...b, camt: 0, samt: 0 },
    { key: 'c', name: '(c) Other outward supplies (nil rated, exempted)', ...zero(), txval: nilAmt },
    { key: 'd', name: '(d) Inward supplies (liable to reverse charge)', ...zero() },
    { key: 'e', name: '(e) Non-GST outward supplies', ...zero() },
  ];
  // 3.2: inter-state supplies to unregistered persons and composition dealers, by place of supply.
  const reg = await gstinOf(db, c, r1.gstin); const pos = new Map<string, any>();
  const put = (k: string, who: 'unreg' | 'comp', r: Amt, sign = 1) => { const x = pos.get(k) ?? (pos.set(k, { pos: k, unreg: { txval: 0, iamt: 0 }, comp: { txval: 0, iamt: 0 } }), pos.get(k));
    x[who].txval = r2(x[who].txval + sign * r.txval); x[who].iamt = r2(x[who].iamt + sign * r.iamt); };
  for (const x of T.b2cl.rows) put(x.pos, 'unreg', items([x]));
  for (const x of T.b2cs.rows) if (x.sply_ty === 'INTER') put(x.pos, 'unreg', x);
  for (const x of T.cdnur.rows) if (x.typ === 'B2CL') put(x.pos, 'unreg', items([x]), -1);
  for (const x of T.b2b.rows) if (x.treat === 'composition' && x.pos !== reg.state_code) put(x.pos, 'comp', items([x]));
  for (const x of T.cdnr.rows) if (x.treat === 'composition' && x.pos !== reg.state_code) put(x.pos, 'comp', items([x]), -1);
  const t32 = [...pos.values()].filter(x => x.unreg.txval || x.comp.txval).sort((x, y) => x.pos.localeCompare(y.pos));

  // Table 4 and 5: purchase bills and debit notes issued to this GSTIN.
  const vs = (await db.query(`select v.id, v.number, v.ref_no, to_char(v.date,'YYYY-MM-DD') date, v.doc, vt.base_type from voucher v join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and not v.is_optional and v.doc is not null and v.doc->'supplier'->>'gstin' = $4
      and (vt.base_type = 'purchase' or (vt.base_type = 'debitnote' and v.doc->>'kind' = 'debit_note')) order by v.date, v.number`, [c, p.from, p.to, r1.gstin])).rows;
  const itc = { impg: four(), imps: four(), rc: four(), isd: four(), other: four() } as Record<string, any>;
  const t5 = { comp_nil: { inter: 0, intra: 0 }, ngsup: { inter: 0, intra: 0 } }; const blocked: any = four(); const rcmIn: Amt = zero();
  const bills: any[] = [];
  for (const v of vs) {
    const ls = await linesOf(db, v); const sign = v.base_type === 'debitnote' ? -1 : 1; const party = v.doc.party || {};
    const svc = (await db.query('select bool_and(i.is_service) s from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = $1', [v.id])).rows[0].s;
    const bucket = party.treatment === 'overseas' ? (svc ? 'imps' : 'impg') : 'other';
    const tax = four(); let free = 0;
    for (const l of ls) { const x = amt(l); if (l.itc === 'blocked') for (const [k] of HEADS) blocked[k] = r2(blocked[k] + sign * (x as any)[k]);
      if (l.rcm) { add(rcmIn, x, sign); for (const [k] of HEADS) itc.rc[k] = r2(itc.rc[k] + sign * (x as any)[k]); continue; }
      if (party.treatment === 'composition' || party.treatment === 'unregistered' || !(x.iamt + x.camt + x.samt + x.csamt)) free = r2(free + x.txval);
      for (const [k] of HEADS) (tax as any)[k] = r2((tax as any)[k] + x[k]); }
    for (const [k] of HEADS) itc[bucket][k] = r2(itc[bucket][k] + sign * (tax as any)[k]);
    if (free) t5.comp_nil[v.doc.intra ? 'intra' : 'inter'] = r2(t5.comp_nil[v.doc.intra ? 'intra' : 'inter'] + sign * free);
    bills.push({ number: v.number, ref_no: v.ref_no, date: v.date, party: party.name, gstin: party.gstin, kind: sign < 0 ? 'Debit note' : 'Bill', ...Object.fromEntries(HEADS.map(([k]) => [k, r2(sign * (tax as any)[k])])) });
  }
  // PUR-05: IGST and cess paid to customs on bills of entry are the credit on imported goods.
  const be = await boeItc(db, c, p.from, p.to);
  if (be.n) { itc.impg.iamt = r2(itc.impg.iamt + be.igst); itc.impg.csamt = r2(itc.impg.csamt + be.cess); }
  Object.assign(t31[3], rcmIn);
  const availed = four(); for (const b of Object.values(itc)) for (const [k] of HEADS) (availed as any)[k] = r2((availed as any)[k] + b[k]);
  const net: any = four(); for (const [k] of HEADS) net[k] = r2((availed as any)[k] - blocked[k]);
  const t4 = { a: [
    { key: 'impg', name: '(1) Import of goods', ...itc.impg }, { key: 'imps', name: '(2) Import of services', ...itc.imps },
    { key: 'rc', name: '(3) Inward supplies liable to reverse charge (other than 1 and 2)', ...itc.rc }, { key: 'isd', name: '(4) Inward supplies from ISD', ...itc.isd },
    { key: 'other', name: '(5) All other ITC', ...itc.other }], availed, reversed: [{ key: 'r1', name: '(1) As per rules 38, 42 and 43 of CGST Rules and section 17(5)', ...blocked }, { key: 'r2', name: '(2) Others', ...four() }], net, ineligible: four() };

  // Credit available and set-off. Opening credit: input tax ledgers' balance before the month (after earlier set-offs).
  const bal = async (codes: string[], from: string | null, to: string, excl: boolean) => {
    const rows = (await db.query(`select g.system_code k, sum(bl.dr - bl.cr)::float a from book_line bl join ledger g on g.id = bl.ledger_id
      where bl.company_id = $1 and g.system_code = any($2) and ($3::date is null or bl.date >= $3) and bl.date <= $4 ${excl ? 'and ' + NOT_SETOFF : ''} group by 1`, [c, codes, from, to])).rows;
    const o: any = four(); for (const r of rows) o[{ cgst_in: 'camt', sgst_in: 'samt', igst_in: 'iamt', cess_in: 'csamt' }[r.k as string]!] = r2(r.a); return o; };
  const IN = ['cgst_in', 'sgst_in', 'igst_in', 'cess_in'];
  const dayBefore = new Date(Date.parse(p.from) - 864e5).toISOString().slice(0, 10);
  const opening = await bal(IN, null, dayBefore, false); for (const [k] of HEADS) opening[k] = Math.max(0, opening[k]);
  const booksItc = await bal(IN, p.from, p.to, true);
  const itcDiff = r2(HEADS.reduce((s, [k]) => s + Math.abs(booksItc[k] - net[k]), 0));
  const liab: any = four(); for (const [k] of HEADS) liab[k] = r2(Math.max(0, (r1.net as any)[k]));
  const credit: any = four(); for (const [k] of HEADS) credit[k] = r2(opening[k] + net[k]);
  const so = setOff(liab, credit);
  // Reverse charge tax is paid in cash only (section 49(4)); it is added to the cash column.
  const rcmLiab: any = four(); for (const [k] of HEADS) { rcmLiab[k] = r2(Math.max(0, (rcmIn as any)[k])); so.cash[k] = r2(so.cash[k] + rcmLiab[k]); }
  const RC = ['cgst_rcm', 'sgst_rcm', 'igst_rcm', 'cess_rcm'];
  const rcmBooks: any = await (async () => { const rows = (await db.query(`select g.system_code k, sum(bl.cr - bl.dr)::float a from book_line bl join ledger g on g.id = bl.ledger_id
      where bl.company_id = $1 and g.system_code = any($2) and bl.date between $3 and $4 and ${NOT_SETOFF} group by 1`, [c, RC, p.from, p.to])).rows;
    const o: any = four(); for (const r of rows) o[{ cgst_rcm: 'camt', sgst_rcm: 'samt', igst_rcm: 'iamt', cess_rcm: 'csamt' }[r.k as string]!] = r2(r.a); return o; })();
  const rcmDiff = r2(HEADS.reduce((a, [k]) => a + Math.abs(rcmBooks[k] - rcmLiab[k]), 0));
  const posted = (await db.query(`select so.voucher_id, v.number from gst_setoff so join voucher v on v.id = so.voucher_id where so.company_id = $1 and so.gstin = $2 and so.period = $3 and v.status = 'posted'`, [c, r1.gstin, r1.period])).rows[0] || null;
  const blockers = [...(r1.tie && r1.tie.diff >= 0.01 ? ['Output tax in the books differs from GSTR-1'] : []), ...(itcDiff >= 0.01 ? ['Input tax in the books differs from the purchase bills'] : []), ...(rcmDiff >= 0.01 ? ['Reverse charge payable in the books differs from the bills'] : []),
    ...(!/^\d{4}-\d{2}$/.test(r1.period) ? ['Choose a month'] : []),
    ...(r1.return_freq === 'qrmp' && !r1.quarter ? ['Under QRMP, GSTR-3B is filed for the quarter: choose the quarter (QR01)'] : []),
    ...(r1.return_freq !== 'qrmp' && r1.quarter ? ['This GSTIN files monthly: choose a month'] : [])];
  return { gstin: r1.gstin, return_freq: r1.return_freq, period: r1.period, months: r1.months, quarter: r1.quarter, from: p.from, to: p.to, t31, t32, t4, t5, bills, liab, rcmLiab, opening, credit, setoff: so, books: { itc: booksItc, itcDiff, rcm: rcmBooks, rcmDiff, outputTie: r1.tie },
    issues: r1.issues, posted, blockers };
}

// GST-04 GSTR-2B match. The 2B statement (portal JSON) lists the bills suppliers reported; each is matched to a purchase bill by supplier GSTIN and bill number.
/** Bill numbers as suppliers type them differ in separators and zero padding: KD/2026/0012 = KD-2026-12. */
export const normNo = (s: unknown) => (String(s ?? '').toUpperCase().match(/[A-Z]+|\d+/g) || []).map(t => /^\d/.test(t) ? t.replace(/^0+(?=\d)/, '') : t).join('|');
const ymd = (d: unknown) => { const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(d ?? '')); return m ? `${m[3]}-${m[2]}-${m[1]}` : isDate(d) ? String(d) : null; };

/** Bills and notes from a 2B JSON file, in one shape. */
export function parse2b(raw: any) {
  const dd = raw?.data?.docdata ?? raw?.docdata ?? raw?.data ?? null;
  if (!dd || typeof dd !== 'object') throw new Bad('This is not a GSTR-2B file: download the JSON from the GST portal (Returns › GSTR-2B › Download)');
  const out: any[] = [];
  const tax = (its: any[]) => { const t = zero(); for (const i of its || []) add(t, { txval: +i.txval || 0, iamt: +i.igst || 0, camt: +i.cgst || 0, samt: +i.sgst || 0, csamt: +i.cess || 0 }); return t; };
  for (const sup of dd.b2b || []) for (const inv of sup.inv || []) out.push({ kind: 'bill', ctin: sup.ctin, trdnm: sup.trdnm || '', no: String(inv.inum), date: ymd(inv.dt), val: +inv.val || 0, rev: inv.rev === 'Y', itcavl: inv.itcavl !== 'N', rsn: inv.rsn || null, ...tax(inv.items) });
  for (const sup of dd.cdnr || []) for (const nt of sup.nt || []) out.push({ kind: nt.typ === 'D' ? 'supplier_debit' : 'supplier_credit', ctin: sup.ctin, trdnm: sup.trdnm || '', no: String(nt.ntnum), date: ymd(nt.dt), val: +nt.val || 0, rev: nt.rev === 'Y', itcavl: nt.itcavl !== 'N', rsn: nt.rsn || null, ...tax(nt.items) });
  if (!out.length && !(dd.b2b || dd.cdnr)) throw new Bad('No B2B bills or notes found in this GSTR-2B file');
  return out;
}

export async function match2b(db: Db, c: string, q: any) {
  const reg = await gstinOf(db, c, q?.gstin); const p = periodOf(q);
  if (!/^\d{4}-\d{2}$/.test(p.label)) throw new Bad('Choose the month of the GSTR-2B');
  const tol = 1;
  const st = (await db.query(`select docs, file_name, to_char(uploaded_at,'YYYY-MM-DD HH24:MI') uploaded_at from gstr2b where company_id = $1 and gstin = $2 and period = $3`, [c, reg.gstin, p.label])).rows[0];
  // Bills reported in other months' 2B are already matched there.
  const other = (await db.query(`select docs from gstr2b where company_id = $1 and gstin = $2 and period <> $3`, [c, reg.gstin, p.label])).rows.flatMap((r: any) => r.docs);
  const seen = new Set(other.filter((d: any) => d.kind === 'bill').map((d: any) => d.ctin + '|' + normNo(d.no)));
  // Purchase bills with GST from registered suppliers, up to the month end, from the start of the previous financial year.
  const fyStart = `${Number(p.to.slice(0, 4)) - (Number(p.to.slice(5, 7)) <= 3 ? 2 : 1)}-04-01`;
  const vs = (await db.query(`select v.id, v.number, v.ref_no, to_char(coalesce(v.ref_date, v.date),'YYYY-MM-DD') bill_date, to_char(v.date,'YYYY-MM-DD') date, v.doc, vt.base_type from voucher v join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and not v.is_optional and v.doc is not null and v.doc->'supplier'->>'gstin' = $4
      and v.doc->'party'->>'gstin' is not null and (vt.base_type = 'purchase' or (vt.base_type = 'debitnote' and v.doc->>'kind' = 'debit_note')) order by v.date, v.number`, [c, fyStart, p.to, reg.gstin])).rows;
  const books: any[] = [];
  for (const v of vs) { const t = sumRows((await linesOf(db, v)).map(amt)); if (!(t.iamt + t.camt + t.samt + t.csamt)) continue;
    books.push({ id: v.id, kind: v.base_type === 'debitnote' ? 'debit_note' : 'bill', number: v.number, no: v.ref_no, date: v.bill_date, entered: v.date, ctin: v.doc.party.gstin, party: v.doc.party.name, val: v.doc.totals?.total ?? 0, rcm: !!v.doc.rcm, ...t }); }
  const rows: any[] = []; const used = new Set<string>();
  const diff = (a: any, b: any) => r2(Math.abs(a.txval - b.txval) + ['iamt', 'camt', 'samt', 'csamt'].reduce((s, k) => s + Math.abs(a[k] - b[k]), 0));
  for (const d of st?.docs || []) {
    let bk: any = null;
    if (d.kind === 'bill') bk = books.find(b => b.kind === 'bill' && !used.has(b.id) && b.ctin === d.ctin && normNo(b.no) === normNo(d.no));
    else if (d.kind === 'supplier_credit') bk = books.find(b => b.kind === 'debit_note' && !used.has(b.id) && b.ctin === d.ctin && diff(b, d) <= tol);
    if (bk) used.add(bk.id);
    const why: string[] = [];
    if (bk) { if (diff(bk, d) > tol) why.push(`tax or value differs by ₹${f(diff(bk, d))}`); if (d.kind === 'bill' && bk.date !== d.date) why.push(`date ${d.date} in 2B, ${bk.date} in books`); }
    if (!d.itcavl) why.push('2B says ITC not available' + (d.rsn ? ` (${d.rsn})` : ''));
    if (d.rev && !bk?.rcm) why.push(bk ? 'reverse charge in 2B, not on your bill' : 'reverse charge');
    if (!d.rev && bk?.rcm) why.push('reverse charge on your bill, not in 2B');
    rows.push({ status: !bk ? 'In 2B only' : why.length ? 'Mismatch' : 'Matched', why, two: d, book: bk });
  }
  for (const b of books) {
    if (used.has(b.id) || (b.kind === 'bill' && seen.has(b.ctin + '|' + normNo(b.no)))) continue;
    const earlier = b.entered < p.from; if (earlier && b.kind !== 'bill') continue;
    rows.push({ status: 'In books only', why: [earlier ? 'entered in an earlier month; not yet in any 2B' : 'supplier has not reported it (yet)'], two: null, book: b });
  }
  const cnt = (s: string) => rows.filter(r => r.status === s).length;
  const itc = (rs: any[], side: 'two' | 'book') => rs.reduce((a: any, r: any) => { const x = r[side]; if (!x) return a; const sg = x.kind === 'supplier_credit' || x.kind === 'debit_note' ? -1 : 1; for (const k of ['iamt', 'camt', 'samt', 'csamt']) a[k] = r2(a[k] + sg * x[k]); return a; }, four());
  return { gstin: reg.gstin, period: p.label, uploaded: st ? { file: st.file_name, at: st.uploaded_at, count: st.docs.length } : null, tolerance: tol, rows,
    counts: { matched: cnt('Matched'), mismatch: cnt('Mismatch'), twoOnly: cnt('In 2B only'), booksOnly: cnt('In books only') },
    itc: { in2b: itc(rows.filter(r => r.two && r.two.itcavl && !r.two.rev), 'two'), matched: itc(rows.filter(r => r.status === 'Matched'), 'book'), books: itc(rows.filter(r => r.book && r.book.entered >= p.from), 'book') } };
}
const f = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// GST-05 ITC register: each purchase bill's credit by type, blocked credit, whether the supplier has reported it in a 2B, and bills unpaid after 180 days (Rule 37).
export async function itcRegister(db: Db, c: string, q: any) {
  const reg = await gstinOf(db, c, q?.gstin); const p = periodOf(q); const asOn = isDate(q?.as_on) ? q.as_on : p.to;
  const vs = (await db.query(`select v.id, v.number, v.ref_no, to_char(v.date,'YYYY-MM-DD') date, to_char(coalesce(v.ref_date, v.date),'YYYY-MM-DD') bill_date, v.doc, v.party_ledger_id, l.is_bill_wise, vt.base_type
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join ledger l on l.id = v.party_ledger_id
    where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and not v.is_optional and v.doc is not null and v.doc->'supplier'->>'gstin' = $4
      and (vt.base_type = 'purchase' or (vt.base_type = 'debitnote' and v.doc->>'kind' = 'debit_note')) order by v.date, v.number`, [c, p.from, p.to, reg.gstin])).rows;
  const reported = new Set((await db.query(`select docs from gstr2b where company_id = $1 and gstin = $2`, [c, reg.gstin])).rows.flatMap((r: any) => r.docs).filter((d: any) => d.kind === 'bill').map((d: any) => d.ctin + '|' + normNo(d.no)));
  const pend = new Map<string, any[]>();
  const rows: any[] = []; const tot: any = { inputs: four(), capital_goods: four(), input_services: four(), blocked: four(), rule37: four() };
  for (const v of vs) {
    const ls = (await db.query(`select vi.cgst::float camt, vi.sgst::float samt, vi.igst::float iamt, vi.cess::float csamt, vi.itc, i.itc_type from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = $1`, [v.id])).rows;
    for (const ch of v.doc?.charges || []) ls.push({ camt: ch.cgst, samt: ch.sgst, iamt: ch.igst, csamt: ch.cess || 0, itc: 'eligible', itc_type: 'inputs' });
    const sign = v.base_type === 'debitnote' ? -1 : 1; const by: any = {};
    for (const l of ls) { const k = l.itc === 'blocked' ? 'blocked' : l.itc_type === 'blocked' ? 'inputs' : l.itc_type; by[k] ??= four(); for (const [h2] of HEADS) by[k][h2] = r2(by[k][h2] + sign * (l[h2] || 0)); }
    const all = four(); for (const x of Object.values(by) as any[]) for (const [h2] of HEADS) (all as any)[h2] = r2((all as any)[h2] + x[h2]);
    if (!HEADS.some(([h2]) => (all as any)[h2])) continue;
    for (const [k, x] of Object.entries(by) as any) for (const [h2] of HEADS) tot[k][h2] = r2(tot[k][h2] + x[h2]);
    const party = v.doc.party || {}; let paid: string = 'Not tracked'; let days: number | null = null; let r37 = false;
    if (v.base_type === 'purchase' && v.is_bill_wise) {
      if (!pend.has(v.party_ledger_id)) pend.set(v.party_ledger_id, await pendingBills(db, v.party_ledger_id));
      const pb = pend.get(v.party_ledger_id)!.find(b => b.bill_name === v.ref_no);
      days = Math.round((Date.parse(asOn) - Date.parse(v.bill_date)) / 864e5);
      paid = pb ? `₹${f(Math.abs(pb.pending))} unpaid` : 'Paid';
      r37 = !!pb && days > 180;
      if (r37) { const share = Math.abs(pb!.pending) / (v.doc.totals?.total || 1); for (const [h2] of HEADS) tot.rule37[h2] = r2(tot.rule37[h2] + r2(((all as any)[h2] - (by.blocked?.[h2] || 0)) * Math.min(1, share))); }
    }
    rows.push({ id: v.id, number: v.number, kind: sign < 0 ? 'Debit note' : 'Bill', no: v.ref_no, date: v.bill_date, party: party.name, gstin: party.gstin || null,
      eligible: Object.fromEntries(HEADS.map(([h2]) => [h2, r2((all as any)[h2] - (by.blocked?.[h2] || 0))])), blocked: by.blocked || four(), types: Object.keys(by),
      in2b: party.gstin ? (v.base_type === 'debitnote' ? null : reported.has(party.gstin + '|' + normNo(v.ref_no))) : null, paid, days, rule37: r37 });
  }
  return { gstin: reg.gstin, from: p.from, to: p.to, as_on: asOn, rows, totals: tot,
    counts: { bills: rows.length, notIn2b: rows.filter(r => r.in2b === false).length, rule37: rows.filter(r => r.rule37).length, blocked: rows.filter(r => HEADS.some(([h2]) => r.blocked[h2])).length } };
}

/** The company's ledger for a system purpose (salary expense, GST output...). If the user already made a ledger of that name
 *  with the same nature (say "Salaries and Wages" under Indirect Expenses), it is taken over instead of failing on the name;
 *  a same-named ledger of another nature is left alone and the system one gets "(auto)" after its name. */
export async function sysLedger(db: Db, c: string, code: string, name: string, group = 'dt') {
  const have = (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id; if (have) return have as string;
  const g = (await db.query(`select id, nature from account_group where company_id = $1 and code = $2`, [c, group])).rows[0]; if (!g) throw new Error(`No account group ${group}`);
  const same = (await db.query(`select l.id, l.system_code, ag.nature from ledger l join account_group ag on ag.id = l.group_id where l.company_id = $1 and lower(l.name) = lower($2)`, [c, name])).rows[0];
  if (same && !same.system_code && same.nature === g.nature) { await db.query(`update ledger set system_code = $2 where id = $1 and system_code is null`, [same.id, code]); return same.id as string; }
  for (const nm of same ? [`${name} (auto)`, `${name} (auto ${code})`] : [name]) {
    const r = await db.query(`insert into ledger (company_id, group_id, system_code, name) values ($1,$2,$3,$4) on conflict do nothing returning id`, [c, g.id, code, nm]);
    if (r.rowCount) return r.rows[0].id as string;
    const again = (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id; if (again) return again as string; }
  throw new Error(`Could not make the ${name} ledger`);
}

/** PMT-06 deposits made for the given months (QRMP), by head. */
export async function deposits(db: Db, c: string, gstin: string, months: string[]) {
  const o: any = four();
  for (const r of (await db.query(`select d.igst::float iamt, d.cgst::float camt, d.sgst::float samt, d.cess::float csamt from gst_pmt06 d join voucher v on v.id = d.voucher_id and v.status = 'posted'
    where d.company_id = $1 and d.gstin = $2 and d.period = any($3)`, [c, gstin, months])).rows) for (const [k] of HEADS) o[k] = r2(o[k] + r[k]);
  return o;
}

export function registerGst(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/gst/gstr1', h(async (req) => gstr1(db, companyOf(req), req.query)));
  app.get('/api/gst/itc-register', h(async (req) => itcRegister(db, companyOf(req), req.query)));
  app.get('/api/gst/gstr2b', h(async (req) => match2b(db, companyOf(req), req.query)));
  app.post('/api/gst/gstr2b', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const reg = await gstinOf(db, c, b.gstin); const p = periodOf(b); if (!/^\d{4}-\d{2}$/.test(p.label)) throw new Bad('Choose the month of the GSTR-2B');
    const raw = typeof b.data === 'string' ? (() => { try { return JSON.parse(b.data); } catch { throw new Bad('The file is not valid JSON'); } })() : b.data;
    const fileGstin = raw?.data?.gstin ?? raw?.gstin; if (fileGstin && fileGstin !== reg.gstin) throw new Bad(`This 2B is for ${fileGstin}, not ${reg.gstin}`);
    const prd = raw?.data?.rtnprd ?? raw?.rtnprd; if (prd && /^\d{6}$/.test(prd) && `${prd.slice(2)}-${prd.slice(0, 2)}` !== p.label) throw new Bad(`This 2B is for ${prd.slice(0, 2)}/${prd.slice(2)}, not the month chosen`);
    const docs = parse2b(raw);
    await db.query(`insert into gstr2b (company_id, gstin, period, docs, file_name, uploaded_by) values ($1,$2,$3,$4,$5,$6)
      on conflict (company_id, gstin, period) do update set docs = excluded.docs, file_name = excluded.file_name, uploaded_by = excluded.uploaded_by, uploaded_at = now()`, [c, reg.gstin, p.label, JSON.stringify(docs), String(b.file_name || '').slice(0, 120) || null, req.user.id]);
    await audit(db, req, 'gstr2b', c, 'insert', null, { gstin: reg.gstin, period: p.label, docs: docs.length });
    return match2b(db, c, { gstin: reg.gstin, period: p.label });
  }));
  app.get('/api/gst/gstr3b', h(async (req) => gstr3b(db, companyOf(req), req.query)));
  /** Post the month's set-off: output tax ledgers debited, input tax ledgers credited by the credit used, the rest to GST Payable (paid in cash). */
  app.post('/api/gst/gstr3b/setoff', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const r = await gstr3b(db, c, req.body || {});
    if (r.posted) throw new Bad(`The set-off for ${r.period} is already posted (${r.posted.number}); cancel it to post again`, 409);
    if (r.blockers.length) throw new Bad(r.blockers.join('; ') + '. Fix this first', 409);
    const L = r.liab, R = r.rcmLiab; if (!HEADS.some(([k]) => L[k] > 0 || R[k] > 0)) throw new Bad('No tax payable this month: nothing to set off');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const lines: any[] = [];
      for (const [k, h2, n] of HEADS) if (L[k] > 0) lines.push({ ledger_id: await sysLedger(cl, c, h2 + '_out', 'Output ' + n), dr: L[k] });
      for (const [k, h2, n] of HEADS) if (R[k] > 0) lines.push({ ledger_id: await sysLedger(cl, c, h2 + '_rcm', n + ' Payable (RCM)'), dr: R[k] });
      for (const [k, h2, n] of HEADS) { const used = r2(r.setoff.use.filter((u: any) => u.from === k).reduce((s: number, u: any) => s + u.amt, 0)); if (used > 0) lines.push({ ledger_id: await sysLedger(cl, c, h2 + '_in', 'Input ' + n), cr: used }); }
      const cash = r2(HEADS.reduce((s, [k]) => s + r.setoff.cash[k], 0));
      // QRMP: monthly deposits (PMT-06) in the electronic cash ledger pay the quarter's cash part first, head by head.
      const dep = r.quarter ? await deposits(cl, c, r.gstin, r.months.slice(0, 2)) : null;
      const used = dep ? r2(HEADS.reduce((s, [k]) => s + Math.min(dep[k], r.setoff.cash[k]), 0)) : 0;
      if (used > 0) lines.push({ ledger_id: await sysLedger(cl, c, 'gst_cash', 'Electronic Cash Ledger', 'ca'), cr: used });
      if (cash - used > 0.004) lines.push({ ledger_id: await sysLedger(cl, c, 'gst_payable', 'GST Payable'), cr: r2(cash - used) });
      const v = await saveVoucher(cl, req, c, await voucherType(cl, c, 'journal'), { date: r.to, status: 'posted', lines,
        narration: `GST set-off for ${r.period} (GSTIN ${r.gstin}) from GSTR-3B: ` + HEADS.filter(([k]) => L[k] > 0).map(([k, , n]) => `${n} ${L[k]}`).join(', ') + (cash ? `; cash ${cash}` : '') }, null);
      for (const m of r.months) await cl.query('insert into gst_setoff (company_id, gstin, period, voucher_id, created_by) values ($1,$2,$3,$4,$5)', [c, r.gstin, m, v.id, req.user.id]);
      await audit(cl, req, 'gst_setoff', v.id, 'insert', null, { period: r.period, gstin: r.gstin, cash });
      await cl.query('commit');
      return { id: v.id, number: v.number, cash, from_deposits: used, to_pay: r2(cash - used) };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
}
