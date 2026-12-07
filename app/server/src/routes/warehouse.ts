// WMS-01..02 Warehouse: bins inside a godown; put-away of what is in the godown but not yet in a bin; pick lists for sales orders and invoices
// with bins suggested first-in first-out; packing by scanning item codes, barcodes or serials into packages with a packing list; dispatch confirmation.
// Bin quantities are a sub-ledger of the godown's stock: the books' stock stays by godown, bins say where on the floor it sits.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const nowIst = () => new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 16);
const q3 = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 3 });

/** Bins to pick from, oldest put-away first, until the quantity is met; what cannot be met is short. */
export function suggestBins(stock: { bin_id: string; bin: string; qty: number; since: string }[], need: number) {
  const out: { bin_id: string; bin: string; qty: number }[] = []; let left = need;
  for (const s of [...stock].filter(s => s.qty > 0).sort((a, b) => a.since.localeCompare(b.since) || a.bin.localeCompare(b.bin))) { if (left <= 0) break; const q = r3(Math.min(left, s.qty)); out.push({ bin_id: s.bin_id, bin: s.bin, qty: q }); left = r3(left - q); }
  return { from: out, short: Math.max(0, r3(left)) };
}
/** Bin codes for aisles x racks x levels: A-01-1, A-01-2, ... */
export function binCodes(aisles: string[], racks: number, levels: number) {
  const out: string[] = []; for (const a of aisles) for (let r = 1; r <= racks; r++) for (let l = 1; l <= levels; l++) out.push(`${a.toUpperCase()}-${String(r).padStart(2, '0')}-${l}`); return out;
}

export function registerWarehouse(app: FastifyInstance, db: pg.Pool) {
  const who = (req: any) => req.user?.name || req.user?.email || 'User';
  const godownOf = async (c: string, id: any) => { const g = id ? (await db.query(`select id, name from godown where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0]
      : (await db.query(`select id, name from godown where company_id = $1 and not is_wip and not is_rejected and job_ledger_id is null order by parent_id nulls first, name limit 1`, [c])).rows[0];
    if (!g) throw new Bad('Choose the godown'); return g; };
  const binStock = async (c: string, godown: string, item?: string) => (await db.query(`with m as (select m.*, sum(m.qty) over (partition by m.bin_id, m.item_id order by m.at, m.id) run from bin_move m join bin b on b.id = m.bin_id where m.company_id = $1 and b.godown_id = $2 ${item ? 'and m.item_id = $3' : ''}),
        z as (select bin_id, item_id, max(id) last_zero from m where run <= 0 group by 1, 2)
      -- FIFO date = first put-away since the bin last ran empty for this item, not the bin's first ever put-away.
      select m.bin_id, b.code bin, m.item_id, i.name item, sum(m.qty)::float qty, to_char(min(m.at) filter (where m.qty > 0 and (z.last_zero is null or m.id > z.last_zero)),'YYYY-MM-DD"T"HH24:MI') since
      from m join bin b on b.id = m.bin_id join item i on i.id = m.item_id left join z on z.bin_id = m.bin_id and z.item_id = m.item_id group by 1, 2, 3, 4 having sum(m.qty) <> 0 order by b.code, i.name`, item ? [c, godown, item] : [c, godown])).rows
    .map((r: any) => ({ ...r, qty: r3(r.qty), since: r.since ?? '' }));
  const move = (c: string, bin: string, item: string, qty: number, kind: string, ref: string | null, by: string, client: pg.Pool | pg.PoolClient = db) =>
    client.query(`insert into bin_move (company_id, bin_id, item_id, qty, kind, ref, at, by_user) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [c, bin, item, r3(qty), kind, ref, nowIst(), by]);
  const tx = async <T>(fn: (cl: pg.PoolClient) => Promise<T>) => { const cl = await db.connect(); try { await cl.query('begin'); const r = await fn(cl); await cl.query('commit'); return r; } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); } };

  // ---------- bins ----------
  app.get('/api/warehouse/bins', h(async (req) => { const c = companyOf(req); const g = await godownOf(c, req.query?.godown_id);
    const bins = (await db.query(`select id, code, zone, kind, capacity::float capacity, active from bin where company_id = $1 and godown_id = $2 order by code`, [c, g.id])).rows; const st = await binStock(c, g.id);
    return { godown: g, bins: bins.map((b: any) => { const items = st.filter((s: any) => s.bin_id === b.id); const total = r3(items.reduce((a: number, s: any) => a + s.qty, 0));
      return { ...b, items: items.map((s: any) => ({ item_id: s.item_id, item: s.item, qty: s.qty })), total, free: b.capacity == null ? null : r3(b.capacity - total) }; }) }; }));
  app.post('/api/warehouse/bins', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const g = await godownOf(c, b.godown_id);
    const codes: string[] = Array.isArray(b.codes) ? b.codes.map((x: any) => str(x)?.toUpperCase()).filter(Boolean) : b.aisles ? binCodes(String(b.aisles).split(/[\s,]+/).filter(Boolean), Math.round(+b.racks || 1), Math.round(+b.levels || 1)) : [str(b.code)?.toUpperCase()].filter(Boolean) as string[];
    if (!codes.length) throw new Bad('Give the bin code, or aisles, racks and levels'); if (codes.length > 500) throw new Bad('Up to 500 bins at a time');
    const kind = ['rack', 'floor', 'bulk', 'cold', 'quarantine'].includes(b.kind) ? b.kind : 'rack'; const cap = +b.capacity > 0 ? +b.capacity : null; let made = 0;
    for (const code of codes) { const r = await db.query(`insert into bin (company_id, godown_id, code, zone, kind, capacity) values ($1,$2,$3,$4,$5,$6) on conflict (godown_id, code) do nothing`, [c, g.id, code, str(b.zone) || null, kind, cap]); made += r.rowCount ?? 0; }
    if (!made) throw new Bad(codes.length === 1 ? `Bin ${codes[0]} is already in ${g.name}` : 'All these bins are already there', 409);
    await audit(db, req, 'bin', g.id, 'insert', null, { godown: g.name, bins: made }); return { made, skipped: codes.length - made }; }));
  app.put('/api/warehouse/bins/:id', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {};
    const bin = (await db.query(`select id, godown_id, code from bin where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!bin) throw new Bad('No bin like that', 404);
    const total = (await binStock(c, bin.godown_id)).filter((s: any) => s.bin_id === bin.id).reduce((a: number, s: any) => a + s.qty, 0);
    if (b.active === false && total) throw new Bad(`${bin.code} still holds ${q3(total)}: move it out first`); const cap = +b.capacity > 0 ? +b.capacity : null; if (cap != null && total > cap) throw new Bad(`${bin.code} already holds ${q3(total)}, more than ${q3(cap)}`);
    await db.query(`update bin set zone = $2, kind = $3, capacity = $4, active = $5 where id = $1`, [bin.id, str(b.zone) || null, ['rack', 'floor', 'bulk', 'cold', 'quarantine'].includes(b.kind) ? b.kind : 'rack', cap, b.active !== false]);
    await audit(db, req, 'bin', bin.id, 'update', null, { code: bin.code }); return { ok: true }; }));

  // ---------- WMS-01 put-away ----------
  /** Per item: stock in the godown, in bins, waiting on pick lists from invoices already out of stock, still to put away, or binned beyond stock. */
  const position = async (c: string, godown: string) => {
    const onHand = (await db.query(`select m.item_id, i.name item, i.code, i.uqc, sum(m.qty)::float qty from stock_move m join item i on i.id = m.item_id where m.company_id = $1 and m.godown_id = $2 group by 1, 2, 3, 4`, [c, godown])).rows;
    const st = await binStock(c, godown);
    const held = (await db.query(`select l->>'item_id' item_id, sum((l->>'qty')::numeric)::float qty from pick_list p join voucher v on v.id = p.voucher_id and v.status = 'posted', jsonb_array_elements(p.lines) l where p.company_id = $1 and p.godown_id = $2 and p.status = 'open' group by 1`, [c, godown])).rows;
    // Picked for a sales order but not yet billed or sent on a challan: out of the bins, still in the godown's stock.
    const out = (await db.query(`with picked as (select p.trade_doc_id, l->>'item_id' item_id, sum((x->>'qty')::numeric) qty from pick_list p, jsonb_array_elements(p.lines) l, jsonb_array_elements(coalesce(l->'picked','[]')) x
          where p.company_id = $1 and p.godown_id = $2 and p.trade_doc_id is not null and p.status in ('picked','packed','dispatched') group by 1, 2),
        gone as (select vi.from_doc_id doc, vi.item_id::text item_id, sum(vi.qty * vi.factor) qty from voucher_item vi join voucher v on v.id = vi.voucher_id and v.status = 'posted' where vi.from_doc_id in (select trade_doc_id from picked) group by 1, 2
          union all select tl.from_doc_id, tl.item_id::text, sum(tl.qty * tl.factor) from trade_doc_line tl join trade_doc t on t.id = tl.doc_id and t.kind = 'delivery_challan' and t.status <> 'cancelled' where tl.from_doc_id in (select trade_doc_id from picked) group by 1, 2)
      select p.item_id, sum(greatest(0, p.qty - coalesce((select sum(g.qty) from gone g where g.doc = p.trade_doc_id and g.item_id = p.item_id), 0)))::float qty from picked p group by 1`, [c, godown])).rows;
    const ids = new Set([...onHand.map((x: any) => x.item_id), ...st.map((x: any) => x.item_id)]);
    return [...ids].map(id => { const o = onHand.find((x: any) => x.item_id === id); const inBins = r3(st.filter((s: any) => s.item_id === id).reduce((a: number, s: any) => a + s.qty, 0)); const h = held.find((x: any) => x.item_id === id)?.qty ?? 0;
      const stock = r3(o?.qty ?? 0); const pk = out.find((x: any) => x.item_id === id)?.qty ?? 0; const gap = r3(stock + h - inBins - pk);
      return { item_id: id, item: o?.item ?? st.find((s: any) => s.item_id === id)?.item, code: o?.code ?? null, uqc: o?.uqc ?? '', stock, in_bins: inBins, awaiting_pick: r3(h), picked_not_billed: r3(pk), to_put: Math.max(0, gap), excess: Math.max(0, r3(-gap)),
        bins: st.filter((s: any) => s.item_id === id).map((s: any) => ({ bin_id: s.bin_id, bin: s.bin, qty: s.qty })) }; }).filter(x => x.stock || x.in_bins).sort((a, b) => (a.item ?? '').localeCompare(b.item ?? '')); };
  app.get('/api/warehouse/putaway', h(async (req) => { const c = companyOf(req); const g = await godownOf(c, req.query?.godown_id); return { godown: g, items: await position(c, g.id) }; }));
  app.post('/api/warehouse/putaway', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const g = await godownOf(c, b.godown_id);
    const lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l?.item_id && l?.bin_id && +l.qty > 0); if (!lines.length) throw new Bad('Give the items, bins and quantities');
    const pos = await position(c, g.id); const bins = (await db.query(`select id, code, capacity::float capacity, active from bin where godown_id = $1`, [g.id])).rows; const st = await binStock(c, g.id);
    const want = new Map<string, number>(); const load = new Map<string, number>();
    for (const l of lines) { const p = pos.find((x: any) => x.item_id === l.item_id); const bn = bins.find((x: any) => x.id === l.bin_id); if (!bn) throw new Bad(`Choose a bin of ${g.name}`); if (!bn.active) throw new Bad(`${bn.code} is not in use`);
      want.set(l.item_id, r3((want.get(l.item_id) ?? 0) + +l.qty)); if (!p || want.get(l.item_id)! > p.to_put) throw new Bad(`Only ${q3(p?.to_put ?? 0)} of ${p?.item ?? 'this item'} is waiting to be put away`);
      load.set(bn.id, r3((load.get(bn.id) ?? 0) + +l.qty)); const now = st.filter((s: any) => s.bin_id === bn.id).reduce((a: number, s: any) => a + s.qty, 0);
      if (bn.capacity != null && now + load.get(bn.id)! > bn.capacity) throw new Bad(`${bn.code} has room for ${q3(Math.max(0, bn.capacity - now))} only`); }
    await tx(async cl => { for (const l of lines) await move(c, l.bin_id, l.item_id, +l.qty, 'putaway', str(b.ref) || null, who(req), cl); });
    await audit(db, req, 'bin_move', g.id, 'insert', null, { putaway: lines.length }); return { put: lines.length }; }));
  app.post('/api/warehouse/move', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const qty = +b.qty; if (!(qty > 0)) throw new Bad('Give the quantity to move');
    const bins = (await db.query(`select id, code, godown_id, capacity::float capacity, active from bin where id = any($1::uuid[]) and company_id = $2`, [[b.from_bin, b.to_bin].filter(Boolean), c]).catch(() => ({ rows: [] }))).rows;
    const f = bins.find((x: any) => x.id === b.from_bin), t = bins.find((x: any) => x.id === b.to_bin); if (!f || !t) throw new Bad('Choose both bins'); if (f.id === t.id) throw new Bad('Choose a different bin'); if (f.godown_id !== t.godown_id) throw new Bad('Bins must be in the same godown: use Stock Transfer between godowns');
    if (!t.active) throw new Bad(`${t.code} is not in use`); const st = await binStock(c, f.godown_id); const have = st.find((s: any) => s.bin_id === f.id && s.item_id === b.item_id)?.qty ?? 0; if (qty > have) throw new Bad(`${f.code} holds only ${q3(have)} of it`);
    const now = st.filter((s: any) => s.bin_id === t.id).reduce((a: number, s: any) => a + s.qty, 0); if (t.capacity != null && now + qty > t.capacity) throw new Bad(`${t.code} has room for ${q3(Math.max(0, t.capacity - now))} only`);
    await tx(async cl => { await move(c, f.id, b.item_id, -qty, 'move', `to ${t.code}`, who(req), cl); await move(c, t.id, b.item_id, qty, 'move', `from ${f.code}`, who(req), cl); });
    await audit(db, req, 'bin_move', f.id, 'insert', null, { move: qty, to: t.code }); return { ok: true }; }));
  // Bins holding more than the godown has (goods went out without a pick list): take it off the bin.
  app.post('/api/warehouse/adjust', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const qty = +b.qty; if (!(qty > 0)) throw new Bad('Give the quantity to take off');
    const bn = (await db.query(`select id, code, godown_id from bin where id = $1 and company_id = $2`, [b.bin_id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!bn) throw new Bad('Choose the bin');
    const p = (await position(c, bn.godown_id)).find((x: any) => x.item_id === b.item_id); const have = p?.bins.find((x: any) => x.bin_id === bn.id)?.qty ?? 0;
    if (qty > have) throw new Bad(`${bn.code} holds only ${q3(have)} of it`); if (!p || qty > p.excess) throw new Bad(`Only ${q3(p?.excess ?? 0)} is binned beyond the godown's stock; pick or move the rest`);
    await move(c, bn.id, b.item_id, -qty, 'adjust', str(b.note) || 'Went out without a pick list', who(req)); await audit(db, req, 'bin_move', bn.id, 'insert', null, { adjust: -qty }); return { ok: true }; }));

  // ---------- pick lists ----------
  app.get('/api/warehouse/pick-sources', h(async (req) => { const c = companyOf(req); const from = new Date(Date.now() + 330 * 6e4 - 30 * 864e5).toISOString().slice(0, 10);
    const orders = (await db.query(`select 'order' kind, t.id, t.number, to_char(t.date,'YYYY-MM-DD') date, l.name party from trade_doc t join ledger l on l.id = t.party_ledger_id where t.company_id = $1 and t.kind = 'sales_order' and t.status = 'open' and t.approval = 'approved'
      and not exists (select 1 from pick_list p where p.trade_doc_id = t.id and p.status <> 'cancelled') order by t.date, t.number`, [c])).rows;
    const invs = (await db.query(`select 'invoice' kind, v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, l.name party from voucher v join voucher_type vt on vt.id = v.voucher_type_id and vt.base_type = 'sales' join ledger l on l.id = v.party_ledger_id
      where v.company_id = $1 and v.status = 'posted' and v.date >= $2 and exists (select 1 from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = v.id and not i.is_service)
      and not exists (select 1 from pick_list p where p.voucher_id = v.id and p.status <> 'cancelled') and not exists (select 1 from voucher_item vi where vi.voucher_id = v.id and vi.from_doc_id is not null) order by v.date, v.number`, [c, from])).rows;
    return [...orders, ...invs]; }));
  const lists = async (c: string, id?: string) => (await db.query(`select p.id, p.number, to_char(p.date,'YYYY-MM-DD') date, p.godown_id, g.name godown, p.trade_doc_id, p.voucher_id, coalesce(t.number, v.number) doc, l.name party, p.picker, p.status, p.lines,
      to_char(p.picked_at,'YYYY-MM-DD"T"HH24:MI') picked_at, to_char(p.packed_at,'YYYY-MM-DD"T"HH24:MI') packed_at, to_char(p.dispatched_at,'YYYY-MM-DD"T"HH24:MI') dispatched_at, p.dispatch_ref, p.cancel_reason,
      coalesce((select json_agg(json_build_object('seq', k.seq, 'lines', k.lines, 'weight_kg', k.weight_kg, 'dims', k.dims, 'closed', k.closed) order by k.seq) from package k where k.pick_list_id = p.id), '[]') packages
    from pick_list p join godown g on g.id = p.godown_id left join trade_doc t on t.id = p.trade_doc_id left join voucher v on v.id = p.voucher_id left join ledger l on l.id = p.party_id
    where p.company_id = $1 ${id ? 'and p.id = $2' : ''} order by (p.status in ('dispatched','cancelled')), p.date desc, p.number desc limit 300`, id ? [c, id] : [c])).rows
    .map((p: any) => { const packed = new Map<string, number>(); for (const k of p.packages) for (const l of k.lines) packed.set(l.item_id, r3((packed.get(l.item_id) ?? 0) + l.qty));
      const lines = p.lines.map((l: any) => { const picked = r3((l.picked ?? []).reduce((a: number, x: any) => a + x.qty, 0)); return { ...l, picked_qty: picked, packed_qty: packed.get(l.item_id) ?? 0 }; });
      return { ...p, lines, to_pack: r3(lines.reduce((a: number, l: any) => a + l.picked_qty - l.packed_qty, 0)) }; });
  const listOf = async (c: string, id: string) => { const p = (await lists(c, id).catch(() => []))[0]; if (!p) throw new Bad('No pick list like that', 404); return p; };
  app.get('/api/warehouse/pick-lists', h(async (req) => lists(companyOf(req))));
  app.get('/api/warehouse/pick-lists/:id', h(async (req) => listOf(companyOf(req), req.params.id)));
  app.post('/api/warehouse/pick-lists', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {};
    let doc: any; let rows: any[];
    if (b.trade_doc_id) { doc = (await db.query(`select id, number, party_ledger_id party_id, status, kind from trade_doc where id = $1 and company_id = $2`, [b.trade_doc_id, c]).catch(() => ({ rows: [] }))).rows[0];
      if (!doc || doc.kind !== 'sales_order') throw new Bad('Choose an open sales order'); if (doc.status !== 'open') throw new Bad(`${doc.number} is ${doc.status}`);
      rows = (await db.query(`select tl.item_id, i.name item, tl.godown_id, sum(tl.qty * tl.factor)::float qty from trade_doc_line tl join item i on i.id = tl.item_id where tl.doc_id = $1 and not i.is_service group by 1, 2, 3`, [doc.id])).rows; }
    else if (b.voucher_id) { doc = (await db.query(`select v.id, v.number, v.party_ledger_id party_id, v.status from voucher v join voucher_type vt on vt.id = v.voucher_type_id and vt.base_type = 'sales' where v.id = $1 and v.company_id = $2`, [b.voucher_id, c]).catch(() => ({ rows: [] }))).rows[0];
      if (!doc || doc.status !== 'posted') throw new Bad('Choose a posted sales invoice');
      rows = (await db.query(`select vi.item_id, i.name item, vi.godown_id, sum(vi.qty * vi.factor)::float qty from voucher_item vi join item i on i.id = vi.item_id where vi.voucher_id = $1 and not i.is_service group by 1, 2, 3`, [doc.id])).rows; }
    else throw new Bad('Choose the sales order or invoice to pick for');
    if (!rows.length) throw new Bad(`${doc.number} has no goods to pick`);
    const live = (await db.query(`select number from pick_list where (trade_doc_id = $1 or voucher_id = $1) and status <> 'cancelled'`, [doc.id])).rows[0]; if (live) throw new Bad(`${doc.number} is already on ${live.number}`, 409);
    const g = await godownOf(c, b.godown_id || rows[0].godown_id); const lines: any[] = [];
    for (const r of rows.filter((r: any) => !r.godown_id || r.godown_id === g.id)) { const s = suggestBins(await binStock(c, g.id, r.item_id), r3(r.qty)); lines.push({ item_id: r.item_id, item: r.item, qty: r3(r.qty), from: s.from, short: s.short }); }
    if (!lines.length) throw new Bad(`${doc.number} has nothing to pick in ${g.name}`);
    let id = '', number = ''; for (let k = 0; !id && k < 5; k++) { number = 'PL/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from pick_list where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
      id = (await db.query(`insert into pick_list (company_id, number, date, godown_id, trade_doc_id, voucher_id, party_id, picker, lines, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
        [c, number, isDate(b.date) ? b.date : todayIst(), g.id, b.trade_doc_id || null, b.voucher_id || null, doc.party_id, str(b.picker) || null, JSON.stringify(lines), req.user?.id]).catch(e => { if (e.code === '23505') return { rows: [{ id: '' }] }; throw e; })).rows[0].id; }
    await audit(db, req, 'pick_list', id, 'insert', null, { number, doc: doc.number }); return { id, number, lines }; }));
  // Confirm picking: the suggested bins, or the bins actually picked from; quantities must come to what is needed unless a note says why short.
  app.post('/api/warehouse/pick-lists/:id/pick', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const p = await listOf(c, req.params.id); const b: any = req.body || {};
    if (p.status !== 'open') throw new Bad(`${p.number} is ${p.status}`); const st = await binStock(c, p.godown_id); const given = Array.isArray(b.lines) ? b.lines : null; const used = new Map<string, number>();
    const lines = p.lines.map((l: any) => { const g = given?.find((x: any) => x.item_id === l.item_id); const from = (g ? g.bins ?? [] : l.from).filter((x: any) => +x.qty > 0).map((x: any) => ({ bin_id: x.bin_id, qty: r3(+x.qty) }));
      const picked = []; for (const f of from) { const s = st.find((x: any) => x.bin_id === f.bin_id && x.item_id === l.item_id); const k = `${f.bin_id}|${l.item_id}`; used.set(k, r3((used.get(k) ?? 0) + f.qty));
        if (!s || used.get(k)! > s.qty) throw new Bad(`${s?.bin ?? 'That bin'} does not hold ${q3(f.qty)} of ${l.item}`); picked.push({ bin_id: f.bin_id, bin: s.bin, qty: f.qty }); }
      const tot = r3(picked.reduce((a, x) => a + x.qty, 0)); if (tot > l.qty) throw new Bad(`${l.item}: picked ${q3(tot)}, more than the ${q3(l.qty)} needed`);
      return { item_id: l.item_id, item: l.item, qty: l.qty, picked, short: r3(l.qty - tot) }; });
    const short = lines.filter((l: any) => l.short > 0); if (short.length && !str(b.note)) throw new Bad(`Short: ${short.map((l: any) => `${l.item} ${q3(l.short)}`).join(', ')}. Give a note to confirm a short pick`);
    if (!lines.some((l: any) => l.picked.length)) throw new Bad('Nothing was picked');
    await tx(async cl => { for (const l of lines) for (const x of l.picked) await move(c, x.bin_id, l.item_id, -x.qty, 'pick', p.number, str(b.picker) || p.picker || who(req), cl);
      await cl.query(`update pick_list set status = 'picked', lines = $2, picked_at = $3, picker = coalesce($4, picker), cancel_reason = coalesce($5, cancel_reason) where id = $1`, [p.id, JSON.stringify(lines), nowIst(), str(b.picker) || null, short.length ? 'Short pick: ' + str(b.note) : null]); });
    await audit(db, req, 'pick_list', p.id, 'update', { status: 'open' }, { status: 'picked', short: short.length }); return { ok: true, short: short.length }; }));
  app.post('/api/warehouse/pick-lists/:id/cancel', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const p = await listOf(c, req.params.id); const why = str(req.body?.reason);
    if (['dispatched', 'cancelled'].includes(p.status)) throw new Bad(`${p.number} is ${p.status}`); if (!why) throw new Bad('Give the reason');
    await tx(async cl => { if (p.status !== 'open') for (const l of p.lines) for (const x of l.picked ?? []) await move(c, x.bin_id, l.item_id, x.qty, 'putaway', `${p.number} cancelled`, who(req), cl);
      await cl.query(`delete from package where pick_list_id = $1`, [p.id]); await cl.query(`update pick_list set status = 'cancelled', cancel_reason = $2 where id = $1`, [p.id, why]); });
    await audit(db, req, 'pick_list', p.id, 'cancel', null, { reason: why }); return { ok: true }; }));

  // ---------- WMS-02 pack and dispatch ----------
  /** A scanned code: item code, a unit barcode (counts the unit's factor) or a serial number; else the exact item name. */
  const scanCode = async (c: string, code: string) => {
    const u = (await db.query(`select i.id, i.name, u.factor::float factor from item_unit u join item i on i.id = u.item_id where i.company_id = $1 and u.barcode = $2 limit 1`, [c, code])).rows[0]; if (u) return { item_id: u.id, item: u.name, qty: u.factor };
    const i = (await db.query(`select id, name from item where company_id = $1 and (upper(code) = upper($2) or lower(name) = lower($2)) limit 1`, [c, code])).rows[0]; if (i) return { item_id: i.id, item: i.name, qty: 1 };
    const s = (await db.query(`select i.id, i.name from serial s join item i on i.id = s.item_id where s.company_id = $1 and s.serial_no = upper($2) limit 1`, [c, code])).rows[0]; if (s) return { item_id: s.id, item: s.name, qty: 1, serial: code.toUpperCase() };
    return null; };
  app.post('/api/warehouse/pick-lists/:id/scan', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const p = await listOf(c, req.params.id); const code = str(req.body?.code); if (!code) throw new Bad('Scan or type a code');
    if (p.status !== 'picked') throw new Bad(p.status === 'open' ? 'Confirm the pick first' : `${p.number} is ${p.status}`);
    const s = await scanCode(c, code); if (!s) throw new Bad(`${code} is not an item code, barcode or serial number`, 404);
    const l = p.lines.find((x: any) => x.item_id === s.item_id); if (!l) throw new Bad(`${s.item} is not on ${p.number}`);
    const n = +req.body?.qty > 0 ? s.qty * +req.body.qty : s.qty; if (r3(l.packed_qty + n) > l.picked_qty) throw new Bad(`${s.item}: ${q3(l.picked_qty)} picked, ${q3(l.packed_qty)} already packed`);
    if (s.serial && p.packages.some((k: any) => k.lines.some((x: any) => (x.serials ?? []).includes(s.serial)))) throw new Bad(`Serial ${s.serial} is already packed`);
    let open = p.packages.find((k: any) => !k.closed); if (!open) { const seq = p.packages.length + 1; await db.query(`insert into package (company_id, pick_list_id, seq) values ($1,$2,$3)`, [c, p.id, seq]); open = { seq, lines: [] }; }
    const ls = [...open.lines]; const ex = ls.find((x: any) => x.item_id === s.item_id);
    if (ex) { ex.qty = r3(ex.qty + n); if (s.serial) ex.serials = [...(ex.serials ?? []), s.serial]; } else ls.push({ item_id: s.item_id, item: s.item, qty: r3(n), ...(s.serial ? { serials: [s.serial] } : {}) });
    await db.query(`update package set lines = $3 where pick_list_id = $1 and seq = $2`, [p.id, open.seq, JSON.stringify(ls)]);
    return { package: open.seq, item: s.item, added: r3(n), left: r3(p.to_pack - n) }; }));
  app.post('/api/warehouse/pick-lists/:id/close-package', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const p = await listOf(c, req.params.id); const b: any = req.body || {};
    const open = p.packages.find((k: any) => !k.closed); if (!open) throw new Bad('No package is open'); if (!open.lines.length) throw new Bad('The package is empty');
    const w = b.weight_kg === '' || b.weight_kg == null ? null : +b.weight_kg; if (w != null && !(w > 0)) throw new Bad('Weight must be more than 0');
    await db.query(`update package set closed = true, weight_kg = $3, dims = $4 where pick_list_id = $1 and seq = $2`, [p.id, open.seq, w, str(b.dims) || null]); return { package: open.seq }; }));
  app.post('/api/warehouse/pick-lists/:id/packed', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const p = await listOf(c, req.params.id);
    if (p.status !== 'picked') throw new Bad(`${p.number} is ${p.status}`); if (p.to_pack > 0) throw new Bad(`${q3(p.to_pack)} picked but not packed yet`); if (p.packages.some((k: any) => !k.closed)) throw new Bad('Close the open package first');
    await db.query(`update pick_list set status = 'packed', packed_at = $2 where id = $1`, [p.id, nowIst()]); await audit(db, req, 'pick_list', p.id, 'update', { status: 'picked' }, { status: 'packed' }); return { packages: p.packages.length }; }));
  // Dispatch confirmed: the vehicle or LR, or the trip the invoice went on in Logistics.
  app.post('/api/warehouse/pick-lists/:id/dispatch', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const p = await listOf(c, req.params.id);
    if (p.status !== 'packed') throw new Bad(p.status === 'dispatched' ? 'Already dispatched' : 'Pack it first');
    const trip = p.voucher_id ? (await db.query(`select d.number, d.vehicle_no, d.lr_no from dispatch_stop s join dispatch d on d.id = s.dispatch_id where s.voucher_id = $1 and d.status in ('dispatched','delivered') limit 1`, [p.voucher_id])).rows[0] : null;
    const ref = str(req.body?.ref) || (trip ? `${trip.number} ${trip.vehicle_no ?? ''} LR ${trip.lr_no ?? ''}`.trim() : null); if (!ref) throw new Bad('Give the vehicle number or LR, or send the invoice on a trip in Logistics');
    await db.query(`update pick_list set status = 'dispatched', dispatched_at = $2, dispatch_ref = $3 where id = $1`, [p.id, nowIst(), ref]); await audit(db, req, 'pick_list', p.id, 'update', { status: 'packed' }, { status: 'dispatched', ref }); return { ref }; }));

  app.get('/api/warehouse/summary', h(async (req) => { const c = companyOf(req); const g = await godownOf(c, req.query?.godown_id); const pos = await position(c, g.id); const ls = await lists(c);
    return { godown: g.name, to_put: pos.filter((x: any) => x.to_put > 0).length, excess: pos.filter((x: any) => x.excess > 0).length, open: ls.filter((p: any) => p.status === 'open').length,
      picked: ls.filter((p: any) => p.status === 'picked').length, packed: ls.filter((p: any) => p.status === 'packed').length,
      bins: +(await db.query(`select count(*)::int n from bin where godown_id = $1 and active`, [g.id])).rows[0].n }; }));
}
