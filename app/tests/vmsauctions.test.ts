// VMS-06 Reverse e-auctions: ceiling, minimum decrement on the bidder's own last bid, rank to the bidder (L1 price only if allowed),
// ties by time, auto-extension in the last minutes, append-only history, award at the winner's last rates, from a tender's qualified bidders.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { ranking, nextMax, extendEnd, stageOf } from '../server/src/vms/auctions.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {}; const ck: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const V = async (who: string, m: string, u: string, p?: any) => { const r = await S.app.inject({ method: m as any, url: u, payload: p, headers: { cookie: ck[who] } }); return { status: r.statusCode, body: JSON.parse(r.body || 'null') }; };
const live = (a: string, endInMin = 30) => S.db.query(`update vms_auction set start_at = now() - interval '1 minute', end_at = now() + make_interval(mins => $2) where id = $1`, [a, endInMin]);

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01'); const sc = await S.group('sc');
  for (const [k, name] of [['A', 'Apex Castings'], ['B', 'Bharat Forge Works'], ['C', 'Chetan Steels']] as const) {
    id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: sc, state_code: '27' })).id;
    const inv = ok(await S.call('POST', '/api/vendor-logins', { ledger_id: id[k], email: `auc@${k.toLowerCase()}.in`, name: 'Sales' }));
    ok(await S.call('POST', `/api/vp/invite/${inv.invite_token}`, { password: 'Auction@2026x' }));
    const lg = await S.app.inject({ method: 'POST', url: '/api/vp/login', payload: { email: `auc@${k.toLowerCase()}.in`, password: 'Auction@2026x' } }); ck[k] = String(lg.headers['set-cookie']).split(';')[0];
  }
  id.i1 = ok(await S.call('POST', '/api/items', { name: 'HR Coil 2mm', hsn: '7208', uqc: 'KGS', gst_rate: 18 })).id;
  id.i2 = ok(await S.call('POST', '/api/items', { name: 'CR Sheet 1mm', hsn: '7209', uqc: 'KGS', gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('vms06.rules: ranking with ties by time, next allowed bid, auto-extension, stages', () => {
  const r = ranking([{ ledger_id: 'a', total: 100, at: '2026-12-10T10:00:00Z' }, { ledger_id: 'b', total: 95, at: '2026-12-10T10:01:00Z' }, { ledger_id: 'a', total: 95, at: '2026-12-10T10:02:00Z' }, { ledger_id: 'c', total: 99, at: '2026-12-10T10:03:00Z' }]);
  assert.deepEqual(r.map(x => [x.ledger_id, x.rank]), [['b', 1], ['a', 2], ['c', 3]]);                       // a's 95 came after b's 95
  const a = { ceiling: 100000, dec_type: 'pct', dec_value: 0.5 }; assert.equal(nextMax(a, null), 100000); assert.equal(nextMax(a, 90000), 89550); assert.equal(nextMax({ ...a, dec_type: 'amount', dec_value: 250 }, 90000), 89750);
  const end = new Date('2026-12-10T11:00:00Z'); const x = { end_at: end, extend_mins: 5, max_ext: 2, ext_count: 0 };
  assert.equal(extendEnd(x, new Date('2026-12-10T10:50:00Z')), null);
  assert.equal(extendEnd(x, new Date('2026-12-10T10:57:00Z'))!.toISOString(), '2026-12-10T11:02:00.000Z');
  assert.equal(extendEnd({ ...x, ext_count: 2 }, new Date('2026-12-10T10:57:00Z')), null);
  assert.equal(stageOf({ status: 'published', start_at: '2026-12-10T10:00:00Z', end_at: end }, new Date('2026-12-10T10:30:00Z')), 'live');
  assert.equal(stageOf({ status: 'published', start_at: '2026-12-10T10:00:00Z', end_at: end }, new Date('2026-12-10T11:30:00Z')), 'ended');
});

test('vms06.auction: live bidding, decrement, rank only, extension, history kept, award at last rates', async () => {
  const body = { title: 'Steel for Q1', lines: [{ item_id: id.i1, qty: 1000 }, { item_id: id.i2, qty: 500 }], ceiling: 100000, dec_type: 'pct', dec_value: 0.5,
    start_at: `${day(1)}T11:00`, end_at: `${day(1)}T12:00`, extend_mins: 5, max_ext: 3, bidders: [id.A, id.B] };
  assert.equal((await S.call('POST', '/api/vms/auctions', { ...body, end_at: `${day(1)}T11:05` })).status, 400);   // under 10 minutes
  const a = ok(await S.call('POST', '/api/vms/auctions', body)); assert.match(a.number, /^AUC\/0001$/);
  assert.equal((await V('A', 'GET', `/api/vp/auctions/${a.id}`)).status, 404);                                       // draft
  ok(await S.call('POST', `/api/vms/auctions/${a.id}/bidders`, { ledger_id: id.C }));
  assert.equal(ok(await S.call('POST', `/api/vms/auctions/${a.id}/publish`, {})).bidders, 3);
  assert.equal((await V('A', 'POST', `/api/vp/auctions/${a.id}/bid`, { rates: [60, 70] })).status, 409);          // not started
  await live(a.id);
  assert.match((await V('A', 'POST', `/api/vp/auctions/${a.id}/bid`, { rates: [70, 70] })).body.error, /ceiling/);  // 105000
  const a1 = ok(await V('A', 'POST', `/api/vp/auctions/${a.id}/bid`, { rates: [60, 70] })); assert.equal(a1.total, 95000); assert.equal(a1.my_rank, 1); assert.equal(a1.l1, null);
  assert.match((await V('A', 'POST', `/api/vp/auctions/${a.id}/bid`, { rates: [60, 69.5] })).body.error, /94525 or lower/);   // 0.5% below own last
  ok(await V('B', 'POST', `/api/vp/auctions/${a.id}/bid`, { rates: [58, 70] }));                                    // 93000
  const seenA = ok(await V('A', 'GET', `/api/vp/auctions/${a.id}`)); assert.equal(seenA.my_rank, 2); assert.equal(seenA.l1, null); assert.equal(seenA.next_max, 94525);
  ok(await V('A', 'POST', `/api/vp/auctions/${a.id}/bid`, { rates: [57, 72] }));                                    // 93000: same total, later
  assert.equal(ok(await V('A', 'GET', `/api/vp/auctions/${a.id}`)).my_rank, 2);
  // a bid in the last 5 minutes pushes the end out
  await live(a.id, 2);
  const late = ok(await V('B', 'POST', `/api/vp/auctions/${a.id}/bid`, { rates: [56, 70] })); assert.ok(late.extended_to); assert.equal(late.ext_count, 1); assert.ok(late.seconds_left > 240);
  const board = ok(await S.call('GET', `/api/vms/auctions/${a.id}`));
  assert.deepEqual(board.ranking.map((r: any) => [r.name, r.total]), [['Bharat Forge Works', 91000], ['Apex Castings', 93000]]);
  assert.equal(board.history.length, 4); assert.equal(board.saving.amount, 9000); assert.equal(board.bidders.find((b: any) => b.name === 'Chetan Steels').rank, null);
  await assert.rejects(S.db.query(`update vms_auction_bid set total = 1 where auction_id = $1`, [a.id]), /cannot be changed/);
  assert.equal((await S.call('POST', `/api/vms/auctions/${a.id}/award`, {})).status, 409);                          // still live
  await S.db.query(`update vms_auction set end_at = now() - interval '1 second' where id = $1`, [a.id]);
  assert.equal((await V('A', 'POST', `/api/vp/auctions/${a.id}/bid`, { rates: [50, 60] })).status, 409);           // ended
  assert.match((await S.call('POST', `/api/vms/auctions/${a.id}/award`, { ledger_id: id.A })).body.error, /L1/);
  const aw = ok(await S.call('POST', `/api/vms/auctions/${a.id}/award`, {})); assert.equal(aw.total, 91000); assert.equal(aw.saving, 9000);
  const po = (await S.db.query(`select d.party_ledger_id, json_agg(l.rate::float order by l.line_no) rates from trade_doc d join trade_doc_line l on l.doc_id = d.id where d.id = $1 group by d.id`, [aw.order_id])).rows[0];
  assert.equal(po.party_ledger_id, id.B); assert.deepEqual(po.rates, [56, 70]);
  assert.equal(ok(await V('B', 'GET', '/api/vp/auctions'))[0].result, 'awarded'); assert.equal(ok(await V('A', 'GET', `/api/vp/auctions/${a.id}`)).result, 'not_awarded');
});

test('vms06.tender: auction after a tender takes its qualified bidders and lines; L1 price shown when allowed; award closes the tender', async () => {
  const t = ok(await S.call('POST', '/api/vms/tenders', { title: 'Coil tender', kind: 'single', bid_due: `${day(2)}T12:00`, lines: [{ item_id: id.i1, qty: 200 }], bidders: [id.A, id.B, id.C] }));
  ok(await S.call('POST', `/api/vms/tenders/${t.id}/publish`, {}));
  for (const [k, r] of [['A', 61], ['B', 62]] as const) ok(await V(k, 'POST', `/api/vp/tenders/${t.id}/bid`, { commercial: { lines: [{ rate: r }], valid_until: day(30) } }));
  await S.db.query(`update vms_tender set bid_due = now() - interval '1 minute', opening_at = now() - interval '1 minute' where id = $1`, [t.id]);
  ok(await S.call('POST', `/api/vms/tenders/${t.id}/open`, {}));
  const a = ok(await S.call('POST', '/api/vms/auctions', { title: 'Coil e-auction', tender_id: t.id, ceiling: 12200, dec_type: 'amount', dec_value: 50, show_l1: true, start_at: `${day(1)}T11:00`, end_at: `${day(1)}T11:30` }));
  const d = ok(await S.call('GET', `/api/vms/auctions/${a.id}`)); assert.deepEqual(d.bidders.map((b: any) => b.name).sort(), ['Apex Castings', 'Bharat Forge Works']); assert.equal(d.lines[0].qty, 200);
  ok(await S.call('POST', `/api/vms/auctions/${a.id}/publish`, {})); await live(a.id);
  ok(await V('A', 'POST', `/api/vp/auctions/${a.id}/bid`, { rates: [60] }));
  assert.equal(ok(await V('B', 'GET', `/api/vp/auctions/${a.id}`)).l1, 12000);
  await S.db.query(`update vms_auction set end_at = now() - interval '1 second' where id = $1`, [a.id]);
  ok(await S.call('POST', `/api/vms/auctions/${a.id}/award`, {}));
  assert.equal(ok(await S.call('GET', `/api/vms/tenders/${t.id}`)).status, 'awarded');
});
