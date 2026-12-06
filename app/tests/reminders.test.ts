// Payment reminders: overdue customers, letter levels, follow-up log.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
before(async () => {
  S = await signedIn('accountant');
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { const r = await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); id[k] = r.body.id; };
  await mk('rao', 'Rao and Sons', 'sd', { is_bill_wise: true, credit_days: 30, contact: { email: 'accounts@rao.example' } });
  await mk('kale', 'Kale Traders', 'sd', { is_bill_wise: true });
  id.sales = await S.ledger('sales');
  const sale = async (party: string, date: string, bill: string, due: string, amt: number) => { const r = await S.call('POST', '/api/vouchers', { type: 'sales', date, lines: [{ ledger_id: party, dr: amt, bills: [{ ref_type: 'new', bill_name: bill, due_date: due, amount: amt }] }, { ledger_id: id.sales, cr: amt }] }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
  await sale(id.rao, '2026-06-01', 'SI-101', '2026-07-01', 50000);
  await sale(id.rao, '2026-07-10', 'SI-140', '2026-08-09', 20000);
  await sale(id.kale, '2026-08-20', 'SI-160', '2026-09-30', 15000);       // not due on 15 Sep
});
after(async () => { await S.done(); });

test('acc.reminders: only customers with overdue bills are listed; the letter lists the overdue bills', async () => {
  const r = (await S.call('GET', '/api/reminders?to=2026-09-15')).body;
  assert.deepEqual(r.rows.map((x: any) => [x.name, x.overdue, x.bills, x.oldestDays, x.level, x.followUpDue]), [['Rao and Sons', 70000, 2, 76, 1, true]]);
  const L = (await S.call('GET', `/api/reminders/${id.rao}/letter?to=2026-09-15`)).body;
  assert.equal(L.levelName, 'Friendly reminder'); assert.equal(L.customer.email, 'accounts@rao.example');
  assert.match(L.text, /SI-101 dated 01-06-2026, due 01-07-2026: ₹50,000.00 \(76 days overdue\)/);
  assert.match(L.text, /Total overdue: ₹70,000.00/);
  assert.equal((await S.call('GET', `/api/reminders/${id.kale}/letter?to=2026-09-15`)).status, 404);
});

test('acc.reminders: a logged reminder sets the follow-up date and raises the next level', async () => {
  const bad = await S.call('POST', '/api/reminders', { ledger_id: id.rao, channel: 'pigeon', reminded_on: '2026-09-15' });
  assert.equal(bad.status, 400);
  const ok = await S.call('POST', '/api/reminders', { ledger_id: id.rao, channel: 'email', level: 1, amount: 70000, reminded_on: '2026-09-15', next_on: '2026-09-22', note: 'Sent statement' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  let r = (await S.call('GET', '/api/reminders?to=2026-09-18')).body.rows[0];
  assert.equal(r.followUpDue, false); assert.equal(r.level, 2); assert.equal(r.last.channel, 'email');
  r = (await S.call('GET', '/api/reminders?to=2026-09-22')).body.rows[0];
  assert.equal(r.followUpDue, true);
  const L = (await S.call('GET', `/api/reminders/${id.rao}/letter?to=2026-09-22`)).body;
  assert.equal(L.levelName, 'Second reminder'); assert.match(L.text, /earlier on 15-09-2026/);
  assert.equal((await S.call('GET', `/api/reminders/${id.rao}/log`)).body.length, 1);
});
