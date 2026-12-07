// PLT-09 Import: ledgers and items from Excel or CSV, and groups, ledgers and stock items (with opening balances and
// opening stock) from a Tally masters export (XML). First a preview shows what each row will do; then the import
// creates each record through the same routes as the screens, so every check of a hand-made entry also applies here.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import ExcelJS from 'exceljs';
import { Bad, companyOf, h, mustEdit, str, audit, GSTIN, PAN } from './common.ts';
import { parseXml, findAll, textOf, type XNode } from '../lib/minixml.ts';

type Kind = 'ledgers' | 'items' | 'tally';
type Status = 'new' | 'exists' | 'opening' | 'error';
type Row = { line: number; type: 'group' | 'ledger' | 'item'; name: string; status: Status; note: string; data: any };

const r2 = (n: number) => Math.round(n * 100) / 100;
const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const numOf = (v: unknown) => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[,₹\s]/g, '')); return Number.isFinite(n) ? n : NaN; };

/** Tally and common Excel words for Numera's groups. Numera's own group names already match Tally's. */
const GROUP_ALIAS: Record<string, string> = {
  'capital account': 'Share Capital', 'capital': 'Share Capital', 'retained earnings': 'Reserves & Surplus',
  'debtors': 'Sundry Debtors', 'customer': 'Sundry Debtors', 'customers': 'Sundry Debtors', 'creditors': 'Sundry Creditors', 'supplier': 'Sundry Creditors', 'suppliers': 'Sundry Creditors', 'vendor': 'Sundry Creditors', 'vendors': 'Sundry Creditors',
  'bank': 'Bank Accounts', 'cash': 'Cash-in-Hand', 'sales': 'Sales Accounts', 'purchase': 'Purchase Accounts', 'purchases': 'Purchase Accounts',
  'expenses (direct)': 'Direct Expenses', 'expenses (indirect)': 'Indirect Expenses', 'income (direct)': 'Direct Incomes', 'income (indirect)': 'Indirect Incomes',
  'misc. expenses (asset)': 'Misc. Expenses (Asset)', 'bank od a/c': 'Bank OD A/c', 'bank occ a/c': 'Bank OD A/c', 'stock in hand': 'Stock-in-Hand', 'taxes': 'Duties & Taxes',
};
/** Units as Tally and people write them, to the GST unit codes (UQC). */
const UNIT: Record<string, string> = {
  nos: 'NOS', no: 'NOS', number: 'NOS', numbers: 'NOS', pcs: 'PCS', pc: 'PCS', piece: 'PCS', pieces: 'PCS', kg: 'KGS', kgs: 'KGS', kilogram: 'KGS', kilograms: 'KGS',
  g: 'GMS', gm: 'GMS', gms: 'GMS', gram: 'GMS', grams: 'GMS', bag: 'BAG', bags: 'BAG', box: 'BOX', boxes: 'BOX', btl: 'BTL', bottle: 'BTL', bottles: 'BTL', can: 'CAN', cans: 'CAN',
  ctn: 'CTN', carton: 'CTN', cartons: 'CTN', doz: 'DOZ', dozen: 'DOZ', ltr: 'LTR', ltrs: 'LTR', l: 'LTR', litre: 'LTR', litres: 'LTR', liter: 'LTR', ml: 'MLT', mtr: 'MTR', mtrs: 'MTR', m: 'MTR', meter: 'MTR', metre: 'MTR',
  mt: 'MTS', tonne: 'MTS', ton: 'TON', tons: 'TON', qtl: 'QTL', quintal: 'QTL', set: 'SET', sets: 'SET', pair: 'PRS', pairs: 'PRS', prs: 'PRS', pkt: 'PAC', pack: 'PAC', packet: 'PAC', pac: 'PAC',
  roll: 'ROL', rolls: 'ROL', sqft: 'SQF', sqf: 'SQF', sqm: 'SQM', sqmtr: 'SQM', unit: 'UNT', units: 'UNT', unt: 'UNT', bundle: 'BDL', bdl: 'BDL', drum: 'DRM', tube: 'TUB', tablet: 'TBS', tabs: 'TBS', cbm: 'CBM', km: 'KME', oth: 'OTH', others: 'OTH',
};
const unitOf = (u: string, known: Set<string>) => { const t = (u || '').trim(); if (!t) return null; if (known.has(t.toUpperCase())) return t.toUpperCase(); return UNIT[norm(t)] ?? null; };

/** Excel / CSV headers people use, to Numera's fields. */
const LEDGER_COLS: Record<string, string[]> = {
  name: ['name', 'ledgername', 'ledger', 'partyname', 'party', 'accountname', 'account'], group: ['group', 'under', 'parent', 'groupname', 'accountgroup', 'parentgroup'], alias: ['alias'],
  gstin: ['gstin', 'gstno', 'gstnumber', 'gstinuin'], pan: ['pan', 'panno', 'itpan'], state: ['state', 'statecode'],
  opening: ['opening', 'openingbalance', 'ob', 'balance', 'opbal', 'opbalrs', 'openingbalrs', 'openingbal'], dc: ['drcr', 'dc', 'type', 'openingdrcr', 'opdrcr', 'baltype'], credit_days: ['creditdays', 'creditperiod', 'paymentterms'],
  credit_limit: ['creditlimit'], bill_wise: ['billwise', 'billbybill', 'maintainbillwise'], phone: ['phone', 'mobile', 'phoneno', 'mobileno', 'contactno'], email: ['email', 'emailid', 'mail'],
  address: ['address', 'address1', 'addressline1'], city: ['city', 'town'], pin: ['pin', 'pincode', 'postalcode', 'zip'],
};
const ITEM_COLS: Record<string, string[]> = {
  name: ['name', 'itemname', 'item', 'stockitem', 'product', 'productname'], code: ['code', 'itemcode', 'sku', 'partno'], hsn: ['hsn', 'hsncode', 'sac', 'hsnsac', 'hsnorsac'],
  unit: ['unit', 'units', 'uom', 'uqc', 'baseunit', 'baseunits'], gst_rate: ['gst', 'gstrate', 'gstpercent', 'taxrate', 'rate%', 'igstrate'], service: ['service', 'isservice', 'type'],
  sale_rate: ['salerate', 'sellingprice', 'saleprice', 'mrp', 'price'], purchase_rate: ['purchaserate', 'costprice', 'purchaseprice', 'cost'], reorder_level: ['reorderlevel', 'minstock', 'reorder'],
  group: ['group', 'itemgroup', 'stockgroup', 'category'], opening_qty: ['openingqty', 'openingquantity', 'openingstock', 'qty', 'quantity'], opening_rate: ['openingrate', 'rateofopening', 'valuationrate'],
  opening_value: ['openingvalue', 'value'], godown: ['godown', 'location', 'warehouse'],
};
function mapCols(header: string[], spec: Record<string, string[]>) {
  const out: Record<string, number> = {}; const h = header.map(x => norm(String(x ?? '')));
  for (const [f, names] of Object.entries(spec)) { const i = h.findIndex(x => names.map(norm).includes(x)); if (i >= 0) out[f] = i; }
  return out;
}

/** CSV with quotes (RFC 4180), comma or semicolon or tab. */
export function parseCsv(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] || ''; const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true; else if (ch === sep) { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

export async function sheetRows(buf: Buffer): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf as any); } catch { throw new Bad('This is not an Excel (.xlsx) file. Save it as .xlsx or CSV and try again.'); }
  const ws = wb.worksheets[0]; if (!ws) throw new Bad('The workbook has no sheet');
  const out: string[][] = [];
  ws.eachRow({ includeEmpty: false }, r => {
    const vals = (r.values as any[]).slice(1).map(v => v == null ? '' : typeof v === 'object' ? (v.result ?? v.text ?? (v.richText ? v.richText.map((t: any) => t.text).join('') : v instanceof Date ? v.toISOString().slice(0, 10) : '')) : v);
    out.push(vals.map(v => String(v ?? '')));
  });
  return out.filter(r => r.some(c => c.trim() !== ''));
}

/** Text of a Tally file: Tally often writes UTF-16. */
export const decode = (buf: Buffer) => buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf[0] === 0xfe && buf[1] === 0xff ? Buffer.from(buf).swap16().toString('utf16le') : buf.toString('utf8');

export function registerImports(app: FastifyInstance, db: pg.Pool) {
  /** Reads the file and works out what each row would do, without saving anything. */
  async function plan(c: string, b: any) {
    const kind: Kind = ['ledgers', 'items', 'tally'].includes(b?.kind) ? b.kind : (() => { throw new Bad('Choose what to import'); })();
    const name = str(b?.file_name, 200); const ext = (name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
    if (typeof b?.content !== 'string' || !b.content) throw new Bad('Choose a file');
    const buf = Buffer.from(b.content, 'base64'); if (buf.length > 8 * 1024 * 1024) throw new Bad('The file is over 8 MB; split it and import in parts');

    const groups = new Map((await db.query('select id, name from account_group where company_id = $1', [c])).rows.map((g: any) => [key(g.name), g]));
    const ledgers = new Map((await db.query('select id, name, opening_balance::float ob, (select count(*) from voucher_line v where v.ledger_id = l.id)::int used from ledger l where company_id = $1', [c])).rows.map((l: any) => [key(l.name), l]));
    const items = new Map((await db.query('select id, name from item where company_id = $1', [c])).rows.map((i: any) => [key(i.name), i]));
    const godowns = new Map((await db.query('select id, name from godown where company_id = $1', [c])).rows.map((g: any) => [key(g.name), g]));
    const uqcs = new Set<string>((await db.query('select code from uqc')).rows.map((r: any) => r.code));
    const rows: Row[] = []; const newGroups = new Map<string, string>();
    const groupFor = (g: string) => { const k = key(g); const alias = GROUP_ALIAS[k]; return groups.get(k) ? groups.get(k).name : alias && groups.get(key(alias)) ? groups.get(key(alias)).name : newGroups.get(k) ?? null; };
    const seen = new Set<string>();

    const addLedger = (line: number, d: any) => {
      const r: Row = { line, type: 'ledger', name: d.name, status: 'new', note: '', data: d };
      const k = key(d.name || '');
      if (!d.name) { r.status = 'error'; r.note = 'No name'; }
      else if (seen.has('l:' + k)) { r.status = 'error'; r.note = 'Appears twice in the file'; }
      else if (ledgers.get(k)) {
        const L = ledgers.get(k); r.data.id = L.id;
        if (d.opening && Math.abs(L.ob) < 0.005) { r.status = 'opening'; r.note = 'Already there: only its opening balance will be set'; }
        else { r.status = 'exists'; r.note = Math.abs(L.ob - (d.opening || 0)) > 0.005 && d.opening ? `Already there with opening ${r2(L.ob)}; left as it is` : 'Already there; left as it is'; }
      } else {
        const g = d.group ? groupFor(d.group) : null;
        const p: string[] = [];
        if (!g) p.push(d.group ? `Group "${d.group}" is not in Numera` : 'No group given');
        if (d.gstin && !GSTIN.test(d.gstin)) p.push('GSTIN is not in the right format');
        if (d.pan && !PAN.test(d.pan)) p.push('PAN is not in the right format');
        if (Number.isNaN(d.opening)) p.push('Opening balance is not a number');
        if (d.pin && !/^[1-9][0-9]{5}$/.test(d.pin)) p.push('PIN code has 6 digits');
        if (p.length) { r.status = 'error'; r.note = p.join('; '); } else { r.data.groupName = g; r.note = `Under ${g}`; }
      }
      seen.add('l:' + k); rows.push(r);
    };
    const addItem = (line: number, d: any) => {
      const r: Row = { line, type: 'item', name: d.name, status: 'new', note: '', data: d };
      const k = key(d.name || '');
      if (!d.name) { r.status = 'error'; r.note = 'No name'; }
      else if (seen.has('i:' + k)) { r.status = 'error'; r.note = 'Appears twice in the file'; }
      else if (items.get(k)) { r.status = 'exists'; r.note = 'Already there; left as it is'; }
      else {
        const p: string[] = []; const w: string[] = [];
        d.uqc = unitOf(d.unit, uqcs); if (!d.uqc) { if (d.unit) w.push(`Unit "${d.unit}" read as OTH`); d.uqc = d.is_service ? 'OTH' : d.unit ? 'OTH' : 'NOS'; }
        if (d.hsn && !/^[0-9]{4,8}$/.test(d.hsn)) p.push('HSN/SAC is 4 to 8 digits');
        if (d.hsn?.startsWith('99')) d.is_service = true;
        if (d.gst_rate != null && (Number.isNaN(d.gst_rate) || ![0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40].includes(d.gst_rate))) p.push('GST rate is not a GST rate');
        for (const f of ['sale_rate', 'purchase_rate', 'reorder_level', 'opening_qty', 'opening_rate']) if (Number.isNaN(d[f])) p.push(`${f.replace('_', ' ')} is not a number`);
        if (d.opening_qty && d.is_service) w.push('A service has no stock; opening quantity left out');
        if (d.opening_qty && !d.is_service && d.opening_rate == null) p.push('Opening quantity needs a rate or value');
        if (d.godown && !godowns.get(key(d.godown))) w.push(`Godown "${d.godown}" not found; opening goes to the main godown`);
        if (p.length) { r.status = 'error'; r.note = p.join('; '); }
        else r.note = [d.is_service ? 'Service' : `Unit ${d.uqc}`, d.opening_qty && !d.is_service ? `opening ${d.opening_qty} @ ${d.opening_rate}` : '', ...w].filter(Boolean).join('; ');
      }
      seen.add('i:' + k); rows.push(r);
    };

    if (kind === 'tally') {
      if (ext && ext !== 'xml') throw new Bad('For Tally, export masters as XML (Gateway of Tally › Export › Masters, format XML)');
      const x = parseXml(decode(buf));
      const msgs = findAll(x, 'TALLYMESSAGE'); if (!msgs.length && !findAll(x, 'LEDGER').length) throw new Bad('No Tally masters found in this file');
      const nodes = (t: string) => findAll(x, t).filter(n => n.attrs.NAME || textOf(n, 'NAME'));
      const nm = (n: XNode) => (n.attrs.NAME || textOf(n, 'NAME.LIST/NAME') || textOf(n, 'NAME')).trim();
      // Groups: Tally's own groups match Numera's; user groups are added under them, parents first.
      let pending = nodes('GROUP').map((n, i) => ({ line: i + 1, name: nm(n), parent: textOf(n, 'PARENT') })).filter(g => g.name && !groupFor(g.name));
      let guard = 0;
      while (pending.length && guard++ < 20) {
        const next: typeof pending = [];
        for (const g of pending) { const p = g.parent ? groupFor(g.parent) : null;
          if (p) { newGroups.set(key(g.name), g.name); rows.push({ line: g.line, type: 'group', name: g.name, status: 'new', note: `Under ${p}`, data: { name: g.name, parent: p } }); } else next.push(g); }
        if (next.length === pending.length) { for (const g of next) rows.push({ line: g.line, type: 'group', name: g.name, status: 'error', note: g.parent && key(g.parent) !== 'primary' ? `Parent "${g.parent}" not found` : 'A primary group of your own cannot be added; put it under one of Numera\'s groups', data: g }); break; }
        pending = next;
      }
      nodes('LEDGER').forEach((n, i) => {
        const parent = textOf(n, 'PARENT'); const name = nm(n);
        if (!parent || key(parent) === 'primary') return;   // Tally's Profit & Loss A/c
        const ob = numOf(textOf(n, 'OPENINGBALANCE')) ?? 0;
        const addr = findAll(n, 'ADDRESS').map(a => a.text.trim()).filter(Boolean);
        const names = findAll(n, 'NAME').map(a => a.text.trim()).filter(Boolean);
        addLedger(i + 1, { name, group: parent, alias: names.find(a => key(a) !== key(name)) || null,
          gstin: (textOf(n, 'PARTYGSTIN') || textOf(n, 'LEDGSTREGDETAILS.LIST/GSTIN')).toUpperCase() || null, pan: textOf(n, 'INCOMETAXNUMBER').toUpperCase() || null,
          opening: Number.isNaN(ob) ? NaN : r2(-ob),   // Tally writes debit balances as negative
          credit_days: parseInt(textOf(n, 'BILLCREDITPERIOD')) || null, credit_limit: Math.abs(numOf(textOf(n, 'CREDITLIMIT')) || 0) || null,
          bill_wise: /^yes$/i.test(textOf(n, 'ISBILLWISEON')), phone: textOf(n, 'LEDGERMOBILE') || textOf(n, 'LEDGERPHONE') || null, email: textOf(n, 'EMAIL') || null,
          address: addr.join(', ') || null, pin: textOf(n, 'PINCODE') || null });
      });
      nodes('STOCKITEM').forEach((n, i) => {
        const qty = numOf((textOf(n, 'OPENINGBALANCE').match(/-?[\d,.]+/) || [''])[0]);
        const val = Math.abs(numOf(textOf(n, 'OPENINGVALUE')) || 0); const rate = numOf((textOf(n, 'OPENINGRATE').match(/-?[\d,.]+/) || [''])[0]);
        const igst = findAll(n, 'RATEDETAILS.LIST').find(r => /igst|integrated/i.test(textOf(r, 'GSTRATEDUTYHEAD')));
        const hsn = (textOf(n, 'HSNCODE') || '').replace(/\s/g, '');
        addItem(i + 1, { name: nm(n), unit: textOf(n, 'BASEUNITS'), hsn: hsn || null, is_service: false, group: (() => { const p = textOf(n, 'PARENT'); return p && key(p) !== 'primary' ? p : null; })(),
          gst_rate: igst ? numOf(textOf(igst, 'GSTRATE')) : null, opening_qty: qty ? Math.abs(qty) : null,
          opening_rate: qty ? (rate && rate > 0 ? Math.abs(rate) : r2(val / Math.abs(qty))) : null, godown: textOf(n, 'BATCHALLOCATIONS.LIST/GODOWNNAME') || null,
          sale_rate: null, purchase_rate: null, reorder_level: numOf((textOf(n, 'REORDERBASE').match(/[\d,.]+/) || [''])[0]) || null, code: null });
      });
    } else {
      if (!['csv', 'xlsx', 'txt'].includes(ext)) throw new Bad(ext === 'xls' ? 'Old .xls files cannot be read: save it as .xlsx or CSV' : 'Choose an Excel (.xlsx) or CSV file');
      const grid = ext === 'xlsx' ? await sheetRows(buf) : parseCsv(decode(buf).replace(/^﻿/, ''));
      if (grid.length < 2) throw new Bad('The file needs a header row and at least one row of data');
      const spec = kind === 'ledgers' ? LEDGER_COLS : ITEM_COLS; const col = mapCols(grid[0], spec);
      if (col.name == null) throw new Bad('No Name column found. Download the template to see the column names.');
      const g = (r: string[], f: string) => col[f] == null ? '' : String(r[col[f]] ?? '').trim();
      grid.slice(1).forEach((r, i) => {
        if (kind === 'ledgers') {
          let ob = numOf(g(r, 'opening')); const dc = g(r, 'dc').toLowerCase();
          if (ob != null && !Number.isNaN(ob)) ob = dc.startsWith('cr') ? -Math.abs(ob) : dc.startsWith('dr') ? Math.abs(ob) : ob;
          addLedger(i + 2, { name: g(r, 'name'), group: g(r, 'group'), alias: g(r, 'alias') || null, gstin: g(r, 'gstin').toUpperCase() || null, pan: g(r, 'pan').toUpperCase() || null,
            opening: ob ?? 0, credit_days: parseInt(g(r, 'credit_days')) || null, credit_limit: numOf(g(r, 'credit_limit')) || null, bill_wise: /^(y|yes|true|1)$/i.test(g(r, 'bill_wise')),
            phone: g(r, 'phone') || null, email: g(r, 'email') || null, address: g(r, 'address') || null, city: g(r, 'city') || null, pin: g(r, 'pin') || null });
        } else {
          const qty = numOf(g(r, 'opening_qty')); let rate = numOf(g(r, 'opening_rate')); const val = numOf(g(r, 'opening_value'));
          if (rate == null && qty && val != null && !Number.isNaN(val)) rate = r2(val / qty);
          addItem(i + 2, { name: g(r, 'name'), code: g(r, 'code') || null, hsn: g(r, 'hsn').replace(/\s/g, '') || null, unit: g(r, 'unit'), gst_rate: numOf(g(r, 'gst_rate').replace('%', '')),
            is_service: /^(y|yes|true|1|service|services)$/i.test(g(r, 'service')), sale_rate: numOf(g(r, 'sale_rate')), purchase_rate: numOf(g(r, 'purchase_rate')), reorder_level: numOf(g(r, 'reorder_level')),
            group: g(r, 'group') || null, opening_qty: qty, opening_rate: rate, godown: g(r, 'godown') || null });
        }
      });
    }
    const L = rows.filter(r => r.type === 'ledger' && (r.status === 'new' || r.status === 'opening'));
    const existingOb = r2([...ledgers.values()].filter((l: any) => !L.some(r => r.data.id === l.id)).reduce((a: number, l: any) => a + l.ob, 0));
    const diff = r2(existingOb + L.reduce((a, r) => a + (r.data.opening || 0), 0));
    const count = (s: Status) => rows.filter(r => r.status === s).length;
    return { kind, file: name, rows, counts: { new: count('new'), opening: count('opening'), exists: count('exists'), error: count('error') }, openingDifference: diff };
  }

  app.post('/api/import/preview', { bodyLimit: 12 * 1024 * 1024 }, h(async (req) => { mustEdit(req); const p = await plan(companyOf(req), req.body); return p; }));

  app.post('/api/import/run', { bodyLimit: 12 * 1024 * 1024 }, h(async (req) => {
    mustEdit(req); const c = companyOf(req); const p = await plan(c, req.body);
    const call = async (method: 'POST' | 'PUT', url: string, payload: any) => { const r = await app.inject({ method, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } }); const body = r.body ? JSON.parse(r.body) : {}; if (r.statusCode !== 200) throw new Error(body.error || body.message || 'Refused'); return body; };
    const gid = async (name: string) => (await db.query('select id from account_group where company_id = $1 and lower(name) = lower($2)', [c, name])).rows[0]?.id;
    const done = { created: 0, updated: 0, failed: 0, skipped: 0 }; const results: any[] = [];
    const out = (r: Row, state: string, note = '') => { results.push({ line: r.line, type: r.type, name: r.name, state, note }); };
    for (const r of p.rows) {
      if (r.status === 'exists' || r.status === 'error') { done.skipped++; out(r, 'skipped', r.note); continue; }
      try {
        if (r.type === 'group') await call('POST', '/api/groups', { name: r.data.name, parent_id: await gid(r.data.parent) });
        else if (r.type === 'ledger' && r.status === 'opening') {
          const old = (await db.query('select opening_balance from ledger where id = $1 and company_id = $2', [r.data.id, c])).rows[0];
          await db.query('update ledger set opening_balance = $2, updated_at = now() where id = $1', [r.data.id, r.data.opening]);
          await audit(db, req, 'ledger', r.data.id, 'update', { opening_balance: old.opening_balance }, { opening_balance: r.data.opening, source: 'import' });
          done.updated++; out(r, 'updated', 'Opening balance set'); continue;
        } else if (r.type === 'ledger') {
          const d = r.data;
          await call('POST', '/api/ledgers', { accept_gstin: true, name: d.name, group_id: await gid(d.groupName), alias: d.alias, gstin: d.gstin, pan: d.gstin ? undefined : d.pan, opening: Math.abs(d.opening || 0), opening_dc: (d.opening || 0) < 0 ? 'Cr' : 'Dr',
            credit_days: d.credit_days, credit_limit: d.credit_limit, is_bill_wise: d.bill_wise, contact: Object.fromEntries(Object.entries({ phone: d.phone, email: d.email, address: d.address, city: d.city, pin: d.pin }).filter(([, v]) => v)) });
        } else {
          const d = r.data;
          let group_id: string | null = null;
          if (d.group) group_id = (await db.query('select id from item_group where company_id = $1 and lower(name) = lower($2)', [c, d.group])).rows[0]?.id ?? (await call('POST', '/api/item-groups', { name: d.group })).id;
          const it = await call('POST', '/api/items', { name: d.name, code: d.code, hsn: d.hsn, uqc: d.uqc, is_service: d.is_service, gst_rate: d.gst_rate ?? undefined, sale_rate: d.sale_rate, purchase_rate: d.purchase_rate, reorder_level: d.reorder_level, group_id });
          if (d.opening_qty && !d.is_service) {
            const g = d.godown ? (await db.query('select id from godown where company_id = $1 and lower(name) = lower($2)', [c, d.godown])).rows[0]?.id : undefined;
            try { await call('PUT', '/api/stock/opening', { item_id: it.id, godown_id: g, qty: d.opening_qty, rate: d.opening_rate }); }
            catch (e: any) { done.created++; out(r, 'created', 'Item added; opening stock not set: ' + e.message); continue; }
          }
        }
        done.created++; out(r, 'created');
      } catch (e: any) { done.failed++; out(r, 'failed', e.message); }
    }
    await db.query(`insert into import_run (company_id, user_id, kind, file_name, counts) values ($1,$2,$3,$4,$5)`, [c, req.user.id, p.kind, p.file, done]);
    return { ...done, results, openingDifference: p.openingDifference };
  }));

  app.get('/api/import/runs', h(async (req) => (await db.query(`select r.id, r.kind, r.file_name, r.counts, r.created_at, u.name by from import_run r left join app_user u on u.id = r.user_id
    where r.company_id = $1 order by r.created_at desc limit 20`, [companyOf(req)])).rows));
}
