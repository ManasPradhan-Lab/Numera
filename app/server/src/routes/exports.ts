// PLT-18 Export: any report table to Excel (.xlsx) or JSON, and masters and vouchers to Excel, CSV, JSON or Tally XML.
// The Tally XML can be imported into TallyPrime (Gateway of Tally › Import › Masters / Transactions), so books kept in
// Numera can go to a CA who works in Tally; Numera's own import reads the same file back.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import ExcelJS from 'exceljs';
import { Bad, companyOf, h, str } from './common.ts';

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = (n: number) => Math.round(n * 100) / 100;
const amt = (n: number) => r2(n).toFixed(2);
const fileName = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'numera';
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
/** Numera's group names that differ from Tally's. */
const TO_TALLY_GROUP: Record<string, string> = { 'Share Capital': 'Capital Account' };
const TALLY_VCH: Record<string, string> = { sales: 'Sales', purchase: 'Purchase', receipt: 'Receipt', payment: 'Payment', contra: 'Contra', journal: 'Journal', revjournal: 'Journal', creditnote: 'Credit Note', debitnote: 'Debit Note', memo: 'Memorandum' };

type Sheet = { name: string; header: string[]; rows: unknown[][] };

/** Excel workbook: bold frozen header, numbers as numbers in Indian digit grouping, column widths to fit. */
async function xlsx(title: string, sheets: Sheet[]) {
  const wb = new ExcelJS.Workbook(); wb.creator = 'Numera'; wb.created = new Date();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet');
    ws.addRow(s.header).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }];
    for (const r of s.rows) ws.addRow(r.map(v => {
      if (typeof v === 'number') return v;
      if (typeof v === 'string') { const t = v.replace(/,/g, '').trim(); if (/^-?\d+(\.\d+)?$/.test(t) && t.length < 16 && !/^0\d/.test(t)) return Number(t); if (/^\(\d+(\.\d+)?\)$/.test(t)) return -Number(t.slice(1, -1)); }
      return v ?? null;
    }));
    s.header.forEach((_, i) => {
      const col = ws.getColumn(i + 1); let w = 8;
      col.eachCell({ includeEmpty: false }, c => { w = Math.max(w, Math.min(60, String(c.value ?? '').length + 2)); if (typeof c.value === 'number' && !Number.isInteger(c.value)) c.numFmt = '#,##,##0.00'; });
      col.width = w;
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const csvText = (s: Sheet) => '﻿' + [s.header, ...s.rows].map(r => r.map(v => { const t = v == null ? '' : String(v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(',')).join('\r\n');
const toObjects = (s: Sheet) => s.rows.map(r => Object.fromEntries(s.header.map((k, i) => [k, r[i] ?? null])));
const envelope = (company: string, report: string, body: string) => `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
 <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
 <BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>${report}</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${esc(company)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC>
 <REQUESTDATA>
${body} </REQUESTDATA></IMPORTDATA></BODY>
</ENVELOPE>
`;

export function registerExports(app: FastifyInstance, db: pg.Pool) {
  const companyName = async (c: string) => (await db.query('select name from company where id = $1', [c])).rows[0]?.name || 'Company';

  async function groups(c: string) {
    return (await db.query(`select g.name, p.name parent, g.code from account_group g left join account_group p on p.id = g.parent_id where g.company_id = $1 order by g.code is null, p.name nulls first, g.name`, [c])).rows;
  }
  async function ledgers(c: string) {
    return (await db.query(`select l.name, l.alias, g.name grp, l.opening_balance::float ob, l.gstin, l.pan, l.state_code, l.is_bill_wise, l.credit_days, l.credit_limit::float credit_limit,
      l.contact, l.msme_type, l.udyam_no, l.system_code from ledger l left join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active order by g.name, l.name`, [c])).rows;
  }
  async function items(c: string) {
    return (await db.query(`select i.name, i.code, i.hsn, i.uqc, i.is_service, ig.name grp, i.sale_rate::float sale_rate, i.purchase_rate::float purchase_rate, i.reorder_level::float reorder_level,
      (select t.gst_rate::float from item_tax t where t.item_id = i.id order by t.valid_from desc limit 1) gst_rate,
      (select sum(m.qty)::float from stock_move m where m.item_id = i.id and m.kind = 'opening') open_qty,
      (select sum(m.value)::float from stock_move m where m.item_id = i.id and m.kind = 'opening') open_value,
      (select g.name from stock_move m join godown g on g.id = m.godown_id where m.item_id = i.id and m.kind = 'opening' limit 1) godown
      from item i left join item_group ig on ig.id = i.group_id where i.company_id = $1 and i.is_active order by i.name`, [c])).rows;
  }
  async function vouchers(c: string, from: string, to: string) {
    const vs = (await db.query(`select v.id, to_char(v.date,'YYYY-MM-DD') date, v.number, vt.name type, vt.base_type, p.name party, v.ref_no, v.narration
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
      where v.company_id = $1 and v.status = 'posted' and v.date between $2 and $3 order by v.date, v.number`, [c, from, to])).rows;
    const ls = (await db.query(`select l.voucher_id, l.line_no, g.name ledger, l.dr::float dr, l.cr::float cr, l.narration from voucher_line l join ledger g on g.id = l.ledger_id
      where l.voucher_id = any($1) order by l.voucher_id, l.line_no`, [vs.map((v: any) => v.id)])).rows;
    for (const v of vs) v.lines = ls.filter((l: any) => l.voucher_id === v.id).map(({ voucher_id, ...l }: any) => l);
    return vs;
  }

  const sheetsFor = async (c: string, what: string, q: any): Promise<Sheet[]> => {
    if (what === 'groups') { const g = await groups(c); return [{ name: 'Groups', header: ['Name', 'Under'], rows: g.map((x: any) => [x.name, x.parent || 'Primary']) }]; }
    if (what === 'ledgers') { const l = await ledgers(c); return [{ name: 'Ledgers', header: ['Name', 'Group', 'Alias', 'GSTIN', 'PAN', 'State', 'Opening Balance', 'Dr/Cr', 'Bill-wise', 'Credit Days', 'Credit Limit', 'Phone', 'Email', 'Address', 'City', 'PIN', 'MSME'],
      rows: l.map((x: any) => [x.name, x.grp, x.alias, x.gstin, x.pan, x.state_code, Math.abs(x.ob), x.ob ? (x.ob > 0 ? 'Dr' : 'Cr') : '', x.is_bill_wise ? 'Yes' : 'No', x.credit_days, x.credit_limit,
        x.contact?.phone, x.contact?.email, x.contact?.address, x.contact?.city, x.contact?.pin, x.msme_type]) }]; }
    if (what === 'items') { const i = await items(c); return [{ name: 'Items', header: ['Name', 'Code', 'HSN', 'Unit', 'GST Rate', 'Service', 'Sale Rate', 'Purchase Rate', 'Reorder Level', 'Group', 'Opening Qty', 'Opening Rate', 'Godown'],
      rows: i.map((x: any) => [x.name, x.code, x.hsn, x.uqc, x.gst_rate, x.is_service ? 'Yes' : 'No', x.sale_rate, x.purchase_rate, x.reorder_level, x.grp, x.open_qty, x.open_qty ? r2(x.open_value / x.open_qty) : null, x.godown]) }]; }
    if (what === 'vouchers') {
      const v = await vouchers(c, q.from, q.to);
      return [{ name: 'Vouchers', header: ['Date', 'Type', 'Number', 'Party', 'Reference', 'Ledger', 'Debit', 'Credit', 'Narration'],
        rows: v.flatMap((x: any) => x.lines.map((l: any, i: number) => [x.date, x.type, x.number, i ? '' : x.party, i ? '' : x.ref_no, l.ledger, l.dr || null, l.cr || null, i ? l.narration : (x.narration || l.narration)])) }];
    }
    throw new Bad('Choose what to export');
  };

  async function tallyXml(c: string, what: string, q: any) {
    const out: string[] = [];
    if (what === 'masters' || what === 'groups') for (const g of await groups(c)) if (!g.code)
      out.push(`  <TALLYMESSAGE xmlns:UDF="TallyUDF"><GROUP NAME="${esc(g.name)}" ACTION="Create"><NAME.LIST><NAME>${esc(g.name)}</NAME></NAME.LIST><PARENT>${esc(TO_TALLY_GROUP[g.parent] || g.parent)}</PARENT></GROUP></TALLYMESSAGE>`);
    if (what === 'masters' || what === 'ledgers') for (const l of await ledgers(c)) {
      if (l.system_code === 'pl') continue;
      const ct = l.contact || {}; const addr = [ct.address, ct.city].filter(Boolean);
      out.push(`  <TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="${esc(l.name)}" ACTION="Create"><NAME.LIST><NAME>${esc(l.name)}</NAME>${l.alias ? `<NAME>${esc(l.alias)}</NAME>` : ''}</NAME.LIST>`
        + `<PARENT>${esc(TO_TALLY_GROUP[l.grp] || l.grp)}</PARENT>${addr.length ? `<ADDRESS.LIST TYPE="String">${addr.map(a => `<ADDRESS>${esc(a)}</ADDRESS>`).join('')}</ADDRESS.LIST>` : ''}`
        + `${ct.pin ? `<PINCODE>${esc(ct.pin)}</PINCODE>` : ''}${ct.phone ? `<LEDGERMOBILE>${esc(ct.phone)}</LEDGERMOBILE>` : ''}${ct.email ? `<EMAIL>${esc(ct.email)}</EMAIL>` : ''}`
        + `${l.gstin ? `<GSTREGISTRATIONTYPE>Regular</GSTREGISTRATIONTYPE><PARTYGSTIN>${esc(l.gstin)}</PARTYGSTIN>` : ''}${l.pan ? `<INCOMETAXNUMBER>${esc(l.pan)}</INCOMETAXNUMBER>` : ''}`
        + `<ISBILLWISEON>${l.is_bill_wise ? 'Yes' : 'No'}</ISBILLWISEON>${l.credit_days ? `<BILLCREDITPERIOD>${l.credit_days} Days</BILLCREDITPERIOD>` : ''}${l.credit_limit ? `<CREDITLIMIT>${amt(-l.credit_limit)}</CREDITLIMIT>` : ''}`
        + `<OPENINGBALANCE>${amt(-l.ob)}</OPENINGBALANCE></LEDGER></TALLYMESSAGE>`);   // Tally writes debit balances as negative
    }
    if (what === 'masters' || what === 'items') {
      const its = await items(c);
      for (const u of [...new Set(its.map((i: any) => i.uqc).filter(Boolean))]) out.push(`  <TALLYMESSAGE xmlns:UDF="TallyUDF"><UNIT NAME="${esc(u)}" ACTION="Create"><NAME>${esc(u)}</NAME><ISSIMPLEUNIT>Yes</ISSIMPLEUNIT><DECIMALPLACES>2</DECIMALPLACES></UNIT></TALLYMESSAGE>`);
      for (const g of [...new Set(its.map((i: any) => i.grp).filter(Boolean))]) out.push(`  <TALLYMESSAGE xmlns:UDF="TallyUDF"><STOCKGROUP NAME="${esc(g)}" ACTION="Create"><NAME.LIST><NAME>${esc(g)}</NAME></NAME.LIST><PARENT/></STOCKGROUP></TALLYMESSAGE>`);
      for (const i of its) {
        if (i.is_service) continue;   // Tally keeps services as ledgers, not stock items
        const gst = i.gst_rate != null ? `<GSTDETAILS.LIST><APPLICABLEFROM>20170701</APPLICABLEFROM><CALCULATIONTYPE>On Value</CALCULATIONTYPE>${i.hsn ? `<HSNCODE>${esc(i.hsn)}</HSNCODE>` : ''}<TAXABILITY>${i.gst_rate ? 'Taxable' : 'Exempt'}</TAXABILITY>`
          + `<STATEWISEDETAILS.LIST><STATENAME>&#4; Any</STATENAME>${[['CGST', i.gst_rate / 2], ['SGST/UTGST', i.gst_rate / 2], ['IGST', i.gst_rate]].map(([h, r]) => `<RATEDETAILS.LIST><GSTRATEDUTYHEAD>${h}</GSTRATEDUTYHEAD><GSTRATEVALUATIONTYPE>Based on Value</GSTRATEVALUATIONTYPE><GSTRATE>${r}</GSTRATE></RATEDETAILS.LIST>`).join('')}</STATEWISEDETAILS.LIST></GSTDETAILS.LIST>` : '';
        const op = i.open_qty ? `<OPENINGBALANCE> ${i.open_qty} ${esc(i.uqc)}</OPENINGBALANCE><OPENINGVALUE>${amt(-i.open_value)}</OPENINGVALUE><OPENINGRATE>${amt(i.open_value / i.open_qty)}/${esc(i.uqc)}</OPENINGRATE>` : '';
        out.push(`  <TALLYMESSAGE xmlns:UDF="TallyUDF"><STOCKITEM NAME="${esc(i.name)}" ACTION="Create"><NAME.LIST><NAME>${esc(i.name)}</NAME></NAME.LIST><PARENT>${esc(i.grp || '')}</PARENT><BASEUNITS>${esc(i.uqc || 'NOS')}</BASEUNITS>${gst}${op}</STOCKITEM></TALLYMESSAGE>`);
      }
    }
    if (what === 'vouchers') for (const v of await vouchers(c, q.from, q.to)) {
      const t = TALLY_VCH[v.base_type] || 'Journal';
      out.push(`  <TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="${t}" ACTION="Create"><DATE>${v.date.replaceAll('-', '')}</DATE><VOUCHERTYPENAME>${t}</VOUCHERTYPENAME><VOUCHERNUMBER>${esc(v.number)}</VOUCHERNUMBER>`
        + `${v.party ? `<PARTYLEDGERNAME>${esc(v.party)}</PARTYLEDGERNAME>` : ''}${v.ref_no ? `<REFERENCE>${esc(v.ref_no)}</REFERENCE>` : ''}${v.narration ? `<NARRATION>${esc(v.narration)}</NARRATION>` : ''}`
        + v.lines.map((l: any) => `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${esc(l.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${l.dr ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE><AMOUNT>${amt(l.dr ? -l.dr : l.cr)}</AMOUNT></ALLLEDGERENTRIES.LIST>`).join('')
        + `</VOUCHER></TALLYMESSAGE>`);
    }
    return envelope(await companyName(c), what === 'vouchers' ? 'Vouchers' : 'All Masters', out.join('\n') + '\n');
  }

  /** Masters and vouchers: what = groups | ledgers | items | masters (Tally only) | vouchers; format = xlsx | csv | json | xml. */
  app.get('/api/export/:what', h(async (req, reply) => {
    const c = companyOf(req); const what = String(req.params.what); const format = String(req.query?.format || 'xlsx');
    const q = { from: isDate(req.query?.from) ? req.query.from : '1900-01-01', to: isDate(req.query?.to) ? req.query.to : '2999-12-31' };
    if (!['groups', 'ledgers', 'items', 'masters', 'vouchers'].includes(what)) throw new Bad('Choose what to export');
    if (!['xlsx', 'csv', 'json', 'xml'].includes(format)) throw new Bad('Choose Excel, CSV, JSON or Tally XML');
    if (what === 'masters' && format !== 'xml') throw new Bad('All masters together are exported as Tally XML; choose one kind for Excel, CSV or JSON');
    const base = `${fileName(await companyName(c))}-${what}${what === 'vouchers' && req.query?.from ? `-${q.from}-to-${q.to}` : ''}`;
    const send = (body: string | Buffer, type: string, ext: string) => { reply.header('content-type', type).header('content-disposition', `attachment; filename="${base}.${ext}"`); return reply.send(body); };
    if (format === 'xml') return send(await tallyXml(c, what, q), 'application/xml; charset=utf-8', 'xml');
    if (format === 'json') {
      const data = what === 'groups' ? await groups(c) : what === 'ledgers' ? await ledgers(c) : what === 'items' ? await items(c) : await vouchers(c, q.from, q.to);
      return send(JSON.stringify({ company: await companyName(c), exported_at: new Date().toISOString(), [what]: data.map(({ id, code, system_code, ...x }: any) => x) }, null, 1), 'application/json; charset=utf-8', 'json');
    }
    const sheets = await sheetsFor(c, what, q);
    if (format === 'csv') return send(csvText(sheets[0]), 'text/csv; charset=utf-8', 'csv');
    return send(await xlsx(base, sheets), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx');
  }));

  /** Any report table on screen to an Excel workbook (the screens send the same rows they put in CSV). */
  app.post('/api/export/table', { bodyLimit: 20 * 1024 * 1024 }, h(async (req, reply) => {
    companyOf(req); const b = req.body || {};
    const rows: unknown[][] = Array.isArray(b.rows) ? b.rows.filter(Array.isArray) : [];
    if (!rows.length) throw new Bad('Nothing to export');
    if (rows.length > 200000) throw new Bad('Too many rows for one sheet; narrow the period');
    const name = str(b.name, 80) || 'Report';
    const buf = await xlsx(name, [{ name, header: rows[0].map(v => String(v ?? '')), rows: rows.slice(1) }]);
    reply.header('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('content-disposition', `attachment; filename="${fileName(name)}.xlsx"`);
    return reply.send(buf);
  }));
}
