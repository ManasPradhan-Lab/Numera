// PUR-05 Import bill of entry: customs duty to stock cost, IGST as credit on imported goods.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { computeBoe } from '../server/src/routes/billofentry.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Foshan Ceramics Co', group_id: await S.group('sc'), gst_treatment: 'overseas' })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Import Bank', group_id: await S.group('bank') })).id;
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Imported Porcelain Slab', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  id.bill = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-09-10', ref_no: 'FC-2201', party_id: id.sup, lines: [{ item_id: id.tile, qty: 100, rate: 2000 }] })).id;
});
after(async () => { await S.done(); });

test('billofentry: duty and IGST worked out line by line', () => {
  const r = computeBoe([{ assessable: 200000, bcd_rate: 10, igst_rate: 18 }, { assessable: 50000, bcd_rate: 7.5, sws_exempt: true, igst_rate: 28, cess_rate: 0 }]);
  assert.deepEqual([r.lines[0].bcd, r.lines[0].sws, r.lines[0].igst], [20000, 2000, 39960]);   // (2,00,000 + 20,000 + 2,000) × 18%
  assert.deepEqual([r.lines[1].bcd, r.lines[1].sws, r.lines[1].igst], [3750, 0, 15050]);
  assert.equal(r.totals.payable, 20000 + 2000 + 39960 + 3750 + 15050);
  assert.throws(() => computeBoe([{ assessable: 100, igst_rate: 17 }]), /not a GST rate/);
});

test('billofentry: posted with the supplier bill; duty to stock, IGST in GSTR-3B import of goods; no duplicates; cancel', async () => {
  const list = ok(await S.call('GET', '/api/bills-of-entry/purchases'));
  assert.ok(list.some((x: any) => x.id === id.bill));
  const body = { be_no: '4417790', be_date: '2026-09-18', port_code: 'innsa1', purchase_id: id.bill, pay_ledger_id: id.bank, lines: [{ description: 'Porcelain slabs', hsn: '690721', assessable: 204000, bcd_rate: 10, igst_rate: 18 }] };
  assert.equal((await S.call('POST', '/api/bills-of-entry', { ...body, be_no: '12' })).status, 400);
  const r = ok(await S.call('POST', '/api/bills-of-entry', body));
  assert.equal(r.bcd, 20400); assert.equal(r.sws, 2040); assert.equal(r.igst, r2((204000 + 20400 + 2040) * 0.18));
  assert.equal((await S.call('POST', '/api/bills-of-entry', body)).status, 409);
  const row = (await S.db.query(`select b.landed_id, lc.amount::float amount from bill_of_entry b join landed_cost lc on lc.id = b.landed_id where b.be_no = '4417790'`)).rows[0];
  assert.equal(row.amount, 22440);
  const bank = (await S.db.query(`select sum(cr - dr)::float b from book_line where ledger_id = $1`, [id.bank])).rows[0].b;
  assert.equal(bank, r2(22440 + r.igst));
  const g = ok(await S.call('GET', '/api/gst/gstr3b?period=2026-09'));
  const impg = g.t4.a.find((x: any) => x.key === 'impg'); assert.equal(impg.iamt, r.igst);
  if (g.books && 'itcDiff' in g.books) assert.equal(g.books.itcDiff, 0);
  const be = ok(await S.call('GET', '/api/bills-of-entry'))[0];
  assert.equal((await S.call('POST', `/api/bills-of-entry/${be.id}/cancel`, {})).status, 400);
  ok(await S.call('POST', `/api/bills-of-entry/${be.id}/cancel`, { reason: 'Wrong port' }));
  assert.equal(ok(await S.call('GET', '/api/gst/gstr3b?period=2026-09')).t4.a.find((x: any) => x.key === 'impg').iamt, 0);
  ok(await S.call('POST', '/api/bills-of-entry', { ...body, port_code: 'INBOM1' }));
});
const r2 = (n: number) => Math.round(n * 100) / 100;
