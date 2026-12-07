// PLT-31 Move from Tally or Busy in one step. The person drops every file they exported (Tally: masters XML and Day Book
// XML, or one XML with both; Busy: account and item masters and the day book as Excel or CSV). Numera works out what each
// file is, shows one preview (masters to add, opening balances, vouchers by type and month, and every problem), then brings
// it all in: masters first, then vouchers in date order. Vouchers come in as accounting entries with their bill-wise
// references; each is remembered by its Tally GUID (or type, number and date), so running the same files again adds
// nothing twice. Stock quantities in old invoices are not replayed: opening stock at the start date carries the stock.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, mustEdit, str, audit } from './common.ts';
import { parseXml, findAll, textOf, type XNode } from '../lib/minixml.ts';
import { parseCsv, sheetRows, decode } from './imports.ts';
import { saveVoucher, voucherType } from './vouchers.ts';

type Source = 'tally' | 'busy';
type FileIn = { file_name: string; content: string };
type Line = { ledger: string; dr: number; cr: number; bills: { ref_type: string; bill_name: string; amount: number }[] };
export type MVoucher = { key: string; line: number; file: string; type: string; base: string | null; number: string; date: string; narration: string; party: string; lines: Line[]; cancelled: boolean; optional: boolean };

const r2 = (n: number) => Math.round(n * 100) / 100;
const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const num = (s: string) => { const m = String(s ?? '').replace(/[,₹\s]/g, '').match(/^-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };

/** Tally and Busy voucher type names to Numera's base types. Types that move only stock or are orders are left out. */
export function baseOf(name: string): string | null {
  const n = key(name);
  if (/(sales|purchase) order|delivery note|receipt note|rejection|stock journal|physical stock|material|job work|memorandum|memo|attendance|payroll|quotation|challan|reversing/.test(n)) return null;
  if (/credit note|sales? return/.test(n)) return 'creditnote';
  if (/debit note|purchases? return/.test(n)) return 'debitnote';
  if (/contra/.test(n)) return 'contra';
  if (/payment/.test(n)) return 'payment';
  if (/receipt/.test(n)) return 'receipt';
  if (/journal|jv/.test(n)) return 'journal';
  if (/sale|invoice/.test(n)) return 'sales';
  if (/purchase|purc/.test(n)) return 'purchase';
  return null;
}
const BILL: Record<string, string> = { 'new ref': 'new', 'agst ref': 'against', 'advance': 'advance', 'on account': 'on_account', 'new': 'new', 'against': 'against', 'agst': 'against', 'on a/c': 'on_account' };

/** Dates as Tally (20260415), Busy and people write them (15-04-2026, 15/04/2026, 2026-04-15, 15-Apr-2026). */
export function dateOf(s: string): string | null {
  const t = String(s ?? '').trim(); let m;
  if ((m = t.match(/^(\d{4})(\d{2})(\d{2})$/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  if ((m = t.match(/^(\d{1,2})[-/. ]([a-z]{3})[a-z]*[-/. ](\d{2,4})$/i))) { const mo = MON.indexOf(m[2].toLowerCase()) + 1; if (!mo) return null; const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}

/** Vouchers in a Tally XML export (Day Book, or a full data export). Tally writes debits as negative amounts. */
export function tallyVouchers(x: XNode, file: string): MVoucher[] {
  const out: MVoucher[] = [];
  findAll(x, 'VOUCHER').forEach((v, i) => {
    const type = v.attrs.VCHTYPE || textOf(v, 'VOUCHERTYPENAME');
    const kids = (n: XNode, tags: string[]) => n.children.filter(c => tags.includes(c.tag));
    const entries: XNode[] = [...kids(v, ['ALLLEDGERENTRIES.LIST', 'LEDGERENTRIES.LIST'])];
    for (const inv of kids(v, ['ALLINVENTORYENTRIES.LIST', 'INVENTORYENTRIES.LIST'])) entries.push(...kids(inv, ['ACCOUNTINGALLOCATIONS.LIST']));
    const lines: Line[] = [];
    for (const e of entries) {
      const ledger = (e.children.find(c => c.tag === 'LEDGERNAME')?.text || '').trim(); const amt = num(e.children.find(c => c.tag === 'AMOUNT')?.text || '0');
      if (!ledger || !amt) continue;
      const bills = kids(e, ['BILLALLOCATIONS.LIST']).map(b => ({ ref_type: BILL[key(textOf(b, 'BILLTYPE'))] || 'new', bill_name: textOf(b, 'NAME'), amount: r2(Math.abs(num(textOf(b, 'AMOUNT')))) }))
        .filter(b => b.amount > 0 && (b.bill_name || b.ref_type === 'on_account'));
      lines.push({ ledger, dr: amt < 0 ? r2(-amt) : 0, cr: amt > 0 ? r2(amt) : 0, bills });
    }
    const number = textOf(v, 'VOUCHERNUMBER'); const date = dateOf(textOf(v, 'DATE')) || '';
    out.push({ key: textOf(v, 'GUID') || `${type}|${number}|${date}`, line: i + 1, file, type, base: baseOf(type), number, date, narration: textOf(v, 'NARRATION'), party: textOf(v, 'PARTYLEDGERNAME'),
      lines, cancelled: /^yes$/i.test(textOf(v, 'ISCANCELLED')), optional: /^yes$/i.test(textOf(v, 'ISOPTIONAL')) });
  });
  return out;
}

const VCH_COLS: Record<string, string[]> = {
  date: ['date', 'vchdate', 'voucherdate', 'billdate'], type: ['vchtype', 'vouchertype', 'type', 'vchseries'], number: ['vchno', 'voucherno', 'vchbillno', 'billno', 'number', 'vouchernumber'],
  account: ['account', 'accountname', 'particulars', 'ledger', 'ledgername', 'party'], dr: ['debit', 'dr', 'debitamt', 'dramount', 'debitrs', 'amountdr'], cr: ['credit', 'cr', 'creditamt', 'cramount', 'creditrs', 'amountcr'],
  narration: ['narration', 'remarks', 'shortnarration', 'longnarration'], bill: ['billref', 'reference', 'refno', 'againstbill', 'billreference'], reftype: ['reftype', 'billtype', 'method'],
};
/** A Busy day book (or any voucher list) from Excel or CSV: one row per ledger line; rows of one voucher share date, type
 *  and number, or leave them blank under the first row. */
export function sheetVouchers(grid: string[][], file: string): MVoucher[] {
  const head = grid[0].map(x => norm(String(x ?? '')));
  const col: Record<string, number> = {}; for (const [f, names] of Object.entries(VCH_COLS)) { const i = head.findIndex(x => names.includes(x)); if (i >= 0) col[f] = i; }
  if (col.account == null || col.dr == null || col.cr == null) throw new Bad(`${file}: a voucher list needs Account, Debit and Credit columns`);
  const g = (r: string[], f: string) => col[f] == null ? '' : String(r[col[f]] ?? '').trim();
  const out: MVoucher[] = []; let cur: MVoucher | null = null;
  grid.slice(1).forEach((r, i) => {
    const d = g(r, 'date'), t = g(r, 'type'), n = g(r, 'number');
    if (/^(total|grand total)/i.test(g(r, 'account'))) return;
    const start = !cur || ((d || t || n) && (dateOf(d) !== cur.date || (t && t !== cur.type) || (n && n !== cur.number)));
    if (start) { const date = dateOf(d) || cur?.date || ''; const type = t || cur?.type || '';
      cur = { key: `${type}|${n}|${date}`, line: i + 2, file, type, base: baseOf(type), number: n, date, narration: g(r, 'narration'), party: '', lines: [], cancelled: false, optional: false }; out.push(cur); }
    const dr = r2(Math.abs(num(g(r, 'dr')))), cr = r2(Math.abs(num(g(r, 'cr')))); const acc = g(r, 'account');
    if (!cur!.narration && g(r, 'narration')) cur!.narration = g(r, 'narration');
    if (!acc || (!dr && !cr)) return;
    const bill = g(r, 'bill'); const rt = BILL[key(g(r, 'reftype'))] || (bill ? 'new' : '');
    cur!.lines.push({ ledger: acc, dr: dr > cr ? r2(dr - cr) : 0, cr: cr > dr ? r2(cr - dr) : 0, bills: bill && rt ? [{ ref_type: rt, bill_name: bill, amount: Math.abs(r2(dr - cr)) }] : [] });
  });
  return out;
}

/** What a file holds: masters (and which kind for the import screen), vouchers, or both. */
async function classify(f: FileIn, source: Source) {
  const name = str(f.file_name, 200); const ext = (name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  if (typeof f.content !== 'string' || !f.content) throw new Bad(`${name || 'A file'} is empty`);
  const buf = Buffer.from(f.content, 'base64'); if (buf.length > 20 * 1024 * 1024) throw new Bad(`${name} is over 20 MB; export one year at a time`);
  if (ext === 'xml') {
    const x = parseXml(decode(buf));
    const masters = ['GROUP', 'LEDGER', 'STOCKITEM'].some(t => findAll(x, t).length > 0);
    const vouchers = tallyVouchers(x, name);
    if (!masters && !vouchers.length) throw new Bad(`${name}: no Tally masters or vouchers found in this XML`);
    return { name, content: f.content, masters: masters ? 'tally' : null, vouchers };
  }
  if (!['xlsx', 'csv', 'txt'].includes(ext)) throw new Bad(`${name}: ${ext === 'xls' ? 'old .xls files cannot be read; save it as .xlsx or CSV' : source === 'tally' ? 'export from Tally as XML' : 'export from Busy as Excel (.xlsx) or CSV'}`);
  const grid = ext === 'xlsx' ? await sheetRows(buf) : parseCsv(decode(buf).replace(/^﻿/, ''));
  if (grid.length < 2) throw new Bad(`${name}: needs a header row and at least one row`);
  const head = grid[0].map(x => norm(String(x ?? '')));
  const has = (names: string[]) => head.some(x => names.includes(x));
  if (has(VCH_COLS.dr) && has(VCH_COLS.cr) && (has(VCH_COLS.type) || has(VCH_COLS.number))) return { name, content: f.content, masters: null, vouchers: sheetVouchers(grid, name) };
  const items = has(['hsn', 'hsncode', 'hsnsac', 'itemname', 'stockitem', 'unit', 'uom', 'baseunit']);
  return { name, content: f.content, masters: items ? 'items' : 'ledgers', vouchers: [] as MVoucher[] };
}

export function registerMigrate(app: FastifyInstance, db: pg.Pool) {
  const inject = async (req: any, url: string, payload: any) => {
    const r = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = r.body ? JSON.parse(r.body) : {}; if (r.statusCode !== 200) throw new Bad(body.error || 'Refused', r.statusCode); return body;
  };

  /** Reads every file and checks every voucher, without saving anything. */
  async function plan(req: any, b: any) {
    const c = companyOf(req);
    const source: Source = b?.source === 'busy' ? 'busy' : b?.source === 'tally' ? 'tally' : (() => { throw new Bad('Choose Tally or Busy'); })();
    const files: FileIn[] = Array.isArray(b?.files) ? b.files : []; if (!files.length) throw new Bad('Choose the files you exported'); if (files.length > 12) throw new Bad('Up to 12 files at a time');
    const parts = []; for (const f of files) parts.push(await classify(f, source));
    // masters: the Import Data preview for each masters file
    const masters: any[] = [];
    for (const p of parts.filter(p => p.masters)) { const pv = await inject(req, '/api/import/preview', { kind: p.masters, file_name: p.name, content: p.content }); masters.push({ file: p.name, kind: p.masters, counts: pv.counts, openingDifference: pv.openingDifference, rows: pv.rows }); }
    const willExist = new Set<string>((await db.query('select name, alias from ledger where company_id = $1', [c])).rows.flatMap((l: any) => [key(l.name), l.alias ? key(l.alias) : '']).filter(Boolean));
    for (const m of masters) for (const r of m.rows) if (r.type === 'ledger' && r.status !== 'error') willExist.add(key(r.name));
    const books = (await db.query(`select to_char(min(starts_on),'YYYY-MM-DD') f, to_char(company_lock_date($1),'YYYY-MM-DD') lock from fiscal_year where company_id = $1`, [c])).rows[0];
    const done = new Set((await db.query('select source_key from import_voucher_map where company_id = $1 and source = $2', [c, source])).rows.map((r: any) => r.source_key));
    const seen = new Set<string>();
    const all = parts.flatMap(p => p.vouchers).sort((a, b) => a.date.localeCompare(b.date) || a.line - b.line);
    const rows = all.map(v => {
      let status = 'new'; const p: string[] = [];
      if (v.cancelled || v.optional) { status = 'skip'; p.push(v.cancelled ? 'Cancelled in ' + (source === 'tally' ? 'Tally' : 'Busy') : 'Optional voucher (outside the books)'); }
      else if (!v.base) { status = 'skip'; p.push(`"${v.type || 'No type'}" moves only stock or is an order; not brought in`); }
      else if (done.has(v.key) || seen.has(v.key)) { status = 'exists'; p.push(done.has(v.key) ? 'Brought in earlier' : 'Appears twice'); }
      else {
        if (!v.date) p.push('No date');
        else if (books.f && v.date < books.f) p.push(`Before the books start (${books.f.split('-').reverse().join('-')})`);
        else if (books.lock && v.date <= books.lock) p.push('In a locked period');
        const dr = r2(v.lines.reduce((a, l) => a + l.dr, 0)), cr = r2(v.lines.reduce((a, l) => a + l.cr, 0));
        if (v.lines.length < 2) p.push('Needs at least two ledger lines');
        else if (Math.abs(dr - cr) > 0.01) p.push(`Debit ${dr} and credit ${cr} differ`);
        const missing = [...new Set(v.lines.map(l => l.ledger).filter(n => !willExist.has(key(n))))];
        if (missing.length) p.push(`Ledger${missing.length > 1 ? 's' : ''} not found: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}`);
        if (p.length) status = 'error';
      }
      seen.add(v.key);
      const amount = r2(v.lines.reduce((a, l) => a + l.dr, 0));
      return { line: v.line, file: v.file, key: v.key, type: v.type, base: v.base, number: v.number, date: v.date, party: v.party || v.lines[0]?.ledger || '', amount, status, note: p.join('; ') };
    });
    const by = (f: (r: any) => string) => { const m = new Map<string, { n: number; amount: number }>(); for (const r of rows.filter(r => r.status === 'new')) { const k = f(r); const x = m.get(k) || { n: 0, amount: 0 }; x.n++; x.amount = r2(x.amount + r.amount); m.set(k, x); } return [...m.entries()].map(([k, x]) => ({ k, ...x })).sort((a, b) => a.k.localeCompare(b.k)); };
    const count = (s: string) => rows.filter(r => r.status === s).length;
    const dates = rows.filter(r => r.status === 'new').map(r => r.date).sort();
    return { source, files: parts.map(p => ({ name: p.name, masters: p.masters, vouchers: p.vouchers.length })), masters: masters.map(m => ({ ...m, rows: m.rows })),
      vouchers: { rows, counts: { new: count('new'), exists: count('exists'), skip: count('skip'), error: count('error') }, byType: by(r => r.type), byMonth: by(r => r.date.slice(0, 7)), from: dates[0] || null, to: dates[dates.length - 1] || null },
      openingDifference: masters.length ? masters[masters.length - 1].openingDifference : null, all, parts };
  }

  app.post('/api/migrate/preview', { bodyLimit: 60 * 1024 * 1024 }, h(async (req) => {
    mustEdit(req); const p = await plan(req, req.body); const { all, parts, ...rest } = p; void all; void parts; return rest;
  }));

  app.post('/api/migrate/run', { bodyLimit: 60 * 1024 * 1024 }, h(async (req) => {
    mustEdit(req); const c = companyOf(req); const p = await plan(req, req.body);
    const run = (await db.query(`insert into import_run (company_id, user_id, kind, file_name, source, counts) values ($1,$2,'migration',$3,$4,'{}') returning id`,
      [c, req.user.id, p.files.map(f => f.name).join(', ').slice(0, 400), p.source])).rows[0].id;
    // 1. masters, through the same import as Import Data
    const masters: any[] = [];
    for (const part of p.parts.filter(x => x.masters)) { const r = await inject(req, '/api/import/run', { kind: part.masters, file_name: part.name, content: part.content }); masters.push({ file: part.name, created: r.created, updated: r.updated, skipped: r.skipped, failed: r.failed }); }
    // 2. vouchers in date order, each in its own transaction so one bad voucher does not stop the rest
    const led = new Map<string, any>(); for (const l of (await db.query('select id, name, alias, is_bill_wise from ledger where company_id = $1', [c])).rows) { led.set(key(l.name), l); if (l.alias && !led.has(key(l.alias))) led.set(key(l.alias), l); }
    const types = new Map<string, any>(); const typeFor = async (base: string) => { if (!types.has(base)) types.set(base, await voucherType(db, c, base)); return types.get(base); };
    const byKey = new Map(p.all.map(v => [v.key, v]));
    const done = { created: 0, skipped: 0, failed: 0, onAccount: 0 }; const results: any[] = [];
    for (const r of p.vouchers.rows) {
      if (r.status !== 'new') { done.skipped++; continue; }
      const v = byKey.get(r.key)!;
      const body = (asOnAccount: boolean) => ({ date: v.date, ref_no: v.number || null, narration: [v.narration, `${p.source === 'tally' ? 'Tally' : 'Busy'} ${v.type} ${v.number}`.trim()].filter(Boolean).join(' · ').slice(0, 1000), status: 'posted',
        lines: v.lines.map(l => { const L = led.get(key(l.ledger)); const amt = l.dr || l.cr;
          const bills = L?.is_bill_wise ? (l.bills.length ? l.bills.map(b => ({ ...b, ref_type: asOnAccount && b.ref_type === 'against' ? 'on_account' : b.ref_type })) : []) : [];
          const sum = r2(bills.reduce((a, b) => a + b.amount, 0)); if (bills.length && Math.abs(sum - amt) > 0.004) bills.push({ ref_type: 'on_account', bill_name: '', amount: r2(amt - sum) });
          return { ledger_id: L?.id, dr: l.dr, cr: l.cr, bills: bills.filter(b => b.amount > 0) }; }) });
      const save = async (onAcc: boolean) => { const cl = await db.connect();
        try { await cl.query('begin'); const t = await typeFor(v.base!); const s = await saveVoucher(cl, req, c, t, body(onAcc), null);
          await cl.query('insert into import_voucher_map (company_id, source, source_key, voucher_id, run_id) values ($1,$2,$3,$4,$5)', [c, p.source, v.key, s.id, run]);
          await audit(cl, req, 'voucher', s.id, 'insert', null, { number: s.number, date: v.date, type: v.base, status: 'posted', source: p.source, source_no: v.number }); await cl.query('commit'); return s; }
        catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } };
      try { const s = await save(false); done.created++; results.push({ ...r, state: 'created', number: s.number }); }
      catch (e: any) {
        // A payment against a bill from before the start date: that bill is in the opening balance, not a voucher; keep it on account.
        if (/no pending bill|settled from the other side|is pending on bill/.test(e.message)) {
          try { const s = await save(true); done.created++; done.onAccount++; results.push({ ...r, state: 'created', number: s.number, note: 'Bill reference kept on account (the bill is in the opening balance)' }); continue; } catch (e2: any) { e = e2; }
        }
        done.failed++; results.push({ ...r, state: 'failed', note: e.message });
      }
    }
    const detail = { masters, vouchers: done, from: p.vouchers.from, to: p.vouchers.to };
    await db.query('update import_run set counts = $2, detail = $3 where id = $1', [run, JSON.stringify({ created: done.created + masters.reduce((a, m) => a + m.created, 0), updated: masters.reduce((a, m) => a + m.updated, 0), skipped: done.skipped, failed: done.failed + masters.reduce((a, m) => a + m.failed, 0) }), JSON.stringify(detail)]);
    await audit(db, req, 'import_run', run, 'insert', null, { source: p.source, ...detail });
    const tb = (await db.query(`select coalesce(sum(opening_balance),0)::float ob from ledger where company_id = $1`, [c])).rows[0].ob;
    return { id: run, masters, vouchers: done, results: results.filter(x => x.state === 'failed' || x.note).slice(0, 500), openingDifference: r2(tb) };
  }));

  /** Undo the vouchers of one migration run: each is cancelled (kept in the edit log), so a corrected export can be run again. */
  app.post('/api/migrate/runs/:id/undo', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const run = (await db.query(`select id from import_run where id = $1 and company_id = $2 and kind = 'migration'`, [req.params.id, c])).rows[0]; if (!run) throw new Bad('No such migration', 404);
    const vs = (await db.query(`select m.voucher_id, v.status from import_voucher_map m join voucher v on v.id = m.voucher_id where m.run_id = $1`, [run.id])).rows;
    let cancelled = 0; const failed: string[] = [];
    for (const v of vs) { if (v.status !== 'cancelled') { try { await inject(req, `/api/vouchers/${v.voucher_id}/cancel`, { reason: 'Migration undone' }); cancelled++; } catch (e: any) { failed.push(e.message); continue; } } }
    await db.query(`delete from import_voucher_map where run_id = $1 and voucher_id in (select id from voucher where status = 'cancelled')`, [run.id]);
    await audit(db, req, 'import_run', run.id, 'update', null, { undone: cancelled });
    return { cancelled, failed };
  }));

  app.get('/api/migrate/runs', h(async (req) => (await db.query(`select r.id, r.source, r.file_name, r.counts, r.detail, r.created_at, u.name by,
      (select count(*)::int from import_voucher_map m where m.run_id = r.id) vouchers
    from import_run r left join app_user u on u.id = r.user_id where r.company_id = $1 and r.kind = 'migration' order by r.created_at desc limit 20`, [companyOf(req)])).rows));
}
