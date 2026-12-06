// AI-07 (part 2) Unusual entries and AI-18 Fraud and error guard. Rule-based checks over the books and the audit log;
// each flag says what was seen, why it matters and which entry to open. Nothing is changed.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h } from './common.ts';
import { groupLedgers } from './cashforecast.ts';

type Db = pg.Pool | pg.PoolClient;
type Flag = { code: string; level: 'error' | 'warn' | 'info'; title: string; detail: string; voucher_id?: string | null; number?: string | null; date?: string | null; amount?: number | null; who?: string | null };
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const dmy = (d: string) => d.split('-').reverse().join('-');
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const LIVE = `v.status = 'posted' and not v.is_optional`;

/** AI-07: entries that do not look like the rest of the books. */
export async function anomalies(db: Db, c: string, from: string, to: string): Promise<Flag[]> {
  const F: Flag[] = [];
  const cash = await groupLedgers(db, c, ['cash']); const money = await groupLedgers(db, c, ['cash', 'bank', 'bod']); const parties = await groupLedgers(db, c, ['sd', 'sc']);
  const exp = await groupLedgers(db, c, ['ie', 'de', 'pur', 'di', 'ii', 'sales', 'fa']);
  // 1. Amount far above what a ledger usually sees (5 × median and mean + 4 σ of the 12 months before).
  const lines = (await db.query(`select bl.voucher_id, bl.number, to_char(bl.date,'YYYY-MM-DD') date, bl.ledger_id, l.name ledger, abs(bl.dr - bl.cr)::float amt from book_line bl join ledger l on l.id = bl.ledger_id
    where bl.company_id = $1 and bl.ledger_id = any($2::uuid[]) and bl.date between $3 and $4`, [c, exp, addDays(from, -365), to])).rows;
  const byL = new Map<string, any[]>(); for (const l of lines) (byL.get(l.ledger_id) ?? byL.set(l.ledger_id, []).get(l.ledger_id)!).push(l);
  for (const ls of byL.values()) {
    const past = ls.filter(l => l.date < from).map(l => l.amt); if (past.length < 6) continue;
    const md = median(past), mean = past.reduce((a, x) => a + x, 0) / past.length, sd = Math.sqrt(past.reduce((a, x) => a + (x - mean) ** 2, 0) / past.length);
    for (const l of ls.filter(x => x.date >= from)) if (l.amt > Math.max(5 * md, mean + 4 * sd) && l.amt >= 5000)
      F.push({ code: 'amount_outlier', level: 'warn', title: `Unusually large amount in ${l.ledger}`, detail: `${inr(l.amt)} against a usual ${inr(r2(md))} (${past.length} earlier entries)`, voucher_id: l.voucher_id, number: l.number, date: l.date, amount: l.amt });
  }
  // 2. Journals pairing two ledgers that were never paired before; 3. large round journals.
  const js = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, (select json_agg(json_build_object('l', vl.ledger_id, 'n', ld.name, 'dr', vl.dr::float, 'cr', vl.cr::float)) from voucher_line vl join ledger ld on ld.id = vl.ledger_id where vl.voucher_id = v.id) ls
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and vt.base_type = 'journal' and ${LIVE} and v.date between $2 and $3 and v.doc is null`, [c, from, to])).rows;
  const seen = new Set((await db.query(`select distinct a.ledger_id || '>' || b.ledger_id k from voucher_line a join voucher_line b on b.voucher_id = a.voucher_id and b.cr > 0 join voucher v on v.id = a.voucher_id
    where v.company_id = $1 and a.dr > 0 and v.date < $2 and ${LIVE}`, [c, from])).rows.map((r: any) => r.k));
  for (const j of js) {
    const drs = j.ls.filter((x: any) => x.dr > 0), crs = j.ls.filter((x: any) => x.cr > 0); const tot = r2(drs.reduce((a: number, x: any) => a + x.dr, 0));
    const fresh = drs.flatMap((d: any) => crs.filter((k: any) => !seen.has(d.l + '>' + k.l)).map((k: any) => `${d.n} ← ${k.n}`));
    if (fresh.length && tot >= 10000) F.push({ code: 'new_pair', level: 'info', title: 'Journal between ledgers never paired before', detail: fresh.slice(0, 2).join('; '), voucher_id: j.id, number: j.number, date: j.date, amount: tot });
    if (tot >= 100000 && tot % 10000 === 0) F.push({ code: 'round_journal', level: 'info', title: 'Large round-figure journal', detail: `${inr(tot)}: estimates and adjustments are usually not round; check the working`, voucher_id: j.id, number: j.number, date: j.date, amount: tot });
  }
  // 4. Expense ledgers whose month is more than double their usual month.
  const months = (await db.query(`select bl.ledger_id, l.name, to_char(bl.date,'YYYY-MM') m, sum(bl.dr - bl.cr)::float v from book_line bl join ledger l on l.id = bl.ledger_id join account_group g on g.id = l.group_id
    where bl.company_id = $1 and g.nature = 'E' and bl.date between $2 and $3 group by 1, 2, 3`, [c, addDays(to.slice(0, 7) + '-01', -200), to])).rows;
  const cur = to.slice(0, 7); const byM = new Map<string, any[]>(); for (const r of months) (byM.get(r.ledger_id) ?? byM.set(r.ledger_id, []).get(r.ledger_id)!).push(r);
  for (const rs of byM.values()) {
    const now = rs.find(r => r.m === cur); const prev = rs.filter(r => r.m < cur); if (!now || prev.length < 3) continue;
    const avg = prev.reduce((a, r) => a + r.v, 0) / prev.length;
    if (avg > 0 && now.v > 2 * avg && now.v - avg >= 10000) F.push({ code: 'month_jump', level: 'warn', title: `${now.name} this month is ${Math.round(now.v / avg * 10) / 10} times the usual`, detail: `${inr(r2(now.v))} in ${cur} against an average ${inr(r2(avg))}`, amount: r2(now.v), date: to });
  }
  // 5–6. Cash limits of income-tax: cash paid to one person over ₹10,000 in a day is not allowed as an expense; cash received of ₹2 lakh or more from one person in a day attracts a penalty.
  for (const r of (await db.query(`select o.ledger_id, l.name, to_char(v.date,'YYYY-MM-DD') date, sum(o.dr)::float paid, sum(o.cr)::float got, min(v.number) number, min(v.id::text) vid
      from voucher_line k join voucher v on v.id = k.voucher_id join voucher_line o on o.voucher_id = v.id and o.ledger_id <> k.ledger_id join ledger l on l.id = o.ledger_id
      where v.company_id = $1 and k.ledger_id = any($2::uuid[]) and ${LIVE} and v.date between $3 and $4 and not (o.ledger_id = any($5::uuid[])) group by 1, 2, 3`, [c, cash, from, to, money])).rows) {
    if (r.paid > 10000) F.push({ code: 'cash_payment_limit', level: 'warn', title: `Cash paid to ${r.name} over ₹10,000 in a day`, detail: `${inr(r.paid)} on ${dmy(r.date)}: not allowed as an expense under income-tax unless an exception applies; pay by bank`, voucher_id: r.vid, number: r.number, date: r.date, amount: r.paid });
    if (r.got >= 200000) F.push({ code: 'cash_receipt_limit', level: 'error', title: `Cash of ₹2 lakh or more received from ${r.name} in a day`, detail: `${inr(r.got)} on ${dmy(r.date)}: receiving this in cash attracts a penalty equal to the amount`, voucher_id: r.vid, number: r.number, date: r.date, amount: r.got });
  }
  // 7. Cash in hand below nil on any day.
  for (const r of (await db.query(`select l.name, x.d, x.bal from ledger l, lateral (select to_char(d.date,'YYYY-MM-DD') d, (l.opening_balance + sum(d.dr - d.cr) over (order by d.date))::float bal
      from (select date, sum(dr) dr, sum(cr) cr from book_line where ledger_id = l.id and date <= $3 group by date) d) x where l.id = any($1::uuid[]) and x.d >= $2 and x.bal < -0.5 order by x.d limit 50`, [cash, from, to])).rows.slice(0, 5))
    F.push({ code: 'negative_cash', level: 'error', title: `${r.name} below nil`, detail: `Balance ${inr(r2(r.bal))} on ${dmy(r.d)}: cash cannot be negative; an entry is missing, dated wrong, or cash was spent from elsewhere`, date: r.d, amount: r2(r.bal) });
  // 8. Entries dated on a Sunday (often a typing slip).
  const sun = (await db.query(`select count(*)::int n, min(v.number) number from voucher v where v.company_id = $1 and ${LIVE} and v.date between $2 and $3 and extract(dow from v.date) = 0`, [c, from, to])).rows[0];
  if (sun.n) F.push({ code: 'sunday', level: 'info', title: `${sun.n} entr${sun.n > 1 ? 'ies' : 'y'} dated on a Sunday`, detail: `For example ${sun.number}: check the date if the business is closed on Sundays` });
  return F;
}

/** AI-18: signs of duplicate bills, money going round, changes after filing, odd-hour changes, back-dated entries and shared details. */
export async function fraudChecks(db: Db, c: string, from: string, to: string): Promise<Flag[]> {
  const F: Flag[] = [];
  // 1. Possible duplicate supplier bills: same supplier and total within 10 days, or bill numbers that differ only in punctuation.
  const bills = (await db.query(`select v.id, v.number, v.ref_no, to_char(v.date,'YYYY-MM-DD') date, v.party_ledger_id, l.name party, (v.doc #>> '{totals,total}')::float total
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join ledger l on l.id = v.party_ledger_id where v.company_id = $1 and vt.base_type = 'purchase' and ${LIVE} and v.date between $2 and $3 order by v.date`, [c, addDays(from, -10), to])).rows;
  const norm = (s: string | null) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+/, '');
  for (let i = 0; i < bills.length; i++) for (let k = i + 1; k < bills.length; k++) {
    const a = bills[i], b = bills[k]; if (a.party_ledger_id !== b.party_ledger_id || b.date < from) continue;
    const near = Math.abs(Date.parse(b.date) - Date.parse(a.date)) <= 10 * 864e5;
    if ((near && Math.abs(a.total - b.total) < 0.01) || (norm(a.ref_no) && norm(a.ref_no) === norm(b.ref_no)))
      F.push({ code: 'duplicate_bill', level: 'error', title: `Possible duplicate bill from ${a.party}`, detail: `${b.number} (bill ${b.ref_no}, ${dmy(b.date)}) and ${a.number} (bill ${a.ref_no}, ${dmy(a.date)}) for ${inr(b.total)}`, voucher_id: b.id, number: b.number, date: b.date, amount: b.total });
  }
  // 2. Round-tripping: paid to a party and the same amount (within 2%) received back from it within 30 days, with no sale to it between.
  const pays = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vl.ledger_id, l.name, vl.dr::float amt, vt.base_type from voucher_line vl join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id join ledger l on l.id = vl.ledger_id
    where v.company_id = $1 and vt.base_type in ('payment','receipt') and ${LIVE} and v.date between $2 and $3 and ((vt.base_type = 'payment' and vl.dr > 0) or (vt.base_type = 'receipt' and vl.cr > 0))
      and not exists (select 1 from ledger x join account_group g on g.id = x.group_id where x.id = vl.ledger_id and g.code in ('cash','bank','bod'))`, [c, addDays(from, -30), to])).rows.map((r: any) => ({ ...r, amt: r.base_type === 'payment' ? r.amt : null }));
  const recs = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vl.ledger_id, vl.cr::float amt from voucher_line vl join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and vt.base_type = 'receipt' and ${LIVE} and v.date between $2 and $3 and vl.cr > 0`, [c, from, to])).rows;
  for (const p of pays.filter((x: any) => x.base_type === 'payment' && x.amt >= 25000)) for (const r of recs) {
    if (r.ledger_id !== p.ledger_id || r.date < p.date || Date.parse(r.date) - Date.parse(p.date) > 30 * 864e5 || Math.abs(r.amt - p.amt) > p.amt * 0.02) continue;
    const sale = (await db.query(`select 1 from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'sales' and ${LIVE} and v.date between $3 and $4 limit 1`, [c, p.ledger_id, p.date, r.date])).rowCount;
    if (!sale) F.push({ code: 'round_trip', level: 'warn', title: `Money paid to ${p.name} came back`, detail: `${p.number} paid ${inr(p.amt)} on ${dmy(p.date)}; ${r.number} received ${inr(r.amt)} on ${dmy(r.date)} with no sale between: a loan, a refund, or money going round?`, voucher_id: r.id, number: r.number, date: r.date, amount: r.amt });
  }
  // 3. Sales, credit and debit notes changed or cancelled after that month's GSTR-1 was filed.
  for (const r of (await db.query(`select a.entity_id, a.action, to_char(a.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, u.name who, v.number, to_char(v.date,'YYYY-MM-DD') date, f.d filed
      from audit_log a join voucher v on v.id::text = a.entity_id join voucher_type vt on vt.id = v.voucher_type_id left join app_user u on u.id = a.user_id
      join lateral (select min(done_on) d from compliance_done cd where cd.company_id = v.company_id and cd.key like 'GSTR1|%|' || to_char(v.date,'YYYY-MM')) f on f.d is not null
      where a.company_id = $1 and a.entity = 'voucher' and a.action in ('update','cancel') and vt.base_type in ('sales','creditnote','debitnote') and (a.at at time zone 'Asia/Kolkata')::date > f.d
        and (a.at at time zone 'Asia/Kolkata')::date between $2 and $3`, [c, from, to])).rows)
    F.push({ code: 'edit_after_filing', level: 'error', title: `${r.number} ${r.action === 'cancel' ? 'cancelled' : 'changed'} after its GSTR-1 was filed`, detail: `By ${r.who ?? 'someone'} on ${r.at}; the return shows the old figures: amend in the next GSTR-1`, voucher_id: r.entity_id, number: r.number, date: r.date, who: r.who });
  // 4. Changes at odd hours (10 pm to 6 am, or on Sundays).
  for (const r of (await db.query(`select u.name who, to_char(a.at at time zone 'Asia/Kolkata','YYYY-MM-DD') d, count(*)::int n, min(to_char(a.at at time zone 'Asia/Kolkata','HH24:MI')) first
      from audit_log a left join app_user u on u.id = a.user_id where a.company_id = $1 and a.action in ('insert','update','cancel','delete') and (a.at at time zone 'Asia/Kolkata')::date between $2 and $3
        and (extract(hour from a.at at time zone 'Asia/Kolkata') >= 22 or extract(hour from a.at at time zone 'Asia/Kolkata') < 6 or extract(dow from a.at at time zone 'Asia/Kolkata') = 0) group by 1, 2 order by 2`, [c, from, to])).rows)
    F.push({ code: 'after_hours', level: 'info', title: `${r.n} change${r.n > 1 ? 's' : ''} at an odd hour by ${r.who ?? 'someone'}`, detail: `On ${dmy(r.d)}, first at ${r.first}: fine if expected, worth a look if not`, date: r.d, who: r.who });
  // 5. Entries made more than 30 days after their date.
  for (const r of (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, to_char(v.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') made, u.name who
      from voucher v left join app_user u on u.id = v.created_by where v.company_id = $1 and ${LIVE} and (v.created_at at time zone 'Asia/Kolkata')::date between $2 and $3 and (v.created_at at time zone 'Asia/Kolkata')::date - v.date > 30
      order by v.created_at desc limit 30`, [c, from, to])).rows)
    F.push({ code: 'backdated', level: 'warn', title: `${r.number} entered ${Math.round((Date.parse(r.made) - Date.parse(r.date)) / 864e5)} days after its date`, detail: `Dated ${dmy(r.date)}, entered ${dmy(r.made)} by ${r.who ?? 'someone'}: check it is genuine and in the right period`, voucher_id: r.id, number: r.number, date: r.date, who: r.who });
  // 6. Parties that share a phone, PAN, GSTIN or bank account with another party.
  const L = (await db.query(`select l.id, l.name, nullif(l.pan,'') pan, nullif(l.gstin,'') gstin, nullif(regexp_replace(coalesce(l.contact->>'phone',''),'\\D','','g'),'') phone, nullif(l.bank->>'acno','') acno
    from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code in ('sd','sc')`, [c])).rows;
  for (const k of ['pan', 'phone', 'acno'] as const) {
    const m = new Map<string, any[]>(); for (const l of L) if (l[k]) (m.get(String(l[k]).slice(-10)) ?? m.set(String(l[k]).slice(-10), []).get(String(l[k]).slice(-10))!).push(l);
    for (const [v, ls] of m) if (ls.length > 1 && new Set(ls.map(x => x.gstin || x.id)).size > 1 && !(k === 'pan' && new Set(ls.map(x => x.gstin)).size === ls.length && ls.every(x => x.gstin)))
      F.push({ code: 'shared_details', level: 'warn', title: `${ls.length} parties share the same ${k === 'acno' ? 'bank account' : k === 'pan' ? 'PAN' : 'phone'}`, detail: `${ls.map(x => x.name).join(', ')} (${k === 'pan' ? v : '…' + v.slice(-4)}): one party under two names, or a related party?` });
  }
  // 7. Many cancellations by one person.
  for (const r of (await db.query(`select u.name who, count(*)::int n from audit_log a left join app_user u on u.id = a.user_id where a.company_id = $1 and a.entity = 'voucher' and a.action = 'cancel'
      and (a.at at time zone 'Asia/Kolkata')::date between $2 and $3 group by 1 having count(*) > 5`, [c, from, to])).rows)
    F.push({ code: 'many_cancels', level: 'info', title: `${r.n} entries cancelled by ${r.who ?? 'someone'}`, detail: 'Many cancellations can hide sales or cash taken; look through the list', who: r.who });
  return F;
}

export function registerGuard(app: FastifyInstance, db: pg.Pool) {
  const period = (q: any) => { const to = isDate(q?.to) ? q.to : today(); return { from: isDate(q?.from) ? q.from : addDays(to, -90), to }; };
  const sum = (F: Flag[]) => ({ error: F.filter(f => f.level === 'error').length, warn: F.filter(f => f.level === 'warn').length, info: F.filter(f => f.level === 'info').length });
  const order = { error: 0, warn: 1, info: 2 };
  app.get('/api/insights/anomalies', h(async (req) => { const p = period(req.query); const F = (await anomalies(db, companyOf(req), p.from, p.to)).sort((a, b) => order[a.level] - order[b.level] || String(b.date).localeCompare(String(a.date))); return { ...p, flags: F, counts: sum(F) }; }));
  app.get('/api/insights/guard', h(async (req) => { const p = period(req.query); const F = (await fraudChecks(db, companyOf(req), p.from, p.to)).sort((a, b) => order[a.level] - order[b.level] || String(b.date).localeCompare(String(a.date))); return { ...p, flags: F, counts: sum(F) }; }));
}
