// PLT-15 global search: ledgers by name, GSTIN or PAN; items by name or HSN; vouchers by number, bill number or amount.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('search: finds ledgers, items and invoices; short or odd text is harmless', async () => {
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  const kaj = ok(await S.call('POST', '/api/ledgers', { name: 'Kajaria Depot', group_id: await S.group('sc'), gstin: '27AAACK1234Q1ZD' })).id;
  const tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  const b = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-10', ref_no: 'KD-4471', party_id: kaj, lines: [{ item_id: tile, qty: 10, rate: 500 }] }));
  const s = async (q: string) => ok(await S.call('GET', '/api/search?q=' + encodeURIComponent(q)));
  assert.equal((await s('kajaria')).ledgers[0].name, 'Kajaria Depot');
  assert.equal((await s('AAACK1234Q')).ledgers[0].id, kaj);
  assert.equal((await s('6907')).items[0].id, tile);
  assert.equal((await s('KD-4471')).vouchers[0].id, b.id);
  assert.equal((await s('5,900')).vouchers[0].id, b.id);           // 5,000 + 18% GST
  assert.equal((await s(b.number)).vouchers[0].has_doc, true);
  assert.deepEqual((await s('k')).ledgers, []);
  assert.deepEqual((await s("%' or 1=1 --")).ledgers, []);
});
