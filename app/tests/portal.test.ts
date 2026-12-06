// SAL-13 customer portal: private link (hash stored), customer sees bills, statement, invoices, UPI links; reports a payment; business posts it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pub = async (method: string, url: string, payload?: any) => { const r = await S.app.inject({ method: method as any, url, payload }); return { status: r.statusCode, body: JSON.parse(r.body || 'null') }; };
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('PUT', '/api/settings/sales.upi_id', { value: 'apitest@okhdfcbank' }));
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Pt Bank', group_id: await S.group('bank') })).id;
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Pt Customer', group_id: await S.group('sd'), is_bill_wise: true, credit_days: 15 })).id;
  id.other = ok(await S.call('POST', '/api/ledgers', { name: 'Pt Other', group_id: await S.group('sd'), is_bill_wise: true })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Pt Service', hsn: '998314', uqc: 'OTH', is_service: true, gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('portal: link, what the customer sees, invoice of someone else refused, report payment, business posts it, revoke', async () => {
  const s1 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-08-01', party_id: id.cust, lines: [{ item_id: id.svc, qty: 1, rate: 30000 }] }));
  const s2 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-01', party_id: id.cust, lines: [{ item_id: id.svc, qty: 1, rate: 12000 }] }));
  const so = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-01', party_id: id.other, lines: [{ item_id: id.svc, qty: 1, rate: 5000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-08-20', lines: [{ ledger_id: id.bank, dr: 10000 }, { ledger_id: id.cust, cr: 10000, bills: [{ ref_type: 'against', bill_name: s1.number, amount: 10000 }] }] }));
  assert.equal((await S.call('POST', '/api/portal/links', { ledger_id: id.bank })).status, 400);
  const L = ok(await S.call('POST', '/api/portal/links', { ledger_id: id.cust, days: 30 }));
  assert.ok(L.path.startsWith('/#/portal/'));
  assert.equal((await S.db.query('select count(*)::int n from portal_link where token_hash = $1', [L.token])).rows[0].n, 0);   // only the hash is kept
  // no sign-in needed
  const v = await pub('GET', `/api/portal/v/${L.token}?from=2026-04-01`); assert.equal(v.status, 200, JSON.stringify(v.body)); const P = v.body;
  assert.equal(P.customer, 'Pt Customer'); assert.equal(P.balance, 32000);
  assert.deepEqual(P.bills.map((b: any) => [b.bill, b.amount]), [[s1.number, 20000], [s2.number, 12000]]);
  assert.ok(P.bills[0].upi.link.includes('am=20000.00')); assert.ok(P.pay_all.link.includes('am=32000.00'));
  assert.equal(P.statement.length, 3); assert.equal(P.statement[2].balance, 32000);
  assert.equal(P.invoices.length, 2);
  const inv = await pub('GET', `/api/portal/v/${L.token}/invoice/${s2.id}`); assert.equal(inv.status, 200); assert.equal(inv.body.lines[0].item, 'Pt Service'); assert.equal(inv.body.due, 12000);
  assert.equal((await pub('GET', `/api/portal/v/${L.token}/invoice/${so.id}`)).status, 404);
  assert.equal((await pub('GET', '/api/portal/v/' + 'x'.repeat(40))).status, 404);
  // the customer reports a payment
  assert.equal((await pub('POST', `/api/portal/v/${L.token}/paid`, { amount: 20000, paid_on: '2026-09-25', mode: 'upi' })).status, 400);
  ok(await pub('POST', `/api/portal/v/${L.token}/paid`, { bill: s1.number, amount: 20000, paid_on: '2026-09-25', mode: 'upi', utr: '626812345678' }));
  const N = ok(await S.call('GET', '/api/portal/notices?status=new')); assert.equal(N.length, 1);
  const al = ok(await S.call('GET', '/api/alerts')); assert.ok((al.alerts ?? al).some((x: any) => x.code === 'portal_payments'));
  const posted = ok(await S.call('POST', `/api/portal/notices/${N[0].id}/post`, { bank_ledger_id: id.bank }));
  assert.ok(posted.number);
  assert.equal((await S.call('POST', `/api/portal/notices/${N[0].id}/post`, { bank_ledger_id: id.bank })).status, 409);
  const P2 = (await pub('GET', `/api/portal/v/${L.token}`)).body; assert.deepEqual(P2.bills.map((b: any) => b.bill), [s2.number]); assert.equal(P2.reported[0].status, 'posted');
  // a new link replaces the old one; revoke
  const L2 = ok(await S.call('POST', '/api/portal/links', { ledger_id: id.cust }));
  assert.equal((await pub('GET', `/api/portal/v/${L.token}`)).status, 404);
  ok(await S.call('POST', `/api/portal/links/${L2.id}/revoke`));
  assert.equal((await pub('GET', `/api/portal/v/${L2.token}`)).status, 404);
  const links = ok(await S.call('GET', `/api/portal/links?ledger=${id.cust}`)); assert.equal(links.length, 2); assert.ok(links.every((x: any) => x.revoked));
});
