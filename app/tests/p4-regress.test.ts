// Regression round 11 (service SVC, logistics LOG, warehouse WMS, secretarial CS): BUG-60..65.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { boardChecks, dueList } from '../server/src/routes/secretarial.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const now = () => new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 16);
const today = now().slice(0, 10);
const add = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
before(async () => {
  S = await signedIn('owner');
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'City Hospital', group_id: await S.group('sd'), state_code: '27', contact: { city: 'Pune' } })).id;
  id.ups = ok(await S.call('POST', '/api/items', { name: 'UPS 10kVA', hsn: '8504', uqc: 'NOS', gst_rate: 18, serials_on: true, warranty_months: 12, sale_rate: 150000 })).id;
  id.bat = ok(await S.call('POST', '/api/items', { name: 'Battery 42Ah', hsn: '8507', uqc: 'NOS', gst_rate: 18, sale_rate: 6500 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.ups, qty: 2, rate: 100000, serials: 'U-1, U-2' }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.bat, qty: 40, rate: 4000 }));
  id.g = (await S.db.query(`select id from godown where company_id = $1 order by parent_id nulls first, name limit 1`, [S.company])).rows[0].id;
});
after(async () => { await S.done(); });

test('BUG-60: cancelling the spares journal frees the ticket and takes the cost off the warranty', async () => {
  ok(await S.call('POST', '/api/service/warranties', { item_id: id.ups, serial_no: 'U-1', customer_id: id.cus, sold_on: add(today, -30) }));
  const t = ok(await S.call('POST', '/api/service/tickets', { customer_id: id.cus, item_id: id.ups, serial_no: 'U-1', problem: 'No output' }));
  assert.equal(t.cover, 'warranty');
  const sp = ok(await S.call('POST', `/api/service/tickets/${t.id}/spares`, { lines: [{ item_id: id.bat, qty: 2 }] })); assert.equal(sp.value, 8000);
  assert.equal((await S.call('POST', `/api/service/tickets/${t.id}/cancel`, { reason: 'Logged twice' })).status, 400);
  const sj = (await S.db.query(`select id from stock_doc where company_id = $1 and number = $2`, [S.company, sp.journal])).rows[0];
  ok(await S.call('POST', `/api/stock/journals/${sj.id}/cancel`, { reason: 'Wrong ticket' }));
  const tk = (await S.db.query(`select spares, spares_cost::float c, stock_doc_ids from service_ticket where id = $1`, [t.id])).rows[0];
  assert.equal(tk.c, 0); assert.equal(tk.spares.length, 0); assert.equal(tk.stock_doc_ids.length, 0);
  ok(await S.call('POST', `/api/service/tickets/${t.id}/cancel`, { reason: 'Logged twice' }));
});

test('BUG-64: future sale, future ticket and complaint target before receipt refused', async () => {
  assert.equal((await S.call('POST', '/api/service/warranties', { item_id: id.ups, serial_no: 'U-9', customer_id: id.cus, sold_on: add(today, 20) })).status, 400);
  assert.equal((await S.call('POST', '/api/service/tickets', { customer_id: id.cus, item_id: id.ups, serial_no: 'U-1', problem: 'x', opened_at: add(today, 3) + 'T10:00' })).status, 400);
  assert.equal((await S.call('POST', '/api/service/complaints', { customer_id: id.cus, description: 'Failures', target_on: add(today, -5) })).status, 400);
  const cp = ok(await S.call('POST', '/api/service/complaints', { customer_id: id.cus, description: 'Failures' }));
  assert.equal((await S.call('PUT', `/api/service/complaints/${cp.id}`, { target_on: add(today, -5) })).status, 400);
});

test('BUG-62/64: e-way override needs a reason and is audited; trip before its invoice and POD in the future refused', async () => {
  const tr = ok(await S.call('POST', '/api/logistics/transporters', { name: 'VRL', trans_id: '27AAACV1234F1ZX' }));
  ok(await S.call('PUT', '/api/logistics/item-weights', [{ item_id: id.bat, kg: 14 }]));
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: today, party_id: id.cus, lines: [{ item_id: id.bat, qty: 10, rate: 6500 }] }));
  assert.equal((await S.call('POST', '/api/logistics/dispatches', { date: add(today, -10), transporter_id: tr.id, stops: [{ voucher_id: inv.id }] })).status, 400);
  const d = ok(await S.call('POST', '/api/logistics/dispatches', { date: today, transporter_id: tr.id, stops: [{ voucher_id: inv.id }] }));
  assert.ok(d.warnings.some((w: string) => w.includes('e-way bill')));
  const go = { vehicle_no: 'MH15AB1234', lr_no: 'LR1' };
  assert.equal((await S.call('POST', `/api/logistics/dispatches/${d.id}/dispatch`, go)).status, 400);
  assert.equal((await S.call('POST', `/api/logistics/dispatches/${d.id}/dispatch`, { ...go, override: true })).status, 400);
  ok(await S.call('POST', `/api/logistics/dispatches/${d.id}/dispatch`, { ...go, override: true, override_reason: 'E-way bill made on the portal', at: now() }));
  const a = (await S.db.query(`select after from audit_log where entity = 'dispatch' and entity_id = $1 order by id desc limit 1`, [d.id])).rows[0];
  assert.equal(a.after.override_reason, 'E-way bill made on the portal');
  const D = ok(await S.call('GET', '/api/logistics/dispatches/' + d.id));
  assert.equal((await S.call('POST', `/api/logistics/stops/${D.stops[0].id}/pod`, { status: 'delivered', received_by: 'Store', at: add(today, 3) + 'T10:00' })).status, 400);
  ok(await S.call('POST', `/api/logistics/stops/${D.stops[0].id}/pod`, { status: 'delivered', received_by: 'Store' }));
});

test('BUG-61/63: FIFO date restarts when a bin is emptied; a cancelled invoice no longer holds stock', async () => {
  ok(await S.call('POST', '/api/warehouse/bins', { godown_id: id.g, aisles: 'W', racks: 2, levels: 2, capacity: 30 }));
  const b = ok(await S.call('GET', '/api/warehouse/bins?godown_id=' + id.g)).bins; for (const x of b) id[x.code] = x.id;
  const put = (lines: any[]) => S.call('POST', '/api/warehouse/putaway', { godown_id: id.g, lines });
  ok(await put([{ item_id: id.bat, bin_id: id['W-01-1'], qty: 10 }]));
  await S.db.query(`update bin_move set at = at - interval '2 day' where bin_id = $1`, [id['W-01-1']]);
  ok(await put([{ item_id: id.bat, bin_id: id['W-01-2'], qty: 10 }]));
  await S.db.query(`update bin_move set at = at - interval '1 day' where bin_id = $1`, [id['W-01-2']]);
  // W-01-1 emptied and refilled today: its stock is now the newest.
  ok(await S.call('POST', '/api/warehouse/move', { item_id: id.bat, from_bin: id['W-01-1'], to_bin: id['W-02-1'], qty: 10 }));
  ok(await S.call('POST', '/api/warehouse/move', { item_id: id.bat, from_bin: id['W-02-1'], to_bin: id['W-01-1'], qty: 10 }));
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: today, party_id: id.cus, lines: [{ item_id: id.bat, qty: 5, rate: 6500, godown_id: id.g }] }));
  const pl = ok(await S.call('POST', '/api/warehouse/pick-lists', { voucher_id: inv.id }));
  assert.equal(pl.lines[0].from[0].bin_id, id['W-01-2']);
  const before = ok(await S.call('GET', '/api/warehouse/putaway?godown_id=' + id.g)).items.find((x: any) => x.item_id === id.bat);
  assert.equal(before.awaiting_pick, 5);
  ok(await S.call('POST', `/api/vouchers/${inv.id}/cancel`, { reason: 'Customer cancelled' }));
  const after = ok(await S.call('GET', '/api/warehouse/putaway?godown_id=' + id.g)).items.find((x: any) => x.item_id === id.bat);
  assert.equal(after.awaiting_pick, 0); assert.equal(after.excess, 0);
});

test('BUG-65: one person company: no AGM, AOC-4 180 days, MGT-7A from 30 September, board meeting each half-year', () => {
  const d = dueList('2025-26', { constitution: 'opc', agm: null, directors: [], charges: [], resolutions: [] });
  assert.ok(!d.some(x => x.form === 'AGM'));
  assert.equal(d.find(x => x.form === 'AOC-4')?.due_on, '2026-09-27');
  assert.equal(d.find(x => x.form === 'MGT-7A')?.due_on, '2026-11-29');
  assert.equal(dueList('2025-26', { constitution: 'pvt_ltd', agm: null, directors: [], charges: [], resolutions: [] }).find(x => x.form === 'AGM')?.due_on, '2026-09-30');
  const two = boardChecks(['2025-05-10', '2025-10-15', '2026-02-20'], '2025-26', '2026-12-01', { opc: true, directors: 2 });
  assert.ok(two.every(c => c.ok), JSON.stringify(two));   // each half has a meeting, gaps >= 90 days; four a year not needed
  const gap = boardChecks(['2025-05-10', '2025-07-01'], '2025-26', '2026-12-01', { opc: true, directors: 2 });
  assert.ok(gap.some(c => !c.ok && c.text.includes('at least 90'))); assert.ok(gap.some(c => !c.ok && c.text.includes('Jan-Jun 2026')));
  assert.ok(boardChecks([], '2025-26', '2026-12-01', { opc: true, directors: 1 }).every(c => c.ok));
  assert.equal(boardChecks(['2025-05-10', '2025-10-15', '2026-02-20'], '2025-26', '2026-12-01')[0].ok, false);   // company: four needed
});
