// Regression round 8 (EXIM EXM-01..04): BUG-44..50.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const SB = (voucher_id: string, x: any) => S.call('POST', '/api/exim/shipping-bills', { voucher_id, port_code: 'INMUN1', exch_rate: 83, ...x });
const sbOf = async (sid: string) => ok(await S.call('GET', '/api/exim/shipping-bills/' + sid));
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.us = ok(await S.call('POST', '/api/ledgers', { name: 'Harbor Imports LLC', group_id: await S.group('sd'), currency: 'USD', gst_treatment: 'overseas', state_code: '96', is_bill_wise: true })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'EEFC Bank', group_id: await S.group('bank') })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Guangzhou Metals', group_id: await S.group('sc'), gst_treatment: 'overseas' })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Copper Bowl', hsn: '7418', uqc: 'NOS', gst_rate: 12 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.item, qty: 1000, rate: 300 }));
  ok(await S.call('PUT', '/api/fx/rates', { currency: 'USD', on_date: '2026-08-01', rate: 84 }));
  const inv = async (date: string, qty: number) => ok(await S.call('POST', '/api/invoices', { kind: 'sales', date, party_id: id.us, lut: true, lines: [{ item_id: id.item, qty, rate: 10 }] })).id;
  id.i1 = await inv('2026-08-10', 100); id.i2 = await inv('2026-08-20', 100);
});
after(async () => { await S.done(); });

test('BUG-44: a cancelled incentive journal can be booked again; a cancelled drawback receipt no longer counts', async () => {
  id.sb1 = ok(await SB(id.i1, { sb_no: '8100001', sb_date: '2026-08-11', scheme: 'both', rodtep_pct: 1, drawback_pct: 2 })).id;   // FOB 83,000: RoDTEP 830, drawback 1,660
  const a = ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb1}/accrue`, {}));
  ok(await S.call('POST', `/api/vouchers/${a.voucher_id}/cancel`, { reason: 'Wrong rate' }));
  assert.equal((await sbOf(id.sb1)).incentive_voucher_id, null);
  ok(await SB(id.i1, { sb_no: '8100001', sb_date: '2026-08-11', scheme: 'both', rodtep_pct: 1.5, drawback_pct: 2 }));   // rate can change again
  ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb1}/accrue`, {}));
  const r = ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb1}/receive`, { kind: 'drawback', amount: 1660, date: '2026-10-01', bank_ledger_id: id.bank }));
  assert.equal((await sbOf(id.sb1)).drawback_received, 1660);
  ok(await S.call('POST', `/api/vouchers/${r.voucher_id}/cancel`, { reason: 'Bounced' }));
  assert.equal((await sbOf(id.sb1)).drawback_received, 0);
  ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb1}/receive`, { kind: 'drawback', amount: 1660, date: '2026-10-05', bank_ledger_id: id.bank }));
});

test('BUG-45: the same remittance (IRM) cannot be entered twice on a shipping bill', async () => {
  ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb1}/realise`, { amount_fc: 400, date: '2026-09-15', irm: 'IRM001' }));
  assert.equal((await S.call('POST', `/api/exim/shipping-bills/${id.sb1}/realise`, { amount_fc: 400, date: '2026-09-15', irm: 'irm001' })).status, 409);
});

test('BUG-46: editing a shipping bill keeps the extended realisation date', async () => {
  id.sb2 = ok(await SB(id.i2, { sb_no: '8100002', sb_date: '2026-08-21' })).id;
  ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb2}/edpms`, { status: 'extension', realise_by: '2027-08-21' }));
  ok(await SB(id.i2, { sb_no: '8100002', sb_date: '2026-08-21', origin: 'COO 55' }));
  assert.equal((await sbOf(id.sb2)).realise_by, '2027-08-21');
});

test('BUG-47: an export invoice with a shipping bill cannot be cancelled; the bill can be removed first unless something hangs on it', async () => {
  assert.equal((await S.call('POST', `/api/vouchers/${id.i2}/cancel`, { reason: 'Order cancelled' })).status, 409);
  assert.equal((await S.call('DELETE', `/api/exim/shipping-bills/${id.sb1}`)).status, 409);   // incentive booked and money in
  ok(await S.call('DELETE', `/api/exim/shipping-bills/${id.sb2}`));
  ok(await S.call('POST', `/api/vouchers/${id.i2}/cancel`, { reason: 'Order cancelled' }));
});

test('BUG-48: licence dates before issue and negative duty refused', async () => {
  assert.equal((await S.call('POST', '/api/exim/licences', { kind: 'epcg', number: 'E1', issued_on: '2026-06-01', obligation_until: '2026-05-01', duty_saved: 1000 })).status, 400);
  const a = ok(await S.call('POST', '/api/exim/licences', { kind: 'advance', number: 'A1', issued_on: '2026-06-01', obligation: 80000 })); id.lic = a.id;
  assert.equal((await S.call('POST', `/api/exim/licences/${a.id}/imports`, { date: '2026-05-10', item: 'Copper', value: 100 })).status, 400);
  assert.equal((await S.call('POST', `/api/exim/licences/${a.id}/imports`, { date: '2026-07-10', item: 'Copper', value: 100, duty_saved: -50 })).status, 400);
});

test('BUG-49: a shipping bill against a redeemed licence can still be corrected', async () => {
  ok(await SB(id.i1, { sb_no: '8100001', sb_date: '2026-08-11', scheme: 'both', rodtep_pct: 1.5, drawback_pct: 2, licence_id: id.lic }));
  ok(await S.call('POST', `/api/exim/licences/${id.lic}/close`, { date: '2026-11-01' }));
  ok(await SB(id.i1, { sb_no: '8100001', sb_date: '2026-08-11', scheme: 'both', rodtep_pct: 1.5, drawback_pct: 2, licence_id: id.lic, origin: 'COO 77' }));
});

test('BUG-50: import invoice value below what is paid, or a new currency after payments, refused', async () => {
  const bill = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-09-10', ref_no: 'GZ-1', party_id: id.sup, lines: [{ item_id: id.item, qty: 10, rate: 600 }] })).id;
  ok(await S.call('POST', '/api/bills-of-entry', { be_no: '5500001', be_date: '2026-09-18', port_code: 'INNSA1', purchase_id: bill, pay_ledger_id: id.bank, lines: [{ description: 'Sheet', hsn: '7409', assessable: 6000, bcd_rate: 5, igst_rate: 18 }] }));
  const be = ok(await S.call('GET', '/api/exim/imports'))[0];
  ok(await S.call('PUT', `/api/exim/imports/${be.id}`, { currency: 'USD', invoice_fc: 72 }));
  ok(await S.call('POST', `/api/exim/imports/${be.id}/payments`, { amount_fc: 50, date: '2026-10-01' }));
  assert.equal((await S.call('PUT', `/api/exim/imports/${be.id}`, { currency: 'USD', invoice_fc: 40 })).status, 400);
  assert.equal((await S.call('PUT', `/api/exim/imports/${be.id}`, { currency: 'EUR', invoice_fc: 72 })).status, 400);
  ok(await S.call('PUT', `/api/exim/imports/${be.id}`, { currency: 'USD', invoice_fc: 80 }));
  assert.equal((await S.call('POST', `/api/bills-of-entry/${be.id}/cancel`, { reason: 'Wrong port' })).status, 409);   // IDPMS payments recorded
});
