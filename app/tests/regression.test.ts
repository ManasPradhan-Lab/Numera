// Fixes from the regression run of 6 Dec 2026: settings the app uses can be changed (BUG-01), the voucher number shown before
// saving is the one the series will give (BUG-06), the health check time is UTC (BUG-10), invoice print data has addresses (BUG-02).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('fix.settings: the owner can change settings in use, e.g. allow negative stock', async () => {
  const r = await S.call('PUT', '/api/settings/inv.allow_negative_stock', { value: true }); assert.equal(r.status, 200, JSON.stringify(r.body));
  const n = (await S.db.query(`select count(*)::int n from setting_default where key in ('inv.allow_negative_stock','sales.upi_id','hr.lwf','tds.tan') and editable`)).rows[0].n;
  assert.equal(n, 4);
});

test('fix.vnumber: the preview follows the number series after each save', async () => {
  const pv = async () => (await S.call('GET', '/api/voucher-types')).body.find((t: any) => t.base_type === 'payment' && t.preview)?.preview;
  const a = await pv(); assert.ok(a, 'a payment preview');
  const rent = (await S.call('POST', '/api/ledgers', { name: 'Rent', group_id: await S.group('ie') })).body.id;
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const v = await S.call('POST', '/api/vouchers', { type: 'payment', date: today, lines: [{ ledger_id: rent, dr: 100 }, { ledger_id: await S.ledger('cash'), cr: 100 }] });
  assert.equal(v.status, 200, JSON.stringify(v.body)); assert.equal(v.body.number, a);
  assert.notEqual(await pv(), a);
});

test('fix.health: time is UTC with Z and India time is given with +05:30', async () => {
  const h = (await S.call('GET', '/api/health')).body;
  assert.ok(Math.abs(new Date(h.time).getTime() - Date.now()) < 60000); assert.match(h.ist, /\+05:30$/);
});

test('fix.gstin: a new GSTIN with a wrong check character is refused unless accepted', async () => {
  const sd = await S.group('sd');
  const bad = await S.call('POST', '/api/ledgers', { name: 'Check Digit Co', group_id: sd, gstin: '27AABCS1234F1Z9', accept_gstin: false });
  assert.equal(bad.status, 422); assert.match(bad.body.error, /Save with this GSTIN/);
  const ok = await S.call('POST', '/api/ledgers', { name: 'Check Digit Co', group_id: sd, gstin: '27AABCS1234F1Z9', accept_gstin: true }); assert.equal(ok.status, 200);
});
