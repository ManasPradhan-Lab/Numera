// AI-09 Pre-filing auditor: before GSTR-1 or GSTR-3B for a month, every check in one place with a verdict (Ready to
// file, Review first, Not ready), what each problem means and a fix: one click where Numera can do it (IRNs, item
// rates), otherwise the screen to open. It adds to the GST checks (GQ01): each invoice line's rate against the rate in
// force for its HSN, B2B invoices without IRN, bills not in GSTR-2B, gaps in invoice numbers, entries made after last
// month's return was filed, and a swing against last month.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { gstChecks } from './gstchecks.ts';
import { match2b, periodOf } from './gst.ts';
import { ELIGIBLE } from './einvoice.ts';
import { entryFor, NOTIFICATION, RATE_FROM } from '../lib/hsn.ts';

type Db = pg.Pool | pg.PoolClient;
type Action = { label: string; post?: string; body?: any; go?: string };
type Row = { ref: string; name: string; detail: string; id?: string; inv?: boolean; go?: string; bt?: string };
export type Issue = { code: string; area: string; level: 'error' | 'warn' | 'info'; title: string; fix: string; rows: Row[]; actions: Action[]; returns: ('gstr1' | 'gstr3b')[] };

const r2 = (n: number) => Math.round(n * 100) / 100;
const dmy = (d: string) => d.split('-').reverse().join('-');
const prevMonth = (m: string) => { const [y, mo] = m.split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };
// GST checks that matter only for the input credit side (GSTR-3B).
const ITC_ONLY = new Set(['itc_no_gstin', 'itc_blocked', 'dup_bill', 'ims_rejected']);
const GO: Record<string, string> = { own_gstin: 'GS01', party_gstin: 'LD01', party_type: 'LD01', party_state: 'LD01', item_hsn: 'IT01', item_rate: 'IT01', item_rate_law: 'IT01', ims_rejected: 'IM01', notice_due: 'NT01', plain_gst: 'DB01' };

export async function preFiling(db: Db, c: string, q: any) {
  const p = periodOf(q); if (!/^\d{4}-\d{2}$/.test(p.label)) throw new Bad('Choose the month to check');
  const ret: 'gstr1' | 'gstr3b' = q.ret === 'gstr3b' ? 'gstr3b' : 'gstr1';
  const issues: Issue[] = [];
  const add = (x: Omit<Issue, 'returns'> & { returns?: Issue['returns'] }) => { if (x.rows.length || x.level === 'info') issues.push({ returns: ['gstr1', 'gstr3b'], ...x }); };

  // 1. Everything GST Checks finds.
  const gq = await gstChecks(db, c, { period: p.label });
  for (const k of gq.checks) add({ code: k.code, area: k.area, level: k.level, title: k.title, fix: k.fix, rows: k.rows as Row[], returns: ITC_ONLY.has(k.code) ? ['gstr3b'] : ['gstr1', 'gstr3b'],
    actions: k.code === 'item_rate_law' ? [{ label: 'Apply the Rates in Force', post: '/api/hsn/apply', body: { item_ids: k.rows.map((r: any) => r.id) } }] : GO[k.code] ? [{ label: 'Open', go: GO[k.code] }] : [] });

  // 2. Sales lines billed at a rate other than the one in force for their HSN on the invoice date.
  const lines = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, i.name item, vi.hsn, vi.gst_rate::float rate, v.doc->>'kind' kind, coalesce((v.doc->>'lut')::boolean, false) lut
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id join item i on i.id = vi.item_id
    where v.company_id = $1 and v.date between $2 and $3 and v.date >= $4 and v.status = 'posted' and not v.is_optional and vt.base_type = 'sales' and v.doc->>'kind' in ('tax_invoice','export_invoice')
    order by v.date, v.number`, [c, p.from, p.to, RATE_FROM])).rows;
  const wrong = lines.flatMap((l: any) => { const e = entryFor(l.hsn); return e && !l.lut && e.rate !== l.rate ? [{ ...l, expected: e.rate, desc: e.desc, note: e.note }] : []; });
  add({ code: 'line_rate_law', area: 'Invoices', level: 'error', title: 'Invoices billed at a GST rate other than the rate in force for the HSN',
    fix: 'The rate on the invoice decides the tax in GSTR-1. Correct the item rate (with the date it applies from), then open each invoice and save it again; if the buyer has the invoice, issue a credit or debit note instead.',
    rows: wrong.map((l: any) => ({ ref: l.number, name: `${l.item} (${l.hsn})`, detail: `${dmy(l.date)}: charged ${l.rate}%; ${NOTIFICATION(l.expected)} lists ${l.expected}% for ${l.desc}${l.note ? ` (${l.note})` : ''}`, id: l.id, inv: true })), actions: [] });

  // 3. B2B invoices that need an IRN and have none.
  const einv = (await db.query(`select gstin from gst_registration where company_id = $1 and einvoice_on`, [c])).rows.map((r: any) => r.gstin);
  if (einv.length) {
    const noIrn = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.doc->'party'->>'name' party, (v.doc #>> '{totals,total}')::float total from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and not v.is_optional and ${ELIGIBLE} and v.doc->'supplier'->>'gstin' = any($4)
        and not exists (select 1 from einvoice e where e.voucher_id = v.id and e.status = 'active') order by v.date, v.number`, [c, p.from, p.to, einv])).rows;
    add({ code: 'irn_missing', area: 'Invoices', level: 'error', title: 'B2B invoices and notes without an IRN',
      fix: 'With e-invoicing on, an invoice without an IRN is not a valid tax invoice and the buyer may lose credit. Generate the IRNs before filing (the IRP auto-fills them into GSTR-1).',
      rows: noIrn.map((v: any) => ({ ref: v.number, name: v.party || '', detail: `${dmy(v.date)} · ₹${r2(v.total).toLocaleString('en-IN')}`, id: v.id, inv: true })),
      actions: noIrn.length ? [{ label: `Generate ${noIrn.length} IRN${noIrn.length > 1 ? 's' : ''} (practice)`, post: '/api/einvoice/bulk', body: { ids: noIrn.map((v: any) => v.id) } }, { label: 'Open', go: 'EI01' }] : [] });
  }

  // 4. Gaps in sales invoice numbers (each series): Table 13 of GSTR-1 reports the range and the cancelled ones.
  const nums = (await db.query(`select v.number from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.date between $2 and $3 and vt.base_type = 'sales' and v.number is not null`, [c, p.from, p.to])).rows;
  const series = new Map<string, number[]>();
  for (const { number } of nums) { const m = /^(.*?)(\d+)$/.exec(number); if (!m) continue; if (!series.has(m[1])) series.set(m[1], []); series.get(m[1])!.push(+m[2]); }
  const gaps: Row[] = [];
  for (const [pre, ns] of series) { ns.sort((a, b) => a - b); const w = String(nums.find((x: any) => x.number.startsWith(pre))?.number.slice(pre.length).length || 1);
    for (let k = 1; k < ns.length; k++) if (ns[k] - ns[k - 1] > 1) gaps.push({ ref: `${pre}${String(ns[k - 1] + 1).padStart(+w, '0')}`, name: `${ns[k] - ns[k - 1] - 1} number${ns[k] - ns[k - 1] > 2 ? 's' : ''} missing`, detail: `between ${pre}${String(ns[k - 1]).padStart(+w, '0')} and ${pre}${String(ns[k]).padStart(+w, '0')}` }); }
  add({ code: 'number_gap', area: 'Invoices', level: 'warn', title: 'Gaps in sales invoice numbers', returns: ['gstr1'],
    fix: 'Table 13 (documents issued) shows the first and last number of each series; numbers in between that were never used look like missing invoices. Check whether an invoice was deleted or dated in another month.', rows: gaps, actions: [{ label: 'Open Day Book', go: 'DB01' }] });

  // 5. Last month's entries made after last month's GSTR-1 was filed: they go into this month's return.
  const last = prevMonth(p.label); const lastTo = new Date(Date.parse(p.from) - 864e5).toISOString().slice(0, 10);
  const filed = (await db.query(`select key, to_char(done_on,'YYYY-MM-DD') d from compliance_done where company_id = $1 and key like $2`, [c, `GSTR1|%|${last}`])).rows;
  if (filed.length) {
    const on = filed.map((f: any) => f.d).sort()[0];
    const late = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, to_char(v.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') made, vt.name type
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and vt.base_type in ('sales','creditnote','debitnote')
        and v.doc is not null and (v.created_at at time zone 'Asia/Kolkata')::date > $4 order by v.date`, [c, last + '-01', lastTo, on])).rows;
    add({ code: 'after_filing', area: 'Invoices', level: 'warn', title: `Entries of ${last} made after its GSTR-1 was filed`, returns: ['gstr1'],
      fix: 'They were not in last month\'s GSTR-1. Report them in this month\'s GSTR-1 (with their own dates); tax not paid last month is paid now with interest.',
      rows: late.map((v: any) => ({ ref: v.number, name: v.type, detail: `dated ${dmy(v.date)}, entered ${dmy(v.made)}; GSTR-1 filed ${dmy(on)}`, id: v.id, inv: true })), actions: [] });
  }

  // 6. Credit claimed on bills not (yet) in GSTR-2B.
  if (ret === 'gstr3b') {
    try {
      const m = await match2b(db, c, { period: p.label, gstin: q.gstin });
      if (!m.uploaded) add({ code: 'no_2b', area: 'Input credit', level: 'warn', title: `GSTR-2B for ${p.label} is not imported`, returns: ['gstr3b'],
        fix: 'Credit can be claimed only on bills in GSTR-2B (section 16(2)(aa)). Download the 2B JSON from the portal and import it on G2B1 before filing.', rows: [{ ref: p.label, name: 'GSTR-2B', detail: 'not imported' }], actions: [{ label: 'Import 2B', go: 'G2B1' }] });
      else {
        const only = m.rows.filter((r: any) => r.status === 'In books only'), mis = m.rows.filter((r: any) => r.status === 'Mismatch');
        const tax = (b: any) => r2((b.iamt || 0) + (b.camt || 0) + (b.samt || 0) + (b.csamt || 0));
        add({ code: 'not_in_2b', area: 'Input credit', level: 'warn', title: 'Bills in the books but not in GSTR-2B', returns: ['gstr3b'],
          fix: 'Do not claim this credit yet: claim it in the month the supplier reports the bill. Ask the supplier to file their GSTR-1.',
          rows: only.map((r: any) => ({ ref: r.book.no, name: r.book.party || r.book.ctin, detail: `${r.why.join('; ')} · tax ₹${tax(r.book).toLocaleString('en-IN')}`, id: r.book.id, inv: true })), actions: [{ label: 'Open 2B Match', go: 'G2B1' }] });
        add({ code: 'mismatch_2b', area: 'Input credit', level: 'warn', title: 'Bills that differ from GSTR-2B', returns: ['gstr3b'],
          fix: 'Claim the lower of the two, and ask the supplier to correct their return if your bill is right.',
          rows: mis.map((r: any) => ({ ref: r.book?.no || r.two?.no, name: r.book?.party || r.two?.ctin, detail: r.why.join('; '), id: r.book?.id, inv: !!r.book })), actions: [{ label: 'Open 2B Match', go: 'G2B1' }] });
      }
    } catch { /* no GSTIN yet: GST checks already say so */ }
  }

  // 7. A big change against last month, worth a second look.
  const sum = async (from: string, to: string) => (await db.query(`select coalesce(sum(case when vt.base_type = 'sales' then vi.cgst + vi.sgst + vi.igst + vi.cess end), 0)::float out_tax,
      coalesce(sum(case when vt.base_type = 'purchase' and coalesce(vi.itc, 'eligible') <> 'blocked' and not coalesce(vi.rcm, false) then vi.cgst + vi.sgst + vi.igst + vi.cess end), 0)::float itc
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id
    where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and not v.is_optional`, [c, from, to])).rows[0];
  const now = await sum(p.from, p.to), before = await sum(last + '-01', lastTo);
  const swing: Row[] = [];
  for (const [k, n] of [['out_tax', 'Output tax'], ['itc', 'Input credit']] as const) {
    const a = before[k], b = now[k]; if (a > 0 && Math.abs(b - a) / a > 0.5) swing.push({ ref: n, name: `₹${r2(b).toLocaleString('en-IN')} against ₹${r2(a).toLocaleString('en-IN')} in ${last}`, detail: `${b > a ? 'up' : 'down'} ${Math.round(Math.abs(b - a) / a * 100)}%` });
  }
  add({ code: 'swing', area: 'Last month', level: 'info', title: swing.length ? 'Big change against last month' : 'In line with last month', returns: ['gstr1', 'gstr3b'],
    fix: swing.length ? 'Not an error by itself: check that no invoice or bill is missing or entered twice before filing.' : `Output tax ₹${r2(now.out_tax).toLocaleString('en-IN')} and input credit ₹${r2(now.itc).toLocaleString('en-IN')}, within half of last month.`, rows: swing, actions: [] });

  const mine = issues.filter(i => i.returns.includes(ret));
  const errors = mine.filter(i => i.level === 'error').length, warnings = mine.filter(i => i.level === 'warn').length;
  const order = { error: 0, warn: 1, info: 2 }; mine.sort((a, b) => order[a.level] - order[b.level]);
  return { period: p.label, from: p.from, to: p.to, ret, verdict: errors ? 'not_ready' : warnings ? 'review' : 'ready', errors, warnings, issues: mine };
}

export function registerPreFiling(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/gst/audit', h(async (req) => preFiling(db, companyOf(req), req.query || {})));
  // One-click fix: give items the rate in force for their HSN from 22-09-2025 (earlier invoices keep their rate).
  app.post('/api/hsn/apply', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const ids: string[] = Array.isArray(req.body?.item_ids) ? req.body.item_ids.slice(0, 500).map((x: any) => str(x, 40)) : [];
    if (!ids.length) throw new Bad('Choose the items');
    const items = (await db.query('select id, name, hsn from item where company_id = $1 and id = any($2)', [c, ids])).rows;
    const done: any[] = [];
    for (const it of items) { const e = entryFor(it.hsn); if (!e) continue;
      await db.query(`insert into item_tax (item_id, valid_from, gst_rate, cess_rate) values ($1,$2,$3,0) on conflict (item_id, valid_from) do update set gst_rate = excluded.gst_rate`, [it.id, RATE_FROM, e.rate]);
      await audit(db, req, 'item', it.id, 'update', null, { gst_rate: e.rate, valid_from: RATE_FROM, why: 'rate in force for HSN ' + it.hsn });
      done.push({ id: it.id, name: it.name, rate: e.rate }); }
    return { updated: done.length, items: done };
  }));
}
