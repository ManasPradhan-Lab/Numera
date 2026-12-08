// RNT-01 Rental items, units and rates. Catalogue of what is hired out: serial units (each machine numbered, with hour
// meter, depot, cost, own or hired in from another firm) or bulk counted stock (props, plates, pipes); kits; list rates by
// hour/day/week/month and customer contract rates; the cheapest mix of rates for a hire; settings.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { rentBooks } from './books.ts';
import { bestPrice, hireDays, isDate, r2, ymd, type Rates } from './calc.ts';

export const PERIODS = ['hour', 'day', 'week', 'month'] as const;
const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const numOr = (v: any, what: string, dflt: number | null = null) => { if (v === '' || v == null) return dflt; const n = Number(v); if (!Number.isFinite(n) || n < 0) throw new Bad(`${what} must be a number, 0 or more`); return r2(n); };
export const SETTING_DEFAULT = { buffer_days: 0, month_basis: 'calendar', count_return_day: true, sunday_free: false, late_fee_pct: 100, hold_days: 3, deposit_ledger_id: null as string | null, terms: null as string | null };
export async function rentSettings(db: pg.Pool | pg.PoolClient, c: string) {
  const s = (await db.query(`select buffer_days, month_basis, count_return_day, sunday_free, late_fee_pct::float late_fee_pct, hold_days, deposit_ledger_id, terms from rent_setting where company_id = $1`, [c])).rows[0];
  return (s ?? { ...SETTING_DEFAULT }) as typeof SETTING_DEFAULT;
}

/** Rates of an item for a customer: the customer's agreed rate where there is one, else the list rate. */
export async function ratesFor(db: pg.Pool | pg.PoolClient, item: string, ledger?: string | null): Promise<Rates & { contract?: boolean }> {
  const rows = (await db.query(`select period, rate::float rate, ledger_id from rent_rate where rent_item_id = $1 and (ledger_id is null or ledger_id = $2)`, [item, ledger ?? null])).rows;
  const out: any = {}; for (const r of rows.filter((r: any) => !r.ledger_id)) out[r.period] = r.rate;
  const own = rows.filter((r: any) => r.ledger_id); if (own.length) { for (const r of own) out[r.period] = r.rate; out.contract = true; }
  return out;
}

/** Owned count of an item that can go out: units not retired and not in repair (hired-in ones only till their end), or bulk quantity. */
export async function ownedQty(db: pg.Pool | pg.PoolClient, item: { id: string; track: string; qty_owned: number }, on?: string) {
  if (item.track === 'bulk') return +item.qty_owned;
  return +(await db.query(`select count(*)::int n from rent_unit where rent_item_id = $1 and status in ('available','on_rent') and (hired_until is null or $2::date is null or hired_until >= $2::date)`, [item.id, on ?? null])).rows[0].n;
}

export function registerRentItems(app: FastifyInstance, db: pg.Pool) {
  const B = rentBooks(app, db);
  const itemOf = async (c: string, id: string) => { const r = isUuid(id) && (await db.query(`select * from rent_item where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!r) throw new Bad('No such rental item', 404); return r; };

  app.get('/api/rent/settings', h(async (req) => rentSettings(db, companyOf(req))));
  app.put('/api/rent/settings', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const old = await rentSettings(db, c);
    const int = (v: any, lo: number, hi: number, what: string) => { const n = Math.round(Number(v)); if (!(n >= lo && n <= hi)) throw new Bad(`${what} must be from ${lo} to ${hi}`); return n; };
    const s = { buffer_days: int(b.buffer_days ?? old.buffer_days, 0, 30, 'Days kept back after a return'), month_basis: b.month_basis === '30day' ? '30day' : 'calendar', count_return_day: b.count_return_day !== false,
      sunday_free: !!b.sunday_free, late_fee_pct: (() => { const n = Number(b.late_fee_pct ?? old.late_fee_pct); if (!(n >= 0 && n <= 500)) throw new Bad('Late fee must be from 0 to 500% of the day rate'); return n; })(),
      hold_days: int(b.hold_days ?? old.hold_days, 1, 60, 'Days a hold lasts'), terms: str(b.terms, 4000) || null };
    await db.query(`insert into rent_setting (company_id, buffer_days, month_basis, count_return_day, sunday_free, late_fee_pct, hold_days, terms) values ($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict (company_id) do update set buffer_days = $2, month_basis = $3, count_return_day = $4, sunday_free = $5, late_fee_pct = $6, hold_days = $7, terms = $8, updated_at = now()`,
      [c, s.buffer_days, s.month_basis, s.count_return_day, s.sunday_free, s.late_fee_pct, s.hold_days, s.terms]);
    const now = await rentSettings(db, c); await audit(db, req, 'rent_setting', c, 'update', old, now); return now; }));

  app.get('/api/rent/lookups', h(async (req) => { const c = companyOf(req);
    return { customers: await B.customers(c), suppliers: await B.suppliers(c), depots: await B.depots(c), banks: await B.banks(c),
      categories: (await db.query(`select distinct category from rent_item where company_id = $1 and category is not null order by 1`, [c])).rows.map((r: any) => r.category),
      items: (await db.query(`select id, code, name, track, uqc, deposit_each::float deposit_each, min_days from rent_item where company_id = $1 and is_active order by name`, [c])).rows }; }));

  // ---------- items ----------
  app.get('/api/rent/items', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select i.id, i.code, i.name, i.category, i.track, i.uqc, i.qty_owned::float qty_owned, i.sac, i.gst_rate::float gst_rate, i.replacement_value::float replacement_value,
        i.deposit_each::float deposit_each, i.min_days, i.hours_per_day::float hours_per_day, i.kit_of, i.is_active, i.notes,
        coalesce((select jsonb_object_agg(period, rate::float) from rent_rate r where r.rent_item_id = i.id and r.ledger_id is null), '{}') rates,
        (select count(*) from rent_rate r where r.rent_item_id = i.id and r.ledger_id is not null)::int contracts,
        coalesce((select jsonb_object_agg(status, n) from (select status, count(*)::int n from rent_unit u where u.rent_item_id = i.id group by status) x), '{}') units,
        coalesce((select sum(case when m.kind = 'out' then ml.qty else -ml.qty end) from rent_move_line ml join rent_move m on m.id = ml.move_id join rent_booking_line bl on bl.id = ml.line_id where bl.rent_item_id = i.id), 0)::float out_qty
      from rent_item i where i.company_id = $1 order by i.is_active desc, i.name`, [c])).rows;
    for (const r of rows) { const u = r.units; r.owned = r.track === 'bulk' ? r.qty_owned : (u.available || 0) + (u.on_rent || 0); r.on_rent = r.track === 'bulk' ? Math.max(0, r.out_qty) : (u.on_rent || 0);
      r.utilisation = r.owned ? Math.round(r.on_rent / r.owned * 100) : 0; }
    return rows; }));
  app.get('/api/rent/items/:id', h(async (req) => { const c = companyOf(req); const i = await itemOf(c, (req.params as any).id);
    const rates = (await db.query(`select r.id, r.period, r.rate::float rate, r.ledger_id, l.name customer from rent_rate r left join ledger l on l.id = r.ledger_id where r.rent_item_id = $1 order by l.name nulls first, array_position(array['hour','day','week','month'], r.period)`, [i.id])).rows;
    const units = i.track === 'unit' ? (await db.query(`select u.id, u.unit_no, u.serial_no, u.status, g.name depot, u.meter::float meter, u.hired_from, l.name hired_from_name, to_char(u.hired_until,'YYYY-MM-DD') hired_until from rent_unit u left join godown g on g.id = u.godown_id left join ledger l on l.id = u.hired_from where u.rent_item_id = $1 order by u.unit_no`, [i.id])).rows : [];
    return { ...i, qty_owned: +i.qty_owned, gst_rate: +i.gst_rate, deposit_each: +i.deposit_each, replacement_value: i.replacement_value == null ? null : +i.replacement_value, hours_per_day: i.hours_per_day == null ? null : +i.hours_per_day, rates, units }; }));
  const input = async (c: string, b: any, id: string | null) => {
    const name = str(b.name, 120); if (!name) throw new Bad('Give the rental item a name');
    const code = str(b.code, 30).toUpperCase() || name.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() + '-' + String(Date.now()).slice(-4);
    if ((await db.query(`select 1 from rent_item where company_id = $1 and (code = $2 or lower(name) = lower($3)) and ($4::uuid is null or id <> $4)`, [c, code, name, id])).rowCount) throw new Bad('Another rental item has this code or name');
    const track = b.track === 'bulk' ? 'bulk' : 'unit'; const uqc = str(b.uqc, 3).toUpperCase() || 'NOS';
    if (!(await db.query('select 1 from uqc where code = $1', [uqc])).rowCount) throw new Bad('Unknown unit ' + uqc);
    const sac = str(b.sac, 6) || '997319'; if (!/^99[0-9]{4}$/.test(sac)) throw new Bad('SAC is 6 digits starting 99 (997313 construction machinery, 997314 computers and office machines, 997319 other machinery)');
    const gst = Number(b.gst_rate ?? 18); if (!(await db.query('select 1 from gst_rate where rate = $1', [gst])).rowCount) throw new Bad('Choose a GST rate in use (hire of goods is taxed at the rate of the goods)');
    const kit = (Array.isArray(b.kit_of) ? b.kit_of : []).filter((k: any) => k && k.rent_item_id).map((k: any) => ({ rent_item_id: String(k.rent_item_id), qty: Number(k.qty) || 1 }));
    for (const k of kit) { if (k.rent_item_id === id) throw new Bad('A kit cannot contain itself'); if (!(k.qty > 0)) throw new Bad('Kit quantities must be more than 0');
      if (!isUuid(k.rent_item_id) || !(await db.query(`select 1 from rent_item where id = $1 and company_id = $2`, [k.rent_item_id, c])).rowCount) throw new Bad('Choose kit parts from your rental items'); }
    const min = Math.round(Number(b.min_days ?? 1)); if (!(min >= 1 && min <= 365)) throw new Bad('Minimum hire is 1 to 365 days');
    const hpd = numOr(b.hours_per_day, 'Hours a day'); if (hpd === 0) throw new Bad('Hours a day must be more than 0, or left empty');
    return { code, name, category: str(b.category, 60) || null, track, uqc, qty_owned: track === 'bulk' ? numOr(b.qty_owned, 'Quantity owned', 0)! : 0, sac, gst_rate: gst,
      replacement_value: numOr(b.replacement_value, 'Replacement value'), deposit_each: numOr(b.deposit_each, 'Deposit', 0)!, min_days: min, hours_per_day: hpd, kit_of: JSON.stringify(kit), notes: str(b.notes, 1000) || null, is_active: b.is_active !== false };
  };
  const saveRates = async (cl: pg.Pool | pg.PoolClient, item: string, c: string, list: any[], ledger: string | null) => {
    await cl.query(`delete from rent_rate where rent_item_id = $1 and ${ledger ? 'ledger_id = $2' : 'ledger_id is null'}`, ledger ? [item, ledger] : [item]);
    for (const p of PERIODS) { const v = list.find((r: any) => r.period === p)?.rate; if (v === '' || v == null) continue; const n = Number(v); if (!(n >= 0)) throw new Bad(`The ${p} rate must be 0 or more`);
      await cl.query(`insert into rent_rate (rent_item_id, ledger_id, period, rate) values ($1,$2,$3,$4)`, [item, ledger, p, r2(n)]); }
  };
  app.post('/api/rent/items', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const v = await input(c, b, null);
    const cols = Object.keys(v); const r = (await db.query(`insert into rent_item (company_id, ${cols.join(',')}) values ($1, ${cols.map((_, i) => '$' + (i + 2)).join(',')}) returning *`, [c, ...Object.values(v)])).rows[0];
    const rates = Array.isArray(b.rates) ? b.rates : Object.entries(b.rates || {}).map(([period, rate]) => ({ period, rate }));
    if (!rates.some((x: any) => x.rate !== '' && x.rate != null)) { await db.query('delete from rent_item where id = $1', [r.id]); throw new Bad('Give at least one rate (day, week or month)'); }
    await saveRates(db, r.id, c, rates, null); await audit(db, req, 'rent_item', r.id, 'insert', null, { ...r, rates }); return r; }));
  app.put('/api/rent/items/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const old = await itemOf(c, (req.params as any).id); const b: any = req.body || {}; const v = await input(c, { ...old, ...b }, old.id);
    if (old.track !== v.track && (await db.query(`select 1 from rent_booking_line where rent_item_id = $1 union select 1 from rent_unit where rent_item_id = $1`, [old.id])).rowCount) throw new Bad('This item has units or bookings: it cannot change between numbered and counted');
    const cols = Object.keys(v); const r = (await db.query(`update rent_item set ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1 returning *`, [old.id, ...Object.values(v)])).rows[0];
    if (b.rates) await saveRates(db, old.id, c, Array.isArray(b.rates) ? b.rates : Object.entries(b.rates).map(([period, rate]) => ({ period, rate })), null);
    await audit(db, req, 'rent_item', old.id, 'update', old, r); return r; }));
  // customer contract rates
  app.put('/api/rent/items/:id/contract', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const i = await itemOf(c, (req.params as any).id); const b: any = req.body || {};
    if (!(await B.customer(c, String(b.ledger_id || '')))) throw new Bad('Choose the customer');
    const list = Array.isArray(b.rates) ? b.rates : Object.entries(b.rates || {}).map(([period, rate]) => ({ period, rate }));
    await saveRates(db, i.id, c, list, b.ledger_id); await audit(db, req, 'rent_rate', i.id, 'update', null, { ledger_id: b.ledger_id, rates: list });
    return ratesFor(db, i.id, b.ledger_id); }));

  // ---------- price for a hire (cheapest mix) ----------
  app.get('/api/rent/price', h(async (req) => { const c = companyOf(req); const q: any = req.query; const i = await itemOf(c, String(q.item || ''));
    if (!isDate(q.from) || !isDate(q.to) || q.to < q.from) throw new Bad('Give the hire dates');
    const s = await rentSettings(db, c); const days = Math.max(hireDays(q.from, q.to, s.count_return_day), i.min_days); const rates = await ratesFor(db, i.id, q.customer || null);
    const best = bestPrice(days, rates); if (!best) throw new Bad(`${i.name} has no day, week or month rate`); const qty = Number(q.qty) || 1;
    // the single period that fits best, to put on the booking line
    const per = (['month', 'week', 'day'] as const).filter(p => rates[p] != null).map(p => ({ period: p, rate: rates[p]!, amount: r2(rates[p]! * Math.ceil(days / ({ month: 30, week: 7, day: 1 })[p])) })).sort((a, b) => a.amount - b.amount)[0];
    return { item: i.name, days, rates, contract: !!rates.contract, each: best.amount, plan: best.plan, amount: r2(best.amount * qty), suggest: per, deposit: r2(+i.deposit_each * qty), min_days: i.min_days }; }));

  // ---------- units ----------
  app.get('/api/rent/units', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select u.id, u.unit_no, u.serial_no, u.status, u.rent_item_id, i.name item, i.category, u.godown_id, g.name depot, u.cost::float cost, to_char(u.bought_on,'YYYY-MM-DD') bought_on, u.asset_ref, u.meter::float meter,
        u.hired_from, l.name hired_from_name, u.hire_cost::float hire_cost, to_char(u.hired_until,'YYYY-MM-DD') hired_until, u.notes,
        (select jsonb_build_object('booking', b.number, 'booking_id', b.id, 'customer', cl.name, 'site', b.site, 'since', to_char(m.date,'YYYY-MM-DD'), 'due', to_char(b.end_on,'YYYY-MM-DD'))
           from rent_move_line ml join rent_move m on m.id = ml.move_id join rent_booking b on b.id = m.booking_id join ledger cl on cl.id = b.ledger_id
           where ml.unit_id = u.id and m.kind = 'out' and u.status = 'on_rent' order by m.date desc, m.created_at desc limit 1) hire
      from rent_unit u join rent_item i on i.id = u.rent_item_id left join godown g on g.id = u.godown_id left join ledger l on l.id = u.hired_from
      where u.company_id = $1 order by i.name, u.unit_no`, [c])).rows; }));
  const unitInput = async (c: string, b: any, id: string | null) => {
    const unit_no = str(b.unit_no, 40).toUpperCase(); if (!unit_no) throw new Bad('Give the unit number (as painted on the machine)');
    if ((await db.query(`select 1 from rent_unit where company_id = $1 and unit_no = $2 and ($3::uuid is null or id <> $3)`, [c, unit_no, id])).rowCount) throw new Bad(`Unit ${unit_no} already exists`);
    const it = isUuid(b.rent_item_id) && (await db.query(`select id, track from rent_item where id = $1 and company_id = $2`, [b.rent_item_id, c])).rows[0]; if (!it) throw new Bad('Choose the rental item');
    if (it.track !== 'unit') throw new Bad('That item is counted in bulk: change its quantity owned instead of adding units');
    if (b.godown_id && !(await B.isDepot(c, b.godown_id))) throw new Bad('Choose a depot (godown) of this company');
    const hired = b.hired_from || null; if (hired && !(await B.isSupplier(c, hired))) throw new Bad('Hired in from: choose a supplier');
    if (hired && !isDate(b.hired_until)) throw new Bad('Give the date the hired-in unit goes back');
    if (b.bought_on && !isDate(b.bought_on)) throw new Bad('Purchase date is not a date');
    return { rent_item_id: it.id, unit_no, serial_no: str(b.serial_no, 60) || null, godown_id: b.godown_id || null, cost: numOr(b.cost, 'Cost'), bought_on: b.bought_on || null, asset_ref: str(b.asset_ref, 40) || null,
      meter: numOr(b.meter, 'Hour meter', 0)!, hired_from: hired, hire_cost: hired ? numOr(b.hire_cost, 'Hire cost') : null, hired_until: hired ? b.hired_until : null, notes: str(b.notes, 500) || null };
  };
  app.post('/api/rent/units', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = await unitInput(c, req.body || {}, null); const cols = Object.keys(v);
    const r = (await db.query(`insert into rent_unit (company_id, ${cols.join(',')}) values ($1, ${cols.map((_, i) => '$' + (i + 2)).join(',')}) returning *`, [c, ...Object.values(v)])).rows[0];
    await audit(db, req, 'rent_unit', r.id, 'insert', null, r); return r; }));
  app.put('/api/rent/units/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const id = (req.params as any).id;
    const old = isUuid(id) && (await db.query(`select * from rent_unit where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!old) throw new Bad('No such unit', 404);
    const v = await unitInput(c, { ...old, bought_on: ymd(old.bought_on), hired_until: ymd(old.hired_until), ...(req.body as any) }, old.id);
    if (v.rent_item_id !== old.rent_item_id && old.status === 'on_rent') throw new Bad('The unit is on hire: it cannot move to another item now');
    const cols = Object.keys(v); const r = (await db.query(`update rent_unit set ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1 returning *`, [old.id, ...Object.values(v)])).rows[0];
    await audit(db, req, 'rent_unit', old.id, 'update', old, r); return r; }));
  app.post('/api/rent/units/:id/status', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const id = (req.params as any).id; const to = String((req.body as any)?.status);
    if (!['available', 'repair', 'retired'].includes(to)) throw new Bad('Status is available, repair or retired');
    const u = isUuid(id) && (await db.query(`select * from rent_unit where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!u) throw new Bad('No such unit', 404);
    if (u.status === 'on_rent') throw new Bad(`Unit ${u.unit_no} is on hire: take it back first`, 409);
    await db.query(`update rent_unit set status = $2, notes = coalesce(nullif($3,''), notes) where id = $1`, [u.id, to, str((req.body as any)?.note, 500)]);
    await audit(db, req, 'rent_unit', u.id, 'update', { status: u.status }, { status: to }); return { ok: true, status: to }; }));
}
