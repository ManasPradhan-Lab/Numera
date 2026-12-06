// ACC-09 Interest on overdue amounts. Customers: simple interest at the party's yearly rate (or the company default) on
// each bill still open, from the due date plus grace days to the date chosen. Micro and small suppliers paid late:
// compound interest with monthly rests at three times the RBI bank rate from the day after the agreed days (at most 45;
// 15 when nothing is agreed), MSMED Act section 16; it is not an allowed expense (section 23). Interest can be posted as a
// journal: billed to the customer as a new bill, or provided for the supplier.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, h, str } from './common.ts';
import { setting } from './settings.ts';
import { outstanding } from './outstanding.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const plus = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const dmy = (d: string) => d.split('-').reverse().join('-');

export async function interest(db: Db, c: string, q: any) {
  const side = q.side === 'payable' ? 'payable' : 'receivable';
  const to = isDate(q.to) ? q.to : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const dflt = Number(await setting(db, c, 'acc.overdue_interest')) || 0, bank = Number(await setting(db, c, 'acc.rbi_bank_rate')) || 0;
  const o = await outstanding(db, c, { side, basis: 'due', to });
  const extra = new Map((await db.query('select id, interest_rate::float rate, interest_grace grace from ledger where company_id = $1', [c])).rows.map((r: any) => [r.id, r]));
  const parties: any[] = [];
  for (const p of o.parties as any[]) {
    if (q.party_id && p.id !== q.party_id) continue;
    const x = extra.get(p.id) || {}; const rows: any[] = [];
    if (side === 'receivable') {
      const rate = x.rate ?? dflt; if (!(rate > 0)) continue; const grace = x.grace ?? 0;
      for (const it of p.items) { if (String(it.bill).startsWith('INT/')) continue; const from = plus(it.due, grace + 1); const d = days(from, to) + 1; if (d <= 0) continue;
        rows.push({ bill: it.bill, date: it.date, due: it.due, from, days: d, amount: it.amount, rate, interest: r2(it.amount * rate / 100 * d / 365) }); }
    } else {
      if (p.msmeLimit == null || !(bank > 0)) continue; const rate = 3 * bank;
      for (const it of p.items) { if (String(it.bill).startsWith('INT/')) continue; const from = plus(it.date, p.msmeLimit + 1); const d = days(from, to) + 1; if (d <= 0) continue;
        rows.push({ bill: it.bill, date: it.date, due: plus(it.date, p.msmeLimit), from, days: d, amount: it.amount, rate, interest: r2(it.amount * (Math.pow(1 + rate / 1200, d * 12 / 365) - 1)) }); }
    }
    if (rows.length) parties.push({ id: p.id, name: p.name, msme: p.msme, rows, amount: r2(rows.reduce((a, r) => a + r.amount, 0)), interest: r2(rows.reduce((a, r) => a + r.interest, 0)) });
  }
  parties.sort((a, b) => b.interest - a.interest);
  return { side, to, rate: side === 'receivable' ? dflt : 3 * bank, bankRate: bank, parties, total: r2(parties.reduce((a, p) => a + p.interest, 0)) };
}

export function registerInterest(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/interest', h(async (req) => interest(db, companyOf(req), req.query || {})));
  app.post('/api/interest/post', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const r = await interest(db, c, { side: b.side, to: b.to, party_id: str(b.party_id, 40) });
    const p = r.parties[0]; if (!p || !(p.interest > 0)) throw new Bad('No interest due for this party on that date');
    const narration = `Interest on overdue bills to ${dmy(r.to)}`;
    if ((await db.query(`select 1 from voucher v join voucher_line vl on vl.voucher_id = v.id where v.company_id = $1 and vl.ledger_id = $2 and v.status = 'posted' and v.narration = $3`, [c, p.id, narration])).rowCount)
      throw new Bad(`Interest to ${dmy(r.to)} is already posted for ${p.name}`, 409);
    // The interest ledger: found by name, or made under Indirect Incomes / Indirect Expenses.
    const [name, group] = r.side === 'receivable' ? ['Interest on Late Payment Received', 'ii'] : ['Interest on Delayed MSME Payments', 'ie'];
    let led = (await db.query('select id from ledger where company_id = $1 and lower(name) = lower($2)', [c, name])).rows[0]?.id;
    const call = async (method: 'POST', url: string, payload: any) => { const x = await app.inject({ method, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
      const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body; };
    if (!led) { const g = (await db.query('select id from account_group where company_id = $1 and code = $2', [c, group])).rows[0]; led = (await call('POST', '/api/ledgers', { name, group_id: g.id })).id; }
    const bill = (await db.query('select is_bill_wise from ledger where id = $1', [p.id])).rows[0].is_bill_wise;
    const amt = p.interest;
    const partyLine: any = { ledger_id: p.id, [r.side === 'receivable' ? 'dr' : 'cr']: amt };
    if (bill) partyLine.bills = [{ ref_type: 'new', bill_name: `INT/${r.to.replace(/-/g, '')}`, amount: amt, due_date: r.side === 'receivable' ? r.to : undefined }];
    const v = await call('POST', '/api/vouchers', { type: 'journal', date: r.to, narration, lines: r.side === 'receivable' ? [partyLine, { ledger_id: led, cr: amt }] : [{ ledger_id: led, dr: amt }, partyLine] });
    return { voucher_id: v.id, number: v.number, amount: amt, party: p.name };
  }));
}
