// PLT-12 Backup and restore. Daily automatic backups of each company (the last few kept), backups on demand,
// download of any backup, and restore as a copy of the company: a restore never overwrites the books in use.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, str, audit } from './common.ts';
import { setting } from './settings.ts';
import { makeBackup, readBackup, restoreAsCopy } from '../lib/backup.ts';

const owner = (req: any) => { if (!['owner', 'admin'].includes(req.user?.role || '')) throw new Bad('Only the owner can make or restore backups', 403); };
const stamp = () => new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' }).replaceAll('/', '-');

export async function backupCompany(db: pg.Pool, c: string, kind: 'auto' | 'manual' | 'before_restore', userId: string | null) {
  const b = await makeBackup(db, c);
  const r = (await db.query(`insert into company_backup (company_id, kind, rows, bytes, data, created_by) values ($1,$2,$3,$4,$5,$6) returning id, created_at`,
    [c, kind, b.rows, b.buf.length, b.buf, userId])).rows[0];
  if (kind === 'auto') {
    const keep = Math.max(1, Math.min(60, Number(await setting(db, c, 'sys.backup_keep')) || 7));
    await db.query(`delete from company_backup where company_id = $1 and kind = 'auto' and id not in (select id from company_backup where company_id = $1 and kind = 'auto' order by created_at desc limit $2)`, [c, keep]);
  }
  return { id: r.id, created_at: r.created_at, rows: b.rows, bytes: b.buf.length };
}

/** One automatic backup a day for each company that has none in the last 20 hours. */
export async function runDailyBackups(db: pg.Pool, only: string | null = null) {
  const due = (await db.query(`select c.id from company c where ($1::uuid is null or c.id = $1) and not exists (select 1 from company_backup b where b.company_id = c.id and b.kind = 'auto' and b.created_at > now() - interval '20 hours')`, [only])).rows;
  const out: string[] = [];
  for (const d of due) { try { await backupCompany(db, d.id, 'auto', null); out.push(d.id); } catch { /* one company failing does not stop the rest */ } }
  return out;
}

export function registerBackups(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  app.get('/api/backups', h(async (req) => {
    const c = companyOf(req);
    return (await db.query(`select b.id, b.kind, b.rows, b.bytes, b.created_at, u.name by from company_backup b left join app_user u on u.id = b.created_by
      where b.company_id = $1 order by b.created_at desc`, [c])).rows;
  }));

  app.post('/api/backups', h(async (req) => {
    owner(req); const c = companyOf(req);
    const r = await backupCompany(db, c, 'manual', req.user.id);
    await audit(db, req, 'company_backup', r.id, 'insert', null, { rows: r.rows, bytes: r.bytes });
    return r;
  }));

  app.get('/api/backups/:id/download', h(async (req, reply) => {
    owner(req); const c = companyOf(req);
    const b = (await db.query(`select b.data, b.created_at, co.name from company_backup b join company co on co.id = b.company_id where b.id = $1 and b.company_id = $2`, [req.params.id, c])).rows[0];
    if (!b) throw new Bad('No such backup', 404);
    const when = new Date(b.created_at).toISOString().slice(0, 16).replace(/[-:T]/g, '');
    const file = `${b.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${when}.numera-backup`;
    reply.header('content-type', 'application/gzip').header('content-disposition', `attachment; filename="${file}"`);
    return reply.send(b.data);
  }));

  app.delete('/api/backups/:id', h(async (req) => {
    owner(req); const c = companyOf(req);
    const r = await db.query(`delete from company_backup where id = $1 and company_id = $2 and kind <> 'auto' returning id`, [req.params.id, c]);
    if (!r.rowCount) throw new Bad('Automatic backups are removed on their own; this one cannot be removed', 409);
    return { ok: true };
  }));

  /** Restore a kept backup, or an uploaded backup file, as a new company beside the current one. */
  app.post('/api/backups/restore', { bodyLimit: 60 * 1024 * 1024 }, h(async (req) => {
    owner(req); const c = companyOf(req); const b = req.body || {};
    let buf: Buffer;
    if (b.backup_id) {
      const row = (await db.query('select data from company_backup where id = $1 and company_id = $2', [b.backup_id, c])).rows[0];
      if (!row) throw new Bad('No such backup', 404); buf = row.data;
    } else if (typeof b.content === 'string' && b.content) buf = Buffer.from(b.content, 'base64');
    else throw new Bad('Choose a backup or a backup file');
    let doc: any; try { doc = readBackup(buf); } catch (e: any) { throw new Bad(e.message); }
    const name = str(b.name, 120) || `${doc.company.name} (restored ${stamp()})`;
    if ((await db.query('select 1 from company where tenant_id = $1 and lower(name) = lower($2)', [req.user.tenant_id, name])).rowCount) throw new Bad(`A company called ${name} is already there; give another name`, 409);
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const r = await restoreAsCopy(cl, doc, req.user.tenant_id, name, req.user.id);
      // The person restoring always gets access to the copy, as owner.
      await cl.query(`insert into user_company (user_id, company_id, role_id) select $1, $2, id from role where tenant_id is null and code = 'owner' on conflict do nothing`, [req.user.id, r.companyId]);
      await cl.query('commit');
      await audit(db, req, 'company', r.companyId, 'insert', null, { restored_from: doc.company.id, made_at: doc.made_at, rows: r.rows });
      return { company_id: r.companyId, name, rows: r.rows, made_at: doc.made_at };
    } catch (e: any) { await cl.query('rollback').catch(() => {}); throw e instanceof Bad ? e : new Bad('The backup could not be restored: ' + e.message, 422); }
    finally { cl.release(); }
  }));

  if (opts.scheduler) {
    const tick = () => runDailyBackups(db).then(x => x.length && app.log.info({ backups: x.length }, 'daily backups made')).catch(e => app.log.error(e));
    setTimeout(tick, 60_000).unref(); setInterval(tick, 3600_000).unref();
  }
}
