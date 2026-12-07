// Round 18 regression probes: capex close (UX-45), late-coming cut (UX-39).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01'); });
after(async () => { await S.done(); });

test('r18.capex: a bill booked to a closed project cannot be cancelled (CWIP would go negative on a closed project)', async () => {
  const sup = ok(await S.call('POST', '/api/ledgers', { name: 'Civil Contractor', group_id: await S.group('sc') })).id;
  const p = ok(await S.call('POST', '/api/capex/projects', { name: 'Boundary wall', budget: 200000, start_on: '2026-05-01', heads: [{ head: 'Civil', budget: 200000 }] }));
  const v = ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-06-10', narration: 'Wall RA bill', lines: [{ ledger_id: p.ledger_id, dr: 100000 }, { ledger_id: sup, cr: 100000 }] }));
  const cls = ok(await S.call('GET', '/api/assets/classes'));
  ok(await S.call('POST', `/api/capex/projects/${p.id}/capitalise`, { date: '2026-07-01', assets: [{ name: 'Boundary wall', class_id: cls[0].id, cost: 100000 }] }));
  ok(await S.call('POST', `/api/capex/projects/${p.id}/close`, { note: 'Built' }));
  const r = await S.call('POST', `/api/vouchers/${v.id}/cancel`, { reason: 'wrong bill' });
  const x = ok(await S.call('GET', '/api/capex/projects/' + p.id));
  assert.notEqual(r.status, 200, 'bill cancelled: CWIP of the closed project is now ' + x.cwip);
});

test('r18.late: a text value for the late rule is refused, not taken as off', async () => {
  const r = await S.call('PUT', '/api/settings/hr.late_every', { value: 'three' });
  assert.notEqual(r.status, 200);
});
