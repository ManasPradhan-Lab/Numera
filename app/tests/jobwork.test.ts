// MFG-04 job work: challan out, processed and unprocessed receipts, waste, overdue, ITC-04; job work in register.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const rows = (s: any) => Array.isArray(s) ? s : s.rows;
before(async () => {
  S = await signedIn('owner');
  const item = async (k: string, name: string, uqc: string) => { id[k] = ok(await S.call('POST', '/api/items', { name, hsn: '7208', uqc, gst_rate: 18 })).id; };
  await item('sheet', 'JW Steel Sheet', 'KGS'); await item('part', 'JW Pressed Part', 'NOS'); await item('die', 'JW Die', 'NOS');
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.sheet, qty: 1000, rate: 60 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.die, qty: 1, rate: 50000 }));
  id.jw = ok(await S.call('POST', '/api/ledgers', { name: 'JW Press Shop', group_id: await S.group('sc'), gstin: '27AAACP1234Q1Z8', state_code: '27' })).id;
  id.pr = ok(await S.call('POST', '/api/ledgers', { name: 'JW Principal Ltd', group_id: await S.group('sd') })).id;
});
after(async () => { await S.done(); });

test('jobwork: send, receive processed with waste, return unprocessed, stock and value stay ours', async () => {
  const val = async () => rows(ok(await S.call('GET', '/api/stock/summary?to=2026-12-31'))).filter((x: any) => x.item_id === id.sheet)[0];
  const ch = ok(await S.call('POST', '/api/jobwork/out/challans', { date: '2026-05-01', party_id: id.jw, nature: 'Pressing', lines: [{ item_id: id.sheet, qty: 500 }, { item_id: id.die, qty: 1, goods_type: 'capital' }] }));
  assert.ok(ch.godown.startsWith('At job worker'));
  assert.equal((await val()).qty, 1000);   // still our stock
  const c1 = ok(await S.call('GET', `/api/jobwork/out/${ch.id}`));
  assert.equal(c1.lines[0].value, 30000); assert.equal(c1.lines[0].due, '2027-05-01'); assert.equal(c1.lines[1].due, '2029-05-01');
  // too much back is refused; part made from 300 kg + 10 kg waste
  assert.equal((await S.call('POST', '/api/jobwork/out/receipts', { date: '2026-05-10', challan_id: ch.id, used: [{ line_no: 1, qty: 600 }], made: [{ item_id: id.part, qty: 100 }] })).status, 400);
  ok(await S.call('POST', '/api/jobwork/out/receipts', { date: '2026-05-10', challan_id: ch.id, their_no: 'PS/12', their_date: '2026-05-09', used: [{ line_no: 1, qty: 300, waste: 10 }], made: [{ item_id: id.part, qty: 1000 }], job_charges: 5000 }));
  const part = rows(ok(await S.call('GET', '/api/stock/summary?to=2026-12-31'))).find((x: any) => x.item_id === id.part);
  assert.equal(part.qty, 1000); assert.equal(part.value, 310 * 60 + 5000);
  assert.equal((await val()).qty, 690);
  // unprocessed return of the rest with 5 kg lost, and the die back
  const r2 = ok(await S.call('POST', '/api/jobwork/out/receipts', { date: '2026-05-20', challan_id: ch.id, used: [{ line_no: 1, qty: 185, waste: 5 }, { line_no: 2, qty: 1 }] }));
  assert.ok(r2.stock_doc && r2.waste_doc);
  const c2 = ok(await S.call('GET', `/api/jobwork/out/${ch.id}`)); assert.equal(c2.state, 'Settled');
  assert.equal((await val()).qty, 685);
  assert.equal((await S.call('POST', `/api/jobwork/${ch.id}/cancel`, { reason: 'x' })).status, 409);
});

test('jobwork: overdue inputs and ITC-04 tables', async () => {
  const ch = ok(await S.call('POST', '/api/jobwork/out/challans', { date: '2026-04-02', party_id: id.jw, nature: 'Cutting', lines: [{ item_id: id.sheet, qty: 50 }] }));
  const r = ok(await S.call('GET', '/api/itc04?fy=2026'));
  assert.equal(r.frequency, 'annual'); assert.equal(r.due, '2027-04-25');
  assert.ok(r.table4.some((x: any) => x.qty === 500 && x.gstin === '27AAACP1234Q1Z8'));
  assert.ok(r.table5a.some((x: any) => x.jw_challan_no === 'PS/12' && x.qty === 300 && x.waste === 10));
  assert.equal(r.overdue.some((x: any) => x.challan_no === ch.number), false);
  const n = ok(await S.call('GET', '/api/itc04?fy=2027'));   // a year on, the inputs are overdue: a supply on the day sent
  assert.ok(n.overdue.some((x: any) => x.challan_no === ch.number && x.balance === 50 && x.value === 3000 && x.due === '2027-04-02'));
  assert.equal(ok(await S.call('GET', '/api/jobwork/out?on=2027-04-03')).find((x: any) => x.id === ch.id).overdue, true);
  ok(await S.call('POST', `/api/jobwork/${ch.id}/cancel`, { reason: 'test' }));
});

test('jobwork: goods of principals held as job worker are a register only', async () => {
  const before = rows(ok(await S.call('GET', '/api/stock/summary?to=2026-12-31'))).length;
  const g = ok(await S.call('POST', '/api/jobwork/in/receipts', { date: '2026-06-01', party_id: id.pr, their_no: 'PL/9', nature: 'Pressing', lines: [{ description: 'CR coil', uqc: 'kgs', qty: 200 }] }));
  assert.equal((await S.call('POST', '/api/jobwork/in/returns', { date: '2026-06-05', challan_id: g.id, lines: [{ line_no: 1, qty: 250 }] })).status, 400);
  ok(await S.call('POST', '/api/jobwork/in/returns', { date: '2026-06-05', challan_id: g.id, lines: [{ line_no: 1, qty: 190, waste: 10 }] }));
  const x = ok(await S.call('GET', '/api/jobwork/in')).find((r: any) => r.id === g.id);
  assert.equal(x.state, 'Returned'); assert.equal(x.lines[0].uqc, 'KGS');
  assert.equal(rows(ok(await S.call('GET', '/api/stock/summary?to=2026-12-31'))).length, before);
});
