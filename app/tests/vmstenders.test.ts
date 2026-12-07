// VMS-05 Tenders: two-envelope sealed bids from the vendor portal, EMD (micro/small exempt), questions and corrigendum to all,
// opening by two people after the opening time, technical then price evaluation, L1 and award to a PO.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { stageOf, emdFor, istTime, istText, bidHash } from '../server/src/vms/tenders.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {}; const ck: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
let other: (m: string, u: string, p?: any) => Promise<{ status: number; body: any }>;
const V = async (who: string, m: string, u: string, p?: any) => { const r = await S.app.inject({ method: m as any, url: u, payload: p, headers: { cookie: ck[who] } }); return { status: r.statusCode, body: JSON.parse(r.body || 'null') }; };
const bid = (r1: number, r2: number, x: any = {}) => ({ tech: { answers: ['ISO 9001:2015, certificate attached', '12 years'] }, commercial: { lines: [{ rate: r1, lead_days: 10 }, { rate: r2, lead_days: 15 }], valid_until: day(60), ...x.c }, ...x.top });

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  const tenant = (await S.db.query(`select tenant_id from company where id = $1`, [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Second Opener') returning id`, [tenant, `open${Date.now()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='accountant'))`, [u, S.company]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  other = async (method, url, payload) => { const r = await S.app.inject({ method: method as any, url, payload, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
  const sc = await S.group('sc');
  for (const [k, name, msme] of [['A', 'Apex Castings', null], ['B', 'Bharat Micro Forge', 'micro'], ['C', 'Chetan Steels', null]] as const) {
    id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: sc, state_code: '27', msme_type: msme, udyam_no: msme ? 'UDYAM-MH-26-0012345' : undefined })).id;
    const inv = ok(await S.call('POST', '/api/vendor-logins', { ledger_id: id[k], email: `bids@${k.toLowerCase()}.in`, name: 'Sales' }));
    ok(await S.call('POST', `/api/vp/invite/${inv.invite_token}`, { password: 'Tender@2026x' }));
    const lg = await S.app.inject({ method: 'POST', url: '/api/vp/login', payload: { email: `bids@${k.toLowerCase()}.in`, password: 'Tender@2026x' } }); ck[k] = String(lg.headers['set-cookie']).split(';')[0];
  }
  await S.db.query(`insert into supplier_category (company_id, ledger_id, category) values ($1,$2,'Castings')`, [S.company, id.C]);
  id.i1 = ok(await S.call('POST', '/api/items', { name: 'Pump Casing CI', hsn: '7325', uqc: 'NOS', gst_rate: 18 })).id;
  id.i2 = ok(await S.call('POST', '/api/items', { name: 'Impeller Bronze', hsn: '7419', uqc: 'NOS', gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('vms05.rules: stages, EMD exemption, Indian time, bid receipt', () => {
  const now = new Date('2026-12-10T06:00:00Z');
  assert.equal(stageOf({ status: 'published', bid_due: '2026-12-10T07:00:00Z', opening_at: '2026-12-10T08:00:00Z' }, now), 'bidding');
  assert.equal(stageOf({ status: 'published', bid_due: '2026-12-10T05:00:00Z', opening_at: '2026-12-10T08:00:00Z' }, now), 'closed');
  assert.equal(stageOf({ status: 'published', bid_due: '2026-12-10T05:00:00Z', opening_at: '2026-12-10T05:30:00Z' }, now), 'to_open');
  assert.equal(stageOf({ status: 'awarded', bid_due: '2026-12-10T05:00:00Z', opening_at: '2026-12-10T05:30:00Z' }, now), 'awarded');
  assert.equal(emdFor(5000, 'micro'), 'exempt'); assert.equal(emdFor(5000, 'small'), 'exempt'); assert.equal(emdFor(5000, 'medium'), 'due'); assert.equal(emdFor(0, null), 'none');
  assert.equal(istTime('2026-12-10T15:00')!.toISOString(), '2026-12-10T09:30:00.000Z'); assert.equal(istText(new Date('2026-12-10T09:30:00Z')), '2026-12-10 15:00'); assert.equal(istTime('10/12/2026'), null);
  assert.equal(bidHash('t', 'l', 'a', { x: 1 }, { y: 2 }), bidHash('t', 'l', 'a', { x: 1 }, { y: 2 })); assert.notEqual(bidHash('t', 'l', 'a', null, { y: 2 }), bidHash('t', 'l', 'a', null, { y: 3 }));
});

test('vms05.tender: publish to invited and category, Q&A and corrigendum, sealed bids, two openers, technical then price, L1 award to PO, EMD', async () => {
  const body = { title: 'Pump castings 2027', kind: 'two_envelope', criteria: ['Quality certification', 'Years in castings'], category: 'Castings', emd_amount: 5000, openers: 2,
    bid_due: `${day(2)}T15:00`, opening_at: `${day(2)}T15:30`, lines: [{ item_id: id.i1, qty: 100, spec: 'IS 210 FG 260' }, { item_id: id.i2, qty: 50 }], bidders: [id.A, id.B] };
  assert.equal((await S.call('POST', '/api/vms/tenders', { ...body, criteria: [] })).status, 400);              // two-envelope needs criteria
  const t = ok(await S.call('POST', '/api/vms/tenders', body)); assert.match(t.number, /^TND\/0001$/);
  assert.equal((await V('A', 'GET', `/api/vp/tenders/${t.id}`)).status, 404);                                       // draft: not seen yet
  const p = ok(await S.call('POST', `/api/vms/tenders/${t.id}/publish`, {})); assert.equal(p.bidders, 3); assert.equal(p.from_category, 1);
  const vb = ok(await V('B', 'GET', `/api/vp/tenders/${t.id}`)); assert.equal(vb.bid.emd_status, 'exempt'); assert.equal(vb.stage, 'bidding');
  // a question from A; the answer reaches everyone, without A's name
  ok(await V('A', 'POST', `/api/vp/tenders/${t.id}/query`, { question: 'Is a test certificate needed with each lot?' }));
  const q = ok(await S.call('GET', `/api/vms/tenders/${t.id}`)).queries[0]; assert.equal(q.asked_by, 'Apex Castings');
  assert.equal(ok(await V('B', 'GET', `/api/vp/tenders/${t.id}`)).queries.length, 0);
  ok(await S.call('POST', `/api/vms/tenders/${t.id}/queries/${q.id}/answer`, { answer: 'Yes, mill test certificate with each lot' }));
  const bq = ok(await V('B', 'GET', `/api/vp/tenders/${t.id}`)).queries; assert.equal(bq.length, 1); assert.equal(bq[0].mine, false); assert.equal(bq[0].asked_by, null);
  const n = ok(await S.call('POST', `/api/vms/tenders/${t.id}/notice`, { text: 'Drawing revision B attached; closing extended', bid_due: `${day(3)}T15:00` }));
  assert.equal(n.bid_due, `${day(3)} 15:00`); assert.equal(n.opening_at, `${day(3)} 15:30`); assert.equal(ok(await V('C', 'GET', `/api/vp/tenders/${t.id}`)).notices.length, 1);
  // sealed bids
  assert.match((await V('A', 'POST', `/api/vp/tenders/${t.id}/bid`, bid(500, 300))).body.error, /EMD/);
  const ra = ok(await V('A', 'POST', `/api/vp/tenders/${t.id}/bid`, bid(500, 300, { c: { payment_days: 30 }, top: { emd_ref: 'UTR HDFC0001234' } }))); assert.equal(ra.bid_hash.length, 64);
  ok(await V('B', 'POST', `/api/vp/tenders/${t.id}/bid`, bid(480, 310, { c: { freight: 1000 } })));
  ok(await V('C', 'POST', `/api/vp/tenders/${t.id}/decline`, {}));
  const before = ok(await S.call('GET', `/api/vms/tenders/${t.id}`)); assert.equal(before.counts.submitted, 2);
  assert.ok(before.bidders.every((b: any) => b.commercial === null && b.tech === null));                            // sealed
  assert.equal((await S.call('POST', `/api/vms/tenders/${t.id}/open`, {})).status, 409);                             // before opening time
  await S.db.query(`update vms_tender set bid_due = now() - interval '2 minutes', opening_at = now() - interval '1 minute' where id = $1`, [t.id]);
  assert.equal((await V('B', 'POST', `/api/vp/tenders/${t.id}/bid`, bid(400, 250))).status, 409);                    // too late
  // technical envelope: two people
  assert.equal(ok(await S.call('POST', `/api/vms/tenders/${t.id}/open`, {})).waiting_for, 1);
  assert.equal((await S.call('POST', `/api/vms/tenders/${t.id}/open`, {})).status, 409);
  assert.equal(ok(await other('POST', `/api/vms/tenders/${t.id}/open`, {})).opened, true);
  const tech = ok(await S.call('GET', `/api/vms/tenders/${t.id}`)); assert.equal(tech.status, 'tech_open'); const A = tech.bidders.find((b: any) => b.ledger_id === id.A), Bb = tech.bidders.find((b: any) => b.ledger_id === id.B);
  assert.equal(A.tech.answers[1], '12 years'); assert.equal(A.commercial, null);
  assert.match((await S.call('POST', `/api/vms/tenders/${t.id}/bidders/${A.id}/evaluate`, { result: 'qualified' })).body.error, /EMD/);
  ok(await S.call('POST', `/api/vms/tenders/${t.id}/bidders/${A.id}/emd`, { status: 'received', ref: 'UTR HDFC0001234' }));
  ok(await S.call('POST', `/api/vms/tenders/${t.id}/bidders/${A.id}/evaluate`, { result: 'qualified' }));
  assert.equal((await S.call('POST', `/api/vms/tenders/${t.id}/open`, {})).status, 409);                             // B not evaluated yet
  assert.equal((await S.call('POST', `/api/vms/tenders/${t.id}/bidders/${Bb.id}/evaluate`, { result: 'disqualified' })).status, 400);  // reason needed
  ok(await S.call('POST', `/api/vms/tenders/${t.id}/bidders/${Bb.id}/evaluate`, { result: 'qualified' }));
  ok(await S.call('POST', `/api/vms/tenders/${t.id}/open`, {})); ok(await other('POST', `/api/vms/tenders/${t.id}/open`, {}));
  const v = ok(await S.call('GET', `/api/vms/tenders/${t.id}`)); assert.equal(v.status, 'opened');
  const rows = Object.fromEntries(v.comparison.rows.map((r: any) => [r.name, r]));
  assert.equal(rows['Apex Castings'].landed, 65000); assert.equal(rows['Bharat Micro Forge'].landed, 64500);
  assert.equal(rows['Apex Castings'].rank, 1);                                                                    // 30 days' credit makes Apex cheaper
  assert.match((await S.call('POST', `/api/vms/tenders/${t.id}/award`, { bidder_id: Bb.id })).body.error, /L1/);
  const aw = ok(await S.call('POST', `/api/vms/tenders/${t.id}/award`, { bidder_id: A.id }));
  const po = (await S.db.query(`select d.party_ledger_id, d.kind, (select sum(qty * rate)::float from trade_doc_line where doc_id = d.id) value from trade_doc d where d.id = $1`, [aw.order_id])).rows[0];
  assert.equal(po.kind, 'purchase_order'); assert.equal(po.party_ledger_id, id.A); assert.equal(po.value, 65000);
  assert.equal(ok(await V('A', 'GET', `/api/vp/tenders/${t.id}`)).result, 'awarded'); assert.equal(ok(await V('B', 'GET', `/api/vp/tenders/${t.id}`)).result, 'not_awarded');
  assert.equal((await V('B', 'GET', `/api/vp/tenders/${t.id}`)).body.bid.commercial.lines[0].rate, 480);            // own bid only
  assert.equal((await S.call('POST', `/api/vms/tenders/${t.id}/bidders/${A.id}/emd`, { status: 'refunded' })).status, 400);
  ok(await S.call('POST', `/api/vms/tenders/${t.id}/bidders/${A.id}/emd`, { status: 'adjusted', ref: 'Adjusted against PO bills' }));
});

test('vms05.single: single envelope with one opener; withdraw and re-bid; cancel with reason', async () => {
  const t = ok(await S.call('POST', '/api/vms/tenders', { title: 'Impellers spot buy', kind: 'single', bid_due: `${day(2)}T12:00`, lines: [{ item_id: id.i2, qty: 20 }], bidders: [id.A, id.C] }));
  ok(await S.call('POST', `/api/vms/tenders/${t.id}/publish`, {}));
  ok(await V('C', 'POST', `/api/vp/tenders/${t.id}/bid`, { commercial: { lines: [{ rate: 320 }], valid_until: day(30) } }));
  ok(await V('C', 'POST', `/api/vp/tenders/${t.id}/withdraw`, {}));
  const r = ok(await V('C', 'POST', `/api/vp/tenders/${t.id}/bid`, { commercial: { lines: [{ rate: 305 }], valid_until: day(30) } })); assert.equal(r.replaced, false);
  await S.db.query(`update vms_tender set bid_due = now() - interval '1 minute', opening_at = now() - interval '1 minute' where id = $1`, [t.id]);
  assert.equal(ok(await S.call('POST', `/api/vms/tenders/${t.id}/open`, {})).opened, true);
  const v = ok(await S.call('GET', `/api/vms/tenders/${t.id}`)); assert.equal(v.comparison.rows.length, 1); assert.equal(v.comparison.rows[0].lines[0], 305);
  assert.equal((await S.call('POST', `/api/vms/tenders/${t.id}/cancel`, {})).status, 400);
  ok(await S.call('POST', `/api/vms/tenders/${t.id}/cancel`, { note: 'Only one bid: will re-tender' }));
  assert.equal(ok(await V('C', 'GET', '/api/vp/tenders')).find((x: any) => x.id === t.id).result, 'cancelled');
});
