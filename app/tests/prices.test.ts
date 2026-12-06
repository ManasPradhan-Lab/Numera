// Price lists (default, customer-wise, quantity breaks, dated revisions) and schemes (free quantity, extra discount); selling below the list.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const q = async (party: string, date: string, qty: number, uqc?: string) => ok(await S.call('POST', '/api/prices/quote', { side: 'sales', party_id: id[party], date, lines: [{ item_id: id.tile, qty, uqc }] }));

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('retail', 'Walk-in Builders', 'sd', { gstin: '27AAACW1234Q1Z5' });
  await mk('dealer', 'Kale Tiles and Sanitary', 'sd', { gstin: '27AAACK1234Q1Z1' });
  await mk('cap', 'Owner Capital', 'cap', { opening: 60000, opening_dc: 'Cr' });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile 600x600', hsn: '69072100', uqc: 'BOX', gst_rate: 18, sale_rate: 850, units: [{ uqc: 'PCS', factor: 0.25 }] })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 500, rate: 600 }));
});
after(async () => { await S.done(); });

test('price.lists: default list with a quantity break, a dealer list for chosen customers, and dated revisions', async () => {
  // Item rate is used until a list exists.
  assert.deepEqual((await q('retail', '2026-05-05', 10)).lines[0], { item_id: id.tile, rate: 850, discount_pct: 0, source: 'Item rate', scheme: null, free: null });
  id.std = ok(await S.call('POST', '/api/price-lists', { name: 'Standard', is_default: true })).id;
  ok(await S.call('PUT', `/api/price-lists/${id.std}/items`, { valid_from: '2026-04-01', rows: [{ item_id: id.tile, rate: 800 }, { item_id: id.tile, min_qty: 50, rate: 760 }] }));
  id.dl = ok(await S.call('POST', '/api/price-lists', { name: 'Dealers' })).id;
  ok(await S.call('PUT', `/api/price-lists/${id.dl}/items`, { valid_from: '2026-04-01', rows: [{ item_id: id.tile, rate: 720, discount_pct: 2 }] }));
  ok(await S.call('PUT', `/api/price-lists/${id.dl}/parties`, { party_ids: [id.dealer] }));
  const r10 = (await q('retail', '2026-05-05', 10)).lines[0], r60 = (await q('retail', '2026-05-05', 60)).lines[0], d10 = (await q('dealer', '2026-05-05', 10)).lines[0];
  assert.deepEqual([r10.rate, r10.source, r60.rate, d10.rate, d10.discount_pct, d10.source], [800, 'Standard', 760, 720, 2, 'Dealers']);
  // A unit with no rate of its own takes the base unit's rate (1 PCS = 0.25 BOX).
  assert.equal((await q('retail', '2026-05-05', 8, 'PCS')).lines[0].rate, 200);
  // New rates from 1 June; earlier dates keep the old ones.
  ok(await S.call('PUT', `/api/price-lists/${id.std}/items`, { valid_from: '2026-06-01', rows: [{ item_id: id.tile, rate: 820 }] }));
  assert.deepEqual([(await q('retail', '2026-05-31', 60)).lines[0].rate, (await q('retail', '2026-06-05', 60)).lines[0].rate], [760, 820]);
  const sheet = ok(await S.call('GET', `/api/price-lists/${id.std}/items?date=2026-06-05`));
  assert.deepEqual(sheet.rows.map((r: any) => [r.rate, r.valid_from]), [[820, '2026-06-01']]);
});

test('price.schemes: buy 10 get 1 free and an extra discount, for the dates and customers given', async () => {
  ok(await S.call('POST', '/api/schemes', { name: 'May tile fest', valid_from: '2026-05-01', valid_to: '2026-05-31', item_id: id.tile, min_qty: 10, free_qty: 1 }));
  ok(await S.call('POST', '/api/schemes', { name: 'Dealer bulk', valid_from: '2026-05-01', valid_to: '2026-05-31', item_id: id.tile, min_qty: 100, extra_disc: 3, price_list_id: id.dl }));
  const a = await q('retail', '2026-05-05', 25);
  assert.deepEqual(a.free.map((f: any) => [f.qty, f.scheme]), [[2, 'May tile fest']]);
  assert.equal((await q('retail', '2026-06-05', 25)).free.length, 0);
  // The dealer buying 100 gets the better of the two: 10 free beats 3% extra.
  const d = await q('dealer', '2026-05-05', 100);
  assert.deepEqual([d.free[0]?.qty, d.lines[0].discount_pct], [10, 2]);
  assert.equal((await S.call('POST', '/api/schemes', { name: 'Bad', valid_from: '2026-05-01', valid_to: '2026-05-31', item_id: id.tile, min_qty: 10 })).status, 400);
});

test('price.below: selling below the list warns by default, can be blocked, and free goods under a scheme are not counted', async () => {
  const sale = (rate: number, extra: any = {}) => S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.retail, lines: [{ item_id: id.tile, qty: 10, rate }], ...extra });
  const w = ok(await sale(700)); assert.match(w.warning, /Below the price list: line 1 at 700 against 800 \(Standard\)/);
  await S.db.query(`insert into company_setting (company_id, key, value) values ($1, 'sales.below_price_list', '"block"') on conflict (company_id, key) do update set value = excluded.value`, [S.company]);
  const no = await sale(700); assert.equal(no.status, 409);
  ok(await sale(700, { allow_below_list: true }));
  const sid = ok(await S.call('GET', '/api/schemes')).find((s: any) => s.name === 'May tile fest').id;
  const free = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.retail, lines: [{ item_id: id.tile, qty: 10, rate: 800 }, { item_id: id.tile, qty: 1, rate: 0, scheme_id: sid, description: 'Free: May tile fest' }] }));
  assert.equal(free.warning, null); assert.equal(free.total, 9440);
});
