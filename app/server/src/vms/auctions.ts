// VMS-06 Reverse e-auctions. Invited suppliers bid rates for the lot from their vendor portal login during a live window:
//  - a bid's total (rates × quantities) must be at or under the ceiling, and lower than the bidder's own last bid by the minimum decrement;
//  - bidders see their own rank (L1, L2...) and, if the buyer allows, the lowest price, never who bid it;
//  - a bid in the last minutes pushes the end out (auto-extension), up to a set number of times, so no one can snipe at the last second;
//  - equal totals rank by who bid first; every bid is kept (append-only) as the history;
//  - after the end the buyer awards (L1, or another with a reason) and the PO is made at the winner's last rates.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { vendorBlocked } from '../routes/vendors.ts';
import { vpSession } from '../routes/vendorportal.ts';
import { books } from './books.ts';
import { istTime, istText } from './tenders.ts';

export const AUCTION_OPEN = ['/api/vp/auctions', '/api/vp/auctions/:id', '/api/vp/auctions/:id/bid'];
const r2 = (n: number) => Math.round(n * 100) / 100;
const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
type Bid = { ledger_id: string; total: number; at: string | Date };

/** Latest bid of each bidder, ranked: lowest total first, earlier bid first on a tie. */
export function ranking<T extends Bid>(bids: T[]): (T & { rank: number })[] {
  const last = new Map<string, T>(); for (const b of [...bids].sort((a, b) => +new Date(a.at) - +new Date(b.at))) last.set(b.ledger_id, b);
  return [...last.values()].sort((a, b) => a.total - b.total || +new Date(a.at) - +new Date(b.at)).map((b, i) => ({ ...b, rank: i + 1 }));
}
/** Highest total the bidder may bid next. */
export function nextMax(a: { ceiling: number; dec_type: string; dec_value: number }, own: number | null) {
  if (own == null) return r2(a.ceiling);
  return r2(Math.min(a.ceiling, own - (a.dec_type === 'pct' ? own * a.dec_value / 100 : a.dec_value)));
}
/** New end when a bid comes at `now`: pushed to now + window if inside the last `extend_mins`, while extensions are left. */
export function extendEnd(a: { end_at: Date | string; extend_mins: number; max_ext: number; ext_count: number }, now: Date) {
  const end = new Date(a.end_at); const win = a.extend_mins * 60000;
  if (!win || a.ext_count >= a.max_ext || end.getTime() - now.getTime() > win) return null;
  return new Date(now.getTime() + win);
}
export function stageOf(a: { status: string; start_at: Date | string; end_at: Date | string }, now = new Date()) {
  if (a.status !== 'published') return a.status;
  return now < new Date(a.start_at) ? 'scheduled' : now < new Date(a.end_at) ? 'live' : 'ended';
}

export function registerVmsAuctions(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const nextNo = async (c: string) => 'AUC/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from vms_auction where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
  const supplierOk = async (c: string, id: string) => { const l = isUuid(id) && (await db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and (g.code = 'sc' or l.party_type in ('supplier','both'))`, [id, c])).rows[0];
    if (!l) throw new Bad('Choose a supplier'); const b = await vendorBlocked(db, c, l.id); if (b) throw new Bad(`${l.name} is blocked: ${b.blocked_reason || 'see Vendors'}`); return l; };
  const aOf = async (c: string, id: string, lock?: pg.PoolClient) => { const a = isUuid(id) && (await (lock ?? db).query(`select * from vms_auction where id = $1 and company_id = $2 ${lock ? 'for update' : ''}`, [id, c])).rows[0];
    if (!a) throw new Bad('No auction like that', 404); return { ...a, ceiling: +a.ceiling, dec_value: +a.dec_value }; };
  const bidsOf = async (a: string) => (await db.query(`select b.ledger_id, l.name, b.total::float total, b.rates, b.at, b.by_email, b.extended_to from vms_auction_bid b join ledger l on l.id = b.ledger_id where b.auction_id = $1 order by b.at`, [a])).rows;
  const pub = (a: any) => ({ id: a.id, number: a.number, title: a.title, lines: a.lines, ceiling: a.ceiling, dec_type: a.dec_type, dec_value: a.dec_value, show_l1: a.show_l1, start_at: istText(a.start_at), end_at: istText(a.end_at),
    extend_mins: a.extend_mins, max_ext: a.max_ext, ext_count: a.ext_count, status: a.status, stage: stageOf(a), seconds_left: Math.max(0, Math.round((new Date(a.end_at).getTime() - Date.now()) / 1000)),
    seconds_to_start: Math.max(0, Math.round((new Date(a.start_at).getTime() - Date.now()) / 1000)), award_note: a.award_note, cancel_note: a.cancel_note });

  const clean = async (c: string, b: any) => {
    const title = str(b.title, 200); if (!title) throw new Bad('Give the auction a title');
    let lines: any[] = []; let bidders: string[] = Array.isArray(b.bidders) ? b.bidders : []; let tender: any = null;
    if (b.tender_id) { tender = isUuid(b.tender_id) && (await db.query(`select * from vms_tender where id = $1 and company_id = $2`, [b.tender_id, c])).rows[0]; if (!tender) throw new Bad('No tender like that');
      if (!['tech_open', 'opened'].includes(tender.status)) throw new Bad('An auction can follow a tender once its technical bids are opened, and before it is awarded');
      lines = tender.lines; bidders = [...new Set([...bidders, ...(await db.query(`select ledger_id from vms_tender_bidder where tender_id = $1 and status = 'submitted' and (tech_result = 'qualified' or $2 = 'single')`, [tender.id, tender.kind])).rows.map((r: any) => r.ledger_id)])]; }
    else { const raw = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l?.item_id); if (!raw.length) throw new Bad('Add at least one item');
      const it = new Map((await db.query(`select id, name, uqc from item where company_id = $1 and id = any($2::uuid[])`, [c, raw.map((l: any) => isUuid(l.item_id) ? l.item_id : null).filter(Boolean)])).rows.map((r: any) => [r.id, r]));
      lines = raw.map((l: any, i: number) => { const x: any = it.get(l.item_id); if (!x) throw new Bad(`Line ${i + 1}: choose an item`); const qty = Number(l.qty); if (!(qty > 0)) throw new Bad(`Line ${i + 1}: give the quantity`); return { item_id: x.id, item: x.name, qty, uqc: x.uqc }; }); }
    const ceiling = r2(Number(b.ceiling)); if (!(ceiling > 0)) throw new Bad('Give the ceiling (the highest total you will accept for the lot)');
    const dec_type = b.dec_type === 'amount' ? 'amount' : 'pct'; const dec_value = Number(b.dec_value); if (!(dec_value > 0) || (dec_type === 'pct' && dec_value > 20)) throw new Bad('Give the minimum decrement: more than 0, and at most 20%');
    const start = istTime(b.start_at), end = istTime(b.end_at); if (!start || !end) throw new Bad('Give the start and end date and time'); if (end <= start) throw new Bad('The auction must end after it starts');
    if (end.getTime() - start.getTime() < 10 * 60000) throw new Bad('Keep the auction open at least 10 minutes');
    const extend_mins = Math.min(30, Math.max(0, Math.round(Number(b.extend_mins ?? 5)))); const max_ext = Math.min(50, Math.max(0, Math.round(Number(b.max_ext ?? 10))));
    return { title, tender_id: tender?.id ?? null, lines, ceiling, dec_type, dec_value, show_l1: b.show_l1 === true, start_at: start, end_at: end, extend_mins, max_ext, bidders };
  };

  // ---------- buyer ----------
  app.get('/api/vms/auctions', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select a.*, a.ceiling::float ceiling, a.dec_value::float dec_value, w.name awarded_name, d.number order_no, (select count(*)::int from vms_auction_bidder x where x.auction_id = a.id) invited,
        (select count(*)::int from vms_auction_bid x where x.auction_id = a.id) bids, (select min(total)::float from vms_auction_bid x where x.auction_id = a.id) best
      from vms_auction a left join ledger w on w.id = a.awarded_to left join trade_doc d on d.id = a.order_id where a.company_id = $1 order by a.start_at desc limit 300`, [c])).rows;
    return rows.map(a => ({ ...pub(a), invited: a.invited, bids: a.bids, best: a.best, saving_pct: a.best ? r2((a.ceiling - a.best) / a.ceiling * 100) : null, awarded_name: a.awarded_name, order_no: a.order_no })); }));
  app.get('/api/vms/auctions/:id', h(async (req) => { const c = companyOf(req); const a = await aOf(c, (req.params as any).id); const bids = await bidsOf(a.id);
    const bidders = (await db.query(`select x.ledger_id, l.name from vms_auction_bidder x join ledger l on l.id = x.ledger_id where x.auction_id = $1 order by l.name`, [a.id])).rows;
    const rank = ranking(bids); const w = a.awarded_to ? (await db.query(`select l.name, d.number order_no from ledger l left join trade_doc d on d.id = $2 where l.id = $1`, [a.awarded_to, a.order_id])).rows[0] : null;
    return { ...pub(a), tender_id: a.tender_id, bidders: bidders.map((b: any) => ({ ...b, bids: bids.filter((x: any) => x.ledger_id === b.ledger_id).length, rank: rank.find(r => r.ledger_id === b.ledger_id)?.rank ?? null })),
      ranking: rank.map(r => ({ ledger_id: r.ledger_id, name: r.name, total: r.total, rates: r.rates, at: istText(r.at), rank: r.rank })),
      history: bids.map((b: any) => ({ name: b.name, total: b.total, at: new Date(b.at).toISOString(), extended_to: b.extended_to ? istText(b.extended_to) : null })).reverse(),
      saving: rank[0] ? { amount: r2(a.ceiling - rank[0].total), pct: r2((a.ceiling - rank[0].total) / a.ceiling * 100) } : null, awarded_name: w?.name ?? null, order_no: w?.order_no ?? null }; }));
  app.post('/api/vms/auctions', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const x = await clean(c, req.body || {});
    for (let k = 0; k < 5; k++) { const number = await nextNo(c);
      try { const a = (await db.query(`insert into vms_auction (company_id, number, title, tender_id, lines, ceiling, dec_type, dec_value, show_l1, start_at, end_at, extend_mins, max_ext, created_by)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`, [c, number, x.title, x.tender_id, JSON.stringify(x.lines), x.ceiling, x.dec_type, x.dec_value, x.show_l1, x.start_at, x.end_at, x.extend_mins, x.max_ext, req.user?.id ?? null])).rows[0];
        for (const l of x.bidders) { const s = await supplierOk(c, l); await db.query(`insert into vms_auction_bidder (auction_id, company_id, ledger_id) values ($1,$2,$3) on conflict do nothing`, [a.id, c, s.id]); }
        await audit(db, req, 'vms_auction', a.id, 'insert', null, { number, title: x.title, ceiling: x.ceiling }); return { id: a.id, number }; }
      catch (e: any) { if (e.code !== '23505') throw e; } }
    throw new Bad('Could not number it, save again', 409); }));
  app.post('/api/vms/auctions/:id/bidders', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const a = await aOf(c, (req.params as any).id);
    if (!['draft', 'scheduled'].includes(stageOf(a))) throw new Bad('Bidders can be added only before the auction starts', 409); const s = await supplierOk(c, (req.body as any)?.ledger_id);
    const r = await db.query(`insert into vms_auction_bidder (auction_id, company_id, ledger_id) values ($1,$2,$3) on conflict do nothing`, [a.id, c, s.id]); if (!r.rowCount) throw new Bad('Already invited', 409); return { ok: true }; }));
  app.post('/api/vms/auctions/:id/publish', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const a = await aOf(c, (req.params as any).id);
    if (a.status !== 'draft') throw new Bad(`${a.number} is already ${a.status}`, 409); if (new Date(a.start_at) <= new Date()) throw new Bad('The start time has passed: set a later start');
    const n = (await db.query(`select count(*)::int n from vms_auction_bidder where auction_id = $1`, [a.id])).rows[0].n; if (n < 2) throw new Bad('An auction needs at least two bidders');
    await db.query(`update vms_auction set status = 'published' where id = $1`, [a.id]); await audit(db, req, 'vms_auction', a.id, 'update', { status: 'draft' }, { status: 'published' }); return { bidders: n }; }));
  app.post('/api/vms/auctions/:id/award', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const a = await aOf(c, (req.params as any).id); const b: any = req.body || {};
    if (stageOf(a) !== 'ended') throw new Bad(a.status === 'awarded' ? 'Already awarded' : 'Award after the auction ends', 409);
    const rank = ranking(await bidsOf(a.id)); const w = rank.find(r => r.ledger_id === b.ledger_id) ?? (b.ledger_id ? null : rank[0]); if (!w) throw new Bad('Choose a bidder who bid');
    const note = str(b.note, 1000); if (w.rank !== 1 && !note) throw new Bad('This is not the L1 bidder: give the reason'); await supplierOk(c, w.ledger_id);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : todayIst();
    const po = await B.createPurchaseOrder(req, { date, party_id: w.ledger_id, narration: `Reverse auction ${a.number} ${a.title}: lot ₹${w.total}`.slice(0, 300), lines: a.lines.map((l: any, i: number) => ({ item_id: l.item_id, qty: l.qty, rate: w.rates[i] })) });
    await db.query(`update vms_auction set status = 'awarded', awarded_to = $2, order_id = $3, award_note = $4 where id = $1`, [a.id, w.ledger_id, po.id, note || null]);
    if (a.tender_id) await db.query(`update vms_tender set status = 'awarded', awarded_to = $2, order_id = $3, award_note = $4 where id = $1 and status in ('tech_open','opened')`, [a.tender_id, w.ledger_id, po.id, `Through reverse auction ${a.number}`]);
    await audit(db, req, 'vms_auction', a.id, 'update', { status: 'published' }, { status: 'awarded', to: w.name, total: w.total, rank: w.rank, order: po.number });
    return { order_id: po.id, order: po.number, total: w.total, saving: r2(a.ceiling - w.total) }; }));
  app.post('/api/vms/auctions/:id/cancel', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const a = await aOf(c, (req.params as any).id);
    if (['awarded', 'cancelled'].includes(a.status)) throw new Bad(`${a.number} is ${a.status}`, 409); const note = str((req.body as any)?.note, 500); if (!note) throw new Bad('Give the reason: bidders see it');
    await db.query(`update vms_auction set status = 'cancelled', cancel_note = $2 where id = $1`, [a.id, note]); await audit(db, req, 'vms_auction', a.id, 'update', { status: a.status }, { status: 'cancelled', note }); return { ok: true }; }));

  // ---------- supplier ----------
  const mine = async (req: FastifyRequest) => { const v = await vpSession(req); const id = (req.params as any).id;
    const ok = isUuid(id) && (await db.query(`select 1 from vms_auction a join vms_auction_bidder x on x.auction_id = a.id and x.ledger_id = $2 where a.id = $1 and a.company_id = $3 and a.status <> 'draft'`, [id, v.ledger_id, v.company_id])).rowCount;
    if (!ok) throw new Bad('No auction like that for you', 404); return v; };
  const board = async (a: any, ledger: string) => { const rank = ranking(await bidsOf(a.id)); const me = rank.find(r => r.ledger_id === ledger);
    return { ...pub(a), my_total: me?.total ?? null, my_rates: me?.rates ?? null, my_rank: me?.rank ?? null, bidders: rank.length, l1: a.show_l1 && rank[0] ? rank[0].total : null,
      next_max: nextMax(a, me?.total ?? null), result: a.status === 'awarded' ? (a.awarded_to === ledger ? 'awarded' : 'not_awarded') : a.status === 'cancelled' ? 'cancelled' : null,
      my_bids: (await db.query(`select total::float total, at from vms_auction_bid where auction_id = $1 and ledger_id = $2 order by at desc`, [a.id, ledger])).rows.map((b: any) => ({ total: b.total, at: istText(b.at) })) }; };
  app.get('/api/vp/auctions', h(async (req) => { const v = await vpSession(req);
    return (await db.query(`select a.* from vms_auction a join vms_auction_bidder x on x.auction_id = a.id and x.ledger_id = $1 where a.company_id = $2 and a.status <> 'draft' order by a.start_at desc limit 100`, [v.ledger_id, v.company_id])).rows
      .map(a => ({ id: a.id, number: a.number, title: a.title, start_at: istText(a.start_at), end_at: istText(a.end_at), stage: stageOf(a), result: a.status === 'awarded' ? (a.awarded_to === v.ledger_id ? 'awarded' : 'not_awarded') : null })); }));
  app.get('/api/vp/auctions/:id', h(async (req) => { const v = await mine(req); return board(await aOf(v.company_id, (req.params as any).id), v.ledger_id); }));
  app.post('/api/vp/auctions/:id/bid', h(async (req) => { const v = await mine(req); const b: any = req.body || {};
    if (await vendorBlocked(db, v.company_id, v.ledger_id)) throw new Bad('Your firm cannot bid just now: please contact the buyer');
    const cl = await db.connect();
    try { await cl.query('begin'); const a = await aOf(v.company_id, (req.params as any).id, cl); const now = new Date();
      const st = stageOf(a, now); if (st !== 'live') throw new Bad(st === 'scheduled' ? `The auction starts at ${istText(a.start_at)}` : 'The auction has ended', 409);
      const rates = a.lines.map((l: any, i: number) => { const r = Number(b.rates?.[i]); if (!(r > 0)) throw new Bad(`Give your rate for line ${i + 1} (${l.item})`); return Math.round(r * 10000) / 10000; });
      const total = r2(a.lines.reduce((s: number, l: any, i: number) => s + l.qty * rates[i], 0));
      const own = (await cl.query(`select total::float total from vms_auction_bid where auction_id = $1 and ledger_id = $2 order by at desc limit 1`, [a.id, v.ledger_id])).rows[0]?.total ?? null;
      const max = nextMax(a, own); if (total > max + 0.004) throw new Bad(own == null ? `Your total ₹${total} is above the ceiling ₹${a.ceiling}` : `Your total ₹${total} must be ₹${max} or lower (your last bid ₹${own} less the minimum decrement)`);
      const ext = extendEnd(a, now);
      await cl.query(`insert into vms_auction_bid (auction_id, company_id, ledger_id, total, rates, at, by_email, extended_to) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [a.id, v.company_id, v.ledger_id, total, JSON.stringify(rates), now, v.email, ext]);
      if (ext) await cl.query(`update vms_auction set end_at = $2, ext_count = ext_count + 1 where id = $1`, [a.id, ext]);
      await cl.query('commit');
      return { total, extended_to: ext ? istText(ext) : null, ...(await board(await aOf(v.company_id, a.id), v.ledger_id)) };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } }));
}
