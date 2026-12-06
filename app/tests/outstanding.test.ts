// Receivables and payables ageing; MSME 45-day check.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
before(async () => {
  S = await signedIn('accountant');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { const r = await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); id[k] = r.body.id; };
  await mk('bank', 'ICICI 3607', 'bank');
  await mk('gupta', 'Gupta Traders', 'sd', { is_bill_wise: true, credit_days: 30 });
  await mk('mehta', 'Mehta Retail', 'sd', { credit_days: 30, opening: 10000, opening_dc: 'Dr' });
  await mk('ankit', 'Ankit Polymers', 'sc', { is_bill_wise: true, credit_days: 30, msme_type: 'micro', udyam_no: 'UDYAM-MH-26-0012345' });
  await mk('big', 'Big Steel Ltd', 'sc', { is_bill_wise: true, credit_days: 60 });
  id.sales = await S.ledger('sales'); id.pur = await S.ledger('purchase');
  const V = async (type: string, date: string, l: any[]) => { const r = await S.call('POST', '/api/vouchers', { type, date, lines: l }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
  await V('sales', '2026-04-10', [{ ledger_id: id.gupta, dr: 11800, bills: [{ ref_type: 'new', bill_name: 'INV-1', due_date: '2026-05-10', amount: 11800 }] }, { ledger_id: id.sales, cr: 11800 }]);
  await V('receipt', '2026-05-15', [{ ledger_id: id.bank, dr: 5000 }, { ledger_id: id.gupta, cr: 5000, bills: [{ ref_type: 'against', bill_name: 'INV-1', amount: 5000 }] }]);
  await V('sales', '2026-06-01', [{ ledger_id: id.mehta, dr: 20000 }, { ledger_id: id.sales, cr: 20000 }]);
  await V('receipt', '2026-06-20', [{ ledger_id: id.bank, dr: 15000 }, { ledger_id: id.mehta, cr: 15000 }]);
  await V('purchase', '2026-05-01', [{ ledger_id: id.pur, dr: 50000 }, { ledger_id: id.ankit, cr: 50000, bills: [{ ref_type: 'new', bill_name: 'AP/77', amount: 50000 }] }]);
  await V('purchase', '2026-05-01', [{ ledger_id: id.pur, dr: 80000 }, { ledger_id: id.big, cr: 80000, bills: [{ ref_type: 'new', bill_name: 'BS/1', amount: 80000 }] }]);
});
after(async () => { await S.done(); });

test('acc.ageing: receivables by bill (due-date basis) and by first-in-first-out for parties without bills', async () => {
  const r = (await S.call('GET', '/api/reports/outstanding?side=receivable&to=2026-07-15')).body;
  const g = r.parties.find((p: any) => p.name === 'Gupta Traders'); const m = r.parties.find((p: any) => p.name === 'Mehta Retail');
  assert.equal(g.balance, 6800); assert.deepEqual(g.items.map((i: any) => [i.bill, i.amount, i.days, i.bucket]), [['INV-1', 6800, 66, 'd90']]);
  assert.equal(m.balance, 15000); assert.deepEqual(m.items.map((i: any) => [i.date, i.amount, i.bucket]), [['2026-06-01', 15000, 'd30']]);
  assert.equal(r.totals.balance, 21800); assert.equal(r.totals.overdue, 21800);
  const byBill = (await S.call('GET', '/api/reports/outstanding?side=receivable&to=2026-07-15&basis=bill')).body;
  assert.equal(byBill.parties.find((p: any) => p.name === 'Gupta Traders').items[0].bucket, 'd180');
});

test('acc.ageing: payables flag micro and small suppliers unpaid beyond 45 days (MSME rule)', async () => {
  const r = (await S.call('GET', '/api/reports/outstanding?side=payable&to=2026-07-15')).body;
  const a = r.parties.find((p: any) => p.name === 'Ankit Polymers'); const b = r.parties.find((p: any) => p.name === 'Big Steel Ltd');
  assert.equal(a.balance, 50000); assert.equal(a.msmeLimit, 30); assert.equal(a.msmeOver, 50000);
  assert.equal(b.msmeOver, 0); assert.equal(r.totals.msmeOver, 50000);
  // a payment not set against a bill reduces the oldest bill in the ageing
  await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-07-01', lines: [{ ledger_id: id.big, dr: 30000 }, { ledger_id: id.bank, cr: 30000 }] });
  const r2 = (await S.call('GET', '/api/reports/outstanding?side=payable&to=2026-07-15')).body;
  const b2 = r2.parties.find((p: any) => p.name === 'Big Steel Ltd');
  assert.equal(b2.balance, 50000); assert.equal(b2.onAccount, 0); assert.equal(b2.items[0].amount, 50000);
  assert.match((await S.call('POST', '/api/ledgers', { name: 'Bad Udyam', group_id: await S.group('sc'), msme_type: 'small', udyam_no: 'UDYAM-123' })).body.error, /Udyam/);
});
