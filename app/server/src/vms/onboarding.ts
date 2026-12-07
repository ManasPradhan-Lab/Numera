// VMS-01 Supplier registration and onboarding (Vendors › Onboarding: VON1 Supplier Applications, VRL1 Registration Links).
// Suppliers register through the company's open link or a personal invite: firm, constitution, GSTIN, PAN, Udyam, bank,
// categories and a short questionnaire, documents, code of conduct and a related-party declaration. Numera checks the
// details; the application then needs 1 to 3 approvals (purchase, finance, owner), each by a different person. The last
// approval makes the supplier in the books (books.ts), the vendor profile with its documents and, if asked, the portal login.
// An application can be sent back; the supplier fixes it from its own status link and sends it again.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { createHash, randomBytes } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst, GSTIN, PAN } from '../routes/common.ts';
import { fileOf } from '../routes/vendors.ts';
import { gstinProblem } from '../../../shared/gstin.ts';
import { books } from './books.ts';

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const r2 = (n: number) => Math.round(n * 100) / 100;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const REG_DOCS: Record<string, string> = { gst: 'GST registration certificate', pan: 'PAN card', cheque: 'Cancelled cheque / bank letter', msme: 'Udyam (MSME) certificate', iso: 'ISO / quality certificate', other: 'Other' };
export const CONSTITUTION: Record<string, string> = { proprietor: 'Proprietorship', partnership: 'Partnership', llp: 'LLP', pvt_ltd: 'Private limited', public_ltd: 'Public limited', huf: 'HUF', trust: 'Trust / society', other: 'Other' };
export const DEFAULT_CATEGORIES = ['Raw material', 'Packing material', 'Consumables', 'Spares and tools', 'Capital goods', 'Services', 'Transport', 'Job work', 'Trading goods'];
export const DEFAULT_COC = 'We will supply honestly and as ordered, follow the law (GST, labour, environment), not offer gifts or favours to your staff, keep your information confidential and tell you of any conflict of interest.';
const ROLES: Record<string, string[]> = { purchase: ['owner', 'accountant', 'purchase'], finance: ['owner', 'accountant'], owner: ['owner'], final: ['owner', 'accountant'] };
export const STEP_NAMES: Record<string, string> = { purchase: 'Purchase check', finance: 'Finance approval', owner: 'Owner approval', final: 'Approval' };

/** The approval steps for a company setting of 1, 2 or 3 steps. */
export const stepsFor = (n: number) => n <= 1 ? ['final'] : n === 2 ? ['purchase', 'finance'] : ['purchase', 'finance', 'owner'];

/** Who may take the next step: right role, and not someone who already approved an earlier step of this application. */
export function canApprove(steps: string[], done: number, role: string, userId: string, history: { by_id?: string; act: string }[]) {
  const s = steps[done]; if (!s) return { ok: false, why: 'Nothing left to approve' };
  if (!ROLES[s].includes(role)) return { ok: false, why: `${STEP_NAMES[s]} needs ${ROLES[s].join(' or ')}` };
  if (history.some(x => x.act === 'approve' && x.by_id === userId)) return { ok: false, why: 'You approved an earlier step: a different person must take this one' };
  return { ok: true, why: '' };
}

/** Rough match of the bank account holder's name to the firm's name (words in common, ignoring M/s, Pvt, Ltd...). */
export function nameMatch(a: string, b: string) {
  const w = (s: string) => new Set(s.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(x => x.length > 1 && !['MS', 'M', 'PVT', 'PRIVATE', 'LTD', 'LIMITED', 'LLP', 'CO', 'AND', 'THE', 'INDIA', 'ENTERPRISES', 'ENTERPRISE'].includes(x)));
  const A = w(a), B = w(b); if (!A.size || !B.size) return 0;
  let n = 0; for (const x of A) if (B.has(x)) n++;
  return Math.round(n / Math.min(A.size, B.size) * 100);
}

type Check = { key: string; ok: boolean; text: string };
/** Checks on a supplier application. dup: a supplier in the books holding the same GSTIN/PAN/bank; dupApp: another open application. */
export function supplierChecks(a: { firm: string; gstin?: string | null; pan?: string | null; state_code?: string | null; phone?: string | null; email?: string | null; udyam_no?: string | null; msme_type?: string | null; bank?: any; related?: boolean; related_note?: string | null; coc?: boolean },
  o: { dup?: { name: string; by: string } | null; dupApp?: string | null; docs: string[] }): Check[] {
  const out: Check[] = []; const g = (a.gstin || '').toUpperCase(), p = (a.pan || '').toUpperCase();
  if (g) { const bad = !GSTIN.test(g) ? 'not in the GSTIN format' : gstinProblem(g); out.push({ key: 'gstin', ok: !bad, text: bad ? `GSTIN ${g}: ${bad}` : `GSTIN ${g} passes the check character` }); }
  else out.push({ key: 'gstin', ok: false, text: 'No GSTIN: bills will be from an unregistered supplier (reverse charge may apply, no ITC)' });
  if (p) out.push({ key: 'pan', ok: PAN.test(p) && (!g || g.slice(2, 12) === p), text: !PAN.test(p) ? `PAN ${p} is not in the PAN format` : g && g.slice(2, 12) !== p ? `PAN ${p} is not the PAN inside the GSTIN (${g.slice(2, 12)})` : `PAN ${p} matches` });
  else out.push({ key: 'pan', ok: false, text: 'No PAN: TDS will be at the higher no-PAN rate' });
  if (g && a.state_code && a.state_code !== g.slice(0, 2)) out.push({ key: 'state', ok: false, text: `State ${a.state_code} given, but the GSTIN is for state ${g.slice(0, 2)}` });
  if (a.phone && !/^[6-9]\d{9}$/.test(a.phone)) out.push({ key: 'phone', ok: false, text: `Mobile ${a.phone} is not a 10-digit Indian mobile` });
  if (a.udyam_no) { const u = a.udyam_no.toUpperCase(); const okU = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(u);
    out.push({ key: 'udyam', ok: okU && !!a.msme_type, text: !okU ? `Udyam ${u} is not like UDYAM-MH-26-0012345` : !a.msme_type ? `Udyam ${u}: say micro, small or medium` : `Udyam ${u}, ${a.msme_type}: ${a.msme_type === 'medium' ? 'no 45-day rule' : 'pay within 45 days (MSMED Act s.15, 43B(h))'}` }); }
  const b = a.bank || {};
  if (!b.acno || !b.ifsc) out.push({ key: 'bank', ok: false, text: 'Bank account and IFSC not given' });
  else { const probs: string[] = []; if (!/^\d{9,18}$/.test(String(b.acno))) probs.push(`account number ${b.acno} should be 9 to 18 digits`); if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(b.ifsc).toUpperCase())) probs.push(`IFSC ${b.ifsc} is not in the IFSC format`);
    const m = b.holder ? nameMatch(b.holder, a.firm) : 0; if (b.holder && m < 50) probs.push(`account holder "${b.holder}" does not look like "${a.firm}"`);
    out.push({ key: 'bank', ok: !probs.length, text: probs.length ? 'Bank: ' + probs.join('; ') : `Bank ${b.ifsc} ·${String(b.acno).slice(-4)} in the firm's name (confirm by a small test payment before the first big one)` }); }
  out.push({ key: 'dup', ok: !o.dup && !o.dupApp, text: o.dup ? `Same ${o.dup.by} as the supplier "${o.dup.name}" already in the books` : o.dupApp ? `Another open application ${o.dupApp} has the same GSTIN, PAN, mobile or bank account` : 'Not already a supplier' });
  if (a.related) out.push({ key: 'related', ok: false, text: `Declared a related party / conflict of interest: ${a.related_note || 'no details'}` });
  out.push({ key: 'coc', ok: !!a.coc, text: a.coc ? 'Accepted the code of conduct' : 'Has not accepted the code of conduct' });
  const need = ['pan', 'cheque', ...(g ? ['gst'] : []), ...(a.udyam_no ? ['msme'] : [])]; const miss = need.filter(k => !o.docs.includes(k));
  out.push({ key: 'docs', ok: !miss.length, text: miss.length ? 'Missing: ' + miss.map(k => REG_DOCS[k]).join(', ') : 'Needed documents attached' });
  return out;
}

/** Parses and validates what the supplier sent (new or corrected application). */
function readForm(b: any, cats: string[]) {
  const firm = str(b.firm, 120); if (!firm) throw new Bad('Give the name of your firm');
  const phone = str(b.phone, 15).replace(/\D/g, '').slice(-10); if (!/^[6-9]\d{9}$/.test(phone)) throw new Bad('Give a 10-digit mobile number');
  const email = str(b.email, 120).toLowerCase(); if (!EMAIL.test(email)) throw new Bad('Give an e-mail: orders and payment advice go there');
  const gstin = str(b.gstin, 15).toUpperCase() || null; if (gstin && !GSTIN.test(gstin)) throw new Bad('GSTIN is 15 characters, like 21AABCS1234F1Z5');
  const pan = str(b.pan, 10).toUpperCase() || (gstin ? gstin.slice(2, 12) : null); if (pan && !PAN.test(pan)) throw new Bad('PAN is 10 characters, like AABCS1234F');
  const udyam = str(b.udyam_no, 19).toUpperCase() || null; if (udyam && !/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(udyam)) throw new Bad('Udyam number looks like UDYAM-MH-26-0012345');
  const msme = ['micro', 'small', 'medium'].includes(b.msme_type) ? b.msme_type : null; if (udyam && !msme) throw new Bad('Say whether the Udyam registration is micro, small or medium');
  const pin = str(b.pin, 6) || null; if (pin && !/^[1-9]\d{5}$/.test(pin)) throw new Bad('PIN code has 6 digits');
  const categories = (Array.isArray(b.categories) ? b.categories : []).map((x: any) => str(x, 60)).filter((x: string) => cats.includes(x)).slice(0, 10);
  if (!categories.length) throw new Bad('Choose at least one category you supply');
  if (b.coc !== true) throw new Bad('Read and accept the code of conduct');
  if (b.related === true && !str(b.related_note, 300)) throw new Bad('Tell us who the related person is');
  const bank = b.bank && typeof b.bank === 'object' ? { holder: str(b.bank.holder, 120), acno: str(b.bank.acno, 20).replace(/\s/g, ''), ifsc: str(b.bank.ifsc, 11).toUpperCase(), bank: str(b.bank.bank, 80), branch: str(b.bank.branch, 80) } : null;
  if (!bank?.acno || !bank.ifsc) throw new Bad('Give the bank account and IFSC where you want to be paid');
  const turnover = b.turnover === '' || b.turnover == null ? null : +b.turnover; if (turnover != null && !(turnover >= 0)) throw new Bad('Turnover cannot be negative');
  const years = b.years === '' || b.years == null ? null : Math.round(+b.years); if (years != null && !(years >= 0 && years < 200)) throw new Bad('Years in business looks wrong');
  return { firm, constitution: CONSTITUTION[b.constitution] ? b.constitution : null, person: str(b.person, 80) || null, phone, email, gstin, pan, udyam_no: udyam, msme_type: msme, address: str(b.address, 300) || null, city: str(b.city, 60) || null, pin,
    state_code: gstin ? gstin.slice(0, 2) : (/^\d{2}$/.test(str(b.state_code, 2)) ? str(b.state_code, 2) : null), categories, products: str(b.products, 500) || null, turnover: turnover == null ? null : r2(turnover), years,
    capacity: str(b.capacity, 300) || null, certifications: str(b.certifications, 300) || null, client_refs: str(b.client_refs, 300) || null, bank, related: b.related === true, related_note: b.related === true ? str(b.related_note, 300) : null };
}
function readDocs(b: any) {
  return (Array.isArray(b.docs) ? b.docs : []).slice(0, 8).map((d: any) => { if (!REG_DOCS[d?.kind]) throw new Bad('Say which document each file is'); const f = fileOf(d); if (f.buf.length > 2097152) throw new Bad(`${f.name} is larger than 2 MB`);
    return { kind: d.kind, expires_on: isDate(d.expires_on) ? d.expires_on : null, ...f }; });
}

export const VMS_ONBOARD_OPEN = ['/api/portal/supplier-reg/:token', '/api/portal/supplier-app/:token'];

export function registerVmsOnboarding(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const setting = async (c: string) => { const s = (await db.query(`select steps, coc_text, categories from vms_setting where company_id = $1`, [c])).rows[0];
    return { steps: s?.steps ?? 2, coc_text: s?.coc_text || DEFAULT_COC, categories: s?.categories?.length ? s.categories : DEFAULT_CATEGORIES }; };
  const nextNo = async (c: string) => `SRG/${String(+(await db.query(`select coalesce(max((regexp_match(number, '(\\d+)$'))[1]::int), 0) n from supplier_application where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0')}`;

  // ---------- settings ----------
  app.get('/api/vms/settings', h(async (req) => ({ ...(await setting(companyOf(req))), default_categories: DEFAULT_CATEGORIES, default_coc: DEFAULT_COC })));
  app.put('/api/vms/settings', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {};
    const steps = [1, 2, 3].includes(+b.steps) ? +b.steps : 2; const cats = (Array.isArray(b.categories) ? b.categories : []).map((x: any) => str(x, 60)).filter(Boolean).slice(0, 40);
    if (b.categories && !cats.length) throw new Bad('Keep at least one category');
    const before = await setting(c);
    await db.query(`insert into vms_setting (company_id, steps, coc_text, categories) values ($1,$2,$3,$4) on conflict (company_id) do update set steps = $2, coc_text = $3, categories = $4, updated_at = now()`,
      [c, steps, str(b.coc_text, 3000) || null, cats.length ? cats : before.categories]);
    await audit(db, req, 'vms_setting', c, 'update', before, { steps, categories: cats.length ? cats : before.categories }); return setting(c); }));

  // ---------- registration links ----------
  app.get('/api/vms/reg-links', h(async (req) => (await db.query(`select k.id, k.kind, k.firm, k.email, to_char(k.expires,'YYYY-MM-DD') expires, k.used_at is not null used, k.revoked_at is not null revoked,
      to_char(k.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') made_on, (select count(*)::int from supplier_application a where a.link_id = k.id) applications
    from supplier_reg_link k where k.company_id = $1 order by k.revoked_at is null desc, k.created_at desc limit 200`, [companyOf(req)])).rows));
  app.post('/api/vms/reg-links', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {}; const kind = b.kind === 'invite' ? 'invite' : 'open';
    const exp = isDate(b.expires) ? b.expires : addDays(todayIst(), kind === 'open' ? 180 : 30); if (exp < todayIst()) throw new Bad('The link would already be over');
    const firm = str(b.firm, 120) || null, email = str(b.email, 120).toLowerCase() || null;
    if (kind === 'invite') { if (!firm) throw new Bad('Whom is the invite for? Give the firm'); if (email && !EMAIL.test(email)) throw new Bad('The e-mail does not look right'); }
    const tok = randomBytes(24).toString('base64url');
    if (kind === 'open') await db.query(`update supplier_reg_link set revoked_at = now() where company_id = $1 and kind = 'open' and revoked_at is null`, [c]);
    const r = (await db.query(`insert into supplier_reg_link (company_id, kind, token_hash, firm, email, expires, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, kind, hash(tok), firm, email, exp, req.user?.id ?? null])).rows[0];
    await audit(db, req, 'supplier_reg_link', r.id, 'insert', null, { kind, firm, email, expires: exp }); return { id: r.id, token: tok, path: `#/supplier-register/${tok}`, expires: exp }; }));
  app.post('/api/vms/reg-links/:id/revoke', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req);
    const r = await db.query(`update supplier_reg_link set revoked_at = now() where id = $1 and company_id = $2 and revoked_at is null returning id`, [req.params.id, c]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No live link like that', 404); await audit(db, req, 'supplier_reg_link', req.params.id, 'update', null, { revoked: true }); return { ok: true }; }));

  // ---------- supplier side ----------
  const regLink = async (token: string) => { if (!/^[A-Za-z0-9_-]{30,40}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const k = (await db.query(`select k.id, k.company_id c, k.kind, k.firm, k.email, to_char(k.expires,'YYYY-MM-DD') exp, k.used_at, k.revoked_at, co.name company from supplier_reg_link k join company co on co.id = k.company_id where k.token_hash = $1`, [hash(token)])).rows[0];
    if (!k || k.revoked_at) throw new Bad('This link is not valid or has been withdrawn. Ask for a new one.', 404); if (k.exp < todayIst()) throw new Bad('This link has expired. Ask for a new one.', 410);
    if (k.used_at) throw new Bad('This invite has already been used. Use the status link you were given to see your application.', 410); return k; };
  app.get('/api/portal/supplier-reg/:token', h(async (req) => { const k = await regLink(req.params.token); const s = await setting(k.c);
    return { company: k.company, kind: k.kind, firm: k.firm, email: k.email, categories: s.categories, coc: s.coc_text, docs: REG_DOCS, constitution: CONSTITUTION }; }));
  const saveDocs = async (appId: string, docs: ReturnType<typeof readDocs>) => { for (const d of docs) await db.query(`insert into supplier_application_doc (application_id, kind, name, mime, bytes, expires_on) values ($1,$2,$3,$4,$5,$6)`, [appId, d.kind, d.name, d.mime, d.buf, d.expires_on]); };
  app.post('/api/portal/supplier-reg/:token', { bodyLimit: 20 * 1024 * 1024 }, h(async (req) => { const k = await regLink(req.params.token); const s = await setting(k.c); const b: any = req.body || {};
    const f = readForm(b, s.categories); const docs = readDocs(b);
    if ((await db.query(`select count(*)::int n from supplier_application where company_id = $1 and created_at > now() - interval '1 hour'`, [k.c])).rows[0].n >= 30) throw new Bad('Too many applications just now: try again in an hour', 429);
    const open = (await db.query(`select number from supplier_application where company_id = $1 and status in ('submitted','returned') and (phone = $2 or ($3::text is not null and gstin = $3) or ($4::text is not null and pan = $4)) limit 1`, [k.c, f.phone, f.gstin, f.pan])).rows[0];
    if (open) throw new Bad(`Your application ${open.number} is already with us. Use its status link to see it or fix it.`, 409);
    const st = randomBytes(24).toString('base64url'); let row: any = null, number = '';
    for (let n = 0; n < 5 && !row; n++) { number = await nextNo(k.c);
      row = (await db.query(`insert into supplier_application (company_id, number, link_id, status_hash, firm, constitution, person, phone, email, gstin, pan, udyam_no, msme_type, address, city, pin, state_code, categories, products, turnover, years, capacity, certifications, client_refs, bank, related, related_note, coc_accepted_at)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27, now()) returning id`,
        [k.c, number, k.id, hash(st), f.firm, f.constitution, f.person, f.phone, f.email, f.gstin, f.pan, f.udyam_no, f.msme_type, f.address, f.city, f.pin, f.state_code, f.categories, f.products, f.turnover, f.years, f.capacity, f.certifications, f.client_refs, JSON.stringify(f.bank), f.related, f.related_note])
        .catch(e => { if (e.code === '23505' && /number/.test(e.constraint || '')) return { rows: [null] }; throw e; })).rows[0]; }
    if (!row) throw new Bad('Could not number the application, send it again', 409);
    await saveDocs(row.id, docs);
    if (k.kind === 'invite') await db.query(`update supplier_reg_link set used_at = now() where id = $1`, [k.id]);
    await db.query(`insert into audit_log (company_id, entity, entity_id, action, after) values ($1,'supplier_application',$2,'insert',$3)`, [k.c, row.id, JSON.stringify({ number, firm: f.firm, source: k.kind })]);
    return { number, status_token: st, status_path: `#/supplier-application/${st}` }; }));

  const byStatus = async (token: string) => { if (!/^[A-Za-z0-9_-]{30,40}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const a = (await db.query(`select a.*, co.name company from supplier_application a join company co on co.id = a.company_id where a.status_hash = $1`, [hash(token)])).rows[0]; if (!a) throw new Bad('This link is not valid', 404); return a; };
  app.get('/api/portal/supplier-app/:token', h(async (req) => { const a = await byStatus(req.params.token); const s = await setting(a.company_id); const steps = stepsFor(s.steps);
    const docs = (await db.query(`select kind, name from supplier_application_doc where application_id = $1 order by created_at`, [a.id])).rows;
    return { company: a.company, number: a.number, status: a.status, reason: a.reason, stage: a.status === 'submitted' ? STEP_NAMES[steps[a.step]] ?? null : null, steps: steps.map((x, i) => ({ name: STEP_NAMES[x], done: i < a.step || a.status === 'approved' })),
      categories: s.categories, coc: s.coc_text, docs: REG_DOCS, constitution: CONSTITUTION, sent: docs,
      form: a.status === 'returned' ? { firm: a.firm, constitution: a.constitution, person: a.person, phone: a.phone, email: a.email, gstin: a.gstin, pan: a.pan, udyam_no: a.udyam_no, msme_type: a.msme_type, address: a.address, city: a.city, pin: a.pin, state_code: a.state_code,
        categories: a.categories, products: a.products, turnover: a.turnover == null ? null : +a.turnover, years: a.years, capacity: a.capacity, certifications: a.certifications, client_refs: a.client_refs, bank: a.bank, related: a.related, related_note: a.related_note } : null }; }));
  app.put('/api/portal/supplier-app/:token', { bodyLimit: 20 * 1024 * 1024 }, h(async (req) => { const a = await byStatus(req.params.token); if (a.status !== 'returned') throw new Bad('Only an application sent back to you can be changed', 409);
    const s = await setting(a.company_id); const b: any = req.body || {}; const f = readForm(b, s.categories); const docs = readDocs(b);
    const hist = [...a.history, { at: new Date().toISOString(), by: f.person || f.firm, act: 'resubmit', step: 0, note: str(b.note, 300) || null }];
    await db.query(`update supplier_application set firm=$2, constitution=$3, person=$4, phone=$5, email=$6, gstin=$7, pan=$8, udyam_no=$9, msme_type=$10, address=$11, city=$12, pin=$13, state_code=$14, categories=$15, products=$16, turnover=$17, years=$18,
      capacity=$19, certifications=$20, client_refs=$21, bank=$22, related=$23, related_note=$24, coc_accepted_at = now(), status = 'submitted', step = 0, reason = null, history = $25, updated_at = now() where id = $1`,
      [a.id, f.firm, f.constitution, f.person, f.phone, f.email, f.gstin, f.pan, f.udyam_no, f.msme_type, f.address, f.city, f.pin, f.state_code, f.categories, f.products, f.turnover, f.years, f.capacity, f.certifications, f.client_refs, JSON.stringify(f.bank), f.related, f.related_note, JSON.stringify(hist)]);
    await saveDocs(a.id, docs); return { ok: true, number: a.number }; }));

  // ---------- business side ----------
  const list = async (c: string, id?: string) => (await db.query(`select a.id, a.number, a.firm, a.constitution, a.person, a.phone, a.email, a.gstin, a.pan, a.udyam_no, a.msme_type, a.address, a.city, a.pin, a.state_code, a.categories, a.products, a.turnover::float turnover, a.years,
      a.capacity, a.certifications, a.client_refs, a.bank, a.related, a.related_note, a.coc_accepted_at is not null coc, a.status, a.step, a.history, a.reason, a.ledger_id, a.login_id, k.kind source,
      to_char(a.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') date, (select coalesce(json_agg(json_build_object('id', x.id, 'kind', x.kind, 'name', x.name, 'expires_on', to_char(x.expires_on,'YYYY-MM-DD')) order by x.created_at), '[]') from supplier_application_doc x where x.application_id = a.id) docs
    from supplier_application a left join supplier_reg_link k on k.id = a.link_id where a.company_id = $1 ${id ? 'and a.id = $2' : ''} order by a.status = 'submitted' desc, a.created_at desc limit 500`, id ? [c, id] : [c])).rows;
  const checksOf = async (c: string, a: any) => {
    const dup = a.status === 'approved' ? null : await B.findSupplier(c, { gstin: a.gstin, pan: a.pan, acno: a.bank?.acno });
    const dupApp = (await db.query(`select number from supplier_application where company_id = $1 and id <> $2 and status in ('submitted','returned') and (phone = $3 or (gstin is not null and gstin = $4) or (pan is not null and pan = $5) or ($6::text is not null and bank->>'acno' = $6)) limit 1`,
      [c, a.id, a.phone, a.gstin, a.pan, a.bank?.acno ?? null])).rows[0]?.number ?? null;
    return supplierChecks({ ...a, coc: a.coc }, { dup, dupApp, docs: a.docs.map((d: any) => d.kind) }); };
  const appOf = async (c: string, id: string) => { const a = (await list(c, id).catch(() => []))[0]; if (!a) throw new Bad('No application like that', 404); return a; };
  app.get('/api/vms/applications', h(async (req) => { const c = companyOf(req); const s = await setting(c); const steps = stepsFor(s.steps); const out = [];
    for (const a of await list(c)) { const ch = a.status === 'submitted' ? await checksOf(c, a) : [];
      out.push({ id: a.id, number: a.number, date: a.date, firm: a.firm, person: a.person, phone: a.phone, gstin: a.gstin, msme_type: a.msme_type, categories: a.categories, status: a.status, reason: a.reason, source: a.source,
        stage: a.status === 'submitted' ? STEP_NAMES[steps[a.step]] ?? null : null, docs: a.docs.length, flags: ch.filter(x => !x.ok).length }); }
    return out; }));
  app.get('/api/vms/applications/:id', h(async (req) => { const c = companyOf(req); const a = await appOf(c, req.params.id); const s = await setting(c); const steps = stepsFor(s.steps);
    const may = a.status === 'submitted' ? canApprove(steps, a.step, req.user?.role || '', req.user?.id || '', a.history) : { ok: false, why: '' };
    return { ...a, checks: await checksOf(c, a), steps: steps.map((x, i) => ({ key: x, name: STEP_NAMES[x], done: i < a.step || a.status === 'approved', by: a.history.filter((y: any) => y.act === 'approve' && y.step === i + 1).at(-1)?.by ?? null })),
      next: a.status === 'submitted' ? STEP_NAMES[steps[a.step]] : null, last_step: a.status === 'submitted' && a.step === steps.length - 1, can_approve: may.ok, why_not: may.why }; }));
  app.get('/api/vms/applications/:id/doc/:doc', h(async (req, reply) => { const c = companyOf(req); await appOf(c, req.params.id);
    const d = (await db.query(`select name, mime, bytes from supplier_application_doc where id = $1 and application_id = $2`, [req.params.doc, req.params.id]).catch(() => ({ rows: [] }))).rows[0]; if (!d) throw new Bad('No document', 404);
    reply.header('content-type', d.mime).header('content-disposition', `inline; filename="${d.name.replace(/"/g, '')}"`).header('x-content-type-options', 'nosniff').header('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"); return reply.send(d.bytes); }));

  const mark = async (req: any, a: any, patch: Record<string, unknown>, entry: any) => {
    const hist = [...a.history, { at: new Date().toISOString(), by: req.user?.name || 'staff', by_id: req.user?.id, ...entry }];
    const keys = Object.keys(patch); await db.query(`update supplier_application set ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}${keys.length ? ',' : ''} history = $${keys.length + 2}, updated_at = now() where id = $1`, [a.id, ...Object.values(patch), JSON.stringify(hist)]);
    await audit(db, req, 'supplier_application', a.id, 'update', { status: a.status, step: a.step }, { ...patch, act: entry.act }); };

  app.post('/api/vms/applications/:id/approve', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const a = await appOf(c, req.params.id); const b: any = req.body || {};
    if (a.status !== 'submitted') throw new Bad(`${a.number} is ${a.status}, not waiting for approval`, 409);
    const steps = stepsFor((await setting(c)).steps); const may = canApprove(steps, a.step, req.user?.role || '', req.user?.id || '', a.history); if (!may.ok) throw new Bad(may.why, 403);
    const ch = await checksOf(c, a); const bad = ch.filter(x => !x.ok && !['docs', 'coc'].includes(x.key) && !(x.key === 'gstin' && !a.gstin) && !(x.key === 'pan' && !a.pan));
    if (ch.find(x => x.key === 'dup' && !x.ok && /already in the books/.test(x.text))) throw new Bad(ch.find(x => x.key === 'dup')!.text + ': reject this application or use the existing supplier', 409);
    if (bad.length && b.override !== true) throw new Bad('Clear these first, or approve anyway with a note: ' + bad.map(x => x.text).join('; '), 422);
    const note = str(b.note, 300) || null; if (bad.length && !note) throw new Bad('Say why it is approved despite the checks');
    const step = a.step + 1;
    if (step < steps.length) { await mark(req, a, { step }, { act: 'approve', step, note, override: bad.length ? bad.map(x => x.key) : undefined }); return { status: 'submitted', next: STEP_NAMES[steps[step]] }; }
    // last step: make the supplier
    const credit_days = b.credit_days === '' || b.credit_days == null ? (a.msme_type && a.msme_type !== 'medium' ? 45 : null) : Math.round(+b.credit_days);
    if (credit_days != null && !(credit_days >= 0 && credit_days <= 365)) throw new Bad('Credit days should be 0 to 365');
    if (credit_days != null && credit_days > 45 && a.msme_type && a.msme_type !== 'medium') throw new Bad(`${a.firm} is a ${a.msme_type} enterprise: credit cannot be over 45 days (MSMED Act s.15)`);
    const ledger = await B.createSupplier(req, c, { name: a.firm, gstin: a.gstin, pan: a.pan, state_code: a.state_code, msme_type: a.msme_type, udyam_no: a.udyam_no, credit_days,
      contact: { person: a.person, phone: a.phone, email: a.email, address: a.address, city: a.city, pin: a.pin }, bank: a.bank, accept_gstin: bad.some(x => x.key === 'gstin') ? true : undefined });
    await db.query(`insert into vendor_profile (company_id, ledger_id, status, category, contact_name, notes, approved_by, approved_at) values ($1,$2,'approved',$3,$4,$5,$6, now())
      on conflict (company_id, ledger_id) do update set status = 'approved', category = excluded.category, contact_name = excluded.contact_name, approved_by = excluded.approved_by, approved_at = now(), updated_at = now()`,
      [c, ledger, a.categories.join(', ') || null, a.person, `Onboarded from ${a.number}`, req.user?.id ?? null]);
    await db.query(`insert into vendor_doc (company_id, ledger_id, kind, file_name, mime, size, data, expires_on, source, verified, uploaded_by)
      select $1, $2, d.kind, d.name, d.mime, octet_length(d.bytes), d.bytes, d.expires_on, 'vendor', true, $3 from supplier_application_doc d where d.application_id = $4`, [c, ledger, req.user?.id ?? null, a.id]);
    let login: any = null;
    if (b.make_login !== false && a.email) login = await B.call(req, 'POST', '/api/vendor-logins', { ledger_id: ledger, email: a.email, name: a.person || a.firm, is_admin: true }).catch(e => ({ error: e.message }));
    await mark(req, a, { step, status: 'approved', ledger_id: ledger, login_id: login?.id ?? null }, { act: 'approve', step, note, override: bad.length ? bad.map(x => x.key) : undefined });
    return { status: 'approved', ledger_id: ledger, login }; }));
  app.post('/api/vms/applications/:id/return', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const a = await appOf(c, req.params.id);
    if (a.status !== 'submitted') throw new Bad(`${a.number} is ${a.status}`, 409); const why = str(req.body?.reason, 300); if (!why) throw new Bad('Tell the supplier what to correct');
    await mark(req, a, { status: 'returned', reason: why, step: 0 }, { act: 'return', step: a.step, note: why }); return { ok: true }; }));
  app.post('/api/vms/applications/:id/reject', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const a = await appOf(c, req.params.id);
    if (!['submitted', 'returned'].includes(a.status)) throw new Bad(`${a.number} is ${a.status}`, 409); const why = str(req.body?.reason, 300); if (!why) throw new Bad('Give the reason for rejecting');
    await mark(req, a, { status: 'rejected', reason: why }, { act: 'reject', step: a.step, note: why }); return { ok: true }; }));
  app.get('/api/vms/onboarding-summary', h(async (req) => { const c = companyOf(req);
    const r = (await db.query(`select count(*) filter (where status = 'submitted')::int waiting, count(*) filter (where status = 'returned')::int returned,
      count(*) filter (where status = 'approved' and updated_at > now() - interval '30 days')::int approved_30, coalesce(round(avg(extract(epoch from updated_at - created_at) / 86400) filter (where status = 'approved'), 1), 0)::float avg_days
      from supplier_application where company_id = $1`, [c])).rows[0];
    const link = (await db.query(`select to_char(expires,'YYYY-MM-DD') expires from supplier_reg_link where company_id = $1 and kind = 'open' and revoked_at is null and expires >= $2`, [c, todayIst()])).rows[0];
    return { ...r, open_link: link?.expires ?? null }; }));
}
