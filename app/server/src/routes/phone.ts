// EDN-03 phone app feels native, server side.
// 1. Offline queue: the phone sends an entry made without signal later, with an `x-numera-key` header. The first answer is kept,
//    so a second send of the same entry (the signal dropped before the answer came back) gets that answer and saves nothing twice.
// 2. Web push: standard Web Push (RFC 8030/8291/8292) with this server's own VAPID keys, so no paid service is needed.
//    The phone asks /api/push/key, subscribes in the browser, and sends the subscription here. Numera then tells people when
//    something waits for them (leave, claims, entries to approve) and when their own request is decided or a payslip is ready.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { createECDH, createHmac, createCipheriv, randomBytes, generateKeyPairSync, createPrivateKey, sign as edSign } from 'node:crypto';
import { Bad, companyOf, h, str } from './common.ts';

const b64u = (b: Buffer) => b.toString('base64url');
const unb64u = (s: string) => Buffer.from(s, 'base64url');

/* ---------------- Web Push encryption (RFC 8291, aes128gcm) and VAPID (RFC 8292) ---------------- */
const hmac = (key: Buffer, data: Buffer) => createHmac('sha256', key).update(data).digest();

/** Encrypts one message for one subscription. Returns the request body (header + one record). */
export function encryptPush(payload: Buffer, uaPublic: Buffer, authSecret: Buffer, salt = randomBytes(16)) {
  const as = createECDH('prime256v1'); as.generateKeys();
  const asPublic = as.getPublicKey();
  const shared = as.computeSecret(uaPublic);
  const prkKey = hmac(authSecret, shared);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);
  const c = createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([payload, Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

type Vapid = { publicKey: string; privateJwk: any };
export function makeVapid(): Vapid {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' }) as any;
  return { publicKey: b64u(Buffer.concat([Buffer.from([4]), unb64u(jwk.x), unb64u(jwk.y)])), privateJwk: jwk };
}
/** The Authorization header for one push service (the JWT's audience is that service's origin). */
export function vapidHeader(v: Vapid, endpoint: string, contact = process.env.PUSH_CONTACT || 'https://manaspradhan-lab.github.io/Numera/') {
  const aud = new URL(endpoint).origin;
  const enc = (o: unknown) => b64u(Buffer.from(JSON.stringify(o)));
  const unsigned = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact })}`;
  const sig = edSign('sha256', Buffer.from(unsigned), { key: createPrivateKey({ key: v.privateJwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${unsigned}.${b64u(sig)}, k=${v.publicKey}`;
}

/** Push services browsers use. Subscriptions to any other address are refused (the server would otherwise post wherever it is told). */
export const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/];
export const pushHostOk = (endpoint: string) => { try { const u = new URL(endpoint); return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some(r => r.test(u.hostname)); } catch { return false; } };

export type PushMsg = { title: string; body: string; url?: string; tag?: string };
type Sender = (endpoint: string, headers: Record<string, string>, body: Buffer) => Promise<number>;
const httpSender: Sender = async (endpoint, headers, body) => (await fetch(endpoint, { method: 'POST', headers, body: new Uint8Array(body), signal: AbortSignal.timeout(10000) })).status;
let sender: Sender = httpSender;
/** Tests swap the network call for a recorder. */
export const setPushSender = (s: Sender | null) => { sender = s || httpSender; };

let vapidCache: Vapid | null = null;
export async function vapidKeys(db: pg.Pool) {
  if (vapidCache) return vapidCache;
  let r = (await db.query('select public_key, private_jwk from push_vapid where id = 1')).rows[0];
  if (!r) {
    const v = makeVapid();
    await db.query('insert into push_vapid (id, public_key, private_jwk) values (1, $1, $2) on conflict (id) do nothing', [v.publicKey, v.privateJwk]);
    r = (await db.query('select public_key, private_jwk from push_vapid where id = 1')).rows[0];
  }
  return (vapidCache = { publicKey: r.public_key, privateJwk: r.private_jwk });
}

/** Sends to every device of these users (in this company). Gone subscriptions (404/410) are removed; others are dropped after 5 failures. */
export async function pushTo(db: pg.Pool, userIds: (string | null | undefined)[], company: string | null, msg: PushMsg) {
  const ids = [...new Set(userIds.filter(Boolean))] as string[]; if (!ids.length) return 0;
  const subs = (await db.query(`select id, endpoint, p256dh, auth from push_subscription where user_id = any($1::uuid[]) and ($2::uuid is null or company_id is null or company_id = $2)`, [ids, company])).rows;
  if (!subs.length) return 0;
  const v = await vapidKeys(db); let sent = 0;
  const payload = Buffer.from(JSON.stringify({ title: msg.title.slice(0, 80), body: msg.body.slice(0, 200), url: msg.url || '/#/m', tag: msg.tag }));
  for (const s of subs) {
    try {
      if (!pushHostOk(s.endpoint)) { await db.query('delete from push_subscription where id = $1', [s.id]); continue; }
      const body = encryptPush(payload, unb64u(s.p256dh), unb64u(s.auth));
      const code = await sender(s.endpoint, { 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'normal', authorization: vapidHeader(v, s.endpoint), ...(msg.tag ? { topic: msg.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) } : {}) }, body);
      if (code === 404 || code === 410) await db.query('delete from push_subscription where id = $1', [s.id]);
      else if (code >= 200 && code < 300) { sent++; await db.query('update push_subscription set last_ok = now(), fails = 0 where id = $1', [s.id]); }
      else { await db.query('update push_subscription set fails = fails + 1 where id = $1', [s.id]); await db.query('delete from push_subscription where id = $1 and fails >= 5', [s.id]); }
    } catch { await db.query('update push_subscription set fails = fails + 1 where id = $1', [s.id]).catch(() => {}); }
  }
  return sent;
}

const ddmm = (d: string) => String(d || '').slice(0, 10).split('-').reverse().join('-');
const monthName = (m: string) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };

/** Who to tell after a request went through. Runs after the answer is sent; a failure here never touches the entry. */
async function notifyAfter(db: pg.Pool, req: any, started: Date, body: any) {
  const u = req.user; if (!u?.company_id) return; const c = u.company_id; const path: string = req.routeOptions?.url || ''; const p = req.params || {};
  const tell = (ids: (string | null)[], m: PushMsg) => pushTo(db, ids.filter(x => x && x !== u.id), c, m);
  // Leave asked for: the manager. Leave decided: the person.
  if (path === '/api/hr/leaves' && body?.id) {
    const r = (await db.query(`select e.name, m.user_id mgr, t.name type_name, to_char(r.from_date,'YYYY-MM-DD') f, to_char(r.to_date,'YYYY-MM-DD') t, r.days::float days from leave_request r join employee e on e.id = r.employee_id
      left join employee m on m.id = e.manager_id left join leave_type t on t.id = r.leave_type_id where r.id = $1 and r.company_id = $2`, [body.id, c])).rows[0];
    if (r) await tell([r.mgr], { title: 'Leave request', body: `${r.name}: ${r.type_name || 'leave'}, ${ddmm(r.f)}${r.t !== r.f ? ' to ' + ddmm(r.t) : ''} (${r.days} d)`, url: '/#/m/approve', tag: 'leave-' + body.id });
  }
  if (path === '/api/hr/leaves/:id/:action' && ['approve', 'reject'].includes(p.action)) {
    const r = (await db.query(`select e.user_id, to_char(r.from_date,'YYYY-MM-DD') f from leave_request r join employee e on e.id = r.employee_id where r.id = $1 and r.company_id = $2`, [p.id, c])).rows[0];
    if (r) await tell([r.user_id], { title: p.action === 'approve' ? 'Leave approved' : 'Leave not approved', body: `Your leave from ${ddmm(r.f)} was ${p.action === 'approve' ? 'approved' : 'rejected'} by ${u.name}.`, url: '/#/m/me', tag: 'leave-' + p.id });
  }
  // Claims: sent for approval -> the manager (or the owner and accountant when there is none); decided or paid -> the person.
  if (path === '/api/claims/:id/:action' && ['submit', 'approve', 'reject', 'pay'].includes(p.action)) {
    const x = (await db.query(`select x.number, x.title, x.total::float total, e.name, e.user_id emp, m.user_id mgr from expense_claim x join employee e on e.id = x.employee_id left join employee m on m.id = e.manager_id
      where x.id = $1 and x.company_id = $2`, [p.id, c])).rows[0];
    if (x && p.action === 'submit') {
      const to = x.mgr ? [x.mgr] : (await db.query(`select uc.user_id from user_company uc join role r on r.id = uc.role_id where uc.company_id = $1 and r.code in ('owner','accountant')`, [c])).rows.map((r: any) => r.user_id);
      await tell(to, { title: 'Expense claim to approve', body: `${x.name}: ${x.title} · ₹${x.total.toLocaleString('en-IN')}`, url: '/#/m/approve', tag: 'claim-' + p.id });
    } else if (x) await tell([x.emp], { title: `Claim ${x.number} ${p.action === 'approve' ? 'approved' : p.action === 'reject' ? 'not approved' : 'paid'}`, body: `${x.title} · ₹${x.total.toLocaleString('en-IN')}`, url: '/#/m/me', tag: 'claim-' + p.id });
  }
  // Payroll posted: each person with a login gets their payslip.
  if (path === '/api/payroll/runs/:id/post') {
    const rows = (await db.query(`select e.user_id, p.month from payslip s join payroll_run p on p.id = s.run_id join employee e on e.id = s.employee_id where s.run_id = $1 and s.company_id = $2 and e.user_id is not null`, [p.id, c])).rows;
    for (const r of rows) await tell([r.user_id], { title: 'Payslip ready', body: `Your payslip for ${monthName(r.month)} is ready.`, url: '/#/m/me', tag: 'slip-' + p.id });
  }
  // Entry decided: the person who made it.
  if (path === '/api/approvals/:id/decide') {
    const q = (await db.query(`select requested_by, status, doc_type, amount::float amount from approval_request where id = $1 and company_id = $2`, [p.id, c])).rows[0];
    if (q && q.status !== 'pending') await tell([q.requested_by], { title: q.status === 'approved' ? 'Entry approved' : 'Entry not approved', body: `Your ${String(q.doc_type).replace(/_/g, ' ')} of ₹${Number(q.amount).toLocaleString('en-IN')} was ${q.status}.`, url: '/#/m/home', tag: 'appr-' + p.id });
  }
  // Any entry that started an approval: the people who can approve it.
  const asked = (await db.query(`select q.id, q.doc_type, q.amount::float amount, r.approver_role from approval_request q join approval_rule r on r.id = q.rule_id
      where q.company_id = $1 and q.requested_by = $2 and q.status = 'pending' and q.requested_at >= $3`, [c, u.id, started]).catch(() => ({ rows: [] as any[] }))).rows;
  for (const q of asked) {
    const to = (await db.query(`select uc.user_id from user_company uc join role r on r.id = uc.role_id where uc.company_id = $1 and (r.code = $2 or r.code = 'owner')`, [c, q.approver_role])).rows.map((r: any) => r.user_id);
    await tell(to, { title: 'Entry to approve', body: `${u.name}: ${String(q.doc_type).replace(/_/g, ' ')} of ₹${Number(q.amount).toLocaleString('en-IN')}`, url: '/#/m/approve', tag: 'appr-' + q.id });
  }
}
/** Settles when the last notification job has finished (tests wait on it). */
let pending: Promise<unknown> = Promise.resolve();
export const pushIdle = async () => { await new Promise(r => setTimeout(r, 20)); await pending; };

export function registerPhone(app: FastifyInstance, db: pg.Pool) {
  /* ----- offline queue: the same key twice saves once ----- */
  app.addHook('preHandler', async (req: any, reply) => {
    req.nmStarted = new Date(Date.now() - 1000);
    const key = req.headers['x-numera-key'];
    if (!key || !req.user || req.method === 'GET' || !String(req.routeOptions?.url || '').startsWith('/api/')) return;
    const k = String(key);
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(k)) return reply.code(400).send({ error: 'Bad entry key' });
    const ins = (await db.query(`insert into client_request (user_id, key, method, url) values ($1,$2,$3,$4) on conflict do nothing returning key`, [req.user.id, k, req.method, req.url])).rows[0];
    if (ins) { req.nmKey = k; if (Math.random() < 0.02) db.query(`delete from client_request where created_at < now() - interval '30 days'`).catch(() => {}); return; }
    const old = (await db.query('select method, url, status, response from client_request where user_id = $1 and key = $2', [req.user.id, k])).rows[0];
    if (old.method !== req.method || old.url !== req.url) return reply.code(409).send({ error: 'This entry key was used for something else' });
    if (old.status == null) return reply.code(409).send({ error: 'This entry is still being saved. Try again in a moment.', busy: true });
    reply.header('x-numera-replay', '1').header('content-type', 'application/json; charset=utf-8');
    return reply.code(old.status).send(old.response);
  });
  app.addHook('onSend', async (req: any, reply, payload) => {
    if (!req.nmKey) return payload;
    const code = reply.statusCode;
    // BUG-38: only a saved entry keeps its answer. A refusal (4xx) or a server fault (5xx) saved nothing, so the key is let go and the
    // same entry can be sent again once the cause is put right (books unlocked, party added).
    if (code >= 400) await db.query('delete from client_request where user_id = $1 and key = $2', [req.user.id, req.nmKey]);
    else await db.query('update client_request set status = $3, response = $4 where user_id = $1 and key = $2', [req.user.id, req.nmKey, code, typeof payload === 'string' ? payload : payload == null ? '' : String(payload)]);
    return payload;
  });

  /* ----- push ----- */
  app.addHook('onResponse', async (req: any, reply) => {
    if (req.method === 'GET' || reply.statusCode >= 300 || !req.user || !String(req.routeOptions?.url || '').startsWith('/api/') || reply.getHeader('x-numera-replay')) return;
    const body = req.nmBody;
    pending = pending.then(() => notifyAfter(db, req, req.nmStarted || new Date(), body)).catch(e => req.log?.warn?.(e));
  });
  // Keep the saved id of what was just made (the leave request's id): onResponse has no payload.
  app.addHook('onSend', async (req: any, _reply, payload) => {
    if (req.method === 'POST' && req.routeOptions?.url === '/api/hr/leaves' && typeof payload === 'string') { try { req.nmBody = JSON.parse(payload); } catch { /* not JSON */ } }
    return payload;
  });

  app.get('/api/push/key', h(async () => ({ key: (await vapidKeys(db)).publicKey })));
  app.get('/api/push/status', h(async (req) => {
    const n = (await db.query('select count(*)::int n from push_subscription where user_id = $1', [req.user.id])).rows[0].n;
    return { devices: n };
  }));
  app.post('/api/push/subscribe', h(async (req) => {
    const b = req.body || {}; const endpoint = str(b.endpoint, 1000); const keys = b.keys || {};
    if (!pushHostOk(endpoint)) throw new Bad('This browser\'s push address is not one Numera knows');
    const p256 = str(keys.p256dh, 200), auth = str(keys.auth, 100);
    if (unb64u(p256).length !== 65 || unb64u(auth).length !== 16) throw new Bad('The browser sent incomplete push keys');
    let company: string | null = null; try { company = companyOf(req); } catch { /* no company chosen yet */ }
    await db.query(`insert into push_subscription (user_id, company_id, endpoint, p256dh, auth, device) values ($1,$2,$3,$4,$5,$6)
      on conflict (endpoint) do update set user_id = $1, company_id = $2, p256dh = $4, auth = $5, device = $6, fails = 0`, [req.user.id, company, endpoint, p256, auth, str(b.device, 80) || null]);
    return { ok: true };
  }));
  app.post('/api/push/unsubscribe', h(async (req) => {
    const endpoint = str(req.body?.endpoint, 1000);
    await db.query('delete from push_subscription where user_id = $1 and ($2 = \'\' or endpoint = $2)', [req.user.id, endpoint]);
    return { ok: true };
  }));
  app.post('/api/push/test', h(async (req) => {
    let company: string | null = null; try { company = companyOf(req); } catch { /* none */ }
    const n = await pushTo(db, [req.user.id], company, { title: 'Numera', body: 'Notifications are on. You will hear from Numera when something needs you.', url: '/#/m', tag: 'test' });
    if (!n) throw new Bad('No device took the test message. Turn notifications off and on again.', 409);
    return { sent: n };
  }));
}
