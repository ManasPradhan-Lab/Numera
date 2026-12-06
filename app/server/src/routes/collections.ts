// SAL-15 Collections dashboard: receivables, overdue, days sales outstanding, money in, promises to pay and follow-ups in one place.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, num, h } from './common.ts';
import { outstanding } from './outstanding.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const r2 = (n: number) => Math.round(n * 100) / 100;
const minus = (d: string, n: number) => new Date(Date.parse(d) - n * 864e5).toISOString().slice(0, 10);

/** Promises with what was received from the party between the promise and its date: kept, part kept, broken or open. */
async function promises(db: pg.Pool, c: string, to: string, ledger: string | null = null) {
  const rows = (await db.query(`select p.id, p.ledger_id, l.name party, to_char(p.promised_on,'YYYY-MM-DD') promised_on, to_char(p.pay_by,'YYYY-MM-DD') pay_by, p.amount::float amount, p.note, u.name by,
      coalesce((select sum(b.cr) from book_line b where b.ledger_id = p.ledger_id and b.base_type in ('receipt','contra','journal') and b.date between p.promised_on and least(p.pay_by, $2::date)), 0)::float received
    from payment_promise p join ledger l on l.id = p.ledger_id left join app_user u on u.id = p.created_by
    where p.company_id = $1 and not p.withdrawn and p.promised_on <= $2 and ($3::uuid is null or p.ledger_id = $3) order by p.pay_by desc`, [c, to, ledger])).rows;
  for (const p of rows) p.state = p.received >= p.amount - 0.004 ? 'kept' : p.pay_by >= to ? (p.received > 0 ? 'part paid' : 'open') : p.received > 0 ? 'part kept' : 'broken';
  return rows;
}

export function registerCollections(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/collections', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : today();
    const o = await outstanding(db, c, { side: 'receivable', to, basis: 'due' });
    const sum = async (q: string, a: any[]) => +((await db.query(q, a)).rows[0].v || 0);
    const sales90 = await sum(`select coalesce(sum(b.dr),0)::float v from book_line b join ledger l on l.id = b.ledger_id join account_group g on g.id = l.group_id
      where b.company_id = $1 and b.base_type = 'sales' and g.code = 'sd' and b.date between $2 and $3`, [c, minus(to, 89), to]);
    const inQ = `select coalesce(sum(b.cr),0)::float v from book_line b join ledger l on l.id = b.ledger_id join account_group g on g.id = l.group_id
      where b.company_id = $1 and b.base_type = 'receipt' and g.code = 'sd' and b.date between $2 and $3`;
    const monthStart = to.slice(0, 8) + '01';
    const collected = { month: await sum(inQ, [c, monthStart, to]), last30: await sum(inQ, [c, minus(to, 29), to]), prev30: await sum(inQ, [c, minus(to, 59), minus(to, 30)]) };
    const ps = await promises(db, c, to);
    const live = ps.filter(p => ['open', 'part paid'].includes(p.state));
    const week = minus(to, -6);
    const fu = (await db.query(`select distinct on (r.ledger_id) r.ledger_id, to_char(r.reminded_on,'YYYY-MM-DD') reminded_on, r.channel, r.level, to_char(r.next_on,'YYYY-MM-DD') next_on
      from party_reminder r where r.company_id = $1 and r.reminded_on <= $2 order by r.ledger_id, r.reminded_on desc, r.created_at desc`, [c, to])).rows;
    const parties = o.parties.filter((p: any) => p.balance > 0.004).map((p: any) => {
      const f = fu.find((x: any) => x.ledger_id === p.id); const pr = live.find(x => x.ledger_id === p.id);
      return { id: p.id, name: p.name, phone: p.phone, balance: p.balance, overdue: p.overdue, oldest: Math.max(0, ...p.items.filter((i: any) => i.days > 0).map((i: any) => i.days)),
        last: f ? { on: f.reminded_on, channel: f.channel, level: f.level } : null, next_on: f?.next_on || null, promise: pr ? { pay_by: pr.pay_by, amount: pr.amount, received: pr.received } : null,
        action: pr && pr.pay_by <= to ? 'Promise due' : p.overdue > 0.004 && (!f || !f.next_on || f.next_on <= to) ? 'Follow up' : null };
    }).sort((a: any, b: any) => Number(!!b.action) - Number(!!a.action) || b.overdue - a.overdue);
    const T = o.totals;
    return { to, receivable: r2(T.balance), overdue: r2(T.overdue), overduePct: T.balance > 0 ? Math.round(T.overdue / T.balance * 1000) / 10 : 0,
      dso: sales90 > 0 ? Math.round(T.balance / (sales90 / 90)) : null, sales90: r2(sales90), collected,
      buckets: o.buckets.map(([k, label]: any) => ({ key: k, label, amount: r2(T[k] || 0) })),
      promises: { dueThisWeek: r2(live.filter(p => p.pay_by <= week).reduce((a, p) => a + p.amount - p.received, 0)), open: live.length,
        broken: ps.filter(p => p.state === 'broken' && p.pay_by >= minus(to, 30)).length, keptPct: (() => { const done = ps.filter(p => p.pay_by < to); return done.length ? Math.round(done.filter(p => p.state === 'kept').length / done.length * 100) : null; })() },
      actionsToday: parties.filter((p: any) => p.action).length, parties };
  }));

  app.get('/api/collections/promises', h(async (req) => promises(db, companyOf(req), isDate(req.query?.to) ? req.query.to : today(), req.query?.ledger_id || null)));

  app.post('/api/collections/promises', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    const L = (await db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [b.ledger_id, c])).rows[0];
    if (!L) throw new Bad('Choose the customer');
    const on = isDate(b.promised_on) ? b.promised_on : today();
    if (!isDate(b.pay_by)) throw new Bad('Enter the date they promised to pay by'); if (b.pay_by < on) throw new Bad('The promised date cannot be before today');
    const amount = num(b.amount); if (!(amount > 0)) throw new Bad('Enter the amount promised');
    const r = (await db.query(`insert into payment_promise (company_id, ledger_id, promised_on, pay_by, amount, note, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [c, L.id, on, b.pay_by, amount, str(b.note, 300) || null, req.user.id])).rows[0];
    await audit(db, req, 'ledger', L.id, 'update', null, { promise: { pay_by: b.pay_by, amount } });
    return { id: r.id };
  }));
  app.post('/api/collections/promises/:id/withdraw', h(async (req) => {
    mustEdit(req, 'sales'); const r = (await db.query(`update payment_promise set withdrawn = true where id = $1 and company_id = $2 returning id`, [req.params.id, companyOf(req)])).rows[0];
    if (!r) throw new Bad('No such promise', 404); return { ok: true };
  }));
}
