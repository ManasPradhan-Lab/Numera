// SFC-01..02 Shop floor: entries by machine and shift booked as production; OEE by machine, shift and item.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { oee, shiftMinutes } from '../server/src/routes/shopfloor.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  const item = async (k: string, name: string, uqc: string) => { id[k] = ok(await S.call('POST', '/api/items', { name, hsn: '6810', uqc, gst_rate: 18 })).id; };
  await item('cem', 'Cement OPC 53', 'BAG'); await item('sand', 'River Sand', 'TON'); await item('blk', 'Solid Block 6 inch', 'NOS');
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.cem, qty: 100, rate: 380 }));
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.sand, qty: 20, rate: 1500 }));
  d.bom = ok(await S.call('POST', '/api/boms', { name: 'Block 6in', item_id: id.blk, output_qty: 1000, is_default: true, lines: [{ item_id: id.cem, qty: 25 }, { item_id: id.sand, qty: 5 }] }));
  d.po = ok(await S.call('POST', '/api/production-orders', { date: '2026-11-01', bom_id: d.bom.id, qty: 3000 }));
  id.m1 = ok(await S.call('POST', '/api/maintenance/machines', { name: 'Block Press 1', hours_per_day: 16 })).id;
  id.m2 = ok(await S.call('POST', '/api/maintenance/machines', { name: 'Block Press 2', hours_per_day: 8 })).id;
  id.a = ok(await S.call('POST', '/api/hrms/shifts', { code: 'A', name: 'Morning', starts: '06:00', ends: '14:30', break_min: 30 })).id;
  id.n = ok(await S.call('POST', '/api/hrms/shifts', { code: 'N', name: 'Night', starts: '22:00', ends: '06:30', break_min: 30 })).id;
});
after(async () => { await S.done(); });

test('sfc.rules: shift minutes and OEE', () => {
  assert.equal(shiftMinutes('06:00', '14:30', 30), 480); assert.equal(shiftMinutes('22:00', '06:30', 30), 480);
  // 480 planned, 60 down -> A 87.5%; 400 pieces at 60/h = 400 min ideal of 420 run -> P 95.2%; 380 good -> Q 95%; OEE 79.2%
  const o = oee([{ planned_min: 480, down_min: 60, ideal_per_hour: 60, good_qty: 380, reject_qty: 20 }]);
  assert.deepEqual([o.availability, o.performance, o.quality, o.oee, o.speed_loss_min], [87.5, 95.2, 95, 79.2, 20]);
  assert.equal(oee([{ planned_min: 480, down_min: 0, ideal_per_hour: 10, good_qty: 100, reject_qty: 0 }]).performance, 100);   // capped
  assert.equal(oee([]).oee, null);
});

test('sfc.entry: rate needed, stoppages and rejects checked, production booked against the order', async () => {
  const s = ok(await S.call('GET', '/api/shopfloor/setup')); assert.equal(s.shifts[0].minutes, 480); assert.equal(s.orders[0].number, d.po.number);
  const base = { date: '2026-11-10', shift_id: id.a, machine_id: id.m1, production_order_id: d.po.id, operator: 'Ramesh', good_qty: 950, reject_qty: 50 };
  assert.match((await S.call('POST', '/api/shopfloor/entries', base)).body.error, /ideal output per hour/);
  ok(await S.call('PUT', '/api/shopfloor/rates', { machine_id: id.m1, item_id: id.blk, ideal_per_hour: 150 }));
  assert.equal((await S.call('POST', '/api/shopfloor/entries', { ...base, downtime: [{ reason: 'Power cut', minutes: 500 }] })).status, 400);
  assert.equal((await S.call('POST', '/api/shopfloor/entries', { ...base, rejects: [{ reason: 'Surface defect', qty: 30 }] })).status, 400);
  const e = ok(await S.call('POST', '/api/shopfloor/entries', { ...base, downtime: [{ reason: 'Changeover / setup', minutes: 30 }, { reason: 'No material', minutes: 30 }], rejects: [{ reason: 'Surface defect', qty: 30 }, { reason: 'Dimension out', qty: 20 }] }));
  assert.equal(e.number, 'FE/0001'); assert.ok(e.stock_doc); d.e1 = e;
  // 480 planned, 60 down: A 87.5; 1000 pieces at 150/h = 400 min of 420: P 95.2; Q 95; OEE 79.2
  assert.deepEqual([e.availability, e.performance, e.quality, e.oee], [87.5, 95.2, 95, 79.2]);
  const o = ok(await S.call('GET', `/api/production-orders/${d.po.id}`)); assert.equal(o.produced, 950);
  assert.equal(o.materials.find((m: any) => m.item_id === id.cem).used, 25);   // materials for 1000 made (950 good + 50 rejected)
  assert.equal((await S.call('POST', '/api/shopfloor/entries', base)).status, 409);   // same machine, shift, item, day
  ok(await S.call('POST', '/api/shopfloor/entries', { ...base, shift_id: id.n, good_qty: 1100, reject_qty: 0, operator: 'Suresh', downtime: [{ reason: 'Breakdown', minutes: 45 }] }));
  // no order: time and output only, nothing booked
  const x = ok(await S.call('POST', '/api/shopfloor/entries', { date: '2026-11-11', machine_id: id.m2, item_id: id.blk, ideal_per_hour: 100, good_qty: 600, reject_qty: 10, downtime: [{ reason: 'No operator', minutes: 60 }] }));
  assert.equal(x.stock_doc, null); assert.equal(x.availability, 87.5);   // machine 8 h a day = 480 min planned
  assert.equal((await S.call('POST', '/api/shopfloor/entries', { ...base, date: '2099-01-01' })).status, 400);
});

test('sfc.oee: by machine, shift and item; losses ranked; cancel reverses production', async () => {
  const r = ok(await S.call('GET', '/api/shopfloor/oee?from=2026-11-01&to=2026-11-30'));
  assert.equal(r.total.entries, 3); assert.equal(r.machines.length, 2); assert.deepEqual(r.shifts.map((s: any) => s.label).sort(), ['A', 'N', 'No shift']);
  assert.deepEqual(r.downtime[0], { reason: 'No operator', minutes: 60 }); assert.equal(r.downtime.reduce((a: number, x: any) => a + x.minutes, 0), 165);
  assert.deepEqual(r.rejects, [{ reason: 'Surface defect', qty: 30 }, { reason: 'Dimension out', qty: 20 }, { reason: 'Not given', qty: 10 }]);
  assert.equal(r.total.good, 2650);
  assert.equal((await S.call('POST', `/api/shopfloor/entries/${d.e1.id}/cancel`, {})).status, 400);
  ok(await S.call('POST', `/api/shopfloor/entries/${d.e1.id}/cancel`, { reason: 'Wrong shift' }));
  assert.equal(ok(await S.call('GET', `/api/production-orders/${d.po.id}`)).produced, 1100);
  assert.equal(ok(await S.call('GET', '/api/shopfloor/oee?from=2026-11-01&to=2026-11-30')).total.entries, 2);
});
