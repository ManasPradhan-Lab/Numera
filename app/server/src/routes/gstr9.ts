// GST-08 GSTR-9 annual return data: the year's figures in the return's tables, built from the same rules as GSTR-1,
// GSTR-3B, the ITC register and the uploaded GSTR-2B files, with tax paid taken from the posted set-off journals.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h } from './common.ts';
import { gstr1, gstr3b, gstinOf, itcRegister } from './gst.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const K = ['txval', 'iamt', 'camt', 'samt', 'csamt'] as const;
const z = () => ({ txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 }) as Record<string, number>;
const add = (a: any, b: any, s = 1) => { for (const k of K) a[k] = r2((a[k] || 0) + s * (b?.[k] || 0)); return a; };
const items = (rows: any[]) => rows.flatMap((r: any) => r.itms || [r]).reduce((a: any, x: any) => add(a, x), z());
const row = (no: string, name: string, x: any): any => ({ no, name, ...Object.fromEntries(K.map(k => [k, r2(x[k] || 0)])) });

export async function gstr9(db: Db, c: string, q: any) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(q?.fy ?? '')); if (!m || +m[2] !== (+m[1] + 1) % 100) throw new Bad('Choose the financial year, like 2026-27');
  const from = `${m[1]}-04-01`, to = `${+m[1] + 1}-03-31`;
  const reg = await gstinOf(db, c, q?.gstin); if (reg.reg_type === 'composition') throw new Bad('A composition dealer files GSTR-4 for the year, not GSTR-9');
  const r1 = await gstr1(db, c, { gstin: reg.gstin, from, to }); const r3 = await gstr3b(db, c, { gstin: reg.gstin, from, to });
  const T = r1.tables; const taxed = (x: any) => x.itms.some((i: any) => i.iamt + i.camt + i.samt + i.csamt > 0);
  const sez = T.b2b.rows.filter((x: any) => x.treat === 'sez'), dexp = T.b2b.rows.filter((x: any) => x.treat === 'deemed_export'), b2b = T.b2b.rows.filter((x: any) => x.treat !== 'sez' && x.treat !== 'deemed_export');
  const rcm = r3.t31.find((x: any) => x.key === 'd');
  const cnTaxed = add(items([...T.cdnr.rows, ...T.cdnur.rows].filter(taxed)), z(), 1);
  const t4 = [
    row('4A', 'Supplies made to unregistered persons (B2C)', add(items(T.b2cl.rows), T.b2cs.rows.reduce((a: any, x: any) => add(a, x), z()))),
    row('4B', 'Supplies made to registered persons (B2B)', items(b2b)),
    row('4C', 'Zero rated supply (export) on payment of tax', items(T.exp.rows.filter(taxed))),
    row('4D', 'Supply to SEZs on payment of tax', items(sez.filter(taxed))),
    row('4E', 'Deemed exports', items(dexp)),
    row('4G', 'Inward supplies on which tax is to be paid on reverse charge', rcm),
    row('4I', 'Credit notes issued (-)', add(z(), cnTaxed, -1)),
  ];
  const n4 = t4.reduce((a: any, x: any) => add(a, x), z()); t4.push(row('4N', 'Supplies and advances on which tax is to be paid (total)', n4));
  const nil = r2(T.nil.rows.reduce((s: number, x: any) => s + x.nil_amt, 0));
  const cnFree = items([...T.cdnr.rows, ...T.cdnur.rows].filter((x: any) => !taxed(x)));
  const t5 = [
    row('5A', 'Zero rated supply (export) without payment of tax', { txval: items(T.exp.rows.filter((x: any) => !taxed(x))).txval }),
    row('5B', 'Supply to SEZs without payment of tax', { txval: items(sez.filter((x: any) => !taxed(x))).txval }),
    row('5D', 'Exempted, nil rated and non-GST supplies', { txval: nil }),
    row('5H', 'Credit notes issued on these (-)', { txval: -cnFree.txval }),
  ];
  const n5 = t5.reduce((s, x) => s + x.txval, 0); t5.push(row('5N', 'Supplies on which no tax is payable (total)', { txval: n5 }));
  const turnover = r2(n4.txval - (rcm?.txval || 0) + n5);

  // Table 6 and 7: credit availed and reversed (blocked credit is availed and reversed under 17(5), as in GSTR-3B).
  const asOn = [to, new Date().toISOString().slice(0, 10)].sort()[0]; const itc = await itcRegister(db, c, { gstin: reg.gstin, from, to, as_on: asOn }); const tt = itc.totals;
  const four = (x: any) => ({ iamt: x.iamt, camt: x.camt, samt: x.samt, csamt: x.csamt });
  const rc = r3.t4.a.find((x: any) => x.key === 'rc');
  const t6 = [
    row('6A', 'Total ITC availed through GSTR-3B (4A)', r3.t4.availed),
    row('6B', 'Inputs (on bills from registered suppliers)', add(four(tt.inputs), four(tt.blocked))),
    row('6B', 'Capital goods', four(tt.capital_goods)), row('6B', 'Input services', four(tt.input_services)),
    row('6C/6D', 'Inward supplies on reverse charge (paid and availed)', rc || {}),
  ];
  const o6 = add(add(add(add(z(), t6[1]), t6[2]), t6[3]), t6[4]); t6.push(row('6O', 'Total ITC availed (6B to 6H)', o6));
  t6.push(row('6J', 'Difference (6A - 6O)', add({ ...add(z(), r3.t4.availed) }, o6, -1)));
  const t7 = [row('7A', 'As per Rule 37 (unpaid after 180 days)', four(tt.rule37)), row('7E', 'As per section 17(5) (blocked)', four(tt.blocked))];
  t7.push(row('7J', 'Net ITC available for use (6O - reversed)', add({ ...o6 }, t7.reduce((a: any, x: any) => add(a, x), z()), -1)));

  // Table 8: credit as per GSTR-2B against credit taken on bills.
  const docs = (await db.query(`select docs from gstr2b where company_id = $1 and gstin = $2 and period between $3 and $4`, [c, reg.gstin, from.slice(0, 7), to.slice(0, 7)])).rows.flatMap((r: any) => r.docs);
  const in2b = docs.filter((d: any) => d.itcavl && !d.rev).reduce((a: any, d: any) => add(a, d, d.kind === 'supplier_credit' ? -1 : 1), z());
  const t8b = add(add(add(z(), t6[1]), t6[2]), t6[3]);
  const t8 = [row('8A', 'ITC as per GSTR-2B (uploaded months)', in2b), row('8B', 'ITC as per 6B above', t8b), row('8D', 'Difference (8A - 8B)', add({ ...add(z(), in2b) }, t8b, -1))];

  // Table 9: tax payable (4N) and how it was paid, from the posted set-off journals of the year.
  const paid = (await db.query(`select l.system_code k, sum(vl.dr)::float dr, sum(vl.cr)::float cr from (select distinct voucher_id from gst_setoff where company_id = $1 and gstin = $2 and period between $3 and $4) so
      join voucher v on v.id = so.voucher_id and v.status = 'posted' join voucher_line vl on vl.voucher_id = v.id join ledger l on l.id = vl.ledger_id group by 1`, [c, reg.gstin, from.slice(0, 7), to.slice(0, 7)])).rows;
  const get = (k: string, side: 'dr' | 'cr') => r2(paid.filter((x: any) => x.k === k).reduce((s: number, x: any) => s + x[side], 0));
  const H = [['iamt', 'igst', 'Integrated tax'], ['camt', 'cgst', 'Central tax'], ['samt', 'sgst', 'State/UT tax'], ['csamt', 'cess', 'Cess']] as const;
  const t9 = H.map(([k, s, n]) => ({ head: n, payable: (n4 as any)[k], settled: r2(get(s + '_out', 'dr') + get(s + '_rcm', 'dr')), itc_used: get(s + '_in', 'cr') }));
  const cash = r2(get('gst_payable', 'cr') + get('gst_cash', 'cr'));
  // Tables 17 and 18: HSN summaries of outward and inward supplies.
  const hsn = new Map<string, any>();
  for (const x of [...r1.hsn.b2b, ...r1.hsn.b2c]) { const k = x.hsn_sc + '|' + x.rt; const y = hsn.get(k) ?? (hsn.set(k, { hsn: x.hsn_sc, uqc: x.uqc, rt: x.rt, qty: 0, ...z() }), hsn.get(k)); y.qty = r2(y.qty + (x.qty || 0)); add(y, x); }
  const inward = (await db.query(`select vi.hsn, vi.uqc, vi.gst_rate::float rt, sum(case when vt.base_type = 'debitnote' then -1 else 1 end * vi.qty)::float qty,
      sum(case when vt.base_type = 'debitnote' then -1 else 1 end * vi.taxable)::float txval, sum(case when vt.base_type = 'debitnote' then -1 else 1 end * vi.igst)::float iamt,
      sum(case when vt.base_type = 'debitnote' then -1 else 1 end * vi.cgst)::float camt, sum(case when vt.base_type = 'debitnote' then -1 else 1 end * vi.sgst)::float samt, sum(case when vt.base_type = 'debitnote' then -1 else 1 end * vi.cess)::float csamt
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id
    where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and not v.is_optional and v.doc->'supplier'->>'gstin' = $4 and (vt.base_type = 'purchase' or (vt.base_type = 'debitnote' and v.doc->>'kind' = 'debit_note'))
    group by 1, 2, 3 order by 1, 3`, [c, from, to, reg.gstin])).rows.map((x: any) => ({ ...x, qty: r2(x.qty), ...Object.fromEntries(K.map(k => [k, r2(x[k])])) }));
  return { gstin: reg.gstin, fy: q.fy, from, to, turnover, t4, t5, t6, t7, t8, t9, cash_paid: cash, t17: [...hsn.values()].sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rt - b.rt), t18: inward,
    months_2b: [...new Set((await db.query(`select period from gstr2b where company_id = $1 and gstin = $2 and period between $3 and $4 order by 1`, [c, reg.gstin, from.slice(0, 7), to.slice(0, 7)])).rows.map((r: any) => r.period))],
    issues: r1.issues };
}

export function registerGstr9(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/gst/gstr9', h(async (req) => gstr9(db, companyOf(req), req.query)));
}
