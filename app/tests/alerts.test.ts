// PLT-17 alerts: gathered from compliance, TDS and other screens; a user can put one off and bring it back.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { today } from '../server/src/routes/compliance.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const ago = (n: number) => { const d = new Date(today() + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('alerts: overdue filings and unpaid TDS show; putting one off hides it from the count', async () => {
  let a = ok(await S.call('GET', '/api/alerts'));
  assert.ok(!a.alerts.some((x: any) => x.code === 'tds_unpaid'));          // advance tax may already show as overdue
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  const ca = ok(await S.call('POST', '/api/ledgers', { name: 'Joshi and Co', group_id: await S.group('sc'), gstin: '27AAPFU0939F1ZV', tds_section: 'professional' })).id;
  const svc = ok(await S.call('POST', '/api/items', { name: 'Services', hsn: '998519', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: ago(60), ref_no: 'J-1', party_id: ca, lines: [{ item_id: svc, qty: 1, rate: 60000 }] }));
  a = ok(await S.call('GET', '/api/alerts'));
  const codes = a.alerts.map((x: any) => x.code);
  assert.ok(codes.includes('filing_overdue')); assert.ok(codes.includes('tds_unpaid'));
  assert.equal(a.alerts[0].level, 'error');
  const n = a.count;
  ok(await S.call('POST', '/api/alerts/snooze', { code: 'tds_unpaid', days: 1 }));
  a = ok(await S.call('GET', '/api/alerts'));
  assert.equal(a.count, n - 1); assert.equal(a.alerts.find((x: any) => x.code === 'tds_unpaid').snoozed_until, today());
  ok(await S.call('POST', '/api/alerts/snooze', { code: 'tds_unpaid', days: 0 }));
  assert.equal(ok(await S.call('GET', '/api/alerts')).count, n);
  assert.equal((await S.call('POST', '/api/alerts/snooze', { code: 'DROP TABLE', days: 1 })).status, 400);
});
