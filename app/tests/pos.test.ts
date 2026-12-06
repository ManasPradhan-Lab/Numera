// POS-01..04: counter bills (cash with change, split UPI, credit), barcode catalogue, offline repeat, pay-out, day-end count.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bal = async (ledger: string) => { const r = ok(await S.call('GET', `/api/ledgers/${ledger}/statement?from=2026-04-01&to=2026-12-31`)); return r.closing ?? r.totals?.closing; };
before(async () => {
  S = await signedIn('owner');
  id.soap = ok(await S.call('POST', '/api/items', { name: 'POS Soap', hsn: '3401', uqc: 'NOS', gst_rate: 18, sale_rate: 50, units: [{ uqc: 'NOS', factor: 1, barcode: '8901234500011' }] })).id;
  id.rice = ok(await S.call('POST', '/api/items', { name: 'POS Rice', hsn: '1006', uqc: 'KGS', gst_rate: 0, sale_rate: 60 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.soap, qty: 100, rate: 30 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.rice, qty: 100, rate: 40 }));
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'POS UPI Bank', group_id: await S.group('bank') })).id;
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'POS Regular Customer', group_id: await S.group('sd') })).id;
  id.exp = ok(await S.call('POST', '/api/ledgers', { name: 'POS Tea Expenses', group_id: await S.group('ie') })).id;
});
after(async () => { await S.done(); });

test('pos: catalogue, shift, bills paid in cash with change, split UPI, credit; offline repeat; day-end shortage', async () => {
  const setup = ok(await S.call('GET', '/api/pos/setup'));
  const k = setup.counters[0]; assert.equal(k.name, 'Counter 1');
  assert.ok(setup.items.find((i: any) => i.id === id.soap).barcodes.includes('8901234500011'));
  ok(await S.call('PUT', `/api/pos/counters/${k.id}`, { name: 'Counter 1', upi_ledger_id: id.bank, card_ledger_id: id.bank }));
  const sh = ok(await S.call('POST', '/api/pos/shifts/open', { counter_id: k.id, opening_cash: 1000, date: '2026-09-01' }));
  assert.equal((await S.call('POST', '/api/pos/shifts/open', { counter_id: k.id, opening_cash: 0 })).status, 409);
  // test books have no GST registration: 2 soap 100 + 1 kg rice 60 = 160; paid 200 cash → change 40
  const b1 = ok(await S.call('POST', '/api/pos/bills', { shift_id: sh.id, offline_id: 'off-1', lines: [{ item_id: id.soap, qty: 2, rate: 50 }, { item_id: id.rice, qty: 1, rate: 60 }], payments: [{ mode: 'cash', amount: 200 }] }));
  assert.equal(b1.total, 160); assert.equal(b1.change, 40);
  const again = ok(await S.call('POST', '/api/pos/bills', { shift_id: sh.id, offline_id: 'off-1', lines: [{ item_id: id.soap, qty: 2, rate: 50 }], payments: [{ mode: 'cash', amount: 200 }] }));
  assert.equal(again.repeat, true); assert.equal(again.number, b1.number);
  // split: 1 soap 50 → 40 UPI + 10 cash
  ok(await S.call('POST', '/api/pos/bills', { shift_id: sh.id, lines: [{ item_id: id.soap, qty: 1, rate: 50 }], payments: [{ mode: 'upi', amount: 40, ref: 'UTR1' }, { mode: 'cash', amount: 10 }] }));
  // short payment without a customer is refused; with one, the rest is credit
  assert.equal((await S.call('POST', '/api/pos/bills', { shift_id: sh.id, lines: [{ item_id: id.rice, qty: 2, rate: 60 }], payments: [{ mode: 'cash', amount: 100 }] })).status, 400);
  const b3 = ok(await S.call('POST', '/api/pos/bills', { shift_id: sh.id, customer_id: id.cus, lines: [{ item_id: id.rice, qty: 2, rate: 60 }], payments: [{ mode: 'cash', amount: 100 }] }));
  assert.equal(b3.on_credit, 20);
  ok(await S.call('POST', `/api/pos/shifts/${sh.id}/cash`, { kind: 'pay_out', amount: 30, note: 'Tea', ledger_id: id.exp }));
  const x = ok(await S.call('GET', `/api/pos/shifts/${sh.id}/report`));
  assert.equal(x.bills, 3); assert.equal(x.sales, 160 + 50 + 120); assert.equal(x.by_mode.cash, 160 + 10 + 100); assert.equal(x.by_mode.upi, 40); assert.equal(x.by_mode.credit, 20);
  assert.equal(x.expected, 1000 + 270 - 30);
  assert.equal(x.tax, 0); assert.equal(x.items.find((i: any) => i.item === 'POS Soap').qty, 3);
  // count 1,233 by notes and coins: 2×500 + 1×200 + 1×20 + 1×10 + 1×2 + 1×1 → short 7
  const z = ok(await S.call('POST', `/api/pos/shifts/${sh.id}/close`, { denominations: { 500: 2, 200: 1, 20: 1, 10: 1, 2: 1, 1: 1 } }));
  assert.equal(z.shift.counted_cash, 1233); assert.equal(z.shift.difference, -7); assert.equal(z.shift.status, 'closed');
  assert.equal((await S.call('POST', '/api/pos/bills', { shift_id: sh.id, lines: [{ item_id: id.rice, qty: 1, rate: 60 }], payments: [{ mode: 'cash', amount: 60 }] })).status, 409);
  // stock went out through the invoices
  const st = ok(await S.call('GET', '/api/stock/summary?to=2026-09-30')); const rows = Array.isArray(st) ? st : st.rows;
  assert.equal(rows.find((r: any) => r.item_id === id.soap).qty, 97);
});
