// AI-23 Peer benchmarks: consent by the owner, anonymous pool, comparison with at least 5 peers (industry and band, then
// industry, then all), withdrawal removes the figures, AI explanation.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { setAiForTests } from '../server/src/lib/ai.ts';
import { bandOf, quartiles, coarse, standing, poolKey, refreshPool } from '../server/src/routes/benchmarks.ts';

let S: Awaited<ReturnType<typeof signedIn>>; let A: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const seen: any[] = [];
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const TAG = 'test-bench-' + Date.now();
const row = (r: any, k: string) => r.rows.find((x: any) => x.key === k);

before(async () => {
  S = await signedIn('owner'); A = await signedIn('accountant');
  const mk = async (k: string, name: string, g: string) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g) })).id; };
  await mk('patil', 'Patil Constructions', 'sd'); await mk('kaj', 'Kajaria Depot', 'sc');
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Tile', uqc: 'BOX', hsn: '690721', gst_rate: 0 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 1000, rate: 500 }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.patil, lines: [{ item_id: id.tile, qty: 100, rate: 800 }] }));
  // Peers in the pool for 2026-27: 6 traders up to ₹1 crore, 2 manufacturers.
  for (let i = 0; i < 8; i++) await S.db.query(`insert into benchmark_pool (key, industry, band, fy, metrics) values ($1,$2,$3,'FY 2026-27',$4)`,
    [`${TAG}-${i}`, i < 6 ? 'trade' : 'mfg', 'Up to ₹1 crore', JSON.stringify({ gross_margin: 10 + i * 2, net_margin: 4 + i, debtor_days: 30 + i * 10, creditor_days: 45, inventory_days: 60, current_ratio: 1.5, expense_ratio: 8, sales_growth: null })]);
  setAiForTests(async (p: any) => { seen.push(p); return { model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 800, output_tokens: 200 },
    content: [{ type: 'text', text: JSON.stringify({ headline: 'Margins are strong; customers pay slowly.', reading: ['Gross margin is above most traders.'], try: [{ figure: 'Collection days', action: 'Send reminders a week before the due date.' }] }) }] }; });
});
after(async () => { await S.db.query(`delete from benchmark_pool where key like $1`, [TAG + '%']); setAiForTests(null); await S.done(); await A.done(); });

test('bench: bands, quartiles, standing, key', () => {
  assert.equal(bandOf(8e6), 'Up to ₹1 crore'); assert.equal(bandOf(3e7), '₹1–5 crore'); assert.equal(bandOf(5e9), 'Above ₹100 crore');
  assert.deepEqual(quartiles([1, 2, 3, 4, 5]), { p25: 2, median: 3, p75: 4 });
  assert.deepEqual(coarse({ p25: 37.26, median: 41.5, p75: 43.4 }, '%'), { p25: 37, median: 42, p75: 43 });   // UX-32: marks rounded
  assert.deepEqual(coarse({ p25: 31, median: 47.5, p75: 62 }, 'days'), { p25: 30, median: 50, p75: 60 });
  assert.deepEqual(coarse({ p25: 1.24, median: 1.66, p75: 2.01 }, '×'), { p25: 1.2, median: 1.7, p75: 2 });
  assert.equal(standing(10, { p25: 2, median: 3, p75: 4 }, 'high')!.word, 'Better than most');
  assert.equal(standing(10, { p25: 2, median: 3, p75: 4 }, 'low')!.word, 'Weaker than most');
  assert.equal(standing(3, { p25: 2, median: 3, p75: 4 }, 'low')!.word, 'In the middle half');
  assert.equal(standing(10, { p25: 2, median: 3, p75: 4 }, 'neutral')!.word, 'Higher than most');
  assert.notEqual(poolKey('a', 'FY 2026-27'), poolKey('a', '2025-26')); assert.equal(poolKey('a', 'FY 2026-27').length, 64);
});

test('bench: nothing shared without consent; owner consents; compare with peers; withdraw removes the figures', async () => {
  let r = ok(await S.call('GET', '/api/benchmarks?to=2026-06-30'));
  assert.deepEqual([r.consent, r.shared, r.fy, r.industry, r.band], [null, false, 'FY 2026-27', 'Trading', 'Up to ₹1 crore']);
  assert.equal(row(r, 'gross_margin').you, 37.5); assert.equal(row(r, 'gross_margin').n, 0);   // 80,000 sales on 50,000 cost
  assert.equal((await S.db.query(`select count(*)::int n from benchmark_pool where key = $1`, [poolKey(S.company, 'FY 2026-27')])).rows[0].n, 0);
  assert.equal((await S.call('POST', '/api/benchmarks/explain?to=2026-06-30')).status, 400);

  assert.equal((await A.call('POST', '/api/benchmarks/consent', { give: true })).status, 403);   // only the owner decides
  ok(await S.call('POST', '/api/benchmarks/consent', { give: true }));
  r = ok(await S.call('GET', '/api/benchmarks?to=2026-06-30'));
  assert.equal(r.shared, true); assert.ok(r.peers >= 6);
  const pool = (await S.db.query(`select industry, band, metrics from benchmark_pool where key = $1`, [poolKey(S.company, 'FY 2026-27')])).rows[0];
  assert.deepEqual([pool.industry, pool.band, pool.metrics.gross_margin], ['trade', 'Up to ₹1 crore', 37.5]);
  assert.ok(!JSON.stringify(pool).includes(S.company) && !JSON.stringify(pool).includes('80000'));   // no company id, no amounts
  const gm = row(r, 'gross_margin');
  assert.equal(gm.scope, 'Trading, Up to ₹1 crore'); assert.ok(gm.n >= 6); assert.equal(gm.standing.word, 'Better than most');
  assert.equal(row(r, 'sales_growth').n, 0);                         // peers have no growth figure: not shown
  const e = ok(await S.call('POST', '/api/benchmarks/explain?to=2026-06-30'));
  assert.match(e.explain.headline, /Margins/); assert.match(seen.at(-1).messages[0].content[0].text, /"scope":"Trading, Up to ₹1 crore"/);

  // UX-33: the daily refresh puts the row back without anyone opening the screen, and leaves no session behind.
  await S.db.query('delete from benchmark_pool where key = $1', [poolKey(S.company, 'FY 2026-27')]);
  const before = (await S.db.query('select count(*)::int n from app_session')).rows[0].n;
  await S.db.query(`insert into benchmark_pool (key, industry, band, fy, metrics) values ('orphan-of-deleted-company','trade','Up to ₹1 crore','FY 2026-27','{}')`);
  assert.ok(await refreshPool() >= 1);
  assert.equal((await S.db.query(`select count(*)::int n from benchmark_pool where key = 'orphan-of-deleted-company'`)).rows[0].n, 0);   // UX-34
  assert.equal((await S.db.query(`select count(*)::int n from benchmark_pool where key = $1`, [poolKey(S.company, 'FY 2026-27')])).rows[0].n, 1);
  assert.equal((await S.db.query('select count(*)::int n from app_session')).rows[0].n, before);

  ok(await S.call('POST', '/api/benchmarks/consent', { give: false }));
  assert.equal((await S.db.query(`select count(*)::int n from benchmark_pool where key = $1`, [poolKey(S.company, 'FY 2026-27')])).rows[0].n, 0);
  r = ok(await S.call('GET', '/api/benchmarks?to=2026-06-30')); assert.equal(r.consent, null); assert.equal(row(r, 'gross_margin').n, 0);
});
