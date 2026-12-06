// INV-14 inventory-only mode: vouchers refused, stock documents work; a store user limited to one godown.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
async function as(role: string) {
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Store Keeper') returning id`, [t, `iv${Date.now()}${Math.random()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [u, S.company, role]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  return { id: u, call: async (method: string, url: string, payload?: unknown) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; } };
}
before(async () => {
  S = await signedIn('owner');
  id.item = ok(await S.call('POST', '/api/items', { name: 'Iv Cement', hsn: '2523', uqc: 'BAG', gst_rate: 28 })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Iv Supplier', group_id: await S.group('sc') })).id;
  id.g1 = (await S.db.query('select id from godown where company_id = $1 order by name limit 1', [S.company])).rows[0].id;
  id.g2 = ok(await S.call('POST', '/api/godowns', { name: 'Iv Branch Store' })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.item, qty: 100, rate: 350, godown_id: id.g1 }));
});
after(async () => { await S.done(); });

test('invmode: store user limited to one godown', async () => {
  const st = await as('store');
  ok(await S.call('PUT', `/api/inventory/access/${st.id}`, { godown_ids: [id.g2] }));
  const a = ok(await S.call('GET', '/api/inventory/access')); assert.deepEqual(a.people.find((p: any) => p.id === st.id).godowns, [id.g2]);
  assert.deepEqual(ok(await st.call('GET', '/api/godowns')).map((g: any) => g.id), [id.g2]);
  // moving stock out of the main godown is refused for them; the owner can
  assert.equal((await st.call('POST', '/api/stock/transfers', { date: '2026-06-01', from_godown_id: id.g1, to_godown_id: id.g2, lines: [{ item_id: id.item, qty: 10 }] })).status, 403);
  ok(await S.call('POST', '/api/stock/transfers', { date: '2026-06-01', from_godown_id: id.g1, to_godown_id: id.g2, lines: [{ item_id: id.item, qty: 10 }] }));
  const sum = ok(await st.call('GET', '/api/stock/summary?to=2026-06-30')); assert.equal(sum.rows.find((r: any) => r.item_id === id.item).qty, 10);   // their godown only
  ok(await st.call('POST', '/api/stock/journals', { date: '2026-06-02', narration: 'Damaged bags', consume: [{ item_id: id.item, qty: 1, godown_id: id.g2 }] }));
});

test('invmode: stock only, vouchers and invoices refused', async () => {
  ok(await S.call('PUT', '/api/settings/inv.inventory_only', { value: true }));
  assert.equal((await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-06-05', party_id: id.sup, ref_no: 'IV-1', lines: [{ item_id: id.item, qty: 5, rate: 350 }] })).status, 409);
  assert.equal((await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-06-05', lines: [{ ledger_id: id.sup, dr: 1 }, { ledger_id: await S.ledger('cash'), cr: 1 }] })).status, 409);
  ok(await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: '2026-06-05', party_id: id.sup, lines: [{ item_id: id.item, qty: 5, rate: 350 }] }));
  assert.equal(ok(await S.call('GET', '/api/inventory/access')).inventory_only, true);
  ok(await S.call('PUT', '/api/settings/inv.inventory_only', { value: false }));
});
