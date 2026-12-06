// Company settings changed by the owner, and the UPI payment link on a sales invoice for the amount still due.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Patil Constructions', group_id: await S.group('sd'), gstin: '27AAACP1234Q1Z5', is_bill_wise: true, contact: { phone: '9822012345', email: 'accounts@patil.example' } })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  id.amc = ok(await S.call('POST', '/api/items', { name: 'Annual Maintenance', hsn: '998719', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
});
after(async () => { await S.done(); });

test('set.edit: the owner changes settings the app uses, of the right type and choice', async () => {
  const bad = await S.call('PUT', '/api/settings/sales.upi_id', { value: 'not a upi' }); assert.equal(bad.status, 400); assert.match(bad.body.error, /name@bank/);
  ok(await S.call('PUT', '/api/settings/sales.upi_id', { value: 'sharmatraders@okhdfcbank' }));
  const opt = await S.call('PUT', '/api/settings/sales.credit_limit_check', { value: 'maybe' }); assert.equal(opt.status, 400); assert.match(opt.body.error, /block, warn, off/);
  ok(await S.call('PUT', '/api/settings/sales.credit_limit_check', { value: 'warn' }));
  const num = await S.call('PUT', '/api/settings/sec.lockout_after', { value: 1 }); assert.equal(num.status, 400);
  const idle = await S.call('PUT', '/api/settings/ui.theme', { value: 'dark' }); assert.equal(idle.status, 409); assert.match(idle.body.error, /not in use yet/);
  const list = ok(await S.call('GET', `/api/companies/${S.company}/settings`));
  assert.equal(list.find((x: any) => x.key === 'sales.credit_limit_check').value, 'warn');
});

test('sal.upi: a sales invoice carries a UPI link for the amount still due; none once paid', async () => {
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-05', party_id: id.cus, lines: [{ item_id: id.amc, qty: 1, rate: 5000 }] }));
  let v = ok(await S.call('GET', `/api/invoices/${inv.id}`));
  assert.equal(v.upi.amount, 5900); assert.match(v.upi.link, /^upi:\/\/pay\?pa=sharmatraders%40okhdfcbank&pn=.+&am=5900\.00&cu=INR&tn=Invoice%20SI%2F/);
  assert.deepEqual(v.contact, { phone: '9822012345', email: 'accounts@patil.example' });
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-06-10', lines: [{ ledger_id: id.bank, dr: 2000 }, { ledger_id: id.cus, cr: 2000, bills: [{ ref_type: 'against', bill_name: inv.number, amount: 2000 }] }] }));
  v = ok(await S.call('GET', `/api/invoices/${inv.id}`)); assert.equal(v.upi.amount, 3900);
  ok(await S.call('PUT', '/api/settings/print.upi_qr', { value: false }));
  v = ok(await S.call('GET', `/api/invoices/${inv.id}`)); assert.equal(v.upi, undefined); assert.equal(v.due_amount, 3900);
});
