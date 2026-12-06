// ACC-10 Budgets: a budget per financial year with a monthly amount for each income or expense ledger or group, filled
// by hand or from last year's actuals plus a percentage, and Budget vs Actual for any months of the year.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const monthsOf = (f: string, t: string) => { const out: string[] = []; const d = new Date(f.slice(0, 7) + '-01T00:00:00Z'); while (d.toISOString().slice(0, 7) <= t.slice(0, 7)) { out.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() + 1); } return out; };

/** Ledgers and groups that can carry a budget: income and expense, with each group's ledgers (all levels below). */
async function heads(db: Db, c: string) {
  const groups = (await db.query(`select id, name, parent_id, nature, code from account_group where company_id = $1 and nature in ('I','E') order by sort, name`, [c])).rows;
  const ledgers = (await db.query(`select l.id, l.name, l.group_id from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.nature in ('I','E') and l.is_active and coalesce(l.system_code,'') <> 'pl' order by l.name`, [c])).rows;
  const kids = (gid: string): string[] => [gid, ...groups.filter((g: any) => g.parent_id === gid).flatMap((g: any) => kids(g.id))];
  return { groups, ledgers, kids };
}

async function budgetOf(db: Db, c: string, id: string) {
  const b = (await db.query(`select b.id, b.name, b.note, b.is_active, b.fiscal_year_id, to_char(f.starts_on,'YYYY-MM-DD') f, to_char(f.ends_on,'YYYY-MM-DD') t, f.label
    from budget b join fiscal_year f on f.id = b.fiscal_year_id where b.id = $1 and b.company_id = $2`, [id, c])).rows[0];
  if (!b) throw new Bad('No such budget', 404); return b;
}

/** Actual income (credit less debit) or expense (debit less credit) per ledger and month. */
async function actuals(db: Db, c: string, from: string, to: string) {
  return (await db.query(`select b.ledger_id, to_char(b.date,'YYYY-MM') as month, case when g.nature = 'I' then sum(b.cr - b.dr) else sum(b.dr - b.cr) end::float amt
    from book_line b join ledger l on l.id = b.ledger_id join account_group g on g.id = l.group_id
    where b.company_id = $1 and b.date between $2 and $3 and g.nature in ('I','E') group by 1, 2, g.nature`, [c, from, to])).rows as { ledger_id: string; month: string; amt: number }[];
}

export async function variance(db: Db, c: string, id: string, q: any) {
  const b = await budgetOf(db, c, id); const H = await heads(db, c);
  const from = /^\d{4}-\d{2}$/.test(q.from) && q.from >= b.f.slice(0, 7) ? q.from : b.f.slice(0, 7), to = /^\d{4}-\d{2}$/.test(q.to) && q.to <= b.t.slice(0, 7) ? q.to : b.t.slice(0, 7);
  const months = monthsOf(from + '-01', to + '-01');
  const lines = (await db.query(`select ledger_id, group_id, month, amount::float amount from budget_line where budget_id = $1 and month = any($2)`, [b.id, months])).rows;
  const act = await actuals(db, c, from + '-01', new Date(Date.UTC(+to.slice(0, 4), +to.slice(5, 7), 0)).toISOString().slice(0, 10));
  const keys = [...new Set(lines.map((l: any) => l.ledger_id || 'g:' + l.group_id))];
  const rows = keys.map(k => {
    const isG = k.startsWith('g:'); const hid = isG ? k.slice(2) : k;
    const g = isG ? H.groups.find((x: any) => x.id === hid) : null; const l = !isG ? H.ledgers.find((x: any) => x.id === hid) : null;
    const nature = isG ? g?.nature : H.groups.find((x: any) => x.id === l?.group_id)?.nature;
    const inG = isG ? new Set(H.ledgers.filter((x: any) => H.kids(hid).includes(x.group_id)).map((x: any) => x.id)) : new Set([hid]);
    const budget = r2(lines.filter((x: any) => (x.ledger_id || 'g:' + x.group_id) === k).reduce((a: number, x: any) => a + x.amount, 0));
    const actual = r2(act.filter(a => inG.has(a.ledger_id)).reduce((s, a) => s + a.amt, 0));
    const diff = r2(actual - budget);
    // Over budget is bad for expense, good for income.
    const status = !budget ? 'no_budget' : nature === 'E' ? (actual > budget * 1.0001 ? 'over' : 'within') : (actual < budget * 0.9999 ? 'short' : 'met');
    return { key: k, name: isG ? (g?.name || '?') + ' (group)' : l?.name || '?', nature, budget, actual, diff, pct: budget ? Math.round(actual / budget * 1000) / 10 : null, status };
  }).sort((a, b) => (a.nature === b.nature ? a.name.localeCompare(b.name) : a.nature === 'I' ? -1 : 1));
  const tot = (n: string, f: 'budget' | 'actual') => r2(rows.filter(r => r.nature === n).reduce((a, r) => a + r[f], 0));
  return { budget: { id: b.id, name: b.name, fy: b.label }, from, to, rows,
    totals: { income: { budget: tot('I', 'budget'), actual: tot('I', 'actual') }, expense: { budget: tot('E', 'budget'), actual: tot('E', 'actual') },
      profit: { budget: r2(tot('I', 'budget') - tot('E', 'budget')), actual: r2(tot('I', 'actual') - tot('E', 'actual')) } } };
}

export function registerBudgets(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/budgets', h(async (req) => (await db.query(`select b.id, b.name, b.note, b.is_active, f.label fy, b.fiscal_year_id,
      (select count(distinct coalesce(ledger_id, group_id))::int from budget_line where budget_id = b.id) heads, (select coalesce(sum(amount),0)::float from budget_line where budget_id = b.id) total
    from budget b join fiscal_year f on f.id = b.fiscal_year_id where b.company_id = $1 order by f.starts_on desc, b.name`, [companyOf(req)])).rows));

  app.post('/api/budgets', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const name = str(req.body?.name, 80); if (!name) throw new Bad('Give the budget a name');
    const fy = (await db.query('select id from fiscal_year where id = $1 and company_id = $2', [req.body?.fiscal_year_id, c])).rows[0]
      ?? (await db.query(`select id from fiscal_year where company_id = $1 and current_date between starts_on and ends_on`, [c])).rows[0];
    if (!fy) throw new Bad('Choose the financial year');
    if ((await db.query('select 1 from budget where company_id = $1 and fiscal_year_id = $2 and lower(name) = lower($3)', [c, fy.id, name])).rowCount) throw new Bad('A budget with this name exists for that year', 409);
    const r = (await db.query(`insert into budget (company_id, fiscal_year_id, name, note, created_by) values ($1,$2,$3,$4,$5) returning id`, [c, fy.id, name, str(req.body?.note, 200) || null, req.user.id])).rows[0];
    await audit(db, req, 'budget', r.id, 'insert', null, { name });
    return { id: r.id };
  }));

  app.delete('/api/budgets/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const b = await budgetOf(db, c, req.params.id);
    await db.query('delete from budget where id = $1', [b.id]); await audit(db, req, 'budget', b.id, 'delete', { name: b.name }, null); return { ok: true }; }));

  /** The grid: every income and expense head, with its month amounts. */
  app.get('/api/budgets/:id/lines', h(async (req) => {
    const c = companyOf(req); const b = await budgetOf(db, c, req.params.id); const H = await heads(db, c);
    const months = monthsOf(b.f, b.t);
    const lines = (await db.query(`select ledger_id, group_id, month, amount::float amount from budget_line where budget_id = $1`, [b.id])).rows;
    const by = new Map<string, Record<string, number>>(); for (const l of lines) { const k = l.ledger_id || 'g:' + l.group_id; if (!by.has(k)) by.set(k, {}); by.get(k)![l.month] = l.amount; }
    const rows = [...H.groups.map((g: any) => ({ key: 'g:' + g.id, kind: 'group', name: g.name, nature: g.nature, months: by.get('g:' + g.id) || {} })),
      ...H.ledgers.map((l: any) => ({ key: l.id, kind: 'ledger', name: l.name, group: H.groups.find((g: any) => g.id === l.group_id)?.name, nature: H.groups.find((g: any) => g.id === l.group_id)?.nature, months: by.get(l.id) || {} }))];
    return { budget: { id: b.id, name: b.name, fy: b.label, note: b.note }, months, rows };
  }));

  /** Save the grid: rows [{key, months: {YYYY-MM: amount}}]; a head with no amounts is removed. */
  app.put('/api/budgets/:id/lines', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = await budgetOf(db, c, req.params.id); const H = await heads(db, c);
    const months = new Set(monthsOf(b.f, b.t)); const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const cl = await db.connect();
    try {
      await cl.query('begin'); let n = 0;
      for (const r of rows) {
        const key = String(r?.key || ''); const isG = key.startsWith('g:'); const hid = isG ? key.slice(2) : key;
        if (isG ? !H.groups.some((g: any) => g.id === hid) : !H.ledgers.some((l: any) => l.id === hid)) throw new Bad('Budgets are for income and expense ledgers and groups of this company');
        await cl.query(`delete from budget_line where budget_id = $1 and coalesce(ledger_id, group_id) = $2`, [b.id, hid]);
        for (const [m, v] of Object.entries(r.months || {})) {
          if (!months.has(m)) throw new Bad(`${m} is not in the budget's year`);
          const amt = Number(v); if (v === '' || v == null || amt === 0) continue;
          if (!Number.isFinite(amt) || amt < 0) throw new Bad('Budget amounts must be positive numbers');
          await cl.query(`insert into budget_line (budget_id, ledger_id, group_id, month, amount) values ($1,$2,$3,$4,$5)`, [b.id, isG ? null : hid, isG ? hid : null, m, r2(amt)]); n++;
        }
      }
      await cl.query('commit'); await audit(db, req, 'budget', b.id, 'update', null, { lines: n }); return { saved: n };
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
  }));

  /** Fill from last year's actuals, month for month, raised or lowered by a percentage (for ledgers that had entries). */
  app.post('/api/budgets/:id/fill', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = await budgetOf(db, c, req.params.id); const pct = Number(req.body?.pct ?? 0);
    if (!Number.isFinite(pct) || pct < -100 || pct > 1000) throw new Bad('Give the change as a percentage, e.g. 10 or -5');
    const pf = String(+b.f.slice(0, 4) - 1) + b.f.slice(4), pt = String(+b.t.slice(0, 4) - 1) + b.t.slice(4);
    const act = (await actuals(db, c, pf, pt)).filter(a => a.amt > 0);
    if (!act.length) throw new Bad('No income or expense entries last year to start from');
    const cl = await db.connect();
    try {
      await cl.query('begin'); await cl.query('delete from budget_line where budget_id = $1 and ledger_id is not null', [b.id]);
      for (const a of act) { const m = String(+a.month.slice(0, 4) + 1) + a.month.slice(4);
        await cl.query(`insert into budget_line (budget_id, ledger_id, month, amount) values ($1,$2,$3,$4)`, [b.id, a.ledger_id, m, r2(a.amt * (1 + pct / 100))]); }
      await cl.query('commit'); await audit(db, req, 'budget', b.id, 'update', null, { filled_from: `${pf}..${pt}`, pct });
      return { filled: act.length };
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
  }));

  app.get('/api/budgets/:id/variance', h(async (req) => variance(db, companyOf(req), req.params.id, req.query || {})));
}
