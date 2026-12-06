// PLT-09 Import: ledgers and items from CSV / Excel, and Tally masters XML with groups, opening balances and opening stock.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64');
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('import: ledgers from CSV, preview then run', async () => {
  const csv = 'Ledger Name,Under,GSTIN,Opening Balance,Dr/Cr,Credit Days,Mobile,City,PIN\n' +
    '"Patil Constructions, Pune",Sundry Debtors,27AAACP1234Q1Z5,"1,18,000",Dr,30,9800000001,Pune,411001\n' +
    'Shree Cement Agency,Creditors,,50000,Cr,45,,,\n' +
    'Bad Party,Nowhere Group,,0,,,,,\n' +
    'Cash,Cash-in-Hand,,25000,Dr,,,,\n' +
    'Patil Constructions; Pune,Sundry Debtors,27AAACP1234Q1Z,0,,,,,\n';
  const p = ok(await S.call('POST', '/api/import/preview', { kind: 'ledgers', file_name: 'parties.csv', content: b64(csv) }));
  assert.deepEqual(p.rows.map((r: any) => r.status), ['new', 'new', 'error', 'opening', 'error']);
  assert.match(p.rows[2].note, /Nowhere Group/);
  assert.match(p.rows[4].note, /GSTIN/);
  assert.equal(p.openingDifference, 118000 - 50000 + 25000);
  const r = ok(await S.call('POST', '/api/import/run', { kind: 'ledgers', file_name: 'parties.csv', content: b64(csv) }));
  assert.deepEqual([r.created, r.updated, r.skipped, r.failed], [2, 1, 2, 0]);
  const L = (await S.db.query(`select l.name, l.opening_balance::float ob, l.credit_days, l.contact, g.name grp from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.name in ('Patil Constructions, Pune', 'Shree Cement Agency', 'Cash') order by l.name`, [S.company])).rows;
  assert.deepEqual(L.map((l: any) => [l.name, l.ob, l.grp]), [['Cash', 25000, 'Cash-in-Hand'], ['Patil Constructions, Pune', 118000, 'Sundry Debtors'], ['Shree Cement Agency', -50000, 'Sundry Creditors']]);
  assert.equal(L[1].contact.pin, '411001');
  // Running it again adds nothing.
  const again = ok(await S.call('POST', '/api/import/preview', { kind: 'ledgers', file_name: 'parties.csv', content: b64(csv) }));
  assert.equal(again.counts.new, 0);
  assert.equal(ok(await S.call('GET', '/api/import/runs')).length, 1);
});

test('import: items from Excel with opening stock', async () => {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Items');
  ws.addRow(['Item Name', 'HSN', 'UOM', 'GST %', 'Sale Price', 'Opening Qty', 'Opening Value', 'Category']);
  ws.addRow(['Cement OPC 53', '2523', 'Bags', 28, 420, 100, 35000, 'Cement']);
  ws.addRow(['Fitting Service', '995461', '', 18, 500, null, null, '']);
  ws.addRow(['Wrong Rate Item', '6907', 'Box', 17, 100, null, null, '']);
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  const p = ok(await S.call('POST', '/api/import/preview', { kind: 'items', file_name: 'items.xlsx', content: b64(buf) }));
  assert.deepEqual(p.rows.map((r: any) => r.status), ['new', 'new', 'error']);
  assert.match(p.rows[0].note, /Unit BAG/); assert.match(p.rows[1].note, /Service/);
  const r = ok(await S.call('POST', '/api/import/run', { kind: 'items', file_name: 'items.xlsx', content: b64(buf) }));
  assert.deepEqual([r.created, r.failed], [2, 0], JSON.stringify(r.results));
  const st = ok(await S.call('GET', '/api/stock/opening'));
  assert.deepEqual(st.map((m: any) => [m.item, m.qty, m.value]), [['Cement OPC 53', 100, 35000]]);
  const g = (await S.db.query(`select g.name from item i join item_group g on g.id = i.group_id where i.company_id = $1`, [S.company])).rows;
  assert.deepEqual(g.map((x: any) => x.name), ['Cement']);
  assert.equal((await S.call('POST', '/api/import/preview', { kind: 'items', file_name: 'old.xls', content: b64('x') })).status, 400);
});

test('import: Tally masters XML (UTF-16)', async () => {
  const xml = `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDATA>
<TALLYMESSAGE xmlns:UDF="TallyUDF"><GROUP NAME="Mumbai Debtors" ACTION="Create"><PARENT>Sundry Debtors</PARENT></GROUP></TALLYMESSAGE>
<TALLYMESSAGE><GROUP NAME="Western Region" ACTION="Create"><PARENT>Mumbai Debtors</PARENT></GROUP></TALLYMESSAGE>
<TALLYMESSAGE><LEDGER NAME="Mehta &amp; Sons" RESERVEDNAME=""><ADDRESS.LIST TYPE="String"><ADDRESS>12 MG Road</ADDRESS><ADDRESS>Andheri</ADDRESS></ADDRESS.LIST>
<PARENT>Western Region</PARENT><PARTYGSTIN>27AAPFU0939F1ZV</PARTYGSTIN><PINCODE>400053</PINCODE><ISBILLWISEON>Yes</ISBILLWISEON><BILLCREDITPERIOD>30 Days</BILLCREDITPERIOD>
<OPENINGBALANCE>-75000.00</OPENINGBALANCE><LANGUAGENAME.LIST><NAME.LIST TYPE="String"><NAME>Mehta &amp; Sons</NAME><NAME>MEHTA</NAME></NAME.LIST></LANGUAGENAME.LIST></LEDGER></TALLYMESSAGE>
<TALLYMESSAGE><LEDGER NAME="Capital A/c Manas"><PARENT>Capital Account</PARENT><OPENINGBALANCE>200000.00</OPENINGBALANCE></LEDGER></TALLYMESSAGE>
<TALLYMESSAGE><LEDGER NAME="Profit &amp; Loss A/c"><PARENT></PARENT><OPENINGBALANCE>0</OPENINGBALANCE></LEDGER></TALLYMESSAGE>
<TALLYMESSAGE><STOCKITEM NAME="Tile 600x600"><PARENT>Tiles</PARENT><BASEUNITS>Box</BASEUNITS><OPENINGBALANCE> 40 Box</OPENINGBALANCE><OPENINGVALUE>-28000.00</OPENINGVALUE><OPENINGRATE>700.00/Box</OPENINGRATE>
<GSTDETAILS.LIST><HSNCODE>6907</HSNCODE><STATEWISEDETAILS.LIST><RATEDETAILS.LIST><GSTRATEDUTYHEAD>CGST</GSTRATEDUTYHEAD><GSTRATE>9</GSTRATE></RATEDETAILS.LIST><RATEDETAILS.LIST><GSTRATEDUTYHEAD>IGST</GSTRATEDUTYHEAD><GSTRATE>18</GSTRATE></RATEDETAILS.LIST></STATEWISEDETAILS.LIST></GSTDETAILS.LIST></STOCKITEM></TALLYMESSAGE>
</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
  const buf = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(xml, 'utf16le')]);
  const p = ok(await S.call('POST', '/api/import/preview', { kind: 'tally', file_name: 'Master.xml', content: b64(buf) }));
  assert.deepEqual(p.rows.map((r: any) => [r.type, r.name, r.status]), [['group', 'Mumbai Debtors', 'new'], ['group', 'Western Region', 'new'], ['ledger', 'Mehta & Sons', 'new'], ['ledger', 'Capital A/c Manas', 'new'], ['item', 'Tile 600x600', 'new']]);
  const r = ok(await S.call('POST', '/api/import/run', { kind: 'tally', file_name: 'Master.xml', content: b64(buf) }));
  assert.equal(r.failed, 0, JSON.stringify(r.results)); assert.equal(r.created, 5);
  const m = (await S.db.query(`select l.opening_balance::float ob, l.alias, l.credit_days, l.is_bill_wise, l.contact, g.name grp, p.name parent from ledger l join account_group g on g.id = l.group_id join account_group p on p.id = g.parent_id where l.company_id = $1 and l.name = 'Mehta & Sons'`, [S.company])).rows[0];
  assert.deepEqual([m.ob, m.alias, m.credit_days, m.is_bill_wise, m.grp, m.parent, m.contact.address], [75000, 'MEHTA', 30, true, 'Western Region', 'Mumbai Debtors', '12 MG Road, Andheri']);
  const cap = (await S.db.query(`select l.opening_balance::float ob, g.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.name = 'Capital A/c Manas'`, [S.company])).rows[0];
  assert.deepEqual([cap.ob, cap.name], [-200000, 'Share Capital']);
  const it = (await S.db.query(`select i.hsn, i.uqc, t.gst_rate::float rate from item i join item_tax t on t.item_id = i.id where i.company_id = $1 and i.name = 'Tile 600x600'`, [S.company])).rows[0];
  assert.deepEqual([it.hsn, it.uqc, it.rate], ['6907', 'BOX', 18]);
  const st = ok(await S.call('GET', '/api/stock/opening')).find((x: any) => x.item === 'Tile 600x600');
  assert.deepEqual([st.qty, st.value], [40, 28000]);
});
