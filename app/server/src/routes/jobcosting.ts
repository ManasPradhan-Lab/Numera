// ACC-19 Cost categories and job costing. Categories say which lines may be split over their centres (income and expense,
// and optionally asset and liability lines such as work in progress). A cost centre can be a job: with a contract value,
// a cost budget, a customer and open/closed status. Reports: income, expense and net per cost centre for a period
// (with what is not allocated), the ledgers and entries behind one centre, and job profit against budget.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
// Allocations on lines that count in the books (same rule as the book_line view).
const BOOKED = `cost_allocation a join voucher_line vl on vl.id = a.voucher_line_id join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
  and v.status = 'posted' and not v.is_optional and vt.affects_books`;
const numOrNull = (v: unknown) => v === '' || v == null ? null : r2(Number(v));

async function period(db: pg.Pool, c: string, q: any) {
  if (isDate(q?.from) && isDate(q?.to)) return { from: q.from as string, to: q.to as string };
  const f = (await db.query(`select to_char(starts_on,'YYYY-MM-DD') f, to_char(ends_on,'YYYY-MM-DD') t from fiscal_year where company_id = $1 and current_date between starts_on and ends_on
    union all (select to_char(starts_on,'YYYY-MM-DD'), to_char(ends_on,'YYYY-MM-DD') from fiscal_year where company_id = $1 order by 1 desc) limit 1`, [c])).rows[0];
  return { from: f?.f || '2000-01-01', to: f?.t || '2999-12-31' };
}

/** Allocated amounts per cost centre for a period, split into income, expense and other (balance sheet) lines. */
export async function costByCentre(db: pg.Pool | pg.PoolClient, c: string, from: string, to: string) {
  const rows = (await db.query(`
    select a.cost_centre_id id, g.nature, sum(case when vl.dr > 0 then a.amount else -a.amount end)::float net_dr
    from ${BOOKED} join ledger l on l.id = vl.ledger_id join account_group g on g.id = l.group_id
    where v.company_id = $1 and v.date between $2 and $3 group by 1, 2`, [c, from, to])).rows;
  const m = new Map<string, { income: number; expense: number; other: number }>();
  for (const r of rows) { const x = m.get(r.id) || { income: 0, expense: 0, other: 0 };
    if (r.nature === 'I') x.income = r2(x.income - r.net_dr); else if (r.nature === 'E') x.expense = r2(x.expense + r.net_dr); else x.other = r2(x.other + r.net_dr); m.set(r.id, x); }
  return m;
}

export function registerJobCosting(app: FastifyInstance, db: pg.Pool) {
  // ---------- categories ----------
  app.get('/api/cost-categories', h(async (req) => (await db.query(`select cat.id, cat.name, cat.for_revenue, cat.for_other,
      (select count(*)::int from cost_centre cc where cc.category_id = cat.id) centres from cost_category cat where cat.company_id = $1 order by cat.name`, [companyOf(req)])).rows));

  app.post('/api/cost-categories', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 60); if (!name) throw new Bad('Give the category a name');
    if (!b.for_revenue && !b.for_other) throw new Bad('Allow at least income and expense lines, or asset and liability lines');
    const dupe = (await db.query('select id from cost_category where company_id = $1 and lower(name) = lower($2) and id::text is distinct from $3', [c, name, b.id || null])).rows[0];
    if (dupe) throw new Bad(`There is already a category called ${name}`, 409);
    const r = b.id ? (await db.query('update cost_category set name = $3, for_revenue = $4, for_other = $5 where id = $1 and company_id = $2 returning *', [b.id, c, name, !!b.for_revenue, !!b.for_other])).rows[0]
      : (await db.query('insert into cost_category (company_id, name, for_revenue, for_other) values ($1,$2,$3,$4) returning *', [c, name, !!b.for_revenue, !!b.for_other])).rows[0];
    if (!r) throw new Bad('No such category', 404);
    await audit(db, req, 'cost_category', r.id, b.id ? 'update' : 'insert', null, r); return r;
  }));

  app.delete('/api/cost-categories/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    if ((await db.query('select 1 from cost_centre where category_id = $1 and company_id = $2 limit 1', [req.params.id, c])).rowCount) throw new Bad('Move or delete its cost centres first', 409);
    const r = (await db.query('delete from cost_category where id = $1 and company_id = $2 returning *', [req.params.id, c])).rows[0];
    if (!r) throw new Bad('No such category', 404);
    await audit(db, req, 'cost_category', r.id, 'delete', r, null); return { ok: true };
  }));

  // ---------- change a cost centre (incl. job details) ----------
  app.put('/api/cost-centres/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const old = (await db.query('select * from cost_centre where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!old) throw new Bad('No such cost centre', 404);
    const name = str(b.name ?? old.name, 80); if (!name) throw new Bad('Cost centre name is needed');
    let cat = old.category_id;
    if (b.category_id) { cat = (await db.query('select id from cost_category where id = $1 and company_id = $2', [b.category_id, c])).rows[0]?.id; if (!cat) throw new Bad('Choose a category of this company'); }
    let parent = old.parent_id;
    if (b.parent_id !== undefined) {
      parent = b.parent_id ? (await db.query('select id from cost_centre where id = $1 and company_id = $2', [b.parent_id, c])).rows[0]?.id : null;
      // no loops: the new parent must not be this centre or below it
      if (parent && (await db.query(`with recursive up(id, parent_id) as (select id, parent_id from cost_centre where id = $1 union all select cc.id, cc.parent_id from cost_centre cc join up on cc.id = up.parent_id) select 1 from up where id = $2`, [parent, old.id])).rowCount)
        throw new Bad('A cost centre cannot be under itself');
    }
    const cust = b.customer_ledger_id ? (await db.query('select id from ledger where id = $1 and company_id = $2', [b.customer_ledger_id, c])).rows[0]?.id : null;
    if (b.customer_ledger_id && !cust) throw new Bad('Choose a customer of this company');
    const budget = numOrNull(b.job_budget), value = numOrNull(b.job_value);
    if ((budget != null && !(budget >= 0)) || (value != null && !(value >= 0))) throw new Bad('Budget and contract value cannot be negative');
    const r = (await db.query(`update cost_centre set name = $3, category_id = $4, parent_id = $5, is_job = $6, job_budget = $7, job_value = $8, customer_ledger_id = $9, starts_on = $10, notes = $11
      where id = $1 and company_id = $2 returning *`, [old.id, c, name, cat, parent, !!b.is_job, budget, value, cust, isDate(b.starts_on) ? b.starts_on : null, str(b.notes, 500) || null])).rows[0];
    await audit(db, req, 'cost_centre', r.id, 'update', old, r); return r;
  }));

  app.post('/api/jobs/:id/status', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const close = req.body?.status === 'closed';
    const old = (await db.query('select * from cost_centre where id = $1 and company_id = $2 and is_job', [req.params.id, c])).rows[0];
    if (!old) throw new Bad('No such job', 404);
    const on = close ? (isDate(req.body?.on) ? req.body.on : new Date().toLocaleDateString('en-CA')) : null;
    if (close) {
      const later = (await db.query(`select v.number, to_char(v.date,'DD-MM-YYYY') d from cost_allocation a join voucher_line vl on vl.id = a.voucher_line_id join voucher v on v.id = vl.voucher_id
        where a.cost_centre_id = $1 and v.status <> 'cancelled' and v.date > $2 order by v.date limit 1`, [old.id, on])).rows[0];
      if (later) throw new Bad(`${later.number || 'An entry'} of ${later.d} is booked to this job after ${on}; close it from a later date`, 409);
    }
    const r = (await db.query(`update cost_centre set job_status = $2, closed_on = $3 where id = $1 returning *`, [old.id, close ? 'closed' : 'open', on])).rows[0];
    await audit(db, req, 'cost_centre', r.id, 'update', { job_status: old.job_status }, { job_status: r.job_status, closed_on: on }); return r;
  }));

  // ---------- reports ----------
  app.get('/api/cost-report', h(async (req) => {
    const c = companyOf(req); const { from, to } = await period(db, c, req.query);
    const cats = (await db.query('select id, name, for_revenue, for_other from cost_category where company_id = $1 order by name', [c])).rows;
    const centres = (await db.query(`select cc.id, cc.name, cc.parent_id, cc.category_id, cc.is_job, cc.job_status from cost_centre cc where cc.company_id = $1 order by cc.name`, [c])).rows;
    const m = await costByCentre(db, c, from, to);
    // income and expense in the books for the period, to show how much is not allocated in each category
    const tot = (await db.query(`select coalesce(sum(case when g.nature = 'I' then bl.cr - bl.dr end), 0)::float income, coalesce(sum(case when g.nature = 'E' then bl.dr - bl.cr end), 0)::float expense
      from book_line bl join ledger l on l.id = bl.ledger_id join account_group g on g.id = l.group_id where bl.company_id = $1 and bl.date between $2 and $3`, [c, from, to])).rows[0];
    const kids = (id: string): string[] => [id, ...centres.filter((x: any) => x.parent_id === id).flatMap((x: any) => kids(x.id))];
    const out = cats.map((cat: any) => {
      const list = centres.filter((x: any) => x.category_id === cat.id).map((x: any) => {
        const own = m.get(x.id) || { income: 0, expense: 0, other: 0 };
        const all = kids(x.id).map(k => m.get(k) || { income: 0, expense: 0, other: 0 }).reduce((a, y) => ({ income: r2(a.income + y.income), expense: r2(a.expense + y.expense), other: r2(a.other + y.other) }), { income: 0, expense: 0, other: 0 });
        return { id: x.id, name: x.name, parent_id: x.parent_id, is_job: x.is_job, job_status: x.job_status, own, ...all, net: r2(all.income - all.expense) };
      });
      const top = list.filter((x: any) => !x.parent_id || !list.some((y: any) => y.id === x.parent_id));
      const alloc = top.reduce((a: any, x: any) => ({ income: r2(a.income + x.income), expense: r2(a.expense + x.expense) }), { income: 0, expense: 0 });
      return { id: cat.id, name: cat.name, for_revenue: cat.for_revenue, for_other: cat.for_other, centres: list,
        unallocated: cat.for_revenue ? { income: r2(tot.income - alloc.income), expense: r2(tot.expense - alloc.expense) } : null };
    });
    return { from, to, books: { income: r2(tot.income), expense: r2(tot.expense) }, categories: out };
  }));

  app.get('/api/cost-centres/:id/entries', h(async (req) => {
    const c = companyOf(req); const { from, to } = await period(db, c, req.query);
    const cc = (await db.query('select id, name from cost_centre where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!cc) throw new Bad('No such cost centre', 404);
    const ids = (await db.query(`with recursive d(id) as (select $1::uuid union all select x.id from cost_centre x join d on x.parent_id = d.id) select id from d`, [cc.id])).rows.map((x: any) => x.id);
    const rows = (await db.query(`select v.id voucher_id, v.number, to_char(v.date,'YYYY-MM-DD') date, vt.base_type, l.name ledger, g.nature, x.name centre, v.narration,
        case when vl.dr > 0 then a.amount else 0 end::float dr, case when vl.cr > 0 then a.amount else 0 end::float cr
      from ${BOOKED} join cost_centre x on x.id = a.cost_centre_id join ledger l on l.id = vl.ledger_id join account_group g on g.id = l.group_id
      where v.company_id = $1 and a.cost_centre_id = any($2::uuid[]) and v.date between $3 and $4 order by v.date, v.number`, [c, ids, from, to])).rows;
    const led = new Map<string, any>();
    for (const r of rows) { const x = led.get(r.ledger) || { ledger: r.ledger, nature: r.nature, dr: 0, cr: 0 }; x.dr = r2(x.dr + r.dr); x.cr = r2(x.cr + r.cr); led.set(r.ledger, x); }
    return { from, to, centre: cc, ledgers: [...led.values()].sort((a, b) => a.nature.localeCompare(b.nature) || a.ledger.localeCompare(b.ledger)), entries: rows };
  }));

  app.get('/api/jobs', h(async (req) => {
    const c = companyOf(req);
    // Jobs run across years: cost and income to date, from the first entry.
    const to = isDate(req.query?.to) ? req.query.to : '2999-12-31';
    const m = await costByCentre(db, c, '1900-01-01', to);
    const jobs = (await db.query(`select cc.id, cc.name, cat.name category, cc.job_status status, cc.job_budget::float budget, cc.job_value::float value, cc.customer_ledger_id, l.name customer,
        to_char(cc.starts_on,'YYYY-MM-DD') starts_on, to_char(cc.closed_on,'YYYY-MM-DD') closed_on, cc.notes
      from cost_centre cc left join cost_category cat on cat.id = cc.category_id left join ledger l on l.id = cc.customer_ledger_id
      where cc.company_id = $1 and cc.is_job order by cc.job_status, cc.name`, [c])).rows;
    return jobs.map((j: any) => {
      const x = m.get(j.id) || { income: 0, expense: 0, other: 0 };
      const cost = r2(x.expense + x.other);   // material and labour booked to WIP count as job cost too
      const used = j.budget ? Math.round(cost / j.budget * 1000) / 10 : null;
      const profit = r2(x.income - cost); const expected = j.value != null ? r2(j.value - Math.max(cost, j.budget ?? 0)) : null;
      const flags: string[] = [];
      if (j.budget != null && cost > j.budget) flags.push(`Cost is ₹${r2(cost - j.budget).toLocaleString('en-IN')} over budget`);
      else if (used != null && used >= 90) flags.push(`${used}% of the budget used`);
      if (j.value != null && x.income > j.value) flags.push('Billed more than the contract value');
      if (j.status === 'closed' && j.value != null && x.income < j.value) flags.push(`₹${r2(j.value - x.income).toLocaleString('en-IN')} of the contract value not billed`);
      return { ...j, income: x.income, expense: x.expense, wip: x.other, cost, profit, margin: x.income ? Math.round(profit / x.income * 1000) / 10 : null,
        budget_used: used, to_bill: j.value != null ? r2(j.value - x.income) : null, expected_profit: expected, flags };
    });
  }));
}
