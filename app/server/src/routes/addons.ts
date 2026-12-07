// PLT-19 Customisation and add-ons (AD01). An add-on is a manifest: custom fields (on ledgers, items, vouchers, orders, leads) and
// saved reports, for a trade or a way of working. Installed per company from the built-in catalogue or from a file another Numera
// user exported; removed again without touching the books. Add-ons carry no program code: nothing runs on the server but the
// app's own checks, so a file from anyone is safe to install (it can only add fields and reports, each checked as if entered by hand).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { audit, Bad, companyOf, h, mustEdit, str } from './common.ts';
import { ENTITIES } from './customfields.ts';
import { SOURCES } from './reportbuilder.ts';

type Field = { entity: string; key?: string; label: string; type: string; options?: string[]; on_print?: boolean; required?: boolean };
type Report = { name: string; source: string; spec: { columns: string[]; group_by?: string[]; sort?: string; desc?: boolean; filters?: any[] } };
export type Manifest = { key: string; name: string; version?: string; for?: string; description: string; fields: Field[]; reports: Report[] };

const sales = (name: string, group: string[], columns: string[]): Report => ({ name, source: 'invoices', spec: { columns, group_by: group, sort: 'total', desc: true } });
export const CATALOGUE: Manifest[] = [
  { key: 'transport', name: 'Transport and Dispatch', for: 'Traders and manufacturers who send goods by road', version: '1',
    description: 'Transporter, vehicle number and LR (lorry receipt) number and date on every invoice and order, printed on the invoice.',
    fields: [{ entity: 'voucher', label: 'Transporter', type: 'text', on_print: true }, { entity: 'voucher', label: 'Vehicle No', type: 'text', on_print: true },
      { entity: 'voucher', label: 'LR No', type: 'text', on_print: true }, { entity: 'voucher', label: 'LR Date', type: 'date', on_print: true },
      { entity: 'trade_doc', label: 'Transporter', type: 'text' }, { entity: 'ledger', label: 'Usual Transporter', type: 'text' }],
    reports: [sales('Transport: sales by party and month', ['party', 'month'], ['party', 'month', 'taxable', 'total'])] },
  { key: 'pharma', name: 'Pharmacy and Medical', for: 'Chemists, medical distributors', version: '1',
    description: 'Drug licence numbers of customers and suppliers, drug schedule of items, and doctor and patient on bills.',
    fields: [{ entity: 'ledger', label: 'Drug Licence No', type: 'text', on_print: true }, { entity: 'item', label: 'Drug Schedule', type: 'choice', options: ['OTC', 'H', 'H1', 'X', 'G'] },
      { entity: 'item', label: 'Manufacturer', type: 'text' }, { entity: 'voucher', label: 'Doctor', type: 'text', on_print: true }, { entity: 'voucher', label: 'Patient', type: 'text', on_print: true }],
    reports: [{ name: 'Pharmacy: item sales by month', source: 'lines', spec: { columns: ['item', 'month', 'qty', 'taxable'], group_by: ['item', 'month'], sort: 'taxable', desc: true } }] },
  { key: 'contractor', name: 'Contractors and Sites', for: 'Builders, civil and electrical contractors', version: '1',
    description: 'Site and work order on vouchers, orders and parties, and RA (running account) bill number on invoices.',
    fields: [{ entity: 'voucher', label: 'Site', type: 'text', on_print: true }, { entity: 'voucher', label: 'RA Bill No', type: 'text', on_print: true },
      { entity: 'trade_doc', label: 'Site', type: 'text' }, { entity: 'ledger', label: 'Work Order No', type: 'text' }],
    reports: [{ name: 'Contractor: expenses by ledger and month', source: 'entries', spec: { columns: ['group', 'ledger', 'month', 'net'], group_by: ['ledger', 'month'], sort: 'net', desc: true, filters: [{ column: 'net', op: 'gt', value: 0 }] } }] },
  { key: 'textile', name: 'Textile Traders', for: 'Cloth merchants, sarees, readymades', version: '1',
    description: 'Design number, shade and fabric on items; broker (dalal) and haste on bills and parties.',
    fields: [{ entity: 'item', label: 'Design No', type: 'text' }, { entity: 'item', label: 'Shade', type: 'text' }, { entity: 'item', label: 'Fabric', type: 'text' },
      { entity: 'voucher', label: 'Broker', type: 'text', on_print: true }, { entity: 'ledger', label: 'Broker', type: 'text' }, { entity: 'ledger', label: 'Haste', type: 'text' }],
    reports: [sales('Textile: sales by party', ['party'], ['party', 'taxable', 'total'])] },
  { key: 'workshop', name: 'Vehicle Workshop', for: 'Garages, service centres', version: '1',
    description: 'Vehicle number, model, odometer reading and job card number on bills; vehicle details on customers.',
    fields: [{ entity: 'voucher', label: 'Vehicle No', type: 'text', on_print: true }, { entity: 'voucher', label: 'Job Card No', type: 'text', on_print: true },
      { entity: 'voucher', label: 'Odometer (km)', type: 'number', on_print: true }, { entity: 'ledger', label: 'Vehicle Model', type: 'text' }],
    reports: [sales('Workshop: billing by month', ['month'], ['month', 'taxable', 'total'])] },
  { key: 'exporter', name: 'Exporters', for: 'Merchant and manufacturer exporters', version: '1',
    description: 'IEC of the company\'s buyers and agents, shipping bill number, date and port code on export invoices.',
    fields: [{ entity: 'ledger', label: 'IEC', type: 'text' }, { entity: 'voucher', label: 'Shipping Bill No', type: 'text', on_print: true },
      { entity: 'voucher', label: 'Shipping Bill Date', type: 'date', on_print: true }, { entity: 'voucher', label: 'Port Code', type: 'text', on_print: true },
      { entity: 'voucher', label: 'Incoterms', type: 'choice', options: ['EXW', 'FOB', 'CIF', 'CFR', 'DAP', 'DDP'], on_print: true }],
    reports: [sales('Exporter: invoices by buyer', ['party'], ['party', 'taxable', 'igst', 'total'])] },
  { key: 'jewellery', name: 'Jewellers', for: 'Gold, silver and diamond jewellers', version: '1',
    description: 'Purity and HUID (hallmark) on items, gross and net weight, and old gold taken in exchange on bills.',
    fields: [{ entity: 'item', label: 'Purity', type: 'choice', options: ['24K', '22K', '18K', '14K', 'Silver 925', 'Silver 999'] }, { entity: 'item', label: 'HUID', type: 'text' },
      { entity: 'voucher', label: 'Gross Weight (g)', type: 'number', on_print: true }, { entity: 'voucher', label: 'Net Weight (g)', type: 'number', on_print: true },
      { entity: 'voucher', label: 'Old Gold Exchanged', type: 'yes_no', on_print: true }],
    reports: [{ name: 'Jewellers: item sales', source: 'lines', spec: { columns: ['item', 'qty', 'taxable'], group_by: ['item'], sort: 'taxable', desc: true } }] },
  { key: 'leads_plus', name: 'Lead Sources and Budgets', for: 'Anyone using Leads (LE01)', version: '1',
    description: 'Where each lead came from, the campaign and the customer\'s budget, to see which source brings business.',
    fields: [{ entity: 'lead', label: 'Campaign', type: 'text' }, { entity: 'lead', label: 'Budget', type: 'number' },
      { entity: 'lead', label: 'Referred By', type: 'text' }],
    reports: [] },
];

const KEY = /^[a-z][a-z0-9_]{1,40}$/;
/** The key custom-fields gives a field (same rule as customfields.ts save). */
const fieldKey = (f: { key?: string; label: string }) => String(f.key || f.label).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'f_$1').slice(0, 40);
const FILTER_OPS = ['eq', 'ne', 'has', 'gt', 'ge', 'lt', 'le', 'blank', 'notblank'];
/** Check a manifest from a file: only the known parts, within limits, every field and report checked again when installed. */
export function checkManifest(m: any): Manifest {
  if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Bad('This is not a Numera add-on file');
  const key = str(m.key, 41).toLowerCase(); if (!KEY.test(key)) throw new Bad('The add-on needs a key of letters, numbers and _');
  const name = str(m.name, 60); if (!name) throw new Bad('The add-on needs a name');
  const fields = Array.isArray(m.fields) ? m.fields : [], reports = Array.isArray(m.reports) ? m.reports : [];
  if (fields.length > 40 || reports.length > 20) throw new Bad('An add-on can hold at most 40 fields and 20 reports');
  if (!fields.length && !reports.length) throw new Bad('The add-on has no fields or reports');
  for (const f of fields) { if (!ENTITIES[f?.entity]) throw new Bad(`Unknown kind of record "${str(f?.entity, 20)}" in the add-on`); if (!str(f?.label, 60)) throw new Bad('A field in the add-on has no name'); }
  for (const r of reports) {
    if (!SOURCES[r?.source]) throw new Bad(`Unknown report source "${str(r?.source, 20)}" in the add-on`); if (!str(r?.name, 80)) throw new Bad('A report in the add-on has no name');
    for (const f of Array.isArray(r.spec?.filters) ? r.spec.filters : []) if (!SOURCES[r.source].cols.some(x => x.key === f?.column) || !FILTER_OPS.includes(f?.op)) throw new Bad(`Report "${str(r.name, 80)}" has a filter this version cannot run`);
  }
  return { key, name, version: str(m.version, 12) || '1', for: str(m.for, 120), description: str(m.description, 400),
    fields: fields.map((f: any) => ({ entity: f.entity, key: f.key ? str(f.key, 40) : undefined, label: str(f.label, 60), type: str(f.type, 10), options: Array.isArray(f.options) ? f.options.map((o: any) => str(o, 40)).slice(0, 30) : undefined, on_print: !!f.on_print, required: !!f.required })),
    reports: reports.map((r: any) => ({ name: str(r.name, 80), source: r.source, spec: { columns: Array.isArray(r.spec?.columns) ? r.spec.columns.map((x: any) => str(x, 30)) : [], group_by: Array.isArray(r.spec?.group_by) ? r.spec.group_by.map((x: any) => str(x, 30)) : [], sort: str(r.spec?.sort, 30) || undefined, desc: !!r.spec?.desc, filters: (Array.isArray(r.spec?.filters) ? r.spec.filters.slice(0, 10) : []).map((f: any) => ({ column: str(f.column, 30), op: str(f.op, 10), value: f.value == null ? null : typeof f.value === 'number' ? f.value : str(f.value, 100) })) } })) };
}

export function registerAddons(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, method: string, url: string, payload?: unknown) => {
    const x = await app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    let body: any = {}; try { body = JSON.parse(x.body || '{}'); } catch { /* empty */ } return { status: x.statusCode, body };
  };
  const installed = async (c: string) => (await db.query(`select a.id, a.addon_key key, a.name, a.version, a.source, a.manifest, a.created, to_char(a.installed_at at time zone 'Asia/Kolkata','YYYY-MM-DD') installed_on, u.name installed_by
    from addon_install a left join app_user u on u.id = a.installed_by where a.company_id = $1 order by a.installed_at`, [c])).rows;

  app.get('/api/addons', h(async (req) => {
    const c = companyOf(req); const mine = await installed(c);
    return { catalogue: CATALOGUE.map(m => ({ ...m, installed: mine.some(x => x.key === m.key) })), installed: mine.map(({ manifest, ...x }) => ({ ...x, description: manifest.description, fields: x.created.fields?.length || 0, reports: x.created.reports?.length || 0, skipped: x.created.skipped || [] })) };
  }));

  const install = async (req: any, m: Manifest, source: 'catalogue' | 'file') => {
    mustEdit(req); const c = companyOf(req);
    if ((await db.query('select 1 from addon_install where company_id = $1 and addon_key = $2', [c, m.key])).rowCount) throw new Bad(`${m.name} is already installed`, 409);
    const made = { fields: [] as string[], reports: [] as string[], skipped: [] as string[] };
    try {
      for (const [i, f] of m.fields.entries()) {
        const r = await call(req, 'POST', '/api/custom-fields', { ...f, sort: 100 + i });
        if (r.status === 409) {
          // BUG-20: a field switched off when another add-on was removed is switched on again and becomes this add-on's.
          const off = (await db.query(`update custom_field set is_active = true where company_id = $1 and entity = $2 and key = $3 and not is_active returning id`, [c, f.entity, fieldKey(f)])).rows[0];
          if (off) { made.fields.push(off.id); continue; }
          made.skipped.push(`${f.label} (${ENTITIES[f.entity].label}): already there`); continue;
        }
        if (r.status !== 200) throw new Bad(`Field "${f.label}": ${r.body.error || 'could not be added'}`, r.status);
        made.fields.push(r.body.id);
      }
      for (const rp of m.reports) {
        if ((await db.query('select 1 from saved_report where company_id = $1 and name = $2', [c, rp.name])).rowCount) { made.skipped.push(`Report ${rp.name}: already there`); continue; }
        const r = await call(req, 'POST', '/api/reports/saved', { name: rp.name, source: rp.source, spec: rp.spec, shared: true });
        if (r.status !== 200) throw new Bad(`Report "${rp.name}": ${r.body.error || 'could not be added'}`, r.status);
        made.reports.push(r.body.id);
      }
    } catch (e) { await undo(c, made); throw e; }
    const id = (await db.query(`insert into addon_install (company_id, addon_key, name, version, source, manifest, created, installed_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [c, m.key, m.name, m.version || '1', source, JSON.stringify(m), JSON.stringify(made), req.user.id])).rows[0].id;
    await audit(db, req, 'addon_install', id, 'insert', null, { key: m.key, name: m.name, source, fields: made.fields.length, reports: made.reports.length });
    return { id, ...made };
  };
  /** Take out what an install made: fields without values are deleted, fields already filled in are switched off (values kept).
   *  BUG-20: a field another installed add-on also lists stays, and is handed over to that add-on. */
  const undo = async (c: string, made: { fields?: string[]; reports?: string[] }, self?: string) => {
    let off = 0;
    const others = self ? (await db.query('select id, manifest, created from addon_install where company_id = $1 and id <> $2', [c, self])).rows : [];
    for (const f of made.fields || []) {
      const cf = (await db.query('select entity, key from custom_field where id = $1 and company_id = $2', [f, c])).rows[0];
      const heir = cf && others.find((o: any) => (o.manifest.fields || []).some((x: Field) => x.entity === cf.entity && fieldKey(x) === cf.key));
      if (heir) { heir.created.fields = [...(heir.created.fields || []), f]; await db.query('update addon_install set created = $2 where id = $1', [heir.id, JSON.stringify(heir.created)]); continue; }
      const used = (await db.query('select 1 from custom_value where field_id = $1 limit 1', [f])).rowCount;
      if (used) { await db.query('update custom_field set is_active = false where id = $1 and company_id = $2', [f, c]); off++; }
      else await db.query('delete from custom_field where id = $1 and company_id = $2', [f, c]);
    }
    if (made.reports?.length) await db.query('delete from saved_report where id = any($1::uuid[]) and company_id = $2', [made.reports, c]);
    return off;
  };

  app.post('/api/addons/install/:key', h(async (req) => {
    const m = CATALOGUE.find(x => x.key === req.params.key); if (!m) throw new Bad('No such add-on', 404);
    return install(req, m, 'catalogue');
  }));
  app.post('/api/addons/file', h(async (req) => {
    let m: any = req.body?.manifest; if (typeof m === 'string') { if (m.length > 200_000) throw new Bad('The file is too large for an add-on'); try { m = JSON.parse(m); } catch { throw new Bad('This is not a Numera add-on file'); } }
    const man = checkManifest(m); if (CATALOGUE.some(x => x.key === man.key)) man.key = 'file_' + man.key.slice(0, 35);
    return install(req, man, 'file');
  }));
  app.post('/api/addons/:id/remove', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const a = (await db.query('select * from addon_install where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!a) throw new Bad('No such add-on', 404);
    const off = await undo(c, a.created, a.id);
    await db.query('delete from addon_install where id = $1', [a.id]);
    await audit(db, req, 'addon_install', a.id, 'delete', { key: a.addon_key, name: a.name }, { fields_kept_off: off });
    return { ok: true, kept: off };
  }));
  /** This company's custom fields and shared reports as an add-on file, to set up another company the same way. */
  app.get('/api/addons/export', h(async (req) => {
    const c = companyOf(req); const co = (await db.query('select name from company where id = $1', [c])).rows[0];
    const fields = (await db.query(`select entity, key, label, type, options, on_print, required from custom_field where company_id = $1 and is_active order by entity, sort, label`, [c])).rows;
    const reports = (await db.query(`select name, source, spec from saved_report where company_id = $1 and shared order by name`, [c])).rows;
    const key = ('setup_' + co.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')).replace(/_+$/, '').slice(0, 40);
    return { key, name: `${co.name} set-up`, version: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), description: `Custom fields and shared reports of ${co.name}.`,
      fields: fields.map(f => ({ ...f, options: f.options?.length ? f.options : undefined })), reports };
  }));
}
