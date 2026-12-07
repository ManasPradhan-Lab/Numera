// CPX-01 Capex projects: budget by head, spend on the CWIP ledger, capitalisation to assets, CWIP on the balance sheet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { headView } from '../server/src/routes/capex.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); id.cash = await S.ledger('cash');
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Shree Builders', group_id: await S.group('sc'), state_code: '27' })).id; });
after(async () => { await S.done(); });

test('cpx.rules: spend by head with untagged spend shown', () => {
  assert.deepEqual(headView([{ head: 'Civil', budget: 100 }, { head: 'Plant', budget: 200 }], [{ id: 'a', amount: 60 }, { id: 'b', amount: 50 }, { id: 'c', amount: 10 }], { a: 'Civil', b: 'Plant', c: 'Gone' }),
    [{ head: 'Civil', budget: 100, spent: 60, left: 40 }, { head: 'Plant', budget: 200, spent: 50, left: 150 }, { head: 'Not tagged', budget: 0, spent: 10, left: -10 }]);
});

test('cpx.project: CWIP ledger made; spend from vouchers; heads tagged; over budget flagged', async () => {
  assert.equal((await S.call('POST', '/api/capex/projects', { name: 'Shed 2', budget: 1000000, start_on: '2026-05-01', heads: [{ head: 'Civil', budget: 600000 }, { head: 'Electrical', budget: 300000 }] })).status, 400);
  const p = ok(await S.call('POST', '/api/capex/projects', { name: 'Shed 2 and press line', budget: 1000000, start_on: '2026-05-01', target_on: '2026-09-30', approval_ref: 'BM/2026-27/1 item 4',
    heads: [{ head: 'Civil', budget: 600000 }, { head: 'Plant', budget: 400000 }] })); assert.equal(p.number, 'CPX/0001'); assert.equal(p.ledger, 'CWIP: Shed 2 and press line'); d.p = p;
  const g = (await S.db.query(`select g.code, g.schedule3, pg.code parent from ledger l join account_group g on g.id = l.group_id join account_group pg on pg.id = g.parent_id where l.id = $1`, [p.ledger_id])).rows[0];
  assert.deepEqual(g, { code: 'cwip', schedule3: 'nca.cwip', parent: 'fa' });
  const v1 = ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-06-10', narration: 'Civil work RA bill 1', lines: [{ ledger_id: p.ledger_id, dr: 450000 }, { ledger_id: id.sup, cr: 450000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-07-05', narration: 'Hydraulic press advance', lines: [{ ledger_id: p.ledger_id, dr: 380000 }, { ledger_id: id.cash, cr: 380000 }] }));
  let x = ok(await S.call('GET', '/api/capex/projects/' + p.id)); assert.equal(x.spent, 830000); assert.equal(x.cwip, 830000); assert.equal(x.left, 170000); assert.equal(x.lines.length, 2);
  const l1 = x.lines.find((l: any) => l.voucher_id === v1.id), l2 = x.lines.find((l: any) => l.voucher_id !== v1.id);
  ok(await S.call('PUT', `/api/capex/projects/${p.id}/tag`, { line_id: l1.id, head: 'Civil' })); ok(await S.call('PUT', `/api/capex/projects/${p.id}/tag`, { line_id: l2.id, head: 'Plant' }));
  assert.equal((await S.call('PUT', `/api/capex/projects/${p.id}/tag`, { line_id: l1.id, head: 'Roads' })).status, 400);
  x = ok(await S.call('GET', '/api/capex/projects/' + p.id)); assert.deepEqual(x.by_head.map((h: any) => [h.head, h.spent]), [['Civil', 450000], ['Plant', 380000]]);
  ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-08-01', narration: 'Civil RA bill 2', lines: [{ ledger_id: p.ledger_id, dr: 250000 }, { ledger_id: id.sup, cr: 250000 }] }));
  x = ok(await S.call('GET', '/api/capex/projects/' + p.id)); assert.equal(x.over, true); assert.equal(x.used_pct, 108);
  const bs = ok(await S.call('GET', '/api/reports/balance-sheet?to=2026-08-31')); assert.equal(bs.difference, 0); assert.equal(bs.heads.find((h: any) => h.key === 'cwip').amount, 1080000);
});

test('cpx.capitalise: CWIP to assets by class; partial then full; closing needs CWIP nil', async () => {
  const cls = ok(await S.call('GET', '/api/assets/classes')); const bld = cls.find((k: any) => /factory|building/i.test(k.name)) ?? cls[0]; const pm = cls.find((k: any) => /plant/i.test(k.name)) ?? cls[1];
  assert.equal((await S.call('POST', `/api/capex/projects/${d.p.id}/capitalise`, { date: '2026-09-01', assets: [{ name: 'Shed 2', class_id: bld.id, cost: 2000000 }] })).status, 400);
  const r = ok(await S.call('POST', `/api/capex/projects/${d.p.id}/capitalise`, { date: '2026-09-01', assets: [{ name: 'Hydraulic press 200T', class_id: pm.id, cost: 380000, location: 'Shed 2' }] }));
  assert.equal(r.cwip_left, 700000); assert.equal(r.assets.length, 1);
  const a = ok(await S.call('GET', '/api/assets')).rows.find((x: any) => x.name === 'Hydraulic press 200T'); assert.ok(a); assert.equal(a.cost, 380000);
  assert.equal((await S.call('POST', `/api/capex/projects/${d.p.id}/close`, { note: 'done' })).status, 400);
  ok(await S.call('POST', `/api/capex/projects/${d.p.id}/capitalise`, { date: '2026-09-15', assets: [{ name: 'Shed 2 building', class_id: bld.id, cost: 700000 }] }));
  const x = ok(await S.call('GET', '/api/capex/projects/' + d.p.id)); assert.equal(x.status, 'capitalised'); assert.equal(x.cwip, 0); assert.equal(x.capitalised, 1080000); assert.equal(x.spent, 1080000);
  const bs = ok(await S.call('GET', '/api/reports/balance-sheet?to=2026-09-30')); assert.equal(bs.difference, 0); assert.equal(bs.heads.find((h: any) => h.key === 'cwip')?.amount ?? 0, 0);
  assert.deepEqual(ok(await S.call('POST', `/api/capex/projects/${d.p.id}/close`, { note: 'Commissioned' })), { status: 'closed' });
  const s = ok(await S.call('GET', '/api/capex/summary')); assert.equal(s.open, 0);
  // UX-45: nothing more can be booked to the closed project's CWIP ledger
  const lg = (await S.db.query(`select ledger_id from capex_project where id = $1`, [d.p.id])).rows[0].ledger_id;
  const rj = await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-10-05', lines: [{ ledger_id: lg, dr: 1000 }, { ledger_id: await S.ledger('cash'), cr: 1000 }] });
  assert.equal(rj.status, 400); assert.match(rj.body.error, /inactive/);
});
