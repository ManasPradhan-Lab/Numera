// PLT-33 Audit trail report for the statutory auditor. Companies (Accounts) Rules 2014, rule 3(1): books kept in software
// must have an audit trail (edit log) of every change, with the date, that cannot be disabled; Companies (Audit and
// Auditors) Rules 2014, rule 11(g): the auditor reports whether it operated throughout the year for all relevant
// transactions, was not tampered with, and is kept as required (books for 8 years). This report gives the evidence:
// summary by record, action and person; changes to entries after they were saved (field by field); cancelled and deleted
// entries; entries made long after their date; changes to masters, settings and lock dates; the integrity check (each row's
// hash, and seals chaining them); entries without a log row; and one Excel workbook with all of it.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import ExcelJS from 'exceljs';
import { Bad, companyOf, h, str, todayIst } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
const SEE = ['owner', 'accountant', 'ca_reviewer'];
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const ENTRIES = ['voucher', 'trade_doc', 'stock_doc'];
const MASTERS = ['ledger', 'account_group', 'item', 'employee', 'salary_structure', 'gst_registration', 'cost_centre', 'godown', 'number_series', 'branch', 'company', 'company_setting',
  'fiscal_year', 'period', 'app_user', 'user_company', 'approval_rule', 'price_list', 'currency_rate', 'tds_section', 'voucher_template'];
const NAMES: Record<string, string> = { voucher: 'Vouchers and invoices', trade_doc: 'Orders, quotations, challans', stock_doc: 'Stock entries', ledger: 'Ledgers', account_group: 'Account groups', item: 'Items',
  employee: 'Employees', salary_structure: 'Salary structures', gst_registration: 'GST registrations', company: 'Company', company_setting: 'Company settings', period: 'Lock dates and periods',
  fiscal_year: 'Financial years', app_user: 'Users', user_company: 'User access', number_series: 'Number series', approval_rule: 'Approval rules' };
const ACTIONS: Record<string, string> = { insert: 'Created', update: 'Changed', delete: 'Deleted', cancel: 'Cancelled', post: 'Posted', regular: 'Made regular', lock: 'Lock date set', approve: 'Approved',
  close: 'Closed', login: 'Signed in', export: 'Exported', closing_stock: 'Closing stock', year_close: 'Year closed', password: 'Password changed' };
const NOISE = new Set(['updated_at', 'created_at', 'row_hash', 'search', 'tsv']);

/** Field-by-field differences between two saved versions (nested values and lines flattened as a.b[2].c). */
export function diff(before: any, after: any, path = '', out: { field: string; from: string; to: string }[] = []) {
  const show = (v: any) => v == null ? '' : typeof v === 'object' ? JSON.stringify(v).slice(0, 200) : String(v);
  if (out.length >= 60) return out;
  const isObj = (v: any) => v && typeof v === 'object';
  if (isObj(before) && isObj(after) && Array.isArray(before) === Array.isArray(after)) {
    const keys = Array.isArray(before) ? [...Array(Math.max(before.length, after.length)).keys()].map(String) : [...new Set([...Object.keys(before), ...Object.keys(after)])];
    for (const k of keys) { if (NOISE.has(k)) continue; diff(before[k as any], after[k as any], Array.isArray(before) ? `${path}[${Number(k) + 1}]` : path ? `${path}.${k}` : k, out); }
    return out;
  }
  if (JSON.stringify(before ?? null) !== JSON.stringify(after ?? null)) out.push({ field: path || '(value)', from: show(before), to: show(after) });
  return out;
}

/** Seal the company's new edit log rows: digest = sha256(previous digest || row hashes in order). */
export async function sealAudit(db: Db, c: string) {
  const last = (await db.query(`select upto_id, digest from audit_seal where company_id = $1 order by upto_id desc limit 1`, [c])).rows[0];
  const r = (await db.query(`select min(id) a, max(id) b, count(*)::int n, sha256(coalesce($2::bytea, ''::bytea) || coalesce(string_agg(row_hash, ''::bytea order by id), ''::bytea)) d
    from audit_log where company_id = $1 and id > $3`, [c, last?.digest ?? null, last?.upto_id ?? 0])).rows[0];
  if (!r.n) return null;
  await db.query(`insert into audit_seal (company_id, from_id, upto_id, rows, prev_digest, digest) values ($1,$2,$3,$4,$5,$6)`, [c, r.a, r.b, r.n, last?.digest ?? null, r.d]);
  return { upto: Number(r.b), rows: r.n };
}

/** Recompute every row hash and every seal of the company. */
export async function verifyAudit(db: Db, c: string) {
  const bad = (await db.query(`select a.id, to_char(a.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, a.entity, a.action from audit_log a where a.company_id = $1 and a.row_hash is distinct from audit_row_hash(a) order by a.id limit 50`, [c])).rows;
  const seals = (await db.query(`select id, from_id, upto_id, rows, prev_digest, digest, to_char(made_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') made from audit_seal where company_id = $1 order by upto_id`, [c])).rows;
  const broken: any[] = []; let prev: Buffer | null = null, upto = 0;
  for (const s of seals) {
    const r = (await db.query(`select count(*)::int n, sha256(coalesce($2::bytea, ''::bytea) || coalesce(string_agg(row_hash, ''::bytea order by id), ''::bytea)) d from audit_log where company_id = $1 and id > $3 and id <= $4`, [c, prev, upto, s.upto_id])).rows[0];
    const chained = (prev == null && s.prev_digest == null) || (prev != null && s.prev_digest != null && Buffer.compare(prev, s.prev_digest) === 0);
    if (r.n !== s.rows || Buffer.compare(r.d, s.digest) !== 0 || !chained) broken.push({ seal: Number(s.id), made: s.made, from_id: Number(s.from_id), upto_id: Number(s.upto_id), rows_then: s.rows, rows_now: r.n });
    prev = s.digest; upto = Number(s.upto_id);
  }
  const rows = (await db.query(`select count(*)::int n, count(*) filter (where id > $2)::int unsealed from audit_log where company_id = $1`, [c, upto])).rows[0];
  return { ok: !bad.length && !broken.length, rows: rows.n, sealed_upto: upto, unsealed: rows.unsealed, seals: seals.length, bad_rows: bad, broken_seals: broken, checked_at: new Date().toISOString() };
}

export function registerAuditReport(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  const must = (req: any) => { if (!SEE.includes(req.user.role)) throw new Bad('The audit trail report is for the owner, accountant and CA reviewer', 403); };
  const period = (q: any) => { const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : (() => { const [y, m] = to.split('-').map(Number); return `${m >= 4 ? y : y - 1}-04-01`; })();
    if (from > to) throw new Bad('The first date is after the last date'); return { from, to }; };
  const IN = `(a.at at time zone 'Asia/Kolkata')::date between $2 and $3`;

  const build = async (c: string, from: string, to: string, lateDays: number) => {
    const co = (await db.query(`select name, to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') since from company where id = $1`, [c])).rows[0];
    const first = (await db.query(`select to_char(min(at) at time zone 'Asia/Kolkata','YYYY-MM-DD') d from audit_log where company_id = $1`, [c])).rows[0].d;
    const byEntity = (await db.query(`select a.entity, a.action, count(*)::int n from audit_log a where a.company_id = $1 and ${IN} group by 1, 2 order by 1, 2`, [c, from, to])).rows;
    const byUser = (await db.query(`select coalesce(u.name, 'System') name, u.email, count(*)::int n, count(*) filter (where a.action in ('update','delete','cancel'))::int changes,
        to_char(min(a.at) at time zone 'Asia/Kolkata','YYYY-MM-DD') first, to_char(max(a.at) at time zone 'Asia/Kolkata','YYYY-MM-DD') last
      from audit_log a left join app_user u on u.id = a.user_id where a.company_id = $1 and ${IN} group by 1, 2 order by 3 desc`, [c, from, to])).rows;
    const days = (await db.query(`select count(distinct (a.at at time zone 'Asia/Kolkata')::date)::int n from audit_log a where a.company_id = $1 and ${IN}`, [c, from, to])).rows[0].n;
    // Entries of the period with no "created" row in the log (the trail did not record them).
    const missing = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vt.name type from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and (v.created_at at time zone 'Asia/Kolkata')::date between $2 and $3
        and not exists (select 1 from audit_log a where a.company_id = $1 and a.entity = 'voucher' and a.entity_id = v.id::text and a.action in ('insert','post')) order by v.date limit 200`, [c, from, to])).rows;
    // Changes to saved entries: what changed, field by field.
    const changes = (await db.query(`select a.id, to_char(a.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, a.entity, a.entity_id, a.action, a.before, a.after, coalesce(u.name, 'System') by,
        coalesce(v.number, t.number, s.number, a.after->>'number', a.before->>'number') number, to_char(coalesce(v.date, t.date, s.date),'YYYY-MM-DD') doc_date, coalesce(vt.name, t.kind, s.kind) doc_type
      from audit_log a left join app_user u on u.id = a.user_id
        left join voucher v on a.entity = 'voucher' and v.id::text = a.entity_id left join voucher_type vt on vt.id = v.voucher_type_id
        left join trade_doc t on a.entity = 'trade_doc' and t.id::text = a.entity_id left join stock_doc s on a.entity = 'stock_doc' and s.id::text = a.entity_id
      where a.company_id = $1 and ${IN} and a.entity = any($4) and a.action in ('update','delete','cancel','regular','post') order by a.at, a.id limit 2000`, [c, from, to, ENTRIES])).rows
      .map((r: any) => ({ id: Number(r.id), at: r.at, record: NAMES[r.entity] ?? r.entity, number: r.number, doc_date: r.doc_date, doc_type: r.doc_type, action: ACTIONS[r.action] ?? r.action, by: r.by,
        reason: r.after?.reason ?? null, fields: r.action === 'update' ? diff(r.before ?? {}, r.after ?? {}) : [] }));
    // Entered long after their date (back-dated), and entries dated on or before the lock date in force when made.
    const late = (await db.query(`select v.number, to_char(v.date,'YYYY-MM-DD') date, vt.name type, to_char(a.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') entered, coalesce(u.name, 'System') by,
        ((a.at at time zone 'Asia/Kolkata')::date - v.date)::int days, (v.doc->'totals'->>'total')::float total
      from audit_log a join voucher v on v.id::text = a.entity_id join voucher_type vt on vt.id = v.voucher_type_id left join app_user u on u.id = a.user_id
      where a.company_id = $1 and a.entity = 'voucher' and a.action = 'insert' and ${IN} and (a.at at time zone 'Asia/Kolkata')::date - v.date > $4 order by days desc limit 1000`, [c, from, to, lateDays])).rows;
    const masters = (await db.query(`select a.id, to_char(a.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, a.entity, a.entity_id, a.action, a.before, a.after, coalesce(u.name, 'System') by,
        coalesce(l.name, i.name, e.name, a.after->>'name', a.before->>'name', a.after->>'key', a.entity_id) name
      from audit_log a left join app_user u on u.id = a.user_id left join ledger l on a.entity = 'ledger' and l.id::text = a.entity_id left join item i on a.entity = 'item' and i.id::text = a.entity_id
        left join employee e on a.entity = 'employee' and e.id::text = a.entity_id
      where a.company_id = $1 and ${IN} and a.entity = any($4) and a.action in ('update','delete','cancel','lock','year_close','password') order by a.at, a.id limit 2000`, [c, from, to, MASTERS])).rows
      .map((r: any) => ({ id: Number(r.id), at: r.at, record: NAMES[r.entity] ?? r.entity, name: r.name, action: ACTIONS[r.action] ?? r.action, by: r.by, fields: diff(r.before ?? {}, r.after ?? {}) }));
    const integrity = await verifyAudit(db, c);
    const totals = { rows: byEntity.reduce((a: number, r: any) => a + r.n, 0), created: byEntity.filter((r: any) => ENTRIES.includes(r.entity) && r.action === 'insert').reduce((a: number, r: any) => a + r.n, 0),
      changed: changes.filter((r: any) => r.action === ACTIONS.update).length, cancelled: changes.filter((r: any) => [ACTIONS.cancel, ACTIONS.delete].includes(r.action)).length, late: late.length, masters: masters.length, missing: missing.length, days };
    return { company: co.name, from, to, late_days: lateDays, first_entry: first, since: co.since, totals,
      statement: [
        'The edit log is part of the application and has no switch to turn it off; every save, change, cancellation and deletion of an entry or master writes a row with the date and time, the user, and the values before and after.',
        'The log table refuses changes and deletions in the database itself (an append-only trigger), and each row carries a SHA-256 hash of its content; seals chain these hashes in order, so a change made outside the application shows up in the integrity check below.',
        first ? `The log for this company starts on ${first.split('-').reverse().join('-')}; rows are kept without a time limit (the Companies Act asks for at least eight years).` : 'No log rows yet.',
        integrity.ok ? `Integrity check: all ${integrity.rows} rows and ${integrity.seals} seals match.` : `Integrity check: ${integrity.bad_rows.length} rows and ${integrity.broken_seals.length} seals do NOT match; see the Integrity sheet.`,
        missing.length ? `${missing.length} vouchers made in the period have no "created" row in the log; see the list.` : 'Every voucher made in the period has its "created" row in the log.'],
      by_entity: byEntity.map((r: any) => ({ ...r, record: NAMES[r.entity] ?? r.entity, action_name: ACTIONS[r.action] ?? r.action })), by_user: byUser, changes, late, masters, missing, integrity };
  };

  app.get('/api/audit-trail/report', h(async (req) => {
    must(req); const c = companyOf(req); const q: any = req.query || {}; const { from, to } = period(q);
    await sealAudit(db, c); return build(c, from, to, Math.min(Math.max(Number(q.late_days) || 7, 1), 365));
  }));
  app.post('/api/audit-trail/verify', h(async (req) => { must(req); const c = companyOf(req); await sealAudit(db, c); return verifyAudit(db, c); }));

  app.get('/api/audit-trail/export', h(async (req, reply) => {
    must(req); const c = companyOf(req); const q: any = req.query || {}; const { from, to } = period(q); await sealAudit(db, c);
    const r = await build(c, from, to, Math.min(Math.max(Number(q.late_days) || 7, 1), 365));
    const wb = new ExcelJS.Workbook(); wb.creator = 'Numera'; wb.created = new Date();
    const sheet = (name: string, header: string[], rows: unknown[][]) => { const ws = wb.addWorksheet(name); ws.addRow(header).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }];
      for (const row of rows) ws.addRow(row); header.forEach((hd, i) => { ws.getColumn(i + 1).width = Math.min(60, Math.max(hd.length + 2, ...rows.slice(0, 300).map(x => String(x[i] ?? '').length + 2))); }); };
    sheet('Summary', ['Item', 'Value'], [['Company', r.company], ['Period', `${from} to ${to}`], ['Edit log rows in the period', r.totals.rows], ['Days with activity', r.totals.days], ['Entries created', r.totals.created],
      ['Entries changed after saving', r.totals.changed], ['Entries cancelled or deleted', r.totals.cancelled], [`Entered more than ${r.late_days} days after their date`, r.totals.late], ['Master and setting changes', r.totals.masters],
      ['Vouchers without a log row', r.totals.missing], ['Integrity', r.integrity.ok ? 'All rows and seals match' : 'MISMATCH'], ['Log starts on', r.first_entry ?? ''], ...r.statement.map((s: string, i: number) => [`Note ${i + 1}`, s])]);
    sheet('By record and action', ['Record', 'Action', 'Rows'], r.by_entity.map((x: any) => [x.record, x.action_name, x.n]));
    sheet('By user', ['User', 'Email', 'Rows', 'Changes, cancels, deletes', 'First', 'Last'], r.by_user.map((x: any) => [x.name, x.email ?? '', x.n, x.changes, x.first, x.last]));
    sheet('Entries changed', ['When', 'By', 'Record', 'Type', 'Number', 'Dated', 'Action', 'Field', 'Before', 'After', 'Reason'],
      r.changes.flatMap((x: any) => (x.fields.length ? x.fields : [{ field: '', from: '', to: '' }]).map((f: any) => [x.at, x.by, x.record, x.doc_type ?? '', x.number ?? '', x.doc_date ?? '', x.action, f.field, f.from, f.to, x.reason ?? ''])));
    sheet('Entered late', ['Number', 'Type', 'Dated', 'Entered', 'Days late', 'By', 'Total'], r.late.map((x: any) => [x.number, x.type, x.date, x.entered, x.days, x.by, x.total]));
    sheet('Masters and settings', ['When', 'By', 'Record', 'Name', 'Action', 'Field', 'Before', 'After'],
      r.masters.flatMap((x: any) => (x.fields.length ? x.fields : [{ field: '', from: '', to: '' }]).map((f: any) => [x.at, x.by, x.record, x.name, x.action, f.field, f.from, f.to])));
    sheet('Without log row', ['Number', 'Type', 'Dated'], r.missing.map((x: any) => [x.number, x.type, x.date]));
    sheet('Integrity', ['Check', 'Result'], [['Rows in the log (all time)', r.integrity.rows], ['Seals', r.integrity.seals], ['Sealed up to row', r.integrity.sealed_upto], ['Rows whose hash does not match', r.integrity.bad_rows.length],
      ['Seals that do not match', r.integrity.broken_seals.length], ['Checked at (UTC)', r.integrity.checked_at], ...r.integrity.bad_rows.map((b: any) => [`Row ${b.id} (${b.entity} ${b.action}, ${b.at})`, 'hash differs']),
      ...r.integrity.broken_seals.map((b: any) => [`Seal ${b.seal} (rows ${b.from_id}-${b.upto_id}, made ${b.made})`, `rows then ${b.rows_then}, now ${b.rows_now}`])]);
    const buf = await wb.xlsx.writeBuffer();
    reply.header('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('content-disposition', `attachment; filename="audit-trail-${from}-to-${to}.xlsx"`);
    return Buffer.from(buf);
  }));

  // Seal new rows every hour, for every company with new rows.
  if (opts.scheduler) { const tick = async () => { for (const r of (await db.query(`select distinct company_id from audit_log a where company_id is not null and id > coalesce((select max(upto_id) from audit_seal s where s.company_id = a.company_id), 0)`)).rows) await sealAudit(db, r.company_id); };
    setTimeout(() => tick().catch(e => app.log.error(e)), 30000).unref(); setInterval(() => tick().catch(e => app.log.error(e)), 3600_000).unref(); }
}
