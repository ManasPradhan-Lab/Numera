// FA-01 Asset register: classes, assets (bought from the bank, on credit, from an existing entry, or brought in as opening),
// moves between locations and people, and sale or scrapping with profit or loss.
// FA-02 Depreciation: Companies Act 2013 Schedule II (useful life, 5% residual, straight line or written-down value, by the
// day), posted as a journal per run; fixed asset schedule; Income-tax block of assets (written-down value per rate, half
// the rate on additions put to use for less than 180 days in the year), with the opening WDV from the last return.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, num, todayIst } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const r2 = (n: number) => Math.round(n * 100) / 100;
const DAY = 86400000;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1;   // both days counted
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const yearStartOf = (d: string) => (+d.slice(5, 7) >= 4 ? d.slice(0, 4) : String(+d.slice(0, 4) - 1)) + '-04-01';

/** Schedule II lives (Part C) and Income-tax block rates, as defaults a company can change. */
export const CLASSES: [string, string, number | null, number | null][] = [
  ['LAND', 'Land', null, null],
  ['BLDG', 'Buildings (other than factory)', 60, 10],
  ['FBLD', 'Factory Buildings', 30, 10],
  ['PM', 'Plant and Machinery', 15, 15],
  ['FURN', 'Furniture and Fittings', 10, 10],
  ['ELEC', 'Electrical Installations', 10, 10],
  ['OFF', 'Office Equipment', 5, 15],
  ['COMP', 'Computers and Laptops', 3, 40],
  ['SERV', 'Servers and Networks', 6, 40],
  ['CAR', 'Motor Cars', 8, 15],
  ['TWO', 'Motorcycles and Scooters', 10, 15],
  ['SOFT', 'Computer Software', 3, 40],
];

async function ensureClasses(db: Db, c: string) {
  if ((await db.query('select 1 from asset_class where company_id = $1 limit 1', [c])).rowCount) return;
  let n = 0; for (const [code, name, life, it] of CLASSES)
    await db.query(`insert into asset_class (company_id, code, name, life_years, it_rate, sort) values ($1,$2,$3,$4,$5,$6) on conflict do nothing`, [c, code, name, life, it, ++n]);
}
const ledgerFor = async (db: Db, c: string, code: string, name: string, group: string) => (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id
  ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, $2, $3 from account_group where company_id = $1 and code = $4 returning id`, [c, code, name, group])).rows[0].id;
/** The class's cost and accumulated-depreciation ledgers (both under Fixed Assets), made on first use. */
async function classLedgers(db: Db, c: string, k: any) {
  let cost = k.ledger_id, acc = k.acc_ledger_id;
  if (!cost) { cost = await ledgerFor(db, c, 'fa_' + k.code.toLowerCase(), k.name, 'fa'); await db.query('update asset_class set ledger_id = $2 where id = $1', [k.id, cost]); }
  if (!acc) { acc = await ledgerFor(db, c, 'fad_' + k.code.toLowerCase(), 'Accumulated Depreciation: ' + k.name, 'fa'); await db.query('update asset_class set acc_ledger_id = $2 where id = $1', [k.id, acc]); }
  return { cost, acc };
}

type A = { id: string; code: string; name: string; class_id: string; cost: number; residual: number; life: number | null; method: string; put_to_use: string; opening_dep: number; disposal_dep: number; status: string; voucher_id?: string | null; disposed_on: string | null; run_dep: number };
async function loadAssets(db: Db, c: string, where = '', args: unknown[] = []) {
  return (await db.query(`select a.id, a.code, a.name, a.class_id, a.cost::float cost, a.residual::float residual, coalesce(a.life_years, k.life_years)::float life, k.method,
      to_char(a.put_to_use,'YYYY-MM-DD') put_to_use, a.opening_dep::float opening_dep, a.disposal_dep::float disposal_dep, a.status, a.voucher_id, to_char(a.disposed_on,'YYYY-MM-DD') disposed_on,
      coalesce((select sum((l->>'amount')::numeric) from depreciation_run r, jsonb_array_elements(r.lines) l where r.company_id = a.company_id and r.status = 'posted' and l->>'asset_id' = a.id::text), 0)::float run_dep
    from asset a join asset_class k on k.id = a.class_id where a.company_id = $1 ${where} order by a.code`, [c, ...args])).rows as A[];
}
/** Depreciation for the days the asset is in use between from and to, never taking it below its residual value. */
export function depFor(a: { cost: number; residual: number; life: number | null; method: string; put_to_use: string }, acc: number, from: string, to: string) {
  if (!a.life) return 0;
  const start = a.put_to_use > from ? a.put_to_use : from; if (start > to) return 0;
  const d = days(start, to), room = r2(a.cost - a.residual - acc); if (room <= 0) return 0;
  const rate = a.method === 'wdv' ? 1 - Math.pow(Math.max(a.residual, 1) / a.cost, 1 / a.life) : 0;
  const amt = a.method === 'wdv' ? (a.cost - acc) * rate * d / 365 : (a.cost - a.residual) / a.life * d / 365;
  return Math.min(r2(amt), room);
}
const accOf = (a: A) => r2(a.opening_dep + a.run_dep + a.disposal_dep);

export function registerAssets(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, url: string, payload: any) => { const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body; };
  const lastRunTo = async (c: string) => (await db.query(`select to_char(max(date_to),'YYYY-MM-DD') d from depreciation_run where company_id = $1 and status = 'posted'`, [c])).rows[0].d as string | null;
  const booksFrom = async (c: string) => (await db.query(`select to_char(books_from,'YYYY-MM-DD') d from company where id = $1`, [c])).rows[0]?.d as string | null;
  const kindOf = async (c: string, id: unknown) => (await db.query(`select g.code from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [id, c])).rows[0]?.code as string | undefined;

  // ---- classes ----
  app.get('/api/assets/classes', h(async (req) => { const c = companyOf(req); await ensureClasses(db, c);
    return (await db.query(`select k.id, k.code, k.name, k.life_years::float life_years, k.method, k.residual_pct::float residual_pct, k.it_rate::float it_rate, cl.name ledger, al.name acc_ledger,
        (select count(*)::int from asset a where a.class_id = k.id) assets
      from asset_class k left join ledger cl on cl.id = k.ledger_id left join ledger al on al.id = k.acc_ledger_id where k.company_id = $1 order by k.sort, k.name`, [c])).rows; }));
  app.post('/api/assets/classes', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; await ensureClasses(db, c);
    const name = str(b.name, 80); if (!name) throw new Bad('Give the class a name');
    const code = str(b.code, 8).toUpperCase() || name.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase();
    const life = b.life_years === '' || b.life_years == null ? null : num(b.life_years); if (life != null && !(life > 0 && life <= 100)) throw new Bad('Useful life is 1 to 100 years (blank for land)');
    const it = b.it_rate === '' || b.it_rate == null ? null : num(b.it_rate); if (it != null && !(it >= 0 && it <= 100)) throw new Bad('Income-tax rate is 0 to 100%');
    const method = b.method === 'wdv' ? 'wdv' : 'slm'; const res = b.residual_pct === '' || b.residual_pct == null ? 5 : num(b.residual_pct); if (!(res >= 0 && res < 100)) throw new Bad('Residual value is 0 to 99%');
    if (b.id) {
      const r = await db.query(`update asset_class set name = $3, life_years = $4, method = $5, residual_pct = $6, it_rate = $7 where id = $1 and company_id = $2 returning id`, [b.id, c, name, life, method, res, it]);
      if (!r.rowCount) throw new Bad('No such class', 404); await audit(db, req, 'asset_class', b.id, 'update', null, { name, life, method, res, it }); return { id: b.id };
    }
    if ((await db.query('select 1 from asset_class where company_id = $1 and code = $2', [c, code])).rowCount) throw new Bad(`Code ${code} is in use`, 409);
    const id = (await db.query(`insert into asset_class (company_id, code, name, life_years, method, residual_pct, it_rate) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, code, name, life, method, res, it])).rows[0].id;
    await audit(db, req, 'asset_class', id, 'insert', null, { code, name }); return { id };
  }));

  // ---- register ----
  app.get('/api/assets', h(async (req) => {
    const c = companyOf(req); await ensureClasses(db, c); const on = isDate(req.query?.on) ? req.query.on : todayIst();
    const rows = (await db.query(`select a.id, a.code, a.name, k.name class, k.code class_code, a.location, e.name custodian, a.serial_no, to_char(a.put_to_use,'YYYY-MM-DD') put_to_use, a.cost::float cost, a.status, v.number voucher
      from asset a join asset_class k on k.id = a.class_id left join employee e on e.id = a.custodian_id left join voucher v on v.id = a.voucher_id where a.company_id = $1 order by a.code`, [c])).rows;
    const acc = new Map((await loadAssets(db, c)).map(a => [a.id, accOf(a)]));
    for (const r of rows) { r.acc_dep = r.status === 'active' ? acc.get(r.id) || 0 : 0; r.book_value = r.status === 'active' ? r2(r.cost - r.acc_dep) : 0; }
    const live = rows.filter(r => r.status === 'active');
    return { on, rows, totals: { count: live.length, cost: r2(live.reduce((s, r) => s + r.cost, 0)), acc_dep: r2(live.reduce((s, r) => s + r.acc_dep, 0)), book_value: r2(live.reduce((s, r) => s + r.book_value, 0)) } };
  }));
  app.get('/api/assets/:id', h(async (req) => {
    const c = companyOf(req);
    const a = (await db.query(`select a.*, a.cost::float cost, a.residual::float residual, a.opening_dep::float opening_dep, a.disposal_dep::float disposal_dep, a.sale_value::float sale_value, a.life_years::float life_years,
        to_char(a.bought_on,'YYYY-MM-DD') bought_on, to_char(a.put_to_use,'YYYY-MM-DD') put_to_use, to_char(a.disposed_on,'YYYY-MM-DD') disposed_on,
        k.name class, k.method, coalesce(a.life_years, k.life_years)::float life, e.name custodian, cc.name cost_centre, v.number voucher, dv.number disposal_voucher
      from asset a join asset_class k on k.id = a.class_id left join employee e on e.id = a.custodian_id left join cost_centre cc on cc.id = a.cost_centre_id
      left join voucher v on v.id = a.voucher_id left join voucher dv on dv.id = a.disposal_voucher_id where a.id = $1 and a.company_id = $2`, [req.params.id, c])).rows[0];
    if (!a) throw new Bad('No such asset', 404);
    a.moves = (await db.query(`select to_char(m.date,'YYYY-MM-DD') date, m.from_location, m.to_location, fe.name from_custodian, te.name to_custodian, m.note from asset_move m
      left join employee fe on fe.id = m.from_custodian left join employee te on te.id = m.to_custodian where m.asset_id = $1 order by m.date, m.created_at`, [a.id])).rows;
    a.runs = (await db.query(`select to_char(r.date_from,'YYYY-MM-DD') date_from, to_char(r.date_to,'YYYY-MM-DD') date_to, (l->>'amount')::float amount, v.number voucher
      from depreciation_run r cross join jsonb_array_elements(r.lines) l left join voucher v on v.id = r.voucher_id where r.company_id = $1 and r.status = 'posted' and l->>'asset_id' = $2 order by r.date_to`, [c, a.id])).rows;
    a.acc_dep = r2(a.opening_dep + a.runs.reduce((s: number, r: any) => s + r.amount, 0) + a.disposal_dep);
    a.book_value = a.status === 'active' ? r2(a.cost - a.acc_dep) : 0; return a;
  }));

  app.post('/api/assets', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; await ensureClasses(db, c);
    const name = str(b.name, 120); if (!name) throw new Bad('Give the asset a name');
    const k = (await db.query('select * from asset_class where id = $1 and company_id = $2', [b.class_id, c])).rows[0]; if (!k) throw new Bad('Choose the asset class');
    if (!isDate(b.bought_on)) throw new Bad('Give the date it was bought'); const put = isDate(b.put_to_use) ? b.put_to_use : b.bought_on;
    if (put < b.bought_on) throw new Bad('It cannot be put to use before it was bought');
    const cost = num(b.cost); if (!(cost > 0)) throw new Bad('Give the cost (without GST that is claimed as input credit)');
    const residual = b.residual === '' || b.residual == null ? r2(cost * Number(k.residual_pct) / 100) : num(b.residual); if (residual < 0 || residual >= cost) throw new Bad('Residual value must be less than the cost');
    const life = b.life_years === '' || b.life_years == null ? null : num(b.life_years); if (life != null && !(life > 0 && life <= 100)) throw new Bad('Useful life is 1 to 100 years');
    const mode = String(b.pay?.mode || 'opening'); const lr = await lastRunTo(c);
    const opening = mode === 'opening' ? num(b.opening_dep) : 0; if (opening < 0 || opening > cost - residual) throw new Bad('Depreciation before the books started cannot be more than cost less residual value');
    if (mode !== 'opening' && lr && put <= lr) throw new Bad(`Depreciation is already worked out to ${lr.split('-').reverse().join('-')}: put the asset to use after that, or cancel the last run`, 409);
    const custodian = b.custodian_id || null, cc = b.cost_centre_id || null;
    if (custodian && !(await db.query('select 1 from employee where id = $1 and company_id = $2', [custodian, c])).rowCount) throw new Bad('No such employee');
    const L = await classLedgers(db, c, k);
    let voucherId: string | null = null;
    if (mode === 'bank' || mode === 'party') {
      const g = await kindOf(c, b.pay.ledger_id);
      if (mode === 'bank' && !['bank', 'cash', 'bod'].includes(g || '')) throw new Bad('Choose the bank or cash account it was paid from');
      if (mode === 'party' && !['sc', 'cl', 'sd'].includes(g || '')) throw new Bad('Choose the supplier it was bought from on credit');
      const v = await call(req, '/api/vouchers', { type: mode === 'bank' ? 'payment' : 'journal', date: b.bought_on, narration: `Asset bought: ${name}${b.supplier ? ' from ' + str(b.supplier, 80) : ''}`,
        lines: [{ ledger_id: L.cost, dr: cost }, { ledger_id: b.pay.ledger_id, cr: cost, ...(mode === 'bank' && g === 'bank' ? { bank: { mode: 'neft' } } : {}) }] });
      voucherId = v.id;
    } else if (mode === 'existing') {
      const v = (await db.query(`select v.id from voucher v where (v.id::text = $1 or v.number = $1) and v.company_id = $2 and v.status = 'posted' order by v.date desc limit 1`, [String(b.pay.voucher_id || b.pay.voucher_number || '').trim(), c])).rows[0]; if (!v) throw new Bad('No posted entry with that number: give the purchase bill or voucher number');
      voucherId = v.id;
      // The entry must have put this much into fixed asset accounts, less what other assets already took from it.
      const put = Number((await db.query(`select coalesce(sum(e.dr),0) - coalesce(sum(e.cr),0) n from voucher_line e join ledger l on l.id = e.ledger_id join account_group g on g.id = l.group_id where e.voucher_id = $1 and g.code = 'fa'`, [v.id])).rows[0].n);
      const used = (await db.query(`select code, cost::float cost from asset where company_id = $1 and voucher_id = $2`, [c, v.id])).rows;
      const left = r2(put - used.reduce((t: number, x: any) => t + x.cost, 0));
      if (cost > left + 0.005) throw new Bad(put <= 0 ? 'That entry does not put anything into a fixed asset account: choose the purchase bill or voucher that booked this asset'
        : `That entry puts ₹${r2(put)} into fixed asset accounts${used.length ? `, of which ₹${r2(put - left)} is already used by ${used.map((x: any) => x.code).join(', ')}` : ''}: ₹${Math.max(left, 0)} is left for this asset`);
    } else if (mode !== 'opening') throw new Bad('Say how it was bought: paid, on credit, already entered, or opening');
    const n = (await db.query(`select coalesce(max(substring(code from 3)::int), 0) + 1 n from asset where company_id = $1 and code ~ '^FA[0-9]+$'`, [c])).rows[0].n;
    const code = str(b.code, 20) || 'FA' + String(n).padStart(4, '0');
    if ((await db.query('select 1 from asset where company_id = $1 and code = $2', [c, code])).rowCount) throw new Bad(`Code ${code} is in use`, 409);
    const id = (await db.query(`insert into asset (company_id, code, name, class_id, location, branch_id, cost_centre_id, custodian_id, serial_no, supplier, bought_on, put_to_use, cost, residual, life_years, opening_dep, voucher_id, note)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) returning id`,
      [c, code, name, k.id, str(b.location, 80) || null, b.branch_id || null, cc, custodian, str(b.serial_no, 60) || null, str(b.supplier, 100) || null, b.bought_on, put, cost, residual, life, opening, voucherId, str(b.note, 300) || null])).rows[0].id;
    await audit(db, req, 'asset', id, 'insert', null, { code, name, cost, mode });
    return { id, code, voucher: voucherId ? (await db.query('select number from voucher where id = $1', [voucherId])).rows[0].number : null };
  }));
  app.put('/api/assets/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const name = str(b.name, 120); if (!name) throw new Bad('Give the asset a name');
    const r = await db.query(`update asset set name = $3, serial_no = $4, note = $5, cost_centre_id = $6 where id = $1 and company_id = $2 returning id`, [req.params.id, c, name, str(b.serial_no, 60) || null, str(b.note, 300) || null, b.cost_centre_id || null]);
    if (!r.rowCount) throw new Bad('No such asset', 404); await audit(db, req, 'asset', req.params.id, 'update', null, { name }); return { id: req.params.id };
  }));
  app.post('/api/assets/:id/move', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const a = (await db.query(`select * from asset where id = $1 and company_id = $2`, [req.params.id, c])).rows[0]; if (!a) throw new Bad('No such asset', 404);
    if (a.status !== 'active') throw new Bad('This asset has been sold or scrapped', 409);
    const date = isDate(b.date) ? b.date : todayIst(); const to = str(b.to_location, 80) || a.location; const tc = b.to_custodian === undefined ? a.custodian_id : (b.to_custodian || null);
    if (to === a.location && tc === a.custodian_id) throw new Bad('Give the new location or person');
    await db.query(`insert into asset_move (asset_id, date, from_location, to_location, from_custodian, to_custodian, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [a.id, date, a.location, to, a.custodian_id, tc, str(b.note, 200) || null, req.user?.id]);
    await db.query('update asset set location = $2, custodian_id = $3 where id = $1', [a.id, to, tc]);
    await audit(db, req, 'asset', a.id, 'update', { location: a.location }, { location: to }); return { ok: true };
  }));
  // Sale or scrapping: depreciation up to the day before, then the asset leaves the books with profit or loss.
  // Remove an asset entered by mistake: only while it was never depreciated, moved or sold; its purchase entry can be cancelled after.
  app.delete('/api/assets/:id', h(async (req: any) => {
    mustEdit(req); const c = companyOf(req); const why = str(req.body?.reason ?? req.query?.reason, 200); if (!why) throw new Bad('Give the reason');
    const [a] = await loadAssets(db, c, 'and a.id = $2', [req.params.id]); if (!a) throw new Bad('No such asset', 404);
    if (a.status !== 'active') throw new Bad('A sold or scrapped asset stays on the register', 409);
    if ((await db.query(`select 1 from capex_capitalisation k where k.voucher_id = $1`, [a.voucher_id ?? null]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('This asset came from a capex project: undo the capitalisation in Capex Projects', 409);
    const dep = (await db.query(`select 1 from depreciation_run r, jsonb_array_elements(r.lines) l where r.company_id = $1 and r.status = 'posted' and l->>'asset_id' = $2 limit 1`, [c, a.id])).rowCount;
    if (dep) throw new Bad('Depreciation has been run on this asset: cancel those runs first', 409);
    if ((await db.query(`select 1 from asset_move where asset_id = $1 limit 1`, [a.id])).rowCount) throw new Bad('The asset has been moved: it stays on the register', 409);
    await db.query(`delete from asset where id = $1`, [a.id]); await audit(db, req, 'asset', a.id, 'delete', { code: a.code, name: a.name, cost: a.cost }, { reason: why }); return { ok: true }; }));
  app.post('/api/assets/:id/dispose', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const [a] = await loadAssets(db, c, 'and a.id = $2', [req.params.id]); if (!a) throw new Bad('No such asset', 404);
    if (a.status !== 'active') throw new Bad('Already sold or scrapped', 409);
    if (!isDate(b.date) || b.date < a.put_to_use) throw new Bad('Give the date of sale (on or after it was put to use)');
    const lr = await lastRunTo(c); if (lr && b.date <= lr) throw new Bad(`Depreciation is worked out to ${lr.split('-').reverse().join('-')}: cancel that run, or sell after that date`, 409);
    const sale = num(b.sale_value); if (sale < 0) throw new Bad('Sale value cannot be negative');
    // With no run yet, depreciation starts when the books start (opening assets carry what came before as opening_dep).
    const bf = await booksFrom(c); const from = lr ? addDays(lr, 1) : (bf && bf > a.put_to_use ? bf : a.put_to_use); const part = depFor(a, accOf(a), from, addDays(b.date, -1));
    const acc = accOf(a); const k = (await db.query('select * from asset_class where id = $1', [a.class_id])).rows[0]; const L = await classLedgers(db, c, k);
    // An asset linked to an existing entry leaves the fixed asset ledger that entry debited, when that was not the class ledger.
    if (a.voucher_id) { const own = (await db.query(`select e.ledger_id from voucher_line e join ledger l on l.id = e.ledger_id join account_group g on g.id = l.group_id where e.voucher_id = $1 and g.code = 'fa' and e.dr > 0 order by (e.ledger_id = $2) desc, e.dr desc limit 1`, [a.voucher_id, L.cost])).rows[0]; if (own) L.cost = own.ledger_id; }
    const dep = await ledgerFor(db, c, 'dep_exp', 'Depreciation', 'ie');
    const lines: any[] = []; let type = 'journal';
    if (sale > 0) {
      const g = await kindOf(c, b.ledger_id); if (!g) throw new Bad('Choose where the sale money goes (bank, cash or the buyer)');
      if (['bank', 'cash', 'bod'].includes(g)) type = 'receipt';
      lines.push({ ledger_id: b.ledger_id, dr: sale, ...(g === 'bank' ? { bank: { mode: 'neft' } } : {}) });
    }
    if (acc > 0) lines.push({ ledger_id: L.acc, dr: acc });
    if (part > 0) lines.push({ ledger_id: dep, dr: part });
    lines.push({ ledger_id: L.cost, cr: a.cost });
    const diff = r2(a.cost - sale - acc - part);
    if (diff > 0) lines.push({ ledger_id: await ledgerFor(db, c, 'asset_loss', 'Loss on Sale of Assets', 'ie'), dr: diff });
    if (diff < 0) lines.push({ ledger_id: await ledgerFor(db, c, 'asset_gain', 'Profit on Sale of Assets', 'ii'), cr: -diff });
    const v = await call(req, '/api/vouchers', { type, date: b.date, narration: `${sale > 0 ? 'Sale' : 'Scrapping'} of ${a.code} ${a.name}: cost ₹${a.cost}, depreciation ₹${r2(acc + part)}${diff ? (diff > 0 ? ', loss ₹' + diff : ', profit ₹' + -diff) : ''}`, lines });
    await db.query(`update asset set status = 'disposed', disposed_on = $2, sale_value = $3, disposal_dep = $4, disposal_voucher_id = $5 where id = $1`, [a.id, b.date, sale, part, v.id]);
    await audit(db, req, 'asset', a.id, 'update', { status: 'active' }, { status: 'disposed', sale, voucher: v.number });
    return { voucher: v.number, depreciation: part, profit: -diff };
  }));

  // ---- depreciation (Companies Act) ----
  const plan = async (c: string, to: string) => {
    const lr = await lastRunTo(c); const from = lr ? addDays(lr, 1) : yearStartOf(to);
    if (to < from) throw new Bad(`Depreciation is already worked out to ${lr!.split('-').reverse().join('-')}`, 409);
    const rows: any[] = [];
    for (const a of await loadAssets(db, c, `and a.status = 'active'`)) {
      const amount = depFor(a, accOf(a), from, to); if (amount > 0) rows.push({ asset_id: a.id, code: a.code, name: a.name, class_id: a.class_id, method: a.method, life: a.life, cost: a.cost, acc_before: accOf(a), amount });
    }
    return { from, to, rows, total: r2(rows.reduce((s, r) => s + r.amount, 0)) };
  };
  app.get('/api/assets/depreciation', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : todayIst();
    const runs = (await db.query(`select r.id, to_char(r.date_from,'YYYY-MM-DD') date_from, to_char(r.date_to,'YYYY-MM-DD') date_to, r.amount::float amount, jsonb_array_length(r.lines) assets, r.status, v.number voucher
      from depreciation_run r left join voucher v on v.id = r.voucher_id where r.company_id = $1 order by r.date_to desc, r.created_at desc`, [c])).rows;
    let preview: any = null, error: string | null = null; try { preview = await plan(c, to); } catch (e: any) { error = e.message; }
    return { preview, error, runs };
  }));
  app.post('/api/assets/depreciation', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const to = req.body?.to; if (!isDate(to)) throw new Bad('Give the date to work depreciation out to');
    const p = await plan(c, to); if (!p.total) throw new Bad('No depreciation for this period', 409);
    const dep = await ledgerFor(db, c, 'dep_exp', 'Depreciation', 'ie'); const byClass = new Map<string, number>();
    for (const r of p.rows) byClass.set(r.class_id, r2((byClass.get(r.class_id) || 0) + r.amount));
    const lines: any[] = [{ ledger_id: dep, dr: p.total }];
    for (const [cid, amt] of byClass) { const k = (await db.query('select * from asset_class where id = $1', [cid])).rows[0]; lines.push({ ledger_id: (await classLedgers(db, c, k)).acc, cr: amt }); }
    const v = await call(req, '/api/vouchers', { type: 'journal', date: to, narration: `Depreciation ${p.from.split('-').reverse().join('-')} to ${to.split('-').reverse().join('-')} (Companies Act, Schedule II) on ${p.rows.length} assets`, lines });
    const id = (await db.query(`insert into depreciation_run (company_id, date_from, date_to, amount, lines, voucher_id, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [c, p.from, to, p.total, JSON.stringify(p.rows.map(r => ({ asset_id: r.asset_id, amount: r.amount }))), v.id, req.user?.id])).rows[0].id;
    await audit(db, req, 'depreciation_run', id, 'post', null, { from: p.from, to, amount: p.total, voucher: v.number });
    return { id, voucher: v.number, amount: p.total, assets: p.rows.length };
  }));
  app.post('/api/assets/depreciation/:id/cancel', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const r = (await db.query(`select r.*, to_char(r.date_to,'YYYY-MM-DD') dto from depreciation_run r where r.id = $1 and r.company_id = $2 and r.status = 'posted'`, [req.params.id, c])).rows[0]; if (!r) throw new Bad('No such run', 404);
    if (r.dto !== await lastRunTo(c)) throw new Bad('Only the latest run can be cancelled', 409);
    if ((await db.query(`select 1 from asset where company_id = $1 and status = 'disposed' and disposed_on > $2`, [c, r.dto])).rowCount) throw new Bad('An asset was sold after this run: cancel that sale first', 409);
    if (r.voucher_id) await call(req, `/api/vouchers/${r.voucher_id}/cancel`, { reason: 'Depreciation run cancelled' });
    await db.query(`update depreciation_run set status = 'cancelled' where id = $1`, [r.id]); await audit(db, req, 'depreciation_run', r.id, 'cancel', null, null); return { ok: true };
  }));

  // ---- fixed asset schedule (Schedule III note): gross block, depreciation, net block by class ----
  app.get('/api/assets/schedule', h(async (req) => {
    const c = companyOf(req); const to = isDate(req.query?.to) ? req.query.to : todayIst(); const from = isDate(req.query?.from) ? req.query.from : yearStartOf(to);
    await ensureClasses(db, c);
    const classes = (await db.query(`select id, code, name from asset_class where company_id = $1 order by sort, name`, [c])).rows;
    const assets = (await db.query(`select a.id, a.class_id, a.cost::float cost, to_char(a.put_to_use,'YYYY-MM-DD') put, to_char(a.bought_on,'YYYY-MM-DD') bought, to_char(a.disposed_on,'YYYY-MM-DD') disposed, a.opening_dep::float opening_dep, a.disposal_dep::float disposal_dep
      from asset a where a.company_id = $1`, [c])).rows;
    const runs = (await db.query(`select to_char(r.date_to,'YYYY-MM-DD') dto, l->>'asset_id' asset_id, (l->>'amount')::float amount from depreciation_run r cross join jsonb_array_elements(r.lines) l where r.company_id = $1 and r.status = 'posted'`, [c])).rows;
    const rows = classes.map(k => ({ class: k.name, code: k.code, gross_open: 0, additions: 0, deletions: 0, gross_close: 0, dep_open: 0, dep_year: 0, dep_deleted: 0, dep_close: 0, net_open: 0, net_close: 0 }));
    const byId = new Map(classes.map((k, i) => [k.id, rows[i]]));
    for (const a of assets) {
      const r = byId.get(a.class_id)!; const when = a.bought > a.put ? a.put : a.bought; // in the books from the earlier of the two
      if (when > to || (a.disposed && a.disposed < from)) continue;
      const before = r2(a.opening_dep + runs.filter(x => x.asset_id === a.id && x.dto < from).reduce((s, x) => s + x.amount, 0));
      const gone = !!a.disposed && a.disposed <= to;
      const inYear = r2(runs.filter(x => x.asset_id === a.id && x.dto >= from && x.dto <= to).reduce((s, x) => s + x.amount, 0) + (gone ? a.disposal_dep : 0));
      if (when < from) r.gross_open += a.cost; else r.additions += a.cost;
      r.dep_open += before; r.dep_year += inYear;
      if (gone) { r.deletions += a.cost; r.dep_deleted += r2(before + inYear); }
    }
    for (const r of rows) { for (const k of Object.keys(r) as (keyof typeof r)[]) if (typeof r[k] === 'number') (r as any)[k] = r2(r[k] as number);
      r.gross_close = r2(r.gross_open + r.additions - r.deletions); r.dep_close = r2(r.dep_open + r.dep_year - r.dep_deleted); r.net_open = r2(r.gross_open - r.dep_open); r.net_close = r2(r.gross_close - r.dep_close); }
    const used = rows.filter(r => r.gross_open || r.additions || r.deletions);
    const tot: any = { class: 'Total' }; for (const k of ['gross_open', 'additions', 'deletions', 'gross_close', 'dep_open', 'dep_year', 'dep_deleted', 'dep_close', 'net_open', 'net_close']) tot[k] = r2(used.reduce((s, r: any) => s + r[k], 0));
    return { from, to, rows: used, total: tot };
  }));

  // ---- Income-tax depreciation by block (written-down value per rate) ----
  const blockYear = async (c: string, ys: string, depth = 0): Promise<any[]> => {
    const ye = (+ys.slice(0, 4) + 1) + '-03-31';
    const assets = (await db.query(`select a.cost::float cost, a.sale_value::float sale, to_char(a.put_to_use,'YYYY-MM-DD') put, to_char(a.disposed_on,'YYYY-MM-DD') disposed, k.it_rate::float rate
      from asset a join asset_class k on k.id = a.class_id where a.company_id = $1 and k.it_rate is not null and a.put_to_use <= $2`, [c, ye])).rows;
    const opens = new Map((await db.query(`select rate::float rate, wdv::float wdv from it_block_opening where company_id = $1 and year_start = $2`, [c, ys])).rows.map(r => [r.rate, r.wdv]));
    const first = assets.reduce((m: string | null, a: any) => !m || a.put < m ? a.put : m, null);
    const prev = !opens.size && first && first < ys && depth < 30 ? new Map((await blockYear(c, (+ys.slice(0, 4) - 1) + '-04-01', depth + 1)).map(b => [b.rate, b.closing])) : new Map<number, number>();
    const rates = [...new Set([...assets.map((a: any) => a.rate), ...opens.keys()])].sort((a, b) => a - b);
    return rates.map(rate => {
      const mine = assets.filter((a: any) => a.rate === rate);
      const opening = opens.has(rate) ? opens.get(rate)! : (prev.get(rate) ?? 0);
      const adds = mine.filter((a: any) => a.put >= ys); const full = r2(adds.filter((a: any) => days(a.put, ye) >= 180).reduce((s: number, a: any) => s + a.cost, 0));
      const half = r2(adds.filter((a: any) => days(a.put, ye) < 180).reduce((s: number, a: any) => s + a.cost, 0));
      const sales = r2(mine.filter((a: any) => a.disposed && a.disposed >= ys && a.disposed <= ye).reduce((s: number, a: any) => s + (a.sale || 0), 0));
      let baseFull = opening + full - sales, baseHalf = half; if (baseFull < 0) { baseHalf += baseFull; baseFull = 0; }
      const gain = baseHalf < 0 ? r2(-baseHalf) : 0; if (baseHalf < 0) baseHalf = 0;   // sale money above the block: short-term capital gain
      const dep = r2(baseFull * rate / 100 + baseHalf * rate / 200);
      const left = mine.some((a: any) => !a.disposed || a.disposed > ye);
      return { rate, opening: r2(opening), opening_entered: opens.has(rate), additions_full: full, additions_half: half, sales, depreciation: left ? dep : 0, short_term_gain: gain,
        short_term_loss: !left && baseFull + baseHalf > 0 ? r2(baseFull + baseHalf) : 0, closing: left ? r2(baseFull + baseHalf - dep) : 0 };
    });
  };
  app.get('/api/assets/itblock', h(async (req) => {
    const c = companyOf(req); const y = /^\d{4}$/.test(String(req.query?.year || '')) ? String(req.query.year) : yearStartOf(todayIst()).slice(0, 4);
    const ys = y + '-04-01'; const blocks = await blockYear(c, ys);
    const tot: any = { rate: null }; for (const k of ['opening', 'additions_full', 'additions_half', 'sales', 'depreciation', 'short_term_gain', 'short_term_loss', 'closing']) tot[k] = r2(blocks.reduce((s, b) => s + b[k], 0));
    return { year: `${y}-${String(+y.slice(2) + 1).padStart(2, '0')}`, year_start: ys, blocks, total: tot };
  }));
  app.put('/api/assets/itblock/opening', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    if (!/^\d{4}$/.test(String(b.year))) throw new Bad('Give the tax year'); const rate = num(b.rate); if (!(rate > 0 && rate <= 100)) throw new Bad('Give the block rate');
    if (b.wdv === '' || b.wdv == null) { await db.query('delete from it_block_opening where company_id = $1 and rate = $2 and year_start = $3', [c, rate, b.year + '-04-01']); return { ok: true }; }
    const wdv = num(b.wdv); if (wdv < 0) throw new Bad('Written-down value cannot be negative');
    await db.query(`insert into it_block_opening (company_id, rate, year_start, wdv) values ($1,$2,$3,$4) on conflict (company_id, rate, year_start) do update set wdv = excluded.wdv`, [c, rate, b.year + '-04-01', wdv]);
    await audit(db, req, 'it_block_opening', `${rate}`, 'update', null, { year: b.year, wdv }); return { ok: true };
  }));
}
