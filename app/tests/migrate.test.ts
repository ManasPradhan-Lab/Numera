// PLT-31 Move from Tally or Busy: masters, opening balances and vouchers in one step; re-running adds nothing twice;
// a payment against an opening bill stays on account; stock-only and cancelled vouchers are left out; undo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { tallyVouchers, sheetVouchers, dateOf, baseOf } from '../server/src/routes/migrate.ts';
import { parseXml } from '../server/src/lib/minixml.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64');
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

const MASTERS = `<ENVELOPE><BODY><IMPORTDATA><REQUESTDATA>
<TALLYMESSAGE><LEDGER NAME="Mg Traders"><PARENT>Sundry Debtors</PARENT><ISBILLWISEON>Yes</ISBILLWISEON><OPENINGBALANCE>-50000.00</OPENINGBALANCE></LEDGER></TALLYMESSAGE>
<TALLYMESSAGE><LEDGER NAME="Mg Bank"><PARENT>Bank Accounts</PARENT><OPENINGBALANCE>-150000.00</OPENINGBALANCE></LEDGER></TALLYMESSAGE>
<TALLYMESSAGE><LEDGER NAME="Mg Capital"><PARENT>Capital Account</PARENT><OPENINGBALANCE>200000.00</OPENINGBALANCE></LEDGER></TALLYMESSAGE>
<TALLYMESSAGE><LEDGER NAME="Mg Sales"><PARENT>Sales Accounts</PARENT></LEDGER></TALLYMESSAGE>
<TALLYMESSAGE><LEDGER NAME="Mg Rent"><PARENT>Indirect Expenses</PARENT></LEDGER></TALLYMESSAGE>
</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
const DAYBOOK = `<ENVELOPE><BODY><IMPORTDATA><REQUESTDATA>
<TALLYMESSAGE><VOUCHER VCHTYPE="Sales" ACTION="Create"><DATE>20260410</DATE><GUID>g-1</GUID><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME><VOUCHERNUMBER>S-1</VOUCHERNUMBER><PARTYLEDGERNAME>Mg Traders</PARTYLEDGERNAME>
 <ALLLEDGERENTRIES.LIST><LEDGERNAME>Mg Traders</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><AMOUNT>-10000.00</AMOUNT><BILLALLOCATIONS.LIST><NAME>S-1</NAME><BILLTYPE>New Ref</BILLTYPE><AMOUNT>-10000.00</AMOUNT></BILLALLOCATIONS.LIST></ALLLEDGERENTRIES.LIST>
 <ALLINVENTORYENTRIES.LIST><STOCKITEMNAME>Tile</STOCKITEMNAME><AMOUNT>10000.00</AMOUNT><ACCOUNTINGALLOCATIONS.LIST><LEDGERNAME>Mg Sales</LEDGERNAME><AMOUNT>10000.00</AMOUNT></ACCOUNTINGALLOCATIONS.LIST></ALLINVENTORYENTRIES.LIST></VOUCHER></TALLYMESSAGE>
<TALLYMESSAGE><VOUCHER VCHTYPE="Receipt"><DATE>20260415</DATE><GUID>g-2</GUID><VOUCHERNUMBER>R-1</VOUCHERNUMBER><NARRATION>Old bill</NARRATION>
 <ALLLEDGERENTRIES.LIST><LEDGERNAME>Mg Traders</LEDGERNAME><AMOUNT>20000.00</AMOUNT><BILLALLOCATIONS.LIST><NAME>OLD-9</NAME><BILLTYPE>Agst Ref</BILLTYPE><AMOUNT>20000.00</AMOUNT></BILLALLOCATIONS.LIST></ALLLEDGERENTRIES.LIST>
 <ALLLEDGERENTRIES.LIST><LEDGERNAME>Mg Bank</LEDGERNAME><AMOUNT>-20000.00</AMOUNT></ALLLEDGERENTRIES.LIST></VOUCHER></TALLYMESSAGE>
<TALLYMESSAGE><VOUCHER VCHTYPE="Receipt"><DATE>20260416</DATE><GUID>g-3</GUID><VOUCHERNUMBER>R-2</VOUCHERNUMBER>
 <ALLLEDGERENTRIES.LIST><LEDGERNAME>Mg Traders</LEDGERNAME><AMOUNT>4000.00</AMOUNT><BILLALLOCATIONS.LIST><NAME>S-1</NAME><BILLTYPE>Agst Ref</BILLTYPE><AMOUNT>4000.00</AMOUNT></BILLALLOCATIONS.LIST></ALLLEDGERENTRIES.LIST>
 <ALLLEDGERENTRIES.LIST><LEDGERNAME>Mg Bank</LEDGERNAME><AMOUNT>-4000.00</AMOUNT></ALLLEDGERENTRIES.LIST></VOUCHER></TALLYMESSAGE>
<TALLYMESSAGE><VOUCHER VCHTYPE="Delivery Note"><DATE>20260417</DATE><GUID>g-4</GUID><VOUCHERNUMBER>D-1</VOUCHERNUMBER></VOUCHER></TALLYMESSAGE>
<TALLYMESSAGE><VOUCHER VCHTYPE="Payment"><DATE>20260418</DATE><GUID>g-5</GUID><VOUCHERNUMBER>P-1</VOUCHERNUMBER><ISCANCELLED>Yes</ISCANCELLED>
 <ALLLEDGERENTRIES.LIST><LEDGERNAME>Mg Rent</LEDGERNAME><AMOUNT>-100.00</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Mg Bank</LEDGERNAME><AMOUNT>100.00</AMOUNT></ALLLEDGERENTRIES.LIST></VOUCHER></TALLYMESSAGE>
<TALLYMESSAGE><VOUCHER VCHTYPE="Payment"><DATE>20260419</DATE><GUID>g-6</GUID><VOUCHERNUMBER>P-2</VOUCHERNUMBER>
 <ALLLEDGERENTRIES.LIST><LEDGERNAME>Mystery Ledger</LEDGERNAME><AMOUNT>-100.00</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Mg Bank</LEDGERNAME><AMOUNT>100.00</AMOUNT></ALLLEDGERENTRIES.LIST></VOUCHER></TALLYMESSAGE>
<TALLYMESSAGE><VOUCHER VCHTYPE="Payment"><DATE>20260420</DATE><GUID>g-7</GUID><VOUCHERNUMBER>P-3</VOUCHERNUMBER>
 <ALLLEDGERENTRIES.LIST><LEDGERNAME>Mg Rent</LEDGERNAME><AMOUNT>-25000.00</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Mg Bank</LEDGERNAME><AMOUNT>25000.00</AMOUNT></ALLLEDGERENTRIES.LIST></VOUCHER></TALLYMESSAGE>
</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;

test('migrate.parse: Tally vouchers, Busy day book rows, dates and types', () => {
  const v = tallyVouchers(parseXml(DAYBOOK), 'DayBook.xml');
  assert.equal(v.length, 7);
  assert.deepEqual(v[0].lines.map(l => [l.ledger, l.dr, l.cr]), [['Mg Traders', 10000, 0], ['Mg Sales', 0, 10000]]);
  assert.deepEqual(v[1].lines[0].bills, [{ ref_type: 'against', bill_name: 'OLD-9', amount: 20000 }]);
  assert.deepEqual([dateOf('20260415'), dateOf('15-04-2026'), dateOf('5/4/26'), dateOf('15-Apr-2026'), dateOf('x')], ['2026-04-15', '2026-04-15', '2026-04-05', '2026-04-15', null]);
  assert.deepEqual(['Sales', 'GST Sales', 'Purchase', 'Payment', 'Receipt', 'Contra', 'Journal', 'Credit Note', 'Debit Note', 'Sales Order', 'Stock Journal', 'Delivery Note', 'Sale Return'].map(baseOf),
    ['sales', 'sales', 'purchase', 'payment', 'receipt', 'contra', 'journal', 'creditnote', 'debitnote', null, null, null, 'creditnote']);
  const busy = sheetVouchers([['Date', 'Vch Type', 'Vch No.', 'Account', 'Debit', 'Credit', 'Narration'],
    ['01-05-2026', 'Payment', '7', 'Rent', '5000', '', 'May rent'], ['', '', '', 'Bank', '', '5000', ''],
    ['02-05-2026', 'Journal', '8', 'A', '100', '', ''], ['', '', '', 'B', '', '100', ''], ['', '', '', 'Total', '5100', '5100', '']], 'b.csv');
  assert.deepEqual(busy.map(x => [x.type, x.number, x.date, x.lines.length, x.narration]), [['Payment', '7', '2026-05-01', 2, 'May rent'], ['Journal', '8', '2026-05-02', 2, '']]);
});

test('migrate.tally: one step brings masters, opening balances and vouchers; preview first', async () => {
  // a payment approval rule must not hold imported history
  ok(await S.call('POST', '/api/approval-rules', { doc_type: 'payment', min_amount: 1000, approver_role: 'owner' }));
  const files = [{ file_name: 'Masters.xml', content: b64(MASTERS) }, { file_name: 'DayBook.xml', content: b64(DAYBOOK) }];
  const p = ok(await S.call('POST', '/api/migrate/preview', { source: 'tally', files }));
  assert.deepEqual(p.files.map((f: any) => [f.name, f.masters, f.vouchers]), [['Masters.xml', 'tally', 0], ['DayBook.xml', null, 7]]);
  assert.equal(p.masters[0].counts.new, 5);
  assert.deepEqual(p.vouchers.counts, { new: 4, exists: 0, skip: 2, error: 1 });
  assert.match(p.vouchers.rows.find((r: any) => r.number === 'P-2').note, /Mystery Ledger/);
  assert.equal(p.openingDifference, 0);
  assert.equal((await S.db.query(`select count(*)::int n from ledger where company_id = $1 and name like 'Mg %'`, [S.company])).rows[0].n, 0);   // nothing saved yet

  const r = ok(await S.call('POST', '/api/migrate/run', { source: 'tally', files }));
  assert.equal(r.masters[0].created, 5); assert.deepEqual([r.vouchers.created, r.vouchers.failed, r.vouchers.onAccount], [4, 0, 1]);
  const tb = (await S.db.query(`select l.name, (l.opening_balance + coalesce(sum(vl.dr - vl.cr), 0))::float bal from ledger l left join voucher_line vl on vl.ledger_id = l.id
    left join voucher v on v.id = vl.voucher_id and v.status = 'posted' and not v.is_optional where l.company_id = $1 and l.name like 'Mg %' group by l.id order by l.name`, [S.company])).rows;
  assert.deepEqual(tb.map((x: any) => [x.name, x.bal]), [['Mg Bank', 149000], ['Mg Capital', -200000], ['Mg Rent', 25000], ['Mg Sales', -10000], ['Mg Traders', 36000]]);
  // the big payment is in the books, not waiting for approval
  assert.equal((await S.db.query(`select count(*)::int n from approval_request where company_id = $1`, [S.company])).rows[0].n, 0);
  // S-1 has 6000 pending; R-1 is on account
  const bills = ok(await S.call('GET', `/api/ledgers/${tb.find((x: any) => x.name === 'Mg Traders') ? (await S.db.query(`select id from ledger where company_id = $1 and name = 'Mg Traders'`, [S.company])).rows[0].id : ''}/pending-bills`));
  assert.deepEqual(bills.map((b: any) => [b.bill_name, b.pending]), [['S-1', 6000]]);
  const imp = (await S.db.query(`select ref_no, narration from voucher v join import_voucher_map m on m.voucher_id = v.id where v.company_id = $1 order by v.date limit 1`, [S.company])).rows[0];
  assert.equal(imp.ref_no, 'S-1'); assert.match(imp.narration, /Tally Sales S-1/);

  // run again: nothing twice
  const p2 = ok(await S.call('POST', '/api/migrate/preview', { source: 'tally', files }));
  assert.equal(p2.vouchers.counts.exists, 4); assert.equal(p2.vouchers.counts.new, 0); assert.equal(p2.masters[0].counts.new, 0);
  const runs = ok(await S.call('GET', '/api/migrate/runs')); assert.equal(runs.length, 1); assert.equal(runs[0].vouchers, 4);
  // undo cancels the vouchers so a corrected file can be run again
  const u = ok(await S.call('POST', `/api/migrate/runs/${runs[0].id}/undo`, {})); assert.equal(u.cancelled, 4);
  assert.equal(ok(await S.call('POST', '/api/migrate/preview', { source: 'tally', files })).vouchers.counts.new, 4);
});

test('migrate.busy: day book from CSV, ledgers sheet with Busy headers; wrong file types refused', async () => {
  const led = 'Name,Group,Op. Bal.,Dr/Cr\nBz Party,Sundry Creditors,1000,Cr\nBz Cash Book,Cash-in-Hand,1000,Dr\nBz Freight,Indirect Expenses,,\n';
  const day = 'Date,Vch Type,Vch No.,Account,Debit,Credit,Narration\n03-05-2026,Payment,1,Bz Freight,700,,Freight\n,,,Bz Cash Book,,700,\n04-05-2026,Payment,2,Bz Party,1000,,\n,,,Bz Cash Book,,900,\n';
  const files = [{ file_name: 'accounts.csv', content: b64(led) }, { file_name: 'daybook.csv', content: b64(day) }];
  const p = ok(await S.call('POST', '/api/migrate/preview', { source: 'busy', files }));
  assert.deepEqual(p.files.map((f: any) => f.masters), ['ledgers', null]);
  assert.deepEqual(p.vouchers.counts, { new: 1, exists: 0, skip: 0, error: 1 });
  assert.match(p.vouchers.rows[1].note, /differ/);
  const r = ok(await S.call('POST', '/api/migrate/run', { source: 'busy', files }));
  assert.equal(r.vouchers.created, 1); assert.equal(r.masters[0].created, 3);
  assert.equal((await S.call('POST', '/api/migrate/preview', { source: 'busy', files: [{ file_name: 'old.xls', content: b64('x') }] })).status, 400);
  assert.equal((await S.call('POST', '/api/migrate/preview', { source: 'nope', files })).status, 400);
});
