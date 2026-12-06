// AI-05 Bank suggestions: for a bank statement line that is not in the books yet, suggest the ledger to post it to.
// Three sources, best first: what this company did with similar lines before (learned from matched lines), a party whose
// name is in the description (better still when the amount settles one of its open bills), and common bank words
// (interest, charges, GST and TDS challans, cash withdrawals, rent, salary...). Each suggestion says why.
import type pg from 'pg';
import { pendingBills } from '../routes/vouchers.ts';

type Db = pg.Pool | pg.PoolClient;
export type Line = { id: string; date: string; description: string; ref: string | null; withdrawal: number; deposit: number };
export type Suggestion = { sid: string; ledger_id: string | null; ledger: string; create?: { name: string; group: string }; type: 'receipt' | 'payment' | 'contra';
  confidence: 'high' | 'medium' | 'low'; score: number; reason: string; bill?: string | null };

// Words in bank narrations that say nothing about who or what.
const NOISE = new Set(['NEFT', 'RTGS', 'IMPS', 'UPI', 'CR', 'DR', 'CHQ', 'CHEQUE', 'PAID', 'CLG', 'TRF', 'TRANSFER', 'TO', 'FROM', 'BY', 'INB', 'MB', 'OF', 'THE', 'AND',
  'REF', 'NO', 'TXN', 'PAYMENT', 'RECEIVED', 'DEP', 'INWARD', 'OUTWARD', 'ACH', 'NACH', 'ECS', 'BIL', 'BILLPAY', 'ONL', 'NET', 'BANKING', 'A', 'C', 'AC', 'FT', 'INF', 'INFT', 'NETBANK', 'MOB', 'P2A', 'P2M']);
// Words too common in business names to identify a party on their own.
const GENERIC = new Set(['TRADERS', 'TRADING', 'ENTERPRISES', 'ENTERPRISE', 'SONS', 'AND', 'CO', 'COMPANY', 'PVT', 'PRIVATE', 'LTD', 'LIMITED', 'LLP', 'INDIA', 'INDUSTRIES', 'AGENCIES',
  'AGENCY', 'STORES', 'STORE', 'SUPPLIES', 'SUPPLY', 'SERVICES', 'SERVICE', 'CORPORATION', 'BROTHERS', 'BROS', 'GROUP', 'THE', 'NEW', 'SHREE', 'SHRI', 'SRI', 'M', 'S', 'MS', 'LLC', 'DISTRIBUTORS']);
export const tokens = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').split(' ').filter(w => w && !/\d/.test(w) && !NOISE.has(w));

type Rule = { re: RegExp; side: 'd' | 'w' | 'any'; code?: string; like?: RegExp; groups?: string[]; create?: { name: string; group: string }; reason: string };
const RULES: Rule[] = [
  { re: /\b(ATM|CASH WDL|CASH WITHDRAWAL|SELF)\b/, side: 'w', code: 'cash', reason: 'Cash withdrawn' },
  { re: /\b(CASH DEP|CASH DEPOSIT|BY CASH|CDM)\b/, side: 'd', code: 'cash', reason: 'Cash deposited' },
  { re: /\b(INT|INTEREST)\b/, side: 'd', like: /interest/i, groups: ['ii', 'di'], create: { name: 'Interest Received', group: 'ii' }, reason: 'Interest credited by the bank' },
  { re: /\b(INT|INTEREST)\b/, side: 'w', like: /interest/i, groups: ['ie', 'de'], create: { name: 'Interest Paid', group: 'ie' }, reason: 'Interest charged by the bank' },
  { re: /\b(CHARGES|CHGS|CHG|SMS|AMC|PENALTY|COMMISSION|COMM|FEE|FEES|MIN BAL|DEBIT CARD)\b/, side: 'w', code: 'bank_chg', create: { name: 'Bank Charges', group: 'ie' }, reason: 'Bank charges' },
  { re: /\b(GST|CPIN|GSTN|GST PMT)\b/, side: 'w', code: 'gst_cash', reason: 'GST challan (PMT-06): to the electronic cash ledger' },
  { re: /\b(TDS|ITNS ?281|TAX DEDUCTED)\b/, side: 'w', code: 'tds_pay', reason: 'TDS deposited (challan)' },
  { re: /\b(ADVANCE TAX|ITNS ?280|CBDT)\b/, side: 'w', like: /advance tax|income tax/i, create: { name: 'Advance Tax', group: 'la' }, reason: 'Income tax challan' },
  { re: /\b(SALARY|SALARIES|SAL|WAGES|PAYROLL)\b/, side: 'w', like: /salar|wage/i, groups: ['ie', 'de'], create: { name: 'Salaries', group: 'ie' }, reason: 'Salary paid' },
  { re: /\bRENT\b/, side: 'w', like: /rent/i, groups: ['ie', 'de'], create: { name: 'Rent', group: 'ie' }, reason: 'Rent paid' },
  { re: /\b(ELECTRICITY|MSEDCL|BESCOM|TATA POWER|ADANI ELEC|BSES|TNEB|ELEC)\b/, side: 'w', like: /electric|power/i, groups: ['ie', 'de'], create: { name: 'Electricity Charges', group: 'ie' }, reason: 'Electricity bill' },
  { re: /\b(AIRTEL|JIO|VODAFONE|VI|BSNL|BROADBAND|TELEPHONE|MOBILE BILL)\b/, side: 'w', like: /phone|telephone|internet|mobile/i, groups: ['ie'], create: { name: 'Telephone and Internet', group: 'ie' }, reason: 'Phone or internet bill' },
  { re: /\b(INSURANCE|PREMIUM|LIC)\b/, side: 'w', like: /insurance/i, groups: ['ie'], create: { name: 'Insurance', group: 'ie' }, reason: 'Insurance premium' },
  { re: /\b(EMI|LOAN)\b/, side: 'w', like: /loan/i, groups: ['loan', 'sec', 'uns'], reason: 'Loan instalment' },
];

const conf = (s: number) => s >= 0.85 ? 'high' : s >= 0.65 ? 'medium' : 'low';

export async function suggest(db: Db, c: string, bankId: string, lines: Line[]): Promise<Suggestion[]> {
  if (!lines.length) return [];
  // Every ledger with the codes of its group and the groups above it.
  const ledgers = (await db.query(`with recursive up(gid, id, code, parent_id) as (select g.id, g.id, g.code, g.parent_id from account_group g where g.company_id = $1
      union all select up.gid, p.id, p.code, p.parent_id from up join account_group p on p.id = up.parent_id)
    select l.id, l.name, l.system_code, l.is_bill_wise, array_agg(distinct up.code) filter (where up.code is not null) codes
    from ledger l join up on up.gid = l.group_id where l.company_id = $1 and l.is_active group by l.id`, [c])).rows as { id: string; name: string; system_code: string | null; is_bill_wise: boolean; codes: string[] }[];
  const has = (l: any, ...codes: string[]) => codes.some(k => l.codes?.includes(k));
  // Learned: statement lines matched before, and the one other ledger of their entry.
  const learned = (await db.query(`select s.description, s.deposit > 0 dep, x.ledger_id, l.name
    from bank_statement_line s join voucher_line vl on vl.id = s.matched_line_id join voucher v on v.id = vl.voucher_id and v.status = 'posted'
    join lateral (select array_agg(o.ledger_id) ids from voucher_line o where o.voucher_id = v.id and o.id <> vl.id) o on cardinality(o.ids) = 1
    cross join lateral (select o.ids[1] ledger_id) x join ledger l on l.id = x.ledger_id
    where s.company_id = $1 order by s.txn_date desc limit 2000`, [c])).rows.map((r: any) => ({ ...r, t: new Set(tokens(r.description)) }));
  const parties = ledgers.filter(l => has(l, 'sd', 'sc') && l.id !== bankId).map(l => ({ ...l, t: tokens(l.name).filter(w => w.length >= 3 && !GENERIC.has(w)) })).filter(p => p.t.length);
  const others = ledgers.filter(l => has(l, 'bank', 'bod') && l.id !== bankId);
  const bills = new Map<string, Awaited<ReturnType<typeof pendingBills>>>();

  const out: Suggestion[] = [];
  for (const s of lines) {
    const dep = s.deposit > 0, amt = dep ? s.deposit : s.withdrawal; const text = ' ' + s.description.toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ';
    const words = tokens(s.description); const W = new Set(words);
    const cands: Suggestion[] = [];
    const typeFor = (l: any) => has(l, 'cash', 'bank', 'bod') ? 'contra' : dep ? 'receipt' : 'payment';
    // 1. Learned from earlier lines.
    const seen = new Map<string, { n: number; sim: number; name: string }>();
    for (const h of learned) {
      if (h.dep !== dep || !W.size || !h.t.size) continue;
      const inter = [...W].filter(w => h.t.has(w)).length; const sim = inter / new Set([...W, ...h.t]).size;
      if (sim < 0.5) continue;
      const x = seen.get(h.ledger_id) || { n: 0, sim: 0, name: h.name }; x.n++; x.sim = Math.max(x.sim, sim); seen.set(h.ledger_id, x);
    }
    for (const [lid, x] of seen) { const l = ledgers.find(y => y.id === lid); if (!l) continue;
      cands.push({ sid: s.id, ledger_id: lid, ledger: x.name, type: typeFor(l), score: Math.min(0.97, 0.6 + 0.3 * x.sim + 0.05 * Math.min(x.n, 3)), confidence: 'low',
        reason: `Like ${x.n} earlier line${x.n > 1 ? 's' : ''} posted to ${x.name}` }); }
    // 2. A party named in the description.
    for (const p of parties) {
      const hit = p.t.filter(w => W.has(w)).length; if (!hit || hit / p.t.length < 0.6) continue;
      let score = has(p, dep ? 'sd' : 'sc') ? 0.75 : 0.62; let reason = `${p.name} is named in the description`; let bill: string | null = null;
      if (!bills.has(p.id)) bills.set(p.id, await pendingBills(db, p.id));
      const b = bills.get(p.id)!.find(x => Math.abs(Math.abs(x.pending) - amt) < 0.005);
      if (b) { score += 0.17; bill = b.bill_name; reason += `; the amount settles bill ${b.bill_name}`; }
      cands.push({ sid: s.id, ledger_id: p.id, ledger: p.name, type: typeFor(p), score, confidence: 'low', reason, bill });
    }
    // 3. Own bank accounts named in the description: a transfer between them.
    for (const o of others) { const t = tokens(o.name).filter(w => w.length >= 3 && !['BANK', 'ACCOUNT', 'CURRENT', 'SAVINGS'].includes(w));
      if (t.length && t.every(w => W.has(w))) cands.push({ sid: s.id, ledger_id: o.id, ledger: o.name, type: 'contra', score: 0.8, confidence: 'low', reason: `Transfer with ${o.name}` }); }
    // 4. Common bank words.
    for (const r of RULES) {
      if ((r.side === 'd' && !dep) || (r.side === 'w' && dep) || !r.re.test(text)) continue;
      const l = (r.code && ledgers.find(x => x.system_code === r.code)) || (r.like && ledgers.find(x => r.like!.test(x.name) && (!r.groups || has(x, ...r.groups))));
      if (l) cands.push({ sid: s.id, ledger_id: l.id, ledger: l.name, type: typeFor(l), score: 0.78, confidence: 'low', reason: r.reason });
      else if (r.create) cands.push({ sid: s.id, ledger_id: null, ledger: r.create.name, create: r.create, type: dep ? 'receipt' : 'payment', score: 0.66, confidence: 'low', reason: `${r.reason}; creates the ledger ${r.create.name}` });
      break;
    }
    if (!cands.length) continue;
    // Best per ledger, then best overall; two different ledgers close together lower the confidence.
    cands.sort((a, b) => b.score - a.score);
    const best = { ...cands[0] }; const second = cands.find(x => x.ledger !== best.ledger);
    if (second && best.score - second.score < 0.05) best.score -= 0.15;
    best.score = Math.round(best.score * 100) / 100; best.confidence = conf(best.score);
    out.push(best);
  }
  return out;
}
