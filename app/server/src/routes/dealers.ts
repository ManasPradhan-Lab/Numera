// DMS-01..04 Dealers and distributors: dealer set-up with credit and a private order link; dealer orders checked against credit
// and approved into sales orders (DMS-01); secondary sales and dealer stock from counts, primary billing and secondary sales
// (DMS-02); target schemes on primary purchases with claims checked and settled by credit note (DMS-03); field visits with
// check-in, outcome and beat compliance (DMS-04).
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';
import { quote } from './prices.ts';
import { pendingBills } from './vouchers.ts';
import { pendingLines } from './orders.ts';

type Db = pg.Pool | pg.PoolClient;
export const DEALER_OPEN = ['/api/portal/dealer/:token', '/api/portal/dealer/:token/sale', '/api/portal/dealer/:token/claim'];
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const nowIst = () => new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 19).replace('T', ' ');
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Slab reached for an achievement: slabs sorted by `from`; earned = achieved x pct / 100, or achieved x per_unit. */
export function slabFor(slabs: { from: number; pct?: number; per_unit?: number }[], achieved: number) {
  const s = [...slabs].sort((a, b) => a.from - b.from); const hit = s.filter(x => achieved >= x.from).pop() ?? null; const next = s.find(x => x.from > achieved) ?? null;
  const earned = hit ? r2(hit.pct != null ? achieved * hit.pct / 100 : achieved * (hit.per_unit ?? 0)) : 0;
  return { slab: hit, earned, next: next ? { from: next.from, gap: r3(next.from - achieved) } : null };
}
/** Dealer stock: last count + billed to the dealer since (less returns) - sold by the dealer since; cover = closing / average daily sales. */
export function dealerStock(count: number, primary: number, secondary: number, dailySales: number) {
  const closing = r3(count + primary - secondary); return { closing, cover_days: dailySales > 0 ? Math.round(closing / dailySales) : null };
}

export function registerDealers(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  const nextNo = async (c: string, table: string, pre: string) => `${pre}/${String(+(await db.query(`select coalesce(max((regexp_match(number, '(\\d+)$'))[1]::int), 0) n from ${table} where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0')}`;
  const insertNumbered = async (c: string, table: string, pre: string, sql: (n: string) => Promise<any>) => { for (let k = 0; k < 5; k++) { const n = await nextNo(c, table, pre); try { return { number: n, row: await sql(n) }; } catch (e: any) { if (e.code !== '23505' || !/number/.test(e.constraint || e.detail || '')) throw e; } } throw new Bad('Could not number it', 409); };

  // ---------- credit ----------
  const creditOf = async (c: string, d: any, exceptOrder?: string) => {
    const l = (await db.query(`select l.name, l.credit_limit::float lim, l.credit_days, l.opening_balance::float ob, coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id), 0)::float mv from ledger l where l.id = $1`, [d.ledger_id])).rows[0];
    const open = (await db.query(`select coalesce(sum(total), 0)::float v from dealer_order where dealer_id = $1 and status = 'placed' and ($2::uuid is null or (id <> $2 and created_at < (select created_at from dealer_order where id = $2)))`, [d.id, exceptOrder ?? null])).rows[0].v;
    // Orders already approved into sales orders and not yet billed still use up credit.
    const sos = (await db.query(`select sales_order_id from dealer_order where dealer_id = $1 and status = 'approved' and sales_order_id is not null`, [d.id])).rows.map((x: any) => x.sales_order_id);
    const unbilled = sos.length ? r2((await pendingLines(db, c, 'sales', d.ledger_id)).filter((x: any) => sos.includes(x.doc_id)).reduce((a: number, x: any) => a + x.value, 0)) : 0;
    const bills = await pendingBills(db, d.ledger_id).catch(() => [] as any[]); const on = todayIst();
    const overdue = r2(bills.filter((b: any) => b.pending > 0.004 && (b.due_date ? b.due_date < on : l.credit_days ? addDays(b.bill_date, l.credit_days) < on : false)).reduce((a: number, b: any) => a + b.pending, 0));
    const balance = r2(l.ob + l.mv), exposure = r2(balance + open + unbilled);
    return { limit: l.lim ?? null, balance, open_orders: r2(open), unbilled_orders: unbilled, exposure, available: l.lim ? r2(l.lim - exposure) : null, overdue, credit_days: l.credit_days ?? null }; };
  const checkOrder = (cr: any, total: number, d: any) => { const reasons: string[] = [];
    if (d.status === 'hold') reasons.push(`Dealer on hold${d.hold_reason ? ': ' + d.hold_reason : ''}`);
    if (cr.limit != null && cr.exposure + total > cr.limit + 0.004) reasons.push(`Over credit limit: would owe ₹${r2(cr.exposure + total).toLocaleString('en-IN')} against ₹${cr.limit.toLocaleString('en-IN')}`);
    if (cr.overdue > 0) reasons.push(`₹${cr.overdue.toLocaleString('en-IN')} overdue`);
    return { ...cr, ok: !reasons.length, reasons }; };

  // ---------- DMS-01 dealers ----------
  const dealers = async (c: string, id?: string) => (await db.query(`select d.id, d.ledger_id, l.name, l.gstin, l.credit_limit::float credit_limit, l.credit_days, d.tier, d.parent_id, pl.name parent, d.territory, d.salesman_id, s.name salesman, d.min_order::float min_order,
      d.status, d.hold_reason, d.token_hash is not null and (d.link_expires is null or d.link_expires >= $2) link_live, to_char(d.link_expires,'YYYY-MM-DD') link_expires
    from dealer d join ledger l on l.id = d.ledger_id left join dealer p on p.id = d.parent_id left join ledger pl on pl.id = p.ledger_id left join salesman s on s.id = d.salesman_id
    where d.company_id = $1 ${id ? 'and d.id = $3' : ''} order by d.tier, l.name`, id ? [c, todayIst(), id] : [c, todayIst()])).rows;
  const dOf = async (c: string, id: string) => { const d = (await dealers(c, id).catch(() => []))[0]; if (!d) throw new Bad('No dealer like that', 404); return d; };
  app.get('/api/dealers', h(async (req) => { const c = companyOf(req); const ds = await dealers(c); const out = [];
    for (const d of ds) out.push({ ...d, credit: await creditOf(c, d) }); return out; }));
  app.get('/api/dealers/:id', h(async (req) => { const c = companyOf(req); const d = await dOf(c, req.params.id); return { ...d, credit: checkOrder(await creditOf(c, d), 0, d) }; }));
  const cleanD = async (c: string, b: any, self?: string) => { const tier = ['distributor', 'dealer', 'retailer'].includes(b.tier) ? b.tier : 'dealer';
    let parent = null; if (b.parent_id) { const p = (await db.query(`select id, tier from dealer where id = $1 and company_id = $2`, [b.parent_id, c]).catch(() => ({ rows: [] }))).rows[0];
      if (!p || p.id === self) throw new Bad('Choose the distributor'); if (p.tier !== 'distributor') throw new Bad('A dealer can only be under a distributor'); parent = p.id; }
    if (tier === 'distributor' && parent) throw new Bad('A distributor is not under another distributor');
    if (self && tier !== 'distributor' && (await db.query(`select 1 from dealer where parent_id = $1 limit 1`, [self])).rowCount) throw new Bad('Dealers are set up under this distributor: move them first');
    const sm = b.salesman_id ? (await db.query(`select id from salesman where id = $1 and company_id = $2`, [b.salesman_id, c]).catch(() => ({ rows: [] }))).rows[0]?.id : null; if (b.salesman_id && !sm) throw new Bad('Choose the salesman');
    const min = +b.min_order || 0; if (min < 0) throw new Bad('Minimum order cannot be below nil');
    return { tier, parent, territory: str(b.territory, 80) || null, sm, min }; };
  app.post('/api/dealers', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const l = (await db.query(`select l.id, l.name, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [b.ledger_id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!l) throw new Bad('Choose the customer ledger'); if (l.code !== 'sd') throw new Bad('A dealer must be a customer under Sundry Debtors');
    const v = await cleanD(c, b);
    const r = (await db.query(`insert into dealer (company_id, ledger_id, tier, parent_id, territory, salesman_id, min_order) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, l.id, v.tier, v.parent, v.territory, v.sm, v.min])
      .catch(e => { if (e.code === '23505') throw new Bad(`${l.name} is already set up as a dealer`, 409); throw e; })).rows[0];
    await audit(db, req, 'dealer', r.id, 'insert', null, { name: l.name, tier: v.tier }); return { id: r.id }; }));
  app.put('/api/dealers/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const d = await dOf(c, req.params.id); const b: any = { ...d, ...(req.body || {}) }; const v = await cleanD(c, b, d.id);
    const status = ['active', 'hold', 'closed'].includes(b.status) ? b.status : d.status; const why = str(b.hold_reason, 200) || null; if (status === 'hold' && !why) throw new Bad('Give the reason for the hold');
    await db.query(`update dealer set tier=$2, parent_id=$3, territory=$4, salesman_id=$5, min_order=$6, status=$7, hold_reason=$8 where id = $1`, [d.id, v.tier, v.parent, v.territory, v.sm, v.min, status, status === 'hold' ? why : null]);
    await audit(db, req, 'dealer', d.id, 'update', { status: d.status }, { status, tier: v.tier }); return { ok: true }; }));
  app.post('/api/dealers/:id/link', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const d = await dOf(c, req.params.id);
    const days = Math.max(1, Math.min(730, Math.round(+req.body?.days || 180))); const tok = randomBytes(24).toString('base64url'); const exp = addDays(todayIst(), days);
    await db.query(`update dealer set token_hash = $2, link_expires = $3 where id = $1`, [d.id, hash(tok), exp]); await audit(db, req, 'dealer', d.id, 'update', null, { link_until: exp });
    return { token: tok, path: `#/dealer/${tok}`, expires: exp }; }));
  app.delete('/api/dealers/:id/link', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const d = await dOf(c, req.params.id);
    await db.query(`update dealer set token_hash = null, link_expires = null where id = $1`, [d.id]); await audit(db, req, 'dealer', d.id, 'update', null, { link: 'withdrawn' }); return { ok: true }; }));

  // ---------- DMS-01 orders ----------
  const priced = async (c: string, d: any, date: string, raw: any[]) => {
    const lines = (Array.isArray(raw) ? raw : []).map((l: any) => ({ item_id: l?.item_id, qty: r3(+l?.qty || 0) })).filter(l => l.item_id && l.qty > 0); if (!lines.length) throw new Bad('Add at least one item with a quantity');
    const q = await quote(db, c, 'sales', d.ledger_id, date, lines); const out: any[] = [];
    for (const [i, l] of lines.entries()) { const p = q.lines[i]; if (!p) throw new Bad('An item is not available'); if (p.rate == null) throw new Bad('An item has no price: ask the office');
      const it = (await db.query(`select name, uqc from item where id = $1`, [l.item_id])).rows[0];
      out.push({ item_id: l.item_id, item: it.name, uqc: it.uqc, qty: l.qty, rate: p.rate, discount_pct: p.discount_pct, amount: r2(l.qty * p.rate * (1 - p.discount_pct / 100)), free: p.free?.qty ?? null, scheme: p.scheme?.name ?? null }); }
    return out; };
  const placeOrder = async (c: string, d: any, b: any, source: string, user: string | null) => {
    if (d.status === 'closed') throw new Bad('This dealer account is closed'); const date = isDate(b.date) ? b.date : todayIst();
    const lines = await priced(c, d, date, b.lines); const total = r2(lines.reduce((a, l) => a + l.amount, 0));
    if (d.min_order && total < d.min_order) throw new Bad(`The minimum order is ₹${d.min_order.toLocaleString('en-IN')} before GST`);
    const credit = checkOrder(await creditOf(c, d), total, d);
    const r = await insertNumbered(c, 'dealer_order', 'DO', async n => (await db.query(`insert into dealer_order (company_id, number, dealer_id, date, source, lines, total, note, credit, decided_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,null) returning id`,
      [c, n, d.id, date, source, JSON.stringify(lines), total, str(b.note, 300) || null, JSON.stringify(credit)])).rows[0]);
    await db.query(`insert into audit_log (tenant_id, company_id, user_id, entity, entity_id, action, before, after) select tenant_id, id, $3, 'dealer_order', $2, 'insert', null, $4 from company where id = $1`,
      [c, r.row.id, user, JSON.stringify({ number: r.number, source, total })]);
    return { id: r.row.id, number: r.number, total, lines, credit }; };
  const orders = async (c: string, f: { id?: string; status?: string; dealer?: string }) => { const w = ['o.company_id = $1']; const p: any[] = [c];
    if (f.id) { p.push(f.id); w.push(`o.id = $${p.length}`); } if (f.status) { p.push(f.status); w.push(`o.status = $${p.length}`); } if (f.dealer) { p.push(f.dealer); w.push(`o.dealer_id = $${p.length}`); }
    return (await db.query(`select o.id, o.number, to_char(o.date,'YYYY-MM-DD') date, o.dealer_id, l.name dealer, d.tier, o.source, o.lines, o.total::float total, o.note, o.credit, o.status, o.reason, so.number sales_order, o.sales_order_id
      from dealer_order o join dealer d on d.id = o.dealer_id join ledger l on l.id = d.ledger_id left join trade_doc so on so.id = o.sales_order_id where ${w.join(' and ')} order by o.date desc, o.number desc limit 300`, p)).rows; };
  app.get('/api/dealer-orders', h(async (req) => orders(companyOf(req), { status: ['placed', 'approved', 'rejected', 'cancelled'].includes(req.query?.status) ? req.query.status : undefined, dealer: req.query?.dealer_id || undefined })));
  app.post('/api/dealer-orders', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const d = await dOf(c, b.dealer_id); return placeOrder(c, d, b, b.source === 'field' ? 'field' : 'office', req.user?.id ?? null); }));
  app.post('/api/dealer-orders/:id/:act', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const o = (await orders(c, { id: req.params.id }).catch(() => []))[0]; if (!o) throw new Bad('No order like that', 404);
    const act = req.params.act; const b: any = req.body || {}; if (o.status !== 'placed') throw new Bad(`The order is ${o.status}`, 409);
    if (act === 'reject' || act === 'cancel') { const why = str(b.reason, 300); if (!why) throw new Bad('Give the reason');
      await db.query(`update dealer_order set status = $2, reason = $3, decided_by = $4 where id = $1`, [o.id, act === 'reject' ? 'rejected' : 'cancelled', why, req.user?.id ?? null]);
      await audit(db, req, 'dealer_order', o.id, 'update', { status: 'placed' }, { status: act }); return { ok: true }; }
    if (act !== 'approve') throw new Bad('Unknown action', 404);
    const d = await dOf(c, o.dealer_id); const cr = checkOrder(await creditOf(c, d, o.id), o.total, d);
    if (!cr.ok && !(b.allow && req.user?.role === 'owner')) throw new Bad(cr.reasons.join('; ') + (req.user?.role === 'owner' ? '. Tick "Allow" to approve anyway' : '. Only the owner can approve it'), 409);
    const so = await call(req, 'POST', '/api/orders', { kind: 'sales_order', date: todayIst() < o.date ? o.date : todayIst(), party_id: d.ledger_id, narration: `Dealer order ${o.number}`, allow_over_limit: !!b.allow,
      lines: o.lines.map((l: any) => ({ item_id: l.item_id, qty: l.qty, rate: l.rate, discount_pct: l.discount_pct })) });
    await db.query(`update dealer_order set status = 'approved', sales_order_id = $2, decided_by = $3, reason = $4 where id = $1`, [o.id, so.id, req.user?.id ?? null, cr.ok ? null : 'Allowed by owner: ' + cr.reasons.join('; ')]);
    await audit(db, req, 'dealer_order', o.id, 'update', { status: 'placed' }, { status: 'approved', sales_order: so.number }); return { sales_order: so.number, sales_order_id: so.id }; }));

  // ---------- dealer's own link ----------
  const linkOf = async (token: string) => { if (!/^[A-Za-z0-9_-]{30,40}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const d = (await db.query(`select d.id, d.company_id, to_char(d.link_expires,'YYYY-MM-DD') exp, c.name company from dealer d join company c on c.id = d.company_id where d.token_hash = $1`, [hash(token)])).rows[0];
    if (!d) throw new Bad('This link is not valid or has been withdrawn. Ask for a new one.', 404); if (d.exp && d.exp < todayIst()) throw new Bad('This link has expired. Ask for a new one.', 410);
    const dd = await dOf(d.company_id, d.id); if (dd.status === 'closed') throw new Bad('This dealer account is closed. Call the office.', 410);
    return { company: d.company, c: d.company_id, d: dd }; };
  app.get('/api/portal/dealer/:token', h(async (req) => { const { c, d, company } = await linkOf(req.params.token); const on = todayIst();
    const items = (await db.query(`select id, name, uqc from item where company_id = $1 and not is_service and coalesce(is_active, true) order by name limit 300`, [c])).rows;
    const q = await quote(db, c, 'sales', d.ledger_id, on, items.map((i: any) => ({ item_id: i.id, qty: 1 })));
    const cr = checkOrder(await creditOf(c, d), 0, d);
    const schemes = await schemeProgress(c, { dealer: d.id, live: true });
    return { company, dealer: d.name, tier: d.tier, min_order: d.min_order, credit: { limit: cr.limit, balance: cr.balance, available: cr.available, overdue: cr.overdue, reasons: cr.reasons },
      items: items.map((i: any, k: number) => ({ ...i, rate: q.lines[k]?.rate ?? null, discount_pct: q.lines[k]?.discount_pct ?? 0 })).filter((i: any) => i.rate != null),
      orders: (await orders(c, { dealer: d.id })).slice(0, 15).map((o: any) => ({ number: o.number, date: o.date, total: o.total, status: o.status, reason: o.status === 'rejected' ? o.reason : null, sales_order: o.sales_order })),
      schemes: schemes.map((s: any) => ({ id: s.scheme_id, name: s.name, valid_to: s.valid_to, basis: s.basis, achieved: s.achieved, earned: s.earned, next: s.next, claim: s.claim })) }; }));
  app.post('/api/portal/dealer/:token', h(async (req) => { const { c, d } = await linkOf(req.params.token); const b: any = req.body || {};
    if ((await db.query(`select count(*)::int n from dealer_order where dealer_id = $1 and source = 'link' and created_at > now() - interval '1 hour'`, [d.id])).rows[0].n >= 10) throw new Bad('Too many orders in an hour: call the office', 429);
    const r = await placeOrder(c, d, { lines: b.lines, note: b.note }, 'link', null); return { number: r.number, total: r.total, held: !r.credit.ok }; }));
  app.post('/api/portal/dealer/:token/sale', h(async (req) => { const { c, d } = await linkOf(req.params.token); return addSale(c, d, req.body || {}, 'link'); }));
  app.post('/api/portal/dealer/:token/claim', h(async (req) => { const { c, d } = await linkOf(req.params.token); return makeClaim(c, d, req.body?.scheme_id, null, 'Claimed on the dealer link'); }));

  // ---------- DMS-02 secondary sales and dealer stock ----------
  const addSale = async (c: string, d: any, b: any, source: string) => { const date = isDate(b.date) ? b.date : todayIst(); if (date > todayIst()) throw new Bad('The date is still ahead');
    const lines: any[] = []; for (const l of (Array.isArray(b.lines) ? b.lines : [])) { const qty = r3(+l?.qty || 0); if (!(qty > 0)) continue;
      const it = (await db.query(`select id, name from item where id = $1 and company_id = $2`, [l.item_id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!it) throw new Bad('Choose the items sold');
      const value = r2(+l.value || 0); if (value < 0) throw new Bad('Sale value cannot be below nil');
      lines.push({ item_id: it.id, item: it.name, qty, value }); }
    if (!lines.length) throw new Bad('Add the items sold with quantities');
    // Cannot sell more than the dealer holds by our records (last count + billed since - sold since).
    const held = await stockOf(c, d, date);
    for (const id of new Set(lines.map(l => l.item_id))) { const q = r3(lines.filter(l => l.item_id === id).reduce((a, l) => a + l.qty, 0)); const h = held.find((x: any) => x.item_id === id)?.closing ?? 0;
      if (q > h + 0.0005) throw new Bad(`${lines.find(l => l.item_id === id).item}: ${q} sold is more than the ${Math.max(0, h)} the dealer holds by our records. Enter a stock count first if that is wrong.`); }
    const r = (await db.query(`insert into dealer_sale (company_id, dealer_id, date, retailer, lines, value, source) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, d.id, date, str(b.retailer, 120) || null, JSON.stringify(lines), r2(lines.reduce((a, l) => a + l.value, 0)), source])).rows[0];
    return { id: r.id }; };
  app.post('/api/dealers/:id/sales', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const d = await dOf(c, req.params.id); const r = await addSale(c, d, req.body || {}, 'office');
    await audit(db, req, 'dealer_sale', r.id, 'insert', null, { dealer: d.name }); return r; }));
  app.put('/api/dealers/:id/stock-count', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const d = await dOf(c, req.params.id); const b: any = req.body || {};
    if (!isDate(b.date) || b.date > todayIst()) throw new Bad('Give the date of the count'); let n = 0;
    for (const l of (Array.isArray(b.lines) ? b.lines : [])) { if (l?.qty === '' || l?.qty == null) continue; const q = r3(+l.qty); if (!(q >= 0)) throw new Bad('Counts cannot be below nil');
      if (!(await db.query(`select 1 from item where id = $1 and company_id = $2`, [l.item_id, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose the items counted');
      await db.query(`insert into dealer_stock_count (dealer_id, item_id, date, qty) values ($1,$2,$3,$4) on conflict (dealer_id, item_id, date) do update set qty = excluded.qty`, [d.id, l.item_id, b.date, q]); n++; }
    if (!n) throw new Bad('Enter at least one count'); await audit(db, req, 'dealer', d.id, 'update', null, { stock_count: b.date, items: n }); return { items: n }; }));
  const primary = async (c: string, ledger: string, from: string | null, to: string, items?: string[]) => (await db.query(`select vi.item_id, sum(case when vt.base_type = 'sales' then 1 else -1 end * vi.qty * vi.factor)::float qty,
      sum(case when vt.base_type = 'sales' then 1 else -1 end * vi.taxable)::float value
    from voucher_item vi join voucher v on v.id = vi.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and v.party_ledger_id = $2 and v.status = 'posted' and not v.is_optional and vt.base_type in ('sales','creditnote') and ($3::date is null or v.date > $3) and v.date <= $4 ${items?.length ? 'and vi.item_id = any($5)' : ''}
    group by vi.item_id`, items?.length ? [c, ledger, from, to, items] : [c, ledger, from, to])).rows;
  const stockOf = async (c: string, d: any, on: string) => {
    const counts = (await db.query(`select distinct on (item_id) item_id, to_char(date,'YYYY-MM-DD') date, qty::float qty from dealer_stock_count where dealer_id = $1 and date <= $2 order by item_id, date desc`, [d.id, on])).rows;
    const ids = new Set<string>(counts.map((x: any) => x.item_id)); for (const p of await primary(c, d.ledger_id, null, on)) ids.add(p.item_id);
    const out = []; for (const id of ids) { const ct = counts.find((x: any) => x.item_id === id); const since = ct?.date ?? null;
      const pr = (await primary(c, d.ledger_id, since, on, [id]))[0]?.qty ?? 0;
      const sec = (await db.query(`select coalesce(sum((l->>'qty')::numeric), 0)::float q from dealer_sale s, jsonb_array_elements(s.lines) l where s.dealer_id = $1 and l->>'item_id' = $2 and ($3::date is null or s.date > $3) and s.date <= $4`, [d.id, id, since, on])).rows[0].q;
      const s30 = (await db.query(`select coalesce(sum((l->>'qty')::numeric), 0)::float q from dealer_sale s, jsonb_array_elements(s.lines) l where s.dealer_id = $1 and l->>'item_id' = $2 and s.date > $3 and s.date <= $4`, [d.id, id, addDays(on, -30), on])).rows[0].q;
      const it = (await db.query(`select name, uqc from item where id = $1`, [id])).rows[0];
      out.push({ item_id: id, item: it.name, uqc: it.uqc, counted_on: since, counted: ct?.qty ?? 0, billed_since: r3(pr), sold_since: r3(sec), sold_30d: r3(s30), ...dealerStock(ct?.qty ?? 0, pr, sec, s30 / 30) }); }
    return out.sort((a, b) => a.item.localeCompare(b.item)); };
  app.get('/api/dealers/:id/stock', h(async (req) => { const c = companyOf(req); const d = await dOf(c, req.params.id); const on = isDate(req.query?.on) ? req.query.on : todayIst(); return { on, items: await stockOf(c, d, on) }; }));
  app.get('/api/dealers/:id/sales', h(async (req) => { const c = companyOf(req); const d = await dOf(c, req.params.id);
    return (await db.query(`select id, to_char(date,'YYYY-MM-DD') date, retailer, lines, value::float value, source from dealer_sale where dealer_id = $1 order by date desc, created_at desc limit 200`, [d.id])).rows; }));
  app.get('/api/dealer-secondary', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -29);
    const out = []; for (const d of await dealers(c)) { if (d.tier === 'retailer') continue;
      const pr = await primary(c, d.ledger_id, addDays(from, -1), to); const sec = (await db.query(`select coalesce(sum(value), 0)::float v, count(*)::int n, max(date) last from dealer_sale where dealer_id = $1 and date between $2 and $3`, [d.id, from, to])).rows[0];
      const st = await stockOf(c, d, to);
      out.push({ dealer_id: d.id, dealer: d.name, tier: d.tier, territory: d.territory, primary: r2(pr.reduce((a: number, x: any) => a + x.value, 0)), secondary: r2(sec.v), entries: sec.n, last_sale: sec.last,
        stock_qty: r3(st.reduce((a: number, x: any) => a + x.closing, 0)), slow: st.filter((x: any) => x.cover_days != null && x.cover_days > 60).length }); }
    return { from, to, dealers: out }; }));

  // ---------- DMS-03 schemes and claims ----------
  const schemes = async (c: string, id?: string) => (await db.query(`select id, code, name, to_char(valid_from,'YYYY-MM-DD') valid_from, to_char(valid_to,'YYYY-MM-DD') valid_to, basis, item_ids, tiers, slabs, status from dealer_scheme where company_id = $1 ${id ? 'and id = $2' : ''} order by valid_from desc`, id ? [c, id] : [c])).rows;
  app.get('/api/dealer-schemes', h(async (req) => schemes(companyOf(req))));
  app.post('/api/dealer-schemes', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const code = str(b.code, 20).toUpperCase(), name = str(b.name, 120); if (!/^[A-Z0-9-]{2,20}$/.test(code) || !name) throw new Bad('Give a code (letters, digits) and a name');
    if (!isDate(b.valid_from) || !isDate(b.valid_to) || b.valid_to < b.valid_from) throw new Bad('Give the period'); const basis = b.basis === 'qty' ? 'qty' : 'value';
    const slabs = (Array.isArray(b.slabs) ? b.slabs : []).map((s: any) => basis === 'value' ? { from: r2(+s?.from || 0), pct: r3(+s?.pct || 0) } : { from: r3(+s?.from || 0), per_unit: r2(+s?.per_unit || 0) })
      .filter((s: any) => s.from > 0 && ((s.pct ?? 0) > 0 || (s.per_unit ?? 0) > 0)).sort((a: any, z: any) => a.from - z.from);
    if (!slabs.length) throw new Bad('Give at least one slab'); if (new Set(slabs.map((s: any) => s.from)).size !== slabs.length) throw new Bad('Each slab starts at a different level'); if (slabs.some((s: any) => (s.pct ?? 0) > 25)) throw new Bad('A slab above 25% looks wrong');
    const items = (Array.isArray(b.item_ids) ? b.item_ids : []).filter(Boolean); if (basis === 'qty' && !items.length) throw new Bad('A quantity scheme needs its items');
    if (items.length && (await db.query(`select count(*)::int n from item where company_id = $1 and id = any($2)`, [c, items])).rows[0].n !== items.length) throw new Bad('Choose the items');
    const tiers = (Array.isArray(b.tiers) && b.tiers.length ? b.tiers : ['dealer', 'distributor']).filter((t: string) => ['dealer', 'distributor', 'retailer'].includes(t));
    const r = (await db.query(`insert into dealer_scheme (company_id, code, name, valid_from, valid_to, basis, item_ids, tiers, slabs) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [c, code, name, b.valid_from, b.valid_to, basis, items, tiers, JSON.stringify(slabs)])
      .catch(e => { if (e.code === '23505') throw new Bad(`Code ${code} is in use`, 409); throw e; })).rows[0];
    await audit(db, req, 'dealer_scheme', r.id, 'insert', null, { code, slabs }); return { id: r.id }; }));
  app.post('/api/dealer-schemes/:id/close', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const r = await db.query(`update dealer_scheme set status = 'closed' where id = $1 and company_id = $2 and status = 'active'`, [req.params.id, c]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No running scheme like that', 404); return { ok: true }; }));
  const schemeProgress = async (c: string, f: { scheme?: string; dealer?: string; live?: boolean }) => { const on = todayIst(); const out: any[] = [];
    const ss = (await schemes(c, f.scheme)).filter((s: any) => !f.live || (s.status === 'active' && s.valid_from <= on && addDays(s.valid_to, 30) >= on));
    const ds = (await dealers(c)).filter((d: any) => !f.dealer || d.id === f.dealer);
    const claims = (await db.query(`select id, number, dealer_id, scheme_id, status, claimed::float claimed, approved::float approved from dealer_claim where company_id = $1`, [c])).rows;
    for (const s of ss) for (const d of ds) { if (!s.tiers.includes(d.tier)) continue;
      const p = await primary(c, d.ledger_id, addDays(s.valid_from, -1), s.valid_to < on ? s.valid_to : on, s.item_ids);
      const achieved = r3(p.reduce((a: number, x: any) => a + (s.basis === 'qty' ? x.qty : x.value), 0)); const sl = slabFor(s.slabs, achieved);
      const cl = claims.find((x: any) => x.dealer_id === d.id && x.scheme_id === s.id);
      out.push({ scheme_id: s.id, code: s.code, name: s.name, valid_to: s.valid_to, basis: s.basis, dealer_id: d.id, dealer: d.name, achieved, ...sl, ended: s.valid_to < on, claim: cl ? { id: cl.id, number: cl.number, status: cl.status, claimed: cl.claimed, approved: cl.approved } : null }); }
    return out; };
  app.get('/api/dealer-schemes/progress', h(async (req) => schemeProgress(companyOf(req), { scheme: req.query?.scheme_id || undefined, dealer: req.query?.dealer_id || undefined })));
  const makeClaim = async (c: string, d: any, schemeId: string, amount: number | null, note: string) => {
    const p = (await schemeProgress(c, { scheme: schemeId, dealer: d.id }).catch(() => []))[0]; if (!p) throw new Bad('That scheme does not apply to this dealer');
    if (!p.ended) throw new Bad(`The scheme runs till ${p.valid_to.split('-').reverse().join('-')}: claim after it ends`); if (p.claim) throw new Bad(`Already claimed as ${p.claim.number}`, 409);
    if (!(p.earned > 0)) throw new Bad('No slab reached, nothing to claim'); const claimed = amount != null && amount > 0 ? r2(amount) : p.earned;
    const r = await insertNumbered(c, 'dealer_claim', 'DC', async n => (await db.query(`insert into dealer_claim (company_id, number, dealer_id, scheme_id, achieved, earned, claimed, note) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [c, n, d.id, schemeId, p.achieved, p.earned, claimed, note])).rows[0]);
    return { id: r.row.id, number: r.number, earned: p.earned, claimed }; };
  app.post('/api/dealer-claims', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const d = await dOf(c, b.dealer_id);
    const r = await makeClaim(c, d, b.scheme_id, b.claimed != null && b.claimed !== '' ? +b.claimed : null, str(b.note, 300) || 'Entered in the office'); await audit(db, req, 'dealer_claim', r.id, 'insert', null, r); return r; }));
  const claims = async (c: string, id?: string) => (await db.query(`select k.id, k.number, k.dealer_id, l.name dealer, d.ledger_id, k.scheme_id, s.code scheme_code, s.name scheme, k.achieved::float achieved, k.earned::float earned, k.claimed::float claimed, k.approved::float approved, case when k.status = 'settled' and v.status = 'cancelled' then 'approved' else k.status end status, k.note, case when v.status = 'cancelled' then null else v.number end voucher, to_char(k.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') claimed_on
    from dealer_claim k join dealer d on d.id = k.dealer_id join ledger l on l.id = d.ledger_id join dealer_scheme s on s.id = k.scheme_id left join voucher v on v.id = k.voucher_id where k.company_id = $1 ${id ? 'and k.id = $2' : ''} order by k.created_at desc`, id ? [c, id] : [c])).rows;
  app.get('/api/dealer-claims', h(async (req) => claims(companyOf(req))));
  app.post('/api/dealer-claims/:id/:act', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = (await claims(c, req.params.id).catch(() => []))[0]; if (!k) throw new Bad('No claim like that', 404); const b: any = req.body || {}; const act = req.params.act;
    if (act === 'approve') { if (k.status !== 'claimed') throw new Bad(`The claim is ${k.status}`, 409); const amt = b.amount != null && b.amount !== '' ? r2(+b.amount) : Math.min(k.claimed, k.earned);
      if (!(amt > 0)) throw new Bad('Give the amount approved'); if (amt > k.earned + 0.004 && !str(b.note)) throw new Bad(`₹${amt} is more than the ₹${k.earned} the scheme gives: add a note to approve it`);
      await db.query(`update dealer_claim set status = 'approved', approved = $2, note = coalesce($3, note) where id = $1`, [k.id, amt, str(b.note, 300) || null]); await audit(db, req, 'dealer_claim', k.id, 'update', { status: k.status }, { status: 'approved', amount: amt }); return { approved: amt }; }
    if (act === 'reject') { if (k.status !== 'claimed') throw new Bad(`The claim is ${k.status}`, 409); const why = str(b.note, 300); if (!why) throw new Bad('Give the reason');
      await db.query(`update dealer_claim set status = 'rejected', note = $2 where id = $1`, [k.id, why]); await audit(db, req, 'dealer_claim', k.id, 'update', { status: k.status }, { status: 'rejected' }); return { ok: true }; }
    if (act === 'settle') { mustEdit(req, 'acc'); if (k.status !== 'approved') throw new Bad('Approve the claim first', 409); const date = isDate(b.date) ? b.date : todayIst();
      const exp = (await db.query(`select id from ledger where company_id = $1 and system_code = 'dealer_scheme'`, [c])).rows[0]?.id
        ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, 'dealer_scheme', 'Dealer Scheme Discounts' from account_group where company_id = $1 and code = 'ie' returning id`, [c])).rows[0].id;
      const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date, narration: `Financial credit note for ${k.number}, scheme ${k.scheme_code} ${k.scheme} (no GST adjustment)`, lines: [{ ledger_id: exp, dr: k.approved }, { ledger_id: k.ledger_id, cr: k.approved }] });
      await db.query(`update dealer_claim set status = 'settled', voucher_id = $2 where id = $1`, [k.id, v.id]); await audit(db, req, 'dealer_claim', k.id, 'update', { status: 'approved' }, { status: 'settled', voucher: v.number }); return { voucher: v.number }; }
    throw new Bad('Unknown action', 404); }));

  // ---------- DMS-04 field visits ----------
  const visits = async (c: string, f: { date?: string; from?: string; to?: string; salesman?: string; id?: string }) => { const w = ['v.company_id = $1']; const p: any[] = [c];
    if (f.id) { p.push(f.id); w.push(`v.id = $${p.length}`); } if (f.date) { p.push(f.date); w.push(`v.date = $${p.length}`); } if (f.from) { p.push(f.from); w.push(`v.date >= $${p.length}`); } if (f.to) { p.push(f.to); w.push(`v.date <= $${p.length}`); }
    if (f.salesman) { p.push(f.salesman); w.push(`v.salesman_id = $${p.length}`); }
    return (await db.query(`select v.id, v.salesman_id, s.name salesman, v.dealer_id, l.name dealer, to_char(v.date,'YYYY-MM-DD') date, to_char(v.in_at,'HH24:MI') in_at, to_char(v.out_at,'HH24:MI') out_at,
        case when v.out_at is null then null else (extract(epoch from (v.out_at - v.in_at)) / 60)::int end minutes, v.lat::float lat, v.lng::float lng, v.outcome, o.number order_no, o.total::float order_value, v.collected::float collected, v.note
      from field_visit v join salesman s on s.id = v.salesman_id join dealer d on d.id = v.dealer_id join ledger l on l.id = d.ledger_id left join dealer_order o on o.id = v.order_id where ${w.join(' and ')} order by v.date desc, v.in_at desc`, p)).rows; };
  app.get('/api/field/visits', h(async (req) => { const q: any = req.query || {}; return visits(companyOf(req), { date: isDate(q.date) ? q.date : undefined, salesman: q.salesman_id || undefined, from: isDate(q.from) ? q.from : undefined, to: isDate(q.to) ? q.to : undefined }); }));
  app.post('/api/field/visits', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const sm = (await db.query(`select id from salesman where id = $1 and company_id = $2 and is_active`, [b.salesman_id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!sm) throw new Bad('Choose the salesman'); const d = await dOf(c, b.dealer_id);
    const open = (await db.query(`select l.name from field_visit v join dealer d on d.id = v.dealer_id join ledger l on l.id = d.ledger_id where v.salesman_id = $1 and v.out_at is null`, [sm.id])).rows[0]; if (open) throw new Bad(`Check out of ${open.name} first`, 409);
    const lat = b.lat == null || b.lat === '' ? null : +b.lat, lng = b.lng == null || b.lng === '' ? null : +b.lng; if ((lat != null && !(lat >= -90 && lat <= 90)) || (lng != null && !(lng >= -180 && lng <= 180))) throw new Bad('Location looks wrong');
    const at = nowIst(); const r = (await db.query(`insert into field_visit (company_id, salesman_id, dealer_id, date, in_at, lat, lng) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, sm.id, d.id, at.slice(0, 10), at, lat, lng])).rows[0];
    return { id: r.id, in_at: at.slice(11, 16) }; }));
  app.post('/api/field/visits/:id/out', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = (await visits(c, { id: req.params.id }).catch(() => []))[0]; if (!v) throw new Bad('No visit like that', 404); if (v.out_at) throw new Bad('Already checked out', 409);
    const b: any = req.body || {}; const outcome = ['order', 'collection', 'no_order', 'closed', 'complaint'].includes(b.outcome) ? b.outcome : null; if (!outcome) throw new Bad('Say how the visit went');
    const coll = r2(+b.collected || 0); if (coll < 0) throw new Bad('Collection cannot be below nil'); if (outcome === 'collection' && !(coll > 0)) throw new Bad('Give the amount collected');
    if (outcome === 'no_order' && !str(b.note)) throw new Bad('Say why there was no order');
    let order: any = null; if (outcome === 'order') { const d = await dOf(c, v.dealer_id); order = await placeOrder(c, d, { lines: b.lines, note: `Taken by ${v.salesman} on a visit` }, 'field', req.user?.id ?? null); }
    await db.query(`update field_visit set out_at = $2, outcome = $3, order_id = $4, collected = $5, note = $6 where id = $1`, [v.id, nowIst(), outcome, order?.id ?? null, coll, str(b.note, 300) || null]);
    return { ok: true, order: order?.number ?? null, credit_ok: order ? order.credit.ok : null }; }));
  /** Beat plan for a day: customers on the salesman's beats that run that weekday, and whether each was visited. */
  const beatPlan = async (c: string, date: string, salesman?: string) => { const dow = DAYS[new Date(date + 'T00:00:00Z').getUTCDay()];
    const plan = (await db.query(`select b.salesman_id, s.name salesman, b.name beat, d.id dealer_id, l.name dealer from beat b join salesman s on s.id = b.salesman_id join ledger l on l.beat_id = b.id join dealer d on d.ledger_id = l.id and d.status <> 'closed'
      where b.company_id = $1 and b.is_active and $2 = any(b.days) ${salesman ? 'and b.salesman_id = $3' : ''} order by s.name, b.name, l.name`, salesman ? [c, dow, salesman] : [c, dow])).rows;
    const vs = await visits(c, { date, salesman }); return { plan: plan.map((p: any) => ({ ...p, visit: vs.find((v: any) => v.dealer_id === p.dealer_id && v.salesman_id === p.salesman_id) ?? null })), extra: vs.filter((v: any) => !plan.some((p: any) => p.dealer_id === v.dealer_id && p.salesman_id === v.salesman_id)) }; };
  app.get('/api/field/beat', h(async (req) => { const q: any = req.query || {}; const date = isDate(q.date) ? q.date : todayIst(); return { date, ...(await beatPlan(companyOf(req), date, q.salesman_id || undefined)) }; }));
  app.get('/api/field/summary', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -6);
    if (from > to || +new Date(to) - +new Date(from) > 92 * 864e5) throw new Bad('Choose up to three months');
    const by = new Map<string, any>(); for (let d = from; d <= to; d = addDays(d, 1)) { const bp = await beatPlan(c, d);
      for (const p of bp.plan) { const x = by.get(p.salesman_id) ?? { salesman_id: p.salesman_id, salesman: p.salesman, planned: 0, planned_done: 0, visits: 0, productive: 0, orders: 0, collected: 0, minutes: 0 }; x.planned++; if (p.visit) x.planned_done++; by.set(p.salesman_id, x); } }
    for (const v of await visits(c, { from, to })) { const x = by.get(v.salesman_id) ?? { salesman_id: v.salesman_id, salesman: v.salesman, planned: 0, planned_done: 0, visits: 0, productive: 0, orders: 0, collected: 0, minutes: 0 };
      x.visits++; if (v.outcome === 'order' || v.outcome === 'collection') x.productive++; x.orders = r2(x.orders + (v.order_value || 0)); x.collected = r2(x.collected + v.collected); x.minutes += v.minutes || 0; by.set(v.salesman_id, x); }
    return { from, to, salesmen: [...by.values()].map(x => ({ ...x, compliance: x.planned ? Math.round(x.planned_done / x.planned * 1000) / 10 : null, productive_pct: x.visits ? Math.round(x.productive / x.visits * 1000) / 10 : null })) }; }));
  app.get('/api/dealers-summary', h(async (req) => { const c = companyOf(req);
    const o = (await db.query(`select count(*) filter (where status = 'placed')::int placed, coalesce(sum(total) filter (where status = 'placed'), 0)::float placed_value from dealer_order where company_id = $1`, [c])).rows[0];
    const k = (await db.query(`select count(*) filter (where status = 'claimed')::int claims, count(*) filter (where status = 'approved')::int to_settle from dealer_claim where company_id = $1`, [c])).rows[0];
    const d = (await db.query(`select count(*) filter (where status <> 'closed')::int dealers, count(*) filter (where status = 'hold')::int on_hold from dealer where company_id = $1`, [c])).rows[0];
    const v = (await db.query(`select count(*)::int visits from field_visit where company_id = $1 and date = $2`, [c, todayIst()])).rows[0];
    return { ...d, ...o, ...k, ...v }; }));
}
