// DMS-05..08 Dealer management, deeper (kept apart from dealers.ts):
// DMS-05 onboarding: a company-wide application link; KYC checks (GSTIN check character, PAN in GSTIN, state, duplicates,
//        documents); approval makes the customer ledger and the dealer in one go.
// DMS-06 territories (zone > region > area) with dealers placed in them, and monthly primary/secondary targets rolled up.
// DMS-07 dealer returns (link or office): approved, then credited by sales returns against the dealer's own invoices, newest first.
// DMS-08 dealer account on the private link: statement, open bills, payment intimations booked as receipts against bills.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst, GSTIN, PAN } from './common.ts';
import { pendingBills } from './vouchers.ts';
import { noteDeadline } from './returns.ts';
import { fileOf } from './vendors.ts';
import { gstinProblem } from '../../../shared/gstin.ts';

export const DMS_MORE_OPEN = ['/api/portal/dealer-apply/:token', '/api/portal/dealer/:token/account', '/api/portal/dealer/:token/payment', '/api/portal/dealer/:token/return'];
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const isMonth = (v: any): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const ymd = (v: any): string | null => v == null ? null : typeof v === 'string' ? v.slice(0, 10) : `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
const monthEnd = (m: string) => addDays(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 10), -1);
const DOC_KINDS: Record<string, string> = { gst: 'GST certificate', pan: 'PAN card', cheque: 'Cancelled cheque', shop: 'Shop photo', other: 'Other' };
const MODES = ['neft', 'rtgs', 'imps', 'upi', 'cheque', 'cash'];
const RET_WHY = ['damaged', 'expired', 'excess', 'wrong', 'quality'];

/** KYC checks on an application. dupLedger: name of a ledger already holding the GSTIN; dupApp: number of another open application with the GSTIN or phone. */
export function kycChecks(a: { gstin?: string | null; pan?: string | null; state_code?: string | null; phone?: string | null; bank?: any }, o: { dupLedger?: string | null; dupApp?: string | null; docs: string[] }) {
  const out: { key: string; ok: boolean; text: string }[] = []; const g = (a.gstin || '').toUpperCase(), p = (a.pan || '').toUpperCase();
  if (g) { const bad = !GSTIN.test(g) ? 'not in the GSTIN format' : gstinProblem(g); out.push({ key: 'gstin', ok: !bad, text: bad ? `GSTIN ${g}: ${bad}` : `GSTIN ${g} passes the check character` }); }
  else out.push({ key: 'gstin', ok: false, text: 'No GSTIN: the dealer will be billed as unregistered' });
  if (p) out.push({ key: 'pan', ok: PAN.test(p) && (!g || g.slice(2, 12) === p), text: !PAN.test(p) ? `PAN ${p} is not in the PAN format` : g && g.slice(2, 12) !== p ? `PAN ${p} is not the PAN inside the GSTIN (${g.slice(2, 12)})` : `PAN ${p} matches` });
  if (g && a.state_code && a.state_code !== g.slice(0, 2)) out.push({ key: 'state', ok: false, text: `State ${a.state_code} given, but the GSTIN is for state ${g.slice(0, 2)}` });
  if (a.phone && !/^[6-9]\d{9}$/.test(a.phone)) out.push({ key: 'phone', ok: false, text: `Mobile ${a.phone} is not a 10-digit Indian mobile` });
  if (a.bank?.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(a.bank.ifsc).toUpperCase())) out.push({ key: 'ifsc', ok: false, text: `IFSC ${a.bank.ifsc} is not in the IFSC format` });
  out.push({ key: 'dup', ok: !o.dupLedger && !o.dupApp, text: o.dupLedger ? `This GSTIN is already the ledger "${o.dupLedger}"` : o.dupApp ? `Another application ${o.dupApp} has the same GSTIN or mobile` : 'Not already a customer' });
  const miss = ['gst', 'pan', 'cheque'].filter(k => !o.docs.includes(k) && (k !== 'gst' || g));
  out.push({ key: 'docs', ok: !miss.length, text: miss.length ? 'Missing: ' + miss.map(k => DOC_KINDS[k]).join(', ') : 'GST certificate, PAN and cancelled cheque attached' });
  return out;
}

/** Spread returned quantities over the dealer's invoices, newest first, never past what each line has left. */
export function allocateReturn(want: { item_id: string; qty: number }[], invoices: { id: string; number: string; lines: { line_no: number; item_id: string; left: number }[] }[]) {
  const need = new Map<string, number>(); for (const w of want) need.set(w.item_id, r3((need.get(w.item_id) ?? 0) + w.qty));
  const plans: { invoice_id: string; number: string; lines: { line_no: number; qty: number }[] }[] = [];
  for (const inv of invoices) { const lines: { line_no: number; qty: number }[] = [];
    for (const l of inv.lines) { const n = need.get(l.item_id) ?? 0; if (n <= 0 || l.left <= 0) continue; const q = r3(Math.min(n, l.left)); lines.push({ line_no: l.line_no, qty: q }); need.set(l.item_id, r3(n - q)); }
    if (lines.length) plans.push({ invoice_id: inv.id, number: inv.number, lines }); }
  return { plans, short: [...need].filter(([, q]) => q > 0.0005).map(([item_id, qty]) => ({ item_id, qty })) };
}

/** Receipt split over open bills, oldest first; what is left goes on account. */
export function allocateReceipt(amount: number, bills: { bill_name: string; bill_date: string; pending: number }[]) {
  let left = r2(amount); const refs: { ref_type: string; bill_name?: string; amount: number }[] = [];
  for (const b of [...bills].filter(b => b.pending > 0.004).sort((a, b) => a.bill_date.localeCompare(b.bill_date) || a.bill_name.localeCompare(b.bill_name))) {
    if (left <= 0.004) break; const x = r2(Math.min(left, b.pending)); refs.push({ ref_type: 'against', bill_name: b.bill_name, amount: x }); left = r2(left - x); }
  if (left > 0.004) refs.push({ ref_type: 'on_account', amount: left });
  return refs;
}

/** Territory roll-up: each territory gets the sums of the dealers placed in it and in every territory under it. */
export function rollUp(terr: { id: string; parent_id: string | null }[], dealers: { territory_id: string | null; primary: number; secondary: number; t_primary: number; t_secondary: number }[]) {
  const kids = new Map<string, string[]>(); for (const t of terr) if (t.parent_id) kids.set(t.parent_id, [...(kids.get(t.parent_id) ?? []), t.id]);
  const under = (id: string, seen = new Set<string>()): Set<string> => { if (seen.has(id)) return seen; seen.add(id); for (const k of kids.get(id) ?? []) under(k, seen); return seen; };
  const out: Record<string, { primary: number; secondary: number; t_primary: number; t_secondary: number; dealers: number }> = {};
  for (const t of terr) { const set = under(t.id); const ds = dealers.filter(d => d.territory_id && set.has(d.territory_id));
    out[t.id] = { primary: r2(ds.reduce((a, d) => a + d.primary, 0)), secondary: r2(ds.reduce((a, d) => a + d.secondary, 0)), t_primary: r2(ds.reduce((a, d) => a + d.t_primary, 0)), t_secondary: r2(ds.reduce((a, d) => a + d.t_secondary, 0)), dealers: ds.length }; }
  return out;
}

export function registerDealerMore(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  const nextNo = async (c: string, table: string, pre: string) => `${pre}/${String(+(await db.query(`select coalesce(max((regexp_match(number, '(\\d+)$'))[1]::int), 0) n from ${table} where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0')}`;
  const numbered = async (c: string, table: string, pre: string, sql: (n: string) => Promise<any>) => { for (let k = 0; k < 5; k++) { const n = await nextNo(c, table, pre); try { return { number: n, row: await sql(n) }; } catch (e: any) { if (e.code !== '23505' || !/number/.test(e.constraint || e.detail || '')) throw e; } } throw new Bad('Could not number it', 409); };
  const dealerOf = async (c: string, id: string) => { const d = (await db.query(`select d.id, d.ledger_id, l.name, d.tier, d.status from dealer d join ledger l on l.id = d.ledger_id where d.id = $1 and d.company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!d) throw new Bad('Choose the dealer', 404); return d; };
  const linkDealer = async (token: string) => { if (!/^[A-Za-z0-9_-]{30,40}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const d = (await db.query(`select d.id, d.company_id c, d.ledger_id, l.name, d.tier, d.status, to_char(d.link_expires,'YYYY-MM-DD') exp from dealer d join ledger l on l.id = d.ledger_id where d.token_hash = $1`, [hash(token)])).rows[0];
    if (!d) throw new Bad('This link is not valid or has been withdrawn. Ask for a new one.', 404); if (d.exp && d.exp < todayIst()) throw new Bad('This link has expired. Ask for a new one.', 410);
    if (d.status === 'closed') throw new Bad('This dealer account is closed. Call the office.', 410);   // BUG-85, as BUG-77 for dealers.ts
    return d; };
  const items = async (c: string, ids: string[]) => new Map((await db.query(`select id, name, uqc from item where company_id = $1 and id = any($2::uuid[])`, [c, ids.filter(x => /^[0-9a-f-]{36}$/.test(String(x)))])).rows.map((r: any) => [r.id, r]));

  // ---------- DMS-05 onboarding ----------
  app.get('/api/dealer-apply-link', h(async (req) => { const r = (await db.query(`select to_char(expires,'YYYY-MM-DD') expires, created_at from dealer_apply_link where company_id = $1`, [companyOf(req)])).rows[0]; return { live: !!r && (!r.expires || r.expires >= todayIst()), expires: r?.expires ?? null }; }));
  app.post('/api/dealer-apply-link', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const tok = randomBytes(24).toString('base64url'); const exp = isDate(req.body?.expires) ? req.body.expires : addDays(todayIst(), 90);
    if (exp < todayIst()) throw new Bad('The link would already be over');
    await db.query(`insert into dealer_apply_link (company_id, token_hash, expires) values ($1,$2,$3) on conflict (company_id) do update set token_hash = excluded.token_hash, expires = excluded.expires, created_at = now()`, [c, hash(tok), exp]);
    await audit(db, req, 'company', c, 'update', null, { dealer_apply_link: 'new', expires: exp }); return { token: tok, path: `#/dealer-apply/${tok}`, expires: exp }; }));
  app.delete('/api/dealer-apply-link', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); await db.query(`delete from dealer_apply_link where company_id = $1`, [c]); await audit(db, req, 'company', c, 'update', null, { dealer_apply_link: 'withdrawn' }); return { ok: true }; }));

  const applyLink = async (token: string) => { if (!/^[A-Za-z0-9_-]{30,40}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const r = (await db.query(`select k.company_id c, to_char(k.expires,'YYYY-MM-DD') exp, co.name company from dealer_apply_link k join company co on co.id = k.company_id where k.token_hash = $1`, [hash(token)])).rows[0];
    if (!r) throw new Bad('This link is not valid or has been withdrawn.', 404); if (r.exp && r.exp < todayIst()) throw new Bad('This link has expired.', 410); return r; };
  app.get('/api/portal/dealer-apply/:token', h(async (req) => { const k = await applyLink(req.params.token);
    return { company: k.company, docs: DOC_KINDS, territories: (await db.query(`select id, name from dms_territory where company_id = $1 and level = 'area' order by name`, [k.c])).rows }; }));
  // BUG-84: up to 6 documents of 2 MB each, sent as base64 (about 4/3 bigger): the default 1 MB body limit refused one scan.
  app.post('/api/portal/dealer-apply/:token', { bodyLimit: 17 * 1024 * 1024 }, h(async (req) => { const k = await applyLink(req.params.token); const b: any = req.body || {};
    const firm = str(b.firm, 120); if (!firm) throw new Bad('Give the name of your firm'); const phone = str(b.phone, 15).replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(phone)) throw new Bad('Give a 10-digit mobile number');
    const email = str(b.email, 120) || null; if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Bad('The e-mail does not look right');
    const gstin = str(b.gstin, 15).toUpperCase() || null; if (gstin && !GSTIN.test(gstin)) throw new Bad('GSTIN is 15 characters, like 21AABCS1234F1Z5');
    const pan = str(b.pan, 10).toUpperCase() || (gstin ? gstin.slice(2, 12) : null); if (pan && !PAN.test(pan)) throw new Bad('PAN is 10 characters, like AABCS1234F');
    const pin = str(b.pin, 6) || null; if (pin && !/^[1-9]\d{5}$/.test(pin)) throw new Bad('PIN code has 6 digits');
    if ((await db.query(`select count(*)::int n from dealer_application where company_id = $1 and created_at > now() - interval '1 hour'`, [k.c])).rows[0].n >= 20) throw new Bad('Too many applications just now: try again in an hour', 429);
    if ((await db.query(`select 1 from dealer_application where company_id = $1 and status = 'submitted' and phone = $2`, [k.c, phone])).rowCount) throw new Bad('An application from this mobile is already with us', 409);
    const terr = b.territory_id && (await db.query(`select id from dms_territory where id = $1 and company_id = $2`, [b.territory_id, k.c]).catch(() => ({ rows: [] }))).rows[0]?.id || null;
    const docs = (Array.isArray(b.docs) ? b.docs : []).slice(0, 6).map((d: any) => { if (!DOC_KINDS[d?.kind]) throw new Bad('Say which document each file is'); const f = fileOf(d); if (f.buf.length > 2097152) throw new Bad(`${f.name} is larger than 2 MB`); return { kind: d.kind, ...f }; });
    const bank = b.bank && typeof b.bank === 'object' ? { holder: str(b.bank.holder, 120), acno: str(b.bank.acno, 20).replace(/\s/g, ''), ifsc: str(b.bank.ifsc, 11).toUpperCase(), bank: str(b.bank.bank, 80) } : null;
    const r = await numbered(k.c, 'dealer_application', 'DAP', n => db.query(`insert into dealer_application (company_id, number, firm, person, phone, email, gstin, pan, address, city, pin, state_code, tier, territory_id, bank, monthly, shop)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`, [k.c, n, firm, str(b.person, 80) || null, phone, email, gstin, pan, str(b.address, 300) || null, str(b.city, 60) || null, pin, gstin ? gstin.slice(0, 2) : str(b.state_code, 2) || null,
      ['distributor', 'dealer', 'retailer'].includes(b.tier) ? b.tier : 'dealer', terr, bank && (bank.acno || bank.ifsc) ? JSON.stringify(bank) : null, +b.monthly > 0 ? r2(+b.monthly) : null, str(b.shop, 200) || null]).then(x => x.rows[0]));
    for (const d of docs) await db.query(`insert into dealer_application_doc (application_id, kind, name, mime, bytes) values ($1,$2,$3,$4,$5)`, [r.row.id, d.kind, d.name, d.mime, d.buf]);
    await audit(db, req, 'dealer_application', r.row.id, 'insert', null, { number: r.number, firm, source: 'link' }); return { number: r.number }; }));

  const apps = async (c: string, id?: string) => (await db.query(`select a.id, a.number, a.firm, a.person, a.phone, a.email, a.gstin, a.pan, a.address, a.city, a.pin, a.state_code, a.tier, a.territory_id, t.name territory, a.bank, a.monthly::float monthly, a.shop,
      a.status, a.reason, a.dealer_id, to_char(a.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') date, u.name decided_by, (select coalesce(json_agg(json_build_object('id', x.id, 'kind', x.kind, 'name', x.name) order by x.created_at), '[]') from dealer_application_doc x where x.application_id = a.id) docs
    from dealer_application a left join dms_territory t on t.id = a.territory_id left join app_user u on u.id = a.decided_by where a.company_id = $1 ${id ? 'and a.id = $2' : ''} order by a.status = 'submitted' desc, a.created_at desc limit 300`, id ? [c, id] : [c])).rows;
  const checksOf = async (c: string, a: any) => { const dupLedger = a.gstin ? (await db.query(`select name from ledger where company_id = $1 and gstin = $2 limit 1`, [c, a.gstin])).rows[0]?.name ?? null : null;
    const dupApp = (await db.query(`select number from dealer_application where company_id = $1 and id <> $2 and status <> 'rejected' and ((gstin is not null and gstin = $3) or phone = $4) limit 1`, [c, a.id, a.gstin, a.phone])).rows[0]?.number ?? null;
    return kycChecks(a, { dupLedger: a.status === 'approved' ? null : dupLedger, dupApp, docs: a.docs.map((d: any) => d.kind) }); };
  app.get('/api/dealer-applications', h(async (req) => { const c = companyOf(req); const list = await apps(c); const out = [];
    for (const a of list) { const ch = a.status === 'submitted' ? await checksOf(c, a) : []; out.push({ ...a, bank: undefined, docs: a.docs.length, flags: ch.filter(x => !x.ok).length }); } return out; }));
  const appOf = async (c: string, id: string) => { const a = (await apps(c, id).catch(() => []))[0]; if (!a) throw new Bad('No application like that', 404); return a; };
  app.get('/api/dealer-applications/:id', h(async (req) => { const c = companyOf(req); const a = await appOf(c, req.params.id); return { ...a, checks: await checksOf(c, a) }; }));
  app.get('/api/dealer-applications/:id/doc/:doc', h(async (req, reply) => { const c = companyOf(req); await appOf(c, req.params.id);
    const d = (await db.query(`select name, mime, bytes from dealer_application_doc where id = $1 and application_id = $2`, [req.params.doc, req.params.id]).catch(() => ({ rows: [] }))).rows[0]; if (!d) throw new Bad('No document', 404);
    reply.header('content-type', d.mime).header('content-disposition', `inline; filename="${d.name.replace(/"/g, '')}"`).header('x-content-type-options', 'nosniff').header('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"); return reply.send(d.bytes); }));
  app.post('/api/dealer-applications/:id/approve', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const a = await appOf(c, req.params.id); const b: any = req.body || {};
    if (a.status !== 'submitted') throw new Bad(`${a.number} is already ${a.status}`, 409);
    const ch = await checksOf(c, a); const bad = ch.filter(x => !x.ok && x.key !== 'docs' && !(x.key === 'gstin' && !a.gstin));
    if (bad.length && b.override !== true) throw new Bad('Clear these first, or approve anyway with a note: ' + bad.map(x => x.text).join('; '), 422);
    if (bad.length && !str(b.note, 200)) throw new Bad('Say why it is approved despite the checks');
    const limit = b.credit_limit === '' || b.credit_limit == null ? null : +b.credit_limit; if (limit != null && !(limit >= 0)) throw new Bad('Credit limit cannot be negative');
    const terr = b.territory_id !== undefined ? b.territory_id || null : a.territory_id; if (terr && !(await db.query(`select 1 from dms_territory where id = $1 and company_id = $2`, [terr, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose a territory of this company');
    const tname = terr ? (await db.query(`select name from dms_territory where id = $1`, [terr])).rows[0].name : null;
    const sd = (await db.query(`select id from account_group where company_id = $1 and code = 'sd'`, [c])).rows[0]?.id;
    const ledger = await call(req, 'POST', '/api/ledgers', { name: a.firm, group_id: sd, gstin: a.gstin, pan: a.pan, state_code: a.state_code, is_bill_wise: true, party_type: 'customer', credit_limit: limit, credit_days: b.credit_days ?? null,
      contact: { person: a.person, phone: a.phone, email: a.email, address: a.address, city: a.city, pin: a.pin }, bank: a.bank, accept_gstin: bad.some(x => x.key === 'gstin') ? true : undefined });
    const tier = ['distributor', 'dealer', 'retailer'].includes(b.tier) ? b.tier : a.tier;
    // BUG-86: if the dealer cannot be made (wrong distributor, salesman...), take the new ledger away again so a retry does not clash with it.
    const d = await call(req, 'POST', '/api/dealers', { ledger_id: ledger.id, tier, parent_id: b.parent_id || null, territory: tname, salesman_id: b.salesman_id || null, min_order: +b.min_order || 0 })
      .catch(async e => { await call(req, 'DELETE', `/api/ledgers/${ledger.id}`).catch(() => {}); throw e; });
    if (terr) await db.query(`insert into dms_dealer_area (dealer_id, territory_id) values ($1,$2)`, [d.id, terr]);
    await db.query(`update dealer_application set status = 'approved', dealer_id = $2, decided_by = $3, decided_at = now(), reason = $4 where id = $1`, [a.id, d.id, req.user?.id ?? null, bad.length ? 'Approved despite: ' + str(b.note, 200) : null]);
    await audit(db, req, 'dealer_application', a.id, 'update', { status: 'submitted' }, { status: 'approved', ledger: a.firm, dealer_id: d.id }); return { dealer_id: d.id, ledger_id: ledger.id }; }));
  app.post('/api/dealer-applications/:id/reject', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const a = await appOf(c, req.params.id); const why = str(req.body?.reason, 200);
    if (a.status !== 'submitted') throw new Bad(`${a.number} is already ${a.status}`, 409); if (!why) throw new Bad('Give the reason');
    await db.query(`update dealer_application set status = 'rejected', reason = $2, decided_by = $3, decided_at = now() where id = $1`, [a.id, why, req.user?.id ?? null]);
    await audit(db, req, 'dealer_application', a.id, 'update', { status: 'submitted' }, { status: 'rejected', reason: why }); return { ok: true }; }));

  // ---------- DMS-06 territories and targets ----------
  const terrs = async (c: string) => (await db.query(`select t.id, t.code, t.name, t.level, t.parent_id, p.name parent, t.manager_id, s.name manager, (select count(*)::int from dms_dealer_area x where x.territory_id = t.id) dealers
    from dms_territory t left join dms_territory p on p.id = t.parent_id left join salesman s on s.id = t.manager_id where t.company_id = $1 order by t.code`, [c])).rows;
  const LEVEL: Record<string, number> = { zone: 0, region: 1, area: 2 };
  const cleanT = async (c: string, b: any, id?: string) => { const code = str(b.code, 20).toUpperCase(), name = str(b.name, 80); if (!code || !name) throw new Bad('Give the code and name');
    const level = LEVEL[b.level] != null ? b.level : 'area'; let parent = b.parent_id || null;
    if (parent) { const p = (await db.query(`select id, level from dms_territory where id = $1 and company_id = $2`, [parent, c]).catch(() => ({ rows: [] }))).rows[0]; if (!p) throw new Bad('Choose the territory above it');
      if (level === 'zone') throw new Bad('A zone is the top level: leave "Under" empty');   // UX-47
      if (LEVEL[p.level] >= LEVEL[level]) throw new Bad(`A ${level} must sit under a ${level === 'area' ? 'region or zone' : 'zone'}`);
      if (id) { let x: string | null = parent; for (let k = 0; x && k < 10; k++) { if (x === id) throw new Bad('A territory cannot sit under itself'); x = (await db.query(`select parent_id from dms_territory where id = $1`, [x])).rows[0]?.parent_id ?? null; } } }
    const mgr = b.manager_id || null; if (mgr && !(await db.query(`select 1 from salesman where id = $1 and company_id = $2`, [mgr, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose a salesman of this company');
    return { code, name, level, parent, mgr }; };
  app.get('/api/dms/territories', h(async (req) => terrs(companyOf(req))));
  app.post('/api/dms/territories', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = await cleanT(c, req.body || {});
    const r = (await db.query(`insert into dms_territory (company_id, code, name, level, parent_id, manager_id) values ($1,$2,$3,$4,$5,$6) returning id`, [c, v.code, v.name, v.level, v.parent, v.mgr])
      .catch(e => { if (e.code === '23505') throw new Bad(`Code ${v.code} is already used`, 409); throw e; })).rows[0];
    await audit(db, req, 'dms_territory', r.id, 'insert', null, v); return { id: r.id }; }));
  app.put('/api/dms/territories/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const old = (await terrs(c)).find((t: any) => t.id === req.params.id); if (!old) throw new Bad('No territory like that', 404);
    const v = await cleanT(c, { ...old, ...(req.body || {}) }, old.id);
    if (LEVEL[v.level] > LEVEL[old.level] && (await db.query(`select 1 from dms_territory where parent_id = $1`, [old.id])).rowCount) throw new Bad('Move the territories under it first');
    await db.query(`update dms_territory set code=$2, name=$3, level=$4, parent_id=$5, manager_id=$6 where id = $1`, [old.id, v.code, v.name, v.level, v.parent, v.mgr]).catch(e => { if (e.code === '23505') throw new Bad(`Code ${v.code} is already used`, 409); throw e; });
    await audit(db, req, 'dms_territory', old.id, 'update', old, v); return { ok: true }; }));
  app.delete('/api/dms/territories/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const old = (await terrs(c)).find((t: any) => t.id === req.params.id); if (!old) throw new Bad('No territory like that', 404);
    if (old.dealers) throw new Bad(`${old.dealers} dealers are in ${old.name}: move them first`, 409); if ((await db.query(`select 1 from dms_territory where parent_id = $1`, [old.id])).rowCount) throw new Bad('Territories sit under it: move them first', 409);
    await db.query(`delete from dms_territory where id = $1`, [old.id]); await audit(db, req, 'dms_territory', old.id, 'delete', old, null); return { ok: true }; }));
  app.put('/api/dms/dealer-area', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const d = await dealerOf(c, b.dealer_id);
    if (!b.territory_id) { await db.query(`delete from dms_dealer_area where dealer_id = $1`, [d.id]); await audit(db, req, 'dealer', d.id, 'update', null, { territory: null }); return { ok: true }; }
    const t = (await db.query(`select id, name from dms_territory where id = $1 and company_id = $2`, [b.territory_id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!t) throw new Bad('Choose a territory');
    await db.query(`insert into dms_dealer_area (dealer_id, territory_id) values ($1,$2) on conflict (dealer_id) do update set territory_id = excluded.territory_id`, [d.id, t.id]);
    await db.query(`update dealer set territory = $2 where id = $1`, [d.id, t.name]);
    await audit(db, req, 'dealer', d.id, 'update', null, { territory: t.name }); return { ok: true }; }));

  const targets = async (c: string, month: string) => { const from = month + '-01', to = monthEnd(month);
    const ds = (await db.query(`select d.id dealer_id, l.name, d.tier, d.ledger_id, x.territory_id, t.name territory, coalesce(g.primary_value, 0)::float t_primary, coalesce(g.secondary_value, 0)::float t_secondary,
        coalesce((select sum(case when vt.base_type = 'sales' then 1 else -1 end * vi.taxable) from voucher_item vi join voucher v on v.id = vi.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
          where v.company_id = d.company_id and v.party_ledger_id = d.ledger_id and v.status = 'posted' and not v.is_optional and vt.base_type in ('sales','creditnote') and v.date between $2 and $3), 0)::float "primary",
        coalesce((select sum(value) from dealer_sale s where s.dealer_id = d.id and s.date between $2 and $3), 0)::float secondary
      from dealer d join ledger l on l.id = d.ledger_id left join dms_dealer_area x on x.dealer_id = d.id left join dms_territory t on t.id = x.territory_id left join dms_target g on g.dealer_id = d.id and g.month = $2
      where d.company_id = $1 and d.status <> 'closed' order by t.name nulls last, l.name`, [c, from, to])).rows.map((r: any) => ({ ...r, primary: r2(r.primary), secondary: r2(r.secondary), pct: r.t_primary > 0 ? Math.round(r.primary / r.t_primary * 100) : null }));
    const ts = await terrs(c); const own = new Map((await db.query(`select territory_id, primary_value::float p, secondary_value::float s from dms_target where company_id = $1 and month = $2 and territory_id is not null`, [c, from])).rows.map((r: any) => [r.territory_id, r]));
    const roll = rollUp(ts, ds);
    return { month, from, to, dealers: ds, territories: ts.map((t: any) => { const r = roll[t.id]; const o: any = own.get(t.id);
      const tp = o ? o.p : r.t_primary, tsec = o ? o.s : r.t_secondary; return { ...t, ...r, t_primary: tp, t_secondary: tsec, own_target: !!o, pct: tp > 0 ? Math.round(r.primary / tp * 100) : null }; }),
      total: { primary: r2(ds.reduce((a: number, d: any) => a + d.primary, 0)), secondary: r2(ds.reduce((a: number, d: any) => a + d.secondary, 0)), t_primary: r2(ds.reduce((a: number, d: any) => a + d.t_primary, 0)) } }; };
  const thisMonth = () => todayIst().slice(0, 7);
  app.get('/api/dms/targets', h(async (req) => targets(companyOf(req), isMonth(req.query?.month) ? req.query.month : thisMonth())));
  app.put('/api/dms/targets', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; if (!isMonth(b.month)) throw new Bad('Choose the month'); const m = b.month + '-01'; let n = 0;
    for (const r of Array.isArray(b.rows) ? b.rows : []) { const p = r2(+r.primary_value || 0), s = r2(+r.secondary_value || 0); if (p < 0 || s < 0) throw new Bad('Targets cannot be negative');
      if (r.dealer_id) { await dealerOf(c, r.dealer_id);
        if (!p && !s) await db.query(`delete from dms_target where company_id = $1 and month = $2 and dealer_id = $3`, [c, m, r.dealer_id]);
        else await db.query(`insert into dms_target (company_id, month, dealer_id, primary_value, secondary_value) values ($1,$2,$3,$4,$5) on conflict (company_id, month, dealer_id) where dealer_id is not null do update set primary_value = excluded.primary_value, secondary_value = excluded.secondary_value`, [c, m, r.dealer_id, p, s]); n++; }
      else if (r.territory_id) { if (!(await db.query(`select 1 from dms_territory where id = $1 and company_id = $2`, [r.territory_id, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose a territory');
        if (!p && !s) await db.query(`delete from dms_target where company_id = $1 and month = $2 and territory_id = $3`, [c, m, r.territory_id]);
        else await db.query(`insert into dms_target (company_id, month, territory_id, primary_value, secondary_value) values ($1,$2,$3,$4,$5) on conflict (company_id, month, territory_id) where territory_id is not null do update set primary_value = excluded.primary_value, secondary_value = excluded.secondary_value`, [c, m, r.territory_id, p, s]); n++; } }
    await audit(db, req, 'company', c, 'update', null, { dms_targets: b.month, rows: n }); return { rows: n }; }));
  app.post('/api/dms/targets/copy', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; if (!isMonth(b.month)) throw new Bad('Choose the month');
    const m = b.month + '-01'; const prev = new Date(Date.UTC(+b.month.slice(0, 4), +b.month.slice(5, 7) - 2, 1)).toISOString().slice(0, 10); const up = 1 + (+b.growth_pct || 0) / 100;
    if ((await db.query(`select 1 from dms_target where company_id = $1 and month = $2`, [c, m])).rowCount) throw new Bad('This month already has targets', 409);
    const r = await db.query(`insert into dms_target (company_id, month, dealer_id, territory_id, primary_value, secondary_value) select company_id, $2, dealer_id, territory_id, round(primary_value * $4, 0), round(secondary_value * $4, 0) from dms_target where company_id = $1 and month = $3`, [c, m, prev, up]);
    if (!r.rowCount) throw new Bad('Last month has no targets to copy'); await audit(db, req, 'company', c, 'update', null, { dms_targets_copied: b.month, rows: r.rowCount }); return { rows: r.rowCount }; }));

  // ---------- DMS-07 dealer returns ----------
  const returns = async (c: string, o: { id?: string; dealer?: string } = {}) => (await db.query(`select r.id, r.number, r.dealer_id, l.name dealer, to_char(r.date,'YYYY-MM-DD') date, r.lines, r.note, r.source, r.status, r.reason, r.notes, u.name decided_by
    from dealer_return r join dealer d on d.id = r.dealer_id join ledger l on l.id = d.ledger_id left join app_user u on u.id = r.decided_by where r.company_id = $1 ${o.id ? 'and r.id = $2' : o.dealer ? 'and r.dealer_id = $2' : ''} order by r.created_at desc limit 300`, o.id ? [c, o.id] : o.dealer ? [c, o.dealer] : [c])).rows;
  const addReturn = async (c: string, d: any, b: any, source: string) => { const ws = Array.isArray(b.lines) ? b.lines.filter((l: any) => +l?.qty > 0) : []; if (!ws.length) throw new Bad('Give the items and quantities going back');
    const it = await items(c, ws.map((l: any) => l.item_id)); const lines = ws.map((l: any) => { const i: any = it.get(l.item_id); if (!i) throw new Bad('Choose the items going back');
      return { item_id: i.id, item: i.name, uqc: i.uqc, qty: r3(+l.qty), reason: RET_WHY.includes(l.reason) ? l.reason : 'damaged' }; });
    const date = isDate(b.date) && b.date <= todayIst() ? b.date : todayIst();
    const r = await numbered(c, 'dealer_return', 'DR', n => db.query(`insert into dealer_return (company_id, number, dealer_id, date, lines, note, source) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, n, d.id, date, JSON.stringify(lines), str(b.note, 300) || null, source]).then(x => x.rows[0]));
    return { id: r.row.id, number: r.number }; };
  /** Invoice lines this dealer can still return, newest invoice first, inside the credit-note time limit. */
  const returnableLines = async (c: string, ledger: string, itemIds: string[], on: string) => (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, json_agg(json_build_object('line_no', vi.line_no, 'item_id', vi.item_id, 'left',
      (vi.qty - coalesce((select sum(r.qty) from voucher_item r join voucher rv on rv.id = r.voucher_id where rv.doc->'against'->>'id' = v.id::text and rv.status = 'posted' and r.line_no = vi.line_no), 0))::float) order by vi.line_no) lines
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id
    where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'sales' and v.status = 'posted' and v.doc is not null and vi.item_id = any($3::uuid[]) and v.date <= $4
    group by v.id order by v.date desc, v.number desc limit 200`, [c, ledger, itemIds, on])).rows.filter((v: any) => noteDeadline(v.date) >= on);
  app.get('/api/dealer-returns', h(async (req) => returns(companyOf(req), { dealer: req.query?.dealer_id || undefined })));
  app.post('/api/dealer-returns', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const d = await dealerOf(c, req.body?.dealer_id); const r = await addReturn(c, d, req.body || {}, 'office');
    await audit(db, req, 'dealer_return', r.id, 'insert', null, { number: r.number, dealer: d.name }); return r; }));
  app.get('/api/dealer-returns/:id/plan', h(async (req) => { const c = companyOf(req); const r = (await returns(c, { id: req.params.id }).catch(() => []))[0]; if (!r) throw new Bad('No return like that', 404);
    const d = await dealerOf(c, r.dealer_id); const inv = await returnableLines(c, d.ledger_id, r.lines.map((l: any) => l.item_id), todayIst());
    const p = allocateReturn(r.lines, inv); const it = await items(c, p.short.map(s => s.item_id)); return { plans: p.plans, short: p.short.map(s => ({ ...s, item: (it.get(s.item_id) as any)?.name })) }; }));
  app.post('/api/dealer-returns/:id/:act', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const r = (await returns(c, { id: req.params.id }).catch(() => []))[0]; if (!r) throw new Bad('No return like that', 404);
    const act = req.params.act; const b: any = req.body || {};
    if (act === 'approve' || act === 'reject') { if (r.status !== 'requested') throw new Bad(`${r.number} is already ${r.status}`, 409); const why = str(b.reason, 200); if (act === 'reject' && !why) throw new Bad('Give the reason');
      await db.query(`update dealer_return set status = $2, reason = $3, decided_by = $4 where id = $1`, [r.id, act === 'approve' ? 'approved' : 'rejected', why || null, req.user?.id ?? null]);
      await audit(db, req, 'dealer_return', r.id, 'update', { status: r.status }, { status: act === 'approve' ? 'approved' : 'rejected', reason: why || null }); return { ok: true }; }
    if (act !== 'credit') throw new Bad('Unknown action', 404); if (r.status !== 'approved') throw new Bad(r.status === 'credited' ? `${r.number} is already credited` : 'Approve the return first', 409);
    const date = isDate(b.date) ? b.date : todayIst(); const d = await dealerOf(c, r.dealer_id);
    const p = allocateReturn(r.lines, await returnableLines(c, d.ledger_id, r.lines.map((l: any) => l.item_id), date));
    if (p.short.length) { const it = await items(c, p.short.map(s => s.item_id)); throw new Bad('Not enough billed to this dealer to take back: ' + p.short.map(s => `${(it.get(s.item_id) as any)?.name ?? 'item'} ${s.qty}`).join(', '), 409); }
    const made: any[] = [];
    for (const pl of p.plans) { const v = await call(req, 'POST', '/api/returns', { against_id: pl.invoice_id, date, reason: `Dealer return ${r.number}: ${[...new Set(r.lines.map((l: any) => l.reason))].join(', ')}`, lines: pl.lines });
      made.push({ id: v.id, number: v.number, invoice: pl.number, amount: v.total ?? null });
      await db.query(`update dealer_return set notes = $2 where id = $1`, [r.id, JSON.stringify(made)]); }
    await db.query(`update dealer_return set status = 'credited', decided_by = coalesce(decided_by, $2) where id = $1`, [r.id, req.user?.id ?? null]);
    await audit(db, req, 'dealer_return', r.id, 'update', { status: 'approved' }, { status: 'credited', notes: made.map(m => m.number) }); return { notes: made }; }));

  // ---------- DMS-08 dealer account and payments ----------
  const statement = async (c: string, d: any, from: string, to: string) => {
    const ob = (await db.query(`select (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id and b.date < $2), 0))::float v from ledger l where l.id = $1`, [d.ledger_id, from])).rows[0].v;
    let bal = r2(ob); const rows = (await db.query(`select to_char(b.date,'YYYY-MM-DD') date, b.number, b.base_type, sum(b.dr)::float dr, sum(b.cr)::float cr from book_line b where b.ledger_id = $1 and b.company_id = $2 and b.date between $3 and $4 group by b.voucher_id, b.date, b.number, b.base_type order by b.date, b.number`, [d.ledger_id, c, from, to])).rows
      .map((r: any) => { bal = r2(bal + r.dr - r.cr); return { ...r, balance: bal }; });
    return { from, to, opening: r2(ob), rows, closing: bal }; };
  const billsOf = async (d: any) => { const cd = (await db.query(`select credit_days from ledger where id = $1`, [d.ledger_id])).rows[0]?.credit_days ?? null; const on = todayIst();
    return (await pendingBills(db, d.ledger_id).catch(() => [] as any[])).filter((b: any) => b.pending > 0.004).map((b: any) => { const bd = ymd(b.bill_date)!; const due = ymd(b.due_date) || (cd != null ? addDays(bd, cd) : null);
      return { bill: b.bill_name, date: bd, due, pending: r2(b.pending), late_days: due && due < on ? Math.round((Date.parse(on) - Date.parse(due)) / 864e5) : 0 }; }); };
  const pays = async (c: string, o: { id?: string; dealer?: string } = {}) => (await db.query(`select p.id, p.number, p.dealer_id, l.name dealer, to_char(p.date,'YYYY-MM-DD') date, p.amount::float amount, p.mode, p.utr, p.note, p.source, p.status, p.reason, p.voucher_id, v.number voucher
    from dealer_payment_note p join dealer d on d.id = p.dealer_id join ledger l on l.id = d.ledger_id left join voucher v on v.id = p.voucher_id where p.company_id = $1 ${o.id ? 'and p.id = $2' : o.dealer ? 'and p.dealer_id = $2' : ''} order by p.status = 'reported' desc, p.date desc, p.number desc limit 300`, o.id ? [c, o.id] : o.dealer ? [c, o.dealer] : [c])).rows;
  const addPay = async (c: string, d: any, b: any, source: string) => { const amount = r2(+b.amount || 0); if (!(amount > 0)) throw new Bad('Give the amount paid');
    const mode = MODES.includes(b.mode) ? b.mode : null; if (!mode) throw new Bad('Choose how it was paid'); const utr = str(b.utr, 30).toUpperCase().replace(/\s/g, '') || null;
    if (mode !== 'cash' && !utr) throw new Bad(mode === 'cheque' ? 'Give the cheque number' : 'Give the UTR or reference number');
    const date = isDate(b.date) ? b.date : todayIst(); if (date > todayIst()) throw new Bad('The date is still ahead');
    const r = await numbered(c, 'dealer_payment_note', 'PN', n => db.query(`insert into dealer_payment_note (company_id, number, dealer_id, date, amount, mode, utr, note, source) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [c, n, d.id, date, amount, mode, utr, str(b.note, 200) || null, source]).then(x => x.rows[0])
      .catch(e => { if (e.code === '23505' && /utr/.test(e.constraint || '')) throw new Bad(`Payment ${utr} is already noted`, 409); throw e; }));
    return { id: r.row.id, number: r.number }; };
  app.get('/api/dealer-payments', h(async (req) => pays(companyOf(req), { dealer: req.query?.dealer_id || undefined })));
  app.post('/api/dealer-payments', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const d = await dealerOf(c, req.body?.dealer_id); const r = await addPay(c, d, req.body || {}, req.body?.source === 'field' ? 'field' : 'office');
    await audit(db, req, 'dealer_payment_note', r.id, 'insert', null, { number: r.number, dealer: d.name }); return r; }));
  app.get('/api/dealer-payments/:id/plan', h(async (req) => { const c = companyOf(req); const p = (await pays(c, { id: req.params.id }).catch(() => []))[0]; if (!p) throw new Bad('No payment like that', 404);
    const d = await dealerOf(c, p.dealer_id); const bills = await billsOf(d); return { bills, refs: allocateReceipt(p.amount, bills.map(b => ({ bill_name: b.bill, bill_date: b.date, pending: b.pending }))) }; }));
  app.post('/api/dealer-payments/:id/:act', h(async (req) => { const c = companyOf(req); const p = (await pays(c, { id: req.params.id }).catch(() => []))[0]; if (!p) throw new Bad('No payment like that', 404); const b: any = req.body || {};
    if (p.status !== 'reported') throw new Bad(`${p.number} is already ${p.status}`, 409);
    if (req.params.act === 'reject') { mustEdit(req, 'sales'); const why = str(b.reason, 200); if (!why) throw new Bad('Give the reason, e.g. not in the bank statement');
      await db.query(`update dealer_payment_note set status = 'rejected', reason = $2, decided_by = $3 where id = $1`, [p.id, why, req.user?.id ?? null]);
      await audit(db, req, 'dealer_payment_note', p.id, 'update', { status: 'reported' }, { status: 'rejected', reason: why }); return { ok: true }; }
    if (req.params.act !== 'book') throw new Bad('Unknown action', 404); mustEdit(req);
    const bank = (await db.query(`select l.id, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [b.bank_ledger_id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!bank || !['bank', 'cash', 'bod'].includes(bank.code)) throw new Bad(p.mode === 'cash' ? 'Choose the cash or bank ledger it went into' : 'Choose the bank account it reached');
    const d = await dealerOf(c, p.dealer_id); const bills = await billsOf(d); const refs = allocateReceipt(p.amount, bills.map(x => ({ bill_name: x.bill, bill_date: x.date, pending: x.pending })));
    const v = await call(req, 'POST', '/api/vouchers', { type: 'receipt', date: isDate(b.date) ? b.date : p.date, narration: `${d.name}: ${p.mode.toUpperCase()}${p.utr ? ' ' + p.utr : ''} (${p.number})`,
      lines: [{ ledger_id: bank.id, dr: p.amount }, { ledger_id: d.ledger_id, cr: p.amount, bills: refs }] });
    await db.query(`update dealer_payment_note set status = 'booked', voucher_id = $2, decided_by = $3 where id = $1`, [p.id, v.id, req.user?.id ?? null]);
    await audit(db, req, 'dealer_payment_note', p.id, 'update', { status: 'reported' }, { status: 'booked', voucher: v.number }); return { voucher: v.number, voucher_id: v.id, refs }; }));

  // dealer's private link: account, payment intimation, return request
  app.get('/api/portal/dealer/:token/account', h(async (req) => { const d = await linkDealer(req.params.token); const to = todayIst(); const from = isDate(req.query?.from) && req.query.from <= to ? req.query.from : addDays(to, -89);
    return { statement: await statement(d.c, d, from, to), bills: await billsOf(d),
      payments: (await pays(d.c, { dealer: d.id })).slice(0, 20).map((p: any) => ({ number: p.number, date: p.date, amount: p.amount, mode: p.mode, utr: p.utr, status: p.status, reason: p.status === 'rejected' ? p.reason : null, voucher: p.voucher })),
      returns: (await returns(d.c, { dealer: d.id })).slice(0, 20).map((r: any) => ({ number: r.number, date: r.date, lines: r.lines.map((l: any) => ({ item: l.item, qty: l.qty, reason: l.reason })), status: r.status, reason: r.status === 'rejected' ? r.reason : null, notes: r.notes.map((n: any) => n.number) })) }; }));
  const tooMany = async (table: string, d: any) => (await db.query(`select count(*)::int n from ${table} where dealer_id = $1 and source = 'link' and created_at > now() - interval '1 hour'`, [d.id])).rows[0].n >= 10;
  app.post('/api/portal/dealer/:token/payment', h(async (req) => { const d = await linkDealer(req.params.token); if (await tooMany('dealer_payment_note', d)) throw new Bad('Too many in an hour: call the office', 429);
    const r = await addPay(d.c, d, req.body || {}, 'link'); await audit(db, req, 'dealer_payment_note', r.id, 'insert', null, { number: r.number, dealer: d.name, source: 'link' }); return { number: r.number }; }));
  app.post('/api/portal/dealer/:token/return', h(async (req) => { const d = await linkDealer(req.params.token); if (await tooMany('dealer_return', d)) throw new Bad('Too many in an hour: call the office', 429);
    const r = await addReturn(d.c, d, req.body || {}, 'link'); await audit(db, req, 'dealer_return', r.id, 'insert', null, { number: r.number, dealer: d.name, source: 'link' }); return { number: r.number }; }));
  app.get('/api/dealers/:id/statement', h(async (req) => { const c = companyOf(req); const d = await dealerOf(c, req.params.id); const to = isDate(req.query?.to) ? req.query.to : todayIst(); const from = isDate(req.query?.from) ? req.query.from : addDays(to, -89);
    return { dealer: d.name, ...(await statement(c, d, from, to)), bills: await billsOf(d) }; }));

  app.get('/api/dms/more-summary', h(async (req) => { const c = companyOf(req);
    const n = (await db.query(`select (select count(*)::int from dealer_application where company_id = $1 and status = 'submitted') apps,
      (select count(*)::int from dealer_return where company_id = $1 and status in ('requested','approved')) returns,
      (select count(*)::int from dealer_payment_note where company_id = $1 and status = 'reported') pays, (select coalesce(sum(amount), 0)::float from dealer_payment_note where company_id = $1 and status = 'reported') pay_amt,
      (select count(*)::int from dms_territory where company_id = $1) territories`, [c])).rows[0];
    const t = await targets(c, thisMonth()); return { ...n, month: t.month, primary: t.total.primary, t_primary: t.total.t_primary, pct: t.total.t_primary > 0 ? Math.round(t.total.primary / t.total.t_primary * 100) : null }; }));
}
