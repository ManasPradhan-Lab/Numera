// TRD-01..07 TReDS invoice discounting: discount and charge sums, bid ranking, effective rate against the cash credit, unit
// status moves, MSME 45 days, buyer mandate; platforms and parties, units from open invoices (no invoice twice, limits, days),
// bids and the best one, financing posted without recourse against the customer's invoices, supplier units moved to TReDS dues
// and paid on the due date, calendar, dashboard, alerts, module switched off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { discountFor, chargesFor, rankBids, effectiveRate, versusCc, canMove, msmeCheck, mustBeOnTreds, candidates, addDays } from '../server/src/trd/core.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const ago = (n: number) => addDays(today, -n);

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Tata Motors', group_id: await S.group('sd'), gstin: '27AAACT2727Q1ZW', is_bill_wise: true })).id;
  id.cus2 = ok(await S.call('POST', '/api/ledgers', { name: 'Small Buyer', group_id: await S.group('sd'), is_bill_wise: true })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Kumar Castings', group_id: await S.group('sc'), gstin: '27AAAPK1234L1ZQ', is_bill_wise: true, msme_type: 'micro' })).id;
  id.cap = ok(await S.call('POST', '/api/ledgers', { name: 'Capital', group_id: await S.group('cap') })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Machining', hsn: '998898', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
});
after(async () => { await S.done(); });

test('trd01.core: discount, charges, best bid, effective rate, cash credit, moves, MSME, mandate, candidates', () => {
  assert.equal(discountFor(100000, 9.125, '2026-01-01', '2026-03-02'), 1500);           // 60 days
  assert.deepEqual(chargesFor(100000, 0.05, 100, 18), { charges: 100, gst: 18 });
  assert.deepEqual(chargesFor(1000000, 0.05, 100, 18), { charges: 500, gst: 90 });
  const r = rankBids([{ id: 'a', financier: 'Bank A', rate: 9, fee: 0, status: 'open' }, { id: 'b', financier: 'NBFC B', rate: 8.5, fee: 50, status: 'open' },
    { id: 'c', financier: 'Bank C', rate: 7, fee: 0, status: 'open', valid_to: '2025-12-31' }, { id: 'd', financier: 'X', rate: 6, fee: 0, status: 'withdrawn' }], 100000, '2026-01-01', '2026-03-02');
  assert.equal(r.ranked.length, 2); assert.equal(r.best!.id, 'b'); assert.equal(r.best!.cost, 1447.26);
  assert.equal(effectiveRate(1500, 98500, 60), 9.26); assert.equal(effectiveRate(1, 0, 60), null);
  assert.deepEqual(versusCc(100000, 60, 1500, 11), { cc_cost: 1808.22, saving: 308.22 }); assert.equal(versusCc(1, 60, 1, null), null);
  assert.ok(canMove('draft', 'uploaded')); assert.ok(canMove('accepted', 'financed')); assert.ok(!canMove('settled', 'cancelled')); assert.ok(!canMove('draft', 'financed'));
  assert.deepEqual(msmeCheck('2026-01-01', null, '2026-02-20'), { by: '2026-02-15', days: 50, late: true, left: -5 });
  assert.equal(msmeCheck('2026-01-01', '2026-01-20', '2026-02-20').late, false);
  assert.ok(mustBeOnTreds(2600000000, 2500000000)); assert.ok(!mustBeOnTreds(null, 2500000000));
  const c = candidates([{ pending: 1000, due: '2026-03-01', on_treds: true }, { pending: 5000, due: '2026-01-05', on_treds: true }, { pending: 9000, due: '2026-04-01', on_treds: false }, { pending: 2000, due: '2026-02-15', on_treds: true }], '2026-01-01');
  assert.deepEqual(c.map(x => x.pending), [2000, 1000]);
});

test('trd02.units: platforms, parties, units from open invoices with checks', async () => {
  ok(await S.call('GET', '/api/trd/meta'));
  id.rxil = ok(await S.call('POST', '/api/trd/platforms', { platform: 'RXIL', role: 'both', reg_no: 'RX-77', bank_ledger_id: id.bank, fee_pct: 0.05, fee_min: 100, renew_on: addDays(today, 10) })).id;
  await bad(S.call('POST', '/api/trd/platforms', { platform: 'RXIL', role: 'seller' }), /Already registered/, 409);
  await bad(S.call('POST', '/api/trd/platforms', { platform: 'NOPE', role: 'seller' }), /platform/);
  id.m1 = ok(await S.call('POST', '/api/trd/platforms', { platform: 'M1XCHANGE', role: 'buyer' })).id;
  await bad(S.call('POST', '/api/trd/parties', { ledger_id: id.cus, platform_id: id.m1, side: 'buyer' }), /only as a buyer/);
  await bad(S.call('POST', '/api/trd/parties', { ledger_id: id.sup, platform_id: id.rxil, side: 'buyer' }), /Sundry Debtors/);
  ok(await S.call('POST', '/api/trd/parties', { ledger_id: id.cus, platform_id: id.rxil, side: 'buyer', code: 'TML01', limit_amount: 300000, max_days: 120 }));
  ok(await S.call('POST', '/api/trd/parties', { ledger_id: id.sup, platform_id: id.rxil, side: 'supplier' }));
  const ps = ok(await S.call('GET', '/api/trd/parties')); assert.equal(ps.length, 2);

  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: ago(5), party_id: id.cus, lines: [{ item_id: id.item, qty: 1, rate: 100000 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: ago(3), party_id: id.cus, lines: [{ item_id: id.item, qty: 1, rate: 50000 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: ago(3), party_id: id.cus2, lines: [{ item_id: id.item, qty: 1, rate: 1000 }] }));
  const bills = ok(await S.call('GET', `/api/trd/bills?side=buyer&party=${id.cus}`)); assert.equal(bills.length, 2);
  const b1 = bills.find((b: any) => b.pending === 118000); assert.ok(b1, JSON.stringify(bills)); id.bill1 = b1.bill; id.bill2 = bills.find((b: any) => b !== b1).bill;
  await bad(S.call('POST', '/api/trd/units', { platform_id: id.rxil, party_ledger_id: id.cus2, bills: [{ bill: 'X' }] }), /not on/);
  await bad(S.call('POST', '/api/trd/units', { platform_id: id.rxil, party_ledger_id: id.cus, bills: [] }), /Choose the invoices/);
  await bad(S.call('POST', '/api/trd/units', { platform_id: id.rxil, party_ledger_id: id.cus, bills: [{ bill: id.bill1, amount: 200000 }] }), /at most/);
  await bad(S.call('POST', '/api/trd/units', { platform_id: id.rxil, party_ledger_id: id.cus, bills: [{ bill: id.bill1 }], due_date: addDays(today, 200) }), /more than 120 days/);
  const u = ok(await S.call('POST', '/api/trd/units', { platform_id: id.rxil, party_ledger_id: id.cus, bills: [{ bill: id.bill1 }], due_date: addDays(today, 60) }));
  assert.equal(u.amount, 118000); id.unit = u.id;
  await bad(S.call('POST', '/api/trd/units', { platform_id: id.rxil, party_ledger_id: id.cus, bills: [{ bill: id.bill1 }] }), /already in a unit/);
  ok(await S.call('POST', `/api/trd/units/${id.unit}/status`, { status: 'uploaded', platform_ref: 'FU-RX-0001' }));
  // a second unit for part of the other invoice, then cancelled: the invoice is free again
  const u2 = ok(await S.call('POST', '/api/trd/units', { platform_id: id.rxil, party_ledger_id: id.cus, bills: [{ bill: id.bill2, amount: 30000 }], due_date: addDays(today, 30) }));
  assert.equal(ok(await S.call('GET', `/api/trd/bills?side=buyer&party=${id.cus}`)).find((b: any) => b.bill === id.bill2).free, 29000);
  ok(await S.call('POST', `/api/trd/units/${u2.id}/status`, { status: 'cancelled' }));
  const list = ok(await S.call('GET', '/api/trd/units?side=sell')); assert.equal(list.find((x: any) => x.id === id.unit).status, 'uploaded');
  await bad(S.call('POST', `/api/trd/units/${id.unit}/status`, { status: 'uploaded', platform_ref: 'X' }), /cannot be marked/, 409);
  await bad(S.call('DELETE', `/api/trd/units/${id.unit}`), /Only a draft/, 409);
});

test('trd03.bids-and-finance: best bid, financing journal without recourse, settle', async () => {
  await bad(S.call('POST', `/api/trd/units/${id.unit}/bids`, { financier: 'SBI', rate: 8 }), /once the buyer has accepted/, 409);
  ok(await S.call('POST', `/api/trd/units/${id.unit}/status`, { status: 'accepted' }));
  ok(await S.call('POST', `/api/trd/units/${id.unit}/bids`, { financier: 'SBI', rate: 8.4 }));
  const yb = ok(await S.call('POST', `/api/trd/units/${id.unit}/bids`, { financier: 'Yes Bank', rate: 8.1, fee: 0 }));
  const kb = ok(await S.call('POST', `/api/trd/units/${id.unit}/bids`, { financier: 'Kotak', rate: 7.9, fee: 500 }));
  await bad(S.call('POST', `/api/trd/units/${id.unit}/bids`, { financier: 'X', rate: 80 }), /discount rate/);
  ok(await S.call('DELETE', `/api/trd/bids/${kb.id}`));
  const d = ok(await S.call('GET', `/api/trd/units/${id.unit}`));
  assert.equal(d.best.id, yb.id); assert.equal(d.days, 60); assert.equal(d.best.discount, 1571.18); assert.equal(d.platform_charges.charges, 100);
  assert.equal(d.best.net, 118000 - 1571.18 - 100 - 18);
  const f = ok(await S.call('POST', `/api/trd/units/${id.unit}/finance`, { date: today }));
  assert.equal(f.discount, 1571.18); assert.equal(f.net, 116310.82); assert.ok(f.effective > 8.1);
  const v = ok(await S.call('GET', `/api/trd/units/${id.unit}`)); assert.equal(v.status, 'financed'); assert.equal(v.financier, 'Yes Bank'); assert.equal(v.bids.find((b: any) => b.financier === 'SBI').status, 'lapsed');
  // the customer's invoice is closed by the journal, without recourse
  const left = ok(await S.call('GET', `/api/trd/bills?side=buyer&party=${id.cus}`)); assert.ok(!left.some((b: any) => b.bill === id.bill1));
  await bad(S.call('POST', `/api/trd/units/${id.unit}/finance`, {}), /Only an accepted/, 409);
  ok(await S.call('POST', `/api/trd/units/${id.unit}/settle`, { date: addDays(today, 60) }));
  assert.equal(ok(await S.call('GET', `/api/trd/units/${id.unit}`)).status, 'settled');
});

test('trd05.buyer: supplier unit, MSME 45 days, TReDS dues, payment on the due date, calendar', async () => {
  const bill = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: ago(50), ref_no: 'KC-101', party_id: id.sup, lines: [{ item_id: id.item, qty: 1, rate: 40000 }] }));
  assert.ok(bill.id);
  const bs = ok(await S.call('GET', `/api/trd/bills?side=supplier&party=${id.sup}`)); assert.equal(bs.length, 1); assert.equal(bs[0].pending, 47200);
  const u = ok(await S.call('POST', '/api/trd/units', { side: 'buy', platform_id: id.rxil, party_ledger_id: id.sup, platform_ref: 'FU-RX-9001', bills: [{ bill: bs[0].bill }], due_date: addDays(today, 20) }));
  const list = ok(await S.call('GET', '/api/trd/units?side=buy')); const x = list.find((y: any) => y.id === u.id);
  assert.equal(x.status, 'uploaded'); assert.equal(x.number, 'FB/0001'); assert.ok(x.msme.late); assert.equal(x.msme.left, -5);
  const al = ok(await S.call('GET', '/api/trd/alerts')); assert.ok(al.some((a: any) => a.code === 'trd_msme')); assert.ok(al.some((a: any) => a.code === 'trd_accept'));
  ok(await S.call('POST', `/api/trd/units/${u.id}/status`, { status: 'accepted' }));
  const f = ok(await S.call('POST', `/api/trd/units/${u.id}/finance`, { financier: 'Canara Bank', rate: 8 })); assert.ok(f.voucher);
  assert.equal(ok(await S.call('GET', `/api/trd/bills?side=supplier&party=${id.sup}`)).length, 0);
  const cal = ok(await S.call('GET', `/api/compliance/calendar?from=${today}&to=${addDays(today, 30)}`));
  const items = cal.items ?? cal; assert.ok(items.some((i: any) => i.key === `TRDPAY|${u.id}`), JSON.stringify(items).slice(0, 400));
  assert.ok(items.some((i: any) => String(i.key).startsWith('TRDREN|RXIL')));
  const dash = ok(await S.call('GET', '/api/trd/dashboard')); assert.equal(dash.buy.due_30, 47200); assert.equal(dash.sell.financed_fy, 118000); assert.equal(dash.dues.length, 1);
  const p = ok(await S.call('POST', `/api/trd/units/${u.id}/settle`, { date: addDays(today, 20), charges: 50 })); assert.ok(p.voucher); assert.equal(p.late_days, 0);
  const done = ok(await S.call('GET', `/api/trd/units/${u.id}`)); assert.equal(done.status, 'settled'); assert.equal(done.charges_gst, 9);
  // TReDS Dues Payable back to nil
  const led = (await S.db.query(`select l.id from ledger l where l.company_id = $1 and l.name = 'TReDS Dues Payable'`, [S.company])).rows[0]; assert.ok(led);
  const bal = (await S.db.query(`select coalesce(sum(dr - cr),0)::float s from voucher_line vl join voucher v on v.id = vl.voucher_id where vl.ledger_id = $1 and v.status = 'posted'`, [led.id])).rows[0].s; assert.equal(bal, 0);
});

test('trd07.dashboard: suggestions, mandate, settings, alerts aggregate, module switched off', async () => {
  const d = ok(await S.call('GET', '/api/trd/dashboard'));
  assert.equal(d.sell.financed_fy, 118000); assert.ok(d.sell.effective > 8); assert.equal(d.mandate.must, false);
  assert.ok(d.suggest.some((s: any) => s.bill === id.bill2), JSON.stringify(d.suggest));
  ok(await S.call('PUT', '/api/trd/settings', { gst_on_fee: 18, mandate_turnover: 1 }));
  await bad(S.call('PUT', '/api/trd/settings', { gst_on_fee: 40 }), /0 to 28/);
  const all = ok(await S.call('GET', '/api/alerts')); assert.ok(Array.isArray(all.alerts));
  try {
    await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'treds',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
    const r = await S.call('GET', '/api/trd/dashboard'); assert.notEqual(r.status, 200);
  } finally { await S.db.query(`delete from company_module where company_id = $1 and module_key = 'treds'`, [S.company]); forget(); }
});
