// Regression (BUG-20): two add-ons share a field (Vehicle No in Transport and Workshop). Removing one must not switch the field
// off for the other, and reinstalling an add-on switches its field back on.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });
const field = async () => (ok(await S.call('GET', '/api/custom-fields')) as any[]).find(f => f.entity === 'voucher' && f.key === 'vehicle_no');

test('addon.regress: shared field stays with the add-on still installed; reinstall switches it back on', async () => {
  ok(await S.call('POST', '/api/addons/install/transport'));
  const w = ok(await S.call('POST', '/api/addons/install/workshop')); assert.ok(w.skipped.some((x: string) => /Vehicle No/.test(x)));
  const list = ok(await S.call('GET', '/api/addons')).installed; const t = list.find((x: any) => x.key === 'transport'), ws = list.find((x: any) => x.key === 'workshop');
  ok(await S.call('POST', `/api/addons/${t.id}/remove`));
  assert.equal((await field()).is_active, true);                       // Workshop still uses it
  ok(await S.call('POST', `/api/addons/${ws.id}/remove`));
  assert.equal(await field(), undefined);                               // now nobody needs it: unused, so deleted
  const sid = ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-05-05', lines: [{ ledger_id: await S.ledger('cash'), dr: 10 }, { ledger_id: await S.ledger('sales'), cr: 10 }] })).id;
  ok(await S.call('POST', '/api/addons/install/transport'));
  ok(await S.call('PUT', `/api/custom/voucher/${sid}`, { values: { vehicle_no: 'MH12 AB 4521' } }));
  const t2 = ok(await S.call('GET', '/api/addons')).installed.find((x: any) => x.key === 'transport');
  assert.equal(ok(await S.call('POST', `/api/addons/${t2.id}/remove`)).kept, 1); assert.equal((await field()).is_active, false);   // filled in: switched off
  ok(await S.call('POST', '/api/addons/install/transport')); assert.equal((await field()).is_active, true);                        // reinstall: back on
});
