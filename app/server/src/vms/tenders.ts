// VMS-05 Tenders. A tender is a formal, sealed request for bids:
//  - single envelope (price only) or two-envelope (technical first, price opened only for those technically qualified);
//  - bidders are invited by name and/or as all approved suppliers of a category, and bid from their vendor portal login;
//  - nothing of a bid is shown to the buyer before the opening time, and opening needs one, two or three different people;
//  - EMD (bid security) is tracked: micro and small enterprises are exempt;
//  - questions and answers, and corrigenda (with a new closing time), reach every bidder alike;
//  - comparison uses the same landed and credit-adjusted cost as RFQs (sourcing.ts compare), and the award makes the PO.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { fileOf, vendorBlocked } from '../routes/vendors.ts';
import { vpSession } from '../routes/vendorportal.ts';
import { compare } from '../routes/sourcing.ts';
import { books } from './books.ts';

export const TENDER_OPEN = ['/api/vp/tenders', '/api/vp/tenders/:id', '/api/vp/tenders/:id/query', '/api/vp/tenders/:id/bid', '/api/vp/tenders/:id/withdraw', '/api/vp/tenders/:id/decline'];
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
/** 'YYYY-MM-DDTHH:MM' as Indian time (or a full ISO time) to a Date. */
export function istTime(v: any): Date | null {
  if (typeof v !== 'string') return null;
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})$/.exec(v.trim()); const d = m ? new Date(`${m[1]}T${m[2]}:${m[3]}:00+05:30`) : /Z|[+-]\d{2}:\d{2}$/.test(v) ? new Date(v) : null;
  return d && !isNaN(+d) ? d : null;
}
export const istText = (d: Date | string) => new Date(new Date(d).getTime() + 330 * 60000).toISOString().slice(0, 16).replace('T', ' ');
/** Micro and small enterprises are exempt from EMD (as in public procurement); others pay it when the tender asks for one. */
export const emdFor = (amount: number, msme: string | null | undefined) => !(amount > 0) ? 'none' : msme === 'micro' || msme === 'small' ? 'exempt' : 'due';
/** Receipt for a sealed bid: SHA-256 over the tender, the bidder, the time and both envelopes. */
export const bidHash = (tender: string, ledger: string, at: string, tech: any, commercial: any) => createHash('sha256').update(JSON.stringify([tender, ledger, at, tech, commercial])).digest('hex');
/** Where a tender stands now. */
export function stageOf(t: { status: string; bid_due: Date | string; opening_at: Date | string }, now = new Date()) {
  if (t.status !== 'published') return t.status;
  return now < new Date(t.bid_due) ? 'bidding' : now < new Date(t.opening_at) ? 'closed' : 'to_open';
}
const EMD_OK = ['none', 'exempt', 'received', 'adjusted'];

export function registerVmsTenders(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const nextNo = async (c: string) => 'TND/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from vms_tender where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
  const supplierOk = async (c: string, id: string) => { const l = isUuid(id) && (await db.query(`select l.id, l.name, l.msme_type from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and (g.code = 'sc' or l.party_type in ('supplier','both'))`, [id, c])).rows[0];
    if (!l) throw new Bad('Choose a supplier'); const b = await vendorBlocked(db, c, l.id); if (b) throw new Bad(`${l.name} is blocked: ${b.blocked_reason || 'see Vendors'}`); return l; };
  const addBidder = async (c: string, t: any, ledger: string) => { const l = await supplierOk(c, ledger);
    const r = await db.query(`insert into vms_tender_bidder (company_id, tender_id, ledger_id, emd_status) values ($1,$2,$3,$4) on conflict do nothing`, [c, t.id, l.id, emdFor(+t.emd_amount, l.msme_type)]); return r.rowCount; };

  const clean = async (c: string, b: any) => {
    const title = str(b.title, 200); if (!title) throw new Bad('Give the tender a title');
    const raw = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l?.item_id); if (!raw.length) throw new Bad('Add at least one item');
    const it = new Map((await db.query(`select id, name, uqc from item where company_id = $1 and id = any($2::uuid[])`, [c, raw.map((l: any) => isUuid(l.item_id) ? l.item_id : null).filter(Boolean)])).rows.map((r: any) => [r.id, r]));
    const lines = raw.map((l: any, i: number) => { const x: any = it.get(l.item_id); if (!x) throw new Bad(`Line ${i + 1}: choose an item`); const qty = Number(l.qty); if (!(qty > 0)) throw new Bad(`Line ${i + 1}: give the quantity`);
      return { item_id: x.id, item: x.name, qty, uqc: x.uqc, spec: str(l.spec, 500) || null }; });
    const kind = b.kind === 'single' ? 'single' : 'two_envelope';
    const criteria = (Array.isArray(b.criteria) ? b.criteria : []).map((x: any) => str(x, 300)).filter(Boolean).slice(0, 20);
    if (kind === 'two_envelope' && !criteria.length) throw new Bad('A two-envelope tender needs at least one technical criterion (for example: ISO 9001 certificate, 3 years in this line, test certificate with each lot)');
    const due = istTime(b.bid_due), open = istTime(b.opening_at) ?? due; if (!due) throw new Bad('Give the closing date and time for bids'); if (open! < due) throw new Bad('Bids cannot be opened before they close');
    const emd = Math.max(0, Number(b.emd_amount) || 0); const openers = Math.min(3, Math.max(1, Math.round(Number(b.openers) || 1)));
    return { title, scope: str(b.scope, 2000) || null, lines, kind, criteria, category: str(b.category, 60) || null, emd_amount: emd, terms: str(b.terms, 4000) || null, bid_due: due, opening_at: open!, openers };
  };
  const tOf = async (c: string, id: string) => { const t = isUuid(id) && (await db.query(`select t.*, a.name awarded_name, d.number order_no from vms_tender t left join ledger a on a.id = t.awarded_to left join trade_doc d on d.id = t.order_id where t.id = $1 and t.company_id = $2`, [id, c])).rows[0];
    if (!t) throw new Bad('No tender like that', 404); return t; };
  const pub = (t: any) => ({ id: t.id, number: t.number, title: t.title, scope: t.scope, lines: t.lines, kind: t.kind, criteria: t.criteria, category: t.category, emd_amount: +t.emd_amount, terms: t.terms,
    bid_due: istText(t.bid_due), opening_at: istText(t.opening_at), openers: t.openers, status: t.status, stage: stageOf(t), awarded_name: t.awarded_name ?? null, order_no: t.order_no ?? null, award_note: t.award_note, cancel_note: t.cancel_note });
  const qa = async (t: string, ledger?: string) => (await db.query(`select q.id, q.question, q.answer, to_char(q.asked_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') asked_at, to_char(q.answered_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') answered_at,
      coalesce(q.ledger_id = $2::uuid, false) mine, case when $2::uuid is null then l.name end asked_by from vms_tender_query q left join ledger l on l.id = q.ledger_id
    where q.tender_id = $1 and ($2::uuid is null or q.answer is not null or q.ledger_id = $2::uuid) order by q.asked_at`, [t, ledger ?? null])).rows;
  const notices = async (t: string) => (await db.query(`select text, to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, to_char(new_due at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') new_due from vms_tender_notice where tender_id = $1 order by created_at`, [t])).rows;

  /** The buyer's view: what each stage allows to be seen. */
  const view = async (c: string, id: string) => { const t = await tOf(c, id); const stage = stageOf(t);
    const techSeen = ['tech_open', 'opened', 'awarded'].includes(t.status) || (t.status === 'cancelled' && t.tech_open_by.length > 0);
    const comSeen = ['opened', 'awarded'].includes(t.status);
    const bs = (await db.query(`select b.id, b.ledger_id, l.name, l.msme_type, b.status, to_char(b.submitted_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') submitted_at, b.submitted_by, b.bid_hash, b.tech, b.file_name, b.commercial,
        b.tech_result, b.tech_note, b.emd_status, b.emd_ref, to_char(b.emd_on,'YYYY-MM-DD') emd_on from vms_tender_bidder b join ledger l on l.id = b.ledger_id where b.tender_id = $1 order by l.name`, [t.id])).rows;
    const inCompare = (b: any) => b.status === 'submitted' && (t.kind === 'single' || b.tech_result === 'qualified');
    const bidders = bs.map((b: any) => ({ ...b, tech: techSeen && b.status === 'submitted' ? b.tech : null, file_name: techSeen ? b.file_name : null, commercial: comSeen && inCompare(b) ? b.commercial : null }));
    const comparison = comSeen ? compare(t.lines, bs.filter(inCompare).map((b: any) => ({ id: b.id, name: b.name, quote: b.commercial }))) : null;
    return { ...pub(t), stage, tech_open_by: t.tech_open_by, com_open_by: t.com_open_by, bidders, comparison, queries: await qa(t.id), notices: await notices(t.id),
      counts: { invited: bs.length, submitted: bs.filter((b: any) => b.status === 'submitted').length } }; };

  // ---------- buyer ----------
  app.get('/api/vms/tenders', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select t.*, a.name awarded_name, d.number order_no, (select count(*)::int from vms_tender_bidder b where b.tender_id = t.id) invited,
        (select count(*)::int from vms_tender_bidder b where b.tender_id = t.id and b.status = 'submitted') submitted, (select count(*)::int from vms_tender_query q where q.tender_id = t.id and q.answer is null) open_queries
      from vms_tender t left join ledger a on a.id = t.awarded_to left join trade_doc d on d.id = t.order_id where t.company_id = $1 order by t.created_at desc limit 300`, [c])).rows;
    return rows.map(t => ({ ...pub(t), invited: t.invited, submitted: t.submitted, open_queries: t.open_queries })); }));
  app.get('/api/vms/tenders/:id', h(async (req) => view(companyOf(req), (req.params as any).id)));
  app.post('/api/vms/tenders', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {}; const x = await clean(c, b);
    for (let k = 0; k < 5; k++) { const number = await nextNo(c);
      try { const t = (await db.query(`insert into vms_tender (company_id, number, title, scope, lines, kind, criteria, category, emd_amount, terms, bid_due, opening_at, openers, created_by)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning *`, [c, number, x.title, x.scope, JSON.stringify(x.lines), x.kind, JSON.stringify(x.criteria), x.category, x.emd_amount, x.terms, x.bid_due, x.opening_at, x.openers, req.user?.id ?? null])).rows[0];
        for (const l of (Array.isArray(b.bidders) ? b.bidders : [])) await addBidder(c, t, l);
        await audit(db, req, 'vms_tender', t.id, 'insert', null, { number, title: x.title, kind: x.kind }); return { id: t.id, number }; }
      catch (e: any) { if (e.code !== '23505') throw e; } }
    throw new Bad('Could not number it, save again', 409); }));
  app.put('/api/vms/tenders/:id', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const t = await tOf(c, (req.params as any).id); if (t.status !== 'draft') throw new Bad('Only a draft can be changed: issue a corrigendum instead', 409);
    const x = await clean(c, req.body || {});
    await db.query(`update vms_tender set title=$2, scope=$3, lines=$4, kind=$5, criteria=$6, category=$7, emd_amount=$8, terms=$9, bid_due=$10, opening_at=$11, openers=$12 where id = $1`,
      [t.id, x.title, x.scope, JSON.stringify(x.lines), x.kind, JSON.stringify(x.criteria), x.category, x.emd_amount, x.terms, x.bid_due, x.opening_at, x.openers]);
    await db.query(`update vms_tender_bidder b set emd_status = case when $2::numeric > 0 then case when l.msme_type in ('micro','small') then 'exempt' else 'due' end else 'none' end from ledger l where l.id = b.ledger_id and b.tender_id = $1`, [t.id, x.emd_amount]);
    return { ok: true }; }));
  app.post('/api/vms/tenders/:id/bidders', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const t = await tOf(c, (req.params as any).id);
    if (!(t.status === 'draft' || stageOf(t) === 'bidding')) throw new Bad('Bidders can be added only before bids close', 409);
    if (!(await addBidder(c, t, (req.body as any)?.ledger_id))) throw new Bad('That supplier is already invited', 409); return { ok: true }; }));
  app.delete('/api/vms/tenders/:id/bidders/:bid', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const t = await tOf(c, (req.params as any).id); if (t.status !== 'draft') throw new Bad('Bidders can be taken off only while the tender is a draft', 409);
    await db.query(`delete from vms_tender_bidder where id::text = $1 and tender_id = $2`, [(req.params as any).bid, t.id]); return { ok: true }; }));
  app.post('/api/vms/tenders/:id/publish', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const t = await tOf(c, (req.params as any).id); if (t.status !== 'draft') throw new Bad(`${t.number} is already ${t.status}`, 409);
    if (new Date(t.bid_due) <= new Date(Date.now() + 60 * 60000)) throw new Bad('Give bidders at least an hour: move the closing time');
    let added = 0;
    if (t.category) for (const s of (await db.query(`select sc.ledger_id from supplier_category sc left join vendor_profile p on p.ledger_id = sc.ledger_id and p.company_id = sc.company_id
        where sc.company_id = $1 and sc.category = $2 and sc.approved and coalesce(p.status, 'active') <> 'blocked'`, [c, t.category])).rows) added += await addBidder(c, t, s.ledger_id).catch(() => 0) as number;
    const n = (await db.query(`select count(*)::int n from vms_tender_bidder where tender_id = $1`, [t.id])).rows[0].n; if (!n) throw new Bad('Invite at least one supplier, or choose a category with approved suppliers');
    await db.query(`update vms_tender set status = 'published', published_at = now() where id = $1`, [t.id]);
    await audit(db, req, 'vms_tender', t.id, 'update', { status: 'draft' }, { status: 'published', bidders: n }); return { bidders: n, from_category: added }; }));
  app.post('/api/vms/tenders/:id/notice', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const t = await tOf(c, (req.params as any).id); const b: any = req.body || {};
    if (t.status !== 'published') throw new Bad('A corrigendum can be issued only while the tender is out and not yet opened', 409);
    const text = str(b.text, 2000); if (!text) throw new Bad('Write the corrigendum');
    const due = b.bid_due ? istTime(b.bid_due) : null; if (b.bid_due && !due) throw new Bad('Give the new closing date and time');
    if (due && due <= new Date()) throw new Bad('The new closing time has to be in the future');
    let open = t.opening_at; if (due) { const shift = due.getTime() - new Date(t.bid_due).getTime(); open = new Date(new Date(t.opening_at).getTime() + shift); if (open < due) open = due;
      await db.query(`update vms_tender set bid_due = $2, opening_at = $3 where id = $1`, [t.id, due, open]); }
    await db.query(`insert into vms_tender_notice (company_id, tender_id, text, old_due, new_due, created_by) values ($1,$2,$3,$4,$5,$6)`, [c, t.id, text, due ? t.bid_due : null, due, req.user?.id ?? null]);
    await audit(db, req, 'vms_tender', t.id, 'update', due ? { bid_due: t.bid_due } : null, { corrigendum: text, bid_due: due }); return { bid_due: due ? istText(due) : istText(t.bid_due), opening_at: istText(open) }; }));
  app.post('/api/vms/tenders/:id/queries/:qid/answer', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const t = await tOf(c, (req.params as any).id);
    const a = str((req.body as any)?.answer, 2000); if (!a) throw new Bad('Write the answer');
    const r = await db.query(`update vms_tender_query set answer = $3, answered_at = now() where id::text = $1 and tender_id = $2`, [(req.params as any).qid, t.id, a]); if (!r.rowCount) throw new Bad('No question like that', 404); return { ok: true }; }));

  /** Opens the next envelope. Needs `openers` different people; the last of them opens it. */
  app.post('/api/vms/tenders/:id/open', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const t = await tOf(c, (req.params as any).id); const me = { user: req.user?.id ?? null, name: req.user?.name ?? '', at: istText(new Date()) };
    const which = t.status === 'published' ? (t.kind === 'two_envelope' ? 'tech' : 'com') : t.status === 'tech_open' ? 'com' : null;
    if (!which) throw new Bad(`${t.number} is ${t.status}: nothing to open`, 409);
    if (t.status === 'published' && new Date() < new Date(t.opening_at)) throw new Bad(`Bids can be opened from ${istText(t.opening_at)} only`, 409);
    if (which === 'com' && t.status === 'tech_open') { const left = (await db.query(`select count(*)::int n from vms_tender_bidder where tender_id = $1 and status = 'submitted' and tech_result is null`, [t.id])).rows[0].n;
      if (left) throw new Bad(`Evaluate the technical bid of every bidder first (${left} left)`, 409); }
    const col = which === 'tech' ? 'tech_open_by' : 'com_open_by'; const by: any[] = t[col];
    if (by.some(x => x.user === me.user)) throw new Bad(`You have already opened it: ${t.openers - by.length} more ${t.openers - by.length === 1 ? 'person' : 'people'} must open it too`, 409);
    const now = [...by, me]; const done = now.length >= t.openers;
    await db.query(`update vms_tender set ${col} = $2${done ? `, status = '${which === 'tech' ? 'tech_open' : 'opened'}'` : ''} where id = $1`, [t.id, JSON.stringify(now)]);
    await audit(db, req, 'vms_tender', t.id, 'update', null, { open: which, by: me.name, done });
    return { opened: done, envelope: which === 'tech' ? 'technical' : 'commercial', waiting_for: done ? 0 : t.openers - now.length }; }));
  app.post('/api/vms/tenders/:id/bidders/:bid/evaluate', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const t = await tOf(c, (req.params as any).id); const b: any = req.body || {};
    if (t.status !== 'tech_open') throw new Bad('Technical bids are evaluated after they are opened and before prices are opened', 409);
    const x = (await db.query(`select b.*, l.name from vms_tender_bidder b join ledger l on l.id = b.ledger_id where b.id::text = $1 and b.tender_id = $2`, [(req.params as any).bid, t.id])).rows[0]; if (!x || x.status !== 'submitted') throw new Bad('No bid like that', 404);
    const result = b.result === 'qualified' ? 'qualified' : b.result === 'disqualified' ? 'disqualified' : null; if (!result) throw new Bad('Qualified or disqualified?');
    const note = str(b.note, 1000); if (result === 'disqualified' && !note) throw new Bad('Give the reason for disqualifying: the bidder sees it');
    if (result === 'qualified' && !EMD_OK.includes(x.emd_status)) throw new Bad(`${x.name}'s EMD of ₹${+t.emd_amount} has not been received: mark it received first, or disqualify`);
    await db.query(`update vms_tender_bidder set tech_result = $2, tech_note = $3 where id = $1`, [x.id, result, note || null]);
    await audit(db, req, 'vms_tender_bidder', x.id, 'update', { tech_result: x.tech_result }, { tech_result: result, note }); return { ok: true }; }));
  app.post('/api/vms/tenders/:id/bidders/:bid/emd', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const t = await tOf(c, (req.params as any).id); const b: any = req.body || {};
    const x = (await db.query(`select * from vms_tender_bidder where id::text = $1 and tender_id = $2`, [(req.params as any).bid, t.id])).rows[0]; if (!x) throw new Bad('No bidder like that', 404);
    const st = ['received', 'refunded', 'forfeited', 'adjusted'].includes(b.status) ? b.status : null; if (!st) throw new Bad('Received, refunded, forfeited or adjusted?');
    if (x.emd_status === 'none' || x.emd_status === 'exempt') throw new Bad('No EMD is due from this bidder');
    if (st !== 'received' && x.emd_status !== 'received') throw new Bad('Mark the EMD received first');
    if (st === 'refunded' && t.status !== 'cancelled' && t.awarded_to === x.ledger_id) throw new Bad('The winner\'s EMD is kept until the order is done: mark it adjusted or refunded later');
    if (st === 'forfeited' && !str(b.ref, 200)) throw new Bad('Say why the EMD is forfeited (for example: withdrew after opening)');
    await db.query(`update vms_tender_bidder set emd_status = $2, emd_ref = $3, emd_on = $4 where id = $1`, [x.id, st, str(b.ref, 200) || x.emd_ref, isDate(b.date) ? b.date : todayIst()]);
    await audit(db, req, 'vms_tender_bidder', x.id, 'update', { emd_status: x.emd_status }, { emd_status: st, ref: b.ref }); return { ok: true }; }));
  app.get('/api/vms/tenders/:id/bidders/:bid/file', h(async (req, reply) => { const c = companyOf(req); const t = await tOf(c, (req.params as any).id);
    if (!['tech_open', 'opened', 'awarded'].includes(t.status)) throw new Bad('Bids are sealed until opened', 403);
    const r = (await db.query(`select file_name, file_mime, file_data from vms_tender_bidder where id::text = $1 and tender_id = $2`, [(req.params as any).bid, t.id])).rows[0]; if (!r?.file_data) throw new Bad('No file with this bid', 404);
    reply.header('content-type', r.file_mime).header('content-disposition', `inline; filename="${String(r.file_name).replace(/"/g, '')}"`).header('x-content-type-options', 'nosniff').header('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"); return reply.send(r.file_data); }));
  app.post('/api/vms/tenders/:id/award', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const v = await view(c, (req.params as any).id); const b: any = req.body || {};
    if (v.status !== 'opened') throw new Bad(v.status === 'awarded' ? `Already awarded to ${v.awarded_name}` : 'Open the price bids first', 409);
    const w = v.bidders.find((x: any) => x.id === b.bidder_id || x.ledger_id === b.ledger_id); const row = w && v.comparison!.rows.find((r: any) => r.id === w.id);
    if (!w || !row || !row.quoted) throw new Bad('Choose a bidder whose price bid was opened');
    if (!row.complete) throw new Bad(`${w.name} did not quote every line`);
    await supplierOk(c, w.ledger_id); const note = str(b.note, 1000);
    if (v.comparison!.best !== w.id && !note) throw new Bad('This is not the L1 (lowest) bid: give the reason for choosing it');
    if (!EMD_OK.includes(w.emd_status)) throw new Bad(`${w.name}'s EMD has not been received`);
    const date = isDate(b.date) ? b.date : todayIst(); const q = w.commercial;
    if (q.valid_until && date > q.valid_until) throw new Bad(`${w.name}'s bid was valid till ${q.valid_until.split('-').reverse().join('-')}`);
    const lead = Math.max(0, ...q.lines.map((l: any) => +l.lead_days || 0));
    const po = await B.createPurchaseOrder(req, { date, party_id: w.ledger_id, due_date: lead ? new Date(Date.parse(date) + lead * 864e5).toISOString().slice(0, 10) : undefined,
      narration: `Tender ${v.number} ${v.title}${q.freight ? `; freight ₹${q.freight}` : ''}${q.payment_days ? `; credit ${q.payment_days} days` : ''}`.slice(0, 300),
      lines: v.lines.map((l: any, i: number) => ({ item_id: l.item_id, qty: l.qty, rate: q.lines[i].rate })) });
    await db.query(`update vms_tender set status = 'awarded', awarded_to = $2, order_id = $3, award_note = $4 where id = $1`, [v.id, w.ledger_id, po.id, note || null]);
    await audit(db, req, 'vms_tender', v.id, 'update', { status: 'opened' }, { status: 'awarded', to: w.name, rank: row.rank, effective: row.effective, order: po.number });
    return { order_id: po.id, order: po.number, refund_emd: v.bidders.filter((x: any) => x.id !== w.id && x.emd_status === 'received').map((x: any) => x.name) }; }));
  app.post('/api/vms/tenders/:id/cancel', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const t = await tOf(c, (req.params as any).id);
    if (['awarded', 'cancelled'].includes(t.status)) throw new Bad(`${t.number} is ${t.status}`, 409); const note = str((req.body as any)?.note, 500); if (!note) throw new Bad('Give the reason: bidders see it');
    await db.query(`update vms_tender set status = 'cancelled', cancel_note = $2 where id = $1`, [t.id, note]); await audit(db, req, 'vms_tender', t.id, 'update', { status: t.status }, { status: 'cancelled', note }); return { ok: true }; }));

  // ---------- supplier (vendor portal login) ----------
  const mine = async (req: FastifyRequest) => { const v = await vpSession(req); const id = (req.params as any).id;
    const t = isUuid(id) && (await db.query(`select t.*, b.id bid_id, b.status bid_status, b.tech, b.commercial, b.bid_hash, b.submitted_at, b.tech_result, b.tech_note, b.emd_status, b.emd_ref, b.file_name, a.name awarded_name
      from vms_tender t join vms_tender_bidder b on b.tender_id = t.id and b.ledger_id = $2 left join ledger a on a.id = t.awarded_to where t.id = $1 and t.company_id = $3 and t.status <> 'draft'`, [id, v.ledger_id, v.company_id])).rows[0];
    if (!t) throw new Bad('No tender like that for you', 404); return { v, t }; };
  const result = (t: any, ledger: string) => t.status === 'awarded' ? (t.awarded_to === ledger ? 'awarded' : 'not_awarded') : t.status === 'cancelled' ? 'cancelled' : t.tech_result === 'disqualified' ? 'disqualified' : null;
  app.get('/api/vp/tenders', h(async (req) => { const v = await vpSession(req);
    return (await db.query(`select t.*, b.status bid_status, b.submitted_at, b.tech_result from vms_tender t join vms_tender_bidder b on b.tender_id = t.id and b.ledger_id = $1 where t.company_id = $2 and t.status <> 'draft' order by t.bid_due desc limit 100`, [v.ledger_id, v.company_id])).rows
      .map(t => ({ id: t.id, number: t.number, title: t.title, kind: t.kind, bid_due: istText(t.bid_due), stage: stageOf(t), bid_status: t.bid_status, submitted_at: t.submitted_at ? istText(t.submitted_at) : null, result: result(t, v.ledger_id) })); }));
  app.get('/api/vp/tenders/:id', h(async (req) => { const { v, t } = await mine(req);
    return { ...pub({ ...t, awarded_name: null, order_no: null, award_note: null }), bid: { status: t.bid_status, tech: t.tech, commercial: t.commercial, bid_hash: t.bid_hash, submitted_at: t.submitted_at ? istText(t.submitted_at) : null, file_name: t.file_name,
      tech_result: t.tech_result, tech_note: t.tech_result === 'disqualified' ? t.tech_note : null, emd_status: t.emd_status, emd_ref: t.emd_ref }, result: result(t, v.ledger_id), queries: await qa(t.id, v.ledger_id), notices: await notices(t.id) }; }));
  app.post('/api/vp/tenders/:id/query', h(async (req) => { const { v, t } = await mine(req); if (stageOf(t) !== 'bidding') throw new Bad('Questions can be asked only until bids close', 409);
    const q = str((req.body as any)?.question, 1000); if (!q) throw new Bad('Write your question');
    await db.query(`insert into vms_tender_query (company_id, tender_id, ledger_id, question) values ($1,$2,$3,$4)`, [v.company_id, t.id, v.ledger_id, q]); return { ok: true }; }));
  app.post('/api/vp/tenders/:id/bid', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => { const { v, t } = await mine(req); const b: any = req.body || {};
    if (stageOf(t) !== 'bidding') throw new Bad(t.status === 'published' ? 'Bids closed at ' + istText(t.bid_due) : `This tender is ${t.status}`, 409);
    if (await vendorBlocked(db, v.company_id, v.ledger_id)) throw new Bad('Your firm cannot bid just now: please contact the buyer');
    const answers = t.kind === 'two_envelope' ? t.criteria.map((_: any, i: number) => str(b.tech?.answers?.[i], 1000)) : [];
    if (answers.some((a: string) => !a)) throw new Bad('Answer every technical point');
    const tech = t.kind === 'two_envelope' ? { answers, note: str(b.tech?.note, 2000) || null } : null;
    const cl = Array.isArray(b.commercial?.lines) ? b.commercial.lines : [];
    const lines = t.lines.map((l: any, i: number) => { const r = Number(cl[i]?.rate); if (!(r > 0)) throw new Bad(`Give your rate for line ${i + 1} (${l.item})`); return { rate: Math.round(r * 10000) / 10000, lead_days: Math.max(0, Math.round(Number(cl[i]?.lead_days) || 0)) }; });
    const valid = isDate(b.commercial?.valid_until) ? b.commercial.valid_until : null; if (!valid || valid < todayIst()) throw new Bad('Give the date your price is valid till');
    const commercial = { lines, freight: Math.max(0, Number(b.commercial?.freight) || 0), other: Math.max(0, Number(b.commercial?.other) || 0), payment_days: Math.max(0, Math.round(Number(b.commercial?.payment_days) || 0)), valid_until: valid, note: str(b.commercial?.note, 1000) || null };
    if (t.emd_status === 'due' && !str(b.emd_ref, 200)) throw new Bad(`Pay the EMD of ₹${+t.emd_amount} and give its UTR or DD number`);
    const file = b.file ? fileOf(b) : null; const at = new Date().toISOString(); const hsh = bidHash(t.id, v.ledger_id, at, tech, commercial);
    await db.query(`update vms_tender_bidder set status = 'submitted', tech = $2, commercial = $3, bid_hash = $4, submitted_at = $5, submitted_by = $6, emd_ref = coalesce($7, emd_ref)${file ? ', file_name = $8, file_mime = $9, file_data = $10' : ''} where id = $1`,
      [t.bid_id, JSON.stringify(tech), JSON.stringify(commercial), hsh, at, v.email, str(b.emd_ref, 200) || null, ...(file ? [file.name, file.mime, file.buf] : [])]);
    await db.query(`insert into audit_log (company_id, entity, entity_id, action, after) values ($1,'vms_tender_bidder',$2,'update',$3)`, [v.company_id, t.bid_id, JSON.stringify({ tender: t.number, submitted_by: v.email, bid_hash: hsh })]);
    return { bid_hash: hsh, submitted_at: istText(at), replaced: t.bid_status === 'submitted' }; }));
  app.post('/api/vp/tenders/:id/withdraw', h(async (req) => { const { t } = await mine(req); if (stageOf(t) !== 'bidding' || t.bid_status !== 'submitted') throw new Bad('A bid can be withdrawn only before bids close', 409);
    await db.query(`update vms_tender_bidder set status = 'withdrawn', commercial = null, tech = null, file_data = null, file_name = null, file_mime = null where id = $1`, [t.bid_id]); return { ok: true }; }));
  app.post('/api/vp/tenders/:id/decline', h(async (req) => { const { t } = await mine(req); if (stageOf(t) !== 'bidding' || t.bid_status === 'submitted') throw new Bad('Withdraw your bid first, or bids have closed', 409);
    await db.query(`update vms_tender_bidder set status = 'declined' where id = $1`, [t.bid_id]); return { ok: true }; }));
}
