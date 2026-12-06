// GST-09 GSTIN check character and GST-13 GST checks (GQ01): masters and entries that would make a return wrong.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { gstinProblem, gstinCheckChar } from '../shared/gstin.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const rows = (r: any, code: string) => r.checks.find((k: any) => k.code === code).rows;

test('gst.gstin: the check character is worked out the portal’s way', () => {
  assert.equal(gstinProblem('27AAPFU0939F1ZV'), null);                  // a published, valid GSTIN
  assert.equal(gstinCheckChar('27AAPFU0939F1Z'), 'V');
  assert.match(gstinProblem('27AAPFU0939F1Z5')!, /should be V/);       // one character off
  assert.match(gstinProblem('27AAPUF0939F1ZV')!, /should be/);         // two characters swapped
  assert.match(gstinProblem('45AAPFU0939F1ZV')!, /not a GST state code/);
  assert.match(gstinProblem('27AAPFU0939F1Z')!, /15 characters/);
  assert.equal(gstinProblem(''), null);
});

before(async () => {
  S = await signedIn('owner');
  const reg = ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  assert.match(reg.warnings[0], /should be R/);                        // saved, but flagged
  const mk = async (k: string, b: any) => (id[k] = ok(await S.call('POST', '/api/ledgers', { is_bill_wise: true, ...b })).id);
  await mk('kaj', { name: 'Kajaria Depot', group_id: await S.group('sc'), gstin: '27AAACK1234Q1ZD' });
  await mk('ank', { name: 'Ankit Polymers', group_id: await S.group('sc') });              // no GSTIN, charges GST anyway
  await mk('cus', { name: 'Ravi Builders', group_id: await S.group('sd'), gstin: '27AAACC1234Q1ZL' });
  const bad = ok(await S.call('POST', '/api/ledgers', { name: 'Typo Traders', group_id: await S.group('sd'), gstin: '27AAACC1234Q1Z9' }));
  assert.match(bad.warnings[0], /should be L/); id.typo = bad.id;
  await mk('odd', { name: 'Odd Mart', group_id: await S.group('sd'), gstin: '29AAACR5055K1Z3', gst_treatment: 'consumer' });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  id.glue = ok(await S.call('POST', '/api/items', { name: 'Tile Adhesive', hsn: '3214', uqc: 'NOS', gst_rate: 18 })).id;
  id.nor = ok(await S.call('POST', '/api/items', { name: 'Spacer Clips', uqc: 'NOS' })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-05', ref_no: 'KD/12', party_id: id.kaj, lines: [{ item_id: id.tile, qty: 50, rate: 400 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-09', ref_no: 'KD-0012', party_id: id.kaj, lines: [{ item_id: id.tile, qty: 50, rate: 400 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-10', ref_no: 'AP-7', party_id: id.ank, lines: [{ item_id: id.glue, qty: 10, rate: 300 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-15', party_id: id.cus, lines: [{ item_id: id.tile, qty: 5, rate: 600 }] }));
});
after(async () => { await S.done(); });

test('gst.checks: GSTINs and masters that do not fit are listed with a fix', async () => {
  const r = ok(await S.call('GET', '/api/gst/checks?period=2026-05'));
  assert.deepEqual(rows(r, 'own_gstin').map((x: any) => x.ref), ['27AABCS1234F1Z5']);
  assert.deepEqual(rows(r, 'party_gstin').map((x: any) => x.name), ['Typo Traders']);
  assert.deepEqual(rows(r, 'party_type').map((x: any) => x.name), ['Odd Mart']);
  assert.ok(rows(r, 'party_state').some((x: any) => x.name === 'Ankit Polymers'));
  assert.deepEqual(rows(r, 'item_hsn').map((x: any) => x.name), ['Spacer Clips']);
  assert.deepEqual(rows(r, 'item_rate').map((x: any) => x.name), ['Spacer Clips']);
  ok(await S.call('PUT', '/api/settings/gst.hsn_digits', { value: '6' }));
  const r6 = ok(await S.call('GET', '/api/gst/checks?period=2026-05'));
  assert.deepEqual(rows(r6, 'item_hsn').map((x: any) => x.name), ['Spacer Clips', 'Tile Adhesive']);
  assert.ok(r.checks.every((k: any) => k.fix && k.title));
});

test('gst.checks: credit on bills without a supplier GSTIN, and the same bill entered twice', async () => {
  const r = ok(await S.call('GET', '/api/gst/checks?period=2026-05'));
  const itc = rows(r, 'itc_no_gstin'); assert.equal(itc.length, 1); assert.equal(itc[0].name, 'Ankit Polymers'); assert.match(itc[0].detail, /540\.00/);
  const dup = rows(r, 'dup_bill'); assert.equal(dup.length, 1); assert.match(dup[0].detail, /KD\/12.*KD-0012/);
  assert.equal(rows(r, 'line_hsn').length, 0);
});

test('gst.checks: plain vouchers on GST ledgers, a GSTIN changed after billing, entries after the set-off', async () => {
  const L = ok(await S.call('GET', '/api/ledgers')); const led = (n: string) => L.find((l: any) => l.name === n).id;
  ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-05-31', narration: 'ITC adjusted by hand', lines: [{ ledger_id: led('Input CGST'), dr: 100 }, { ledger_id: id.kaj, cr: 100 }] }));
  const cus = ok(await S.call('GET', `/api/ledgers/${id.cus}`));
  const now = '27AAACR5055K1Z' + gstinCheckChar('27AAACR5055K1Z');     // the buyer re-registered under a new PAN
  ok(await S.call('PUT', `/api/ledgers/${id.cus}`, { ...cus, gstin: now, pan: '' }));
  let r = ok(await S.call('GET', '/api/gst/checks?period=2026-05'));
  assert.deepEqual(rows(r, 'plain_gst').map((x: any) => x.name.split(' · ')[1]), ['31-05-2026']);
  assert.match(rows(r, 'gstin_changed')[0].detail, /On invoice 27AAACC1234Q1ZL, ledger now 27AAACR5055K1Z/);
  // June: post the set-off, then add an invoice dated in June.
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-10', party_id: id.kaj, lines: [{ item_id: id.tile, qty: 2, rate: 600 }] }));
  ok(await S.call('POST', '/api/gst/gstr3b/setoff', { period: '2026-06' }));
  assert.equal(rows(ok(await S.call('GET', '/api/gst/checks?period=2026-06')), 'after_setoff').length, 0);
  await new Promise(res => setTimeout(res, 20));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-20', party_id: id.kaj, lines: [{ item_id: id.tile, qty: 1, rate: 600 }] }));
  r = ok(await S.call('GET', '/api/gst/checks?period=2026-06'));
  assert.equal(rows(r, 'after_setoff').length, 1); assert.match(rows(r, 'after_setoff')[0].detail, /after set-off .* for 2026-06/);
});
