// AI-07 unusual entries + cash forecast and AI-18 fraud and error guard.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  id.cash = await S.ledger('cash');
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Gd Service', hsn: '998314', uqc: 'OTH', is_service: true, gst_rate: 18 })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Gd Bank', group_id: await S.group('bank'), opening: 100000, opening_dc: 'Dr' })).id;
  id.rent = ok(await S.call('POST', '/api/ledgers', { name: 'Gd Rent', group_id: await S.group('ie') })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Gd Supplier', group_id: await S.group('sc'), credit_days: 20, contact: { phone: '+91 98111 22233' } })).id;
  id.sup2 = ok(await S.call('POST', '/api/ledgers', { name: 'Gd Supplier Two', group_id: await S.group('sc'), contact: { phone: '9811122233' } })).id;
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Gd Customer', group_id: await S.group('sd'), is_bill_wise: true, credit_days: 10 })).id;
  id.friend = ok(await S.call('POST', '/api/ledgers', { name: 'Gd Friend', group_id: await S.group('sd') })).id;
});
after(async () => { await S.done(); });

test('guard: duplicate supplier bill, money going round, shared phone; anomalies: cash limit, negative cash, outlier', async () => {
  const pur = (date: string, ref: string) => S.call('POST', '/api/invoices', { kind: 'purchase', date, party_id: id.sup, ref_no: ref, lines: [{ item_id: id.svc, qty: 1, rate: 12000 }] });
  ok(await pur('2026-08-03', 'INV/101')); ok(await pur('2026-08-08', 'INV-0101'));
  // paid 50,000 to a party, same amount back 10 days later, no sale between
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-08-04', lines: [{ ledger_id: id.friend, dr: 50000 }, { ledger_id: id.bank, cr: 50000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-08-14', lines: [{ ledger_id: id.bank, dr: 50000 }, { ledger_id: id.friend, cr: 50000 }] }));
  const g = ok(await S.call('GET', '/api/insights/guard?from=2026-08-01&to=2026-08-31'));
  const codes = g.flags.map((f: any) => f.code);
  assert.ok(codes.includes('duplicate_bill'), JSON.stringify(codes));
  assert.ok(codes.includes('round_trip'));
  const sh = g.flags.find((f: any) => f.code === 'shared_details'); assert.ok(sh && sh.detail.includes('Gd Supplier Two'));
  assert.equal(g.flags[0].level, 'error');

  // rent: small monthly amounts, then a huge one; and a cash payment of 15,000 that takes cash below nil
  for (const m of ['04', '05', '06', '07', '08', '09']) ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: `2026-${m}-05`, lines: [{ ledger_id: id.rent, dr: 2000 }, { ledger_id: id.bank, cr: 2000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-10-05', lines: [{ ledger_id: id.rent, dr: 60000 }, { ledger_id: id.bank, cr: 60000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-10-06', lines: [{ ledger_id: id.rent, dr: 15000 }, { ledger_id: id.cash, cr: 15000 }] }));
  const a = ok(await S.call('GET', '/api/insights/anomalies?from=2026-10-01&to=2026-10-31'));
  const ac = a.flags.map((f: any) => f.code);
  assert.ok(ac.includes('amount_outlier'), JSON.stringify(ac));
  assert.ok(ac.includes('cash_payment_limit'));
  assert.ok(ac.includes('negative_cash'));
  assert.ok(ac.includes('month_jump'));
  assert.ok(ac.includes('sunday') === false);
});

test('cash forecast: opening, customer bill at usual pay date, supplier bill at due date, week closing', async () => {
  const s = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-11-01', party_id: id.cust, lines: [{ item_id: id.svc, qty: 1, rate: 40000 }] }));
  const f = ok(await S.call('GET', '/api/insights/cash-forecast?on=2026-11-02&weeks=6'));
  assert.equal(f.weeks.length, 6);
  // customer: due 11 Nov, no history so no delay -> week 2 (9–15 Nov)
  assert.equal(f.weeks[1].receipts, 40000); assert.equal(f.biggest_receipts[0].bill, s.number);
  assert.ok(f.payables >= 24000);
  const w = f.weeks[f.weeks.length - 1]; assert.equal(w.closing, f.closing);
  assert.equal(Math.round((f.opening + f.weeks.reduce((x: number, y: any) => x + y.net, 0)) * 100) / 100, f.closing);
});
