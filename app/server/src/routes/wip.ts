// MFG-03 Work in progress: materials issued from the store to a production order sit in the Work in Progress godown
// until the production entry uses them up (or they come back). Value stays in stock, so the balance sheet does not move:
// it only shows where the goods are.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, mustEdit } from './common.ts';
import { stockValuation } from './stock.ts';
import { loadBom, explode, loadOrder } from './manufacturing.ts';

const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
type Db = pg.Pool | pg.PoolClient;

/** The company's Work in Progress godown, made the first time it is needed. */
export async function wipGodown(db: Db, c: string): Promise<{ id: string; name: string }> {
  const g = (await db.query('select id, name from godown where company_id = $1 and is_wip', [c])).rows[0];
  if (g) return g;
  const taken = (await db.query(`select 1 from godown where company_id = $1 and name = 'Work in Progress'`, [c])).rows[0];
  return (await db.query(`insert into godown (company_id, name, is_wip) values ($1, $2, true) on conflict do nothing returning id, name`, [c, taken ? 'Work in Progress (Shop Floor)' : 'Work in Progress'])).rows[0]
    ?? (await db.query('select id, name from godown where company_id = $1 and is_wip', [c])).rows[0];
}

/** Materials of each production order now in the WIP godown, up to a date: issued less returned less used. */
export async function wipBalances(db: Db, c: string, on: string, orderId: string | null = null) {
  const w = await wipGodown(db, c);
  const docs = (await db.query(`select d.production_order_id oid, d.kind, d.from_godown_id, d.to_godown_id, d.lines from stock_doc d
    where d.company_id = $1 and d.production_order_id is not null and d.status = 'posted' and d.date <= $2 and ($3::uuid is null or d.production_order_id = $3)`, [c, on, orderId])).rows;
  const by = new Map<string, Map<string, { issued: number; returned: number; used: number }>>();
  const add = (oid: string, item: string, k: 'issued' | 'returned' | 'used', q: number) => {
    const m = by.get(oid) ?? new Map(); by.set(oid, m);
    const x = m.get(item) ?? { issued: 0, returned: 0, used: 0 }; x[k] = r3(x[k] + q); m.set(item, x);
  };
  for (const d of docs) for (const l of d.lines) {
    const q = r3(l.qty * (l.factor || 1));
    if (d.kind === 'transfer') { if (d.to_godown_id === w.id) add(d.oid, l.item_id, 'issued', q); else if (d.from_godown_id === w.id) add(d.oid, l.item_id, 'returned', q); }
    else if (d.kind === 'journal' && l.side === 'consume' && l.godown_id === w.id) add(d.oid, l.item_id, 'used', q);
  }
  return { godown: w, by };
}

export function registerWip(app: FastifyInstance, db: pg.Pool) {
  const inject = async (req: any, url: string, payload: any) => {
    const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body;
  };
  const openOrder = async (c: string, id: string, date: unknown) => {
    const o = await loadOrder(db, c, id);
    if (o.status !== 'open') throw new Bad(`${o.number} is ${o.status}`, 409);
    if (!isDate(date)) throw new Bad('Enter the date');
    if (date < o.date) throw new Bad(`The date cannot be before ${o.number}`);
    return o;
  };
  const store = async (c: string, id: unknown) => {
    if (id) { const g = (await db.query('select id, is_wip from godown where id = $1 and company_id = $2', [id, c])).rows[0]; if (!g) throw new Bad('Choose the store godown'); if (g.is_wip) throw new Bad('Choose a store godown, not Work in Progress'); return g.id as string; }
    return (await db.query('select id from godown where company_id = $1 and not is_wip and not is_rejected and job_ledger_id is null order by parent_id nulls first, name limit 1', [c])).rows[0]?.id as string;
  };
  const lineQty = (raw: unknown) => (Array.isArray(raw) ? raw : []).filter((l: any) => l && l.item_id && Number(l.qty) > 0).map((l: any) => ({ item_id: String(l.item_id), qty: r3(Number(l.qty)) }));
  const tag = (docId: string, oid: string) => db.query('update stock_doc set production_order_id = $1 where id = $2', [oid, docId]);

  /** Order's materials: planned, issued, returned, used, in WIP now, still to issue. */
  const view = async (c: string, id: string) => {
    const o = await loadOrder(db, c, id);
    const { godown, by } = await wipBalances(db, c, '9999-12-31', id);
    const m = by.get(id) ?? new Map(); const rate = new Map((await stockValuation(db, c, today())).map(r => [r.item_id, r.rate]));
    const ids = new Set([...o.materials.map((x: any) => x.item_id), ...m.keys()]);
    const rows = [];
    for (const item_id of ids) {
      const p = o.materials.find((x: any) => x.item_id === item_id); const w = m.get(item_id) ?? { issued: 0, returned: 0, used: 0 };
      const n = p ?? (await db.query('select name item, uqc from item where id = $1', [item_id])).rows[0];
      const in_wip = r3(w.issued - w.returned - w.used);
      rows.push({ item_id, item: n.item, uqc: n.uqc, planned: p?.planned ?? 0, issued: w.issued, returned: w.returned, used: w.used, in_wip, value: r2(in_wip * (rate.get(item_id) ?? 0)),
        to_issue: r3(Math.max(0, (p?.to_issue ?? 0) - in_wip)) });
    }
    return { order: { id: o.id, number: o.number, item: o.item, uqc: o.uqc, qty: o.qty, produced: o.produced, pending: o.pending, state: o.state, status: o.status }, godown, rows,
      value: r2(rows.reduce((a, x) => a + x.value, 0)) };
  };
  app.get('/api/production-orders/:id/wip', h(async (req) => view(companyOf(req), req.params.id)));

  /** Issue materials from the store to the order (default: what is still to issue). */
  app.post('/api/production-orders/:id/issue', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    const o = await openOrder(c, req.params.id, b.date); const v = await view(c, o.id);
    let lines = lineQty(b.lines);
    if (!lines.length) lines = v.rows.filter(x => x.to_issue > 0).map(x => ({ item_id: x.item_id, qty: x.to_issue }));
    if (!lines.length) throw new Bad('Nothing left to issue for ' + o.number);
    const from = await store(c, b.from_godown_id);
    const t = await inject(req, '/api/stock/transfers', { date: b.date, from_godown_id: from, to_godown_id: v.godown.id, lines, narration: String(b.narration || '').slice(0, 200) || `Issued to ${o.number}` });
    await tag(t.id, o.id);
    return { ...t, wip: await view(c, o.id) };
  }));

  /** Return unused materials from WIP to the store (default: all of it). */
  app.post('/api/production-orders/:id/return', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    const o = await loadOrder(db, c, req.params.id); if (!isDate(b.date)) throw new Bad('Enter the date');
    const v = await view(c, o.id);
    let lines = lineQty(b.lines);
    if (!lines.length) lines = v.rows.filter(x => x.in_wip > 0).map(x => ({ item_id: x.item_id, qty: x.in_wip }));
    if (!lines.length) throw new Bad(`Nothing of ${o.number} is in Work in Progress`);
    for (const l of lines) { const r = v.rows.find(x => x.item_id === l.item_id); if (!r || l.qty > r.in_wip + 0.0005) throw new Bad(`Only ${r?.in_wip ?? 0} ${r?.uqc ?? ''} of ${r?.item ?? 'that item'} is in Work in Progress for ${o.number}`); }
    const to = await store(c, b.to_godown_id);
    const t = await inject(req, '/api/stock/transfers', { date: b.date, from_godown_id: v.godown.id, to_godown_id: to, lines, narration: String(b.narration || '').slice(0, 200) || `Returned from ${o.number}` });
    await tag(t.id, o.id);
    return { ...t, wip: await view(c, o.id) };
  }));

  /** Record goods made: uses the order's materials from WIP (its share of the BOM, or everything left when the order is complete). */
  app.post('/api/production-orders/:id/produce', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    const o = await openOrder(c, req.params.id, b.date); const v = await view(c, o.id);
    const qty = r3(Number(b.qty)); if (!(qty > 0)) throw new Bad('Enter the quantity made');
    const complete = !!b.complete || qty >= o.pending - 0.0005;
    const plan = await explode(db, c, await loadBom(db, c, (await db.query('select bom_id from production_order where id = $1', [o.id])).rows[0].bom_id), qty, b.date, null);
    const consume = v.rows.filter(x => x.in_wip > 0).map(x => {
      const need = plan.consume.find((p: any) => p.item_id === x.item_id)?.qty ?? 0;
      return { item_id: x.item_id, qty: complete ? x.in_wip : r3(Math.min(x.in_wip, need)), godown_id: v.godown.id };
    }).filter(x => x.qty > 0);
    if (!consume.length) throw new Bad(`Issue the materials to ${o.number} first`);
    const into = await store(c, b.godown_id);
    const produce = plan.produce.map((p: any) => ({ item_id: p.item_id, qty: p.qty, godown_id: into, ...(p.kind === 'main' ? {} : { fixed_rate: p.fixed_rate }) })).filter((p: any) => p.qty > 0);
    const j = await inject(req, '/api/stock/journals', { date: b.date, production_order_id: o.id, extra_cost: b.extra_cost || 0, consume, produce, narration: String(b.narration || '').slice(0, 200) || `Production against ${o.number}` });
    return { ...j, complete, wip: await view(c, o.id) };
  }));

  /** WIP register: every order with materials in WIP on a date, valued at the stock rate; ties to the WIP godown's stock. */
  app.get('/api/mfg/wip', h(async (req) => {
    const c = companyOf(req); const on = isDate(req.query?.on) ? req.query.on : today();
    const { godown, by } = await wipBalances(db, c, on);
    const st = await stockValuation(db, c, on, godown.id); const rate = new Map((await stockValuation(db, c, on)).map(r => [r.item_id, r.rate]));
    const rows = [];
    for (const [oid, m] of by) {
      const o = (await db.query(`select o.number, o.status, to_char(o.date,'YYYY-MM-DD') date, i.name item from production_order o join item i on i.id = o.item_id where o.id = $1`, [oid])).rows[0];
      const lines = [];
      for (const [item_id, w] of m) {
        const q = r3(w.issued - w.returned - w.used); if (Math.abs(q) < 0.0005) continue;
        const n = (await db.query('select name, uqc from item where id = $1', [item_id])).rows[0];
        lines.push({ item_id, item: n.name, uqc: n.uqc, qty: q, rate: rate.get(item_id) ?? 0, value: r2(q * (rate.get(item_id) ?? 0)) });
      }
      if (!lines.length) continue;
      const days = Math.round((Date.parse(on) - Date.parse(o.date)) / 864e5);
      rows.push({ order_id: oid, number: o.number, date: o.date, product: o.item, status: o.status, days, lines, value: r2(lines.reduce((a, x) => a + x.value, 0)),
        flag: o.status !== 'open' ? 'left_in_wip' : days > 30 ? 'old' : null });
    }
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
    const total = r2(rows.reduce((a, x) => a + x.value, 0));
    const godownValue = r2(st.reduce((a, r) => a + r.value, 0));
    return { on, godown, rows, total, godown_value: godownValue, untagged: r2(godownValue - total) };
  }));
}
