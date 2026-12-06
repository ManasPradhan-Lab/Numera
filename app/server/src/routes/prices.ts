// SAL-06 Price lists (default and customer-wise, quantity breaks, dated revisions) and SAL-07 schemes (buy X get Y free, extra discount).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, h } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000, r4 = (n: number) => Math.round(n * 10000) / 10000;
const today = () => new Date().toLocaleDateString('en-CA');

/** Rate on a list for an item, unit and quantity on a date: the latest revision on or before the date, then the highest quantity break reached. */
async function listRate(db: Db, listId: string, item: any, uqc: string, qty: number, d: string) {
  const find = async (u: string, q: number) => (await db.query(`select rate::float rate, discount_pct::float disc from price_list_item p where price_list_id = $1 and item_id = $2 and uqc = $3
      and valid_from = (select max(valid_from) from price_list_item where price_list_id = $1 and item_id = $2 and uqc = $3 and valid_from <= $5)
      and min_qty <= $4 order by min_qty desc limit 1`, [listId, item.id, u, q, d])).rows[0];
  const own = await find(uqc, qty); if (own) return { rate: r4(own.rate), disc: own.disc };
  // No rate for this unit: use the base unit's rate times the conversion (1 BOX = 12 NOS).
  if (uqc !== item.uqc) { const b = await find(item.uqc, qty * item.factor); if (b) return { rate: r4(b.rate * item.factor), disc: b.disc }; }
  return null;
}

/** The rate a party gets: its own list, else the default list, else the item's own rate. */
export async function quote(db: Db, c: string, side: 'sales' | 'purchase', partyId: string | null, d: string, lines: any[]) {
  const party = partyId ? (await db.query(`select l.id, l.price_list_id, pl.name list from ledger l left join price_list pl on pl.id = l.price_list_id and pl.is_active where l.id = $1 and l.company_id = $2`, [partyId, c])).rows[0] : null;
  const def = (await db.query(`select id, name from price_list where company_id = $1 and side = $2 and is_default and is_active`, [c, side])).rows[0];
  const out: any[] = []; const free: any[] = [];
  for (const l of lines) {
    const it = (await db.query(`select i.id, i.name, i.uqc, i.group_id, i.sale_rate::float sale_rate, i.purchase_rate::float purchase_rate from item i where i.id = $1 and i.company_id = $2`, [l.item_id, c])).rows[0];
    if (!it) { out.push(null); continue; }
    const uqc = String(l.uqc || it.uqc).toUpperCase(); const qty = Number(l.qty) || 0;
    it.factor = uqc === it.uqc ? 1 : (await db.query('select factor::float f from item_unit where item_id = $1 and uqc = $2', [it.id, uqc])).rows[0]?.f || 1;
    let p: any = null, source = '';
    if (party?.price_list_id) { p = await listRate(db, party.price_list_id, it, uqc, qty, d); source = party.list; }
    if (!p && def) { p = await listRate(db, def.id, it, uqc, qty, d); source = def.name; }
    if (!p) { const base = side === 'sales' ? it.sale_rate : it.purchase_rate; if (base != null) { p = { rate: r4(base * it.factor), disc: 0 }; source = 'Item rate'; } }
    const row: any = { item_id: it.id, rate: p?.rate ?? null, discount_pct: p?.disc ?? 0, source: p ? source : null, scheme: null };
    if (side === 'sales') row.free = null;
    if (side === 'sales') {
      // Best scheme for this item on this date: most free goods, then most discount.
      const baseQty = qty * it.factor;
      const sc = (await db.query(`select s.id, s.name, s.min_qty::float min_qty, s.free_qty::float free_qty, s.extra_disc::float extra_disc from scheme s
          where s.company_id = $1 and s.is_active and $2::date between s.valid_from and s.valid_to and (s.item_id = $3 or s.item_group_id = $4)
            and (s.price_list_id is null or s.price_list_id = $5) and s.min_qty <= $6
          order by floor($6 / s.min_qty) * s.free_qty desc, s.extra_disc desc limit 1`, [c, d, it.id, it.group_id, party?.price_list_id ?? null, baseQty])).rows[0];
      if (sc) {
        row.scheme = { id: sc.id, name: sc.name, extra_disc: sc.extra_disc };
        if (sc.extra_disc) row.discount_pct = r3(Math.min(100, row.discount_pct + sc.extra_disc));
        const fq = r3(Math.floor(baseQty / sc.min_qty + 1e-9) * sc.free_qty);
        if (fq > 0) { row.free = { item_id: it.id, item: it.name, qty: fq, uqc: it.uqc, scheme_id: sc.id, scheme: sc.name }; free.push(row.free); }
      }
    }
    out.push(row);
  }
  return { lines: out, free };
}

/** Sales below the party's price list: warn, block (owner may allow) or allow, by setting. Free lines under a running scheme are left out. */
export async function belowListCheck(db: Db, c: string, req: any, partyId: string, d: string, lines: any[], allow: boolean) {
  const mode = (await db.query(`select coalesce((select value #>> '{}' from company_setting where company_id = $1 and key = 'sales.below_price_list'),
      (select value #>> '{}' from setting_default where key = 'sales.below_price_list'), 'warn') m`, [c])).rows[0].m;
  if (mode === 'allow') return null;
  const q = await quote(db, c, 'sales', partyId, d, lines);
  const low: string[] = [];
  for (const [i, l] of lines.entries()) {
    const p = q.lines[i]; if (!p || p.rate == null || !p.source || p.source === 'Item rate') continue;
    if (l.scheme_id && Number(l.rate) === 0 && (await db.query('select 1 from scheme where id = $1 and company_id = $2 and is_active', [l.scheme_id, c])).rowCount) continue;
    const net = Number(l.rate) * (1 - Number(l.discount_pct || 0) / 100), listNet = p.rate * (1 - p.discount_pct / 100);
    if (net < listNet - 0.005) low.push(`line ${i + 1} at ${r2(net)} against ${r2(listNet)} (${p.source})`);
  }
  if (!low.length) return null;
  const msg = 'Below the price list: ' + low.join('; ');
  if (mode === 'warn' || (allow && req.user?.role === 'owner')) return msg;
  throw new Bad(msg + (req.user?.role === 'owner' ? '. Tick "Allow below price list" to go ahead' : '. Ask the owner to allow it'), 409);
}

export function registerPrices(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/price-lists', h(async (req) => (await db.query(`select p.id, p.name, p.side, p.is_default, p.is_active,
      (select count(distinct item_id)::int from price_list_item where price_list_id = p.id) items, (select count(*)::int from ledger where price_list_id = p.id) parties
    from price_list p where p.company_id = $1 order by p.side, p.is_default desc, p.name`, [companyOf(req)])).rows));

  const listInput = (b: any) => { const name = str(b?.name, 80); if (!name) throw new Bad('Give the price list a name');
    return { name, side: b?.side === 'purchase' ? 'purchase' : 'sales', is_default: !!b?.is_default, is_active: b?.is_active !== false }; };
  app.post('/api/price-lists', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const v = listInput(req.body);
    if (v.is_default) await db.query('update price_list set is_default = false where company_id = $1 and side = $2', [c, v.side]);
    const r = (await db.query(`insert into price_list (company_id, name, side, is_default, is_active) values ($1,$2,$3,$4,$5) returning *`, [c, v.name, v.side, v.is_default, v.is_active])).rows[0];
    await audit(db, req, 'price_list', r.id, 'insert', null, r); return r;
  }));
  app.put('/api/price-lists/:id', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const v = listInput(req.body);
    const old = (await db.query('select * from price_list where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!old) throw new Bad('No such price list', 404);
    if (v.is_default) await db.query('update price_list set is_default = false where company_id = $1 and side = $2 and id <> $3', [c, v.side, old.id]);
    const r = (await db.query(`update price_list set name = $2, side = $3, is_default = $4, is_active = $5 where id = $1 returning *`, [old.id, v.name, v.side, v.is_default, v.is_active])).rows[0];
    await audit(db, req, 'price_list', r.id, 'update', old, r); return r;
  }));

  /** Rates on a list as on a date (latest revision of each item), with every quantity break. */
  app.get('/api/price-lists/:id/items', h(async (req) => {
    const c = companyOf(req); const d = isDate(req.query?.date) ? req.query.date : today();
    const pl = (await db.query('select * from price_list where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!pl) throw new Bad('No such price list', 404);
    const rows = (await db.query(`select p.item_id, i.name item, p.uqc, p.min_qty::float min_qty, to_char(p.valid_from,'YYYY-MM-DD') valid_from, p.rate::float rate, p.discount_pct::float discount_pct,
        (case when pl.side = 'sales' then i.sale_rate else i.purchase_rate end)::float item_rate
      from price_list_item p join item i on i.id = p.item_id join price_list pl on pl.id = p.price_list_id
      where p.price_list_id = $1 and p.valid_from = (select max(valid_from) from price_list_item x where x.price_list_id = p.price_list_id and x.item_id = p.item_id and x.uqc = p.uqc and x.valid_from <= $2)
      order by i.name, p.uqc, p.min_qty`, [pl.id, d])).rows;
    return { list: pl, date: d, rows };
  }));

  /** New rates from a date. Every row for an item and unit on that date is replaced, so a revision can change or drop quantity breaks. */
  app.put('/api/price-lists/:id/items', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    const pl = (await db.query('select * from price_list where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!pl) throw new Bad('No such price list', 404);
    if (!isDate(b.valid_from)) throw new Bad('Enter the date the rates apply from');
    const rows = (Array.isArray(b.rows) ? b.rows : []).filter((r: any) => r && r.item_id);
    if (!rows.length) throw new Bad('Enter at least one rate');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const keys = new Set<string>(); let n = 0;
      for (const [i, r] of rows.entries()) {
        const it = (await cl.query('select id, name, uqc from item where id = $1 and company_id = $2', [r.item_id, c])).rows[0]; if (!it) throw new Bad(`Row ${i + 1}: choose an item`);
        const uqc = String(r.uqc || it.uqc).toUpperCase();
        if (uqc !== it.uqc && !(await cl.query('select 1 from item_unit where item_id = $1 and uqc = $2', [it.id, uqc])).rowCount) throw new Bad(`${it.name} has no unit ${uqc}`);
        const k = it.id + '|' + uqc; if (!keys.has(k)) { keys.add(k); await cl.query('delete from price_list_item where price_list_id = $1 and item_id = $2 and uqc = $3 and valid_from = $4', [pl.id, it.id, uqc, b.valid_from]); }
        if (r.rate === '' || r.rate == null) continue;
        const rate = Number(r.rate), disc = Number(r.discount_pct || 0), min = Number(r.min_qty || 0);
        if (!(rate >= 0) || !Number.isFinite(rate)) throw new Bad(`${it.name}: enter a valid rate`);
        if (!(disc >= 0 && disc <= 100)) throw new Bad(`${it.name}: discount is a percentage from 0 to 100`);
        if (!(min >= 0)) throw new Bad(`${it.name}: the quantity break cannot be below nil`);
        await cl.query(`insert into price_list_item (price_list_id, item_id, uqc, min_qty, valid_from, rate, discount_pct) values ($1,$2,$3,$4,$5,$6,$7)
          on conflict (price_list_id, item_id, uqc, min_qty, valid_from) do update set rate = excluded.rate, discount_pct = excluded.discount_pct`, [pl.id, it.id, uqc, min, b.valid_from, rate, disc]);
        n++;
      }
      await audit(cl, req, 'price_list', pl.id, 'update', null, { valid_from: b.valid_from, rates: n });
      await cl.query('commit');
      return { saved: n };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));

  /** Which parties use a list. */
  app.put('/api/price-lists/:id/parties', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req);
    const pl = (await db.query('select * from price_list where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!pl) throw new Bad('No such price list', 404);
    const ids: string[] = Array.isArray(req.body?.party_ids) ? req.body.party_ids : [];
    await db.query('update ledger set price_list_id = null where company_id = $1 and price_list_id = $2', [c, pl.id]);
    if (ids.length) await db.query('update ledger set price_list_id = $2 where company_id = $1 and id = any($3)', [c, pl.id, ids]);
    await audit(db, req, 'price_list', pl.id, 'update', null, { parties: ids.length });
    return { parties: ids.length };
  }));

  app.get('/api/schemes', h(async (req) => (await db.query(`select s.id, s.name, to_char(s.valid_from,'YYYY-MM-DD') valid_from, to_char(s.valid_to,'YYYY-MM-DD') valid_to, s.item_id, i.name item, s.item_group_id, g.name item_group,
      s.min_qty::float min_qty, s.free_qty::float free_qty, s.extra_disc::float extra_disc, s.price_list_id, pl.name price_list, s.is_active
    from scheme s left join item i on i.id = s.item_id left join item_group g on g.id = s.item_group_id left join price_list pl on pl.id = s.price_list_id
    where s.company_id = $1 order by s.is_active desc, s.valid_to desc, s.name`, [companyOf(req)])).rows));

  app.post('/api/schemes', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 80); if (!name) throw new Bad('Give the scheme a name');
    if (!isDate(b.valid_from) || !isDate(b.valid_to)) throw new Bad('Enter the dates the scheme runs');
    if (b.valid_to < b.valid_from) throw new Bad('The scheme ends before it starts');
    if (!!b.item_id === !!b.item_group_id) throw new Bad('Choose one item or one item group');
    if (b.item_id && !(await db.query('select 1 from item where id = $1 and company_id = $2', [b.item_id, c])).rowCount) throw new Bad('Choose an item of this company');
    if (b.item_group_id && !(await db.query('select 1 from item_group where id = $1 and company_id = $2', [b.item_group_id, c])).rowCount) throw new Bad('Choose an item group of this company');
    if (b.price_list_id && !(await db.query('select 1 from price_list where id = $1 and company_id = $2', [b.price_list_id, c])).rowCount) throw new Bad('Choose a price list of this company');
    const min = Number(b.min_qty), free = Number(b.free_qty || 0), disc = Number(b.extra_disc || 0);
    if (!(min > 0)) throw new Bad('Enter the quantity to buy');
    if (!(free >= 0) || !(disc >= 0 && disc <= 100)) throw new Bad('Free quantity and discount cannot be below nil; discount is up to 100%');
    if (!free && !disc) throw new Bad('Give free quantity or an extra discount');
    const r = (await db.query(`insert into scheme (company_id, name, valid_from, valid_to, item_id, item_group_id, min_qty, free_qty, extra_disc, price_list_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
      [c, name, b.valid_from, b.valid_to, b.item_id || null, b.item_group_id || null, min, free, disc, b.price_list_id || null])).rows[0];
    await audit(db, req, 'scheme', r.id, 'insert', null, r); return r;
  }));
  app.post('/api/schemes/:id/stop', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req);
    const r = (await db.query(`update scheme set is_active = false where id = $1 and company_id = $2 returning id`, [req.params.id, c])).rows[0]; if (!r) throw new Bad('No such scheme', 404);
    await audit(db, req, 'scheme', r.id, 'update', { is_active: true }, { is_active: false }); return { ok: true };
  }));

  app.post('/api/prices/quote', h(async (req) => {
    const b = req.body || {}; const c = companyOf(req);
    return quote(db, c, b.side === 'purchase' ? 'purchase' : 'sales', b.party_id || null, isDate(b.date) ? b.date : today(), Array.isArray(b.lines) ? b.lines.filter((l: any) => l?.item_id) : []);
  }));
}
