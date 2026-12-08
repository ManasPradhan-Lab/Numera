// Company backup and restore. A backup is every row that belongs to one company (tables with company_id, and their
// child tables reached through foreign keys), as gzip JSON. Restore never overwrites: it creates a copy of the company
// with fresh ids, in the same account, so the original stays as it was.
import type pg from 'pg';
import { gzipSync, gunzipSync } from 'node:zlib';
import { randomUUID, randomBytes } from 'node:crypto';

type Db = pg.Pool | pg.PoolClient;
type TableInfo = { name: string; scope: string; params: 'c'; cols: string[]; skip: string[]; self: string[]; json: string[] };
export const FORMAT = 'numera-company-backup';
export const VERSION = 1;
/** Rows that are not the company's data: sessions, and the backups themselves. Also the owner's consent to share figures in peer
 *  benchmarks (BUG-28): a restored copy or a split-off company starts without it, so it never joins the pool unasked or twice. */
const EXCLUDE = new Set(['app_session', 'audit_seal', 'company_backup', 'sync_key', 'sync_snapshot', 'ai_usage', 'benchmark_consent', 'vendor_session', 'console_log', 'push_subscription', 'cp_session', 'wa_otp']);   // console_log: the Console's own record (CON-08)
/** Inserted last: the lock date would otherwise refuse the vouchers it locks. */
const LAST = ['company_setting'];

let cache: { tables: TableInfo[] } | null = null;

/** Works out which tables hold company data and the order to put them back in (parents before children). */
export async function companyTables(db: Db): Promise<TableInfo[]> {
  if (cache) return cache.tables;
  const cols = (await db.query(`select table_name t, column_name c, udt_name u, (is_generated = 'ALWAYS' or identity_generation = 'ALWAYS') gen from information_schema.columns
    where table_schema = 'public' order by table_name, ordinal_position`)).rows;
  const colsOf = new Map<string, { c: string; gen: boolean; u: string }[]>();
  for (const r of cols) { if (!colsOf.has(r.t)) colsOf.set(r.t, []); colsOf.get(r.t)!.push({ c: r.c, gen: r.gen, u: r.u }); }
  const base = (await db.query(`select table_name t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`)).rows.map((r: any) => r.t as string);
  const fks = (await db.query(`select conrelid::regclass::text child, confrelid::regclass::text parent, condeferrable def,
      (select array_agg(a.attname::text order by k.n) from unnest(conkey) with ordinality k(attnum, n) join pg_attribute a on a.attrelid = conrelid and a.attnum = k.attnum) ccols,
      (select array_agg(a.attname::text order by k.n) from unnest(confkey) with ordinality k(attnum, n) join pg_attribute a on a.attrelid = confrelid and a.attnum = k.attnum) pcols
    from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace`)).rows as { child: string; parent: string; def: boolean; ccols: string[]; pcols: string[] }[];

  const scope = new Map<string, string>();   // table -> SQL condition on alias t, using $1 = company id
  for (const t of base) if (!EXCLUDE.has(t) && colsOf.get(t)?.some(x => x.c === 'company_id')) scope.set(t, 't.company_id = $1');
  // Child tables without company_id: reached through a single-column foreign key to a table already in scope.
  for (let pass = 0; pass < 5; pass++) for (const f of fks) {
    if (scope.has(f.child) || EXCLUDE.has(f.child) || f.child === 'company' || !scope.has(f.parent) || f.ccols.length !== 1) continue;
    if (colsOf.get(f.child)?.some(x => x.c === 'company_id')) continue;
    scope.set(f.child, `t.${f.ccols[0]} in (select p.${f.pcols[0]} from ${f.parent} p where ${scope.get(f.parent)!.replaceAll('t.', 'p.')})`);
  }
  // Order: tables whose non-deferrable foreign keys point to other company tables come after them.
  const names = [...scope.keys()].filter(t => !LAST.includes(t));
  const deps = new Map(names.map(t => [t, new Set(fks.filter(f => f.child === t && f.parent !== t && !f.def && names.includes(f.parent)).map(f => f.parent))]));
  const order: string[] = [];
  while (order.length < names.length) {
    const ready = names.filter(t => !order.includes(t) && [...deps.get(t)!].every(p => order.includes(p)));
    if (!ready.length) throw new Error('Tables refer to each other in a loop: ' + names.filter(t => !order.includes(t)).join(', '));
    order.push(...ready.sort());
  }
  for (const t of LAST) if (scope.has(t)) order.push(t);
  const tables = order.map(t => ({ name: t, scope: scope.get(t)!, params: 'c' as const, cols: colsOf.get(t)!.filter(x => !x.gen).map(x => x.c), skip: colsOf.get(t)!.filter(x => x.gen).map(x => x.c),
    self: fks.filter(f => f.child === t && f.parent === t && f.ccols.length === 1 && !f.def).map(f => f.ccols[0]), json: colsOf.get(t)!.filter(x => x.u === 'json' || x.u === 'jsonb').map(x => x.c) }));
  cache = { tables };
  return tables;
}

/** All of one company's data as a gzip JSON buffer, with a summary. */
export async function makeBackup(db: Db, companyId: string) {
  const co = (await db.query('select * from company where id = $1', [companyId])).rows[0];
  if (!co) throw new Error('No such company');
  const data: Record<string, any[]> = {}; let rows = 0;
  for (const t of await companyTables(db)) {
    const r = (await db.query(`select ${t.cols.map(c => `t.${c}`).join(', ')} from ${t.name} t where ${t.scope}`, [companyId])).rows;
    // BUG-87: files (bytea) are kept as base64; JSON.stringify of a Buffer gave {type, data:[...]} which came back as text.
    for (const row of r) for (const k of Object.keys(row)) if (Buffer.isBuffer(row[k])) row[k] = { $bytea: row[k].toString('base64') };
    if (r.length) { data[t.name] = r; rows += r.length; }
  }
  const mig = (await db.query('select max(name) m from schema_migrations').catch(() => ({ rows: [{ m: null }] }))).rows[0].m;
  // The account's users (id, email, name only) so a copy can be put back in another account (EDN-05 restore on a new computer).
  const users = (await db.query('select id, email, name from app_user where tenant_id = $1', [co.tenant_id])).rows;
  const doc = { format: FORMAT, version: VERSION, schema: mig, made_at: new Date().toISOString(), tenant_id: co.tenant_id, company: co, users, rows, data };
  const buf = gzipSync(Buffer.from(JSON.stringify(doc)), { level: 6 });
  return { buf, rows, company: co.name };
}

export function readBackup(buf: Buffer) {
  let doc: any;
  try { doc = JSON.parse(gunzipSync(buf).toString('utf8')); } catch { throw new Error('This is not a Numera backup file'); }
  if (doc?.format !== FORMAT || !doc.company || !doc.data) throw new Error('This is not a Numera backup file');
  if (doc.version > VERSION) throw new Error('This backup was made by a newer Numera; update first');
  return doc;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** Puts a backup back as a new company in the same account. Every id is replaced, so it sits beside the original. */
/** A file column in a backup: base64 (now) or the {type:'Buffer', data:[...]} of older backups. */
const fileValue = (v: any) => v && typeof v === 'object' && !Array.isArray(v) ? (typeof v.$bytea === 'string' ? Buffer.from(v.$bytea, 'base64') : v.type === 'Buffer' && Array.isArray(v.data) ? Buffer.from(v.data) : v) : v;
export async function restoreAsCopy(cl: pg.PoolClient, doc: any, tenantId: string, name: string, userId: string, o: { otherAccount?: boolean } = {}) {
  if (doc.tenant_id !== tenantId && !o.otherAccount) throw new Error('This backup is from another Numera account');
  if (doc.tenant_id !== tenantId && !Array.isArray(doc.users)) throw new Error('This backup is too old to be put back in another account');
  const tables = await companyTables(cl);
  // Every id of a row in the backup gets a new id; ids of users and reference data stay as they are.
  const map = new Map<string, string>([[doc.company.id, randomUUID()]]);
  // From another account: that account becomes this one, and its users become the person restoring.
  if (doc.tenant_id !== tenantId) { map.set(doc.tenant_id, tenantId); for (const u of doc.users) map.set(u.id, userId); }
  for (const rows of Object.values(doc.data) as any[][]) for (const r of rows) if (typeof r.id === 'string' && /^[0-9a-f-]{36}$/.test(r.id)) map.set(r.id, randomUUID());
  const swap = (v: any) => JSON.parse(JSON.stringify(v).replace(UUID, m => map.get(m) ?? m));
  const users = new Set((await cl.query('select id from app_user where tenant_id = $1', [tenantId])).rows.map((r: any) => r.id));
  // BUG-101: every column unique on its own (links, keys, tokens: token_hash, hook_key, page_key, unsub_token, ...) gets a
  // fresh dead value in the copy, found from the database so new modules are covered without a list here.
  const uniq = new Map<string, string[]>();
  for (const r of (await cl.query(`select t.relname tbl, a.attname col from pg_index i join pg_class t on t.oid = i.indrelid join pg_namespace n on n.oid = t.relnamespace
      join pg_attribute a on a.attrelid = t.oid and a.attnum = i.indkey[0] where n.nspname = current_schema() and i.indnatts = 1 and i.indisunique and not i.indisprimary
      and a.atttypid in ('text'::regtype, 'varchar'::regtype)`)).rows) uniq.set(r.tbl, [...(uniq.get(r.tbl) ?? []), r.col]);
  const co = swap(doc.company); co.name = name;
  const cCols = Object.keys(co).filter(k => k !== 'created_at');
  await cl.query(`insert into company (${cCols.join(',')}) values (${cCols.map((_, i) => '$' + (i + 1)).join(',')})`, cCols.map(k => co[k]));
  let n = 0;
  for (const t of tables) {
    let rows: any[] = doc.data[t.name]; if (!rows?.length) continue;
    rows = swap(rows);
    // BUG-79: links, invitations and keys are unique and point at the original company. In the copy they get a dead
    // random hash (no old link, key or invitation opens the copy), supplier logins lose their password, API keys are revoked.
    rows = rows.map(r => { const x = { ...r };
      for (const k of new Set(['token_hash', 'invite_hash', 'intake_hash', ...(uniq.get(t.name) ?? [])])) if (x[k] != null) x[k] = randomBytes(32).toString('hex');
      if (t.name === 'cp_login') Object.assign(x, { password_hash: null, invite_hash: null, invite_expires: null, failed: 0, locked_until: null });
      if (t.name === 'vendor_login') Object.assign(x, { password_hash: null, invite_hash: null, invite_expires: null, failed: 0, locked_until: null });
      if (t.name === 'api_key' && !x.revoked_at) x.revoked_at = new Date().toISOString();
      return x; });
    if (t.name === 'user_company') rows = rows.filter((r, i, a) => users.has(r.user_id) && a.findIndex(x => x.user_id === r.user_id && x.company_id === r.company_id) === i);
    // A table that refers to itself (groups under groups): parents first.
    for (const sc of t.self) {
      const ids = new Set(rows.map(r => r.id)); const done = new Set<string>(); const out: any[] = [];
      while (out.length < rows.length) { const before = out.length;
        for (const r of rows) if (!done.has(r.id) && (!r[sc] || !ids.has(r[sc]) || done.has(r[sc]))) { out.push(r); done.add(r.id); }
        if (out.length === before) throw new Error(`Rows of ${t.name} refer to each other in a loop`); }
      rows = out;
    }
    const cols = t.cols.filter(c => c in rows[0]);
    for (let i = 0; i < rows.length; i += 200) {
      const part = rows.slice(i, i + 200); const vals: any[] = [];
      const ph = part.map(r => '(' + cols.map(c => { const v = fileValue(r[c]); vals.push(v != null && t.json.includes(c) ? JSON.stringify(v) : v); return '$' + vals.length; }).join(',') + ')').join(',');
      await cl.query(`insert into ${t.name} (${cols.join(',')}) values ${ph}`, vals);
    }
    n += rows.length;
  }
  return { companyId: map.get(doc.company.id)!, rows: n };
}
