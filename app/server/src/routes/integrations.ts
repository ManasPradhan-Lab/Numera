// PLT-08 Open API and integrations (screen API1): API keys for other apps (shop sites, banks, Excel, Zapier-style tools),
// outgoing webhooks for business events, signed with HMAC-SHA256, retried with back-off; and the API reference.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { Bad, companyOf, audit, h, str, WEBHOOK_EVENTS } from './common.ts';

const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const owner = (req: any) => { if (req.user?.role !== 'owner') throw new Bad('Only the owner can manage API keys and webhooks', 403); };

/** Private, loopback and link-local addresses are refused, so a webhook cannot reach inside the office or the server. */
export function privateIp(ip: string): boolean {
  if (isIP(ip) === 6) { const x = ip.toLowerCase(); return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80') || (x.startsWith('::ffff:') && privateIp(x.slice(7))); }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
let allowPrivate = process.env.NUMERA_WEBHOOK_ALLOW_PRIVATE === '1';
export const setWebhookPrivateForTests = (v: boolean) => { allowPrivate = v; };
async function checkUrl(u: string) {
  let url: URL; try { url = new URL(u); } catch { throw new Bad('Give the full address, like https://example.com/numera-hook'); }
  if (url.protocol !== 'https:' && !(allowPrivate && url.protocol === 'http:')) throw new Bad('Webhook address must start with https://');
  if (url.username || url.password) throw new Bad('Put no user name or password in the address; use the signing secret');
  const host = url.hostname.replace(/^\[|\]$/g, ''); const ips = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map(a => a.address);
  if (!ips.length) throw new Bad(`${url.hostname} could not be found`);
  if (!allowPrivate && ips.some(privateIp)) throw new Bad('Webhook address points inside a private network; it must be a public address');
  return url.toString();
}

/** Send what is due. Each delivery is tried up to 6 times: after 1, 5, 30 minutes, 2 and 12 hours. */
export async function sendWebhooks(db: pg.Pool, limit = 50) {
  const due = (await db.query(`select d.id, d.event, d.payload, d.attempts, w.url, w.secret from webhook_delivery d join webhook w on w.id = d.webhook_id
    where d.status = 'pending' and d.next_at <= now() and w.active order by d.created_at limit $1`, [limit])).rows;
  const WAIT = [1, 5, 30, 120, 720];
  for (const d of due) {
    const body = JSON.stringify(d.payload); const ts = Math.floor(Date.now() / 1000);
    const sig = createHmac('sha256', d.secret).update(`${ts}.${body}`).digest('hex');
    let code: number | null = null, err: string | null = null;
    try {
      await checkUrl(d.url);
      const r = await fetch(d.url, { method: 'POST', body, redirect: 'manual', signal: AbortSignal.timeout(10000),
        headers: { 'content-type': 'application/json', 'user-agent': 'Numera-Webhooks/1', 'x-numera-event': d.event, 'x-numera-delivery': d.id, 'x-numera-signature': `t=${ts},v1=${sig}` } });
      code = r.status; if (r.status < 200 || r.status >= 300) err = `HTTP ${r.status}`;
    } catch (e: any) { err = String(e.message || e).slice(0, 300); }
    const n = d.attempts + 1;
    if (!err) await db.query(`update webhook_delivery set status = 'sent', attempts = $2, http_status = $3, error = null, sent_at = now() where id = $1`, [d.id, n, code]);
    else await db.query(`update webhook_delivery set status = $2, attempts = $3, http_status = $4, error = $5, next_at = now() + make_interval(mins => $6) where id = $1`,
      [d.id, n > WAIT.length ? 'failed' : 'pending', n, code, err, WAIT[Math.min(n, WAIT.length) - 1]]);
  }
  return due.length;
}

export const API_DOCS = [
  ['GET', '/api/ledgers', 'Ledgers with group, GSTIN and balance'], ['POST', '/api/ledgers', 'Add a customer or supplier: {name, group_id, gstin, state_code, contact}'],
  ['GET', '/api/items', 'Items with HSN, unit and rates'], ['POST', '/api/items', 'Add an item'],
  ['GET', '/api/invoices?kind=sales', 'Sales invoices (kind=purchase for bills)'], ['GET', '/api/invoices/{id}', 'One invoice with lines and HSN summary'],
  ['POST', '/api/invoices', 'Raise a sales invoice or enter a bill: {kind, date, party_id, lines:[{item_id, qty, rate}]}'],
  ['POST', '/api/orders', 'Sales or purchase order: {kind, date, party_id, lines}'], ['POST', '/api/vouchers', 'Receipt, payment, journal: {type, date, lines:[{ledger_id, dr|cr}]}'],
  ['GET', '/api/vouchers?from&to', 'Vouchers in a period'], ['GET', '/api/stock/summary?to', 'Stock in hand and value'],
  ['GET', '/api/reports/trial-balance?from&to', 'Trial balance'], ['GET', '/api/reports/outstanding?side=receivable', 'Bills due from customers'],
  ['POST', '/api/reports/builder/run', 'Any report built on RB01: {source, columns, filters, group_by}'],
];

export function registerIntegrations(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  if (opts.scheduler) {
    const t = setInterval(() => { sendWebhooks(db).catch(() => {}); }, 30000); app.addHook('onClose', async () => clearInterval(t));
    app.addHook('onResponse', async (req) => { if (req.method !== 'GET' && req.url.startsWith('/api/')) setImmediate(() => { sendWebhooks(db).catch(() => {}); }); });
  }

  app.get('/api/integrations', h(async (req) => {
    owner(req); const c = companyOf(req);
    const keys = (await db.query(`select k.id, k.name, k.prefix, k.scope, u.name user_name, to_char(k.created_at,'YYYY-MM-DD') created, to_char(k.last_used_at,'YYYY-MM-DD HH24:MI') last_used, k.revoked_at is not null revoked
      from api_key k join app_user u on u.id = k.user_id where k.company_id = $1 order by k.revoked_at nulls first, k.created_at desc`, [c])).rows;
    const hooks = (await db.query(`select w.id, w.url, w.events, w.active, to_char(w.created_at,'YYYY-MM-DD') created,
        (select count(*)::int from webhook_delivery d where d.webhook_id = w.id and d.status = 'sent') sent,
        (select count(*)::int from webhook_delivery d where d.webhook_id = w.id and d.status = 'failed') failed,
        (select count(*)::int from webhook_delivery d where d.webhook_id = w.id and d.status = 'pending') pending
      from webhook w where w.company_id = $1 order by w.created_at`, [c])).rows;
    const deliveries = (await db.query(`select d.id, w.url, d.event, d.status, d.attempts, d.http_status, d.error, to_char(d.created_at,'YYYY-MM-DD HH24:MI') created
      from webhook_delivery d join webhook w on w.id = d.webhook_id where w.company_id = $1 order by d.created_at desc limit 30`, [c])).rows;
    return { keys, hooks, deliveries, events: WEBHOOK_EVENTS, docs: API_DOCS };
  }));
  app.post('/api/integrations/keys', h(async (req) => {
    owner(req); const c = companyOf(req); const name = str(req.body?.name, 60); if (!name) throw new Bad('Name the key after the app that will use it');
    const scope = req.body?.scope === 'write' ? 'write' : 'read'; const token = 'nmk_' + randomBytes(24).toString('base64url');
    const id = (await db.query(`insert into api_key (company_id, user_id, name, prefix, token_hash, scope) values ($1,$2,$3,$4,$5,$6) returning id`, [c, req.user.id, name, token.slice(0, 10), sha(token), scope])).rows[0].id;
    await audit(db, req, 'api_key', id, 'insert', null, { name, scope }); return { id, token, note: 'Copy it now: it is shown only once.' };
  }));
  app.post('/api/integrations/keys/:id/revoke', h(async (req) => {
    owner(req); const r = await db.query(`update api_key set revoked_at = now() where id = $1 and company_id = $2 and revoked_at is null returning id`, [req.params.id, companyOf(req)]);
    if (!r.rowCount) throw new Bad('No such key', 404); await audit(db, req, 'api_key', req.params.id, 'delete', null, null); return { ok: true };
  }));
  app.post('/api/integrations/webhooks', h(async (req) => {
    owner(req); const c = companyOf(req); const url = await checkUrl(str(req.body?.url, 500));
    const events = (Array.isArray(req.body?.events) ? req.body.events : []).filter((e: string) => WEBHOOK_EVENTS[e]); if (!events.length) throw new Bad('Choose at least one event');
    const secret = 'whsec_' + randomBytes(24).toString('base64url');
    const id = (await db.query(`insert into webhook (company_id, url, events, secret, created_by) values ($1,$2,$3,$4,$5) returning id`, [c, url, events, secret, req.user.id])).rows[0].id;
    await audit(db, req, 'webhook', id, 'insert', null, { url, events }); return { id, secret, note: 'Use the secret to check the X-Numera-Signature header. It is shown only once.' };
  }));
  app.post('/api/integrations/webhooks/:id/:action', h(async (req) => {
    owner(req); const c = companyOf(req); const w = (await db.query('select * from webhook where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!w) throw new Bad('No such webhook', 404);
    const a = req.params.action;
    if (a === 'test') { await db.query(`insert into webhook_delivery (webhook_id, event, payload) values ($1, 'test', jsonb_build_object('event','test','company_id',$2::text,'at',now()))`, [w.id, c]); await sendWebhooks(db); }
    else if (a === 'pause' || a === 'resume') await db.query('update webhook set active = $2 where id = $1', [w.id, a === 'resume']);
    else if (a === 'delete') await db.query('delete from webhook where id = $1', [w.id]);
    else if (a === 'retry') { await db.query(`update webhook_delivery set status = 'pending', next_at = now(), attempts = 0 where webhook_id = $1 and status = 'failed'`, [w.id]); await sendWebhooks(db); }
    else throw new Bad('Unknown action');
    await audit(db, req, 'webhook', w.id, a === 'delete' ? 'delete' : 'update', null, { action: a }); return { ok: true };
  }));
}
