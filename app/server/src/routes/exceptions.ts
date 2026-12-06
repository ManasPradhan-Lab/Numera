// Exception reports: checks a CA would run before signing off the books. Each finding links to the ledger or voucher to fix it.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h } from './common.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
type Finding = { label: string; detail: string; amount?: number; ledger_id?: string; voucher_id?: string; base_type?: string; date?: string };
type Check = { key: string; title: string; why: string; severity: 'high' | 'medium' | 'low'; items: Finding[] };

export function registerExceptions(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/reports/exceptions', h(async (req) => {
    const c = companyOf(req); const q = req.query || {};
    const to = isDate(q.to) ? q.to : new Date().toLocaleDateString('en-CA');
    const from = isDate(q.from) ? q.from : (await db.query(`select to_char(starts_on,'YYYY-MM-DD') d from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, to])).rows[0]?.d ?? to;
    const rows = async (sql: string, p: unknown[] = [c, from, to]) => (await db.query(sql, p)).rows;
    const under = (codes: string) => `(with recursive g(id) as (select id from account_group where company_id = $1 and code in (${codes}) union all select a.id from account_group a join g on a.parent_id = g.id) select id from g)`;
    const checks: Check[] = [];

    // 1. Cash going negative on any day
    const neg = await rows(`
      with cashl as (select id, name, opening_balance ob from ledger where company_id = $1 and group_id in ${under("'cash'")}),
      d as (select bl.ledger_id, bl.date, sum(bl.dr - bl.cr) m from book_line bl where bl.company_id = $1 and bl.ledger_id in (select id from cashl) and bl.date <= $3 group by 1, 2),
      run as (select d.ledger_id, d.date, cashl.ob + sum(d.m) over (partition by d.ledger_id order by d.date) bal from d join cashl on cashl.id = d.ledger_id)
      select r.ledger_id, l.name, to_char(min(r.date),'YYYY-MM-DD') first_date, min(r.bal)::float lowest, count(*)::int days from run r join ledger l on l.id = r.ledger_id
      where r.bal < 0 and r.date >= $2 group by r.ledger_id, l.name`);
    checks.push({ key: 'negcash', title: 'Cash balance goes negative', severity: 'high', why: 'Cash in hand cannot be below zero; usually a receipt is missing or a payment is dated too early.',
      items: neg.map((n: any) => ({ label: n.name, detail: `First on ${n.first_date}; lowest ${n.lowest.toFixed(2)}; ${n.days} day(s) negative`, amount: n.lowest, ledger_id: n.ledger_id, date: n.first_date })) });

    // 2. Parties on the wrong side
    const wrong = await rows(`
      select l.id, l.name, case when l.group_id in ${under("'sd'")} then 'customer' else 'supplier' end kind, t.closing::float bal
      from trial_balance($1, $2, $3) t join ledger l on l.id = t.ledger_id
      where (l.group_id in ${under("'sd'")} and t.closing < 0) or (l.group_id in ${under("'sc'")} and t.closing > 0)`);
    checks.push({ key: 'wrongside', title: 'Customers in credit or suppliers in debit', severity: 'medium', why: 'An advance is fine, but often this is a payment posted to the wrong party or a missing invoice.',
      items: wrong.map((w: any) => ({ label: w.name, detail: `${w.kind === 'customer' ? 'Customer' : 'Supplier'} with a ${w.bal < 0 ? 'credit' : 'debit'} balance of ${Math.abs(w.bal).toFixed(2)}`, amount: w.bal, ledger_id: w.id })) });

    // 3. Registered parties without GSTIN; GSTIN parties without state
    const gst = await rows(`select id, name, gst_treatment, gstin, state_code from ledger where company_id = $1 and (
      (gst_treatment in ('regular','composition','sez','deemed_export') and coalesce(gstin,'') = '') or (party_type is not null and state_code is null))`, [c]);
    checks.push({ key: 'gstin', title: 'Party GST details missing', severity: 'high', why: 'GSTR-1 needs the GSTIN of registered buyers and the state for place of supply.',
      items: gst.map((g: any) => ({ label: g.name, detail: !g.gstin && g.gst_treatment ? `Marked ${g.gst_treatment} but has no GSTIN` : 'No state given', ledger_id: g.id })) });

    // 4. Cash payments over ₹10,000 to one party in a day (Income-tax Act: expense not allowed)
    const cashPay = await rows(`
      with cashl as (select id from ledger where company_id = $1 and group_id in ${under("'cash'")})
      select v.id voucher_id, vt.base_type, to_char(v.date,'YYYY-MM-DD') date, v.number, l.id ledger_id, l.name, sum(x.dr)::float amt
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_line x on x.voucher_id = v.id join ledger l on l.id = x.ledger_id
      where v.company_id = $1 and v.status = 'posted' and v.date between $2 and $3 and x.dr > 0 and x.ledger_id not in (select id from cashl)
        and exists (select 1 from voucher_line y where y.voucher_id = v.id and y.cr > 0 and y.ledger_id in (select id from cashl))
        and l.group_id not in ${under("'bank','bod','cash','cap','loan','dt'")}
      group by v.id, vt.base_type, v.date, v.number, l.id, l.name having sum(x.dr) > 10000 order by v.date`);
    checks.push({ key: 'cash10k', title: 'Cash payments above ₹10,000 in a day', severity: 'high', why: 'Expenses paid in cash above ₹10,000 to one person in a day are not allowed as a deduction (section 40A(3) of the 1961 Act; carried into the Income-tax Act, 2025).',
      items: cashPay.map((x: any) => ({ label: `${x.name} · ${x.number}`, detail: `${x.date}: ${x.amt.toFixed(2)} paid in cash`, amount: x.amt, voucher_id: x.voucher_id, base_type: x.base_type, date: x.date })) });

    // 5. Cash received ₹2,00,000 or more from one person in a day
    const cashRec = await rows(`
      with cashl as (select id from ledger where company_id = $1 and group_id in ${under("'cash'")})
      select l.id ledger_id, l.name, to_char(v.date,'YYYY-MM-DD') date, sum(x.cr)::float amt, min(v.id::text) voucher_id
      from voucher v join voucher_line x on x.voucher_id = v.id join ledger l on l.id = x.ledger_id
      where v.company_id = $1 and v.status = 'posted' and v.date between $2 and $3 and x.cr > 0 and x.ledger_id not in (select id from cashl)
        and exists (select 1 from voucher_line y where y.voucher_id = v.id and y.dr > 0 and y.ledger_id in (select id from cashl))
      group by l.id, l.name, v.date having sum(x.cr) >= 200000`);
    checks.push({ key: 'cash2l', title: 'Cash received ₹2,00,000 or more from one person in a day', severity: 'high', why: 'Receiving ₹2 lakh or more in cash from a person in a day attracts a penalty equal to the amount (section 269ST of the 1961 Act; carried into the Income-tax Act, 2025).',
      items: cashRec.map((x: any) => ({ label: x.name, detail: `${x.date}: ${x.amt.toFixed(2)} received in cash`, amount: x.amt, ledger_id: x.ledger_id, date: x.date })) });

    // 6. Gaps in voucher numbers
    const nums = await rows(`select vt.name type, s.prefix, s.suffix, v.number from voucher v join voucher_type vt on vt.id = v.voucher_type_id join number_series s on s.id = v.series_id
      where v.company_id = $1 and v.number is not null and v.date between $2 and $3 order by vt.name, v.number`);
    const series: Record<string, { type: string; prefix: string; pad: number; seen: Set<number> }> = {};
    for (const n of nums) {
      const k = n.type + n.prefix; const core = n.number.slice(n.prefix.length, n.number.length - (n.suffix?.length || 0));
      const v = parseInt(core, 10); if (!Number.isFinite(v)) continue;
      (series[k] ||= { type: n.type, prefix: n.prefix, pad: core.length, seen: new Set() }).seen.add(v);
    }
    const gaps: Finding[] = [];
    for (const s of Object.values(series)) {
      const max = Math.max(...s.seen), min = Math.min(...s.seen); const miss: string[] = [];
      for (let i = min; i <= max && miss.length < 20; i++) if (!s.seen.has(i)) miss.push(s.prefix + String(i).padStart(s.pad, '0'));
      if (miss.length) gaps.push({ label: s.type, detail: `Missing: ${miss.join(', ')}${miss.length >= 20 ? ' …' : ''}` });
    }
    checks.push({ key: 'gaps', title: 'Gaps in voucher numbering', severity: 'medium', why: 'Numbers should run without gaps; posted vouchers are cancelled, not deleted, so a gap means a number was skipped.', items: gaps });

    // 7. Drafts and journals without narration
    const drafts = await rows(`select v.id, vt.base_type, vt.name type, to_char(v.date,'YYYY-MM-DD') date from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and v.status = 'draft' and v.date <= $2 order by v.date`, [c, to]);
    checks.push({ key: 'drafts', title: 'Draft vouchers not posted', severity: 'low', why: 'Drafts are not in the books until posted.',
      items: drafts.map((d: any) => ({ label: `${d.type} draft`, detail: `Dated ${d.date}`, voucher_id: d.id, base_type: d.base_type, date: d.date })) });
    const nonarr = await rows(`select v.id, v.number, vt.base_type, to_char(v.date,'YYYY-MM-DD') date from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and v.status = 'posted' and vt.base_type in ('journal','revjournal','contra') and coalesce(trim(v.narration),'') = '' and v.date between $2 and $3 order by v.date limit 200`);
    checks.push({ key: 'narration', title: 'Journals without narration', severity: 'low', why: 'Auditors expect every journal to say why it was made.',
      items: nonarr.map((n: any) => ({ label: n.number, detail: `Dated ${n.date}`, voucher_id: n.id, base_type: n.base_type, date: n.date })) });

    // 8. Possible duplicates: same type, date, party and amount
    const dup = await rows(`
      select vt.name type, to_char(v.date,'YYYY-MM-DD') date, p.name party, s.amt::float amt, array_agg(v.number order by v.number) nums, min(v.id::text) id, min(vt.base_type) base_type
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
      join lateral (select sum(dr) amt from voucher_line where voucher_id = v.id) s on true
      where v.company_id = $1 and v.status = 'posted' and v.date between $2 and $3 and v.party_ledger_id is not null
      group by vt.name, v.date, p.name, s.amt having count(*) > 1`);
    checks.push({ key: 'dupes', title: 'Possible duplicate entries', severity: 'medium', why: 'Same type, date, party and amount: check it was not entered twice.',
      items: dup.map((d: any) => ({ label: `${d.type} · ${d.party}`, detail: `${d.date}: ${d.amt.toFixed(2)} in ${d.nums.join(', ')}`, voucher_id: d.id, base_type: d.base_type, date: d.date })) });

    // 9. Opening balance difference
    const od = +(await db.query('select coalesce(sum(opening_balance),0) d from ledger where company_id = $1', [c])).rows[0].d;
    checks.push({ key: 'opening', title: 'Opening balances do not agree', severity: 'high', why: 'Total of debit and credit opening balances must be equal; otherwise the balance sheet will not balance.',
      items: Math.abs(od) > 0.004 ? [{ label: 'Opening difference', detail: `${Math.abs(od).toFixed(2)} ${od > 0 ? 'Dr' : 'Cr'} excess`, amount: od }] : [] });

    const order = { high: 0, medium: 1, low: 2 };
    return { from, to, checks: checks.sort((a, b) => order[a.severity] - order[b.severity] || (b.items.length - a.items.length)),
      summary: { issues: checks.reduce((a, x) => a + x.items.length, 0), clean: checks.filter(x => !x.items.length).length, total: checks.length } };
  }));
}
