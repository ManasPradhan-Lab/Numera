// SAL-12 Salesmen, beats and commission. A salesman has a commission rate on sales billed or on money collected; a beat is
// a route of customers visited on set days. A customer's salesman is its own, else its beat's; an invoice takes it unless
// another is chosen. Reports: sales, returns, collections and commission per salesman; the beat plan for a day.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const dmy = (d: string) => d.split('-').reverse().join('-');
type Db = pg.Pool | pg.PoolClient;

/** The salesman an invoice to this customer goes to by default. */
export async function salesmanOf(db: Db, c: string, party: string) {
  return (await db.query(`select coalesce(l.salesman_id, b.salesman_id) id from ledger l left join beat b on b.id = l.beat_id where l.id = $1 and l.company_id = $2`, [party, c])).rows[0]?.id || null;
}

/** Sales, returns, collections and commission for each salesman in a period. */
export async function commission(db: Db, c: string, from: string, to: string, only?: string) {
  const men = (await db.query(`select id, name, commission_pct::float pct, basis, is_active from salesman where company_id = $1 and ($2::uuid is null or id = $2) order by name`, [c, only || null])).rows;
  const inv = (await db.query(`select v.id, v.salesman_id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.party_ledger_id, (v.doc->'totals'->>'taxable')::float taxable, (v.doc->'totals'->>'total')::float total
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and vt.base_type = 'sales' and v.status = 'posted' and v.salesman_id is not null`, [c])).rows;
  const byId = new Map(inv.map((x: any) => [x.id, x]));
  const ret = (await db.query(`select v.doc->'against'->>'id' inv, to_char(v.date,'YYYY-MM-DD') date, (v.doc->'totals'->>'taxable')::float taxable from voucher v join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and vt.base_type = 'creditnote' and v.status = 'posted' and v.doc->'against'->>'id' is not null and v.date between $2 and $3`, [c, from, to])).rows;
  // money set against the invoice (receipts, journals), not returns
  const col = (await db.query(`select vl.ledger_id, br.bill_name, sum(br.amount)::float amount from bill_ref br join voucher_line vl on vl.id = br.voucher_line_id join voucher v on v.id = vl.voucher_id
    join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.status = 'posted' and br.ref_type = 'against' and vt.base_type <> 'creditnote' and v.date between $2 and $3 group by 1, 2`, [c, from, to])).rows;
  const colOf = new Map(col.map((x: any) => [x.ledger_id + '|' + x.bill_name, x.amount]));
  return men.map((m: any) => {
    const mine = inv.filter((x: any) => x.salesman_id === m.id);
    const billed = mine.filter((x: any) => x.date >= from && x.date <= to);
    const sales = r2(billed.reduce((a: number, x: any) => a + (x.taxable || 0), 0));
    const returns = r2(ret.filter((x: any) => byId.get(x.inv)?.salesman_id === m.id).reduce((a: number, x: any) => a + (x.taxable || 0), 0));
    // collected: amount received against each of the salesman's invoices, and the share of it that is before GST
    let collected = 0, collectedTaxable = 0;
    for (const x of mine) { const got = colOf.get(x.party_ledger_id + '|' + x.number) || 0; if (!got) continue; collected += got; collectedTaxable += x.total ? got * x.taxable / x.total : 0; }
    collected = r2(collected); collectedTaxable = r2(collectedTaxable);
    const base = m.basis === 'billed' ? r2(sales - returns) : collectedTaxable;
    return { id: m.id, name: m.name, pct: m.pct, basis: m.basis, is_active: m.is_active, invoices: billed.length, sales, returns, net: r2(sales - returns), collected, base, commission: r2(base * m.pct / 100),
      lines: billed.map((x: any) => ({ number: x.number, date: x.date, taxable: x.taxable })) };
  });
}

export function registerSalesmen(app: FastifyInstance, db: pg.Pool) {
  // ---------- salesmen ----------
  app.get('/api/salesmen', h(async (req) => (await db.query(`select s.id, s.name, s.phone, s.commission_pct::float commission_pct, s.basis, s.is_active, s.ledger_id,
      (select count(*)::int from beat b where b.salesman_id = s.id) beats, (select count(*)::int from ledger l left join beat b on b.id = l.beat_id where coalesce(l.salesman_id, b.salesman_id) = s.id) customers
    from salesman s where s.company_id = $1 order by s.is_active desc, s.name`, [companyOf(req)])).rows));

  app.post('/api/salesmen', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 80); if (!name) throw new Bad('Give the salesman a name');
    const pct = Number(b.commission_pct || 0); if (!(pct >= 0 && pct <= 50)) throw new Bad('Commission is from 0 to 50%');
    const basis = b.basis === 'collected' ? 'collected' : 'billed';
    const phone = str(b.phone, 20) || null; if (phone && !/^[0-9+ -]{8,20}$/.test(phone)) throw new Bad('Phone number is not valid');
    if ((await db.query('select 1 from salesman where company_id = $1 and lower(name) = lower($2) and id::text is distinct from $3', [c, name, b.id || null])).rowCount) throw new Bad(`There is already a salesman called ${name}`, 409);
    const r = b.id ? (await db.query('update salesman set name = $3, phone = $4, commission_pct = $5, basis = $6, is_active = $7 where id = $1 and company_id = $2 returning *', [b.id, c, name, phone, pct, basis, b.is_active !== false])).rows[0]
      : (await db.query('insert into salesman (company_id, name, phone, commission_pct, basis) values ($1,$2,$3,$4,$5) returning *', [c, name, phone, pct, basis])).rows[0];
    if (!r) throw new Bad('No such salesman', 404);
    await audit(db, req, 'salesman', r.id, b.id ? 'update' : 'insert', null, r); return r;
  }));

  // ---------- beats ----------
  app.get('/api/beats', h(async (req) => (await db.query(`select b.id, b.name, b.salesman_id, s.name salesman, b.days, b.is_active,
      coalesce((select json_agg(json_build_object('id', l.id, 'name', l.name) order by l.name) from ledger l where l.beat_id = b.id), '[]') customers
    from beat b left join salesman s on s.id = b.salesman_id where b.company_id = $1 order by b.name`, [companyOf(req)])).rows));

  app.post('/api/beats', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 80); if (!name) throw new Bad('Give the beat a name');
    const days = (Array.isArray(b.days) ? b.days : []).map((d: any) => String(d).toLowerCase().slice(0, 3)).filter((d: string) => DAYS.includes(d));
    const sm = b.salesman_id ? (await db.query('select id from salesman where id = $1 and company_id = $2', [b.salesman_id, c])).rows[0]?.id : null;
    if (b.salesman_id && !sm) throw new Bad('Choose a salesman of this company');
    if ((await db.query('select 1 from beat where company_id = $1 and lower(name) = lower($2) and id::text is distinct from $3', [c, name, b.id || null])).rowCount) throw new Bad(`There is already a beat called ${name}`, 409);
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const r = b.id ? (await cl.query('update beat set name = $3, salesman_id = $4, days = $5, is_active = $6 where id = $1 and company_id = $2 returning *', [b.id, c, name, sm, [...new Set(days)], b.is_active !== false])).rows[0]
        : (await cl.query('insert into beat (company_id, name, salesman_id, days) values ($1,$2,$3,$4) returning *', [c, name, sm, [...new Set(days)]])).rows[0];
      if (!r) throw new Bad('No such beat', 404);
      if (Array.isArray(b.customer_ids)) {
        const ids = b.customer_ids.map(String);
        const ok = (await cl.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.id::text = any($2)`, [c, ids])).rows.map((x: any) => x.id);
        if (ok.length !== new Set(ids).size) throw new Bad('Choose customers of this company');
        await cl.query('update ledger set beat_id = null where beat_id = $1 and not (id = any($2::uuid[]))', [r.id, ok]);
        await cl.query('update ledger set beat_id = $1 where id = any($2::uuid[])', [r.id, ok]);
      }
      await audit(cl, req, 'beat', r.id, b.id ? 'update' : 'insert', null, { ...r, customers: b.customer_ids?.length });
      await cl.query('commit'); return r;
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
  }));

  app.delete('/api/beats/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const r = (await db.query('select * from beat where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!r) throw new Bad('No such beat', 404);
    await db.query('update ledger set beat_id = null where beat_id = $1', [r.id]); await db.query('delete from beat where id = $1', [r.id]);
    await audit(db, req, 'beat', r.id, 'delete', r, null); return { ok: true };
  }));

  /** Customers to visit on a day: beats for that weekday, with what each customer owes and when it last bought. */
  app.get('/api/beats/plan', h(async (req) => {
    const c = companyOf(req); const on = isDate(req.query?.on) ? req.query.on : new Date().toLocaleDateString('en-CA');
    const day = DAYS[(new Date(on + 'T00:00:00Z').getUTCDay() + 6) % 7];
    const beats = (await db.query(`select b.id, b.name, s.name salesman from beat b left join salesman s on s.id = b.salesman_id where b.company_id = $1 and b.is_active and $2 = any(b.days) and ($3 = '' or b.salesman_id::text = $3) order by b.name`,
      [c, day, str(req.query?.salesman_id, 40)])).rows;
    const out = [];
    for (const b of beats) {
      const cus = (await db.query(`select l.id, l.name, l.contact->>'phone' phone, l.contact->>'city' city,
          coalesce((select sum(bl.dr - bl.cr) from book_line bl where bl.ledger_id = l.id and bl.date <= $2), 0)::float + l.opening_balance::float balance,
          (select to_char(max(v.date),'YYYY-MM-DD') from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.party_ledger_id = l.id and vt.base_type = 'sales' and v.status = 'posted' and v.date <= $2) last_bill
        from ledger l where l.beat_id = $1 and l.is_active order by l.name`, [b.id, on])).rows;
      out.push({ ...b, customers: cus.map((x: any) => ({ ...x, balance: r2(x.balance) })) });
    }
    return { on, day, beats: out };
  }));

  // ---------- commission ----------
  app.get('/api/salesmen/commission', h(async (req) => {
    const c = companyOf(req); if (!isDate(req.query?.from) || !isDate(req.query?.to)) throw new Bad('Give the period (from and to)');
    const rows = await commission(db, c, req.query.from, req.query.to);
    const runs = (await db.query(`select r.salesman_id, to_char(r.date_from,'YYYY-MM-DD') date_from, to_char(r.date_to,'YYYY-MM-DD') date_to, r.amount::float amount, v.number from commission_run r
      left join voucher v on v.id = r.voucher_id where r.company_id = $1 and r.date_from <= $3 and r.date_to >= $2 and (v.id is null or v.status = 'posted') order by r.date_from`, [c, req.query.from, req.query.to])).rows;
    return { from: req.query.from, to: req.query.to, rows: rows.map((r: any) => ({ ...r, posted: runs.filter((x: any) => x.salesman_id === r.id) })) };
  }));

  app.post('/api/salesmen/:id/commission/post', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.from) || !isDate(b.to) || b.from > b.to) throw new Bad('Give the period (from and to)');
    const [r] = await commission(db, c, b.from, b.to, req.params.id); if (!r) throw new Bad('No such salesman', 404);
    const over = (await db.query(`select to_char(r.date_from,'DD-MM-YYYY') f, to_char(r.date_to,'DD-MM-YYYY') t from commission_run r left join voucher v on v.id = r.voucher_id
      where r.salesman_id = $1 and r.date_from <= $3 and r.date_to >= $2 and (v.id is null or v.status = 'posted') limit 1`, [r.id, b.from, b.to])).rows[0];
    if (over) throw new Bad(`Commission for ${r.name} is already posted for ${over.f} to ${over.t}`, 409);
    if (!(r.commission > 0)) throw new Bad(`No commission for ${r.name} from ${dmy(b.from)} to ${dmy(b.to)}`);
    const call = async (url: string, payload: any) => { const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
      const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body; };
    const grp = async (code: string) => (await db.query('select id from account_group where company_id = $1 and code = $2', [c, code])).rows[0].id;
    let exp = (await db.query(`select id from ledger where company_id = $1 and lower(name) = 'sales commission'`, [c])).rows[0]?.id;
    if (!exp) exp = (await call('/api/ledgers', { name: 'Sales Commission', group_id: await grp('ie') })).id;
    let pay = (await db.query('select ledger_id from salesman where id = $1', [r.id])).rows[0].ledger_id;
    if (!pay || !(await db.query('select 1 from ledger where id = $1', [pay])).rowCount) {
      const nm = `${r.name} (Commission)`;
      pay = (await db.query('select id from ledger where company_id = $1 and lower(name) = lower($2)', [c, nm])).rows[0]?.id || (await call('/api/ledgers', { name: nm, group_id: await grp('sc') })).id;
      await db.query('update salesman set ledger_id = $2 where id = $1', [r.id, pay]);
    }
    const narration = `Commission to ${r.name}, ${r.pct}% on ${r.basis === 'billed' ? 'sales less returns' : 'collections (before GST)'} ₹${r.base.toLocaleString('en-IN')}, ${dmy(b.from)} to ${dmy(b.to)}`;
    const v = await call('/api/vouchers', { type: 'journal', date: b.to, narration, lines: [{ ledger_id: exp, dr: r.commission }, { ledger_id: pay, cr: r.commission }] });
    await db.query('insert into commission_run (company_id, salesman_id, date_from, date_to, amount, voucher_id) values ($1,$2,$3,$4,$5,$6)', [c, r.id, b.from, b.to, r.commission, v.id]);
    return { voucher_id: v.id, number: v.number, amount: r.commission, salesman: r.name };
  }));
}
