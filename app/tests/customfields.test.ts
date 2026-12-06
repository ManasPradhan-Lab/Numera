// PLT-06 custom fields: definitions, typed values on ledgers, items and invoices, required check, search by value.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Cf Customer', group_id: await S.group('sd') })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Cf Tile', hsn: '6907', uqc: 'BOX', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.item, qty: 10, rate: 300 }));
});
after(async () => { await S.done(); });

test('customfields: define, fill, validate, search', async () => {
  assert.equal((await S.call('POST', '/api/custom-fields', { entity: 'ledger', label: 'Area', type: 'choice', options: 'North' })).status, 400);
  ok(await S.call('POST', '/api/custom-fields', { entity: 'ledger', label: 'Area', type: 'choice', options: 'North, South, East' }));
  ok(await S.call('POST', '/api/custom-fields', { entity: 'ledger', label: 'Credit Days Agreed', type: 'number', required: true }));
  ok(await S.call('POST', '/api/custom-fields', { entity: 'item', label: 'Shade No', type: 'text' }));
  ok(await S.call('POST', '/api/custom-fields', { entity: 'voucher', label: 'Vehicle No', type: 'text', on_print: true }));
  assert.equal((await S.call('POST', '/api/custom-fields', { entity: 'item', label: 'Shade No', type: 'text' })).status, 409);
  // required and typed
  assert.equal((await S.call('PUT', `/api/custom/ledger/${id.cus}`, { values: { area: 'North' } })).status, 400);
  assert.equal((await S.call('PUT', `/api/custom/ledger/${id.cus}`, { values: { area: 'West', credit_days_agreed: 30 } })).status, 400);
  assert.equal((await S.call('PUT', `/api/custom/ledger/${id.cus}`, { values: { area: 'North', credit_days_agreed: 'thirty' } })).status, 400);
  const v = ok(await S.call('PUT', `/api/custom/ledger/${id.cus}`, { values: { area: 'North', credit_days_agreed: '45' } }));
  assert.equal(v.find((f: any) => f.key === 'credit_days_agreed').value, 45);
  ok(await S.call('PUT', `/api/custom/item/${id.item}`, { values: { shade_no: 'SH-204' } }));
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-07-01', party_id: id.cus, lines: [{ item_id: id.item, qty: 2, rate: 500 }] }));
  ok(await S.call('PUT', `/api/custom/voucher/${inv.id}`, { values: { vehicle_no: 'MH12AB1234' } }));
  assert.equal(ok(await S.call('GET', `/api/custom/voucher/${inv.id}`))[0].value, 'MH12AB1234');
  assert.deepEqual(ok(await S.call('GET', `/api/invoices/${inv.id}`)).custom, [{ label: 'Vehicle No', value: 'MH12AB1234' }]);   // on the printed invoice
  const found = ok(await S.call('GET', '/api/custom/ledger?field=area&value=nor')); assert.equal(found[0].name, 'Cf Customer');
  // a field in use cannot change type or be removed without force
  const f = ok(await S.call('GET', '/api/custom-fields?entity=item'))[0]; assert.equal(f.used, 1);
  assert.equal((await S.call('PUT', `/api/custom-fields/${f.id}`, { ...f, type: 'number' })).status, 409);
  assert.equal((await S.call('DELETE', `/api/custom-fields/${f.id}`)).status, 409);
  ok(await S.call('DELETE', `/api/custom-fields/${f.id}?force=yes`));
  assert.equal(ok(await S.call('GET', `/api/custom/item/${id.item}`)).length, 0);
});
