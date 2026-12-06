// PLT-04 compliance calendar: GST (monthly and QRMP), TDS deposits from the books, statements, income tax, open notices; marking done.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('compliance.calendar: due dates by registration type, TDS, income tax; marking a filing done', async () => {
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '29AABCS1234F1ZN', valid_from: '2025-04-01', return_freq: 'qrmp' }));
  ok(await S.call('PUT', '/api/settings/tds.tan', { value: 'PNES12345A' }));
  const r = ok(await S.call('GET', '/api/compliance/calendar?on=2026-07-15&from=2026-07-01&to=2026-07-31'));
  const at = (title: string, detail = '') => r.items.filter((x: any) => x.title === title && x.detail.includes(detail)).map((x: any) => x.date);
  assert.deepEqual(at('GSTR-1', '27AABCS1234F1ZR'), ['2026-07-11']);
  assert.deepEqual(at('GSTR-3B', '27AABCS1234F1ZR'), ['2026-07-20']);
  assert.deepEqual(at('GSTR-1 (quarterly)'), ['2026-07-13']);
  assert.deepEqual(at('GSTR-3B (quarterly)'), ['2026-07-22']);                    // Karnataka (29) is in the 22nd group
  assert.deepEqual(at('TDS deposit'), ['2026-07-07']);
  assert.deepEqual(at('Form 140'), ['2026-07-31']);
  assert.deepEqual(at('Income tax return'), ['2026-10-31'].filter(d => d <= '2026-07-31'));   // company: 31 October, outside the window
  const g1 = r.items.find((x: any) => x.title === 'GSTR-1' && x.detail.includes('27AABCS'));
  assert.equal(g1.status, 'overdue');
  assert.equal(r.items.find((x: any) => x.title === 'TDS deposit').status, 'done');  // nothing deducted in June
  assert.equal((await S.call('POST', '/api/compliance/done', { key: 'TDSDEP|2026-06', done_on: '2026-07-05' })).status, 400);
  ok(await S.call('POST', '/api/compliance/done', { key: g1.key, done_on: '2026-07-12', ref: 'AA270726123456X' }));
  const r2 = ok(await S.call('GET', '/api/compliance/calendar?on=2026-07-15&from=2026-07-01&to=2026-07-31'));
  const x = r2.items.find((y: any) => y.key === g1.key);
  assert.deepEqual([x.status, x.ref], ['done_late', 'AA270726123456X']);
  ok(await S.call('DELETE', `/api/compliance/done?key=${encodeURIComponent(g1.key)}`));
  const y = ok(await S.call('GET', '/api/compliance/calendar?on=2026-07-15&from=2026-06-01&to=2026-12-31')).items;
  assert.deepEqual(y.filter((i: any) => i.title === 'Advance tax').map((i: any) => i.date), ['2026-06-15', '2026-09-15', '2026-12-15']);
  assert.deepEqual(y.filter((i: any) => i.title === 'GSTR-9 (annual)').map((i: any) => i.date), ['2026-12-31', '2026-12-31']);
  assert.deepEqual(y.filter((i: any) => i.title === 'PMT-06').map((i: any) => i.date), ['2026-06-25', '2026-08-25', '2026-09-25', '2026-11-25', '2026-12-25']);
});
