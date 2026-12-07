// VPT-01..04 Vendor portal with its own sign-in.
// VPT-01 Supplier logins: the buyer invites a supplier's staff (one-time link to set a password); they sign in with e-mail and
//   password and see only their own account; a supplier admin can add their own colleagues. Separate from the business's users.
// VPT-02 Orders and dispatch: accept or decline each purchase order with a promised date; send dispatch notices (ASN: invoice,
//   vehicle, LR, e-way bill, quantities) that cannot exceed what is still to come; the buyer receives an ASN into a goods receipt.
// VPT-03 Bills and payments: invoices sent and their status, bills booked with TDS, paid and pending, the due date (45-day
//   MSME rule for micro and small suppliers), payments with remittance advice (bills settled, UTR), statement of account,
//   and balance confirmations asked by the buyer, confirmed or disputed by the supplier.
// VPT-04 Queries and changes: the supplier raises queries the buyer answers; bank, contact and MSME changes wait for the buyer's
//   approval (a bank change needs a cancelled cheque) before they touch the books.
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';
import { hashPassword, verifyPassword, passwordProblem } from '../auth.ts';
import { pendingBills } from './vouchers.ts';
import { pendingLines } from './orders.ts';
import { fileOf } from './vendors.ts';

type Db = pg.Pool | pg.PoolClient;
export const VCOOKIE = 'nm_vsid';
/** The signed-in supplier of a vendor-portal request (set when the portal routes register), for other vendor features (server/src/vms/). */
export let vpSession: (req: FastifyRequest) => Promise<{ login_id: string; company_id: string; ledger_id: string; name: string; email: string; is_admin: boolean; company: string; supplier: string }> = async () => { throw new Bad('Vendor portal not ready', 503); };
export const VP_OPEN = ['/api/vp/login', '/api/vp/logout', '/api/vp/me', '/api/vp/invite/:token', '/api/vp/home', '/api/vp/orders', '/api/vp/orders/:id/ack', '/api/vp/asn', '/api/vp/asn/:id/cancel',
  '/api/vp/bills', '/api/vp/payments', '/api/vp/statement', '/api/vp/queries', '/api/vp/queries/:id/reply', '/api/vp/changes', '/api/vp/confirmations', '/api/vp/confirmations/:id', '/api/vp/users', '/api/vp/users/:id'];
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const HOURS = 12, IDLE_MIN = 60, LOCK_AFTER = 5;

/** MSMED Act s.15 (and s.43B(h) of the old Income-tax Act / its 2025 successor): a micro or small supplier is paid within the
 *  agreed days, never more than 45; with no agreement, within 15 days. Others: the agreed credit days, if any. */
export function dueOn(billDate: string, creditDays: number | null, msme: string | null) {
  if (msme === 'micro' || msme === 'small') return addDays(billDate, Math.min(creditDays ?? 15, 45));
  return creditDays != null ? addDays(billDate, creditDays) : null;
}
/** What is left to dispatch on a PO line: ordered - received - on dispatch notices still in transit. */
export const leftToShip = (ordered: number, received: number, inTransit: number) => r3(Math.max(0, ordered - received - inTransit));

export function registerVendorPortal(app: FastifyInstance, db: pg.Pool) {
  const cookieOpts = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' };
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  const nextNo = async (c: string, table: string, pre: string) => `${pre}/${String(+(await db.query(`select coalesce(max((regexp_match(number, '(\\d+)$'))[1]::int), 0) n from ${table} where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0')}`;
  const numbered = async (c: string, table: string, pre: string, ins: (n: string) => Promise<any>) => { for (let k = 0; k < 5; k++) { const n = await nextNo(c, table, pre); try { return { number: n, row: await ins(n) }; } catch (e: any) { if (e.code !== '23505') throw e; } } throw new Bad('Could not number it', 409); };
  const log = (c: string, entity: string, id: string, action: string, after: any) => db.query(`insert into audit_log (tenant_id, company_id, user_id, entity, entity_id, action, before, after) select tenant_id, id, null, $2, $3, $4, null, $5 from company where id = $1`,
    [c, entity, id, action, JSON.stringify(after)]);

  // ---------------- VPT-01 sign-in ----------------
  type V = { login_id: string; company_id: string; ledger_id: string; name: string; email: string; is_admin: boolean; company: string; supplier: string; msme: string | null; credit_days: number | null; ob: number; bill_wise: boolean };
  const vendorOf = async (req: FastifyRequest): Promise<V> => { const tok = (req as any).cookies?.[VCOOKIE]; if (!tok) throw new Bad('Please sign in', 401);
    const r = (await db.query(`update vendor_session s set last_seen_at = now() from vendor_login v join company c on c.id = v.company_id join ledger l on l.id = v.ledger_id
      where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now() and s.last_seen_at > now() - make_interval(mins => $2) and v.id = s.login_id and v.status = 'active'
      returning v.id login_id, v.company_id, v.ledger_id, v.name, v.email, v.is_admin, c.name company, l.name supplier, l.msme_type msme, l.credit_days, l.opening_balance::float ob, l.is_bill_wise bill_wise`, [sha(tok), IDLE_MIN])).rows[0];
    if (!r) throw new Bad('Your sign-in has ended. Please sign in again.', 401); return r; };
  vpSession = vendorOf;
  const loginsOf = async (email: string) => (await db.query(`select v.id, v.company_id, c.name company, l.name supplier, v.password_hash, v.failed, v.locked_until > now() locked from vendor_login v join company c on c.id = v.company_id join ledger l on l.id = v.ledger_id
    where lower(v.email) = $1 and v.status = 'active' and v.password_hash is not null order by c.name`, [email])).rows;
  app.post('/api/vp/login', async (req: any, reply: FastifyReply) => { const b: any = req.body || {}; const email = str(b.email, 200).toLowerCase(), pw = String(b.password || '');
    const rows = (await loginsOf(email)).filter((x: any) => !b.company_id || x.company_id === b.company_id);
    if (!rows.length) return reply.code(401).send({ error: 'E-mail or password is wrong' });
    if (rows.every((x: any) => x.locked)) return reply.code(423).send({ error: 'Too many wrong tries. Try again in 15 minutes.' });
    const ok: any[] = []; for (const x of rows) { if (x.locked) continue; if (await verifyPassword(pw, x.password_hash)) ok.push(x);
      else await db.query(`update vendor_login set failed = failed + 1, locked_until = case when failed + 1 >= $2 then now() + interval '15 minutes' end where id = $1`, [x.id, LOCK_AFTER]); }
    if (!ok.length) return reply.code(401).send({ error: 'E-mail or password is wrong' });
    if (ok.length > 1) return { choose: ok.map(x => ({ company_id: x.company_id, company: x.company, supplier: x.supplier })) };
    const x = ok[0]; const tok = randomBytes(32).toString('base64url');
    await db.query(`update vendor_login set failed = 0, locked_until = null, last_login_at = now() where id = $1`, [x.id]);
    await db.query(`insert into vendor_session (token_hash, login_id, expires_at) values ($1,$2, now() + make_interval(hours => $3))`, [sha(tok), x.id, HOURS]);
    reply.setCookie(VCOOKIE, tok, { ...cookieOpts, maxAge: HOURS * 3600 }); return { ok: true, company: x.company, supplier: x.supplier }; });
  app.post('/api/vp/logout', async (req: any, reply: FastifyReply) => { const tok = req.cookies?.[VCOOKIE]; if (tok) await db.query('update vendor_session set revoked_at = now() where token_hash = $1', [sha(tok)]);
    reply.clearCookie(VCOOKIE, { path: '/' }); return { ok: true }; });
  app.get('/api/vp/me', h(async (req) => { const v = await vendorOf(req); return { name: v.name, email: v.email, is_admin: v.is_admin, company: v.company, supplier: v.supplier }; }));
  const inviteOf = async (token: string) => { if (!/^[A-Za-z0-9_-]{30,50}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const r = (await db.query(`select v.id, v.name, v.email, v.company_id, c.name company, l.name supplier, v.invite_expires < now() expired from vendor_login v join company c on c.id = v.company_id join ledger l on l.id = v.ledger_id where v.invite_hash = $1 and v.status = 'active'`, [sha(token)])).rows[0];
    if (!r) throw new Bad('This link is not valid or has been used. Ask for a new one.', 404); if (r.expired) throw new Bad('This link has expired. Ask for a new one.', 410); return r; };
  app.get('/api/vp/invite/:token', h(async (req) => { const r = await inviteOf(req.params.token); return { name: r.name, email: r.email, company: r.company, supplier: r.supplier }; }));
  app.post('/api/vp/invite/:token', h(async (req) => { const r = await inviteOf(req.params.token); const pw = String(req.body?.password || '');
    const bad = passwordProblem(pw, 10); if (bad) throw new Bad(bad);
    await db.query(`update vendor_login set password_hash = $2, invite_hash = null, invite_expires = null, failed = 0, locked_until = null where id = $1`, [r.id, await hashPassword(pw)]);
    await db.query(`update vendor_session set revoked_at = now() where login_id = $1 and revoked_at is null`, [r.id]);   // BUG-80: a new password ends every old sign-in
    await log(r.company_id, 'vendor_login', r.id, 'update', { password: 'set from invitation' }); return { ok: true, email: r.email }; }));
  const invite = async (id: string) => { const tok = randomBytes(24).toString('base64url');
    await db.query(`update vendor_login set invite_hash = $2, invite_expires = now() + interval '7 days' where id = $1`, [id, sha(tok)]); return { invite_path: `#/vendor-invite/${tok}`, invite_token: tok }; };
  const addLogin = async (c: string, ledger: string, b: any, by: string | null) => { const email = str(b.email, 200).toLowerCase(), name = str(b.name, 100);
    if (!EMAIL.test(email)) throw new Bad('Enter a valid e-mail'); if (!name) throw new Bad('Enter the person\'s name');
    const r = (await db.query(`insert into vendor_login (company_id, ledger_id, email, name, is_admin, created_by) values ($1,$2,$3,$4,$5,$6) returning id`, [c, ledger, email, name, !!b.is_admin, by])
      .catch(e => { if (e.code === '23505') throw new Bad(`${email} already has a supplier login here`, 409); throw e; })).rows[0];
    return { id: r.id, ...(await invite(r.id)) }; };

  // supplier admin manages own colleagues
  app.get('/api/vp/users', h(async (req) => { const v = await vendorOf(req);
    return (await db.query(`select id, name, email, is_admin, status, password_hash is not null signed_up, to_char(last_login_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_login from vendor_login where company_id = $1 and ledger_id = $2 order by name`, [v.company_id, v.ledger_id])).rows; }));
  app.post('/api/vp/users', h(async (req) => { const v = await vendorOf(req); if (!v.is_admin) throw new Bad('Only your administrator can add users', 403);
    if ((await db.query(`select count(*)::int n from vendor_login where company_id = $1 and ledger_id = $2 and status = 'active'`, [v.company_id, v.ledger_id])).rows[0].n >= 10) throw new Bad('Up to 10 users for a supplier');
    const r = await addLogin(v.company_id, v.ledger_id, { ...(req.body || {}), is_admin: false }, null); await log(v.company_id, 'vendor_login', r.id, 'insert', { by_supplier: v.email, email: req.body?.email }); return r; }));
  app.delete('/api/vp/users/:id', h(async (req) => { const v = await vendorOf(req); if (!v.is_admin) throw new Bad('Only your administrator can remove users', 403); if (req.params.id === v.login_id) throw new Bad('You cannot remove yourself');
    const r = await db.query(`update vendor_login set status = 'disabled', invite_hash = null where id = $1 and company_id = $2 and ledger_id = $3`, [req.params.id, v.company_id, v.ledger_id]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No user like that', 404); await db.query(`update vendor_session set revoked_at = now() where login_id = $1 and revoked_at is null`, [req.params.id]); return { ok: true }; }));

  // ---------------- VPT-02 orders and dispatch ----------------
  const transit = async (c: string, po: string, except?: string) => { const m = new Map<number, number>();
    for (const a of (await db.query(`select lines from vendor_asn where company_id = $1 and po_id = $2 and status = 'sent' and id is distinct from $3`, [c, po, except ?? null])).rows) for (const l of a.lines) m.set(l.line_no, (m.get(l.line_no) || 0) + Number(l.qty));
    return m; };
  const posOf = async (v: { company_id: string; ledger_id: string }) => {
    const docs = (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, to_char(d.due_date,'YYYY-MM-DD') due_date, d.status, (d.doc #>> '{totals,total}')::float total, a.status ack, to_char(a.promised_on,'YYYY-MM-DD') promised_on, a.note ack_note
      from trade_doc d left join po_ack a on a.po_id = d.id where d.company_id = $1 and d.party_ledger_id = $2 and d.kind = 'purchase_order' and d.status <> 'cancelled' and d.approval = 'approved' and d.date >= $3::date - 365 order by d.date desc limit 60`,
      [v.company_id, v.ledger_id, todayIst()])).rows;
    const open = await pendingLines(db, v.company_id, 'goods_receipt', v.ledger_id).catch(() => [] as any[]);
    for (const d of docs) { const tr = await transit(v.company_id, d.id);
      const lines = (await db.query(`select l.line_no, l.item_id, i.name item, l.qty::float qty, l.uqc, l.rate::float rate from trade_doc_line l join item i on i.id = l.item_id where l.doc_id = $1 order by l.line_no`, [d.id])).rows;
      d.lines = lines.map((l: any) => { const p = open.find((o: any) => o.doc_id === d.id && o.line_no === l.line_no); const left = d.status === 'open' ? (p?.left ?? 0) : 0; const inT = tr.get(l.line_no) || 0;
        return { ...l, received: r3(l.qty - (p ? p.left : d.status === 'open' ? 0 : l.qty)), in_transit: r3(inT), to_ship: leftToShip(left + 0, 0, inT) }; });
      d.can_ship = d.status === 'open' && d.ack !== 'declined' && d.lines.some((l: any) => l.to_ship > 0); }
    return docs; };
  app.get('/api/vp/orders', h(async (req) => { const v = await vendorOf(req);
    const asns = (await db.query(`select a.id, a.number, d.number po, to_char(a.ship_date,'YYYY-MM-DD') ship_date, to_char(a.expected_on,'YYYY-MM-DD') expected_on, a.invoice_no, a.vehicle_no, a.lr_no, a.lines, a.status, g.number grn
      from vendor_asn a join trade_doc d on d.id = a.po_id left join trade_doc g on g.id = a.grn_id where a.company_id = $1 and a.ledger_id = $2 order by a.created_at desc limit 60`, [v.company_id, v.ledger_id])).rows;
    return { orders: await posOf(v), asns }; }));
  const poOf = async (v: V, id: string) => { const d = (await db.query(`select id, number, status, approval from trade_doc where id = $1 and company_id = $2 and party_ledger_id = $3 and kind = 'purchase_order'`, [id, v.company_id, v.ledger_id]).catch(() => ({ rows: [] }))).rows[0];
    if (!d || d.approval !== 'approved') throw new Bad('No order like that', 404); return d; };
  app.post('/api/vp/orders/:id/ack', h(async (req) => { const v = await vendorOf(req); const d = await poOf(v, req.params.id); const b: any = req.body || {};
    if (d.status !== 'open') throw new Bad(`Order ${d.number} is ${d.status}`, 409); const status = b.status === 'declined' ? 'declined' : 'accepted';
    if (status === 'accepted' && !(isDate(b.promised_on) && b.promised_on >= todayIst())) throw new Bad('Give the date you will deliver by');
    if (status === 'declined' && !str(b.note)) throw new Bad('Say why you cannot supply');
    if ((await db.query(`select 1 from vendor_asn where po_id = $1 and status <> 'cancelled'`, [d.id])).rowCount) throw new Bad('Goods are already on the way for this order', 409);
    await db.query(`insert into po_ack (po_id, company_id, status, promised_on, note, login_id) values ($1,$2,$3,$4,$5,$6) on conflict (po_id) do update set status = excluded.status, promised_on = excluded.promised_on, note = excluded.note, login_id = excluded.login_id, at = now()`,
      [d.id, v.company_id, status, status === 'accepted' ? b.promised_on : null, str(b.note, 300) || null, v.login_id]);
    await log(v.company_id, 'po_ack', d.id, 'update', { po: d.number, status, promised_on: b.promised_on ?? null, by: v.email }); return { ok: true }; }));
  app.post('/api/vp/asn', h(async (req) => { const v = await vendorOf(req); const b: any = req.body || {}; const d = await poOf(v, b.po_id);
    if (d.status !== 'open') throw new Bad(`Order ${d.number} is ${d.status}`, 409);
    const ack = (await db.query(`select status from po_ack where po_id = $1`, [d.id])).rows[0]; if (ack?.status === 'declined') throw new Bad('You declined this order');
    if (!isDate(b.ship_date) || b.ship_date > todayIst() || b.ship_date < addDays(todayIst(), -30)) throw new Bad('Give the dispatch date (today or the last 30 days)');
    if (b.expected_on && (!isDate(b.expected_on) || b.expected_on < b.ship_date)) throw new Bad('The expected arrival is before dispatch');
    const eway = str(b.eway_bill, 12).replace(/\s/g, ''); if (eway && !/^\d{12}$/.test(eway)) throw new Bad('An e-way bill number has 12 digits');
    const po = (await posOf(v)).find((x: any) => x.id === d.id); if (!po) throw new Bad('No order like that', 404);
    const lines: any[] = []; for (const l of (Array.isArray(b.lines) ? b.lines : [])) { const qty = r3(+l?.qty || 0); if (!(qty > 0)) continue;
      const pl = po.lines.find((x: any) => x.line_no === Number(l.line_no)); if (!pl) throw new Bad('A line is not on the order');
      if (qty > pl.to_ship + 0.0005) throw new Bad(`${pl.item}: only ${pl.to_ship} ${pl.uqc} is left to send`);
      lines.push({ line_no: pl.line_no, item_id: pl.item_id, item: pl.item, qty, uqc: pl.uqc }); }
    if (!lines.length) throw new Bad('Enter the quantities you have sent');
    const r = await numbered(v.company_id, 'vendor_asn', 'ASN', async n => (await db.query(`insert into vendor_asn (company_id, ledger_id, number, po_id, ship_date, expected_on, invoice_no, vehicle_no, transporter, lr_no, eway_bill, lines, login_id, note)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`, [v.company_id, v.ledger_id, n, d.id, b.ship_date, b.expected_on || null, str(b.invoice_no, 16).toUpperCase() || null, str(b.vehicle_no, 15).toUpperCase().replace(/\s/g, '') || null,
      str(b.transporter, 80) || null, str(b.lr_no, 30) || null, eway || null, JSON.stringify(lines), v.login_id, str(b.note, 300) || null])).rows[0]);
    await log(v.company_id, 'vendor_asn', r.row.id, 'insert', { number: r.number, po: d.number, by: v.email }); return { id: r.row.id, number: r.number }; }));
  app.post('/api/vp/asn/:id/cancel', h(async (req) => { const v = await vendorOf(req);
    const r = await db.query(`update vendor_asn set status = 'cancelled' where id = $1 and company_id = $2 and ledger_id = $3 and status = 'sent'`, [req.params.id, v.company_id, v.ledger_id]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('Only a notice not yet received can be cancelled', 409); return { ok: true }; }));

  // ---------------- VPT-03 bills, payments, statement, confirmations ----------------
  const billsOf = async (v: V) => { const open = v.bill_wise ? await pendingBills(db, v.ledger_id).catch(() => [] as any[]) : [];
    const rows = (await db.query(`select v.id, v.number, coalesce(v.ref_no, v.number) bill_no, to_char(coalesce(v.ref_date, v.date),'YYYY-MM-DD') bill_date, to_char(v.date,'YYYY-MM-DD') booked_on, vt.base_type,
        (select sum(vl.cr - vl.dr)::float from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = $2) amount,
        coalesce((select sum(t.tax)::float from tds_entry t where t.voucher_id = v.id and t.kind = 'tds'), 0) tds,
        (select string_agg(distinct b.bill_name, ',') from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id where vl.voucher_id = v.id and vl.ledger_id = $2 and b.ref_type = 'new') ref
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type in ('purchase','debitnote','journal') and v.status = 'posted' and not v.is_optional
        and exists (select 1 from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = $2 and vl.cr > 0) and v.date >= $3::date - 400 order by v.date desc limit 150`, [v.company_id, v.ledger_id, todayIst()])).rows;
    const on = todayIst();
    return rows.map((x: any) => { const p = open.find((o: any) => o.bill_name === (x.ref || '').split(',')[0]);
      const pending = p ? r2(Math.max(0, -p.pending)) : 0; const due = p?.due_date ?? dueOn(x.bill_date, v.credit_days, v.msme);
      return { number: x.number, bill_no: x.bill_no, bill_date: x.bill_date, booked_on: x.booked_on, amount: r2(x.amount), tds: r2(x.tds), net: r2(x.amount), pending, paid: r2(Math.max(0, x.amount - pending)), due_on: due,
        state: !v.bill_wise ? 'booked' : pending < 0.005 ? 'paid' : due && due < on ? 'overdue' : pending < x.amount - 0.004 ? 'part_paid' : 'due' }; }); };
  app.get('/api/vp/bills', h(async (req) => { const v = await vendorOf(req);
    const sent = (await db.query(`select u.id, u.bill_no, to_char(u.bill_date,'YYYY-MM-DD') bill_date, u.amount::float amount, u.status, u.reason, to_char(u.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') sent_on, vv.number booked_as
      from vendor_upload u left join voucher vv on vv.id = u.voucher_id where u.company_id = $1 and u.ledger_id = $2 order by u.created_at desc limit 60`, [v.company_id, v.ledger_id])).rows;
    return { msme: v.msme, credit_days: v.credit_days, sent, booked: await billsOf(v) }; }));
  app.post('/api/vp/bills', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => { const v = await vendorOf(req); const b: any = req.body || {};
    const bill_no = str(b.bill_no, 16).toUpperCase(); if (!/^[A-Z0-9/-]{1,16}$/.test(bill_no)) throw new Bad('Enter your invoice number (up to 16 letters, numbers, / or -)');
    if (!isDate(b.bill_date) || b.bill_date > todayIst()) throw new Bad('Enter the invoice date (not a future date)');
    const amount = r2(+b.amount || 0); if (!(amount > 0)) throw new Bad('Enter the invoice total');
    if ((await db.query(`select count(*)::int n from vendor_upload where company_id = $1 and ledger_id = $2 and created_at > now() - interval '1 day'`, [v.company_id, v.ledger_id])).rows[0].n >= 30) throw new Bad('Too many invoices sent today; please call us', 429);
    const old = (await db.query('select id, status from vendor_upload where company_id = $1 and ledger_id = $2 and bill_no = $3', [v.company_id, v.ledger_id, bill_no])).rows[0];
    if (old && old.status !== 'rejected') throw new Bad(`Invoice ${bill_no} has already been sent`, 409);
    const po = b.po_id ? (await poOf(v, b.po_id)).id : null; const f = fileOf(b);
    if (old) await db.query('delete from vendor_upload where id = $1', [old.id]);
    const r = (await db.query(`insert into vendor_upload (company_id, ledger_id, po_id, bill_no, bill_date, amount, file_name, mime, size, data, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [v.company_id, v.ledger_id, po, bill_no, b.bill_date, amount, f.name, f.mime, f.buf.length, f.buf, str(b.note, 300) || null])).rows[0];
    await log(v.company_id, 'vendor_upload', r.id, 'insert', { bill_no, amount, by: v.email }); return { id: r.id }; }));
  app.get('/api/vp/payments', h(async (req) => { const v = await vendorOf(req);
    const pays = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.narration, (select sum(vl.dr)::float from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = $2) amount,
        e.utr, e.mode, e.status bank_status, to_char(e.settled_on,'YYYY-MM-DD') settled_on,
        coalesce((select json_agg(json_build_object('bill', b.bill_name, 'amount', b.amount::float) order by b.bill_name) from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id
          where vl.voucher_id = v.id and vl.ledger_id = $2 and b.ref_type = 'against'), '[]') bills
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join lateral (select utr, mode, status, settled_on from epay_item ei where ei.voucher_id = v.id order by (ei.status = 'paid') desc limit 1) e on true
      where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'payment' and v.status = 'posted' and not v.is_optional and v.date >= $3::date - 400 order by v.date desc limit 100`, [v.company_id, v.ledger_id, todayIst()])).rows;
    // Remittance advice: each bill settled, with the bill's own TDS, so the supplier can reconcile.
    const tdsOf = new Map<string, number>(); for (const t of (await db.query(`select b.bill_name, sum(t.tax)::float tds from tds_entry t join voucher_line vl on vl.voucher_id = t.voucher_id and vl.ledger_id = $2 join bill_ref b on b.voucher_line_id = vl.id and b.ref_type = 'new'
      where t.company_id = $1 and t.party_ledger_id = $2 and t.kind = 'tds' group by b.bill_name`, [v.company_id, v.ledger_id])).rows) tdsOf.set(t.bill_name, t.tds);
    return pays.map((p: any) => ({ ...p, amount: r2(p.amount || 0), bills: p.bills.map((x: any) => ({ ...x, tds: tdsOf.get(x.bill) ?? 0 })), on_account: r2(Math.max(0, (p.amount || 0) - p.bills.reduce((a: number, x: any) => a + x.amount, 0))) })); }));
  app.get('/api/vp/statement', h(async (req) => { const v = await vendorOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -90);
    if (from > to) throw new Bad('From is after To');
    // Shown from the supplier's side: what we owe them is a credit on our books = a debit (receivable) on theirs.
    const opening = r2((await db.query(`select ($2::numeric + coalesce(sum(b.dr - b.cr), 0))::float v from book_line b join voucher x on x.id = b.voucher_id where b.ledger_id = $1 and x.date < $3`, [v.ledger_id, v.ob, from])).rows[0].v);
    const lines = (await db.query(`select to_char(x.date,'YYYY-MM-DD') date, x.number, vt.name type, coalesce(x.ref_no, '') ref, x.narration, sum(b.dr)::float dr, sum(b.cr)::float cr
      from book_line b join voucher x on x.id = b.voucher_id join voucher_type vt on vt.id = x.voucher_type_id where b.ledger_id = $1 and x.date between $2 and $3 group by x.id, vt.name order by x.date, x.number`, [v.ledger_id, from, to])).rows;
    let bal = -opening; const rows = lines.map((l: any) => { bal = r2(bal + l.cr - l.dr); return { date: l.date, number: l.number, type: l.type, ref: l.ref, narration: l.narration, billed: r2(l.cr), paid: r2(l.dr), balance: bal }; });
    return { from, to, company: v.company, supplier: v.supplier, opening: r2(-opening), rows, closing: bal, note: 'Balance = what we owe you (a minus means you owe us).' }; }));
  app.get('/api/vp/confirmations', h(async (req) => { const v = await vendorOf(req);
    return (await db.query(`select id, to_char(as_on,'YYYY-MM-DD') as_on, our_balance::float our_balance, status, their_balance::float their_balance, note from vendor_balance_conf where company_id = $1 and ledger_id = $2 order by as_on desc`, [v.company_id, v.ledger_id])).rows; }));
  app.post('/api/vp/confirmations/:id', h(async (req) => { const v = await vendorOf(req); const b: any = req.body || {};
    const k = (await db.query(`select id, status, our_balance::float our_balance from vendor_balance_conf where id = $1 and company_id = $2 and ledger_id = $3`, [req.params.id, v.company_id, v.ledger_id]).catch(() => ({ rows: [] }))).rows[0];
    if (!k) throw new Bad('No confirmation like that', 404); if (k.status !== 'sent') throw new Bad('Already answered', 409);
    const agree = !!b.agree; const theirs = agree ? k.our_balance : r2(+b.their_balance); if (!agree && (!Number.isFinite(theirs) || b.their_balance === '' || b.their_balance == null)) throw new Bad('Give the balance as in your books');
    if (!agree && !str(b.note)) throw new Bad('Say what makes the difference');
    if (!agree && Math.abs(theirs - k.our_balance) < 0.005) throw new Bad('That is the same balance: confirm it instead');
    await db.query(`update vendor_balance_conf set status = $2, their_balance = $3, note = $4, login_id = $5, responded_at = now() where id = $1`, [k.id, agree ? 'confirmed' : 'disputed', theirs, str(b.note, 500) || null, v.login_id]);
    await log(v.company_id, 'vendor_balance_conf', k.id, 'update', { status: agree ? 'confirmed' : 'disputed', their_balance: theirs, by: v.email }); return { ok: true }; }));

  // ---------------- VPT-04 queries and changes ----------------
  const queries = async (c: string, ledger?: string, id?: string) => (await db.query(`select q.id, q.number, q.ledger_id, l.name supplier, q.about, q.ref, q.subject, q.status, q.messages, to_char(q.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') raised_on,
      to_char(q.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') updated
    from vendor_query q join ledger l on l.id = q.ledger_id where q.company_id = $1 and ($2::uuid is null or q.ledger_id = $2) and ($3::uuid is null or q.id = $3) order by (q.status = 'closed'), q.updated_at desc limit 200`, [c, ledger ?? null, id ?? null])).rows;
  const say = (by: string, name: string, text: string) => ({ by, name, at: new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 16).replace('T', ' '), text });
  app.get('/api/vp/queries', h(async (req) => { const v = await vendorOf(req); return queries(v.company_id, v.ledger_id); }));
  app.post('/api/vp/queries', h(async (req) => { const v = await vendorOf(req); const b: any = req.body || {};
    const about = ['payment', 'bill', 'order', 'tds', 'other'].includes(b.about) ? b.about : 'other'; const subject = str(b.subject, 150), text = str(b.text, 2000);
    if (!subject || !text) throw new Bad('Give a subject and your question');
    if ((await db.query(`select count(*)::int n from vendor_query where company_id = $1 and ledger_id = $2 and status <> 'closed'`, [v.company_id, v.ledger_id])).rows[0].n >= 20) throw new Bad('You have 20 open queries; please wait for answers');
    const r = await numbered(v.company_id, 'vendor_query', 'VQ', async n => (await db.query(`insert into vendor_query (company_id, ledger_id, number, about, ref, subject, messages) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [v.company_id, v.ledger_id, n, about, str(b.ref, 40) || null, subject, JSON.stringify([say('vendor', v.name, text)])])).rows[0]);
    return { id: r.row.id, number: r.number }; }));
  app.post('/api/vp/queries/:id/reply', h(async (req) => { const v = await vendorOf(req); const q = (await queries(v.company_id, v.ledger_id, req.params.id).catch(() => []))[0]; if (!q) throw new Bad('No query like that', 404);
    const b: any = req.body || {}; const text = str(b.text, 2000);
    if (b.close) { await db.query(`update vendor_query set status = 'closed', messages = messages || $2::jsonb, updated_at = now() where id = $1`, [q.id, JSON.stringify(text ? [say('vendor', v.name, text)] : [])]); return { ok: true }; }
    if (!text) throw new Bad('Write your message');
    await db.query(`update vendor_query set status = 'open', messages = messages || $2::jsonb, updated_at = now() where id = $1`, [q.id, JSON.stringify([say('vendor', v.name, text)])]); return { ok: true }; }));
  const changes = async (c: string, ledger?: string, id?: string) => (await db.query(`select k.id, k.ledger_id, l.name supplier, k.kind, k.data, k.before, k.doc_id, k.status, k.reason, to_char(k.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') asked_on, vl.name asked_by
    from vendor_change k join ledger l on l.id = k.ledger_id left join vendor_login vl on vl.id = k.login_id where k.company_id = $1 and ($2::uuid is null or k.ledger_id = $2) and ($3::uuid is null or k.id = $3) order by (k.status = 'pending') desc, k.created_at desc limit 200`, [c, ledger ?? null, id ?? null])).rows;
  app.get('/api/vp/changes', h(async (req) => { const v = await vendorOf(req);
    const l = (await db.query(`select bank, contact, msme_type, udyam_no from ledger where id = $1`, [v.ledger_id])).rows[0];
    const acno = String(l.bank?.acno ?? ''); return { current: { bank: l.bank ? { ...l.bank, acno: acno ? '••••' + acno.slice(-4) : '' } : null, contact: l.contact ?? {}, msme: { msme_type: l.msme_type, udyam_no: l.udyam_no } }, changes: (await changes(v.company_id, v.ledger_id)).map((k: any) => ({ ...k, data: k.kind === 'bank' ? { ...k.data, acno: '••••' + String(k.data.acno).slice(-4) } : k.data, before: undefined })) }; }));
  app.post('/api/vp/changes', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => { const v = await vendorOf(req); const b: any = req.body || {}; const kind = b.kind; let data: any; let doc: string | null = null;
    if (kind === 'bank') { const acno = str(b.acno, 20).replace(/\s/g, ''), ifsc = str(b.ifsc, 11).toUpperCase(), holder = str(b.holder, 100);
      if (!/^\d{6,18}$/.test(acno)) throw new Bad('Enter the account number (6 to 18 digits)'); if (!IFSC.test(ifsc)) throw new Bad('Enter a valid IFSC'); if (!holder) throw new Bad('Enter the account holder\'s name');
      if (!b.file) throw new Bad('Attach a cancelled cheque or bank letter for the new account');
      const f = fileOf(b); doc = (await db.query(`insert into vendor_doc (company_id, ledger_id, kind, file_name, mime, size, data, source) values ($1,$2,'cheque',$3,$4,$5,$6,'vendor') returning id`, [v.company_id, v.ledger_id, f.name, f.mime, f.buf.length, f.buf])).rows[0].id;
      data = { acno, ifsc, holder, bank: str(b.bank, 80) || null, branch: str(b.branch, 80) || null }; }
    else if (kind === 'contact') { data = { person: str(b.person, 100), phone: str(b.phone, 20), email: str(b.email, 200).toLowerCase(), address: str(b.address, 300), city: str(b.city, 60), pin: str(b.pin, 6) };
      if (data.email && !EMAIL.test(data.email)) throw new Bad('Enter a valid e-mail'); if (data.pin && !/^\d{6}$/.test(data.pin)) throw new Bad('A PIN code has 6 digits'); if (!Object.values(data).some(Boolean)) throw new Bad('Enter what has changed'); }
    else if (kind === 'msme') { const t = ['micro', 'small', 'medium', 'none'].includes(b.msme_type) ? b.msme_type : null; const u = str(b.udyam_no, 19).toUpperCase();
      if (!t) throw new Bad('Choose micro, small, medium or not registered'); if (t !== 'none' && !/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(u)) throw new Bad('Enter the Udyam number like UDYAM-MH-01-0001234');
      data = { msme_type: t === 'none' ? null : t, udyam_no: t === 'none' ? null : u }; }
    else throw new Bad('Choose what to change');
    const r = (await db.query(`insert into vendor_change (company_id, ledger_id, kind, data, doc_id, login_id) values ($1,$2,$3,$4,$5,$6) returning id`, [v.company_id, v.ledger_id, kind, JSON.stringify(data), doc, v.login_id])
      .catch(e => { if (e.code === '23505') throw new Bad('A change of this kind is already waiting for approval', 409); throw e; })).rows[0];
    await log(v.company_id, 'vendor_change', r.id, 'insert', { kind, by: v.email }); return { id: r.id }; }));

  // ---------------- buyer side ----------------
  const isSupplier = async (c: string, ledger: string) => { const l = (await db.query(`select l.id, l.name, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [ledger, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!l) throw new Bad('Choose the supplier'); if (!['sc', 'sd'].includes(l.code)) throw new Bad('Choose a supplier (Sundry Creditors)'); return l; };
  app.get('/api/vendor-logins', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select v.id, v.ledger_id, l.name supplier, v.email, v.name, v.is_admin, v.status, v.password_hash is not null signed_up, v.invite_expires > now() invite_live, to_char(v.last_login_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_login
      from vendor_login v join ledger l on l.id = v.ledger_id where v.company_id = $1 order by l.name, v.name`, [c])).rows; }));
  app.post('/api/vendor-logins', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {}; const l = await isSupplier(c, b.ledger_id);
    const r = await addLogin(c, l.id, { ...b, is_admin: b.is_admin ?? true }, req.user?.id ?? null); await audit(db, req, 'vendor_login', r.id, 'insert', null, { supplier: l.name, email: b.email }); return r; }));
  app.post('/api/vendor-logins/:id/:act', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const x = (await db.query(`select id, status from vendor_login where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!x) throw new Bad('No login like that', 404); const act = req.params.act;
    if (act === 'invite') { if (x.status !== 'active') throw new Bad('Enable the login first'); return invite(x.id); }
    if (act === 'disable' || act === 'enable') { await db.query(`update vendor_login set status = $2, invite_hash = case when $2 = 'disabled' then null else invite_hash end where id = $1`, [x.id, act === 'disable' ? 'disabled' : 'active']);
      if (act === 'disable') await db.query(`update vendor_session set revoked_at = now() where login_id = $1 and revoked_at is null`, [x.id]);
      await audit(db, req, 'vendor_login', x.id, 'update', { status: x.status }, { status: act }); return { ok: true }; }
    throw new Bad('Unknown action', 404); }));
  app.get('/api/vendor-acks', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, l.name supplier, (d.doc #>> '{totals,total}')::float total, a.status ack, to_char(a.promised_on,'YYYY-MM-DD') promised_on, a.note,
        exists (select 1 from vendor_login v where v.company_id = d.company_id and v.ledger_id = d.party_ledger_id and v.status = 'active') on_portal
      from trade_doc d join ledger l on l.id = d.party_ledger_id left join po_ack a on a.po_id = d.id where d.company_id = $1 and d.kind = 'purchase_order' and d.status = 'open' and d.approval = 'approved' order by d.date desc limit 200`, [c])).rows; }));
  const asnOf = async (c: string, id?: string, status?: string) => (await db.query(`select a.id, a.number, a.ledger_id, l.name supplier, a.po_id, d.number po, to_char(a.ship_date,'YYYY-MM-DD') ship_date, to_char(a.expected_on,'YYYY-MM-DD') expected_on, a.invoice_no, a.vehicle_no, a.transporter, a.lr_no, a.eway_bill,
      a.lines, a.status, g.number grn, a.grn_id, a.note from vendor_asn a join ledger l on l.id = a.ledger_id join trade_doc d on d.id = a.po_id left join trade_doc g on g.id = a.grn_id
    where a.company_id = $1 and ($2::uuid is null or a.id = $2) and ($3::text is null or a.status = $3) order by a.status = 'sent' desc, a.ship_date desc limit 200`, [c, id ?? null, status ?? null])).rows;
  app.get('/api/vendor-asns', h(async (req) => asnOf(companyOf(req), undefined, ['sent', 'received', 'cancelled'].includes(req.query?.status) ? req.query.status : undefined)));
  app.post('/api/vendor-asns/:id/receive', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const a = (await asnOf(c, req.params.id).catch(() => []))[0]; if (!a) throw new Bad('No dispatch notice like that', 404);
    if (a.status !== 'sent') throw new Bad(`The notice is ${a.status}`, 409); const b: any = req.body || {};
    const on = isDate(b.date) ? b.date : todayIst();   // BUG-82: goods arrive on or after the day they were sent, and not in the future
    if (on < a.ship_date) throw new Bad(`The goods were sent on ${a.ship_date}: they cannot be received before that`);
    if (on > todayIst()) throw new Bad('The receipt date is in the future');
    const open = (await pendingLines(db, c, 'goods_receipt', a.ledger_id)).filter((p: any) => p.doc_id === a.po_id);
    const lines = a.lines.map((l: any) => { const p = open.find((o: any) => o.line_no === l.line_no); if (!p) return null; const got = b.qty?.[l.line_no] != null && b.qty[l.line_no] !== '' ? r3(+b.qty[l.line_no]) : l.qty;
      return got > 0 ? { item_id: l.item_id, qty: Math.min(got, p.left), uqc: p.uqc, rate: p.rate, discount_pct: p.discount_pct, godown_id: b.godown_id || p.godown_id || undefined, from_doc_id: a.po_id, from_line_no: l.line_no } : null; }).filter(Boolean);
    if (!lines.length) throw new Bad('Nothing on this notice is still to be received against the order');
    const g = await call(req, 'POST', '/api/orders', { kind: 'goods_receipt', date: on, party_id: a.ledger_id, ref_no: a.invoice_no || a.number, narration: `Received against ${a.number}${a.vehicle_no ? ', vehicle ' + a.vehicle_no : ''}${a.lr_no ? ', LR ' + a.lr_no : ''}`, lines });
    await db.query(`update vendor_asn set status = 'received', grn_id = $2 where id = $1`, [a.id, g.id]); await audit(db, req, 'vendor_asn', a.id, 'update', { status: 'sent' }, { status: 'received', grn: g.number }); return { grn: g.number, grn_id: g.id }; }));
  app.get('/api/vendor-queries', h(async (req) => queries(companyOf(req))));
  app.post('/api/vendor-queries/:id/reply', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const q = (await queries(c, undefined, req.params.id).catch(() => []))[0]; if (!q) throw new Bad('No query like that', 404);
    const b: any = req.body || {}; const text = str(b.text, 2000); if (!text && !b.close) throw new Bad('Write the answer');
    await db.query(`update vendor_query set status = $2, messages = messages || $3::jsonb, updated_at = now() where id = $1`, [q.id, b.close ? 'closed' : 'answered', JSON.stringify(text ? [say('buyer', req.user?.name || 'Accounts', text)] : [])]);
    await audit(db, req, 'vendor_query', q.id, 'update', { status: q.status }, { status: b.close ? 'closed' : 'answered' }); return { ok: true }; }));
  // BUG-81: a supplier's new bank account and cancelled cheque are for the people who approve bank changes (owner, accountant).
  const seesBank = (req: any) => ['owner', 'accountant'].includes(req.user?.role);
  app.get('/api/vendor-changes', h(async (req) => { const all = await changes(companyOf(req)); if (seesBank(req)) return all;
    return all.map((k: any) => k.kind === 'bank' ? { ...k, data: { ...k.data, acno: '••••' + String(k.data?.acno ?? '').slice(-4) }, before: k.before?.bank ? { bank: { ...k.before.bank, acno: k.before.bank.acno ? '••••' + String(k.before.bank.acno).slice(-4) : '' } } : k.before } : k); }));
  app.post('/api/vendor-changes/:id/:act', h(async (req) => { const c = companyOf(req); mustEdit(req, 'acc'); const k = (await changes(c, undefined, req.params.id).catch(() => []))[0]; if (!k) throw new Bad('No request like that', 404);
    if (k.status !== 'pending') throw new Bad(`Already ${k.status}`, 409); const act = req.params.act;
    if (act === 'reject') { const why = str(req.body?.reason, 300); if (!why) throw new Bad('Give the reason');
      await db.query(`update vendor_change set status = 'rejected', reason = $2, decided_by = $3, decided_at = now() where id = $1`, [k.id, why, req.user?.id ?? null]); await audit(db, req, 'vendor_change', k.id, 'update', { status: 'pending' }, { status: 'rejected' }); return { ok: true }; }
    if (act !== 'approve') throw new Bad('Unknown action', 404);
    if (k.kind === 'bank' && !['owner', 'accountant'].includes(req.user?.role)) throw new Bad('Only the owner or accountant can approve a bank change', 403);
    const l = (await db.query(`select bank, contact, msme_type, udyam_no from ledger where id = $1`, [k.ledger_id])).rows[0];
    if (k.kind === 'bank') await db.query(`update ledger set bank = $2 where id = $1`, [k.ledger_id, JSON.stringify({ ...(l.bank || {}), acno: k.data.acno, ifsc: k.data.ifsc, holder: k.data.holder, bank: k.data.bank, branch: k.data.branch })]);
    if (k.kind === 'contact') { const nc = { ...(l.contact || {}) }; for (const [f, x] of Object.entries(k.data)) if (x) (nc as any)[f] = x; await db.query(`update ledger set contact = $2 where id = $1`, [k.ledger_id, JSON.stringify(nc)]); }
    if (k.kind === 'msme') await db.query(`update ledger set msme_type = $2, udyam_no = $3 where id = $1`, [k.ledger_id, k.data.msme_type, k.data.udyam_no]);
    if (k.kind === 'bank' && k.doc_id) await db.query(`update vendor_doc set verified = true where id = $1`, [k.doc_id]);
    await db.query(`update vendor_change set status = 'approved', before = $2, decided_by = $3, decided_at = now() where id = $1`, [k.id, JSON.stringify(k.kind === 'bank' ? { bank: l.bank } : k.kind === 'contact' ? { contact: l.contact } : { msme_type: l.msme_type, udyam_no: l.udyam_no }), req.user?.id ?? null]);
    await audit(db, req, 'ledger', k.ledger_id, 'update', { [k.kind]: 'before' }, { [k.kind]: 'changed on supplier request', request: k.id }); return { ok: true }; }));
  app.get('/api/vendor-changes/:id/doc', h(async (req, reply) => { const c = companyOf(req); if (!seesBank(req)) throw new Bad('Only the owner or accountant can see the bank document', 403); const d = (await db.query(`select d.file_name, d.mime, d.data from vendor_change k join vendor_doc d on d.id = k.doc_id where k.id = $1 and k.company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!d) throw new Bad('No document', 404); reply.header('content-type', d.mime).header('content-disposition', `inline; filename="${d.file_name}"`).header('x-content-type-options', 'nosniff'); return reply.send(d.data); }));
  app.get('/api/vendor-confirmations', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select k.id, k.ledger_id, l.name supplier, to_char(k.as_on,'YYYY-MM-DD') as_on, k.our_balance::float our_balance, k.status, k.their_balance::float their_balance, k.note, to_char(k.responded_at at time zone 'Asia/Kolkata','YYYY-MM-DD') responded_on,
        exists (select 1 from vendor_login v where v.company_id = k.company_id and v.ledger_id = k.ledger_id and v.status = 'active') on_portal
      from vendor_balance_conf k join ledger l on l.id = k.ledger_id where k.company_id = $1 order by k.as_on desc, l.name limit 500`, [c])).rows; }));
  app.post('/api/vendor-confirmations', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {};
    if (!isDate(b.as_on) || b.as_on > todayIst()) throw new Bad('Give the date to confirm the balance as on');
    const ids: string[] = Array.isArray(b.ledger_ids) && b.ledger_ids.length ? b.ledger_ids : (await db.query(`select distinct ledger_id from vendor_login where company_id = $1 and status = 'active'`, [c])).rows.map((x: any) => x.ledger_id);
    let n = 0; for (const id of ids) { const l = await isSupplier(c, id);
      const bal = r2(-(await db.query(`select (l.opening_balance + coalesce((select sum(b.dr - b.cr) from book_line b join voucher x on x.id = b.voucher_id where b.ledger_id = l.id and x.date <= $2), 0))::float v from ledger l where l.id = $1`, [l.id, b.as_on])).rows[0].v);
      const r = await db.query(`insert into vendor_balance_conf (company_id, ledger_id, as_on, our_balance, created_by) values ($1,$2,$3,$4,$5) on conflict (company_id, ledger_id, as_on) do nothing`, [c, l.id, b.as_on, bal, req.user?.id ?? null]); n += r.rowCount ?? 0; }
    if (!n) throw new Bad('Already asked for that date'); await audit(db, req, 'vendor_balance_conf', c, 'insert', null, { as_on: b.as_on, suppliers: n }); return { asked: n }; }));
  app.get('/api/vendor-portal/summary', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select (select count(*)::int from vendor_login where company_id = $1 and status = 'active') logins,
      (select count(distinct ledger_id)::int from vendor_login where company_id = $1 and status = 'active') suppliers,
      (select count(*)::int from vendor_asn where company_id = $1 and status = 'sent') asn_open,
      (select count(*)::int from vendor_query where company_id = $1 and status = 'open') queries_open,
      (select count(*)::int from vendor_change where company_id = $1 and status = 'pending') changes_pending,
      (select count(*)::int from vendor_balance_conf where company_id = $1 and status = 'disputed') disputed,
      (select count(*)::int from trade_doc d where d.company_id = $1 and d.kind = 'purchase_order' and d.status = 'open' and d.approval = 'approved' and not exists (select 1 from po_ack a where a.po_id = d.id)
        and exists (select 1 from vendor_login v where v.company_id = $1 and v.ledger_id = d.party_ledger_id and v.status = 'active')) po_unacked`, [c])).rows[0]; }));

  // supplier home
  app.get('/api/vp/home', h(async (req) => { const v = await vendorOf(req); const bills = await billsOf(v); const on = todayIst();
    const orders = await posOf(v); const q = (await db.query(`select count(*) filter (where status = 'answered')::int answered, count(*) filter (where status = 'open')::int open from vendor_query where company_id = $1 and ledger_id = $2`, [v.company_id, v.ledger_id])).rows[0];
    const conf = (await db.query(`select count(*)::int n from vendor_balance_conf where company_id = $1 and ledger_id = $2 and status = 'sent'`, [v.company_id, v.ledger_id])).rows[0].n;
    const owed = r2(-(await db.query(`select ($2::numeric + coalesce(sum(dr - cr), 0))::float v from book_line where ledger_id = $1`, [v.ledger_id, v.ob])).rows[0].v);
    const pend = bills.filter((b: any) => b.pending > 0);
    return { company: v.company, supplier: v.supplier, name: v.name, is_admin: v.is_admin, msme: v.msme, owed, overdue: r2(pend.filter((b: any) => b.due_on && b.due_on < on).reduce((a: number, b: any) => a + b.pending, 0)),
      next_due: pend.filter((b: any) => b.due_on && b.due_on >= on).sort((a: any, b: any) => a.due_on.localeCompare(b.due_on))[0] ?? null,
      to_accept: orders.filter((o: any) => o.status === 'open' && !o.ack).length, to_ship: orders.filter((o: any) => o.can_ship).length, answered: q.answered, open_queries: q.open, confirmations: conf }; }));
}
