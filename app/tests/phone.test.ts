// EDN-03 phone app feels native: offline entries are saved once however often they are sent; web push is encrypted to the
// standard and goes to the right people (manager on a leave request, the person on a decision); dead devices are dropped.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, createHmac, createDecipheriv, createHash, randomBytes, createPublicKey, verify } from 'node:crypto';
import { signedIn } from './session.ts';
import { encryptPush, makeVapid, vapidHeader, pushHostOk, setPushSender, pushIdle } from '../server/src/routes/phone.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const U: Record<string, any> = {}; const id: Record<string, string> = {};
const sent: { endpoint: string; headers: Record<string, string>; body: Buffer }[] = [];
let answer = 201;

async function as(role: string, name: string) {
  const t = (await S.db.query('select tenant_id from company where id = $1', [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,$3) returning id`, [t, `ph${Date.now()}${Math.random()}@numera.test`, name])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [u, S.company, role]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  return { id: u, call: async (method: string, url: string, payload?: unknown, headers: Record<string, string> = {}) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok, ...headers } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null, headers: r.headers }; } };
}
/** A browser's side of a subscription: its keys, and how it reads what arrives. */
function device(host = 'fcm.googleapis.com') {
  const ecdh = createECDH('prime256v1'); ecdh.generateKeys(); const auth = randomBytes(16);
  const endpoint = `https://${host}/fcm/send/${randomBytes(8).toString('hex')}`;
  const read = (body: Buffer) => {
    const salt = body.subarray(0, 16); const idlen = body[20]; const asPub = body.subarray(21, 21 + idlen); const ct = body.subarray(21 + idlen);
    const hm = (k: Buffer, d: Buffer) => createHmac('sha256', k).update(d).digest();
    const ikm = hm(hm(auth, ecdh.computeSecret(asPub)), Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), asPub, Buffer.from([1])]));
    const prk = hm(salt, ikm);
    const d = createDecipheriv('aes-128-gcm', hm(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16), hm(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12));
    d.setAuthTag(ct.subarray(ct.length - 16));
    const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
    assert.equal(plain[plain.length - 1], 2, 'last record delimiter');
    return JSON.parse(plain.subarray(0, plain.length - 1).toString());
  };
  return { endpoint, sub: { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } }, read };
}

before(async () => {
  S = await signedIn('owner');
  setPushSender(async (endpoint, headers, body) => { sent.push({ endpoint, headers, body }); return answer; });
  U.lead = await as('employee', 'Team Lead'); U.ravi = await as('employee', 'Ravi Kumar');
  id.lead = ok(await S.call('POST', '/api/hr/employees', { name: 'Team Lead', doj: '2026-04-01', pf_on: false, esi_on: false, user_id: U.lead.id })).id;
  id.ravi = ok(await S.call('POST', '/api/hr/employees', { name: 'Ravi Kumar', doj: '2026-04-01', pf_on: false, esi_on: false, user_id: U.ravi.id, manager_id: id.lead })).id;
});
after(async () => { setPushSender(null); await S.done(); });

test('phone.push: encryption is RFC 8291 (a browser can read it) and the VAPID token is signed by the server key', () => {
  const d = device(); const msg = { title: 'Hi', body: 'Leave request' };
  const body = encryptPush(Buffer.from(JSON.stringify(msg)), Buffer.from(d.sub.keys.p256dh, 'base64url'), Buffer.from(d.sub.keys.auth, 'base64url'));
  assert.equal(body.readUInt32BE(16), 4096); assert.equal(body[20], 65);
  assert.deepEqual(d.read(body), msg);
  const v = makeVapid(); const hdr = vapidHeader(v, d.endpoint);
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(hdr)!; assert.equal(k, v.publicKey);
  const [hd, cl, sig] = jwt.split('.'); const claims = JSON.parse(Buffer.from(cl, 'base64url').toString());
  assert.equal(claims.aud, 'https://fcm.googleapis.com'); assert.ok(claims.exp > Date.now() / 1000 && claims.exp <= Date.now() / 1000 + 24 * 3600); assert.match(claims.sub, /^(mailto:|https:)/);
  const raw = Buffer.from(v.publicKey, 'base64url');
  const pub = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(hd + '.' + cl), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
});

test('phone.push: only real push services are accepted; staff can turn notifications on for themselves', async () => {
  for (const bad of ['http://fcm.googleapis.com/x', 'https://10.0.0.5/x', 'https://evil.example/fcm', 'https://fcm.googleapis.com.evil.example/x', 'https://fcm.googleapis.com:8443/x']) assert.equal(pushHostOk(bad), false, bad);
  for (const good of ['https://fcm.googleapis.com/fcm/send/a', 'https://web.push.apple.com/QK', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://wns2-pn1p.notify.windows.com/w/?token=a']) assert.equal(pushHostOk(good), true, good);
  assert.equal((await U.lead.call('POST', '/api/push/subscribe', { endpoint: 'https://evil.example/x', keys: device().sub.keys })).status, 400);
  assert.equal((await U.lead.call('POST', '/api/push/subscribe', { ...device().sub, keys: { p256dh: 'abc', auth: 'abc' } })).status, 400);
  const key = ok(await U.lead.call('GET', '/api/push/key')).key; assert.equal(Buffer.from(key, 'base64url').length, 65);
  assert.equal(ok(await U.ravi.call('GET', '/api/push/key')).key, key, 'one key pair for the server');
  const d = device(); ok(await U.lead.call('POST', '/api/push/subscribe', { ...d.sub, device: 'Pixel' }));
  assert.equal(ok(await U.lead.call('GET', '/api/push/status')).devices, 1);
  sent.length = 0; assert.equal(ok(await U.lead.call('POST', '/api/push/test', {})).sent, 1);
  assert.equal(sent[0].endpoint, d.endpoint); assert.equal(sent[0].headers['content-encoding'], 'aes128gcm'); assert.match(sent[0].headers.authorization, /^vapid t=.+, k=/);
  assert.equal(d.read(sent[0].body).title, 'Numera');
  U.leadDev = d;
});

test('phone.push: a leave request tells the manager; the decision tells the person; a gone device is removed', async () => {
  const rd = device('web.push.apple.com'); ok(await U.ravi.call('POST', '/api/push/subscribe', rd.sub));
  sent.length = 0;
  const lr = ok(await U.ravi.call('POST', '/api/hr/leaves', { type: 'CL', from_date: '2026-12-21', to_date: '2026-12-22', reason: 'Family' }));
  await pushIdle();
  assert.equal(sent.length, 1, 'manager only, not the person who asked'); assert.equal(sent[0].endpoint, U.leadDev.endpoint);
  const m = U.leadDev.read(sent[0].body); assert.equal(m.title, 'Leave request'); assert.match(m.body, /Ravi Kumar.*21-12-2026 to 22-12-2026/); assert.equal(m.url, '/#/m/approve');
  sent.length = 0;
  ok(await U.lead.call('POST', `/api/hr/leaves/${lr.id}/approve`, {})); await pushIdle();
  assert.equal(sent.length, 1); assert.equal(rd.read(sent[0].body).title, 'Leave approved');
  // A failed request tells nobody.
  sent.length = 0; assert.ok((await U.lead.call('POST', `/api/hr/leaves/${lr.id}/approve`, {})).status >= 400); await pushIdle(); assert.equal(sent.length, 0);
  // The push service says the subscription is gone: it is removed.
  answer = 410; await U.ravi.call('POST', '/api/push/test', {}); answer = 201;
  assert.equal(ok(await U.ravi.call('GET', '/api/push/status')).devices, 0);
  ok(await U.lead.call('POST', '/api/push/unsubscribe', { endpoint: U.leadDev.endpoint }));
  assert.equal(ok(await U.lead.call('GET', '/api/push/status')).devices, 0);
});

test('phone.offline: an entry sent twice with the same key is saved once and both sends get the same answer', async () => {
  const body = { type: 'receipt', date: '2026-05-05', narration: 'offline', status: 'posted', lines: [{ ledger_id: await S.ledger('cash'), dr: 250, cr: 0 }, { ledger_id: await S.ledger('sales'), dr: 0, cr: 250 }] };
  const key = { 'x-numera-key': 'k' + randomBytes(10).toString('hex') };
  const a = await S.app.inject({ method: 'POST', url: '/api/vouchers', payload: body, headers: { cookie: (await cookieOf()), ...key } });
  const b = await S.app.inject({ method: 'POST', url: '/api/vouchers', payload: body, headers: { cookie: (await cookieOf()), ...key } });
  assert.equal(a.statusCode, 200, a.body); assert.equal(b.statusCode, 200); assert.equal(b.headers['x-numera-replay'], '1');
  assert.equal(JSON.parse(a.body).id, JSON.parse(b.body).id);
  assert.equal((await S.db.query(`select count(*)::int n from voucher where company_id = $1 and narration = 'offline'`, [S.company])).rows[0].n, 1);
  // The same key on another address is refused.
  assert.equal((await S.app.inject({ method: 'POST', url: '/api/leads', payload: { name: 'x' }, headers: { cookie: await cookieOf(), ...key } })).statusCode, 409);
  // BUG-38: a refused entry saved nothing, so once the cause is put right the same key saves it (books locked, then unlocked).
  const late = { ...body, narration: 'offline locked' }; const k2 = { 'x-numera-key': 'k' + randomBytes(10).toString('hex') };
  ok(await S.call('PUT', '/api/period/lock', { lock_date: '2026-05-31' }));
  const c1 = await S.app.inject({ method: 'POST', url: '/api/vouchers', payload: late, headers: { cookie: await cookieOf(), ...k2 } });
  assert.ok(c1.statusCode >= 400 && c1.statusCode < 500, c1.body); assert.equal(c1.headers['x-numera-replay'], undefined);
  ok(await S.call('PUT', '/api/period/lock', { lock_date: null }));
  const c2 = await S.app.inject({ method: 'POST', url: '/api/vouchers', payload: late, headers: { cookie: await cookieOf(), ...k2 } });
  assert.equal(c2.statusCode, 200, c2.body);
  const c3 = await S.app.inject({ method: 'POST', url: '/api/vouchers', payload: late, headers: { cookie: await cookieOf(), ...k2 } });
  assert.equal(c3.headers['x-numera-replay'], '1'); assert.equal(JSON.parse(c3.body).id, JSON.parse(c2.body).id);
  assert.equal((await S.app.inject({ method: 'POST', url: '/api/vouchers', payload: body, headers: { cookie: await cookieOf(), 'x-numera-key': 'bad key!' } })).statusCode, 400);
  // Without a key nothing changes.
  ok(await S.call('POST', '/api/vouchers', body));
  assert.equal((await S.db.query(`select count(*)::int n from voucher where company_id = $1 and narration = 'offline'`, [S.company])).rows[0].n, 2);
});

/** The owner's cookie (session.ts keeps the token inside its call helper). */
let ownerCookie = '';
async function cookieOf() {
  if (ownerCookie) return ownerCookie;
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), S.user, S.company]);
  return (ownerCookie = 'nm_sid=' + tok);
}
