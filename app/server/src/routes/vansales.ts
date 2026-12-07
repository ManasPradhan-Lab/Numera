// SAL-31 Field and van sales. A salesman (linked to a login) has beats with outlets in visiting order. On the phone the
// day's beat lists the outlets; at each one the salesman checks in (with the phone's location), takes a sales order, sells
// from the van (invoice from the van godown), collects money (cash or cheque into "Cash with <salesman>", UPI into the
// bank, set against the oldest bills), or notes why nothing was done, then checks out. A van day: the store loads the van
// (stock transfer into the van godown); at day end what is left goes back, the cash is handed over (contra) and any
// shortage stays on the salesman's cash account. Reports: calls, strike rate, orders, sales and collections by salesman.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from './common.ts';
import { sysLedger } from './gst.ts';
import { saveVoucher, voucherType, pendingBills } from './vouchers.ts';
import { allocateReceipt } from './dealerplus.ts';
import { stockValuation } from './stock.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const OFFICE = ['owner', 'accountant'];
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const dayOf = (d: string) => DAYS[(new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7];
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const ymd = (d: any) => d instanceof Date ? new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) : String(d).slice(0, 10);
export const NO_ORDER: Record<string, string> = { stock_enough: 'Has enough stock', no_money: 'No money now', owner_away: 'Owner not there', price: 'Price or scheme', competitor: 'Buys from a competitor', closed: 'Shop closed', other: 'Other' };

/** Live amounts of a call: orders not cancelled, posted invoices, posted receipts. */
const LIVE = `(select coalesce(sum((t.doc->'totals'->>'total')::numeric), 0) from trade_doc t where t.id = any(c.order_ids) and t.status <> 'cancelled')::float ordered,
  (select coalesce(sum((v.doc->'totals'->>'total')::numeric), 0) from voucher v where v.id = any(c.invoice_ids) and v.status = 'posted')::float sold,
  (select coalesce(sum(vl.dr), 0) from voucher v join voucher_line vl on vl.voucher_id = v.id where v.id = any(c.receipt_ids) and v.status = 'posted' and vl.dr > 0)::float collected`;

/** Strike rate and totals for each salesman over a period (planned outlets from the beats' visiting days). */
export async function performance(db: Db, c: string, from: string, to: string) {
  const men = (await db.query(`select id, name from salesman where company_id = $1 and is_active order by name`, [c])).rows;
  const beats = (await db.query(`select b.salesman_id, b.days, (select count(*) from ledger l where l.beat_id = b.id and l.is_active)::int n from beat b where b.company_id = $1 and b.is_active`, [c])).rows;
  const calls = (await db.query(`select c.salesman_id, c.customer_id, to_char(c.call_date,'YYYY-MM-DD') d, c.reason, c.check_in_at, c.check_out_at, ${LIVE}
    from beat_call c where c.company_id = $1 and c.call_date between $2 and $3`, [c, from, to])).rows;
  return men.map((m: any) => {
    let planned = 0; for (let d = from; d <= to; d = addDays(d, 1)) for (const b of beats) if (b.salesman_id === m.id && b.days.includes(dayOf(d))) planned += b.n;
    const mine = calls.filter((x: any) => x.salesman_id === m.id);
    const visits = new Map<string, any[]>(); for (const x of mine) { const k = x.customer_id + '|' + x.d; visits.set(k, [...(visits.get(k) ?? []), x]); }
    const productive = [...visits.values()].filter(v => v.some(x => x.ordered > 0 || x.sold > 0)).length;
    const reasons: Record<string, number> = {}; for (const x of mine) if (x.reason) reasons[x.reason] = (reasons[x.reason] ?? 0) + 1;
    const timed = mine.filter((x: any) => x.check_out_at); const mins = timed.length ? Math.round(timed.reduce((a: number, x: any) => a + (x.check_out_at - x.check_in_at) / 6e4, 0) / timed.length) : 0;
    return { id: m.id, name: m.name, planned, visited: visits.size, productive, strike: visits.size ? Math.round(productive * 1000 / visits.size) / 10 : 0, coverage: planned ? Math.round(visits.size * 1000 / planned) / 10 : 0,
      ordered: r2(mine.reduce((a: number, x: any) => a + x.ordered, 0)), sold: r2(mine.reduce((a: number, x: any) => a + x.sold, 0)), collected: r2(mine.reduce((a: number, x: any) => a + x.collected, 0)), reasons, avg_minutes: mins };
  });
}

export function registerVanSales(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, url: string, payload: any) => { const r = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(r.body || '{}'); if (r.statusCode !== 200) throw new Bad(body.error || 'Could not save', r.statusCode); return body; };
  const office = (req: any) => OFFICE.includes(req.user.role);
  const smRow = (c: string, where: string, v: any) => db.query(`select s.id, s.name, s.user_id, s.van_godown_id, s.cash_ledger_id, g.name van from salesman s left join godown g on g.id = s.van_godown_id where s.company_id = $1 and ${where}`, [c, v]).then(r => r.rows[0]);
  /** The salesman the request acts as: the one given (the office, or that salesman's own login), else the login's own. */
  const salesmanFor = async (req: any, id?: string) => {
    const c = companyOf(req);
    if (id) { const s = await smRow(c, 's.id::text = $2', String(id)); if (!s) throw new Bad('No such salesman', 404);
      if (!office(req) && s.user_id !== req.user.id && req.user.role !== 'sales') throw new Bad('Only the office or the salesman can do this', 403); return s; }
    const s = await smRow(c, 's.user_id = $2', req.user.id); if (!s) throw new Bad('Your login is not linked to a salesman: the office links it in Sales › Van Sales (VAN1)', 404); return s;
  };
  const cashLedger = async (c: string, s: any) => { if (s.cash_ledger_id) return s.cash_ledger_id as string;
    const id = await sysLedger(db, c, 'van_cash_' + s.id.replace(/-/g, '').slice(0, 12), `Cash with ${s.name}`, 'cash'); await db.query('update salesman set cash_ledger_id = $2 where id = $1', [s.id, id]); return id; };
  const loadCall = async (c: string, id: string) => {
    const x = (await db.query(`select c.*, to_char(c.call_date,'YYYY-MM-DD') call_date, l.name customer, s.name salesman, s.user_id sm_user, ${LIVE}
      from beat_call c join ledger l on l.id = c.customer_id join salesman s on s.id = c.salesman_id where c.id = $1 and c.company_id = $2`, [id, c])).rows[0];
    if (!x) throw new Bad('No such call', 404); return x;
  };
  const mayWork = (req: any, x: any) => { if (!office(req) && x.sm_user !== req.user.id) throw new Bad('This call belongs to another salesman', 403); };

  // ---------- setup ----------
  app.get('/api/van/salesmen', h(async (req) => {
    const c = companyOf(req);
    return (await db.query(`select s.id, s.name, s.is_active, s.user_id, u.name user_name, u.email user_email, s.van_godown_id, g.name van, s.cash_ledger_id,
        coalesce((select sum(vl.dr - vl.cr) from voucher_line vl join voucher v on v.id = vl.voucher_id where vl.ledger_id = s.cash_ledger_id and v.status = 'posted'), 0)::float cash_in_hand,
        (select count(*) from beat b where b.salesman_id = s.id and b.is_active)::int beats
      from salesman s left join app_user u on u.id = s.user_id left join godown g on g.id = s.van_godown_id where s.company_id = $1 order by s.name`, [c])).rows;
  }));
  app.get('/api/van/users', h(async (req) => (await db.query(`select u.id, u.name, u.email, r.code role from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id where uc.company_id = $1 order by u.name`, [companyOf(req)])).rows));
  app.put('/api/van/salesmen/:id', h(async (req) => {
    const c = companyOf(req); if (!office(req)) throw new Bad('Only the owner or accountant links salesmen', 403); const b: any = req.body || {};
    const s = await smRow(c, 's.id::text = $2', req.params.id); if (!s) throw new Bad('No such salesman', 404);
    const user = b.user_id || null; if (user && !(await db.query('select 1 from user_company where user_id = $1 and company_id = $2', [user, c])).rowCount) throw new Bad('Choose a user of this company');
    if (user && (await db.query('select 1 from salesman where company_id = $1 and user_id = $2 and id <> $3', [c, user, s.id])).rowCount) throw new Bad('That login is already linked to another salesman', 409);
    const van = b.van_godown_id || null; if (van && !(await db.query('select 1 from godown where id = $1 and company_id = $2', [van, c])).rowCount) throw new Bad('Choose a godown of this company');
    if (van && (await db.query('select 1 from salesman where company_id = $1 and van_godown_id = $2 and id <> $3', [c, van, s.id])).rowCount) throw new Bad('That van godown belongs to another salesman', 409);
    await db.query('update salesman set user_id = $2, van_godown_id = $3 where id = $1', [s.id, user, van]); await cashLedger(c, s);
    await audit(db, req, 'salesman', s.id, 'update', { user_id: s.user_id, van_godown_id: s.van_godown_id }, { user_id: user, van_godown_id: van }); return { ok: true };
  }));
  app.put('/api/van/beats/:id/sequence', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const ids: string[] = Array.isArray(req.body?.customer_ids) ? req.body.customer_ids.map(String) : [];
    const b = (await db.query('select id from beat where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!b) throw new Bad('No such beat', 404);
    const inBeat = new Set((await db.query('select id from ledger where beat_id = $1', [b.id])).rows.map((r: any) => r.id));
    if (ids.some(i => !inBeat.has(i))) throw new Bad('Put only this beat\'s customers in order');
    for (const [i, id] of ids.entries()) await db.query('update ledger set beat_seq = $2 where id = $1', [id, i + 1]);
    await audit(db, req, 'beat', b.id, 'update', null, { sequence: ids.length }); return { ok: true };
  }));

  // ---------- the day on the phone ----------
  app.get('/api/van/today', h(async (req) => {
    const c = companyOf(req); const q: any = req.query || {}; const on = isDate(q.on) ? q.on : todayIst();
    let s: any; try { s = await salesmanFor(req, q.salesman_id || undefined); } catch (e: any) { if (e.code === 404 && !q.salesman_id) return { salesman: null, on, reasons: NO_ORDER }; throw e; }
    const beats = (await db.query(`select id, name from beat where company_id = $1 and salesman_id = $2 and is_active and $3 = any(days) order by name`, [c, s.id, dayOf(on)])).rows;
    const calls = (await db.query(`select c.id, c.customer_id, c.beat_id, c.check_in_at, c.check_out_at, c.outcome, c.reason, l.name customer, ${LIVE} from beat_call c join ledger l on l.id = c.customer_id
      where c.company_id = $1 and c.salesman_id = $2 and c.call_date = $3 order by c.check_in_at`, [c, s.id, on])).rows;
    for (const b of beats) b.customers = (await db.query(`select l.id, l.name, l.contact->>'phone' phone, l.contact->>'city' city, l.beat_seq seq,
        (coalesce((select sum(bl.dr - bl.cr) from book_line bl where bl.ledger_id = l.id), 0) + l.opening_balance)::float balance,
        (select to_char(max(v.date),'YYYY-MM-DD') from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.party_ledger_id = l.id and vt.base_type = 'sales' and v.status = 'posted') last_bill
      from ledger l where l.beat_id = $1 and l.is_active order by l.beat_seq nulls last, l.name`, [b.id])).rows.map((x: any) => ({ ...x, balance: r2(x.balance), calls: calls.filter((k: any) => k.customer_id === x.id) }));
    const day = (await db.query(`select id, number, status from van_day where company_id = $1 and salesman_id = $2 and day = $3`, [c, s.id, on])).rows[0] ?? null;
    const stock = s.van_godown_id ? (await stockValuation(db, c, on, s.van_godown_id)).filter(r => Math.abs(r.qty) > 0.0005).map(r => ({ item_id: r.item_id, name: r.name, uqc: r.uqc, qty: r.qty })) : [];
    const inBeat = new Set(beats.flatMap((b: any) => b.customers.map((x: any) => x.id)));
    return { salesman: { id: s.id, name: s.name, van: s.van, van_godown_id: s.van_godown_id }, on, day: dayOf(on), beats, other_calls: calls.filter((k: any) => !inBeat.has(k.customer_id)), van_day: day, stock, reasons: NO_ORDER,
      totals: { calls: calls.length, ordered: r2(calls.reduce((a: number, x: any) => a + x.ordered, 0)), sold: r2(calls.reduce((a: number, x: any) => a + x.sold, 0)), collected: r2(calls.reduce((a: number, x: any) => a + x.collected, 0)) } };
  }));

  app.get('/api/van/calls', h(async (req) => {
    const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : to;
    const own = office(req) ? null : (await smRow(c, 's.user_id = $2', req.user.id))?.id ?? '00000000-0000-0000-0000-000000000000';
    return (await db.query(`select c.id, to_char(c.call_date,'YYYY-MM-DD') call_date, c.check_in_at, c.check_out_at, c.lat::float, c.lng::float, c.outcome, c.reason, c.note, l.name customer, s.name salesman, b.name beat, ${LIVE}
      from beat_call c join ledger l on l.id = c.customer_id join salesman s on s.id = c.salesman_id left join beat b on b.id = c.beat_id
      where c.company_id = $1 and c.call_date between $2 and $3 and ($4 = '' or c.salesman_id::text = $4) and ($5::uuid is null or c.salesman_id = $5) order by c.call_date desc, c.check_in_at desc limit 1000`,
      [c, from, to, str(q.salesman_id, 40), own])).rows;
  }));

  app.post('/api/van/calls', h(async (req) => {
    const c = companyOf(req); const b: any = req.body || {}; const s = await salesmanFor(req, b.salesman_id); const on = isDate(b.date) ? b.date : todayIst();
    if (on > todayIst()) throw new Bad('A call cannot be in the future');
    const cu = (await db.query(`select l.id, l.beat_id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code = 'sd'`, [b.customer_id, c])).rows[0];
    if (!cu) throw new Bad('Choose a customer');
    const open = (await db.query(`select id from beat_call where salesman_id = $1 and customer_id = $2 and call_date = $3 and check_out_at is null`, [s.id, cu.id, on])).rows[0];
    if (open) return loadCall(c, open.id);
    const lat = Number(b.lat), lng = Number(b.lng); const geo = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng);
    const r = (await db.query(`insert into beat_call (company_id, salesman_id, beat_id, customer_id, call_date, lat, lng, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [c, s.id, cu.beat_id, cu.id, on, geo ? lat : null, geo ? lng : null, req.user.id])).rows[0];
    await audit(db, req, 'beat_call', r.id, 'insert', null, { customer: cu.id, salesman: s.id }); return loadCall(c, r.id);
  }));
  app.get('/api/van/calls/:id', h(async (req) => { const c = companyOf(req); const x = await loadCall(c, req.params.id); mayWork(req, x);
    const bills = (await pendingBills(db, x.customer_id).catch(() => [] as any[])).filter((b: any) => b.pending > 0.004).map((b: any) => ({ bill: b.bill_name, date: ymd(b.bill_date), pending: r2(b.pending) }));
    return { ...x, bills }; }));

  app.post('/api/van/calls/:id/:action', h(async (req) => {
    const c = companyOf(req); const x = await loadCall(c, req.params.id); mayWork(req, x); const b: any = req.body || {}; const act = req.params.action;
    if (x.check_out_at && act !== 'reopen') throw new Bad('This call is closed: check in again for another visit', 409);
    const s = await smRow(c, 's.id = $2', x.salesman_id);
    const lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && l.item_id).map((l: any) => ({ item_id: l.item_id, qty: Number(l.qty), rate: l.rate === '' || l.rate == null ? undefined : Number(l.rate), uqc: l.uqc || undefined }));
    if (act === 'order') {
      if (!lines.length) throw new Bad('Add an item');
      const o = await call(req, '/api/orders', { kind: 'sales_order', date: x.call_date, party_id: x.customer_id, due_date: isDate(b.due_date) ? b.due_date : undefined, narration: `Taken at the outlet by ${x.salesman}`, lines });
      await db.query(`update beat_call set order_ids = order_ids || $2::uuid, ordered = ordered + $3 where id = $1`, [x.id, o.id, o.total || 0]);
    } else if (act === 'sell') {
      if (!lines.length) throw new Bad('Add an item');
      const v = await call(req, '/api/invoices', { kind: 'sales', date: x.call_date, party_id: x.customer_id, salesman_id: s.id, narration: `Van sale by ${x.salesman}`, lines: lines.map((l: any) => ({ ...l, godown_id: s.van_godown_id || undefined })) });
      await db.query(`update beat_call set invoice_ids = invoice_ids || $2::uuid, sold = sold + $3 where id = $1`, [x.id, v.id, v.total || 0]);
    } else if (act === 'collect') {
      const amt = r2(Number(b.amount)); if (!(amt > 0)) throw new Bad('Give the amount collected');
      const mode = ['cash', 'cheque', 'upi'].includes(b.mode) ? b.mode : 'cash';
      let into: string;
      if (mode === 'upi') { into = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'bank' and l.is_active and ($2::uuid is null or l.id = $2) order by l.name limit 1`, [c, b.bank_ledger_id || null])).rows[0]?.id;
        if (!into) throw new Bad('Add a bank account first: UPI money goes to the bank'); }
      else into = await cashLedger(c, s);
      const cu = (await db.query('select is_bill_wise from ledger where id = $1', [x.customer_id])).rows[0];
      const bills = cu?.is_bill_wise ? allocateReceipt(amt, (await pendingBills(db, x.customer_id).catch(() => [] as any[])).map((p: any) => ({ bill_name: p.bill_name, bill_date: ymd(p.bill_date), pending: Number(p.pending) }))).map(r => ({ ...r, bill_name: r.bill_name ?? '' })) : [];
      const ref = str(b.ref_no, 40);
      const cl = await db.connect(); let v: any;
      try { await cl.query('begin'); const t = await voucherType(cl, c, 'receipt'); if (!t) throw new Bad('There is no receipt voucher type');
        v = await saveVoucher(cl, req, c, t, { date: x.call_date, ref_no: ref || null, status: 'posted', narration: `Collected at the outlet by ${x.salesman} (${mode === 'upi' ? 'UPI' : mode}${ref ? ' ' + ref : ''})`,
          lines: [{ ledger_id: into, dr: amt }, { ledger_id: x.customer_id, cr: amt, bills }] }, null);
        await cl.query(`update beat_call set receipt_ids = receipt_ids || $2::uuid, collected = collected + $3 where id = $1`, [x.id, v.id, amt]);
        await audit(cl, req, 'voucher', v.id, 'insert', null, { number: v.number, type: 'receipt', amount: amt, call: x.id }); await cl.query('commit');
      } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    } else if (act === 'checkout') {
      const fresh = await loadCall(c, x.id); const did = fresh.ordered > 0 || fresh.sold > 0;
      const reason = did ? null : (NO_ORDER[b.reason] ? b.reason : null);
      if (!did && !(fresh.collected > 0) && !reason) throw new Bad('Say why there was no order');
      const outcome = did ? 'productive' : reason === 'closed' ? 'closed' : fresh.collected > 0 && !reason ? 'collection' : 'no_order';
      await db.query(`update beat_call set check_out_at = now(), outcome = $2, reason = $3, note = coalesce($4, note) where id = $1`, [x.id, outcome, reason, str(b.note, 300) || null]);
    } else throw new Bad('Unknown action', 404);
    if (act !== 'collect') await audit(db, req, 'beat_call', x.id, 'update', null, { action: act });
    return loadCall(c, x.id);
  }));

  // ---------- van days: load, sell, unload, hand over cash ----------
  const loadDay = async (c: string, id: string) => {
    const d = (await db.query(`select d.*, to_char(d.day,'YYYY-MM-DD') as day, s.name salesman, s.van_godown_id, s.cash_ledger_id, g.name van, f.name from_godown, v.number settle_voucher
      from van_day d join salesman s on s.id = d.salesman_id left join godown g on g.id = s.van_godown_id left join godown f on f.id = d.from_godown_id left join voucher v on v.id = d.settle_voucher_id where d.id = $1 and d.company_id = $2`, [id, c])).rows[0];
    if (!d) throw new Bad('No such van day', 404);
    const items = new Map<string, any>(); const it = (id: string, name: string, uqc: string) => { if (!items.has(id)) items.set(id, { item_id: id, name, uqc, loaded: 0, sold: 0, returned: 0, in_van: 0 }); return items.get(id); };
    for (const sd of (await db.query(`select lines from stock_doc where id = any($1) and status = 'posted'`, [d.load_docs])).rows) for (const l of sd.lines) it(l.item_id, l.item, l.uqc).loaded += l.qty * (l.factor || 1);
    for (const r of (await db.query(`select vi.item_id, i.name, i.uqc, sum(vi.qty * coalesce(vi.factor, 1))::float q from voucher_item vi join voucher v on v.id = vi.voucher_id join voucher_type vt on vt.id = v.voucher_type_id join item i on i.id = vi.item_id
        where v.company_id = $1 and v.status = 'posted' and vt.base_type = 'sales' and vi.godown_id = $2 and v.date = $3 group by 1, 2, 3`, [c, d.van_godown_id, d.day])).rows) it(r.item_id, r.name, r.uqc).sold += r.q;
    if (d.unload_doc_id) for (const l of (await db.query(`select lines from stock_doc where id = $1 and status = 'posted'`, [d.unload_doc_id])).rows[0]?.lines ?? []) it(l.item_id, l.item, l.uqc).returned += l.qty * (l.factor || 1);
    if (d.van_godown_id) for (const r of await stockValuation(db, c, d.day, d.van_godown_id)) if (Math.abs(r.qty) > 0.0005 || items.has(r.item_id)) it(r.item_id, r.name, r.uqc).in_van = r.qty;
    const cash = d.cash_ledger_id ? (await db.query(`select coalesce(sum(case when v.date = $2 and vl.dr > 0 then vl.dr else 0 end), 0)::float today, coalesce(sum(vl.dr - vl.cr), 0)::float balance
      from voucher_line vl join voucher v on v.id = vl.voucher_id where vl.ledger_id = $1 and v.status = 'posted' and v.date <= $2`, [d.cash_ledger_id, d.day])).rows[0] : { today: 0, balance: 0 };
    const calls = (await db.query(`select count(*)::int n, count(*) filter (where outcome = 'productive')::int productive from beat_call where salesman_id = $1 and call_date = $2`, [d.salesman_id, d.day])).rows[0];
    return { ...d, cash_expected: Number(d.cash_expected), cash_handed: Number(d.cash_handed), short: Number(d.short), items: [...items.values()].map(x => ({ ...x, loaded: r2(x.loaded), sold: r2(x.sold), returned: r2(x.returned), in_van: r2(x.in_van) })), cash: { collected_today: r2(cash.today), in_hand: r2(cash.balance) }, calls };
  };
  app.get('/api/van/days', h(async (req) => {
    const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select d.id, d.number, to_char(d.day,'YYYY-MM-DD') as day, d.status, s.name salesman, d.cash_handed::float cash_handed, d.short::float short, array_length(d.load_docs, 1) loads
      from van_day d join salesman s on s.id = d.salesman_id where d.company_id = $1 and ($2 = '' or d.salesman_id::text = $2) order by d.day desc, s.name limit 200`, [c, str(q.salesman_id, 40)])).rows;
  }));
  app.get('/api/van/days/:id', h(async (req) => loadDay(companyOf(req), req.params.id)));
  app.post('/api/van/days', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const s = await salesmanFor(req, b.salesman_id || undefined);
    if (!s.van_godown_id) throw new Bad(`${s.name} has no van: give a van godown in Van Sales (VAN1)`); const day = isDate(b.day) ? b.day : todayIst();
    let d = (await db.query(`select id, status from van_day where company_id = $1 and salesman_id = $2 and day = $3`, [c, s.id, day])).rows[0];
    if (d?.status === 'closed') throw new Bad('This van day is closed', 409);
    const lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && l.item_id && Number(l.qty) > 0);
    if (!lines.length) throw new Bad('Add what goes into the van');
    const from = b.from_godown_id; if (from === s.van_godown_id) throw new Bad('Load from another godown');
    const t = await call(req, '/api/stock/transfers', { date: day, from_godown_id: from, to_godown_id: s.van_godown_id, narration: `Van load for ${s.name}`, lines });
    if (!d) { const n = Number((await db.query(`select count(*) n from van_day where company_id = $1`, [c])).rows[0].n) + 1;
      d = (await db.query(`insert into van_day (company_id, salesman_id, number, day, from_godown_id, load_docs, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, s.id, 'VD/' + String(n).padStart(4, '0'), day, from, [t.id], req.user.id])).rows[0]; }
    else await db.query(`update van_day set load_docs = load_docs || $2::uuid where id = $1`, [d.id, t.id]);
    await audit(db, req, 'van_day', d.id, 'update', null, { load: t.number }); return loadDay(c, d.id);
  }));
  app.post('/api/van/days/:id/close', h(async (req) => {
    const c = companyOf(req); if (!office(req)) throw new Bad('The owner or accountant closes the van day (cash handed over)', 403); const b: any = req.body || {};
    const d = await loadDay(c, req.params.id); if (d.status === 'closed') throw new Bad('Already closed', 409);
    // check the cash first, so nothing moves when it is wrong
    const handed = r2(Number(b.cash_handed || 0)); if (!(handed >= 0)) throw new Bad('Give the cash handed over');
    if (handed > d.cash.in_hand + 0.004) throw new Bad(`Only ₹${d.cash.in_hand} is with ${d.salesman}`);
    const to = handed > 0 ? (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('cash','bank')`, [b.to_ledger_id, c])).rows[0] : null;
    if (handed > 0 && (!to || to.id === d.cash_ledger_id)) throw new Bad('Choose the cash or bank account the money goes into');
    const back = d.items.filter((x: any) => x.in_van > 0.0005).map((x: any) => ({ item_id: x.item_id, qty: x.in_van }));
    const home = b.to_godown_id || d.from_godown_id; if (back.length && b.unload !== false && !home) throw new Bad('Choose the godown the goods go back to');
    let v: any = null;
    if (handed > 0) { const cl = await db.connect();
      try { await cl.query('begin'); const t = await voucherType(cl, c, 'contra'); v = await saveVoucher(cl, req, c, t, { date: d.day, status: 'posted', narration: `Cash handed over by ${d.salesman}, ${d.number}`, lines: [{ ledger_id: to.id, dr: handed }, { ledger_id: d.cash_ledger_id, cr: handed }] }, null);
        await audit(cl, req, 'voucher', v.id, 'insert', null, { number: v.number, type: 'contra', amount: handed }); await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    }
    let unload: any = null;
    if (back.length && b.unload !== false) unload = await call(req, '/api/stock/transfers', { date: d.day, from_godown_id: d.van_godown_id, to_godown_id: home, narration: `Van unload ${d.number}`, lines: back });
    await db.query(`update van_day set status = 'closed', closed_at = now(), unload_doc_id = $2, cash_expected = $3, cash_handed = $4, short = $5, settle_voucher_id = $6, note = $7 where id = $1`,
      [d.id, unload?.id ?? null, d.cash.in_hand, handed, r2(d.cash.in_hand - handed), v?.id ?? null, str(b.note, 300) || null]);
    await audit(db, req, 'van_day', d.id, 'post', { status: 'open' }, { status: 'closed', handed, short: r2(d.cash.in_hand - handed) }); return loadDay(c, d.id);
  }));

  app.get('/api/van/performance', h(async (req) => {
    const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : to.slice(0, 8) + '01';
    if (from > to) throw new Bad('From is after to'); if (Date.parse(to) - Date.parse(from) > 92 * 864e5) throw new Bad('Up to three months at a time');
    return { from, to, reasons: NO_ORDER, rows: await performance(db, c, from, to) };
  }));
}
