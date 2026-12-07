// VMS-09 Supplier performance: scorecard from POs, GRNs and quality checks (on time, in full, quality; empty measures left out);
// corrective action requests (SCAR) answered by the supplier from its login, sent back, closed; announcements by category, read receipts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { scoreOf } from '../server/src/vms/performance.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {}; let ck = '';
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const V = async (m: string, u: string, p?: any) => { const r = await S.app.inject({ method: m as any, url: u, payload: p, headers: { cookie: ck } }); return { status: r.statusCode, body: JSON.parse(r.body || 'null') }; };
const po = async (sup: string, date: number, due: number, qty: number) => ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: day(date), due_date: day(due), party_id: sup, lines: [{ item_id: id.item, qty, rate: 100 }] }));
const grn = async (sup: string, p: any, date: number, qty: number) => ok(await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: day(date), party_id: sup, lines: [{ item_id: id.item, qty, from_doc_id: p.id, from_line_no: 1 }] }));

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  id.a = ok(await S.call('POST', '/api/ledgers', { name: 'Ganga Castings', group_id: await S.group('sc'), is_bill_wise: true })).id;
  id.b = ok(await S.call('POST', '/api/ledgers', { name: 'Yamuna Forge', group_id: await S.group('sc'), is_bill_wise: true })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Pump Casing', hsn: '8413', uqc: 'NOS', gst_rate: 18 })).id;
  const p1 = await po(id.a, -30, -20, 100); const g1 = await grn(id.a, p1, -22, 100);                   // on time, in full
  const p2 = await po(id.a, -15, -10, 50); await grn(id.a, p2, -8, 50);                                  // two days late
  const p3 = await po(id.b, -12, -5, 40); await grn(id.b, p3, -6, 40);
  await S.db.query(`insert into qc_inspection (company_id, number, date, stage, source_kind, source_id, party_ledger_id, item_id, qty_received, qty_inspected, qty_rejected, verdict, outcome, reason)
    values ($1,'QC/T1',$2,'receipt','trade_doc',$3,$4,$5,100,100,10,'fail','part','Blow holes')`, [S.company, day(-22), g1.id, id.a, id.item]);
  await S.db.query(`insert into supplier_category (company_id, ledger_id, category) values ($1,$2,'Castings')`, [S.company, id.a]);
  const inv = ok(await S.call('POST', '/api/vendor-logins', { ledger_id: id.a, email: 'qa@ganga.in', name: 'Quality' })); ok(await S.call('POST', `/api/vp/invite/${inv.invite_token}`, { password: 'GangaCast@2026x' }));
  const lg = await S.app.inject({ method: 'POST', url: '/api/vp/login', payload: { email: 'qa@ganga.in', password: 'GangaCast@2026x' } }); ck = String(lg.headers['set-cookie']).split(';')[0];
});
after(async () => { await S.done(); });

test('vms09.rules: weighted score from measures with data; grades', () => {
  const z = { deliveries: { total: 0, on_time: 0 }, lines: { total: 0, full: 0 }, qc: { inspected: 0, rejected: 0 }, bills: { total: 0, clean: 0 }, bids: { invited: 0, answered: 0 } };
  assert.equal(scoreOf(z).score, null); assert.equal(scoreOf(z).grade, null);
  const s = scoreOf({ ...z, deliveries: { total: 2, on_time: 1 }, lines: { total: 2, full: 1 }, qc: { inspected: 100, rejected: 10 } });
  assert.deepEqual([s.on_time, s.in_full, s.quality, s.price, s.score, s.grade], [50, 50, 90, null, 65, 'C']);
  assert.equal(scoreOf({ ...z, deliveries: { total: 4, on_time: 4 }, bills: { total: 2, clean: 1 } }).score, 87.5);
  assert.equal(scoreOf({ ...z, bids: { invited: 4, answered: 3 } }).grade, 'B');
  assert.equal(scoreOf({ ...z, deliveries: { total: 4, on_time: 1 } }).grade, 'D');
});

test('vms09.flow: scorecard, detail with late GRN and rejects; SCAR answered, sent back, closed; announcements', async () => {
  const sc = ok(await S.call('GET', '/api/vms/performance'));
  const a = sc.suppliers.find((r: any) => r.ledger_id === id.a), b = sc.suppliers.find((r: any) => r.ledger_id === id.b);
  assert.deepEqual([a.on_time, a.in_full, a.quality, a.score, a.grade], [50, 50, 90, 65, 'C']); assert.equal(b.grade, 'A');
  assert.equal(sc.suppliers[0].ledger_id, id.b); assert.equal(sc.counts.A, 1); assert.equal(sc.counts.C, 1);
  const d = ok(await S.call('GET', `/api/vms/performance/${id.a}`)); assert.equal(d.late.length, 1); assert.equal(d.late[0].days_late, 2); assert.equal(d.rejects[0].rejected, 10);
  // corrective action request
  assert.equal((await S.call('POST', '/api/vms/scars', { ledger_id: id.a, title: 'Blow holes' })).status, 400);
  assert.equal((await S.call('POST', '/api/vms/scars', { ledger_id: id.a, title: 'x', issue: 'y', due_on: day(-1) })).status, 400);
  const s = ok(await S.call('POST', '/api/vms/scars', { ledger_id: id.a, title: 'Blow holes in pump casings', issue: '10 of 100 rejected at receipt', source: 'quality', ref: 'QC/T1', due_on: day(10) }));
  assert.equal(s.number, 'SCAR/0001'); assert.equal(ok(await S.call('GET', '/api/vms/performance')).counts.open_scars, 1);
  assert.equal((await S.call('POST', `/api/vms/scars/${s.id}/close`, { note: 'ok' })).status, 409);                       // not answered yet
  const mine = ok(await V('GET', '/api/vp/performance')); assert.equal(mine.score.grade, 'C'); assert.equal(mine.scars[0].number, 'SCAR/0001'); assert.ok(Array.isArray(mine.debit_notes));
  assert.equal((await V('POST', `/api/vp/scars/${s.id}/respond`, { root_cause: 'Moist sand' })).status, 400);
  ok(await V('POST', `/api/vp/scars/${s.id}/respond`, { root_cause: 'Moist sand in moulds', action: 'Sand dryer installed', action_by: day(5) }));
  assert.equal((await V('POST', `/api/vp/scars/${s.id}/respond`, { root_cause: 'a', action: 'b', action_by: day(5) })).status, 404);  // already answered
  ok(await S.call('POST', `/api/vms/scars/${s.id}/reopen`, { note: 'Send the moisture test report too' }));
  let r = ok(await S.call('GET', '/api/vms/scars')).find((x: any) => x.id === s.id); assert.equal(r.status, 'open'); assert.equal(r.rounds, 1);
  ok(await V('POST', `/api/vp/scars/${s.id}/respond`, { root_cause: 'Moist sand in moulds', action: 'Dryer plus moisture test per lot (report attached)', action_by: day(5) }));
  assert.equal((await S.call('POST', `/api/vms/scars/${s.id}/close`, {})).status, 400);
  ok(await S.call('POST', `/api/vms/scars/${s.id}/close`, { note: 'Next 3 lots passed inspection' }));
  r = ok(await S.call('GET', '/api/vms/scars')).find((x: any) => x.id === s.id); assert.equal(r.status, 'closed'); assert.equal(r.responded_by, 'qa@ganga.in');
  // announcements: all suppliers, or only those approved in a category
  const all = ok(await S.call('POST', '/api/vms/announcements', { title: 'Diwali shutdown', body: 'Stores closed 20-24 Oct' }));
  ok(await S.call('POST', '/api/vms/announcements', { title: 'New casting drawing', body: 'Rev C applies from 1 Jan', category: 'Castings' }));
  ok(await S.call('POST', '/api/vms/announcements', { title: 'Paper GSM change', body: 'x', category: 'Paper' }));
  assert.equal((await S.call('POST', '/api/vms/announcements', { title: 't', body: 'b', from_on: day(5), to_on: day(1) })).status, 400);
  const seen = ok(await V('GET', '/api/vp/announcements')); assert.deepEqual(seen.map((x: any) => x.title).sort(), ['Diwali shutdown', 'New casting drawing']);
  ok(await V('POST', `/api/vp/announcements/${all.id}/read`)); ok(await V('POST', `/api/vp/announcements/${all.id}/read`));
  assert.equal(ok(await V('GET', '/api/vp/announcements')).find((x: any) => x.id === all.id).read, true);
  assert.equal(ok(await S.call('GET', '/api/vms/announcements')).find((x: any) => x.id === all.id).reads, 1);
  ok(await S.call('POST', `/api/vms/announcements/${all.id}/end`));
  assert.equal(ok(await V('GET', '/api/vp/announcements')).length, 1);
});
