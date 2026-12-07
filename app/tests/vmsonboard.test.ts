// VMS-01 Supplier registration and onboarding: open and invite links, checks (GSTIN, PAN, Udyam, bank, duplicates),
// 1-3 approval steps by different people, send back and fix, approval makes ledger + vendor profile + documents + portal login.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { supplierChecks, nameMatch, stepsFor, canApprove } from '../server/src/vms/onboarding.ts';
import { gstinCheckChar } from '../shared/gstin.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pub = async (method: string, url: string, payload?: any) => { const r = await S.app.inject({ method: method as any, url, payload }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
const gst = (base: string) => base + gstinCheckChar(base);
const G1 = gst('27AAFCK5678M1Z'), G2 = gst('29AAGCT4321P1Z');
const docs = (kinds: string[]) => kinds.map(kind => ({ kind, name: kind + '.pdf', file: PDF }));
const form = (o: any = {}) => ({ firm: 'Kaveri Steel Pvt Ltd', constitution: 'pvt_ltd', person: 'Anil Rao', phone: '98450 12345', email: 'anil@kaveristeel.in', gstin: G1, udyam_no: 'UDYAM-MH-26-0012345', msme_type: 'small',
  address: 'Plot 7, MIDC', city: 'Pune', pin: '411019', categories: ['Raw material'], products: 'HR coils, plates', turnover: 45000000, years: 12, capacity: '400 t / month', certifications: 'ISO 9001',
  bank: { holder: 'Kaveri Steel Private Limited', acno: '50200012345678', ifsc: 'HDFC0001234', bank: 'HDFC Bank' }, related: false, coc: true, docs: docs(['gst', 'pan', 'cheque', 'msme']), ...o });
let other: (m: string, u: string, p?: any) => Promise<{ status: number; body: any }>;

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  // a second person (accountant) for the separate approval steps
  const tenant = (await S.db.query(`select tenant_id from company where id = $1`, [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Second Approver') returning id`, [tenant, `acc${Date.now()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='accountant'))`, [u, S.company]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  other = async (method, url, payload) => { const r = await S.app.inject({ method: method as any, url, payload, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
});
after(async () => { await S.done(); });

test('vms01.rules: checks, name match, steps and who may approve', () => {
  const good = supplierChecks({ firm: 'Kaveri Steel Pvt Ltd', gstin: G1, pan: G1.slice(2, 12), state_code: '27', phone: '9845012345', udyam_no: 'UDYAM-MH-26-0012345', msme_type: 'small', bank: { holder: 'Kaveri Steel Private Limited', acno: '50200012345678', ifsc: 'HDFC0001234' }, coc: true }, { docs: ['gst', 'pan', 'cheque', 'msme'] });
  assert.ok(good.every(x => x.ok), JSON.stringify(good.filter(x => !x.ok)));
  const bad = supplierChecks({ firm: 'Kaveri Steel', gstin: G1.slice(0, 14) + (G1[14] === 'A' ? 'B' : 'A'), pan: 'AAFCK9999M', state_code: '29', phone: '12345', udyam_no: 'UDYAM-MH-2-12', bank: { holder: 'Ramesh Kumar', acno: '12', ifsc: 'HDFC1234' }, related: true, related_note: 'Brother of our buyer', coc: false },
    { dup: { name: 'Kaveri Old', by: 'PAN' }, docs: ['pan'] });
  assert.deepEqual(bad.filter(x => !x.ok).map(x => x.key).sort(), ['bank', 'coc', 'docs', 'dup', 'gstin', 'pan', 'phone', 'related', 'state', 'udyam']);
  assert.match(bad.find(x => x.key === 'docs')!.text, /GST registration.*Udyam/);
  assert.ok(nameMatch('Kaveri Steel Private Limited', 'M/s Kaveri Steel Pvt Ltd') >= 100); assert.equal(nameMatch('Ramesh Kumar', 'Kaveri Steel'), 0);
  assert.deepEqual(stepsFor(1), ['final']); assert.deepEqual(stepsFor(3), ['purchase', 'finance', 'owner']);
  assert.equal(canApprove(['purchase', 'finance'], 0, 'purchase', 'u1', []).ok, true);
  assert.equal(canApprove(['purchase', 'finance'], 1, 'purchase', 'u2', []).ok, false);                                  // finance needs owner/accountant
  assert.match(canApprove(['purchase', 'finance'], 1, 'owner', 'u1', [{ by_id: 'u1', act: 'approve' }]).why, /different person/);
});

test('vms01.onboard: open link, checks, two approvals by two people, ledger + profile + documents + login', async () => {
  const s = ok(await S.call('GET', '/api/vms/settings')); assert.equal(s.steps, 2); assert.ok(s.categories.includes('Raw material'));
  const link = ok(await S.call('POST', '/api/vms/reg-links', { kind: 'open' })); assert.match(link.path, /^#\/supplier-register\//);
  const page = await pub('GET', `/api/portal/supplier-reg/${link.token}`); assert.equal(page.status, 200); assert.equal(page.body.kind, 'open'); assert.ok(page.body.coc.length > 20);
  assert.equal((await pub('POST', `/api/portal/supplier-reg/${link.token}`, form({ coc: false }))).status, 400);
  assert.equal((await pub('POST', `/api/portal/supplier-reg/${link.token}`, form({ categories: ['Not a category'] }))).status, 400);
  assert.equal((await pub('POST', `/api/portal/supplier-reg/${link.token}`, form({ udyam_no: 'UDYAM-12' }))).status, 400);
  const a = await pub('POST', `/api/portal/supplier-reg/${link.token}`, form()); assert.equal(a.status, 200, JSON.stringify(a.body)); assert.equal(a.body.number, 'SRG/0001');
  assert.equal((await pub('POST', `/api/portal/supplier-reg/${link.token}`, form({ firm: 'Again' }))).status, 409);   // same mobile/GSTIN still open
  const st = await pub('GET', `/api/portal/supplier-app/${a.body.status_token}`); assert.equal(st.body.status, 'submitted'); assert.equal(st.body.stage, 'Purchase check'); assert.equal(st.body.form, null);

  const list = ok(await S.call('GET', '/api/vms/applications')); const id = list[0].id; assert.equal(list[0].flags, 0); assert.equal(list[0].docs, 4);
  const det = ok(await S.call('GET', `/api/vms/applications/${id}`)); assert.ok(det.checks.every((x: any) => x.ok), JSON.stringify(det.checks)); assert.equal(det.pan, G1.slice(2, 12)); assert.equal(det.can_approve, true); assert.equal(det.next, 'Purchase check');
  const f = await S.call('GET', `/api/vms/applications/${id}/doc/${det.docs[0].id}`); assert.equal(f.status, 200); assert.equal(f.headers['content-type'], 'application/pdf');

  assert.equal(ok(await S.call('POST', `/api/vms/applications/${id}/approve`, {})).next, 'Finance approval');
  const again = await S.call('POST', `/api/vms/applications/${id}/approve`, {}); assert.equal(again.status, 403); assert.match(again.body.error, /different person/);
  assert.equal((await other('POST', `/api/vms/applications/${id}/approve`, { credit_days: 60 })).status, 400);   // small enterprise: max 45 days
  const done = await other('POST', `/api/vms/applications/${id}/approve`, { credit_days: 30 }); assert.equal(done.status, 200, JSON.stringify(done.body)); assert.equal(done.body.status, 'approved');
  assert.ok(done.body.login?.id, JSON.stringify(done.body.login));
  const l = (await S.db.query(`select l.name, l.gstin, l.msme_type, l.udyam_no, l.credit_days, l.party_type, g.code, l.bank->>'acno' acno from ledger l join account_group g on g.id = l.group_id where l.id = $1`, [done.body.ledger_id])).rows[0];
  assert.deepEqual({ ...l }, { name: 'Kaveri Steel Pvt Ltd', gstin: G1, msme_type: 'small', udyam_no: 'UDYAM-MH-26-0012345', credit_days: 30, party_type: 'supplier', code: 'sc', acno: '50200012345678' });
  const vp = (await S.db.query(`select status, category from vendor_profile where ledger_id = $1`, [done.body.ledger_id])).rows[0]; assert.deepEqual({ ...vp }, { status: 'approved', category: 'Raw material' });
  assert.equal((await S.db.query(`select count(*)::int n from vendor_doc where ledger_id = $1 and verified`, [done.body.ledger_id])).rows[0].n, 4);
  assert.equal((await S.db.query(`select email from vendor_login where ledger_id = $1`, [done.body.ledger_id])).rows[0].email, 'anil@kaveristeel.in');
  const st2 = await pub('GET', `/api/portal/supplier-app/${a.body.status_token}`); assert.equal(st2.body.status, 'approved'); assert.ok(st2.body.steps.every((x: any) => x.done));

  // same PAN / bank account again: blocked as a duplicate of the supplier now in the books
  const b2 = ok(await pub('POST', `/api/portal/supplier-reg/${link.token}`, form({ firm: 'Kaveri Steel Unit 2', phone: '9845099999', gstin: null, pan: G1.slice(2, 12) })));
  const id2 = ok(await S.call('GET', '/api/vms/applications')).find((x: any) => x.number === b2.number).id;
  const d2 = ok(await S.call('GET', `/api/vms/applications/${id2}`)); assert.match(d2.checks.find((x: any) => x.key === 'dup').text, /Same PAN as the supplier "Kaveri Steel Pvt Ltd"/);
  assert.equal((await S.call('POST', `/api/vms/applications/${id2}/approve`, { override: true, note: 'unit' })).status, 409);   // never made twice, even with a note
  ok(await other('POST', `/api/vms/applications/${id2}/reject`, { reason: 'Same firm: use the existing supplier' }));
});

test('vms01.return: invite link used once, sent back, supplier fixes, one-step approval; settings', async () => {
  ok(await S.call('PUT', '/api/vms/settings', { steps: 1, categories: ['Services', 'Transport'], coc_text: 'Be fair.' }));
  assert.equal((await S.call('POST', '/api/vms/reg-links', { kind: 'invite' })).status, 400);
  const inv = ok(await S.call('POST', '/api/vms/reg-links', { kind: 'invite', firm: 'Tej Logistics', email: 'ops@tej.in' }));
  const pg = await pub('GET', `/api/portal/supplier-reg/${inv.token}`); assert.equal(pg.body.firm, 'Tej Logistics'); assert.deepEqual(pg.body.categories, ['Services', 'Transport']); assert.equal(pg.body.coc, 'Be fair.');
  const r = ok(await pub('POST', `/api/portal/supplier-reg/${inv.token}`, form({ firm: 'Tej Logistics', person: 'Tej', phone: '9000012345', email: 'ops@tej.in', gstin: G2, udyam_no: null, msme_type: null, categories: ['Transport'],
    bank: { holder: 'Tej Logistics', acno: '1234567890', ifsc: 'SBIN0004321' }, docs: docs(['gst', 'pan']) })));
  assert.equal((await pub('GET', `/api/portal/supplier-reg/${inv.token}`)).status, 410);                               // invite used once
  const id = ok(await S.call('GET', '/api/vms/applications')).find((x: any) => x.number === r.number).id;
  const det = ok(await S.call('GET', `/api/vms/applications/${id}`)); assert.equal(det.checks.find((x: any) => x.key === 'docs').ok, false); assert.equal(det.last_step, true);
  assert.equal((await S.call('POST', `/api/vms/applications/${id}/return`, {})).status, 400);
  ok(await S.call('POST', `/api/vms/applications/${id}/return`, { reason: 'Attach the cancelled cheque' }));
  const st = await pub('GET', `/api/portal/supplier-app/${r.status_token}`); assert.equal(st.body.status, 'returned'); assert.equal(st.body.reason, 'Attach the cancelled cheque'); assert.equal(st.body.form.firm, 'Tej Logistics');
  ok(await pub('PUT', `/api/portal/supplier-app/${r.status_token}`, { ...st.body.form, coc: true, docs: docs(['cheque']) }));
  assert.equal((await pub('PUT', `/api/portal/supplier-app/${r.status_token}`, { ...st.body.form, coc: true })).status, 409);
  const d2 = ok(await S.call('GET', `/api/vms/applications/${id}`)); assert.equal(d2.status, 'submitted'); assert.ok(d2.checks.every((x: any) => x.ok), JSON.stringify(d2.checks)); assert.deepEqual(d2.history.map((x: any) => x.act), ['return', 'resubmit']);
  const ap = ok(await S.call('POST', `/api/vms/applications/${id}/approve`, { make_login: false })); assert.equal(ap.status, 'approved'); assert.equal(ap.login, null);
  const links = ok(await S.call('GET', '/api/vms/reg-links')); assert.ok(links.some((k: any) => k.kind === 'invite' && k.used));
  const sum = ok(await S.call('GET', '/api/vms/onboarding-summary')); assert.equal(sum.waiting, 0); assert.ok(sum.approved_30 >= 2); assert.ok(sum.open_link);
  ok(await S.call('POST', `/api/vms/reg-links/${links.find((k: any) => k.kind === 'open' && !k.revoked).id}/revoke`, {}));
  assert.equal((await S.call('GET', '/api/vms/onboarding-summary')).body.open_link, null);
});
