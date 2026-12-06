// GST-11 QRMP: quarterly GSTR-1/3B, IFF for B2B in months 1 and 2, PMT-06 deposits (fixed sum or self-assessment) used first at the quarter's set-off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const sale = (date: string, rate: number) => S.call('POST', '/api/invoices', { kind: 'sales', date, party_id: id.cus, lines: [{ item_id: id.svc, qty: 1, rate }] });

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01', return_freq: 'qrmp' }));
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Ravi Builders', group_id: await S.group('sd'), gstin: '27AAACK1234Q1ZD' })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Tile Laying Service', hsn: '995461', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  ok(await sale('2026-05-10', 10000));                     // last quarter: ₹1,800 paid in cash
  ok(await sale('2026-07-15', 20000)); ok(await sale('2026-09-05', 10000));
});
after(async () => { await S.done(); });

test('gst.qrmp: monthly IFF and PMT-06 figures; fixed sum is 35% of last quarter’s cash', async () => {
  const r = ok(await S.call('GET', '/api/gst/qrmp?quarter=2026-07'));
  assert.deepEqual([r.months, r.gstr3b.due, r.gstr1.due], [['2026-07', '2026-08', '2026-09'], '2026-10-22', '2026-10-13']);
  assert.equal(r.last_quarter.cash_total, 1800);
  const [jul, aug] = r.monthly;
  assert.deepEqual([jul.iff.invoices, jul.iff.value, jul.iff.over_limit, jul.iff.due], [1, 20000, false, '2026-08-13']);
  assert.deepEqual([jul.pmt06.fixed_total, jul.pmt06.fixed.camt, jul.pmt06.self_total, jul.pmt06.due], [630, 315, 3600, '2026-08-25']);
  assert.deepEqual([aug.iff.invoices, aug.pmt06.self_total], [0, 0]);
  assert.equal(r.gstr3b.cash_total, 5400);
});

test('gst.qrmp: deposits go to the electronic cash ledger and pay the quarter first; 3B is for the quarter only', async () => {
  assert.equal((await S.call('POST', '/api/gst/qrmp/pmt06', { period: '2026-09', cgst: 100, bank_ledger_id: id.bank })).status, 400);
  ok(await S.call('POST', '/api/gst/qrmp/pmt06', { period: '2026-07', method: 'fixed', cgst: 315, sgst: 315, bank_ledger_id: id.bank, date: '2026-08-20' }));
  const r = ok(await S.call('GET', '/api/gst/qrmp?quarter=2026-07'));
  assert.deepEqual([r.monthly[0].pmt06.paid_total, r.gstr3b.deposits_total, r.gstr3b.balance_total, r.gstr3b.balance.camt], [630, 630, 4770, 2385]);
  const m = await S.call('POST', '/api/gst/gstr3b/setoff', { period: '2026-07' });
  assert.equal(m.status, 409); assert.match(m.body.error, /quarter/);
  const x = ok(await S.call('POST', '/api/gst/gstr3b/setoff', { quarter: '2026-07' }));
  assert.deepEqual([x.cash, x.from_deposits, x.to_pay], [5400, 630, 4770]);
  const t = ok(await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-09-30'));
  const bal = (n: string) => t.ledgers.find((l: any) => l.ledger === n)?.closing ?? 0;
  assert.deepEqual([bal('Electronic Cash Ledger'), bal('GST Payable'), bal('HDFC Current')], [0, -4770, -630]);
  assert.ok(ok(await S.call('GET', '/api/gst/qrmp?quarter=2026-07')).gstr3b.posted);
  assert.equal((await S.call('POST', '/api/gst/gstr3b/setoff', { quarter: '2026-07' })).status, 409);
  const j = ok(await S.call('GET', '/api/gst/gstr1/json?quarter=2026-07'));
  assert.equal(j.fp, '092026'); assert.equal(j.b2b[0].inv.length, 2);
});
