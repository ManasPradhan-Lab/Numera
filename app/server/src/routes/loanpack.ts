// AI-22 Loan-ready pack. What a bank asks for when the business applies for a loan or a renewal, in one printable pack:
// company profile, balance sheet and profit and loss (this year to date and last year), the ratios bankers use, 12 months of
// sales, purchases and GST from the books with the GSTR-3B set-off months, each bank account month by month with cheque returns,
// receivables ageing and the largest customers, and existing borrowings. AI writes a covering note for the banker from the same figures.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h } from './common.ts';
import { aiJson, aiStatus } from '../lib/ai.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const SEE = ['owner', 'accountant', 'ca_reviewer', 'viewer'];
const OUT = ['cgst_out', 'sgst_out', 'igst_out', 'cess_out'], IN = ['cgst_in', 'sgst_in', 'igst_in', 'cess_in'];
export const RETURN_WORDS = /\b(RETURN(ED)?|RTN|BOUNCE[D]?|DISHONOU?R(ED)?|INSUFF(ICIENT)?)\b/i;
// BUG-27: a bounce brings a charges line too, and "return" also appears in refunds and tax-return fees: count only the bounce itself.
const NOT_A_BOUNCE = /\b(CHGS?|CHARGES?|FEES?|GST|COMM(ISSION)?|PENALTY)\b|\b(INCOME\s+TAX|TAX|GST|IT|ITR)\s+RETURNS?\b|\bRETURN\s+OF\b|\bITR\b/i;
export const isChequeReturn = (text: string) => RETURN_WORDS.test(text) && !NOT_A_BOUNCE.test(text);

/** The 12 months ending with the month of a date. */
export function last12(to: string) {
  const [y, m] = to.split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 12 + i, 1)); const k = d.toISOString().slice(0, 7);
    const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    return { month: k, from: `${k}-01`, to: end < to ? end : to };
  });
}

export function registerLoanPack(app: FastifyInstance, db: pg.Pool) {
  const get = async (req: any, url: string) => {
    const x = await app.inject({ method: 'GET', url, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const b = x.body ? JSON.parse(x.body) : {}; if (x.statusCode !== 200) throw new Bad(b.error || `${url} failed`, x.statusCode); return b;
  };

  async function pack(req: any) {
    const c = companyOf(req); if (!SEE.includes(req.user.role)) throw new Bad('Your role cannot see this', 403);
    const q = req.query || {}; const to = isDate(q.to) ? q.to : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const fy = (await db.query(`select to_char(starts_on,'YYYY-MM-DD') s, label from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, to])).rows[0];
    if (!fy) throw new Bad('No financial year covers that date');
    const months = last12(to); const from12 = months[0].from;
    const profile = await get(req, '/api/company/profile');
    const gst = (await db.query(`select gstin, reg_type, return_freq, to_char(valid_from,'YYYY-MM-DD') valid_from from gst_registration where company_id = $1 order by valid_from`, [c])).rows;
    const bs = await get(req, `/api/reports/balance-sheet?to=${to}`);
    const pl = await get(req, `/api/reports/profit-loss?from=${fy.s}&to=${to}`);
    const ratios = (await get(req, `/api/reports/ratios?from=${fy.s}&to=${to}`)).ratios;
    const head = (x: any, k: string) => x?.heads?.find((hd: any) => hd.key === k)?.amount ?? 0;
    const statements = {
      balanceSheet: { asOn: bs.asOn, previousAsOn: bs.previous?.asOn ?? null, rows: bs.heads.map((hd: any) => ({ side: hd.side, section: hd.section, label: hd.label, amount: hd.amount, previous: bs.previous ? head(bs.previous, hd.key) : null })),
        liabilities: bs.liabilities, assets: bs.assets, previousTotal: bs.previous ? bs.previous.assets ?? null : null },
      profitLoss: { from: pl.from ?? fy.s, to, previousFrom: pl.previous?.from ?? null, previousTo: pl.previous?.to ?? null,
        rows: pl.heads.map((hd: any) => ({ label: hd.label, amount: hd.amount, previous: pl.previous ? head(pl.previous, hd.key) : null })),
        grossProfit: pl.grossProfit, profit: pl.profit, previousProfit: pl.previous?.profit ?? null, previousGross: pl.previous?.grossProfit ?? null },
    };

    // Monthly trade and GST from the books (GST set-off journals left out so output tax is what the invoices charged).
    const rows = (await db.query(`
      select to_char(bl.date,'YYYY-MM') m,
        sum(case when l.system_code = any($4) then bl.cr - bl.dr else 0 end)::float gst_out,
        sum(case when l.system_code = any($5) then bl.dr - bl.cr else 0 end)::float gst_in
      from book_line bl join ledger l on l.id = bl.ledger_id
      where bl.company_id = $1 and bl.date between $2 and $3 and l.system_code = any($4 || $5)
        and not exists (select 1 from gst_setoff so where so.voucher_id = bl.voucher_id) group by 1`, [c, from12, to, OUT, IN])).rows;
    const sales = (await db.query(`
      select to_char(v.date,'YYYY-MM') m, vt.base_type t, sum(coalesce((v.doc->'totals'->>'taxable')::numeric, (v.doc->'totals'->>'total')::numeric, 0))::float amt, count(*)::int n
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and not v.is_optional and v.doc is not null and vt.base_type in ('sales','purchase','creditnote','debitnote')
      group by 1, 2`, [c, from12, to])).rows;
    const setoffs = new Set((await db.query(`select so.period from gst_setoff so join voucher v on v.id = so.voucher_id where so.company_id = $1 and v.status = 'posted'`, [c])).rows.map((r: any) => r.period));
    const amt = (m: string, t: string) => sales.filter((r: any) => r.m === m && r.t === t).reduce((s: number, r: any) => s + r.amt, 0);
    // Sales and purchases from each month's profit and loss, so entries made as journals count too.
    const plm: Record<string, any> = {};
    for (const x of months) { try { const r = await get(req, `/api/reports/profit-loss?from=${x.from}&to=${x.to}`); plm[x.month] = { sales: head(r, 'rev'), purchases: head(r, 'pur') }; } catch { plm[x.month] = null; } }
    const trade = months.map(({ month }) => {
      const g = rows.find((r: any) => r.m === month); const pm = plm[month];
      return { month, sales: r2(pm ? pm.sales : amt(month, 'sales') - amt(month, 'creditnote')), purchases: r2(pm ? pm.purchases : amt(month, 'purchase') - amt(month, 'debitnote')), invoices: sales.filter((r: any) => r.m === month && r.t === 'sales').reduce((s: number, r: any) => s + r.n, 0),
        gst_out: r2(g?.gst_out || 0), gst_in: r2(g?.gst_in || 0), gst_net: r2((g?.gst_out || 0) - (g?.gst_in || 0)), setoff_posted: gst.length ? setoffs.has(month) : null };
    });
    const tsum = (k: string) => r2(trade.reduce((s, r: any) => s + r[k], 0));
    const tradeTotals = { sales: tsum('sales'), purchases: tsum('purchases'), gst_out: tsum('gst_out'), gst_in: tsum('gst_in'), invoices: trade.reduce((s, r) => s + r.invoices, 0) };

    // Banks: month by month, with cheque returns from the statements.
    const banks = await get(req, '/api/bank/ledgers'); const bankOut: any[] = [];
    for (const b of banks) {
      const L = (await db.query(`select opening_balance::float ob from ledger where id = $1`, [b.id])).rows[0];
      const before = +(await db.query(`select coalesce(sum(dr - cr), 0)::float s from book_line where company_id = $1 and ledger_id = $2 and date < $3`, [c, b.id, from12])).rows[0].s + (L?.ob || 0);
      const mv = (await db.query(`select to_char(date,'YYYY-MM') m, sum(dr)::float cr_in, sum(cr)::float dr_out, count(*)::int n from book_line where company_id = $1 and ledger_id = $2 and date between $3 and $4 group by 1`, [c, b.id, from12, to])).rows;
      const st = (await db.query(`select description, ref, withdrawal::float w, deposit::float d, to_char(txn_date,'YYYY-MM') m from bank_statement_line where company_id = $1 and ledger_id = $2 and txn_date between $3 and $4`, [c, b.id, from12, to])).rows;
      let bal = before; const mrows = months.map(({ month }) => {
        const x = mv.find((r: any) => r.m === month) || { cr_in: 0, dr_out: 0, n: 0 }; const open = bal; bal = r2(bal + x.cr_in - x.dr_out);
        return { month, opening: r2(open), credits: r2(x.cr_in), debits: r2(x.dr_out), closing: bal, entries: x.n, returns: st.filter((s: any) => s.m === month && isChequeReturn(`${s.description} ${s.ref || ''}`)).length };
      });
      const closings = mrows.map(r => r.closing);
      bankOut.push({ id: b.id, name: b.name, account: b.bank?.acno ? '…' + String(b.bank.acno).slice(-4) : null, months: mrows,
        totals: { credits: r2(mrows.reduce((s, r) => s + r.credits, 0)), debits: r2(mrows.reduce((s, r) => s + r.debits, 0)), average: r2(closings.reduce((s, v) => s + v, 0) / 12),
          lowest: Math.min(...closings), returns: mrows.reduce((s, r) => s + r.returns, 0) }, statement_lines: st.length });
    }

    // Receivables, payables and the largest customers.
    const ar = await get(req, `/api/reports/outstanding?side=receivable&to=${to}`); const ap = await get(req, `/api/reports/outstanding?side=payable&to=${to}`);
    const ageing = (o: any) => ({ total: o.totals.balance ?? 0, overdue: o.totals.overdue ?? 0, buckets: o.buckets.map(([k, label]: any) => ({ key: k, label, amount: o.totals[k] ?? 0 })), parties: o.parties.length });
    // UX-31: largest customers from the sales accounts, voucher by voucher, so sales booked by journal count too (credit notes reduce).
    const top = (await db.query(`
      with recursive g(id) as (select id from account_group where company_id = $1 and code = 'sales' union all select a.id from account_group a join g on a.parent_id = g.id),
      rev as (select bl.voucher_id, sum(bl.cr - bl.dr) amt from book_line bl join ledger l on l.id = bl.ledger_id
        where bl.company_id = $1 and bl.date between $2 and $3 and l.group_id in (select id from g) group by 1),
      party as (select distinct on (bl.voucher_id) bl.voucher_id, l.name from book_line bl join ledger l on l.id = bl.ledger_id join account_group ag on ag.id = l.group_id
        where bl.company_id = $1 and bl.date between $2 and $3 and ag.code = 'sd' and bl.voucher_id in (select voucher_id from rev) order by bl.voucher_id, abs(bl.dr - bl.cr) desc)
      select p.name, sum(r.amt)::float amt from rev r join party p on p.voucher_id = r.voucher_id join voucher v on v.id = r.voucher_id
      where v.status = 'posted' and not v.is_optional group by p.name having sum(r.amt) > 0 order by 2 desc limit 5`, [c, from12, to])).rows;
    const allSales = tradeTotals.sales;
    const customers = top.map((t: any) => ({ name: t.name, sales: r2(t.amt), share: allSales ? r2(t.amt / allSales * 100) : null }));

    // Existing borrowings (the balance sheet's borrowing heads, ledger by ledger).
    const borrowings = bs.heads.filter((hd: any) => ['ltb', 'stb'].includes(hd.key)).flatMap((hd: any) => hd.ledgers.map((l: any) => ({ name: l.name, group: l.group, kind: hd.key === 'ltb' ? 'Long-term' : 'Short-term', balance: l.amount })));

    const warnings: string[] = [];
    if (Math.abs(bs.difference) >= 0.01) warnings.push(`The balance sheet does not tie (difference ₹${bs.difference}): fix this before sending.`);
    if ((bs.heldEntries || []).length) warnings.push(`${bs.heldEntries.length} held entries are left out of the figures.`);
    if (!bankOut.length) warnings.push('No bank accounts in the books.');
    for (const b of bankOut) if (!b.statement_lines) warnings.push(`${b.name}: no bank statement imported, so cheque returns cannot be counted.`);
    if (gst.length && trade.some(t => t.sales && !t.setoff_posted && t.month < to.slice(0, 7))) warnings.push('Some months with sales have no GSTR-3B set-off posted: the banker may ask for the filed returns.');
    const lock = (await get(req, '/api/period')).lockDate || null;

    return { asOn: to, fy: { from: fy.s, label: fy.label }, profile: { ...profile, id: undefined }, gst, statements, ratios, trade, tradeTotals, banks: bankOut,
      receivables: ageing(ar), payables: ageing(ap), customers, borrowings, lockDate: lock, warnings };
  }

  app.get('/api/loan-pack', h(async (req) => { const p = await pack(req); const st = await aiStatus(db, companyOf(req)); return { ...p, ai: { ready: st.ready, reason: st.reason } }; }));

  // Covering note for the banker (AI), from the pack's own figures.
  app.post('/api/loan-pack/note', h(async (req) => {
    const p = await pack(req); const b: any = req.body || {};
    const purpose = String(b.purpose || '').trim().slice(0, 500);
    const facts = { company: { name: p.profile.name, constitution: p.profile.constitution, state: p.profile.state }, asOn: p.asOn, fy: p.fy, purpose: purpose || null, amount_sought: Number(b.amount) || null,
      balance_sheet: p.statements.balanceSheet, profit_loss: p.statements.profitLoss, ratios: p.ratios.map((r: any) => ({ name: r.name, value: r.value, unit: r.unit })),
      trade_12_months: p.tradeTotals, monthly_sales: p.trade.map((t: any) => [t.month, t.sales]), banks: p.banks.map((x: any) => ({ name: x.name, ...x.totals })),
      receivables: p.receivables, top_customers: p.customers, borrowings: p.borrowings, warnings: p.warnings };
    const { out } = await aiJson<any>(db, req, 'loan_note', {
      system: `You write the covering note an Indian small business sends its bank with a loan application or renewal, from the figures in its books.
Use only the figures given; do not invent any, and do not promise anything on the business's behalf. Rupee amounts in Indian style (lakh, crore) where you round them.
Be balanced: a banker trusts a note that names its weak points with an explanation. Point out what the ratios show against usual bank comfort levels (current ratio about 1.33, debt-equity under 2-3, interest cover over 2) without overstating.
List the documents the banker will usually also ask for that are not in this pack (filed GST returns, ITRs, audited statements, KYC, property papers for security).`,
      content: [{ type: 'text', text: JSON.stringify(facts) }], effort: 'medium',
      schema: { type: 'object', additionalProperties: false, required: ['summary', 'strengths', 'concerns', 'note', 'documents_to_add'], properties: {
        summary: { type: 'string' }, strengths: { type: 'array', items: { type: 'string' } }, concerns: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['point', 'explain'], properties: { point: { type: 'string' }, explain: { type: 'string' } } } },
        note: { type: 'string' }, documents_to_add: { type: 'array', items: { type: 'string' } } } },
    });
    return { note: out };
  }));
}
