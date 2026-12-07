// PUR-21 MSME 45-day tracker: due dates (agreed days, at most 45; 15 if none), traders outside the rule, reminders once per
// stage, the year's disallowance (section 37 IT Act 2025, earlier 43B(h)) and MSME Form I.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { setPushSender, pushIdle } from '../server/src/routes/phone.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const ago = (n: number) => { const x = new Date(today + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10); };
const buy = async (sup: string, date: string, amt: number, bill?: string) => ok(await S.call('POST', '/api/vouchers', { type: 'journal', date, lines: [{ ledger_id: id.exp, dr: amt }, { ledger_id: sup, cr: amt, bills: bill ? [{ ref_type: 'new', bill_name: bill, amount: amt }] : undefined }] }));
before(async () => {
  S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  id.exp = ok(await S.call('POST', '/api/ledgers', { name: 'Ms Purchases', group_id: await S.group('pur') })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Ms Bank', group_id: await S.group('bank') })).id;
  id.micro = ok(await S.call('POST', '/api/ledgers', { name: 'Ms Micro Mfg', group_id: await S.group('sc'), msme_type: 'micro', msme_activity: 'manufacturing', udyam_no: 'UDYAM-MH-26-0012345', credit_days: 30, is_bill_wise: true })).id;
  id.small = ok(await S.call('POST', '/api/ledgers', { name: 'Ms Small Svc', group_id: await S.group('sc'), msme_type: 'small', msme_activity: 'services', credit_days: 90 })).id;
  id.trader = ok(await S.call('POST', '/api/ledgers', { name: 'Ms Trader', group_id: await S.group('sc'), msme_type: 'micro', msme_activity: 'trading' })).id;
  id.plain = ok(await S.call('POST', '/api/ledgers', { name: 'Ms Unknown', group_id: await S.group('sc') })).id;
});
after(async () => { setPushSender(null); await S.done(); });

test('msme.tracker: due dates, days left, traders left out, supplier checks', async () => {
  await buy(id.micro, ago(40), 10000, 'MM-1');    // 30 days agreed: 10 days late
  await buy(id.micro, ago(27), 5000, 'MM-2');     // due in 3 days
  await buy(id.small, ago(20), 8000);             // 90 agreed -> capped at 45: due in 25 days
  await buy(id.trader, ago(60), 7000);            // trader: outside the rule
  const t = ok(await S.call('GET', '/api/msme/tracker'));
  assert.deepEqual(t.bills.map((b: any) => [b.supplier, b.amount, b.left, b.status]), [['Ms Micro Mfg', 10000, -10, 'over'], ['Ms Micro Mfg', 5000, 3, 'soon'], ['Ms Small Svc', 8000, 25, 'ok']]);
  assert.deepEqual([t.totals.over, t.totals.soon, t.totals.open], [10000, 5000, 23000]);
  assert.deepEqual(t.checks.unknown.map((x: any) => x.name), ['Ms Unknown']);
  assert.deepEqual(t.checks.noUdyam.map((x: any) => x.name), ['Ms Small Svc']);
  assert.deepEqual(t.checks.traders.map((x: any) => x.name), ['Ms Trader']);
  const a = ok(await S.call('GET', '/api/alerts')); assert.ok(a.alerts ? a.alerts.some((x: any) => x.code === 'msme_due_soon') : a.some((x: any) => x.code === 'msme_due_soon'));
  // supplier check from the Udyam portal
  ok(await S.call('POST', `/api/msme/suppliers/${id.plain}/checked`, { msme_type: 'none' }));
  assert.equal((await S.call('POST', `/api/msme/suppliers/${id.plain}/checked`, { msme_type: 'micro', udyam_no: 'bad' })).status, 400);
  assert.equal(ok(await S.call('GET', '/api/msme/tracker')).checks.unknown.length, 0);   // checked on the portal: not MSME
});

test('msme.remind: each stage told once on the phone', async () => {
  const sent: any[] = []; setPushSender(async (_s: any, m: any) => { sent.push(m); return 201; });
  await S.db.query(`insert into push_subscription (user_id, company_id, endpoint, p256dh, auth) values ($1,$2,$3,$4,$5)`, [S.user, S.company, 'https://fcm.googleapis.com/fcm/send/ms' + Date.now(), Buffer.alloc(65, 4).toString('base64url'), Buffer.alloc(16, 1).toString('base64url')]);
  const r = ok(await S.call('POST', '/api/msme/remind', {}));
  assert.deepEqual(r.sent.map((x: any) => [x.bill, x.stage]).sort(), [['MM-1', 'over'], ['MM-2', 'd3']]);
  assert.equal(ok(await S.call('POST', '/api/msme/remind', {})).sent.length, 0);
  await pushIdle();
});

test('msme.disallowance and Form I', async () => {
  // pay MM-1 now (late): still counted for the running year until paid; here it is paid, so it leaves the list
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: today, lines: [{ ledger_id: id.micro, dr: 10000, bills: [{ ref_type: 'against', bill_name: 'MM-1', amount: 10000 }] }, { ledger_id: id.bank, cr: 10000 }] }));
  await buy(id.micro, ago(100), 3000, 'MM-0');
  const d = ok(await S.call('GET', '/api/msme/disallowance?tax_rate=25'));
  const by = Object.fromEntries(d.rows.map((r: any) => [r.bill, r.status]));
  assert.equal(by['MM-0'], 'disallowed'); assert.equal(by['MM-2'], 'at_risk'); assert.equal(by['MM-1'], undefined);
  assert.equal(d.totals.disallowed, 3000); assert.equal(d.totals.tax, 750);
  const f = ok(await S.call('GET', '/api/msme/form1'));
  assert.equal(f.applies, true);
  ok(await S.call('PUT', '/api/msme/form1/reason', { period: f.period, ledger_id: id.micro, reason: 'Quality dispute' }));
  assert.equal((await S.call('PUT', '/api/msme/form1/reason', { period: f.period, ledger_id: id.micro, reason: '' })).status, 400);
});
