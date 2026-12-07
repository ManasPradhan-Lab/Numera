// Regression round 12 (documents DOC, shop floor SFC, capex CPX): BUG-66..72.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pdf = (s: string) => Buffer.from('%PDF-1.4\n' + s).toString('base64');
let salesCall: (m: string, u: string, p?: any) => Promise<any>;
before(async () => {
  S = await signedIn('owner');
  const t = (await S.db.query(`select tenant_id from company where id = $1`, [S.company])).rows[0].tenant_id;
  id.sales = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Sunil Sales') returning id`, [t, `p5${Date.now()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='sales'))`, [id.sales, S.company]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), id.sales, S.company]);
  salesCall = async (method, url, payload) => { const r = await S.app.inject({ method: method as any, url, payload, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
  // shop floor
  const item = async (k: string, name: string, uqc: string) => { id[k] = ok(await S.call('POST', '/api/items', { name, hsn: '6810', uqc, gst_rate: 18 })).id; };
  await item('cem', 'Cement OPC 53', 'BAG'); await item('blk', 'Solid Block 6 inch', 'NOS');
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.cem, qty: 100, rate: 380 }));
  d.bom = ok(await S.call('POST', '/api/boms', { name: 'Block 6in', item_id: id.blk, output_qty: 100, is_default: true, lines: [{ item_id: id.cem, qty: 10 }] }));
  d.po = ok(await S.call('POST', '/api/production-orders', { date: '2026-11-01', bom_id: d.bom.id, qty: 3000 }));
  id.m1 = ok(await S.call('POST', '/api/maintenance/machines', { name: 'Block Press 1', hours_per_day: 8 })).id;
  ok(await S.call('PUT', '/api/shopfloor/rates', { machine_id: id.m1, item_id: id.blk, ideal_per_hour: 60 }));
  // capex
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Shree Builders', group_id: await S.group('sc'), state_code: '27' })).id;
});
after(async () => { await S.done(); });
const cement = async () => +(await S.db.query(`select coalesce(sum(qty),0)::float n from stock_move where item_id = $1`, [id.cem])).rows[0].n;

test('BUG-66: a document cannot turn confidential while its approval waits on someone who could not see it', async () => {
  const doc = ok(await S.call('POST', '/api/documents', { title: 'Supply agreement', category: 'agreement', file: pdf('sa'), name: 'sa.pdf' }));
  const a = ok(await S.call('POST', `/api/documents/${doc.id}/approvals`, { approvers: [id.sales] }));
  const r = await S.call('PUT', `/api/documents/${doc.id}`, { confidential: true }); assert.equal(r.status, 400); assert.match(r.body.error, /Sunil Sales/);
  ok(await S.call('POST', `/api/documents/approvals/${a.id}/recall`, {}));
  ok(await S.call('PUT', `/api/documents/${doc.id}`, { confidential: true }));
  assert.equal((await salesCall('GET', '/api/documents/' + doc.id)).status, 404);
});

test('BUG-67/69: an all-rejected run still uses material; pieces with the machine stopped all shift refused', async () => {
  const before = await cement();
  const e = ok(await S.call('POST', '/api/shopfloor/entries', { date: '2026-11-10', machine_id: id.m1, production_order_id: d.po.id, good_qty: 0, reject_qty: 50, rejects: [{ reason: 'Material defect', qty: 50 }] }));
  assert.ok(e.stock_doc); assert.equal(await cement(), before - 5);   // 50 blocks x 10 bags / 100
  assert.equal((await S.call('POST', '/api/shopfloor/entries', { date: '2026-11-11', machine_id: id.m1, production_order_id: d.po.id, good_qty: 10, downtime: [{ reason: 'Power cut', minutes: 480 }] })).status, 400);
  d.e = e;
});

test('BUG-68: a floor entry\'s production journal is cancelled only with the floor entry', async () => {
  const sj = (await S.db.query(`select id from stock_doc where company_id = $1 and number = $2`, [S.company, d.e.stock_doc])).rows[0];
  const r = await S.call('POST', `/api/stock/journals/${sj.id}/cancel`, { reason: 'direct' }); assert.equal(r.status, 409); assert.match(r.body.error, /floor entry/);
  const before = await cement();
  ok(await S.call('POST', `/api/shopfloor/entries/${d.e.id}/cancel`, { reason: 'Wrong machine' }));
  assert.equal(await cement(), before + 5);
  assert.equal((await S.db.query(`select status from stock_doc where id = $1`, [sj.id])).rows[0].status, 'cancelled');
});

test('BUG-70/71/72: capitalisation dates checked; its journal cannot be cancelled behind the register; undo; rename keeps the ledger in step', async () => {
  const p = ok(await S.call('POST', '/api/capex/projects', { name: 'Compressor house', budget: 500000, start_on: '2026-10-01' }));
  ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-10-20', lines: [{ ledger_id: p.ledger_id, dr: 300000 }, { ledger_id: id.sup, cr: 300000 }] }));
  const cls = ok(await S.call('GET', '/api/assets/classes')); const pm = (Array.isArray(cls) ? cls : cls.rows ?? cls.classes).find((k: any) => k.code === 'PM');
  const asset = { name: 'Screw compressor', class_id: pm.id, cost: 300000 };
  assert.equal((await S.call('POST', `/api/capex/projects/${p.id}/capitalise`, { date: '2026-09-20', assets: [asset] })).status, 400);   // before the project started
  assert.equal((await S.call('POST', `/api/capex/projects/${p.id}/capitalise`, { date: '2026-10-10', assets: [asset] })).status, 400);   // before the spend
  const c = ok(await S.call('POST', `/api/capex/projects/${p.id}/capitalise`, { date: '2026-11-01', assets: [asset] }));
  const v = (await S.db.query(`select id from voucher where company_id = $1 and number = $2`, [S.company, c.voucher])).rows[0];
  const x = await S.call('POST', `/api/vouchers/${v.id}/cancel`, { reason: 'test' }); assert.equal(x.status, 409); assert.match(x.body.error, /Capex Projects/);
  const P = ok(await S.call('GET', '/api/capex/projects/' + p.id)); assert.equal(P.status, 'capitalised');
  const aid = P.capitalisations[0].assets[0].asset_id;
  assert.equal((await S.call('DELETE', `/api/assets/${aid}?reason=x`)).status, 409);   // from capex: undo there
  ok(await S.call('POST', `/api/capex/projects/${p.id}/capitalisations/${P.capitalisations[0].id}/undo`, { reason: 'Wrong class' }));
  const P2 = ok(await S.call('GET', '/api/capex/projects/' + p.id));
  assert.equal(P2.status, 'open'); assert.equal(P2.cwip, 300000); assert.equal(P2.capitalisations.length, 0);
  assert.equal((await S.db.query(`select count(*)::int n from asset where id = $1`, [aid])).rows[0].n, 0);
  assert.equal((await S.db.query(`select status from voucher where id = $1`, [v.id])).rows[0].status, 'cancelled');
  ok(await S.call('PUT', `/api/capex/projects/${p.id}`, { name: 'Compressor house and air lines' }));
  assert.equal((await S.db.query(`select name from ledger where id = $1`, [p.ledger_id])).rows[0].name, 'CWIP: Compressor house and air lines');
});

test('BUG-71: an asset bought by mistake comes off the register before its purchase entry is cancelled', async () => {
  const cls = ok(await S.call('GET', '/api/assets/classes')); const off = (Array.isArray(cls) ? cls : cls.rows ?? cls.classes).find((k: any) => k.code === 'OFF');
  const cash = await S.ledger('cash');
  const a = ok(await S.call('POST', '/api/assets', { name: 'Printer', class_id: off.id, bought_on: '2026-11-05', put_to_use: '2026-11-05', cost: 20000, pay: { mode: 'bank', ledger_id: cash } }));
  const v = (await S.db.query(`select voucher_id from asset where id = $1`, [a.id])).rows[0].voucher_id;
  assert.equal((await S.call('POST', `/api/vouchers/${v}/cancel`, { reason: 'test' })).status, 409);
  assert.equal((await S.call('DELETE', `/api/assets/${a.id}`)).status, 400);   // reason needed
  ok(await S.call('DELETE', `/api/assets/${a.id}?reason=${encodeURIComponent('Entered twice')}`));
  ok(await S.call('POST', `/api/vouchers/${v}/cancel`, { reason: 'Entered twice' }));
});
