// SRC-01..03 Sourcing: requests for quotation to several vendors, who quote online through their own link (SRC-01); side-by-side comparison
// of rate, terms and landed cost, award to a purchase order (SRC-02); rate contracts used on orders with a check for buying above them,
// and vendor contracts with renewal and expiry alerts (SRC-03).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';
import { vendorBlocked } from './vendors.ts';

export const RFQ_OPEN = ['/api/portal/rfq/:token'];
/** Money tied up for the credit period is worth this much a year: used to compare quotes with different payment terms. */
export const CREDIT_RATE = 12;
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const token = () => randomBytes(30).toString('base64url');

type Q = { lines: { rate: number | null; lead_days?: number | null; note?: string }[]; freight?: number; other?: number; payment_days?: number; valid_until?: string | null; note?: string };
/** Compare the quotes of an RFQ: basic value, landed (with freight and other charges), effective cost after the credit period, rank and the lowest rate of each line. */
export function compare(lines: { qty: number }[], vendors: { id: string; name: string; quote: Q | null }[]) {
  const rows = vendors.map(v => {
    const q = v.quote; if (!q) return { id: v.id, name: v.name, quoted: false, complete: false, basic: null, landed: null, effective: null, lines: lines.map(() => null), rank: null as number | null };
    const amounts = lines.map((l, i) => { const r = q.lines?.[i]?.rate; return r != null && r >= 0 ? r2(r * l.qty) : null; });
    const complete = amounts.every(a => a != null); const basic = r2(amounts.reduce((a: number, x) => a + (x ?? 0), 0)); const landed = r2(basic + (+q.freight! || 0) + (+q.other! || 0));
    const effective = r2(landed * (1 - (+q.payment_days! || 0) * CREDIT_RATE / 36500));
    return { id: v.id, name: v.name, quoted: true, complete, basic, landed, effective, lines: lines.map((_, i) => q.lines?.[i]?.rate ?? null), rank: null as number | null };
  });
  [...rows].filter(r => r.complete).sort((a, b) => a.effective! - b.effective!).forEach((r, i) => { r.rank = i + 1; });
  const lowest = lines.map((_, i) => { const rs = rows.map(r => r.lines[i]).filter((x): x is number => x != null); return rs.length ? Math.min(...rs) : null; });
  return { rows, lowest, best: rows.find(r => r.rank === 1)?.id ?? null };
}

export function registerSourcing(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  const supplier = async (c: string, id: any) => { const l = id && (await db.query(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and (g.code = 'sc' or l.party_type in ('supplier','both'))`, [id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!l) throw new Bad('Choose a supplier'); const b = await vendorBlocked(db, c, l.id); if (b) throw new Bad(`${l.name} is blocked: ${b.blocked_reason || 'see Vendor Profiles'}`); return l; };
  const items = async (c: string, raw: any[], what: string) => {
    const ls = (Array.isArray(raw) ? raw : []).filter((l: any) => l?.item_id); if (!ls.length) throw new Bad(`Add at least one item to ${what}`);
    const it = new Map((await db.query(`select id, name, uqc from item where company_id = $1 and id = any($2::uuid[])`, [c, ls.map((l: any) => l.item_id)]).catch(() => ({ rows: [] }))).rows.map((r: any) => [r.id, r]));
    return ls.map((l: any, i: number) => { const x: any = it.get(l.item_id); if (!x) throw new Bad(`Line ${i + 1}: choose an item`); return { ...l, item_id: x.id, item: x.name, uqc: x.uqc }; }); };
  const nextNo = async (c: string, table: string, pre: string) => pre + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from ${table} where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');

  // ---------- SRC-01 RFQs ----------
  const rfqOf = async (c: string, id: string) => {
    const r = (await db.query(`select q.id, q.number, to_char(q.date,'YYYY-MM-DD') date, to_char(q.due_on,'YYYY-MM-DD') due_on, q.title, q.lines, q.terms, q.status, q.awarded_to, a.name awarded_name, q.order_id, d.number order_no, q.award_note
      from rfq q left join ledger a on a.id = q.awarded_to left join trade_doc d on d.id = q.order_id where q.id = $1 and q.company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!r) throw new Bad('No RFQ like that', 404);
    const vendors = (await db.query(`select v.id, v.ledger_id, l.name, v.status, v.quote, to_char(v.quoted_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') quoted_at, v.quoted_by, v.views from rfq_vendor v join ledger l on l.id = v.ledger_id where v.rfq_id = $1 order by l.name`, [id])).rows;
    return { ...r, vendors, comparison: compare(r.lines, vendors.map((v: any) => ({ id: v.id, name: v.name, quote: v.status === 'quoted' ? v.quote : null }))) };
  };
  const invite = async (c: string, rfq: string, ledger: string) => { const t = token();
    await db.query(`insert into rfq_vendor (company_id, rfq_id, ledger_id, token_hash) values ($1,$2,$3,$4)`, [c, rfq, ledger, hash(t)]).catch(e => { if (e.code === '23505') throw new Bad('That supplier is already on this RFQ', 409); throw e; }); return t; };
  app.get('/api/sourcing/rfqs', h(async (req) => (await db.query(`select q.id, q.number, to_char(q.date,'YYYY-MM-DD') date, to_char(q.due_on,'YYYY-MM-DD') due_on, q.title, jsonb_array_length(q.lines) items, q.status, a.name awarded_name, d.number order_no,
      (select count(*)::int from rfq_vendor v where v.rfq_id = q.id) vendors, (select count(*)::int from rfq_vendor v where v.rfq_id = q.id and v.status = 'quoted') quoted
    from rfq q left join ledger a on a.id = q.awarded_to left join trade_doc d on d.id = q.order_id where q.company_id = $1 order by q.date desc, q.number desc`, [companyOf(req)])).rows));
  app.get('/api/sourcing/rfqs/:id', h(async (req) => rfqOf(companyOf(req), req.params.id)));
  app.post('/api/sourcing/rfqs', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {};
    const title = str(b.title); if (!title) throw new Bad('Give the RFQ a title, like "Packing cartons for Q4"');
    const date = isDate(b.date) ? b.date : todayIst(); if (!isDate(b.due_on) || b.due_on < date) throw new Bad('Give the date quotes are wanted by (not before the RFQ date)');
    const lines = (await items(c, b.lines, 'the RFQ')).map((l: any, i: number) => { const qty = +l.qty; if (!(qty > 0)) throw new Bad(`Line ${i + 1}: give the quantity`); return { item_id: l.item_id, item: l.item, uqc: l.uqc, qty, spec: str(l.spec) || '' }; });
    const vs = [...new Set((Array.isArray(b.vendors) ? b.vendors : []).filter(Boolean))]; if (vs.length < 1) throw new Bad('Choose the suppliers to ask');
    const sup = []; for (const v of vs) sup.push(await supplier(c, v));
    let id = '', number = ''; for (let k = 0; !id && k < 4; k++) { number = await nextNo(c, 'rfq', 'RFQ/');
      id = (await db.query(`insert into rfq (company_id, number, date, due_on, title, lines, terms) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, number, date, b.due_on, title, JSON.stringify(lines), str(b.terms) || null])
        .catch(e => { if (e.code === '23505') return { rows: [{ id: '' }] }; throw e; })).rows[0].id; }
    const links = []; for (const s of sup) links.push({ ledger_id: s.id, name: s.name, token: await invite(c, id, s.id) });
    await audit(db, req, 'rfq', id, 'insert', null, { number, title, vendors: sup.length }); return { id, number, links }; }));
  app.post('/api/sourcing/rfqs/:id/vendors', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const r = await rfqOf(c, req.params.id); if (r.status !== 'open') throw new Bad('This RFQ is closed');
    const s = await supplier(c, req.body?.ledger_id); const t = await invite(c, r.id, s.id); await audit(db, req, 'rfq', r.id, 'update', null, { invited: s.name }); return { ledger_id: s.id, name: s.name, token: t }; }));
  // A fresh link for a supplier (the old one stops working).
  app.post('/api/sourcing/rfqs/:id/vendors/:vid/link', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const t = token();
    const r = await db.query(`update rfq_vendor set token_hash = $3 where id = $1 and company_id = $2 returning id`, [req.params.vid, c, hash(t)]).catch(() => ({ rowCount: 0 })); if (!r.rowCount) throw new Bad('No supplier like that on this RFQ', 404); return { token: t }; }));
  const cleanQuote = (r: any, b: any): Q => {
    if (!Array.isArray(b.lines) || b.lines.length !== r.lines.length) throw new Bad('Give a rate for each line (leave blank what you cannot supply)');
    const lines = b.lines.map((l: any, i: number) => { const rate = l?.rate === '' || l?.rate == null ? null : +l.rate; if (rate != null && !(rate >= 0)) throw new Bad(`Line ${i + 1}: the rate is not a number`);
      const lead = l?.lead_days === '' || l?.lead_days == null ? null : Math.round(+l.lead_days); if (lead != null && !(lead >= 0)) throw new Bad(`Line ${i + 1}: delivery days must be 0 or more`); return { rate, lead_days: lead, note: str(l?.note) || '' }; });
    if (lines.every((l: any) => l.rate == null)) throw new Bad('Give at least one rate');
    const n = (v: any, what: string) => { const x = v === '' || v == null ? 0 : +v; if (!(x >= 0)) throw new Bad(`${what} must be 0 or more`); return r2(x); };
    return { lines, freight: n(b.freight, 'Freight'), other: n(b.other, 'Other charges'), payment_days: Math.round(n(b.payment_days, 'Credit days')), valid_until: isDate(b.valid_until) ? b.valid_until : null, note: str(b.note) || '' };
  };
  app.put('/api/sourcing/rfqs/:id/vendors/:vid/quote', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const r = await rfqOf(c, req.params.id); if (r.status !== 'open') throw new Bad('This RFQ is closed');
    const v = r.vendors.find((x: any) => x.id === req.params.vid); if (!v) throw new Bad('No supplier like that on this RFQ', 404); const q = cleanQuote(r, req.body || {});
    await db.query(`update rfq_vendor set status = 'quoted', quote = $2, quoted_at = now(), quoted_by = 'staff' where id = $1`, [v.id, JSON.stringify(q)]); await audit(db, req, 'rfq', r.id, 'update', null, { quote_by_staff: v.name }); return { ok: true }; }));
  app.post('/api/sourcing/rfqs/:id/cancel', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const r = await rfqOf(c, req.params.id); if (r.status !== 'open') throw new Bad('Only an open RFQ can be cancelled');
    await db.query(`update rfq set status = 'cancelled', award_note = $2 where id = $1`, [r.id, str(req.body?.reason) || null]); await audit(db, req, 'rfq', r.id, 'update', { status: 'open' }, { status: 'cancelled' }); return { ok: true }; }));
  // ---------- SRC-02 award: purchase order at the quoted rates, optionally a rate contract ----------
  app.post('/api/sourcing/rfqs/:id/award', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const r = await rfqOf(c, req.params.id); const b: any = req.body || {};
    if (r.status !== 'open') throw new Bad('This RFQ is already ' + r.status); const v = r.vendors.find((x: any) => x.ledger_id === b.ledger_id || x.id === b.vendor_id);
    if (!v || v.status !== 'quoted') throw new Bad('Choose a supplier who has quoted'); await supplier(c, v.ledger_id);
    const row = r.comparison.rows.find((x: any) => x.id === v.id)!; const note = str(b.note);
    if (r.comparison.best && r.comparison.best !== v.id && !note) throw new Bad('This is not the lowest quote: give the reason for choosing it');
    const lines = r.lines.map((l: any, i: number) => ({ item_id: l.item_id, qty: l.qty, rate: v.quote.lines[i]?.rate })).filter((l: any) => l.rate != null);
    const date = isDate(b.date) ? b.date : todayIst(); const lead = Math.max(0, ...v.quote.lines.map((l: any) => l.lead_days ?? 0));
    if (date < r.date) throw new Bad('The order cannot be dated before the RFQ');
    if (v.quote.valid_until && date > v.quote.valid_until) throw new Bad(`${v.name}'s quote was valid till ${v.quote.valid_until.split('-').reverse().join('-')}: ask for a fresh quote`);
    const kb = isDate(b.contract_to) ? { ledger_id: v.ledger_id, from_date: date, to_date: b.contract_to, rfq_id: r.id, lines: r.lines.map((l: any, i: number) => ({ item_id: l.item_id, rate: v.quote.lines[i]?.rate, max_qty: null })).filter((l: any) => l.rate != null), note: `From ${r.number}` } : null;
    if (kb) { if (b.contract_to <= date) throw new Bad('The rate contract must end after the order date'); await checkContract(c, kb); }
    const po = await call(req, 'POST', '/api/orders', { kind: 'purchase_order', date, party_id: v.ledger_id, due_date: lead ? new Date(Date.parse(date) + lead * 864e5).toISOString().slice(0, 10) : undefined,
      narration: `Against ${r.number} ${r.title}${v.quote.freight ? `; freight ₹${v.quote.freight}` : ''}${v.quote.payment_days ? `; credit ${v.quote.payment_days} days` : ''}`.slice(0, 300), lines });
    let contract: any = null;
    if (kb) contract = await makeContract(req, c, kb);
    await db.query(`update rfq set status = 'awarded', awarded_to = $2, order_id = $3, award_note = $4 where id = $1`, [r.id, v.ledger_id, po.id, note || null]);
    await audit(db, req, 'rfq', r.id, 'update', { status: 'open' }, { status: 'awarded', to: v.name, landed: row.landed, order: po.number }); return { order_id: po.id, order: po.number, contract: contract?.number ?? null }; }));

  // ---------- supplier's own page ----------
  const linkOf = async (t: string) => { if (!/^[A-Za-z0-9_-]{30,60}$/.test(t || '')) throw new Bad('This link is not valid', 404);
    const v = (await db.query(`select v.*, l.name supplier, c.name company from rfq_vendor v join ledger l on l.id = v.ledger_id join company c on c.id = v.company_id where v.token_hash = $1`, [hash(t)])).rows[0];
    if (!v) throw new Bad('This link is not valid or has been replaced. Ask the buyer for a new one.', 404); return v; };
  app.get('/api/portal/rfq/:token', h(async (req) => { const v = await linkOf(req.params.token); const r = await rfqOf(v.company_id, v.rfq_id);
    await db.query('update rfq_vendor set views = views + 1 where id = $1', [v.id]);
    return { company: v.company, supplier: v.supplier, number: r.number, title: r.title, date: r.date, due_on: r.due_on, terms: r.terms, lines: r.lines.map((l: any) => ({ item: l.item, qty: l.qty, uqc: l.uqc, spec: l.spec })),
      open: r.status === 'open' && r.due_on >= todayIst(), status: v.status, quote: v.quote, awarded: r.status === 'awarded' ? r.awarded_to === v.ledger_id : null }; }));
  app.post('/api/portal/rfq/:token', h(async (req) => { const v = await linkOf(req.params.token); const r = await rfqOf(v.company_id, v.rfq_id);
    if (r.status !== 'open') throw new Bad('This request for quotation is closed'); if (r.due_on < todayIst()) throw new Bad(`Quotes were wanted by ${r.due_on.split('-').reverse().join('-')}; ask the buyer to extend it`);
    if (req.body?.decline) { await db.query(`update rfq_vendor set status = 'declined', quote = jsonb_build_object('note', $2::text), quoted_at = now(), quoted_by = 'vendor' where id = $1`, [v.id, str(req.body?.note) || '']); return { ok: true, status: 'declined' }; }
    const q = cleanQuote(r, req.body || {}); await db.query(`update rfq_vendor set status = 'quoted', quote = $2, quoted_at = now(), quoted_by = 'vendor' where id = $1`, [v.id, JSON.stringify(q)]);
    await db.query(`insert into audit_log (tenant_id, company_id, entity, entity_id, action, after) select tenant_id, id, 'rfq', $2, 'update', $3 from company where id = $1`, [v.company_id, r.id, JSON.stringify({ quote_from: v.supplier })]).catch(() => {});
    return { ok: true, status: 'quoted' }; }));

  // ---------- SRC-03 rate contracts ----------
  const contracts = async (c: string) => (await db.query(`select k.id, k.number, k.ledger_id, l.name supplier, to_char(k.from_date,'YYYY-MM-DD') from_date, to_char(k.to_date,'YYYY-MM-DD') to_date, k.lines, k.status, k.note, k.rfq_id, q.number rfq
      from rate_contract k join ledger l on l.id = k.ledger_id left join rfq q on q.id = k.rfq_id where k.company_id = $1 order by k.to_date desc`, [c])).rows.map((k: any) => { const left = days(todayIst(), k.to_date);
      return { ...k, days_left: left, state: k.status === 'cancelled' ? 'cancelled' : k.from_date > todayIst() ? 'upcoming' : left < 0 ? 'expired' : left <= 30 ? 'expiring' : 'active' }; });
  async function makeContract(req: any, c: string, b: any) { const { s, lines } = await checkContract(c, b);
    let id = '', number = ''; for (let k = 0; !id && k < 4; k++) { number = await nextNo(c, 'rate_contract', 'RC/');
      id = (await db.query(`insert into rate_contract (company_id, ledger_id, number, from_date, to_date, lines, rfq_id, note) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [c, s.id, number, b.from_date, b.to_date, JSON.stringify(lines), b.rfq_id || null, str(b.note) || null])
        .catch(e => { if (e.code === '23505') return { rows: [{ id: '' }] }; throw e; })).rows[0].id; }
    await audit(db, req, 'rate_contract', id, 'insert', null, { number, supplier: s.name, to: b.to_date }); return { id, number };
  }
  /** Everything a new rate contract is checked for, before anything is saved (an award checks it before making the order). */
  async function checkContract(c: string, b: any) {
    const s = await supplier(c, b.ledger_id); if (!isDate(b.from_date) || !isDate(b.to_date) || b.to_date < b.from_date) throw new Bad('Give the period of the contract');
    const lines = (await items(c, b.lines, 'the contract')).map((l: any, i: number) => { const rate = +l.rate; if (!(rate > 0)) throw new Bad(`Line ${i + 1}: give the agreed rate`); return { item_id: l.item_id, item: l.item, uqc: l.uqc, rate: r2(rate), max_qty: l.max_qty ? +l.max_qty : null }; }).map((l: any, i: number) => { if (l.max_qty != null && !(l.max_qty > 0)) throw new Bad(`Line ${i + 1}: the quantity limit must be more than nil`); return l; });
    const clash = (await db.query(`select k.number from rate_contract k, jsonb_array_elements(k.lines) x where k.company_id = $1 and k.ledger_id = $2 and k.status = 'active' and k.from_date <= $4 and k.to_date >= $3 and x->>'item_id' = any($5) limit 1`,
      [c, s.id, b.from_date, b.to_date, lines.map(l => l.item_id)])).rows[0]; if (clash) throw new Bad(`${clash.number} already fixes a rate for one of these items in that period`, 409);
    return { s, lines };
  }
  app.get('/api/sourcing/contracts', h(async (req) => contracts(companyOf(req))));
  app.post('/api/sourcing/contracts', h(async (req) => { mustEdit(req, 'pur'); return makeContract(req, companyOf(req), req.body || {}); }));
  app.post('/api/sourcing/contracts/:id/cancel', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req);
    const r = await db.query(`update rate_contract set status = 'cancelled', note = coalesce($3, note) where id = $1 and company_id = $2 and status = 'active'`, [req.params.id, c, str(req.body?.reason) || null]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No active contract like that', 404); await audit(db, req, 'rate_contract', req.params.id, 'update', { status: 'active' }, { status: 'cancelled' }); return { ok: true }; }));
  /** The contract rate for an item from a supplier on a date (null when none). */
  const rateOn = async (c: string, party: string, item: string, on: string) => (await db.query(`select k.number, (x->>'rate')::float rate from rate_contract k, jsonb_array_elements(k.lines) x
      where k.company_id = $1 and k.ledger_id = $2 and x->>'item_id' = $3 and k.status = 'active' and $4::date between k.from_date and k.to_date order by k.from_date desc limit 1`, [c, party, item, on]).catch(() => ({ rows: [] }))).rows[0] ?? null;
  app.get('/api/sourcing/contract-rate', h(async (req) => { const q: any = req.query || {}; return rateOn(companyOf(req), q.party_id, q.item_id, isDate(q.date) ? q.date : todayIst()); }));
  // Purchase order from a contract: the agreed rates, quantities as given, refused past the contract's quantity limit.
  app.post('/api/sourcing/contracts/:id/order', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const k = (await contracts(c)).find((x: any) => x.id === req.params.id); if (!k) throw new Bad('No contract like that', 404);
    const date = isDate(req.body?.date) ? req.body.date : todayIst(); if (k.status !== 'active' || date < k.from_date || date > k.to_date) throw new Bad(`${k.number} is not in force on that date`);
    const want = (Array.isArray(req.body?.lines) ? req.body.lines : []).filter((l: any) => +l?.qty > 0); if (!want.length) throw new Bad('Give the quantities to order');
    const lines = []; for (const w of want) { const l = k.lines.find((x: any) => x.item_id === w.item_id); if (!l) throw new Bad('That item is not in the contract');
      if (l.max_qty) { const done = +(await db.query(`select coalesce(sum(dl.qty * dl.factor),0)::float q from trade_doc d join trade_doc_line dl on dl.doc_id = d.id where d.company_id = $1 and d.kind = 'purchase_order' and d.party_ledger_id = $2 and dl.item_id = $3 and d.date between $4 and $5 and d.status <> 'cancelled' and (d.narration = $6 or d.id = (select order_id from rfq where id = $7))`, [c, k.ledger_id, l.item_id, k.from_date, k.to_date, `Under rate contract ${k.number}`, k.rfq_id ?? null])).rows[0].q;
        if (done + +w.qty > l.max_qty + 1e-6) throw new Bad(done >= l.max_qty ? `${l.item}: the ${l.max_qty} ${l.uqc} under ${k.number} are all ordered already` : `${l.item}: only ${r2(l.max_qty - done)} ${l.uqc} left under ${k.number}`); }
      lines.push({ item_id: l.item_id, qty: +w.qty, rate: l.rate }); }
    const po = await call(req, 'POST', '/api/orders', { kind: 'purchase_order', date, party_id: k.ledger_id, narration: `Under rate contract ${k.number}`, lines });
    return { order_id: po.id, order: po.number }; }));
  // Bought above the contract rate: purchase orders and bills of the period whose rate (per base unit) is more than the rate in force.
  app.get('/api/sourcing/leakage', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : to.slice(0, 8) + '01';
    const rows = (await db.query(`with k as (select k.number, k.ledger_id, k.from_date, k.to_date, x->>'item_id' item_id, (x->>'rate')::numeric rate from rate_contract k, jsonb_array_elements(k.lines) x where k.company_id = $1 and k.status = 'active'),
      b as (select 'Purchase order' doc, d.number, d.date, d.party_ledger_id party, dl.item_id::text item_id, dl.qty * dl.factor qty, dl.rate / dl.factor rate from trade_doc d join trade_doc_line dl on dl.doc_id = d.id where d.company_id = $1 and d.kind = 'purchase_order' and d.status <> 'cancelled' and d.date between $2 and $3
          and not exists (select 1 from voucher_item bi join voucher bv on bv.id = bi.voucher_id where bi.from_doc_id = d.id and bi.from_line_no = dl.line_no and bv.status = 'posted')   -- billed: the bill line counts instead
        union all select 'Purchase bill', v.number, v.date, v.party_ledger_id, vi.item_id::text, vi.qty * vi.factor, vi.rate / vi.factor from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id where v.company_id = $1 and vt.base_type = 'purchase' and v.status = 'posted' and v.date between $2 and $3)
      select b.doc, b.number, to_char(b.date,'YYYY-MM-DD') date, l.name supplier, i.name item, b.qty::float qty, round(b.rate, 2)::float rate, k.number contract, k.rate::float contract_rate, round((b.rate - k.rate) * b.qty, 2)::float extra
      from b join k on k.ledger_id = b.party and k.item_id = b.item_id and b.date between k.from_date and k.to_date join ledger l on l.id = b.party join item i on i.id = b.item_id::uuid where b.rate > k.rate + 0.005 order by extra desc`, [c, from, to])).rows;
    return { from, to, rows, extra: r2(rows.reduce((a: number, r: any) => a + r.extra, 0)) }; }));

  // ---------- SRC-03 vendor contracts ----------
  const vcontracts = async (c: string) => (await db.query(`select k.id, k.ledger_id, l.name supplier, k.title, k.kind, to_char(k.from_date,'YYYY-MM-DD') from_date, to_char(k.to_date,'YYYY-MM-DD') to_date, k.value::float value, k.notice_days, k.auto_renew, k.status, k.note, k.renewed_to
      from vendor_contract k join ledger l on l.id = k.ledger_id where k.company_id = $1 order by k.to_date`, [c])).rows.map((k: any) => { const left = days(todayIst(), k.to_date);
      return { ...k, days_left: left, notice_by: new Date(Date.parse(k.to_date) - k.notice_days * 864e5).toISOString().slice(0, 10),
        state: k.status !== 'active' ? k.status : left < 0 ? 'expired' : left <= k.notice_days ? 'notice' : left <= k.notice_days + 30 ? 'expiring' : 'active' }; });
  const cleanV = async (c: string, b: any) => { const s = await supplier(c, b.ledger_id); const title = str(b.title); if (!title) throw new Bad('Give what the contract is for');
    if (!isDate(b.from_date) || !isDate(b.to_date) || b.to_date < b.from_date) throw new Bad('Give the period of the contract');
    const kinds = ['supply', 'service', 'amc', 'lease', 'job_work', 'other']; const nd = b.notice_days === '' || b.notice_days == null ? 30 : Math.round(+b.notice_days); if (!(nd >= 0)) throw new Bad('Notice days must be 0 or more');
    return { s, title, kind: kinds.includes(b.kind) ? b.kind : 'supply', value: b.value === '' || b.value == null ? null : r2(+b.value), nd, auto: !!b.auto_renew, note: str(b.note) || null }; };
  app.get('/api/sourcing/vendor-contracts', h(async (req) => vcontracts(companyOf(req))));
  app.post('/api/sourcing/vendor-contracts', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {}; const x = await cleanV(c, b);
    const id = (await db.query(`insert into vendor_contract (company_id, ledger_id, title, kind, from_date, to_date, value, notice_days, auto_renew, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, x.s.id, x.title, x.kind, b.from_date, b.to_date, x.value, x.nd, x.auto, x.note])).rows[0].id;
    await audit(db, req, 'vendor_contract', id, 'insert', null, { supplier: x.s.name, title: x.title, to: b.to_date }); return { id }; }));
  app.put('/api/sourcing/vendor-contracts/:id', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {}; const x = await cleanV(c, b);
    const r = await db.query(`update vendor_contract set ledger_id=$3, title=$4, kind=$5, from_date=$6, to_date=$7, value=$8, notice_days=$9, auto_renew=$10, note=$11 where id = $1 and company_id = $2 and status = 'active'`,
      [req.params.id, c, x.s.id, x.title, x.kind, b.from_date, b.to_date, x.value, x.nd, x.auto, x.note]).catch(() => ({ rowCount: 0 })); if (!r.rowCount) throw new Bad('No active contract like that', 404);
    await audit(db, req, 'vendor_contract', req.params.id, 'update', null, { title: x.title, to: b.to_date }); return { ok: true }; }));
  // Renew: a new contract from the day after the old one ends; the old one is marked renewed. End: marked ended.
  app.post('/api/sourcing/vendor-contracts/:id/renew', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const k = (await vcontracts(c)).find((x: any) => x.id === req.params.id);
    if (!k || k.status !== 'active') throw new Bad('No active contract like that', 404); const from = new Date(Date.parse(k.to_date) + 864e5).toISOString().slice(0, 10);
    if (!isDate(req.body?.to_date) || req.body.to_date < from) throw new Bad('Give the new end date (after the present one)');
    const id = (await db.query(`insert into vendor_contract (company_id, ledger_id, title, kind, from_date, to_date, value, notice_days, auto_renew, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, k.ledger_id, k.title, k.kind, from, req.body.to_date, req.body?.value === '' || req.body?.value == null ? k.value : r2(+req.body.value), k.notice_days, k.auto_renew, str(req.body?.note) || k.note])).rows[0].id;
    await db.query(`update vendor_contract set status = 'renewed', renewed_to = $2 where id = $1`, [k.id, id]); await audit(db, req, 'vendor_contract', k.id, 'update', { status: 'active' }, { status: 'renewed', to: req.body.to_date }); return { id }; }));
  app.post('/api/sourcing/vendor-contracts/:id/end', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req);
    const r = await db.query(`update vendor_contract set status = 'ended', note = coalesce($3, note) where id = $1 and company_id = $2 and status = 'active'`, [req.params.id, c, str(req.body?.reason) || null]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No active contract like that', 404); await audit(db, req, 'vendor_contract', req.params.id, 'update', { status: 'active' }, { status: 'ended' }); return { ok: true }; }));
  app.get('/api/sourcing/summary', h(async (req) => { const c = companyOf(req); const [k, v] = await Promise.all([contracts(c), vcontracts(c)]);
    const r = (await db.query(`select count(*) filter (where status = 'open')::int open, count(*) filter (where status = 'open' and due_on < $2)::int past_due from rfq where company_id = $1`, [c, todayIst()])).rows[0];
    return { rfq_open: r.open, rfq_past_due: r.past_due, rate_expiring: k.filter((x: any) => x.state === 'expiring').length, contracts_notice: v.filter((x: any) => ['notice', 'expired'].includes(x.state)).length }; }));
}
