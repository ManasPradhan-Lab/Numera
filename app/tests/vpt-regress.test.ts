// Round 14 regression probes for the vendor portal (VPT-01..04).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const day = (n: number) => new Date(Date.parse(todayIst() + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
const jar: Record<string, string> = {};
const V = async (method: string, url: string, payload?: any, who = 'a') => {
  const r = await S.app.inject({ method: method as any, url, payload, headers: jar[who] ? { cookie: 'nm_vsid=' + jar[who] } : {} });
  const c = ([] as string[]).concat(r.headers['set-cookie'] as any ?? []).find(x => x.startsWith('nm_vsid=')); if (c) jar[who] = c.split(';')[0].slice(8);
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
};
async function as(role: string) {
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,$3) returning id`, [t, `vp${Date.now()}${Math.random()}@numera.test`, role])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [u, S.company, role]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  return async (method: string, url: string, payload?: unknown) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); let body: any; try { body = JSON.parse(r.body); } catch { body = r.body; } return { status: r.statusCode, body }; };
}
before(async () => { S = await signedIn('owner');
  const sc = await S.group('sc');
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Utkal Forge', group_id: sc, state_code: '21', is_bill_wise: true, credit_days: 30 })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Flange 4in', hsn: '7307', uqc: 'NOS', gst_rate: 18 })).id;
  d.po = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: day(-5), party_id: id.sup, lines: [{ item_id: id.item, qty: 10, rate: 100 }] }));
  const inv = ok(await S.call('POST', '/api/vendor-logins', { ledger_id: id.sup, email: 'das@utkal.example', name: 'S. Das' })); id.login = inv.id;
  ok(await V('POST', '/api/vp/invite/' + inv.invite_token, { password: 'UtkalForge2026' }));
  ok(await V('POST', '/api/vp/login', { email: 'das@utkal.example', password: 'UtkalForge2026' }));
});
after(async () => { await S.done(); });

test('vpt14.reset: a new password from a fresh invitation signs out the old sessions', async () => {
  const inv = ok(await S.call('POST', `/api/vendor-logins/${id.login}/invite`));
  ok(await V('POST', '/api/vp/invite/' + inv.invite_token, { password: 'NewForge2026x' }, 'b'));
  assert.equal((await V('GET', '/api/vp/me')).status, 401, 'old session still works after the password was reset');
  ok(await V('POST', '/api/vp/login', { email: 'das@utkal.example', password: 'NewForge2026x' }));
});

test('vpt14.roles: bank details and the cheque are not open to every staff role', async () => {
  ok(await V('POST', '/api/vp/changes', { kind: 'bank', acno: '123456789012', ifsc: 'SBIN0001234', holder: 'Utkal Forge', file: PDF, name: 'cheque.pdf' }));
  const k = ok(await S.call('GET', '/api/vendor-changes'))[0]; d.change = k.id;
  const viewer = await as('viewer'); const sales = await as('sales');
  for (const [who, call] of [['viewer', viewer], ['sales', sales]] as const) {
    const list = await call('GET', '/api/vendor-changes');
    const full = list.status === 200 && JSON.stringify(list.body).includes('123456789012');
    assert.equal(full, false, who + ' sees the full new account number');
    assert.notEqual((await call('GET', `/api/vendor-changes/${k.id}/doc`)).status, 200, who + ' downloads the cancelled cheque');
  }
});

test('vpt14.asn: receive date not before dispatch; a closed order shows what was received', async () => {
  ok(await V('POST', `/api/vp/orders/${d.po.id}/ack`, { status: 'accepted', promised_on: day(3) }));
  const a = ok(await V('POST', '/api/vp/asn', { po_id: d.po.id, ship_date: day(-1), invoice_no: 'UF/101', lines: [{ line_no: 1, qty: 10 }] }));
  assert.equal((await S.call('POST', `/api/vendor-asns/${a.id}/receive`, { date: day(-3) })).status, 400, 'goods received before they were sent');
  const g = ok(await S.call('POST', `/api/vendor-asns/${a.id}/receive`, {})); d.grn = g;
  const po = ok(await V('GET', '/api/vp/orders')).orders.find((o: any) => o.id === d.po.id);
  assert.equal(po.lines[0].received, 10, 'order fully received shows received ' + po.lines[0].received + ' (status ' + po.status + ')');
});

test('vpt14.grn: cancelling the goods receipt of a dispatch notice does not leave the notice "received"', async () => {
  const r = await S.call('POST', `/api/orders/${d.grn.grn_id}/cancel`, { reason: 'wrong' });
  if (r.status !== 200) { assert.ok(true, 'cancel refused: ' + JSON.stringify(r.body)); return; }
  const a = ok(await S.call('GET', '/api/vendor-asns')).find((x: any) => x.invoice_no === 'UF/101');
  assert.equal(a?.status, 'sent', 'notice still shows received against a cancelled goods receipt');
  // and it can be received again
  ok(await S.call('POST', `/api/vendor-asns/${a.id}/receive`, {}));
});

test('vpt14.ledger: deleting a supplier with a portal login gives a clear answer, not a crash', async () => {
  const sc = await S.group('sc');
  const l = ok(await S.call('POST', '/api/ledgers', { name: 'Short Lived Supplier', group_id: sc, state_code: '27' })).id;
  ok(await S.call('POST', '/api/vendor-logins', { ledger_id: l, email: 'x@short.example', name: 'X' }));
  const r = await S.call('DELETE', `/api/ledgers/${l}`);
  assert.ok(r.status < 500, 'delete gave ' + r.status + ' ' + JSON.stringify(r.body));
});

test('vpt14.backup: restore as copy works with supplier logins, customer links and API keys, and none of them opens the copy', async () => {
  const sd = await S.group('sd');
  const cust = ok(await S.call('POST', '/api/ledgers', { name: 'Linked Customer', group_id: sd, state_code: '27' })).id;
  const link = ok(await S.call('POST', '/api/portal/links', { ledger_id: cust, days: 30 }));
  const key = ok(await S.call('POST', '/api/integrations/keys', { name: 'Tally bridge', scope: 'read' }));
  const b = ok(await S.call('POST', '/api/backups'));
  const r = await S.call('POST', '/api/backups/restore', { backup_id: b.id });
  assert.equal(r.status, 200, 'restore failed: ' + JSON.stringify(r.body));
  const copy = r.body.id || r.body.company_id;
  const v = (await S.db.query(`select count(*)::int n, count(password_hash)::int pw, count(invite_hash)::int inv from vendor_login where company_id = $1`, [copy])).rows[0];
  assert.equal(v.pw + v.inv, 0, 'supplier logins in the copy can still sign in or use their invitation');
  assert.equal((await V('POST', '/api/vp/login', { email: 'das@utkal.example', password: 'NewForge2026x' }, 'c')).body?.choose, undefined, 'supplier is asked to choose the restored copy');
  const tok = String(link.url || link.link || link.token || '').split('/').pop();
  if (tok) { const x = await S.app.inject({ method: 'GET', url: '/api/portal/v/' + tok }); const j = JSON.parse(x.body || '{}'); assert.notEqual(j.company, r.body.name, 'customer link opens the copy'); }
  const k = await S.app.inject({ method: 'GET', url: '/api/ledgers', headers: { authorization: 'Bearer ' + key.token } });
  assert.equal(k.statusCode, 200);
  const names = (await S.db.query(`select count(*)::int n from api_key where company_id = $1 and revoked_at is null`, [copy])).rows[0].n;
  assert.equal(names, 0, 'API keys copied live into the restored copy');
});
