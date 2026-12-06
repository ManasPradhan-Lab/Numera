// EDN-05 cloud side: sync keys for desktops, and the encrypted copies they upload. The desktop side is in desktop.ts.
// Uploads and downloads are signed with the sync key itself (Authorization: Bearer nsk_...), not a user session.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { createHash } from 'node:crypto';
import { Bad, companyOf, audit, h, str } from './common.ts';
import { newSyncKey, keyHash } from '../lib/synccrypt.ts';

export const SYNC_OPEN = ['/api/sync/ping', '/api/sync/upload', '/api/sync/latest'];
const KEEP = 10;
const MAX = 80 * 1024 * 1024;

export function registerSync(app: FastifyInstance, db: pg.Pool) {
  const owner = (req: any) => { if (req.user?.role !== 'owner') throw new Bad('Only the owner can manage desktop sync', 403); };
  const byKey = async (req: any) => {
    const m = /^Bearer\s+(nsk_[A-Za-z0-9_-]{20,})$/.exec(String(req.headers.authorization || ''));
    if (!m) throw new Bad('Sync key missing', 401);
    const k = (await db.query(`select k.id, k.company_id, k.label, c.name company from sync_key k join company c on c.id = k.company_id where k.token_hash = $1 and k.revoked_at is null`, [keyHash(m[1])])).rows[0];
    if (!k) throw new Bad('This sync key is not valid or was revoked', 401);
    await db.query('update sync_key set last_seen = now() where id = $1', [k.id]);
    return k;
  };

  app.get('/api/sync/keys', h(async (req) => { owner(req);
    return (await db.query(`select k.id, k.label, to_char(k.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') created, to_char(k.last_seen at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_seen,
        k.revoked_at is not null revoked, (select count(*)::int from sync_snapshot s where s.key_id = k.id) copies,
        (select to_char(max(s.uploaded_at) at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') from sync_snapshot s where s.key_id = k.id) last_copy
      from sync_key k where k.company_id = $1 order by k.created_at desc`, [companyOf(req)])).rows; }));
  app.post('/api/sync/keys', h(async (req) => {
    owner(req); const c = companyOf(req); const label = str(req.body?.label, 80) || 'Desktop';
    const key = newSyncKey();
    const r = (await db.query(`insert into sync_key (company_id, label, token_hash, created_by) values ($1,$2,$3,$4) returning id`, [c, label, keyHash(key), req.user.id])).rows[0];
    await audit(db, req, 'sync_key', r.id, 'insert', null, { label });
    return { id: r.id, label, key };   // shown once; only its hash is kept
  }));
  app.delete('/api/sync/keys/:id', h(async (req) => {
    owner(req); const r = await db.query(`update sync_key set revoked_at = now() where id = $1 and company_id = $2 and revoked_at is null`, [req.params.id, companyOf(req)]);
    if (!r.rowCount) throw new Bad('No such key', 404); await audit(db, req, 'sync_key', req.params.id, 'cancel', null, null); return { ok: true };
  }));
  app.get('/api/sync/copies', h(async (req) => { owner(req);
    return (await db.query(`select s.id, k.label, s.size, s.sha256, s.source_name, s.device, to_char(s.made_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') made, to_char(s.uploaded_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') uploaded
      from sync_snapshot s join sync_key k on k.id = s.key_id where s.company_id = $1 order by s.uploaded_at desc limit 100`, [companyOf(req)])).rows; }));

  // ---- used by the desktop, with the sync key ----
  app.get('/api/sync/ping', h(async (req) => { const k = await byKey(req); return { ok: true, label: k.label, company: k.company }; }));
  app.post('/api/sync/upload', { bodyLimit: MAX * 1.4 }, h(async (req) => {
    const k = await byKey(req); const b: any = req.body || {};
    const buf = Buffer.from(String(b.data || ''), 'base64'); if (!buf.length) throw new Bad('Nothing uploaded');
    if (buf.length > MAX) throw new Bad('The copy is larger than 80 MB', 413);
    const sha = createHash('sha256').update(buf).digest('hex'); if (b.sha256 && b.sha256 !== sha) throw new Bad('The copy was damaged on the way; try again', 422);
    const made = typeof b.made_at === 'string' && !Number.isNaN(Date.parse(b.made_at)) ? b.made_at : null;
    const r = (await db.query(`insert into sync_snapshot (key_id, company_id, size, sha256, data, source_name, device, made_at) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [k.id, k.company_id, buf.length, sha, buf, str(b.source_name, 120) || null, str(b.device, 80) || null, made])).rows[0];
    await db.query(`delete from sync_snapshot where key_id = $1 and id not in (select id from sync_snapshot where key_id = $1 order by uploaded_at desc limit ${KEEP})`, [k.id]);
    return { ok: true, id: r.id, size: buf.length, sha256: sha };
  }));
  app.get('/api/sync/latest', h(async (req) => {
    const k = await byKey(req);
    const s = (await db.query(`select data, sha256, source_name, device, made_at from sync_snapshot where key_id = $1 order by uploaded_at desc limit 1`, [k.id])).rows[0];
    if (!s) throw new Bad('No copy uploaded with this key yet', 404);
    return { data: s.data.toString('base64'), sha256: s.sha256, source_name: s.source_name, device: s.device, made_at: s.made_at };
  }));
}
