// GST-07 Composition scheme: CMP-08 (quarterly statement and payment of tax on turnover plus reverse-charge tax) and
// posting it to the books. Sales of a composition dealer are bills of supply without tax (invoices.ts); purchase tax is cost.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h } from './common.ts';
import { setting } from './settings.ts';
import { gstinOf, linesOf, sysLedger } from './gst.ts';
import { saveVoucher, voucherType } from './vouchers.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Rule 7: total rate (CGST + SGST, half each) and the turnover it applies to. */
export const COMP_RATE: Record<string, { rate: number; base: 'taxable' | 'all'; name: string }> = {
  trader: { rate: 1, base: 'taxable', name: 'Trader: 1% of the turnover of taxable supplies' },
  manufacturer: { rate: 1, base: 'all', name: 'Manufacturer: 1% of the turnover in the state' },
  restaurant: { rate: 5, base: 'all', name: 'Restaurant service: 5% of the turnover in the state' },
  services: { rate: 6, base: 'all', name: 'Services under section 10(2A): 6% of the turnover in the state' },
};
const HEADS = ['igst', 'cgst', 'sgst', 'cess'] as const;

/** The quarter starting in the given month (April, July, October or January). */
export function quarterOf(q: any) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(q?.quarter ?? ''));
  if (!m || !['04', '07', '10', '01'].includes(m[2])) throw new Bad('Choose the quarter (April to June, July to September, October to December or January to March)');
  const y = +m[1], mo = +m[2]; const last = new Date(Date.UTC(y, mo + 2, 0));
  const months = [0, 1, 2].map(i => { const d = new Date(Date.UTC(y, mo - 1 + i, 1)); return d.toISOString().slice(0, 7); });
  const due = new Date(Date.UTC(y, mo + 2, 18)).toISOString().slice(0, 10);
  return { from: `${m[1]}-${m[2]}-01`, to: last.toISOString().slice(0, 10), months, due, label: `${months[0]} to ${months[2]}` };
}

export async function cmp08(db: Db, c: string, q: any) {
  const reg = await gstinOf(db, c, q?.gstin);
  if (reg.reg_type !== 'composition') throw new Bad(`${reg.gstin} is a regular registration: it files GSTR-1 and GSTR-3B, not CMP-08. Mark the registration as composition on GS01 if it has opted in`);
  const p = quarterOf(q);
  const cat = String(await setting(db, c, 'gst.composition_category') ?? 'trader'); const R = COMP_RATE[cat] ?? COMP_RATE.trader;
  // Outward: bills of supply less credit notes, split taxable and exempt/nil by the item's rate.
  const out = (await db.query(`select v.id, v.number, v.doc, vt.base_type from voucher v join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and not v.is_optional and v.doc is not null and v.doc->'supplier'->>'gstin' = $4
      and (vt.base_type = 'sales' or (vt.base_type = 'creditnote' and v.doc->>'kind' = 'credit_note')) order by v.date, v.number`, [c, p.from, p.to, reg.gstin])).rows;
  let taxable = 0, exempt = 0; let count = 0;
  for (const v of out) {
    const sign = v.base_type === 'creditnote' ? -1 : 1; count++;
    for (const l of await linesOf(db, v)) { if (l.gst_rate > 0) taxable = r2(taxable + sign * l.taxable); else exempt = r2(exempt + sign * l.taxable); }
  }
  const base = R.base === 'taxable' ? taxable : r2(taxable + exempt);
  const half = r2(base * R.rate / 200);
  // Inward supplies on reverse charge: the dealer pays this tax at the normal rate, also through CMP-08.
  const rc = (await db.query(`select vt.base_type, sum(vi.taxable)::float taxable, sum(vi.igst)::float igst, sum(vi.cgst)::float cgst, sum(vi.sgst)::float sgst, sum(vi.cess)::float cess
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id
    where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and not v.is_optional and v.doc is not null and v.doc->'supplier'->>'gstin' = $4 and vi.rcm
      and (vt.base_type = 'purchase' or (vt.base_type = 'debitnote' and v.doc->>'kind' = 'debit_note')) group by vt.base_type`, [c, p.from, p.to, reg.gstin])).rows;
  const rcm: any = { value: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 };
  for (const x of rc) { const s = x.base_type === 'debitnote' ? -1 : 1; rcm.value = r2(rcm.value + s * x.taxable); for (const k of HEADS) rcm[k] = r2(rcm[k] + s * x[k]); }
  const outward = { value: r2(taxable + exempt), igst: 0, cgst: half, sgst: half, cess: 0 };
  const payable: any = { igst: rcm.igst, cgst: r2(half + rcm.cgst), sgst: r2(half + rcm.sgst), cess: rcm.cess };
  const total = r2(HEADS.reduce((s, k) => s + payable[k], 0));
  const posted = (await db.query(`select v.id, v.number from gst_setoff so join voucher v on v.id = so.voucher_id and v.status = 'posted'
    where so.company_id = $1 and so.gstin = $2 and so.period = $3 limit 1`, [c, reg.gstin, p.months[0]])).rows[0] || null;
  return { gstin: reg.gstin, quarter: p.label, from: p.from, to: p.to, months: p.months, due: p.due, category: cat, rule: R.name, rate: R.rate,
    turnover: { taxable, exempt, base, documents: count }, table3: { outward, rcm, payable, total }, posted };
}

export function registerComposition(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/gst/cmp08', h(async (req) => cmp08(db, companyOf(req), req.query)));
  /** Post the quarter's tax: composition tax is a cost (it cannot be collected); reverse-charge tax payable is cleared; all of it to GST Payable for cash. */
  app.post('/api/gst/cmp08/post', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const r = await cmp08(db, c, req.body || {});
    if (r.posted) throw new Bad(`CMP-08 for ${r.quarter} is already posted (${r.posted.number}); cancel it to post again`, 409);
    if (!(r.table3.total > 0)) throw new Bad('No tax payable this quarter: nothing to post');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const o = r.table3.outward, k = r.table3.rcm; const lines: any[] = [];
      const comp = r2(o.cgst + o.sgst);
      if (comp > 0) lines.push({ ledger_id: await compLedger(cl, c), dr: comp });
      for (const [h2, n] of [['igst', 'IGST'], ['cgst', 'CGST'], ['sgst', 'SGST'], ['cess', 'Cess']] as const) if (k[h2] > 0) lines.push({ ledger_id: await sysLedger(cl, c, h2 + '_rcm', n + ' Payable (RCM)'), dr: k[h2] });
      lines.push({ ledger_id: await sysLedger(cl, c, 'gst_payable', 'GST Payable'), cr: r.table3.total });
      const v = await saveVoucher(cl, req, c, await voucherType(cl, c, 'journal'), { date: r.to, status: 'posted', lines,
        narration: `CMP-08 for ${r.quarter} (GSTIN ${r.gstin}): composition tax ${comp} at ${r.rate}% on ${r.turnover.base}` + (r2(k.igst + k.cgst + k.sgst + k.cess) ? `; reverse charge ${r2(k.igst + k.cgst + k.sgst + k.cess)}` : '') + `; due ${r.due}` }, null);
      for (const m of r.months) await cl.query('insert into gst_setoff (company_id, gstin, period, voucher_id, created_by) values ($1,$2,$3,$4,$5)', [c, r.gstin, m, v.id, req.user.id]);
      await audit(cl, req, 'gst_setoff', v.id, 'insert', null, { cmp08: r.quarter, gstin: r.gstin, total: r.table3.total });
      await cl.query('commit');
      return { id: v.id, number: v.number, total: r.table3.total };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
}

async function compLedger(db: Db, c: string) {
  return (await db.query(`select id from ledger where company_id = $1 and system_code = 'comp_tax'`, [c])).rows[0]?.id
    ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, 'comp_tax', 'Composition Tax' from account_group where company_id = $1 and code = 'ie' returning id`, [c])).rows[0].id;
}
