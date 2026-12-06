// DSK-01 visitor register and gate kiosk: check in, pass numbers, ID last 4 only, repeat visitor, expected visitor, check out by pass, overstay alert.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('visitors: check in with pass, only last 4 of ID kept, repeat visitor found, check out by pass number', async () => {
  const hosts = ok(await S.call('GET', '/api/visitors/hosts')); assert.equal(hosts.length, 1);
  assert.equal((await S.call('POST', '/api/visitors', { name: '' })).status, 400);
  assert.equal((await S.call('POST', '/api/visitors', { name: 'Ravi', phone: '12345' })).status, 400);
  const v = ok(await S.call('POST', '/api/visitors', { name: 'Ravi Kumar', phone: '98450 12345', from_company: 'Acme Pumps', purpose: 'Service visit', host_user_id: hosts[0].id, id_type: 'aadhaar', id_no: '2345 6789 0123', people: 2 }));
  assert.match(v.pass_no, /^G\d{6}-001$/); assert.equal(v.status, 'in'); assert.equal(v.id_last4, '0123'); assert.equal(v.host, hosts[0].name);
  const raw = (await S.db.query('select row_to_json(g)::text t from gate_entry g where id = $1', [v.id])).rows[0].t; assert.ok(!raw.includes('23456789'));
  const truck = ok(await S.call('POST', '/api/visitors', { kind: 'material_in', name: 'Driver Sunil', vehicle_no: 'mh 12 ab 1234', carrying: '40 bags cement', doc_ref: 'Supplier bill 778' }));
  assert.ok(truck.pass_no.endsWith('-002')); assert.equal(truck.vehicle_no, 'MH12AB1234');
  assert.equal((await S.call('POST', '/api/visitors', { kind: 'vehicle', name: 'X' })).status, 400);
  const f = ok(await S.call('GET', '/api/visitors/find?phone=9845012345')); assert.equal(f.from_company, 'Acme Pumps');
  const day = ok(await S.call('GET', `/api/visitors?date=${today()}`)); assert.equal(day.rows.length, 2); assert.equal(day.inside.people, 2); assert.equal(day.inside.vehicles, 1);
  const out = ok(await S.call('POST', '/api/visitors/out', { pass_no: v.pass_no.toLowerCase() })); assert.equal(out.status, 'out'); assert.ok(out.out_at);
  assert.equal((await S.call('POST', '/api/visitors/out', { pass_no: v.pass_no })).status, 409);
  assert.equal((await S.call('PUT', `/api/visitors/${v.id}`, { purpose: 'x' })).status, 409);
});

test('visitors: expected visitor checked in on arrival; cancel; overstay shows in alerts', async () => {
  const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const e = ok(await S.call('POST', '/api/visitors', { name: 'Auditor Mehta', phone: '9811100000', purpose: 'Stock audit', host_name: 'Accounts', expected_on: tomorrow }));
  assert.equal(e.status, 'expected'); assert.equal(e.in_at, null);
  const e2 = ok(await S.call('POST', '/api/visitors', { name: 'Courier', expect: true, expected_on: today() }));
  ok(await S.call('POST', `/api/visitors/${e2.id}/cancel`));
  assert.equal(ok(await S.call('GET', `/api/visitors?date=${tomorrow}&status=expected`)).rows.length, 1);
  const i = ok(await S.call('POST', `/api/visitors/${e.id}/in`, { id_type: 'pan', id_no: 'ABCPM1234Z' }));
  assert.equal(i.status, 'in'); assert.equal(i.id_last4, '234Z');
  assert.equal((await S.call('POST', `/api/visitors/${e.id}/in`, {})).status, 409);
  await S.db.query(`update gate_entry set in_at = now() - interval '10 hours' where id = $1`, [e.id]);
  const os = ok(await S.call('GET', '/api/visitors/overstay')); assert.equal(os.length, 1); assert.equal(os[0].name, 'Auditor Mehta');
  const al = ok(await S.call('GET', '/api/alerts')); const a = (al.alerts ?? al).find((x: any) => x.code === 'visitor_overstay'); assert.ok(a); assert.equal(a.count, 1);
});
