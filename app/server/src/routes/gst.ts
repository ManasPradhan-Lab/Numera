// GST-01 GSTR-1: outward supplies of one GSTIN for a month (or any period), built from sales invoices, credit notes and delivery challans as issued.
// Tables: 4A B2B (with 6B SEZ and 6C deemed exports), 5 B2C large, 6A exports, 7 B2C others, 8 nil rated, 9B credit notes, 12 HSN (B2B and B2C), 13 documents issued.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h } from './common.ts';
import { setting } from './settings.ts';
import { saveVoucher, voucherType } from './vouchers.ts';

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
export function periodOf(q: any) {
  if (typeof q?.period === 'string' && /^\d{4}-\d{2}$/.test(q.period)) {
    const [y, m] = q.period.split('-').map(Number); const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${q.period}-01`, to: `${q.period}-${String(last).padStart(2, '0')}`, label: q.period };
  }
  if (isDate(q?.from) && isDate(q?.to) && q.from <= q.to) return { from: q.from, to: q.to, label: `${q.from} to ${q.to}` };
  throw new Bad('Choose the return period (month)');
}

export async function gstinOf(db: Db, c: string, gstin: unknown) {
  const regs = (await db.query(`select gstin, state_code, reg_type from gst_registration where company_id = $1 order by valid_from`, [c])).rows;
  if (!regs.length) throw new Bad('Add the company’s GSTIN first (GS01 GSTINs and Branches)');
  const r = gstin ? regs.find((x: any) => x.gstin === gstin) : regs[0]; if (!r) throw new Bad('That GSTIN is not one of this company’s');
  return { ...r, all: regs.map((x: any) => x.gstin) };
}

/** Lines of an invoice or note, with its charges (freight, packing…) under the main goods' HSN. */
async function linesOf(db: Db, v: any) {
  const ls = (await db.query(`select vi.hsn, vi.uqc, vi.qty::float qty, vi.factor::float factor, vi.taxable::float taxable, vi.gst_rate::float gst_rate, vi.cgst::float cgst, vi.sgst::float sgst, vi.igst::float igst, vi.cess::float cess, i.name item
    from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = $1 order by vi.line_no`, [v.id])).rows;
  for (const ch of v.doc?.charges || []) ls.push({ hsn: ch.hsn, uqc: ls.find((l: any) => l.hsn === ch.hsn)?.uqc || 'OTH', qty: 0, taxable: ch.taxable, gst_rate: ch.gst_rate, cgst: ch.cgst, sgst: ch.sgst, igst: ch.igst, cess: ch.cess || 0, item: ch.name, charge: true });
  return ls;
}
const byRate = (ls: any[]) => { const m = new Map<number, Amt>(); for (const l of ls) add(m.get(l.gst_rate) ?? (m.set(l.gst_rate, zero()), m.get(l.gst_rate)!), amt(l)); return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([rt, a]) => ({ rt, ...a })); };
const sumRows = (rows: any[]) => rows.reduce((a: Amt, r: any) => add(a, r), zero());
const seriesOf = (n: string) => { const m = /^(.*?)(\d+)$/.exec(n || ''); return m ? { pre: m[1], no: Number(m[2]) } : { pre: n || '', no: 0 }; };

export async function gstr1(db: Db, c: string, q: any) {
  const reg = await gstinOf(db, c, q?.gstin); const p = periodOf(q);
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
  return { gstin: reg.gstin, gstins: reg.all, period: p.label, from: p.from, to: p.to, limit, digits, tables, summary, net,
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
  const t5 = { comp_nil: { inter: 0, intra: 0 }, ngsup: { inter: 0, intra: 0 } };
  const bills: any[] = [];
  for (const v of vs) {
    const ls = await linesOf(db, v); const sign = v.base_type === 'debitnote' ? -1 : 1; const party = v.doc.party || {};
    const svc = (await db.query('select bool_and(i.is_service) s from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = $1', [v.id])).rows[0].s;
    const bucket = party.treatment === 'overseas' ? (svc ? 'imps' : 'impg') : 'other';
    const tax = four(); let free = 0;
    for (const l of ls) { const x = amt(l); if (party.treatment === 'composition' || party.treatment === 'unregistered' || !(x.iamt + x.camt + x.samt + x.csamt)) free = r2(free + x.txval);
      for (const [k] of HEADS) (tax as any)[k] = r2((tax as any)[k] + x[k]); }
    for (const [k] of HEADS) itc[bucket][k] = r2(itc[bucket][k] + sign * (tax as any)[k]);
    if (free) t5.comp_nil[v.doc.intra ? 'intra' : 'inter'] = r2(t5.comp_nil[v.doc.intra ? 'intra' : 'inter'] + sign * free);
    bills.push({ number: v.number, ref_no: v.ref_no, date: v.date, party: party.name, gstin: party.gstin, kind: sign < 0 ? 'Debit note' : 'Bill', ...Object.fromEntries(HEADS.map(([k]) => [k, r2(sign * (tax as any)[k])])) });
  }
  const availed = four(); for (const b of Object.values(itc)) for (const [k] of HEADS) (availed as any)[k] = r2((availed as any)[k] + b[k]);
  const t4 = { a: [
    { key: 'impg', name: '(1) Import of goods', ...itc.impg }, { key: 'imps', name: '(2) Import of services', ...itc.imps },
    { key: 'rc', name: '(3) Inward supplies liable to reverse charge (other than 1 and 2)', ...itc.rc }, { key: 'isd', name: '(4) Inward supplies from ISD', ...itc.isd },
    { key: 'other', name: '(5) All other ITC', ...itc.other }], reversed: four(), net: availed, ineligible: four() };

  // Credit available and set-off. Opening credit: input tax ledgers' balance before the month (after earlier set-offs).
  const bal = async (codes: string[], from: string | null, to: string, excl: boolean) => {
    const rows = (await db.query(`select g.system_code k, sum(bl.dr - bl.cr)::float a from book_line bl join ledger g on g.id = bl.ledger_id
      where bl.company_id = $1 and g.system_code = any($2) and ($3::date is null or bl.date >= $3) and bl.date <= $4 ${excl ? 'and ' + NOT_SETOFF : ''} group by 1`, [c, codes, from, to])).rows;
    const o: any = four(); for (const r of rows) o[{ cgst_in: 'camt', sgst_in: 'samt', igst_in: 'iamt', cess_in: 'csamt' }[r.k as string]!] = r2(r.a); return o; };
  const IN = ['cgst_in', 'sgst_in', 'igst_in', 'cess_in'];
  const dayBefore = new Date(Date.parse(p.from) - 864e5).toISOString().slice(0, 10);
  const opening = await bal(IN, null, dayBefore, false); for (const [k] of HEADS) opening[k] = Math.max(0, opening[k]);
  const booksItc = await bal(IN, p.from, p.to, true);
  const itcDiff = r2(HEADS.reduce((s, [k]) => s + Math.abs(booksItc[k] - (availed as any)[k]), 0));
  const liab: any = four(); for (const [k] of HEADS) liab[k] = r2(Math.max(0, (r1.net as any)[k]));
  const credit: any = four(); for (const [k] of HEADS) credit[k] = r2(opening[k] + (availed as any)[k]);
  const so = setOff(liab, credit);
  const posted = (await db.query(`select so.voucher_id, v.number from gst_setoff so join voucher v on v.id = so.voucher_id where so.company_id = $1 and so.gstin = $2 and so.period = $3 and v.status = 'posted'`, [c, r1.gstin, r1.period])).rows[0] || null;
  const blockers = [...(r1.tie && r1.tie.diff >= 0.01 ? ['Output tax in the books differs from GSTR-1'] : []), ...(itcDiff >= 0.01 ? ['Input tax in the books differs from the purchase bills'] : []),
    ...(!/^\d{4}-\d{2}$/.test(r1.period) ? ['Choose a month'] : [])];
  return { gstin: r1.gstin, period: r1.period, from: p.from, to: p.to, t31, t32, t4, t5, bills, liab, opening, credit, setoff: so, books: { itc: booksItc, itcDiff, outputTie: r1.tie },
    issues: r1.issues, posted, blockers };
}

async function sysLedger(db: Db, c: string, code: string, name: string) {
  return (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id
    ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, $2, $3 from account_group where company_id = $1 and code = 'dt' returning id`, [c, code, name])).rows[0].id;
}

export function registerGst(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/gst/gstr1', h(async (req) => gstr1(db, companyOf(req), req.query)));
  app.get('/api/gst/gstr3b', h(async (req) => gstr3b(db, companyOf(req), req.query)));
  /** Post the month's set-off: output tax ledgers debited, input tax ledgers credited by the credit used, the rest to GST Payable (paid in cash). */
  app.post('/api/gst/gstr3b/setoff', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const r = await gstr3b(db, c, req.body || {});
    if (r.posted) throw new Bad(`The set-off for ${r.period} is already posted (${r.posted.number}); cancel it to post again`, 409);
    if (r.blockers.length) throw new Bad(r.blockers.join('; ') + '. Fix this first', 409);
    const L = r.liab; if (!HEADS.some(([k]) => L[k] > 0)) throw new Bad('No tax payable this month: nothing to set off');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const lines: any[] = [];
      for (const [k, h2, n] of HEADS) if (L[k] > 0) lines.push({ ledger_id: await sysLedger(cl, c, h2 + '_out', 'Output ' + n), dr: L[k] });
      for (const [k, h2, n] of HEADS) { const used = r2(r.setoff.use.filter((u: any) => u.from === k).reduce((s: number, u: any) => s + u.amt, 0)); if (used > 0) lines.push({ ledger_id: await sysLedger(cl, c, h2 + '_in', 'Input ' + n), cr: used }); }
      const cash = r2(HEADS.reduce((s, [k]) => s + r.setoff.cash[k], 0));
      if (cash > 0) lines.push({ ledger_id: await sysLedger(cl, c, 'gst_payable', 'GST Payable'), cr: cash });
      const v = await saveVoucher(cl, req, c, await voucherType(cl, c, 'journal'), { date: r.to, status: 'posted', lines,
        narration: `GST set-off for ${r.period} (GSTIN ${r.gstin}) from GSTR-3B: ` + HEADS.filter(([k]) => L[k] > 0).map(([k, , n]) => `${n} ${L[k]}`).join(', ') + (cash ? `; cash ${cash}` : '') }, null);
      await cl.query('insert into gst_setoff (company_id, gstin, period, voucher_id, created_by) values ($1,$2,$3,$4,$5)', [c, r.gstin, r.period, v.id, req.user.id]);
      await audit(cl, req, 'gst_setoff', v.id, 'insert', null, { period: r.period, gstin: r.gstin, cash });
      await cl.query('commit');
      return { id: v.id, number: v.number, cash };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
}
