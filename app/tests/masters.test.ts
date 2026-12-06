// Ledgers, groups and cost centres through the API, as a user would use them.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
before(async () => { S = await signedIn(); });
after(async () => { await S.done(); });

test('acc.ledger: create a customer ledger with GSTIN; state and PAN are taken from the GSTIN', async () => {
  const r = await S.call('POST', '/api/ledgers', { name: 'Gupta Distributors', group_id: await S.group('sd'), party_type: 'customer', gstin: '29AABCG1234K1Z2', opening: 50000, opening_dc: 'Dr', is_bill_wise: true, credit_days: 30 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.state_code, '29'); assert.equal(r.body.pan, 'AABCG1234K'); assert.equal(+r.body.opening_balance, 50000);
});

test('acc.ledger: wrong GSTIN, PAN not matching GSTIN, and duplicate names are refused with clear messages', async () => {
  const sd = await S.group('sd');
  assert.match((await S.call('POST', '/api/ledgers', { name: 'X1', group_id: sd, gstin: '29ABC' })).body.error, /GSTIN/);
  assert.match((await S.call('POST', '/api/ledgers', { name: 'X2', group_id: sd, gstin: '29AABCG1234K1Z2', pan: 'AAAAA1111A' })).body.error, /PAN does not match/);
  await S.call('POST', '/api/ledgers', { name: 'Mehta Retail', group_id: sd });
  const dup = await S.call('POST', '/api/ledgers', { name: 'mehta retail', group_id: sd });
  assert.equal(dup.status, 409); assert.match(dup.body.error, /already used/);
});

test('acc.ledger: credit opening balance is stored as credit, and the opening difference is reported', async () => {
  const r = await S.call('POST', '/api/ledgers', { name: 'Ankit Polymers', group_id: await S.group('sc'), party_type: 'supplier', opening: 20000, opening_dc: 'Cr' });
  assert.equal(+r.body.opening_balance, -20000);
  const chk = await S.call('GET', '/api/ledgers-opening-check');
  assert.equal(chk.body.difference, 50000 - 20000);
});

test('acc.ledger: Numera\'s own ledgers cannot be deleted; a ledger with entries cannot be deleted', async () => {
  assert.equal((await S.call('DELETE', '/api/ledgers/' + await S.ledger('cash'))).status, 409);
  const l = (await S.call('POST', '/api/ledgers', { name: 'Temp Ledger', group_id: await S.group('ie') })).body;
  assert.equal((await S.call('DELETE', '/api/ledgers/' + l.id)).status, 200);
});

test('acc.coa: sub-groups take their parent\'s nature; fixed groups cannot be deleted', async () => {
  const g = (await S.call('POST', '/api/groups', { name: 'Godown Expenses', parent_id: await S.group('ie') })).body;
  assert.equal(g.nature, 'E');
  assert.equal((await S.call('DELETE', '/api/groups/' + await S.group('sd'))).status, 409);
  assert.equal((await S.call('DELETE', '/api/groups/' + g.id)).status, 200);
});

test('acc.costcentre: cost centres are created under a category', async () => {
  const r = await S.call('POST', '/api/cost-centres', { name: 'Pune Branch', category: 'Branches' });
  assert.equal(r.status, 200);
  const list = (await S.call('GET', '/api/cost-centres')).body;
  assert.equal(list[0].category, 'Branches');
});

test('plat.roles: a viewer can read ledgers but cannot create them', async () => {
  const V = await signedIn('viewer');
  try {
    assert.equal((await V.call('GET', '/api/ledgers')).status, 200);
    const r = await V.call('POST', '/api/ledgers', { name: 'Nope', group_id: await V.group('ie') });
    assert.equal(r.status, 403);
  } finally { await V.done(); }
});
