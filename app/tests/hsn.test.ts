// AI-10 HSN and GST rate finder: suggestions from item names, and items whose rate differs from the rate in force.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { suggestHsn, CATALOG } from '../server/src/lib/hsn.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('hsn: suggestions from item names', () => {
  const top = (q: string) => suggestHsn(q)[0];
  assert.deepEqual([top('Cement OPC 53 Grade').hsn, top('Cement OPC 53 Grade').rate, top('Cement OPC 53 Grade').confidence], ['2523', 18, 'high']);
  assert.equal(top('Tile Adhesive 20 kg').hsn, '3214');
  assert.equal(top('Tile laying service').hsn, '995474');
  assert.equal(top('Vitrified Tile 600x600 Ivory').hsn, '6907');
  assert.equal(top('Split AC 1.5 ton').rate, 18);
  assert.equal(top('Coca Cola 2L soft drink').rate, 40);
  assert.equal(top('Classmate notebook').rate, 0);
  assert.equal(suggestHsn('Water Pump 1 HP').find(e => e.hsn === '2201'), undefined);
  assert.equal(top('2523').hsn, '2523');
  assert.equal(suggestHsn('zzqx').length, 0);
  // Every entry: valid code, a GST rate, and services under 99.
  for (const e of CATALOG) { assert.match(e.hsn, /^\d{4,8}$/); assert.ok([0, 0.25, 1.5, 3, 5, 18, 28, 40].includes(e.rate), e.hsn); assert.equal(!!e.service, e.hsn.startsWith('99')); }
  assert.equal(new Set(CATALOG.map(e => e.hsn)).size, CATALOG.length);
});

test('hsn: API and the GST check for rates changed on 22-09-2025', async () => {
  const s = ok(await S.call('GET', '/api/hsn/suggest?q=' + encodeURIComponent('Cement PPC')));
  assert.deepEqual([s[0].hsn, s[0].rate, s[0].notification, s[0].from], ['2523', 18, 'No. 9/2025-CT(Rate), Schedule II', '2025-09-22']);
  const it = ok(await S.call('POST', '/api/items', { name: 'Cement PPC', hsn: '2523', uqc: 'BAG', gst_rate: 28, gst_from: '2017-07-01' })).id;
  ok(await S.call('POST', '/api/items', { name: 'Floor Tile', hsn: '69072100', uqc: 'BOX', gst_rate: 18 }));
  let m = ok(await S.call('GET', '/api/hsn/check'));
  assert.deepEqual(m.map((x: any) => [x.name, x.rate, x.expected]), [['Cement PPC', 28, 18]]);
  const q = ok(await S.call('GET', '/api/gst/checks?period=2026-11'));
  const c = q.checks.find((x: any) => x.code === 'item_rate_law');
  assert.equal(c.rows.length, 1); assert.match(c.rows[0].detail, /Charged 28%; No\. 9\/2025-CT\(Rate\), Schedule II lists 18%/);
  // Adding the new rate from 22-09-2025 clears it; the old rate stays for old invoices.
  ok(await S.call('PUT', `/api/items/${it}`, { name: 'Cement PPC', hsn: '2523', uqc: 'BAG', gst_rate: 18, gst_from: '2025-09-22' }));
  m = ok(await S.call('GET', '/api/hsn/check')); assert.equal(m.length, 0);
  const hist = (await S.db.query(`select gst_rate::float r, to_char(valid_from,'YYYY-MM-DD') f from item_tax where item_id = $1 order by valid_from`, [it])).rows;
  assert.deepEqual(hist.map((x: any) => [x.f, x.r]), [['2017-07-01', 28], ['2025-09-22', 18]]);
});
