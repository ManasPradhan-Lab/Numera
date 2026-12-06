// AI-17 Festival-aware reorder: forecast each item's demand for the coming weeks from its recent daily sales, the month-wise
// pattern of last year (summer, monsoon, winter) and the lift it showed around the same festival or wedding season last
// year, then suggest what to buy (less stock and open purchase orders) and draft purchase orders per usual supplier.
// Rule-based and explainable: every suggestion lists what drove it.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h } from './common.ts';
import { stockValuation } from './stock.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// Indian calendar used to start a company's list. Festival dates checked against state holiday lists (2025 to 2027);
// season windows are the usual ones and can be changed per business and region.
type Ev = [key: string, name: string, kind: string, from: string, to: string, lead: number];
const FEST: Ev[] = [];
const add = (key: string, name: string, kind: string, lead: number, dates: [string, string][]) => { for (const [a, b] of dates) FEST.push([key, name, kind, a, b, lead]); };
add('sankranti', 'Makar Sankranti / Pongal / Lohri', 'festival', 10, [['2025-01-13', '2025-01-15'], ['2026-01-13', '2026-01-15'], ['2027-01-13', '2027-01-15']]);
add('holi', 'Holi', 'festival', 10, [['2025-03-13', '2025-03-14'], ['2026-03-03', '2026-03-04'], ['2027-03-21', '2027-03-22']]);
add('eid_fitr', 'Eid al-Fitr', 'festival', 14, [['2025-03-31', '2025-03-31'], ['2026-03-21', '2026-03-21'], ['2027-03-10', '2027-03-10']]);
add('akshaya', 'Akshaya Tritiya', 'festival', 7, [['2025-04-30', '2025-04-30'], ['2026-04-20', '2026-04-20'], ['2027-05-09', '2027-05-09']]);
add('bakrid', 'Eid al-Adha (Bakrid)', 'festival', 10, [['2025-06-07', '2025-06-07'], ['2026-05-27', '2026-05-27'], ['2027-05-17', '2027-05-17']]);
add('rakhi', 'Raksha Bandhan', 'festival', 14, [['2025-08-09', '2025-08-09'], ['2026-08-28', '2026-08-28'], ['2027-08-17', '2027-08-17']]);
add('onam', 'Onam', 'festival', 14, [['2025-09-04', '2025-09-05'], ['2026-08-25', '2026-08-26'], ['2027-09-11', '2027-09-12']]);
add('ganesh', 'Ganesh Chaturthi', 'festival', 14, [['2025-08-27', '2025-08-27'], ['2026-09-14', '2026-09-14'], ['2027-09-04', '2027-09-04']]);
add('navratri', 'Navratri, Durga Puja and Dussehra', 'festival', 14, [['2025-09-22', '2025-10-02'], ['2026-10-11', '2026-10-20'], ['2027-09-30', '2027-10-09']]);
add('diwali', 'Dhanteras and Diwali', 'festival', 30, [['2025-10-18', '2025-10-22'], ['2026-11-06', '2026-11-10'], ['2027-10-27', '2027-10-31']]);
add('christmas', 'Christmas and New Year', 'festival', 14, [['2025-12-24', '2025-12-31'], ['2026-12-24', '2026-12-31'], ['2027-12-24', '2027-12-31']]);
for (const y of [2025, 2026, 2027]) {
  add('wedding_winter', 'Wedding season (winter)', 'wedding', 21, [[`${y}-11-15`, `${y}-12-15`]]);
  add('wedding_spring', 'Wedding season (spring)', 'wedding', 21, [[`${y}-01-15`, `${y}-03-10`]]);
  add('wedding_summer', 'Wedding season (summer)', 'wedding', 21, [[`${y}-04-15`, `${y}-06-30`]]);
  add('summer', 'Summer', 'season', 14, [[`${y}-04-01`, `${y}-06-15`]]);
  add('monsoon', 'Monsoon', 'season', 14, [[`${y}-06-15`, `${y}-09-30`]]);
  add('winter', 'Winter', 'season', 14, [[`${y}-12-01`, `${y + 1}-02-15`]]);
}

export async function ensureCalendar(db: Db, c: string) {
  if ((await db.query('select 1 from season_event where company_id = $1 limit 1', [c])).rowCount) return;
  for (const [key, name, kind, a, b, lead] of FEST)
    await db.query('insert into season_event (company_id, key, name, kind, starts_on, ends_on, lead_days) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing', [c, key, name, kind, a, b, lead]);
}

type Opt = { on: string; cover: number; safety: number; lead: number };
export async function festivalReorder(db: Db, c: string, o: Opt) {
  await ensureCalendar(db, c);
  const histFrom = addDays(o.on, -730);
  const ev = (await db.query(`select id, key, name, kind, to_char(starts_on,'YYYY-MM-DD') s, to_char(ends_on,'YYYY-MM-DD') e, lead_days, uplift::float uplift
    from season_event where company_id = $1 and is_active and ends_on >= $2 order by starts_on`, [c, histFrom])).rows;
  const items = (await db.query(`select i.id, i.name, i.uqc, i.reorder_qty::float rq, i.purchase_rate::float rate, i.supplier_id, l.name supplier, i.lead_days
    from item i left join ledger l on l.id = i.supplier_id where i.company_id = $1 and i.is_active and not i.is_service and not i.is_kit order by i.name`, [c])).rows;
  // Daily demand: sales and delivery challans out, less sales returns.
  const dem = (await db.query(`select m.item_id, to_char(m.date,'YYYY-MM-DD') d, sum(case when m.kind = 'sales_return' then -m.qty else -m.qty end)::float q
    from stock_move m where m.company_id = $1 and m.kind in ('sale','challan_out','sales_return') and m.date between $2 and $3
      and (m.voucher_id is null or exists (select 1 from voucher v where v.id = m.voucher_id and v.status = 'posted' and not v.is_optional))
    group by 1, 2`, [c, histFrom, o.on])).rows;
  const D = new Map<string, Map<string, number>>();
  for (const r of dem) (D.get(r.item_id) ?? D.set(r.item_id, new Map()).get(r.item_id)!).set(r.d, (D.get(r.item_id)!.get(r.d) ?? 0) + r.q);
  const st = new Map((await stockValuation(db, c, o.on)).map(r => [r.item_id, r.qty]));
  const onOrder = new Map((await db.query(`select l.item_id, sum(l.qty * l.factor - coalesce((select sum(x.q) from (
      select tl.qty * tl.factor q from trade_doc_line tl join trade_doc t on t.id = tl.doc_id where tl.from_doc_id = l.doc_id and tl.from_line_no = l.line_no and t.status <> 'cancelled'
      union all select vi.qty * vi.factor from voucher_item vi join voucher v on v.id = vi.voucher_id where vi.from_doc_id = l.doc_id and vi.from_line_no = l.line_no and v.status <> 'cancelled') x), 0))::float q
    from trade_doc_line l join trade_doc d on d.id = l.doc_id where d.company_id = $1 and d.kind = 'purchase_order' and d.status = 'open' group by l.item_id`, [c])).rows.map((r: any) => [r.item_id, Math.max(0, r3(r.q))]));
  const books = (await db.query(`select to_char(books_from,'YYYY-MM-DD') d from company where id = $1`, [c])).rows[0].d as string;
  // Window an event affects: buying starts lead_days before it.
  const win = (e: any) => [addDays(e.s, -e.lead_days), e.e] as const;
  const inEvent = (d: string, kinds: string[]) => ev.some(e => kinds.includes(e.kind) && d >= win(e)[0] && d <= win(e)[1]);
  const sumRange = (m: Map<string, number> | undefined, a: string, b: string) => { let s = 0; if (m) for (const [d, q] of m) if (d >= a && d <= b) s += q; return s; };
  const firstSale = (m: Map<string, number> | undefined) => m && m.size ? [...m.keys()].sort()[0] : null;

  const rows: any[] = [];
  for (const it of items) {
    const m = D.get(it.id); const first = firstSale(m); if (!first) continue;
    const start = [books, first, histFrom].sort().reverse()[0]!;   // history starts at the later of books start, first sale, two years back
    const histDays = days(start, o.on) + 1;
    // Base: daily demand over the last 90 days, leaving out festival and wedding windows.
    const bFrom = [addDays(o.on, -89), start].sort().reverse()[0]!; let bq = 0, bn = 0;
    for (let d = bFrom; d <= o.on; d = addDays(d, 1)) if (!inEvent(d, ['festival', 'wedding'])) { bn++; bq += m!.get(d) ?? 0; }
    if (bn < 21) { bq = sumRange(m, bFrom, o.on); bn = days(bFrom, o.on) + 1; }
    const base = bn ? bq / bn : 0;
    // Month pattern from last year (needs about a year of history): month average / year average, between 0.3 and 3.
    const monthIdx = new Map<number, number>();
    if (histDays >= 330) {
      const yFrom = addDays(o.on, -364); const yAvg = sumRange(m, yFrom, o.on) / 365;
      if (yAvg > 0) for (let k = 0; k < 12; k++) {
        const ms = new Date(Date.parse(yFrom)); ms.setUTCDate(1); ms.setUTCMonth(ms.getUTCMonth() + k + 1);
        const a = ms.toISOString().slice(0, 10); const e = new Date(Date.UTC(ms.getUTCFullYear(), ms.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
        const n = days(a, [e, o.on].sort()[0]!) + 1; if (n < 20) continue;
        monthIdx.set(ms.getUTCMonth(), Math.min(3, Math.max(0.3, sumRange(m, a, e) / n / yAvg)));
      }
    }
    const idx = (d: string) => monthIdx.get(new Date(Date.parse(d)).getUTCMonth()) ?? 1;
    let baseIdx = 0, bc = 0; for (let d = bFrom; d <= o.on; d = addDays(d, 1)) { baseIdx += idx(d); bc++; } baseIdx = bc ? baseIdx / bc : 1;
    // Festival lift: last occurrence of the same key before now; demand in its window against the 60 days before it.
    const lift = new Map<string, { x: number; how: string }>();
    for (const e of ev.filter(x => x.kind !== 'season')) {
      if (lift.has(e.key)) continue;
      const prev = ev.filter(x => x.key === e.key && x.e < o.on).sort((a, b) => b.s.localeCompare(a.s))[0];
      if (prev) {
        const [a, b] = win(prev); const pa = addDays(a, -60), pb = addDays(a, -1);
        if (pa >= start) {
          const inWin = sumRange(m, a, b) / (days(a, b) + 1), before = sumRange(m, pa, pb) / 60;
          if (before > 0 && inWin > 0) { lift.set(e.key, { x: Math.min(5, Math.max(0.5, inWin / before)), how: `learned from ${prev.s.slice(0, 4)}` }); continue; }
          if (before > 0 && inWin === 0) { lift.set(e.key, { x: 1, how: `no sales in ${prev.s.slice(0, 4)}` }); continue; }
        }
      }
      lift.set(e.key, e.uplift ? { x: e.uplift, how: 'set by you' } : { x: 1, how: 'no history yet' });
    }
    // Forecast over lead time + cover.
    const lead = it.lead_days ?? o.lead; const end = addDays(o.on, lead + o.cover);
    let fc = 0; const drivers = new Map<string, { name: string; from: string; x: number; how: string }>();
    for (let d = addDays(o.on, 1); d <= end; d = addDays(d, 1)) {
      let x = 1;
      for (const e of ev) if (e.kind !== 'season' && d >= win(e)[0] && d <= win(e)[1]) {
        const l = lift.get(e.key)!; if (l.x > x) x = l.x;
        if (!drivers.has(e.key + e.s)) drivers.set(e.key + e.s, { name: e.name, from: e.s, x: r2(l.x), how: l.how });
      }
      fc += base * (idx(d) / baseIdx) * x;
    }
    const season = r2(idx(addDays(o.on, Math.round((lead + o.cover) / 2))) / baseIdx);
    const stock = st.get(it.id) ?? 0; const oo = onOrder.get(it.id) ?? 0; const safety = base * o.safety;
    let need = fc + safety - stock - oo; let suggest = need > 0.0005 ? Math.ceil(need) : 0;
    if (suggest && it.rq) suggest = Math.ceil(suggest / it.rq) * it.rq;
    const plain = base * (lead + o.cover);
    rows.push({ item_id: it.id, name: it.name, uqc: it.uqc, supplier_id: it.supplier_id, supplier: it.supplier, rate: it.rate, lead_days: lead,
      base_per_day: r3(base), history_days: histDays, season, plain: r3(plain), forecast: r3(fc), safety: r3(safety), stock: r3(stock), on_order: r3(oo), suggest: r3(suggest),
      value: r2(suggest * (it.rate || 0)), runs_out: base > 0 ? addDays(o.on, Math.floor(Math.max(0, stock + oo) / (base * Math.max(1, fc / Math.max(plain, 1e-9))))) : null,
      drivers: [...drivers.values()].sort((a, b) => a.from.localeCompare(b.from)), why: [
        `${r3(base)} ${it.uqc}/day lately`, season !== 1 ? `season ×${season}` : null,
        ...[...drivers.values()].filter(x => x.x !== 1).map(x => `${x.name} ×${x.x} (${x.how})`)].filter(Boolean).join('; ') });
  }
  rows.sort((a, b) => (b.suggest > 0 ? 1 : 0) - (a.suggest > 0 ? 1 : 0) || b.value - a.value || a.name.localeCompare(b.name));
  const coming = ev.filter(e => e.kind !== 'season' && e.e >= o.on && e.s <= addDays(o.on, 120)).map(e => ({ key: e.key, name: e.name, kind: e.kind, from: e.s, to: e.e, buy_from: win(e)[0] }));
  return { on: o.on, cover: o.cover, safety_days: o.safety, lead_days: o.lead, coming, rows, to_buy: rows.filter(r => r.suggest > 0).length, value: r2(rows.reduce((a, r) => a + r.value, 0)) };
}

export function registerFestivalReorder(app: FastifyInstance, db: pg.Pool) {
  const inject = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body;
  };
  const opts = (q: any): Opt => ({ on: isDate(q?.on) ? q.on : today(), cover: Math.min(120, Math.max(7, Number(q?.cover) || 30)),
    safety: Math.min(60, Math.max(0, Number(q?.safety ?? 7))), lead: Math.min(90, Math.max(0, Number(q?.lead ?? 7))) });
  app.get('/api/reorder/forecast', h(async (req) => festivalReorder(db, companyOf(req), opts(req.query))));

  // Draft purchase orders, one per supplier, for the chosen lines.
  app.post('/api/reorder/forecast/po', h(async (req) => {
    mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {}; const on = isDate(b.date) ? b.date : today();
    const lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l?.item_id && Number(l.qty) > 0);
    if (!lines.length) throw new Bad('Choose at least one item with a quantity to buy');
    const its = new Map((await db.query('select id, name, supplier_id, purchase_rate::float rate from item where company_id = $1 and id = any($2::uuid[])', [c, lines.map((l: any) => l.item_id)])).rows.map((r: any) => [r.id, r]));
    const by = new Map<string, any[]>();
    for (const l of lines) {
      const it = its.get(l.item_id); if (!it) throw new Bad('Item not found');
      const sup = l.supplier_id || it.supplier_id; if (!sup) throw new Bad(`Set the usual supplier for ${it.name}, or choose one on the line`);
      (by.get(sup) ?? by.set(sup, []).get(sup)!).push({ item_id: l.item_id, qty: Number(l.qty), rate: Number(l.rate ?? it.rate ?? 0) });
    }
    const made = [];
    for (const [sup, ls] of by) {
      const po = await inject(req, 'POST', '/api/orders', { kind: 'purchase_order', date: on, party_id: sup, lines: ls, narration: 'Drafted from festival-aware reorder' });
      made.push({ id: po.id, number: po.number, supplier_id: sup, lines: ls.length, approval: po.approval ?? null });
    }
    return { orders: made };
  }));

  // Calendar: list, add or change, switch off.
  app.get('/api/season-events', h(async (req) => {
    const c = companyOf(req); await ensureCalendar(db, c); const y = Number((req.query as any)?.year) || null;
    return (await db.query(`select id, key, name, kind, to_char(starts_on,'YYYY-MM-DD') starts_on, to_char(ends_on,'YYYY-MM-DD') ends_on, lead_days, uplift::float uplift, is_active
      from season_event where company_id = $1 and ($2::int is null or extract(year from starts_on) = $2) order by starts_on, name`, [c, y])).rows;
  }));
  const clean = (b: any) => {
    const name = String(b?.name || '').trim(); if (!name) throw new Bad('Give the event a name');
    if (!isDate(b?.starts_on) || !isDate(b?.ends_on) || b.ends_on < b.starts_on) throw new Bad('Give a start date and an end date on or after it');
    const kind = ['festival', 'wedding', 'season', 'local'].includes(b?.kind) ? b.kind : 'local';
    const key = String(b?.key || name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'event';
    const lead = Math.round(Number(b?.lead_days ?? 14)); if (!(lead >= 0 && lead <= 90)) throw new Bad('Buying lead must be 0 to 90 days');
    const up = b?.uplift === '' || b?.uplift == null ? null : Number(b.uplift); if (up != null && !(up >= 0.1 && up <= 10)) throw new Bad('Lift must be between 0.1 and 10 times');
    return { name, kind, key, lead, up, s: b.starts_on, e: b.ends_on, active: b?.is_active !== false };
  };
  app.post('/api/season-events', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); await ensureCalendar(db, c); const x = clean(req.body);
    const r = (await db.query(`insert into season_event (company_id, key, name, kind, starts_on, ends_on, lead_days, uplift, is_active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      on conflict (company_id, key, starts_on) do nothing returning id`, [c, x.key, x.name, x.kind, x.s, x.e, x.lead, x.up, x.active])).rows[0];
    if (!r) throw new Bad('That event already starts on that date', 409);
    await audit(db, req, 'season_event', r.id, 'insert', null, x); return { id: r.id };
  }));
  app.put('/api/season-events/:id', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const id = (req.params as any).id; const x = clean(req.body);
    const old = (await db.query('select * from season_event where id = $1 and company_id = $2', [id, c])).rows[0]; if (!old) throw new Bad('Event not found', 404);
    await db.query('update season_event set key = $3, name = $4, kind = $5, starts_on = $6, ends_on = $7, lead_days = $8, uplift = $9, is_active = $10 where id = $1 and company_id = $2',
      [id, c, x.key, x.name, x.kind, x.s, x.e, x.lead, x.up, x.active]);
    await audit(db, req, 'season_event', id, 'update', old, x); return { id };
  }));
  app.put('/api/items/:id/lead-days', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const v = (req.body as any)?.lead_days; const n = v === '' || v == null ? null : Math.round(Number(v));
    if (n != null && !(n >= 0 && n <= 365)) throw new Bad('Lead time must be 0 to 365 days');
    const r = await db.query('update item set lead_days = $3 where id = $1 and company_id = $2', [(req.params as any).id, c, n]); if (!r.rowCount) throw new Bad('Item not found', 404);
    return { lead_days: n };
  }));
}
