// AI-11 Blocked-credit checker: purchases whose credit is blocked under section 17(5) are found and explained.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { blockedRule } from '../server/src/lib/blocked.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' })); });
after(async () => { await S.done(); });

test('blocked: rules by name and HSN/SAC', () => {
  assert.equal(blockedRule('Diwali Gift Hamper')?.sec, '17(5)(h)');
  assert.equal(blockedRule('Staff lunch expenses')?.code, 'food');
  assert.equal(blockedRule('Outdoor service', '996334')?.code, 'food');
  assert.equal(blockedRule('Honda City car')?.code, 'motor_vehicle');
  assert.equal(blockedRule('Gym membership fee')?.code, 'club');
  assert.equal(blockedRule('Cement OPC 53'), undefined);
  assert.equal(blockedRule('Cardboard boxes'), undefined);      // "car" inside a word is not a car
  assert.equal(blockedRule('Foodgrade drum'), undefined);
});

test('blocked: credit taken on blocked purchases shows in GST checks', async () => {
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Shree Sweets', group_id: await S.group('sc'), gstin: '27AAACK1234Q1ZD' })).id;
  id.gift = ok(await S.call('POST', '/api/items', { name: 'Diwali Gift Hamper', hsn: '2106', uqc: 'NOS', gst_rate: 5 })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-10-20', ref_no: 'SS-101', party_id: id.sup, lines: [{ item_id: id.gift, qty: 20, rate: 1000 }] }));
  // An expense entered as a journal with input tax.
  const lunch = ok(await S.call('POST', '/api/ledgers', { name: 'Staff Lunch Expenses', group_id: await S.group('ie') })).id;
  const tax = (await S.db.query(`select system_code, id from ledger where company_id = $1 and system_code in ('cgst_in','sgst_in')`, [S.company])).rows;
  const L = Object.fromEntries(tax.map((t: any) => [t.system_code, t.id]));
  ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-10-25', lines: [{ ledger_id: lunch, dr: 1000 }, { ledger_id: L.cgst_in, dr: 25 }, { ledger_id: L.sgst_in, dr: 25 }, { ledger_id: id.sup, cr: 1050 }] }));
  const r = ok(await S.call('GET', '/api/itc/blocked?period=2026-10'));
  assert.deepEqual(r.rows.map((x: any) => [x.what, x.rule, x.tax]), [['Diwali Gift Hamper', 'gifts', 1000], ['Staff Lunch Expenses', 'food', 50]]);
  assert.equal(r.tax, 1050);
  const q = ok(await S.call('GET', '/api/gst/checks?period=2026-10'));
  assert.equal(q.checks.find((x: any) => x.code === 'itc_blocked').rows.length, 2);
  // Once the item is marked blocked, a new bill is not flagged; the hint for the item form says why.
  const h = ok(await S.call('GET', '/api/itc/blocked-hint?name=Diwali%20Gift%20Hamper'));
  assert.equal(h.sec, '17(5)(h)');
  ok(await S.call('PUT', `/api/items/${id.gift}`, { name: 'Diwali Gift Hamper', hsn: '2106', uqc: 'NOS', itc_type: 'blocked' }));
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-10-28', ref_no: 'SS-102', party_id: id.sup, lines: [{ item_id: id.gift, qty: 5, rate: 1000 }] }));
  assert.equal(ok(await S.call('GET', '/api/itc/blocked?period=2026-10')).rows.length, 2);
  assert.equal(ok(await S.call('GET', '/api/itc/blocked-hint?name=Cement')), null);
});
