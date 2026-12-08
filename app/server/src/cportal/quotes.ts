// CPT-04 Quotations and orders. The customer sees quotations sent to them, accepts one with their typed name (as signature) and
// PO number, declines it or asks for changes with a reason; staff turn an accepted quotation into a sales order in one click
// (CPQ1). Sales orders show what was ordered, delivered or invoiced and what is still to come. "Order again" sends a reorder
// request from an earlier order; staff answer it with a quotation (rates from that order) or decline it.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { load as loadDoc } from '../routes/orders.ts';
import { cpOf, cpLog, cpSettings, isUuid, nextNo } from './core.ts';
import { cpBooks } from './books.ts';

const ANSWER: Record<string, string> = { accepted: 'Accepted', declined: 'Declined', changes: 'Changes asked' };

export function registerCpQuotes(app: FastifyInstance, db: pg.Pool) {
  const B = cpBooks(app, db);
  const view = (d: any) => ({ id: d.id, number: d.number, date: d.date, valid_till: d.due_date, ref_no: d.ref_no, total: d.doc?.totals?.total ?? 0, taxable: d.doc?.totals?.taxable ?? null, terms: d.doc?.terms ?? null, state: d.state,
    lines: d.lines.map((l: any) => ({ line_no: l.line_no, item_id: l.item_id, item: l.item, hsn: l.hsn, description: l.description, qty: l.qty, uqc: l.uqc, rate: l.rate, discount_pct: l.discount_pct, taxable: l.taxable, gst_rate: l.gst_rate, tax: l.tax, done: l.done, left: l.left })),
    made: d.made });
  const docsOf = async (v: any, kind: string) => { const ids = (await db.query(`select id from trade_doc where company_id = $1 and party_ledger_id = $2 and kind = $3 and approval = 'approved' and status <> 'cancelled' and date >= current_date - 400 order by date desc, number desc limit 100`,
    [v.company_id, v.ledger_id, kind])).rows; const out = []; for (const r of ids) out.push(view(await loadDoc(db, v.company_id, r.id))); return out; };

  app.get('/api/cp/quotes', h(async (req) => { const v = await cpOf(req); const s = await cpSettings(db, v.company_id); if (!s.show_quotes) return [];
    const replies = new Map((await db.query(`select r.doc_id, r.status, r.signed_name, r.po_number, r.note, to_char(r.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, o.number order_no from cp_quote_reply r left join trade_doc o on o.id = r.order_id where r.company_id = $1`, [v.company_id])).rows.map((r: any) => [r.doc_id, r]));
    const T = todayIst();
    return (await docsOf(v, 'quotation')).map(q => { const r = replies.get(q.id);
      const ordered = q.made.some((m: any) => m.kind === 'sales_order');
      const answer = r ? r.status : ordered ? 'accepted' : q.valid_till && q.valid_till < T ? 'expired' : q.state === 'Open' ? 'awaiting' : 'closed';
      return { ...q, answer, answer_name: ANSWER[answer] ?? (answer === 'awaiting' ? 'Waiting for you' : answer === 'expired' ? 'Expired' : 'Closed'), reply: r ?? null,
        can_answer: q.state === 'Open' && !ordered && !(q.valid_till && q.valid_till < T) && (!r || r.status === 'changes') }; }); }));

  app.post('/api/cp/quotes/:id/reply', h(async (req) => { const v = await cpOf(req); const s = await cpSettings(db, v.company_id); if (!s.show_quotes) throw new Bad('Quotations are not shown here', 404);
    const b: any = req.body || {}; const status = ['accepted', 'declined', 'changes'].includes(b.status) ? b.status : null; if (!status) throw new Bad('Accept, decline or ask for changes');
    const d = isUuid(req.params.id) ? (await db.query(`select id, number, to_char(due_date,'YYYY-MM-DD') due_date, status, approval from trade_doc where id = $1 and company_id = $2 and party_ledger_id = $3 and kind = 'quotation'`, [req.params.id, v.company_id, v.ledger_id])).rows[0] : null;
    if (!d) throw new Bad('No such quotation', 404); if (d.status !== 'open' || d.approval !== 'approved') throw new Bad('This quotation is closed', 409);
    if (d.due_date && d.due_date < todayIst()) throw new Bad(`This quotation was valid till ${d.due_date}. Ask us for a fresh one.`, 409);
    const had = (await db.query(`select status from cp_quote_reply where doc_id = $1`, [d.id])).rows[0]; if (had && had.status !== 'changes') throw new Bad('You have already answered this quotation', 409);
    const name = str(b.signed_name, 100), po = str(b.po_number, 40) || null, note = str(b.note, 1000) || null;
    if (status === 'accepted' && name.length < 3) throw new Bad('Type your full name to accept (it is your signature)');
    if (status !== 'accepted' && !note) throw new Bad(status === 'declined' ? 'Tell us why, so we can do better' : 'Tell us what to change');
    await db.query(`insert into cp_quote_reply (doc_id, company_id, status, signed_name, po_number, note, login_id) values ($1,$2,$3,$4,$5,$6,$7)
      on conflict (doc_id) do update set status = excluded.status, signed_name = excluded.signed_name, po_number = excluded.po_number, note = excluded.note, login_id = excluded.login_id, at = now(), seen_by = null, seen_at = null`,
      [d.id, v.company_id, status, name || null, po, note, v.login_id]);
    await cpLog(v, 'quote_' + status, d.number);
    return { ok: true, message: status === 'accepted' ? `Thank you. ${d.number} is accepted; we will confirm your order.` : status === 'declined' ? 'Thank you for telling us.' : 'We will send you a revised quotation.' }; }));

  app.get('/api/cp/orders', h(async (req) => { const v = await cpOf(req); const s = await cpSettings(db, v.company_id); if (!s.show_orders) return [];
    return (await docsOf(v, 'sales_order')).map(o => ({ ...o, ordered: o.lines.reduce((a: number, l: any) => a + l.qty, 0), pending: o.lines.reduce((a: number, l: any) => a + Math.max(0, l.left), 0) })); }));

  // Reorder requests
  app.get('/api/cp/reorders', h(async (req) => { const v = await cpOf(req);
    return (await db.query(`select r.id, r.number, r.lines, r.note, r.status, r.reply, f.number from_no, q.number quote_no, to_char(r.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') asked_on
      from cp_reorder r left join trade_doc f on f.id = r.from_doc_id left join trade_doc q on q.id = r.quote_id where r.company_id = $1 and r.ledger_id = $2 order by r.created_at desc limit 50`, [v.company_id, v.ledger_id])).rows; }));
  app.post('/api/cp/reorders', h(async (req) => { const v = await cpOf(req); const b: any = req.body || {};
    const from = isUuid(b.from_doc_id) ? (await db.query(`select id from trade_doc where id = $1 and company_id = $2 and party_ledger_id = $3 and kind in ('sales_order','quotation')`, [b.from_doc_id, v.company_id, v.ledger_id])).rows[0] : null;
    if (!from) throw new Bad('Choose the earlier order to repeat');
    const src = await loadDoc(db, v.company_id, from.id); const want = new Map<number, number>();
    for (const l of Array.isArray(b.lines) ? b.lines : []) { const q = Math.round(Number(l?.qty) * 1000) / 1000; if (q > 0 && q <= 1e7) want.set(Number(l.line_no), q); }
    const lines = src.lines.filter((l: any) => want.has(l.line_no)).map((l: any) => ({ line_no: l.line_no, item_id: l.item_id, item: l.item, qty: want.get(l.line_no), uqc: l.uqc, rate: l.rate, discount_pct: l.discount_pct }));
    if (!lines.length) throw new Bad('Enter the quantity of at least one item');
    if ((await db.query(`select count(*)::int n from cp_reorder where ledger_id = $1 and status = 'new'`, [v.ledger_id])).rows[0].n >= 10) throw new Bad('You have 10 requests waiting; we will answer them first', 429);
    for (let k = 0; k < 5; k++) { const number = await nextNo(db, v.company_id, 'cp_reorder', 'ROR');
      try { const r = (await db.query(`insert into cp_reorder (company_id, ledger_id, login_id, number, from_doc_id, lines, note) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
        [v.company_id, v.ledger_id, v.login_id, number, from.id, JSON.stringify(lines), str(b.note, 500) || null])).rows[0];
        await cpLog(v, 'reorder', number); return { id: r.id, number, message: `Request ${number} sent. We will send you a quotation.` }; } catch (e: any) { if (e.code !== '23505') throw e; } }
    throw new Bad('Could not number the request', 409); }));
  app.post('/api/cp/reorders/:id/withdraw', h(async (req) => { const v = await cpOf(req);
    const r = await db.query(`update cp_reorder set status = 'withdrawn' where id = $1 and ledger_id = $2 and status = 'new'`, [isUuid(req.params.id) ? req.params.id : null, v.ledger_id]); if (!r.rowCount) throw new Bad('Nothing to withdraw', 409); return { ok: true }; }));

  // ---------- staff: quote answers and reorder requests (CPQ1) ----------
  app.get('/api/cportal/quotes', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select r.doc_id, d.number, to_char(d.date,'YYYY-MM-DD') date, l.name customer, (d.doc #>> '{totals,total}')::float total, r.status, r.signed_name, r.po_number, r.note,
        to_char(r.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, o.number order_no, r.order_id, r.seen_at is not null seen, v.name person, v.email
      from cp_quote_reply r join trade_doc d on d.id = r.doc_id join ledger l on l.id = d.party_ledger_id left join trade_doc o on o.id = r.order_id left join cp_login v on v.id = r.login_id
      where r.company_id = $1 order by (r.status = 'accepted' and r.order_id is null) desc, r.at desc limit 300`, [c])).rows; }));
  app.post('/api/cportal/quotes/:id/seen', h(async (req) => { const c = companyOf(req);
    await db.query(`update cp_quote_reply set seen_by = $3, seen_at = now() where doc_id = $1 and company_id = $2`, [isUuid(req.params.id) ? req.params.id : null, c, req.user.id]); return { ok: true }; }));
  app.post('/api/cportal/quotes/:id/order', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const r = isUuid(req.params.id) ? (await db.query(`select * from cp_quote_reply where doc_id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null;
    if (!r) throw new Bad('No answer on that quotation', 404); if (r.status !== 'accepted') throw new Bad('Only an accepted quotation becomes an order', 409); if (r.order_id) throw new Bad('The order is already made', 409);
    const d = await loadDoc(db, c, r.doc_id);
    const o = await B.orderFromQuote(B.asReq(req), { id: d.id, party: d.party_ledger_id, date: todayIst(), po: r.po_number, lines: d.lines });
    await db.query(`update cp_quote_reply set order_id = $2, seen_by = coalesce(seen_by, $3), seen_at = coalesce(seen_at, now()) where doc_id = $1`, [r.doc_id, o.id, req.user.id]);
    await db.query(`insert into cp_event (company_id, ledger_id, what, ref) values ($1,$2,'order_made',$3)`, [c, d.party_ledger_id, `${d.number} → ${o.number}`]);
    await audit(db, req, 'cp_quote_reply', r.doc_id, 'update', { order: null }, { order: o.number }); return o; }));
  app.get('/api/cportal/reorders', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select r.id, r.number, l.name customer, r.lines, r.note, r.status, r.reply, f.number from_no, q.number quote_no, to_char(r.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') asked_at
      from cp_reorder r join ledger l on l.id = r.ledger_id left join trade_doc f on f.id = r.from_doc_id left join trade_doc q on q.id = r.quote_id where r.company_id = $1 order by (r.status = 'new') desc, r.created_at desc limit 300`, [c])).rows; }));
  app.post('/api/cportal/reorders/:id/:act', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const r = isUuid(req.params.id) ? (await db.query(`select * from cp_reorder where id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null; if (!r) throw new Bad('No such request', 404);
    if (r.status !== 'new') throw new Bad(`This request is ${r.status}`, 409);
    if (req.params.act === 'decline') { const why = str(req.body?.reply, 300); if (!why) throw new Bad('Say why');
      await db.query(`update cp_reorder set status = 'declined', reply = $2 where id = $1`, [r.id, why]); await audit(db, req, 'cp_reorder', r.id, 'update', { status: 'new' }, { status: 'declined' }); return { ok: true }; }
    if (req.params.act === 'quote') { const today = todayIst(); const valid = new Date(Date.parse(today) + 15 * 864e5).toISOString().slice(0, 10);
      const q = await B.quotation(B.asReq(req), { date: today, party_id: r.ledger_id, due_date: valid, narration: `Against reorder request ${r.number}`, lines: (r.lines as any[]).map(l => ({ item_id: l.item_id, qty: l.qty, uqc: l.uqc, rate: l.rate, discount_pct: l.discount_pct })) });
      await db.query(`update cp_reorder set status = 'quoted', quote_id = $2, reply = $3 where id = $1`, [r.id, q.id, `Quotation ${q.number} sent`]);
      await audit(db, req, 'cp_reorder', r.id, 'update', { status: 'new' }, { status: 'quoted', quote: q.number }); return q; }
    throw new Bad('Unknown action', 404); }));
}
