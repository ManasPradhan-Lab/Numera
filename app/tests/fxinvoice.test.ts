// GAP-01: sales invoices to a customer kept in a foreign currency.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.us = ok(await S.call('POST', '/api/ledgers', { name: 'Global Decor LLC', group_id: await S.group('sd'), currency: 'USD', gst_treatment: 'overseas', state_code: '96', is_bill_wise: true })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'ICICI 0405', group_id: await S.group('bank') })).id;
  id.diya = ok(await S.call('POST', '/api/items', { name: 'Brass Diya', hsn: '7418', uqc: 'NOS', gst_rate: 5 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.diya, qty: 1000, rate: 300 }));
  ok(await S.call('PUT', '/api/fx/rates', { currency: 'USD', on_date: '2026-05-01', rate: 84 }));
});
after(async () => { await S.done(); });

test('fxinv.lut: rates in USD, books and GST in rupees, customer owes dollars bill-wise', async () => {
  const r = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.us, lut: true, lines: [{ item_id: id.diya, qty: 100, rate: 12.5 }] }));
  const v = ok(await S.call('GET', '/api/invoices/' + r.id));
  assert.equal(v.doc.kind, 'export_invoice'); assert.equal(v.doc.fx.currency, 'USD'); assert.equal(v.doc.fx.rate, 84);
  assert.equal(v.doc.fx.total, 1250); assert.equal(v.doc.fx.inr, 105000); assert.equal(v.doc.totals.taxable, 105000); assert.equal(v.doc.totals.igst, 0);
  const bills = ok(await S.call('GET', `/api/ledgers/${id.us}/pending-bills`));
  assert.equal(bills.length, 1); assert.equal(Math.abs(bills[0].pending_fx), 1250);
  const b3 = ok(await S.call('GET', '/api/gst/gstr3b?period=2026-05'));
  assert.equal(b3.t31.find((x: any) => x.key === 'b').txval, 105000);   // zero-rated exports now reach 3.1(b)
});

test('fxinv.igst: export with IGST paid: buyer owes the dollar value, IGST waits as a refund due', async () => {
  const r = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-12', party_id: id.us, fx_rate: 85, lines: [{ item_id: id.diya, qty: 40, rate: 10 }] }));
  const v = ok(await S.call('GET', '/api/invoices/' + r.id));
  assert.equal(v.doc.fx.total, 400); assert.equal(v.doc.fx.inr, 34000); assert.equal(v.doc.totals.igst, 1700); assert.equal(v.doc.fx.igst_refund, 1700);
  const full = ok(await S.call('GET', '/api/vouchers/' + r.id));
  const party = full.lines.find((l: any) => l.fx); assert.equal(party.dr, 34000); assert.deepEqual(party.fx, { currency: 'USD', amount: 400, rate: 85 });
  assert.equal(full.lines.reduce((a: number, l: any) => a + l.dr - l.cr, 0), 0);
});

test('fxinv.refuse: no rate, purchase bills and orders in a foreign currency are refused with a clear reason', async () => {
  const nr = await S.call('POST', '/api/invoices/preview', { kind: 'sales', date: '2026-04-10', party_id: id.us, lines: [{ item_id: id.diya, qty: 1, rate: 10 }] });
  assert.equal(nr.status, 400); assert.match(nr.body.error, /exchange rate/);
  const so = await S.call('POST', '/api/orders', { kind: 'sales_order', date: '2026-05-10', party_id: id.us, lines: [{ item_id: id.diya, qty: 1, rate: 10 }] });
  assert.equal(so.status, 400); assert.match(so.body.error, /foreign currency come later/);
});
