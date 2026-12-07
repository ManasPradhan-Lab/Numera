// PLT-07 Report builder: pick a source (ledger entries, invoices, invoice lines, ledgers, items), the columns, filters,
// grouping with totals and the sort; run it, export it, save it to run again (private, or shared with the company).
// Only columns from the lists below reach the SQL; every value from the user is a bind parameter.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, audit, h, str } from './common.ts';

type Col = { key: string; label: string; sql: string; type: 'text' | 'number' | 'date' };
type Source = { name: string; help: string; from: string; where: string; cols: Col[] };
const T = (key: string, label: string, sql: string): Col => ({ key, label, sql, type: 'text' });
const N = (key: string, label: string, sql: string): Col => ({ key, label, sql, type: 'number' });
const D = (key: string, label: string, sql: string): Col => ({ key, label, sql, type: 'date' });

export const SOURCES: Record<string, Source> = {
  entries: { name: 'Ledger entries', help: 'Every debit and credit of posted vouchers', where: `v.company_id = $1 and v.status = 'posted' and not v.is_optional`,
    from: `voucher_line vl join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id join ledger l on l.id = vl.ledger_id left join account_group g on g.id = l.group_id left join ledger p on p.id = v.party_ledger_id`,
    cols: [D('date', 'Date', 'v.date'), T('month', 'Month', `to_char(v.date, 'YYYY-MM')`), T('number', 'Voucher No.', 'v.number'), T('type', 'Voucher Type', 'vt.name'), T('ledger', 'Ledger', 'l.name'), T('group', 'Group', 'g.name'),
      T('party', 'Party', 'p.name'), T('narration', 'Narration', 'coalesce(vl.narration, v.narration)'), N('dr', 'Debit', 'vl.dr'), N('cr', 'Credit', 'vl.cr'), N('net', 'Debit less Credit', 'vl.dr - vl.cr')] },
  invoices: { name: 'Invoices and bills', help: 'Sales invoices, purchase bills, credit and debit notes', where: `v.company_id = $1 and v.doc is not null and v.status = 'posted' and vt.base_type in ('sales','purchase','creditnote','debitnote')`,
    from: `voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id left join state s on s.code = v.place_of_supply`,
    cols: [D('date', 'Date', 'v.date'), T('month', 'Month', `to_char(v.date, 'YYYY-MM')`), T('number', 'Number', 'v.number'), T('kind', 'Kind', 'vt.name'), T('party', 'Party', 'p.name'), T('gstin', 'Party GSTIN', `v.doc->'party'->>'gstin'`),
      T('pos', 'Place of Supply', 's.name'), T('ref_no', 'Supplier Bill / Ref.', 'v.ref_no'), N('taxable', 'Taxable', `(v.doc#>>'{totals,taxable}')::numeric`), N('cgst', 'CGST', `(v.doc#>>'{totals,cgst}')::numeric`),
      N('sgst', 'SGST', `(v.doc#>>'{totals,sgst}')::numeric`), N('igst', 'IGST', `(v.doc#>>'{totals,igst}')::numeric`), N('total', 'Total', `(v.doc#>>'{totals,total}')::numeric`)] },
  lines: { name: 'Invoice lines (items)', help: 'Each item on posted invoices and bills', where: `v.company_id = $1 and v.status = 'posted' and vt.base_type in ('sales','purchase','creditnote','debitnote')`,
    from: `voucher_item vi join voucher v on v.id = vi.voucher_id join voucher_type vt on vt.id = v.voucher_type_id join item i on i.id = vi.item_id left join ledger p on p.id = v.party_ledger_id left join godown gd on gd.id = vi.godown_id`,
    cols: [D('date', 'Date', 'v.date'), T('month', 'Month', `to_char(v.date, 'YYYY-MM')`), T('number', 'Number', 'v.number'), T('kind', 'Kind', 'vt.name'), T('party', 'Party', 'p.name'), T('item', 'Item', 'i.name'), T('hsn', 'HSN/SAC', 'vi.hsn'),
      T('godown', 'Godown', 'gd.name'), N('qty', 'Quantity', 'vi.qty'), N('rate', 'Rate', 'vi.rate'), N('taxable', 'Taxable', 'vi.taxable'), N('gst_rate', 'GST %', 'vi.gst_rate'), N('tax', 'Tax', 'vi.cgst + vi.sgst + vi.igst + vi.cess')] },
  ledgers: { name: 'Ledgers', help: 'Accounts with their group, contact and balances', where: `l.company_id = $1`,
    from: `ledger l left join account_group g on g.id = l.group_id left join state s on s.code = l.state_code
      left join lateral (select coalesce(sum(vl.dr - vl.cr), 0) mv from voucher_line vl join voucher v on v.id = vl.voucher_id where vl.ledger_id = l.id and v.status = 'posted' and not v.is_optional) m on true`,
    cols: [T('name', 'Ledger', 'l.name'), T('group', 'Group', 'g.name'), T('party_type', 'Party Type', 'l.party_type'), T('gstin', 'GSTIN', 'l.gstin'), T('state', 'State', 's.name'), T('city', 'City', `l.contact->>'city'`),
      T('phone', 'Phone', `l.contact->>'phone'`), N('credit_days', 'Credit Days', 'l.credit_days'), N('credit_limit', 'Credit Limit', 'l.credit_limit'), N('opening', 'Opening (Dr +)', 'l.opening_balance'), N('closing', 'Closing (Dr +)', 'l.opening_balance + m.mv')] },
  items: { name: 'Items', help: 'Stock items with rates and quantity in hand', where: `i.company_id = $1`,
    from: `item i left join lateral (select coalesce(sum(sm.qty), 0) q from stock_move sm where sm.item_id = i.id) s on true`,
    cols: [T('name', 'Item', 'i.name'), T('code', 'Code', 'i.code'), T('hsn', 'HSN/SAC', 'i.hsn'), T('uqc', 'Unit', 'i.uqc'), N('sale_rate', 'Sale Rate', 'i.sale_rate'), N('purchase_rate', 'Purchase Rate', 'i.purchase_rate'),
      N('reorder', 'Reorder Level', 'i.reorder_level'), N('qty', 'Quantity in Hand', 's.q')] },
};
const OPS: Record<string, string> = { eq: '=', ne: '<>', gt: '>', ge: '>=', lt: '<', le: '<=', has: 'ilike', blank: 'is null', notblank: 'is not null' };

/** Build and run a report. Grouping: the group columns are kept, number columns are summed, other columns dropped. */
/** Default columns: the first four that describe a row, then the amounts. */
export const defaultColumns = (source: string) => { const c = SOURCES[source]?.cols || []; return [...c.filter(x => x.type !== 'number').slice(0, 4), ...c.filter(x => x.type === 'number')].slice(0, 9).map(x => x.key); };

export async function runReport(db: pg.Pool | pg.PoolClient, c: string, source: string, spec: any) {
  const S = SOURCES[source]; if (!S) throw new Bad('Choose what the report is about');
  const byKey = new Map(S.cols.map(x => [x.key, x])); const pick = (k: unknown) => { const x = byKey.get(String(k)); if (!x) throw new Bad(`No column ${String(k)} in ${S.name}`); return x; };
  let cols: Col[] = (Array.isArray(spec?.columns) && spec.columns.length ? spec.columns : defaultColumns(source)).slice(0, 20).map(pick);
  const groups: Col[] = (Array.isArray(spec?.group_by) ? spec.group_by : []).slice(0, 3).map(pick);
  const args: unknown[] = [c]; const where = [S.where];
  for (const f of (Array.isArray(spec?.filters) ? spec.filters : []).slice(0, 12)) {
    const col = pick(f.column); const op = OPS[f.op]; if (!op) throw new Bad('Unknown filter');
    if (f.op === 'blank' || f.op === 'notblank') { where.push(`${col.sql} ${op}`); continue; }
    let v: unknown = f.value; if (v == null || v === '') continue;
    if (col.type === 'number') { v = Number(v); if (!Number.isFinite(v as number)) throw new Bad(`${col.label}: give a number`); }
    if (col.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) throw new Bad(`${col.label}: give a date`);
    if (f.op === 'has') { args.push('%' + String(v).replace(/[%_\\]/g, m => '\\' + m) + '%'); where.push(`${col.sql}::text ilike $${args.length}`); }
    else { args.push(v); where.push(`${col.sql} ${f.op === 'ne' ? 'is distinct from' : op} $${args.length}${col.type === 'date' ? '::date' : col.type === 'number' ? '::numeric' : '::text'}`); }
  }
  if (groups.length) cols = [...groups, ...cols.filter(x => x.type === 'number' && !groups.includes(x))];
  if (groups.length) cols.push({ key: 'count', label: 'Count', sql: '1', type: 'number' });
  const sel = cols.map(x => x.key === 'count' ? 'count(*)::float as "count"' : null).map((v, i) => v ?? selOf(cols[i]));
  function selOf(x: Col) { return groups.length && !groups.includes(x) ? `sum(${x.sql})::float as "${x.key}"` : `${x.type === 'date' ? `to_char(${x.sql}, 'YYYY-MM-DD')` : x.type === 'number' ? `(${x.sql})::float` : x.sql} as "${x.key}"`; }
  const sortCol = spec?.sort && cols.find(x => x.key === spec.sort) ? `"${spec.sort}"` : cols[0] ? `"${cols[0].key}"` : '1';
  const sql = `select ${sel.join(', ')} from ${S.from} where ${where.join(' and ')}${groups.length ? ' group by ' + groups.map(x => x.sql).join(', ') : ''} order by ${sortCol} ${spec?.desc ? 'desc' : 'asc'} nulls last limit 5001`;
  const rows = (await db.query(sql, args)).rows; const more = rows.length > 5000; if (more) rows.pop();
  const totals: Record<string, number> = {}; for (const x of cols) if (x.type === 'number' && !['rate', 'gst_rate', 'credit_days', 'sale_rate', 'purchase_rate', 'reorder'].includes(x.key)) totals[x.key] = Math.round(rows.reduce((s, r) => s + (r[x.key] || 0), 0) * 100) / 100;
  return { source, name: S.name, columns: cols.map(({ key, label, type }) => ({ key, label, type })), rows, totals, more };
}

export function registerReportBuilder(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/reports/builder/sources', h(async () => Object.entries(SOURCES).map(([key, s]) => ({ key, name: s.name, help: s.help, defaults: defaultColumns(key), columns: s.cols.map(({ key, label, type }) => ({ key, label, type })) }))));
  app.post('/api/reports/builder/run', h(async (req) => runReport(db, companyOf(req), String(req.body?.source || ''), req.body || {})));
  const mine = (req: any) => [companyOf(req), req.user?.id];
  app.get('/api/reports/saved', h(async (req) => (await db.query(`select r.id, r.name, r.source, r.spec, r.shared, r.created_by = $2 as own, u.name by_name, to_char(r.updated_at,'YYYY-MM-DD') updated
    from saved_report r left join app_user u on u.id = r.created_by where r.company_id = $1 and (r.shared or r.created_by = $2) order by r.name`, mine(req))).rows));
  app.post('/api/reports/saved', h(async (req) => {
    const [c, u] = mine(req); const b: any = req.body || {}; const name = str(b.name, 80); if (!name) throw new Bad('Give the report a name');
    if (!SOURCES[b.source]) throw new Bad('Choose what the report is about');
    await runReport(db, c, b.source, { ...b.spec, filters: [] });   // checks the columns
    const spec = { columns: b.spec?.columns ?? [], filters: b.spec?.filters ?? [], group_by: b.spec?.group_by ?? [], sort: b.spec?.sort ?? null, desc: !!b.spec?.desc };
    const old = (await db.query('select id, created_by from saved_report where company_id = $1 and name = $2', [c, name])).rows[0];
    if (old && old.created_by !== u) throw new Bad(`Another user has a report called ${name}`, 409);
    const id = old ? (await db.query(`update saved_report set source = $2, spec = $3, shared = $4, updated_at = now() where id = $1 returning id`, [old.id, b.source, spec, !!b.shared])).rows[0].id
      : (await db.query(`insert into saved_report (company_id, name, source, spec, shared, created_by) values ($1,$2,$3,$4,$5,$6) returning id`, [c, name, b.source, spec, !!b.shared, u])).rows[0].id;
    await audit(db, req, 'saved_report', id, old ? 'update' : 'insert', null, { name, source: b.source }); return { id, name };
  }));
  app.delete('/api/reports/saved/:id', h(async (req) => {
    const [c, u] = mine(req); const r = await db.query('delete from saved_report where id = $1 and company_id = $2 and (created_by = $3 or $4) returning id', [req.params.id, c, u, req.user?.role === 'owner']);
    if (!r.rowCount) throw new Bad('No such report of yours', 404); await audit(db, req, 'saved_report', req.params.id, 'delete', null, null); return { ok: true };
  }));
}
