// GST-11 QRMP: quarterly GSTR-1 and GSTR-3B with monthly tax deposits (PMT-06) and the optional Invoice Furnishing
// Facility (IFF) for B2B invoices in the first two months. The quarter's set-off (gst.ts) uses the deposits first.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h } from './common.ts';
import { gstinOf, periodOf, gstr1, gstr3b, sysLedger, deposits } from './gst.ts';
import { saveVoucher, voucherType } from './vouchers.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const H = [['iamt', 'igst', 'IGST'], ['camt', 'cgst', 'CGST'], ['samt', 'sgst', 'SGST'], ['csamt', 'cess', 'Cess']] as const;
const four = () => ({ iamt: 0, camt: 0, samt: 0, csamt: 0 });
const tot = (x: any) => r2(H.reduce((s, [k]) => s + (x[k] || 0), 0));
const IFF_LIMIT = 5000000;   // ₹50 lakh of B2B invoices a month
/** States whose quarterly GSTR-3B is due on the 22nd (others the 24th), Notification 76/2020-CT. */
const DUE22 = new Set(['22', '23', '24', '25', '26', '27', '29', '30', '31', '32', '33', '34', '35', '36', '37', '38']);
const day = (month: string, d: number, plus = 1) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + plus, d)).toISOString().slice(0, 10); };
const prevQuarter = (q: string) => { const [y, m] = q.split('-').map(Number); const d = new Date(Date.UTC(y, m - 4, 1)); return d.toISOString().slice(0, 7); };

async function qrmpReg(db: Db, c: string, gstin: unknown) {
  const reg = await gstinOf(db, c, gstin);
  if (reg.return_freq !== 'qrmp') throw new Bad(`${reg.gstin} files monthly. Mark it Quarterly (QRMP) on GS01 if it has opted in (turnover up to ₹5 crore)`);
  return reg;
}

export async function qrmp(db: Db, c: string, q: any) {
  const reg = await qrmpReg(db, c, q?.gstin); const p = periodOf({ quarter: q?.quarter }); if (!p.quarter) throw new Bad('Choose the quarter');
  // Fixed sum method: 35% of the tax paid in cash for the last quarter (worked out from that quarter's figures).
  const last = await gstr3b(db, c, { gstin: reg.gstin, quarter: prevQuarter(q.quarter) });
  const fixed: any = four(); for (const [k] of H) fixed[k] = r2(Math.round(last.setoff.cash[k] * 0.35));
  const months = [];
  for (const m of p.months.slice(0, 2)) {
    const r1 = await gstr1(db, c, { gstin: reg.gstin, period: m });
    const b2b = [...r1.tables.b2b.rows, ...r1.tables.cdnr.rows];
    const value = r2(b2b.reduce((s: number, x: any) => s + (x.cdnr || x.nt_num ? -1 : 1) * x.itms.reduce((a: number, i: any) => a + i.txval, 0), 0));
    const self = await gstr3b(db, c, { gstin: reg.gstin, period: m });
    const paid = (await db.query(`select d.method, d.igst::float iamt, d.cgst::float camt, d.sgst::float samt, d.cess::float csamt, v.number, to_char(v.date,'YYYY-MM-DD') date
      from gst_pmt06 d join voucher v on v.id = d.voucher_id and v.status = 'posted' where d.company_id = $1 and d.gstin = $2 and d.period = $3 order by v.date`, [c, reg.gstin, m])).rows;
    months.push({ month: m, iff: { invoices: r1.tables.b2b.rows.length, notes: r1.tables.cdnr.rows.length, value, over_limit: value > IFF_LIMIT, due: day(m, 13) },
      pmt06: { due: day(m, 25), fixed, fixed_total: tot(fixed), self: self.setoff.cash, self_total: tot(self.setoff.cash), paid, paid_total: r2(paid.reduce((s: number, x: any) => s + tot(x), 0)) } });
  }
  const q3 = await gstr3b(db, c, { gstin: reg.gstin, quarter: q.quarter });
  const dep = await deposits(db, c, reg.gstin, p.months.slice(0, 2));
  const balance: any = four(), excess: any = four();
  for (const [k] of H) { balance[k] = r2(Math.max(0, q3.setoff.cash[k] - dep[k])); excess[k] = r2(Math.max(0, dep[k] - q3.setoff.cash[k])); }
  return { gstin: reg.gstin, quarter: p.quarter, start: q.quarter, months: p.months, from: p.from, to: p.to,
    last_quarter: { quarter: last.quarter, cash: last.setoff.cash, cash_total: tot(last.setoff.cash) }, monthly: months,
    gstr1: { due: day(p.months[2], 13) },
    gstr3b: { due: day(p.months[2], DUE22.has(reg.state_code) ? 22 : 24), cash: q3.setoff.cash, cash_total: tot(q3.setoff.cash), deposits: dep, deposits_total: tot(dep),
      balance, balance_total: tot(balance), excess, excess_total: tot(excess), blockers: q3.blockers, posted: q3.posted } };
}

export function registerQrmp(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/gst/qrmp', h(async (req) => qrmp(db, companyOf(req), req.query)));
  /** PMT-06: pay the month's tax into the electronic cash ledger (a payment voucher from the bank). */
  app.post('/api/gst/qrmp/pmt06', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const reg = await qrmpReg(db, c, b.gstin);
    const p = periodOf({ period: b.period }); if (['03', '06', '09', '12'].includes(p.label.slice(5))) throw new Bad('PMT-06 is for the first two months of a quarter; the third month is paid with GSTR-3B');
    const method = b.method === 'self' ? 'self' : 'fixed';
    const amt: any = {}; for (const [, k, n] of H) { const v = Number(b[k] || 0); if (!(v >= 0) || !Number.isFinite(v)) throw new Bad(`${n}: enter an amount of 0 or more`); amt[k] = r2(v); }
    const total = r2(H.reduce((s, [, k]) => s + amt[k], 0)); if (!(total > 0)) throw new Bad('Enter the tax to deposit');
    const bank = (await db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','cash','bod')`, [b.bank_ledger_id, c])).rows[0];
    if (!bank) throw new Bad('Choose the bank account the tax is paid from');
    const date = typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : p.to;
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const v = await saveVoucher(cl, req, c, await voucherType(cl, c, 'payment'), { date, status: 'posted', lines: [
        { ledger_id: await sysLedger(cl, c, 'gst_cash', 'Electronic Cash Ledger', 'ca'), dr: total }, { ledger_id: bank.id, cr: total }],
        narration: `PMT-06 for ${p.label} (GSTIN ${reg.gstin}, ${method === 'fixed' ? 'fixed sum' : 'self-assessment'} method): ` + H.filter(([, k]) => amt[k]).map(([, k, n]) => `${n} ${amt[k]}`).join(', ') }, null);
      await cl.query(`insert into gst_pmt06 (company_id, gstin, period, method, igst, cgst, sgst, cess, voucher_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [c, reg.gstin, p.label, method, amt.igst, amt.cgst, amt.sgst, amt.cess, v.id, req.user.id]);
      await audit(cl, req, 'gst_pmt06', v.id, 'insert', null, { period: p.label, method, ...amt });
      await cl.query('commit');
      return { id: v.id, number: v.number, total };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
}
