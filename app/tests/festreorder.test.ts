// AI-17 festival-aware reorder: lift learned from last occurrence of an event, forecast, suggestion, PO drafted, calendar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const add = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
before(async () => {
  S = await signedIn('owner');
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Fr Supplier', group_id: await S.group('sc') })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Fr Diya Set', uqc: 'NOS', hsn: '6913', purchase_rate: 50, gst_rate: 12, supplier_id: id.sup })).id;
  const g = (await S.db.query('select id from godown where company_id = $1 and not is_wip and not is_rejected and job_ledger_id is null order by name limit 1', [S.company])).rows[0].id;
  const mv = (d: string, q: number, kind: string) => S.db.query('insert into stock_move (company_id, item_id, godown_id, date, qty, value, kind) values ($1,$2,$3,$4,$5,$6,$7)', [S.company, id.item, g, d, q, q * 50, kind]);
  await mv('2026-04-01', 450, 'opening');
  // 2 a day from 1 Apr to 25 Sep, 6 a day in the fair window (5 to 12 June: fair 10–12 June, buying 5 days before)
  for (let d = '2026-04-01'; d <= '2026-09-25'; d = add(d, 1)) await mv(d, d >= '2026-06-05' && d <= '2026-06-12' ? -6 : -2, 'sale');
});
after(async () => { await S.done(); });

test('festreorder: calendar starts with Indian festivals; a local fair is added twice', async () => {
  const cal = ok(await S.call('GET', '/api/season-events?year=2026'));
  const dw = cal.find((e: any) => e.key === 'diwali'); assert.equal(dw.starts_on, '2026-11-06'); assert.equal(dw.lead_days, 30);
  assert.ok(cal.some((e: any) => e.key === 'monsoon'));
  ok(await S.call('POST', '/api/season-events', { name: 'Town Fair', key: 'fair', kind: 'local', starts_on: '2026-06-10', ends_on: '2026-06-12', lead_days: 5 }));
  const f2 = ok(await S.call('POST', '/api/season-events', { name: 'Town Fair', key: 'fair', kind: 'local', starts_on: '2026-10-10', ends_on: '2026-10-12', lead_days: 5 }));
  assert.equal((await S.call('POST', '/api/season-events', { name: 'Town Fair', key: 'fair', starts_on: '2026-10-10', ends_on: '2026-10-12' })).status, 409);
  assert.equal((await S.call('PUT', `/api/season-events/${f2.id}`, { name: 'Town Fair', key: 'fair', kind: 'local', starts_on: '2026-10-10', ends_on: '2026-10-09' })).status, 400);
});

test('festreorder: lift learned from June fair (×3) lifts the October forecast; suggestion; PO drafted per supplier', async () => {
  const r = ok(await S.call('GET', '/api/reorder/forecast?on=2026-09-25&cover=30&lead=7&safety=7'));
  const x = r.rows.find((y: any) => y.item_id === id.item);
  assert.equal(x.base_per_day, 2);
  const fair = x.drivers.find((d: any) => d.name === 'Town Fair'); assert.equal(fair.x, 3); assert.ok(fair.how.includes('2026'));
  assert.equal(x.forecast, 106);            // 37 days × 2 + 8 fair days × 2 × (3 − 1)
  assert.equal(x.stock, 62);                // 450 − 356 − 32
  assert.equal(x.suggest, 58);              // 106 + 14 safety − 62
  assert.ok(x.why.includes('Town Fair ×3'));
  assert.ok(r.coming.some((e: any) => e.key === 'diwali'));
  const po = ok(await S.call('POST', '/api/reorder/forecast/po', { date: '2026-09-25', lines: [{ item_id: id.item, qty: x.suggest }] }));
  assert.equal(po.orders.length, 1); assert.equal(po.orders[0].supplier_id, id.sup);
  const again = ok(await S.call('GET', '/api/reorder/forecast?on=2026-09-25&cover=30&lead=7&safety=7')).rows.find((y: any) => y.item_id === id.item);
  assert.equal(again.on_order, 58); assert.equal(again.suggest, 0);
  ok(await S.call('PUT', `/api/items/${id.item}/lead-days`, { lead_days: 0 }));
  const short = ok(await S.call('GET', '/api/reorder/forecast?on=2026-09-25&cover=30&lead=7&safety=7')).rows.find((y: any) => y.item_id === id.item);
  assert.equal(short.lead_days, 0); assert.equal(short.forecast, 92);
});
