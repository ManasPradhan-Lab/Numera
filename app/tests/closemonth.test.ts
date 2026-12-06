// AI-21 Close the month: the checklist for a month, the routine (bank auto-match, recurring journals, depreciation),
// accruals approved by a person and reversed next month, closing with the lock, and the close note.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { setAiForTests } from '../server/src/lib/ai.ts';
import { monthEnds, isMonth } from '../server/src/routes/closemonth.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const V = (type: string, date: string, lines: any[]) => S.call('POST', '/api/vouchers', { type, date, lines }).then(ok);
const task = (r: any, key: string) => r.tasks.find((t: any) => t.key === key);
const seen: any[] = [];

before(async () => {
  S = await signedIn('owner');
  id.cash = await S.ledger('cash');
  const mk = async (k: string, name: string, g: string) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g) })).id; };
  await mk('bank', 'HDFC Current', 'bank'); await mk('rent', 'Office Rent', 'ie'); await mk('power', 'Electricity', 'ie'); await mk('furn', 'Furniture', 'fa'); await mk('dep', 'Furniture Depreciation', 'ie');
  for (const [m, amt] of [['06', 30000], ['07', 30000], ['08', 32000]] as const) await V('payment', `2026-${m}-05`, [{ ledger_id: id.rent, dr: amt }, { ledger_id: id.cash, cr: amt }]);
  for (const m of ['06', '07', '08', '09']) await V('payment', `2026-${m}-${m === '09' ? '20' : '12'}`, [{ ledger_id: id.power, dr: 3000 }, { ledger_id: id.bank, cr: 3000 }]);
  await V('contra', '2026-06-01', [{ ledger_id: id.bank, dr: 100000 }, { ledger_id: id.cash, cr: 100000 }]);
  ok(await S.call('POST', '/api/bank/' + id.bank + '/statement', { rows: [
    { date: '2026-06-01', description: 'CASH DEPOSIT', deposit: 100000, balance: 100000 },
    { date: '2026-06-13', description: 'BILLDESK MSEB', withdrawal: 3000, balance: 97000 }, { date: '2026-07-13', description: 'BILLDESK MSEB', withdrawal: 3000, balance: 94000 },
    { date: '2026-08-13', description: 'BILLDESK MSEB', withdrawal: 3000, balance: 91000 }, { date: '2026-09-24', description: 'BILLDESK MSEB', withdrawal: 3000, balance: 88000 }] }));
  const k = ok(await S.call('GET', '/api/assets/classes'));
  ok(await S.call('POST', '/api/assets', { name: 'Dell Laptop', class_id: k.find((x: any) => x.code === 'COMP').id, bought_on: '2026-04-01', cost: 60000, pay: { mode: 'bank', ledger_id: id.cash } }));
  ok(await S.call('POST', '/api/recurring-journals', { name: 'Insurance prepaid', kind: 'recurring', frequency: 'monthly', day: 28, start_date: '2026-09-01', total_runs: 3,
    lines: [{ ledger_id: id.dep, dr: 1000 }, { ledger_id: id.furn, cr: 1000 }], narration: 'Monthly' }));
  setAiForTests(async (p: any) => { seen.push(p); return { model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 200 },
    content: [{ type: 'text', text: JSON.stringify({ headline: 'September is closed.', done: ['Banks reconciled'], open: [], risks: [] }) }] }; });
});
after(async () => { setAiForTests(null); await S.done(); });

test('close.month: month ends and checks', () => {
  assert.deepEqual(monthEnds('2026-09'), { from: '2026-09-01', to: '2026-09-30', next: '2026-10-01', prev: ['2026-08', '2026-07', '2026-06'] });
  assert.deepEqual(monthEnds('2027-01').prev, ['2026-12', '2026-11', '2026-10']);
  assert.equal(isMonth('2026-13'), false); assert.equal(isMonth('2026-02'), true);
});

test('close.month: checklist, routine, accrual approved, close and lock, close note', async () => {
  assert.equal((await S.call('GET', '/api/close/2026-9')).status, 400);
  let r = ok(await S.call('GET', '/api/close/2026-09'));
  assert.deepEqual([task(r, `bank:${id.bank}`).state, task(r, `bank:${id.bank}`).data.unmatched], ['todo', 5]);
  assert.equal(task(r, 'depreciation').state, 'todo'); assert.ok(task(r, 'depreciation').amount > 0);
  assert.equal(task(r, 'recurring').state, 'todo');
  const acc = task(r, `accrual:${id.rent}`); assert.equal(acc.amount, 30667); assert.equal(acc.action.kind, 'approve');
  assert.equal(task(r, `accrual:${id.power}`), undefined);            // booked this month too
  assert.equal(task(r, 'lock').state, 'todo');
  assert.ok(!r.tasks.some((t: any) => t.key.startsWith('setoff') || t.key === 'payroll'));   // no GSTIN, no staff

  // Closing with steps open needs a reason.
  assert.match((await S.call('POST', '/api/close/2026-09/close', {})).body.error, /not done/);

  r = ok(await S.call('POST', '/api/close/2026-09/run'));
  assert.deepEqual(r.done.map((d: any) => [d.key, !!d.error]), [[`bank:${id.bank}`, false], ['depreciation', false], ['recurring', false]]);
  assert.equal(r.done[0].matched, 5);
  assert.deepEqual([task(r, `bank:${id.bank}`).state, task(r, 'depreciation').state, task(r, 'recurring').state], ['done', 'done', 'done']);
  assert.equal(task(r, `accrual:${id.rent}`).state, 'todo');           // accruals wait for a person

  const a = ok(await S.call('POST', '/api/close/2026-09/do', { key: `accrual:${id.rent}`, amount: 31000 }));
  assert.equal(a.result.amount, 31000); assert.equal(task(a, `accrual:${id.rent}`).state, 'done');
  assert.equal((await S.call('POST', '/api/close/2026-09/do', { key: `accrual:${id.rent}` })).status, 409);
  const led = ok(await S.call('GET', `/api/reports/ledger/${id.rent}?from=2026-09-01&to=2026-10-31`));
  const sums = JSON.stringify(led); assert.match(sums, /Accrual: Office Rent for 2026-09/); assert.match(sums, /Reversal of accrual/);

  const c = ok(await S.call('POST', '/api/close/2026-09/close', {}));
  assert.deepEqual([c.status, task(c, 'lock').state], ['closed', 'done']);
  assert.equal(ok(await S.call('GET', '/api/period')).lockDate, '2026-09-30');
  assert.equal((await S.call('POST', '/api/close/2026-09/run')).status, 400);

  const m = ok(await S.call('POST', '/api/close/2026-09/memo'));
  assert.equal(m.memo.headline, 'September is closed.');
  assert.match(seen.at(-1).messages[0].content[0].text, /Accrue Office Rent/);
  assert.equal(ok(await S.call('GET', '/api/close/2026-09')).memo.headline, 'September is closed.');
});
