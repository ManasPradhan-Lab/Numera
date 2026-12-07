// VMS-02 Supplier compliance and risk: risk points, documents expired/expiring/missing, re-KYC due and reviews, GSTIN status,
// rating override, categories and the approved vendor list, documents asked and uploaded from the portal login, block stops payment.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { riskOf, neededDocs } from '../server/src/vms/compliance.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
const T = todayIst(); const add = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  id.steel = ok(await S.call('POST', '/api/ledgers', { name: 'Kaveri Steel', group_id: await S.group('sc'), gstin: '27AAFCK5678M1ZQ', state_code: '27', udyam_no: 'UDYAM-MH-26-0012345', msme_type: 'small' })).id;
  id.box = ok(await S.call('POST', '/api/ledgers', { name: 'Box Makers', group_id: await S.group('sc'), pan: 'AAQPB1234K', state_code: '27' })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  const doc = (l: string, kind: string, exp?: string) => S.call('POST', `/api/vendors/${l}/docs`, { kind, name: kind + '.pdf', file: PDF, expires_on: exp });
  for (const k of ['gst', 'pan', 'cheque']) ok(await doc(id.steel, k)); ok(await doc(id.steel, 'msme', add(-5))); ok(await doc(id.steel, 'iso', add(20)));
  ok(await doc(id.box, 'pan'));
});
after(async () => { await S.done(); });

test('vms02.rules: risk points, ratings, override, needed documents', () => {
  const base = { expired: [], missing: [], kyc_overdue_days: null };
  assert.equal(riskOf({ ...base, gstin: '27X', pan: 'P' }).rating, 'low');
  const m = riskOf({ ...base, gstin: '27X', expired: ['msme'], grade: 'B' }); assert.equal(m.rating, 'medium'); assert.equal(m.points, 25); assert.match(m.reasons.join(' '), /Expired: Udyam/);
  const hi = riskOf({ ...base, gstin: '27X', gstin_status: 'cancelled' }); assert.equal(hi.rating, 'high'); assert.match(hi.reasons[0], /cancelled/);
  assert.equal(riskOf({ ...base, gstin: '27X', gstin_status: 'cancelled', override: 'low' }).rating, 'low');
  assert.equal(riskOf({ ...base, gstin: '27X', blocked: true, override: 'low' }).rating, 'high');
  assert.equal(riskOf({ ...base, gstin: null, pan: null, share_pct: 55 }).points, 40);
  assert.deepEqual(neededDocs({ gstin: 'x', udyam_no: 'y' }), ['pan', 'cheque', 'gst', 'msme']); assert.deepEqual(neededDocs({}), ['pan', 'cheque']);
});

test('vms02.compliance: expired / expiring / missing, re-KYC, GSTIN status, rating override, categories and AVL', async () => {
  const all = ok(await S.call('GET', '/api/vms/compliance'));
  const st = all.suppliers.find((s: any) => s.id === id.steel), bx = all.suppliers.find((s: any) => s.id === id.box);
  assert.deepEqual(st.expired, ['msme']); assert.deepEqual(st.expiring.map((x: any) => x.kind), ['iso']); assert.deepEqual(st.missing, []); assert.equal(st.rating, 'low'); assert.equal(st.points, 15);
  assert.deepEqual(bx.missing, ['cheque']); assert.equal(bx.rating, 'medium');                                     // unregistered 10 + cheque 10
  assert.equal(st.kyc_due, add(365)); assert.equal(all.counts.expired, 1); assert.equal(all.counts.expiring, 1);
  // GSTIN cancelled on the portal: high
  assert.equal((await S.call('POST', `/api/vms/compliance/${id.box}/gstin-status`, { status: 'active' })).status, 400);  // no GSTIN
  const g = ok(await S.call('POST', `/api/vms/compliance/${id.steel}/gstin-status`, { status: 'cancelled' })); assert.equal(g.rating, 'high'); assert.equal(g.gstin_checked_on, T);
  assert.equal((await S.call('POST', `/api/vms/compliance/${id.steel}/rating`, { rating: 'medium' })).status, 400);     // needs a note
  const o = ok(await S.call('POST', `/api/vms/compliance/${id.steel}/rating`, { rating: 'medium', note: 'Re-registered, new GSTIN coming' })); assert.equal(o.rating, 'medium'); assert.equal(o.worked, 'high');
  ok(await S.call('POST', `/api/vms/compliance/${id.steel}/rating`, { rating: null })); ok(await S.call('POST', `/api/vms/compliance/${id.steel}/gstin-status`, { status: 'active' }));
  // re-KYC review: issues → next due in 90 days
  assert.equal((await S.call('POST', `/api/vms/compliance/${id.steel}/review`, { outcome: 'issues' })).status, 400);
  const r = ok(await S.call('POST', `/api/vms/compliance/${id.steel}/review`, { outcome: 'issues', note: 'Udyam certificate expired' })); assert.equal(r.kyc_due, add(90));
  // categories and the approved vendor list
  assert.equal((await S.call('PUT', `/api/vms/compliance/${id.steel}/categories`, { categories: [{ category: 'Gold' }] })).status, 400);
  ok(await S.call('PUT', `/api/vms/compliance/${id.steel}/categories`, { categories: [{ category: 'Raw material' }, { category: 'Spares and tools', approved: false }] }));
  ok(await S.call('PUT', `/api/vms/compliance/${id.box}/categories`, { categories: [{ category: 'Packing material' }] }));
  const avl = ok(await S.call('GET', '/api/vms/avl')); const rm = avl.list.find((x: any) => x.category === 'Raw material');
  assert.deepEqual(rm.suppliers.map((s: any) => s.name), ['Kaveri Steel']); assert.equal(avl.list.find((x: any) => x.category === 'Spares and tools').suppliers.length, 0);
  const det = ok(await S.call('GET', `/api/vms/compliance/${id.steel}`)); assert.equal(det.reviews[0].outcome, 'issues'); assert.equal(det.docs.length, 5);
});

test('vms02.portal: document asked, uploaded from the supplier login, verified; block from re-KYC stops payment and AVL', async () => {
  const rq = ok(await S.call('POST', `/api/vms/compliance/${id.steel}/doc-request`, { kind: 'msme', note: 'Renewed Udyam certificate please' })); assert.equal(rq.portal, false);
  assert.equal((await S.call('POST', `/api/vms/compliance/${id.steel}/doc-request`, { kind: 'msme' })).status, 409);
  // supplier signs in to the portal
  const inv = ok(await S.call('POST', '/api/vendor-logins', { ledger_id: id.steel, email: 'anil@kaveri.in', name: 'Anil' }));
  const tok = inv.invite_path.split('/').pop(); ok(await S.call('POST', `/api/vp/invite/${tok}`, { password: 'Kaveri@2026x' }));
  const lg = await S.app.inject({ method: 'POST', url: '/api/vp/login', payload: { email: 'anil@kaveri.in', password: 'Kaveri@2026x' } }); assert.equal(lg.statusCode, 200, lg.body);
  const ck = String(lg.headers['set-cookie']).split(';')[0];
  const vp = async (m: string, u: string, p?: any) => { const r = await S.app.inject({ method: m as any, url: u, payload: p, headers: { cookie: ck } }); return { status: r.statusCode, body: JSON.parse(r.body || 'null') }; };
  const mine = ok(await vp('GET', '/api/vp/doc-requests')); assert.equal(mine.requests.length, 1); assert.equal(mine.requests[0].kind, 'msme');
  assert.equal((await vp('POST', `/api/vp/doc-requests/${mine.requests[0].id}`, { name: 'u.pdf', file: PDF, expires_on: add(-1) })).status, 400);
  ok(await vp('POST', `/api/vp/doc-requests/${mine.requests[0].id}`, { name: 'udyam.pdf', file: PDF, expires_on: add(700) }));
  assert.equal((await vp('GET', '/api/vp/doc-requests')).body.requests.length, 0);
  const det = ok(await S.call('GET', `/api/vms/compliance/${id.steel}`)); assert.equal(det.requests[0].status, 'received'); assert.deepEqual(det.expired, []);   // the renewed one counts
  const fresh = det.docs.find((d: any) => d.id === det.requests[0].doc_id); assert.equal(fresh.verified, false); ok(await S.call('POST', `/api/vms/docs/${fresh.id}/verify`, {}));
  // re-KYC finds a problem: block. Then a payment is refused and the supplier leaves the approved list.
  const pay = () => S.call('POST', '/api/vouchers', { type: 'payment', date: T, lines: [{ ledger_id: id.steel, dr: 1000 }, { ledger_id: id.bank, cr: 1000 }] });
  ok(await pay());
  ok(await S.call('POST', `/api/vms/compliance/${id.steel}/review`, { outcome: 'blocked', note: 'GSTIN cancelled, not re-registered' }));
  const p2 = await pay(); assert.equal(p2.status, 400); assert.match(p2.body.error, /Kaveri Steel is blocked/);
  const avl = ok(await S.call('GET', '/api/vms/avl?category=Raw%20material')); assert.equal(avl.list[0].suppliers.length, 0);
  assert.equal((await S.call('PUT', `/api/vms/compliance/${id.steel}/categories`, { categories: [{ category: 'Raw material' }] })).status, 400);
  const c = ok(await S.call('GET', `/api/vms/compliance/${id.steel}`)); assert.equal(c.rating, 'high');
});
