// PUR-04 Landed cost: freight, duty, clearing and other costs of bringing goods in, added to the stock value of purchase bill lines.
// The cost itself is booked on its own voucher (a transporter's bill, a payment); this adds no accounting entry, only stock value.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, h } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100;

/** A live landed cost entry that uses this voucher (as the bill it adds to, or as the cost's own voucher). */
export async function landedUsing(db: Db, voucherId: string): Promise<string | null> {
  return (await db.query(`select lc.number from landed_cost lc where lc.status = 'posted' and (lc.source_voucher_id = $1
    or exists (select 1 from landed_cost_line l where l.landed_cost_id = lc.id and l.voucher_id = $1)) limit 1`, [voucherId])).rows[0]?.number ?? null;
}

/** Stock movements that carry a bill line's goods: the bill's own, or those of the goods receipt it was made from. */
const movesOf = (db: Db, voucherId: string, lineNo: number) => db.query(`select m.id, m.qty::float qty from voucher_item vi
    join stock_move m on (m.voucher_id = vi.voucher_id and m.line_no = vi.line_no) or (vi.from_doc_id is not null and m.trade_doc_id = vi.from_doc_id and m.line_no = vi.from_line_no and m.qty > 0)
  where vi.voucher_id = $1 and vi.line_no = $2 and m.qty > 0 order by m.created_at`, [voucherId, lineNo]);

async function spread(db: Db, voucherId: string, lineNo: number, amount: number, sign = 1) {
  const ms = (await movesOf(db, voucherId, lineNo)).rows; if (!ms.length) throw new Bad('A bill line has no goods in stock to add the cost to');
  const q = ms.reduce((a: number, m: any) => a + m.qty, 0); let left = r2(amount);
  for (const [k, m] of ms.entries()) { const a = k === ms.length - 1 ? left : r2(amount * m.qty / q); left = r2(left - a); await db.query('update stock_move set landed = landed + $2 where id = $1', [m.id, sign * a]); }
}

export function registerLanded(app: FastifyInstance, db: pg.Pool) {
  /** Purchase bill lines with stock items, to choose from. */
  app.get('/api/landed-costs/bills', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : new Date().toLocaleDateString('en-CA');
    const from = isDate(req.query?.from) ? req.query.from : new Date(Date.parse(to) - 90 * 864e5).toISOString().slice(0, 10);
    const bills = (await db.query(`select v.id, v.number, v.ref_no, to_char(v.date,'YYYY-MM-DD') date, p.name party, (v.doc #>> '{totals,taxable}')::float taxable,
        coalesce((select sum(l.amount) from landed_cost_line l join landed_cost lc on lc.id = l.landed_cost_id where l.voucher_id = v.id and lc.status = 'posted'), 0)::float landed
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
      where v.company_id = $1 and vt.base_type = 'purchase' and v.doc is not null and v.status = 'posted' and v.date between $2 and $3
        and exists (select 1 from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = v.id and not i.is_service)
      order by v.date desc, v.number desc limit 200`, [c, from, to])).rows;
    for (const b of bills) b.lines = (await db.query(`select vi.line_no, i.name item, vi.qty::float qty, vi.uqc, (vi.qty * vi.factor)::float base_qty, vi.taxable::float taxable from voucher_item vi join item i on i.id = vi.item_id
      where vi.voucher_id = $1 and not i.is_service order by vi.line_no`, [b.id])).rows;
    return { from, to, bills };
  }));

  /** Vouchers the cost may have been booked on: payments, journals and purchase vouchers, with what is left to allocate. */
  app.get('/api/landed-costs/sources', h(async (req) => {
    const c = companyOf(req);
    return (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vt.base_type, coalesce(p.name, '') party, v.narration,
        (select coalesce(sum(vl.dr),0) from voucher_line vl join ledger l on l.id = vl.ledger_id join account_group g on g.id = l.group_id where vl.voucher_id = v.id and g.nature = 'E')::float cost,
        coalesce((select sum(lc.amount) from landed_cost lc where lc.source_voucher_id = v.id and lc.status = 'posted'), 0)::float used
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
      where v.company_id = $1 and v.status = 'posted' and vt.base_type in ('payment','journal','purchase')
        and exists (select 1 from voucher_line vl join ledger l on l.id = vl.ledger_id join account_group g on g.id = l.group_id where vl.voucher_id = v.id and vl.dr > 0 and g.nature = 'E')
      order by v.date desc limit 200`, [c])).rows.filter((r: any) => r.cost - r.used > 0.004);
  }));

  app.get('/api/landed-costs', h(async (req) => {
    const c = companyOf(req);
    const rows = (await db.query(`select lc.id, lc.number, to_char(lc.date,'YYYY-MM-DD') date, lc.description, lc.amount::float amount, lc.basis, lc.status, lc.cancel_reason, s.number source
      from landed_cost lc left join voucher s on s.id = lc.source_voucher_id where lc.company_id = $1 order by lc.date desc, lc.number desc limit 300`, [c])).rows;
    for (const r of rows) r.lines = (await db.query(`select v.number bill, l.line_no, i.name item, l.amount::float amount from landed_cost_line l join voucher v on v.id = l.voucher_id
      join voucher_item vi on vi.voucher_id = l.voucher_id and vi.line_no = l.line_no join item i on i.id = vi.item_id where l.landed_cost_id = $1 order by v.number, l.line_no`, [r.id])).rows;
    return rows;
  }));

  app.post('/api/landed-costs', h(async (req) => {
    mustEdit(req, 'pur'); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date');
    const amount = r2(Number(b.amount)); if (!(amount > 0)) throw new Bad('Enter the amount of cost to add');
    const basis = ['value', 'qty', 'manual'].includes(b.basis) ? b.basis : 'value';
    const ids: string[] = [...new Set<string>((Array.isArray(b.bill_ids) ? b.bill_ids : []).map(String))];
    if (!ids.length) throw new Bad('Choose at least one purchase bill');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const fy = (await cl.query(`select to_char(starts_on,'YY') || '-' || to_char(ends_on,'YY') tag from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, b.date])).rows[0];
      if (!fy) throw new Bad('The date is outside every financial year of this company');
      const lock = (await cl.query(`select value #>> '{}' v from company_setting where company_id = $1 and key = 'acc.lock_date'`, [c])).rows[0]?.v;
      let src: any = null;
      if (b.source_voucher_id) {
        src = (await cl.query(`select v.id, v.number, v.status, (select coalesce(sum(vl.dr),0) from voucher_line vl join ledger l on l.id = vl.ledger_id join account_group g on g.id = l.group_id where vl.voucher_id = v.id and g.nature = 'E')::float cost,
            coalesce((select sum(lc.amount) from landed_cost lc where lc.source_voucher_id = v.id and lc.status = 'posted'), 0)::float used from voucher v where v.id = $1 and v.company_id = $2 for update`, [b.source_voucher_id, c])).rows[0];
        if (!src || src.status !== 'posted') throw new Bad('Choose a posted voucher for the cost');
        if (amount > r2(src.cost - src.used) + 0.004) throw new Bad(`${src.number} has only ₹${r2(src.cost - src.used).toFixed(2)} of expense left to add to stock`);
      }
      const lines: any[] = [];
      for (const id of ids) {
        const v = (await cl.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') d, v.status from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.id = $1 and v.company_id = $2 and vt.base_type = 'purchase' and v.doc is not null`, [id, c])).rows[0];
        if (!v || v.status !== 'posted') throw new Bad('Choose posted purchase bills');
        if (isDate(lock) && v.d <= lock) throw new Bad(`${v.number} is in the locked period (up to ${lock.split('-').reverse().join('-')}); its stock value cannot change`, 409);
        for (const l of (await cl.query(`select vi.line_no, i.name item, (vi.qty * vi.factor)::float q, vi.taxable::float t from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = $1 and not i.is_service order by vi.line_no`, [v.id])).rows)
          lines.push({ voucher_id: v.id, bill: v.number, line_no: l.line_no, item: l.item, q: l.q, t: l.t });
      }
      if (!lines.length) throw new Bad('The bills chosen have no stock items');
      if (basis === 'manual') {
        const m = new Map<string, number>((Array.isArray(b.manual) ? b.manual : []).map((x: any) => [x.voucher_id + ':' + x.line_no, r2(Number(x.amount) || 0)]));
        for (const l of lines) { l.amount = m.get(l.voucher_id + ':' + l.line_no) ?? 0; if (l.amount < 0) throw new Bad('A line amount cannot be below nil'); }
        if (Math.abs(lines.reduce((a, l) => a + l.amount, 0) - amount) > 0.004) throw new Bad('Line amounts must add up to the amount of cost');
      } else {
        const w = lines.map(l => basis === 'qty' ? l.q : l.t); const tw = w.reduce((a, x) => a + x, 0);
        if (!(tw > 0)) throw new Bad(basis === 'qty' ? 'The bills have no quantity' : 'The bills have no value; split by quantity instead');
        let left = amount; lines.forEach((l, k) => { l.amount = k === lines.length - 1 ? r2(left) : r2(amount * w[k] / tw); left = r2(left - l.amount); });
      }
      await cl.query('select pg_advisory_xact_lock(hashtext($1))', [c + 'landed']);
      const pre = `LC/${fy.tag}/`;
      const n = +(await cl.query(`select coalesce(max(substring(number from '([0-9]+)$')::int), 0) n from landed_cost where company_id = $1 and number like $2`, [c, pre + '%'])).rows[0].n;
      const number = pre + String(n + 1).padStart(4, '0');
      const d = (await cl.query(`insert into landed_cost (company_id, number, date, source_voucher_id, description, amount, basis, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [c, number, b.date, src?.id ?? null, str(b.description, 200) || 'Landed cost', amount, basis, req.user.id])).rows[0];
      for (const l of lines.filter(x => x.amount)) {
        await cl.query('insert into landed_cost_line (landed_cost_id, voucher_id, line_no, amount) values ($1,$2,$3,$4)', [d.id, l.voucher_id, l.line_no, l.amount]);
        await spread(cl, l.voucher_id, l.line_no, l.amount);
      }
      await audit(cl, req, 'landed_cost', d.id, 'insert', null, { number, amount, basis, bills: ids.length, source: src?.number ?? null });
      await cl.query('commit');
      return { id: d.id, number, lines: lines.map(l => ({ bill: l.bill, line_no: l.line_no, item: l.item, amount: l.amount })) };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));

  app.post('/api/landed-costs/:id/cancel', h(async (req) => {
    mustEdit(req, 'pur'); const c = companyOf(req);
    const reason = str(req.body?.reason, 300); if (!reason) throw new Bad('Give a reason for cancelling');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const d = (await cl.query(`select id, number, status from landed_cost where id = $1 and company_id = $2 for update`, [req.params.id, c])).rows[0];
      if (!d) throw new Bad('No such entry', 404); if (d.status === 'cancelled') throw new Bad('Already cancelled', 409);
      const lock = (await cl.query(`select value #>> '{}' v from company_setting where company_id = $1 and key = 'acc.lock_date'`, [c])).rows[0]?.v;
      for (const l of (await cl.query(`select l.voucher_id, l.line_no, l.amount::float amount, to_char(v.date,'YYYY-MM-DD') d, v.number from landed_cost_line l join voucher v on v.id = l.voucher_id where l.landed_cost_id = $1`, [d.id])).rows) {
        if (isDate(lock) && l.d <= lock) throw new Bad(`${l.number} is in the locked period; its stock value cannot change`, 409);
        await spread(cl, l.voucher_id, l.line_no, l.amount, -1);
      }
      await cl.query(`update landed_cost set status = 'cancelled', cancel_reason = $2 where id = $1`, [d.id, reason]);
      await audit(cl, req, 'landed_cost', d.id, 'cancel', { status: 'posted' }, { status: 'cancelled', reason });
      await cl.query('commit');
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
    return { ok: true };
  }));
}
