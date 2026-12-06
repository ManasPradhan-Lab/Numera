// PLT-18 Export: masters and vouchers to Excel, CSV, JSON and Tally XML; report tables to Excel; Tally XML reads back in.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>, T: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner'); T = await signedIn('owner');
  // signedIn keeps its token private; read it back from a request it makes.
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  const sub = ok(await S.call('POST', '/api/groups', { name: 'Pune Customers', parent_id: await S.group('sd') })).id;
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Mehta & Sons', alias: 'MEHTA', group_id: sub, gstin: '27AAPFU0939F1ZV', is_bill_wise: true, credit_days: 30, opening: 75000, opening_dc: 'Dr', contact: { pin: '400053', city: 'Mumbai' } })).id;
  id.cap = ok(await S.call('POST', '/api/ledgers', { name: 'Capital A/c Owner', group_id: await S.group('cap'), opening: 200000, opening_dc: 'Cr' })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Tile 600x600', hsn: '6907', uqc: 'BOX', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.item, qty: 40, rate: 700 }));
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.cus, lines: [{ item_id: id.item, qty: 10, rate: 1000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-06-12', lines: [{ ledger_id: id.bank, dr: 5000 }, { ledger_id: id.cus, cr: 5000 }] }));
});
after(async () => { await S.done(); await T.done(); });

test('export: ledgers and items to Excel, CSV and JSON', async () => {
  const x = await S.call('GET', '/api/export/ledgers?format=xlsx');
  assert.equal(x.status, 200); assert.match(String(x.headers['content-disposition']), /Api-Test-Co-ledgers\.xlsx/);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(x.body as any);
  const rows = wb.worksheets[0].getSheetValues().filter(Boolean).map((r: any) => r.slice(1));
  assert.deepEqual(rows[0].slice(0, 8), ['Name', 'Group', 'Alias', 'GSTIN', 'PAN', 'State', 'Opening Balance', 'Dr/Cr']);
  const m = rows.find((r: any) => r[0] === 'Mehta & Sons');
  assert.deepEqual([m[1], m[2], m[6], m[7]], ['Pune Customers', 'MEHTA', 75000, 'Dr']);
  const c = await S.call('GET', '/api/export/items?format=csv');
  assert.match(String(c.body), /Tile 600x600,,6907,BOX,18,No/);
  const j = ok(await S.call('GET', '/api/export/vouchers?format=json&from=2026-04-01&to=2026-12-31'));
  assert.equal(j.vouchers.length, 2);
  const sale = j.vouchers.find((v: any) => v.base_type === 'sales');
  assert.equal(sale.lines.reduce((a: number, l: any) => a + l.dr - l.cr, 0), 0);
  assert.equal((await S.call('GET', '/api/export/masters?format=csv')).status, 400);
  assert.equal((await S.call('GET', '/api/export/secrets?format=csv')).status, 400);
});

test('export: Tally XML of masters reads back into another company', async () => {
  const x = await S.call('GET', '/api/export/masters?format=xml');
  assert.equal(x.status, 200); const xml = String(x.body);
  assert.match(xml, /<GROUP NAME="Pune Customers" ACTION="Create">.*<PARENT>Sundry Debtors<\/PARENT>/);
  assert.match(xml, /<LEDGER NAME="Mehta &amp; Sons".*<OPENINGBALANCE>-75000.00<\/OPENINGBALANCE>/);
  assert.match(xml, /<LEDGER NAME="Capital A\/c Owner".*<PARENT>Capital Account<\/PARENT>.*<OPENINGBALANCE>200000.00<\/OPENINGBALANCE>/);
  assert.match(xml, /<STOCKITEM NAME="Tile 600x600".*<GSTRATEDUTYHEAD>IGST<\/GSTRATEDUTYHEAD><GSTRATEVALUATIONTYPE>Based on Value<\/GSTRATEVALUATIONTYPE><GSTRATE>18<\/GSTRATE>.*<OPENINGVALUE>-28000.00<\/OPENINGVALUE>/);
  const content = Buffer.from(xml).toString('base64');
  const r = ok(await T.call('POST', '/api/import/run', { kind: 'tally', file_name: 'numera.xml', content }));
  assert.equal(r.failed, 0, JSON.stringify(r.results));
  const L = (await T.db.query(`select l.name, l.opening_balance::float ob, l.alias, g.name grp from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.name in ('Mehta & Sons', 'Capital A/c Owner') order by 1`, [T.company])).rows;
  assert.deepEqual(L.map((l: any) => [l.name, l.ob, l.grp]), [['Capital A/c Owner', -200000, 'Share Capital'], ['Mehta & Sons', 75000, 'Pune Customers']]);
  const st = ok(await T.call('GET', '/api/stock/opening'));
  assert.deepEqual(st.map((m: any) => [m.item, m.qty, m.value]), [['Tile 600x600', 40, 28000]]);
});

test('export: vouchers to Tally XML and a report table to Excel', async () => {
  const xml = String((await S.call('GET', '/api/export/vouchers?format=xml&from=2026-06-01&to=2026-06-30')).body);
  assert.match(xml, /<VOUCHER VCHTYPE="Receipt" ACTION="Create"><DATE>20260612<\/DATE>/);
  assert.match(xml, /<LEDGERNAME>HDFC Current<\/LEDGERNAME><ISDEEMEDPOSITIVE>Yes<\/ISDEEMEDPOSITIVE><AMOUNT>-5000.00<\/AMOUNT>/);
  assert.match(xml, /<LEDGERNAME>Mehta &amp; Sons<\/LEDGERNAME><ISDEEMEDPOSITIVE>No<\/ISDEEMEDPOSITIVE><AMOUNT>5000.00<\/AMOUNT>/);
  assert.doesNotMatch(xml, /VCHTYPE="Sales"/);
  const t = await S.call('POST', '/api/export/table', { name: 'Trial Balance 2026-27', rows: [['Ledger', 'Debit', 'Credit'], ['Cash', '1,18,000.00', ''], ['Capital', '', '(500.50)']] });
  assert.equal(t.status, 200);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(t.body as any);
  const ws = wb.worksheets[0];
  assert.equal(ws.name, 'Trial Balance 2026-27');
  assert.equal(ws.getCell('B2').value, 118000); assert.equal(ws.getCell('C3').value, -500.5);
  assert.equal((await S.call('POST', '/api/export/table', { name: 'x', rows: [] })).status, 400);
});
