// Period controls: lock date, closing stock by date, year-end close (check, carry stock forward, open next year, lock).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, num, h } from './common.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100;

export function registerPeriod(app: FastifyInstance, db: pg.Pool) {
  const setting = async (c: string, key: string) => (await db.query('select value from company_setting where company_id = $1 and key = $2', [c, key])).rows[0]?.value;
  const put = (cl: pg.Pool | pg.PoolClient, c: string, key: string, value: unknown, user: string) => cl.query(`insert into company_setting (company_id, key, value, updated_by) values ($1,$2,$3::jsonb,$4)
    on conflict (company_id, key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`, [c, key, JSON.stringify(value), user]);
  const lockOf = async (c: string) => { const v = await setting(c, 'acc.lock_date'); return isDate(v) ? v : null; };

  app.get('/api/period', h(async (req) => {
    const c = companyOf(req);
    const years = (await db.query(`select id, label, to_char(starts_on,'YYYY-MM-DD') starts_on, to_char(ends_on,'YYYY-MM-DD') ends_on, status,
        (select count(*)::int from voucher v where v.company_id = f.company_id and v.date between f.starts_on and f.ends_on and v.status = 'posted') vouchers
      from fiscal_year f where company_id = $1 order by starts_on`, [c])).rows;
    const stock = (await setting(c, 'acc.closing_stock')) || {};
    const history = (await db.query(`select a.action, a.after, a.before, a.at, u.name by_name from audit_log a left join app_user u on u.id = a.user_id
      where a.company_id = $1 and a.entity = 'period' order by a.at desc limit 20`, [c])).rows;
    return { lockDate: await lockOf(c), years, closingStock: Object.entries(stock).map(([date, value]) => ({ date, value: Number(value) })).sort((a, b) => a.date.localeCompare(b.date)), history };
  }));

  app.put('/api/period/lock', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const next = req.body?.lock_date ? String(req.body.lock_date) : null;
    if (next && !isDate(next)) throw new Bad('Enter a valid date');
    const cur = await lockOf(c);
    // Moving the lock back (or removing it) re-opens filed periods: only the owner may do that.
    if (cur && (!next || next < cur) && req.user.role !== 'owner') throw new Bad('Only the owner can unlock a period that is already locked', 403);
    const closed = (await db.query(`select to_char(max(ends_on),'YYYY-MM-DD') d from fiscal_year where company_id = $1 and status = 'closed'`, [c])).rows[0].d;
    if (closed && (!next || next < closed)) throw new Bad(`The year up to ${closed} is closed; the lock date cannot be before it`, 409);
    await put(db, c, 'acc.lock_date', next ?? '', req.user.id);
    await audit(db, req, 'period', c, 'lock', { lock_date: cur }, { lock_date: next });
    return { lockDate: next };
  }));

  app.put('/api/period/closing-stock', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const date = req.body?.date; if (!isDate(date)) throw new Bad('Enter the date the stock was valued on');
    const lk = await lockOf(c); if (lk && date <= lk) throw new Bad(`Books are locked up to ${lk}; closing stock on ${date} cannot be changed`, 409);
    const map = { ...((await setting(c, 'acc.closing_stock')) || {}) };
    const before = map[date] ?? null;
    if (req.body?.value === null || req.body?.value === '') delete map[date];
    else { const v = num(req.body?.value); if (v < 0) throw new Bad('Closing stock cannot be negative'); map[date] = v; }
    await put(db, c, 'acc.closing_stock', map, req.user.id);
    await audit(db, req, 'period', c, 'closing_stock', { date, value: before }, { date, value: map[date] ?? null });
    return { ok: true };
  }));

  /** What must be true before a year is closed. Each check: ok, label, detail; blocking checks stop the close. */
  async function yearChecks(c: string, fyId: string) {
    const fy = (await db.query(`select id, label, to_char(starts_on,'YYYY-MM-DD') starts_on, to_char(ends_on,'YYYY-MM-DD') ends_on, status from fiscal_year where id = $1 and company_id = $2`, [fyId, c])).rows[0];
    if (!fy) throw new Bad('No such financial year', 404);
    const one = async (sql: string, p: unknown[]) => (await db.query(sql, p)).rows[0];
    const earlier = await one(`select count(*)::int n from fiscal_year where company_id = $1 and ends_on < $2 and status = 'open'`, [c, fy.starts_on]);
    const tb = await one(`select coalesce(sum(debit),0)::float d, coalesce(sum(credit),0)::float cr, coalesce(sum(opening),0)::float o from trial_balance($1, $2, $3)`, [c, fy.starts_on, fy.ends_on]);
    const drafts = await one(`select count(*)::int n from voucher where company_id = $1 and status = 'draft' and date between $2 and $3`, [c, fy.starts_on, fy.ends_on]);
    const optional = await one(`select count(*)::int n from voucher where company_id = $1 and status = 'posted' and is_optional and date between $2 and $3`, [c, fy.starts_on, fy.ends_on]);
    const pdc = await one(`select count(*)::int n from voucher where company_id = $1 and status = 'posted' and is_postdated and date > $2 and date between $3 and $4`, [c, new Date().toLocaleDateString('en-CA'), fy.starts_on, fy.ends_on]);
    const stock = ((await setting(c, 'acc.closing_stock')) || {})[fy.ends_on];
    const stockLedgers = await one(`select count(*)::int n from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.schedule3 = 'ca.inventories'`, [c]);
    const today = new Date().toLocaleDateString('en-CA');
    return { fy, checks: [
      { key: 'ended', ok: today > fy.ends_on, block: true, label: 'The year has ended', detail: today > fy.ends_on ? `Ended on ${fy.ends_on}` : `It ends on ${fy.ends_on}` },
      { key: 'order', ok: !earlier.n, block: true, label: 'Earlier years are closed first', detail: earlier.n ? `${earlier.n} earlier year(s) still open` : 'Yes' },
      { key: 'balanced', ok: Math.abs(tb.d - tb.cr) < 0.005, block: true, label: 'Debit equals credit for the year', detail: `Debit ${tb.d.toFixed(2)}, credit ${tb.cr.toFixed(2)}` },
      { key: 'opening', ok: Math.abs(tb.o) < 0.005, block: true, label: 'Opening balances agree', detail: Math.abs(tb.o) < 0.005 ? 'No difference' : `Difference ${tb.o.toFixed(2)}: correct ledger opening balances first` },
      { key: 'drafts', ok: !drafts.n, block: true, label: 'No draft vouchers left in the year', detail: drafts.n ? `${drafts.n} draft(s): post or delete them` : 'None' },
      { key: 'stock', ok: stock != null || !stockLedgers.n, block: !!stockLedgers.n, label: `Closing stock entered for ${fy.ends_on}`, detail: stock != null ? `₹ ${Number(stock).toFixed(2)}` : stockLedgers.n ? 'Enter the closing stock value (enter 0 if there is none)' : 'Not needed: no stock ledgers' },
      { key: 'optional', ok: !optional.n, block: false, label: 'Optional vouchers reviewed', detail: optional.n ? `${optional.n} optional voucher(s) stay out of the books` : 'None' },
      { key: 'pdc', ok: !pdc.n, block: false, label: 'Post-dated vouchers', detail: pdc.n ? `${pdc.n} post-dated voucher(s) still in the future` : 'None' },
    ] };
  }

  app.get('/api/period/year-end/:id', h(async (req) => yearChecks(companyOf(req), req.params.id)));

  app.post('/api/period/year-end/:id/close', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    if (req.user.role !== 'owner') throw new Bad('Only the owner can close a financial year', 403);
    const { fy, checks } = await yearChecks(c, req.params.id);
    if (fy.status === 'closed') throw new Bad('This year is already closed', 409);
    const failed = checks.filter(x => x.block && !x.ok); if (failed.length) throw new Bad('Not ready to close: ' + failed.map(x => x.label.toLowerCase()).join('; '), 409);
    const cl = await db.connect();
    try {
      await cl.query('begin');
      // 1. Open the next year if it is not there yet.
      const next = (await cl.query(`insert into fiscal_year (company_id, label, starts_on, ends_on) values ($1, fy_label(($2::date + 1)), $2::date + 1, ($2::date + interval '1 year')::date)
        on conflict (company_id, starts_on) do update set label = excluded.label returning id, label, to_char(starts_on,'YYYY-MM-DD') starts_on`, [c, fy.ends_on])).rows[0];
      // 2. Carry closing stock forward: the stock ledger opens the new year at the closing value; the difference goes to Profit & Loss A/c.
      let carried = 0;
      const stock = ((await setting(c, 'acc.closing_stock')) || {})[fy.ends_on];
      const stockLed = (await cl.query(`select l.id, (select closing from trial_balance($1, $2, $3) t where t.ledger_id = l.id)::float bal
        from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.schedule3 = 'ca.inventories' order by l.created_at limit 1`, [c, fy.starts_on, fy.ends_on])).rows[0];
      if (stockLed && stock != null) {
        const book = (await cl.query(`select coalesce(sum(t.closing),0)::float b from trial_balance($1,$2,$3) t join ledger l on l.id = t.ledger_id join account_group g on g.id = l.group_id where g.schedule3 = 'ca.inventories'`, [c, fy.starts_on, fy.ends_on])).rows[0].b;
        carried = r2(Number(stock) - book);
        if (carried) {
          const vt = (await cl.query(`select vt.id, (select id from number_series s where s.voucher_type_id = vt.id and s.is_default limit 1) sid from voucher_type vt where company_id = $1 and base_type = 'journal' order by code limit 1`, [c])).rows[0];
          const no = (await cl.query('select next_voucher_number($1, $2) n', [vt.sid, next.starts_on])).rows[0].n;
          const pl = (await cl.query(`select id from ledger where company_id = $1 and system_code = 'pl'`, [c])).rows[0].id;
          const v = (await cl.query(`insert into voucher (company_id, voucher_type_id, number, series_id, date, narration, source, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
            [c, vt.id, no, vt.sid, next.starts_on, `Closing stock of ${fy.label} carried forward (year-end close)`, JSON.stringify({ kind: 'year_end', fy: fy.id }), req.user.id])).rows[0].id;
          const a = Math.abs(carried);
          await cl.query(`insert into voucher_line (voucher_id, line_no, ledger_id, dr, cr) values ($1,1,$2,$4,$5), ($1,2,$3,$5,$4)`, [v, stockLed.id, pl, carried > 0 ? a : 0, carried > 0 ? 0 : a]);
        }
      }
      // 3. Close the year and lock it.
      await cl.query(`update fiscal_year set status = 'closed' where id = $1`, [fy.id]);
      const lk = (await cl.query(`select value #>> '{}' v from company_setting where company_id = $1 and key = 'acc.lock_date'`, [c])).rows[0]?.v;
      if (!isDate(lk) || lk < fy.ends_on) await put(cl, c, 'acc.lock_date', fy.ends_on, req.user.id);
      await cl.query('commit');
      await audit(db, req, 'period', c, 'year_close', { fy: fy.label, status: 'open' }, { fy: fy.label, status: 'closed', next: next.label, stock_carried: carried });
      return { closed: fy.label, opened: next.label, stockCarried: carried };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; }
    finally { cl.release(); }
  }));
}
