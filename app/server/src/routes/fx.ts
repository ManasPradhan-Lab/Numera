// Multi-currency: currencies, daily rates, foreign-currency position and exchange difference (AS 11: restate at the closing rate).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, h } from './common.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** Foreign-currency ledgers with their balance in that currency and in rupees on a date. */
export async function fxPosition(db: pg.Pool | pg.PoolClient, c: string, to: string) {
  const rows = (await db.query(`
    select l.id, l.name, l.currency, g.name group_name, fx_rate_on($1, l.currency, $2::date)::float rate,
      (l.opening_fx + coalesce(m.fx, 0))::float fx, (l.opening_balance + coalesce(m.inr, 0))::float inr
    from ledger l left join account_group g on g.id = l.group_id
    left join lateral (
      select sum(case when vl.dr > 0 then coalesce(vl.fx_amount, 0) else -coalesce(vl.fx_amount, 0) end) fx, sum(vl.dr - vl.cr) inr
      from voucher_line vl join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
      where vl.ledger_id = l.id and v.status = 'posted' and not v.is_optional and vt.affects_books and v.date <= $2::date
        and (v.reverse_on is null or v.reverse_on > $2::date)) m on true
    where l.company_id = $1 and l.currency is not null and l.currency <> 'INR'
    order by l.currency, l.name`, [c, to])).rows;
  for (const r of rows) {
    r.value = r.rate == null ? null : r2(r.fx * r.rate);
    r.diff = r.value == null ? null : r2(r.value - r.inr);
  }
  return rows;
}

export function registerFx(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/currencies', h(async () => (await db.query('select code, name, symbol, decimals, subunit from currency order by code = \'INR\' desc, code')).rows));

  app.get('/api/fx/rates', h(async (req) => {
    const c = companyOf(req);
    return (await db.query(`select currency, to_char(on_date,'YYYY-MM-DD') on_date, rate::float rate from currency_rate where company_id = $1 and ($2 = '' or currency = $2)
      order by on_date desc, currency limit 500`, [c, str(req.query.currency, 3).toUpperCase()])).rows;
  }));
  app.get('/api/fx/rate/:cur', h(async (req) => {
    const c = companyOf(req); const d = isDate(req.query.date) ? req.query.date : today();
    const r = (await db.query('select fx_rate_on($1, $2, $3::date)::float rate', [c, str(req.params.cur, 3).toUpperCase(), d])).rows[0].rate;
    return { currency: req.params.cur, date: d, rate: r };
  }));
  app.put('/api/fx/rates', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const cur = str(b.currency, 3).toUpperCase(); const rate = Number(b.rate);
    if (!cur || cur === 'INR') throw new Bad('Choose a foreign currency');
    if (!(await db.query('select 1 from currency where code = $1', [cur])).rowCount) throw new Bad('Unknown currency ' + cur);
    if (!isDate(b.on_date)) throw new Bad('Enter the date of the rate');
    if (!(rate > 0) || rate > 100000) throw new Bad('Enter the rate in rupees for 1 ' + cur);
    const r = (await db.query(`insert into currency_rate (company_id, currency, on_date, rate, updated_by) values ($1,$2,$3,$4,$5)
      on conflict (company_id, currency, on_date) do update set rate = excluded.rate, updated_by = excluded.updated_by, updated_at = now()
      returning currency, to_char(on_date,'YYYY-MM-DD') on_date, rate::float rate`, [c, cur, b.on_date, Math.round(rate * 1e6) / 1e6, req.user.id])).rows[0];
    await audit(db, req, 'currency_rate', c, 'update', null, r);
    return r;
  }));
  app.delete('/api/fx/rates/:cur/:date', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    await db.query('delete from currency_rate where company_id = $1 and currency = $2 and on_date = $3', [c, str(req.params.cur, 3).toUpperCase(), req.params.date]);
    return { ok: true };
  }));

  app.get('/api/fx/position', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query.to) ? req.query.to : today();
    const rows = await fxPosition(db, c, to);
    return { to, rows, missing: [...new Set(rows.filter(r => r.rate == null).map(r => r.currency))], total: r2(rows.reduce((a, r) => a + (r.diff || 0), 0)) };
  }));

  /** Post the exchange difference on a date: each foreign ledger is brought to its balance × the rate on that date.
   *  A fully settled bill (foreign balance nil) leaves its realised gain or loss; an open balance gets its unrealised one. */
  app.post('/api/fx/revalue', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const date = req.body?.date;
    if (!isDate(date)) throw new Bad('Enter the date to restate on');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const rows = (await fxPosition(cl, c, date)).filter(r => r.fx !== 0 || r.inr !== 0);
      const missing = [...new Set(rows.filter(r => r.rate == null).map(r => r.currency))];
      if (missing.length) throw new Bad('Enter the rate on or before ' + date + ' for ' + missing.join(', '));
      const lines = rows.filter(r => Math.abs(r.diff) >= 0.01);
      if (!lines.length) throw new Bad('Nothing to post: every foreign-currency balance is already at the rate of ' + date);
      const fy = (await cl.query('select status from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on', [c, date])).rows[0];
      if (!fy || fy.status === 'closed') throw new Bad('That date is not in an open financial year');
      let gl = (await cl.query(`select id from ledger where company_id = $1 and system_code = 'fx_gl'`, [c])).rows[0]?.id;
      if (!gl) gl = (await cl.query(`insert into ledger (company_id, group_id, system_code, name)
          select $1, id, 'fx_gl', 'Exchange Gain or Loss' from account_group where company_id = $1 and code = 'ie' returning id`, [c])).rows[0].id;
      const t = (await cl.query(`select vt.id, (select id from number_series s where s.voucher_type_id = vt.id and s.is_default limit 1) series_id
        from voucher_type vt where vt.company_id = $1 and vt.base_type = 'journal' and vt.is_active order by vt.code = 'journal' desc limit 1`, [c])).rows[0];
      const number = t.series_id ? (await cl.query('select next_voucher_number($1, $2) n', [t.series_id, date])).rows[0].n : null;
      const v = (await cl.query(`insert into voucher (company_id, voucher_type_id, number, series_id, date, narration, status, source, created_by)
        values ($1,$2,$3,$4,$5,$6,'posted',$7,$8) returning id, number`, [c, t.id, number, t.series_id, date,
        'Exchange difference: foreign-currency balances restated at the rates of ' + date.split('-').reverse().join('-'), JSON.stringify({ kind: 'fx_revaluation', on: date }), req.user.id])).rows[0];
      let n = 0, net = 0;
      for (const r of lines) {
        const vl = (await cl.query(`insert into voucher_line (voucher_id, line_no, ledger_id, dr, cr, narration, fx_currency, fx_amount, fx_rate) values ($1,$2,$3,$4,$5,$6,$7,0,$8) returning id`,
          [v.id, ++n, r.id, Math.max(r.diff, 0), Math.max(-r.diff, 0), `${r.currency} ${r.fx} at ${r.rate}`, r.currency, r.rate])).rows[0].id;
        if ((await cl.query('select is_bill_wise from ledger where id = $1', [r.id])).rows[0].is_bill_wise)
          await cl.query(`insert into bill_ref (voucher_line_id, ref_type, bill_name, amount, fx_amount) values ($1,'on_account',$2,$3,0)`, [vl, v.number || 'FX', Math.abs(r.diff)]);
        net = r2(net + r.diff);
      }
      if (net) await cl.query('insert into voucher_line (voucher_id, line_no, ledger_id, dr, cr, narration) values ($1,$2,$3,$4,$5,$6)',
        [v.id, ++n, gl, Math.max(-net, 0), Math.max(net, 0), net > 0 ? 'Exchange gain' : 'Exchange loss']);
      await audit(cl, req, 'voucher', v.id, 'insert', null, { kind: 'fx_revaluation', date, lines: lines.length, net });
      await cl.query('commit');
      return { id: v.id, number: v.number, lines: lines.length, gain: net };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
}
