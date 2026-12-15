// BFU-01..08 Bank feeds and UPI: statement readers (Indian bank CSVs, MT940, CAMT.053, Account Aggregator), narration
// reading, balance check, rules, UPI fit, settlements; connections, imports with duplicates, matching, rules on import,
// UPI credits to invoices and learned UPI IDs, AA consents and pushes, gateway settlements, dashboard and alerts, module off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { parseDelimited, parseMT940, parseCamt053, parseAA, parseAny, readNarration, balanceBreaks, toDate, toAmount, ruleFits, firstRule, fitCredit, parseSettlement, settlementTotals, fillNarration } from '../server/src/bfu/core.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };

const HDFC = `HDFC BANK Ltd.  Statement of account
Account No :50200012345678
Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
01/06/26,OPENING CREDIT,,01/06/26,,"1,00,000.00","1,00,000.00"
03/06/26,UPI-PATIL CONSTRUCTIONS-patilcon@okicici-ICIC0001234-615412345678-SI 0001,0000615412345678,03/06/26,,"5,900.00","1,05,900.00"
04/06/26,NEFT DR-SBIN0001234-MSEDCL-NETBANK,HDFCN52026060412345,04/06/26,"12,500.00",,"93,400.00"
05/06/26,CHRG: SMS ALERT CHARGES,,05/06/26,17.70,,"93,382.30"
`;
const RAZOR = `payment_id,type,method,captured_at,email,notes,amount,fee,tax,settlement_id,settlement_utr,settled_at
pay_A1,payment,upi,2026-06-06,a@x.in,INV KA-9,1180.00,23.60,4.25,setl_77,AXISR52026060799,2026-06-07
pay_A2,payment,card,2026-06-06,b@x.in,,2000.00,40.00,7.20,setl_77,AXISR52026060799,2026-06-07
rfnd_1,refund,upi,2026-06-06,c@x.in,,180.00,0,0,setl_77,AXISR52026060799,2026-06-07`;

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
  id.sbi = ok(await S.call('POST', '/api/ledgers', { name: 'SBI CC', group_id: await S.group('bank') })).id;
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Patil Constructions', group_id: await S.group('sd'), gstin: '27AAACP1234Q1Z5', is_bill_wise: true })).id;
  id.elec = ok(await S.call('POST', '/api/ledgers', { name: 'Electricity', group_id: await S.group('ie') })).id;
  id.cap = ok(await S.call('POST', '/api/ledgers', { name: 'Capital', group_id: await S.group('cap') })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Site Survey', hsn: '998719', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
});
after(async () => { await S.done(); });

test('bfu01.readers: Indian bank CSV, MT940, CAMT.053, AA JSON; dates, amounts and narrations', () => {
  assert.equal(toDate('05-Apr-2026'), '2026-04-05'); assert.equal(toDate('05/04/26'), '2026-04-05'); assert.equal(toDate('2026-04-05T10:00:00'), '2026-04-05'); assert.equal(toDate('31/02/2026'), null);
  assert.deepEqual(toAmount('1,23,456.50 Cr'), { n: 123456.5, side: 'cr' }); assert.equal(toAmount('(500.00)').n, -500); assert.equal(toAmount('-').n, 0);
  const p = parseDelimited(HDFC); assert.equal(p.format, 'HDFC'); assert.equal(p.rows.length, 4); assert.equal(p.rows[1].deposit, 5900); assert.equal(p.rows[2].withdrawal, 12500); assert.equal(p.opening, 0); assert.equal(p.closing, 93382.3);
  assert.equal(balanceBreaks(p.rows, p.opening).ok, true);
  // newest first (SBI style), one amount column with Dr/Cr
  const sbi = parseDelimited(`State Bank of India\nTxn Date\tDescription\tRef No./Cheque No.\tAmount\tDr / Cr\tBalance\n05 Jun 2026\tBY CASH\t\t500.00\tCR\t1500.00\n04 Jun 2026\tATM WDL\t\t1000.00\tDR\t1000.00\n`);
  assert.equal(sbi.format, 'SBI'); assert.equal(sbi.rows[0].date, '2026-06-04'); assert.equal(sbi.rows[0].withdrawal, 1000); assert.equal(sbi.rows[1].deposit, 500);
  const broken = balanceBreaks([{ ...p.rows[0] }, { ...p.rows[2] }], p.opening); assert.equal(broken.ok, false); assert.equal(broken.breaks[0].expected, 87500);
  const mt = parseMT940(`:20:STMT\n:25:50200012345678\n:28C:1/1\n:60F:C260601INR1000,00\n:61:2606030603C5900,00NTRFNONREF//615412345678\n:86:UPI/615412345678/PATIL/patilcon@okicici\n:61:2606040604D500,00NCHGNONREF\n:86:SMS CHARGES\n:62F:C260604INR6400,00\n`);
  assert.equal(mt.rows.length, 2); assert.equal(mt.rows[0].deposit, 5900); assert.equal(mt.rows[1].balance, 6400); assert.equal(mt.closing, 6400); assert.equal(mt.account, '50200012345678');
  const camt = parseCamt053(`<Document><BkToCstmrStmt><Stmt><Acct><Id><Othr><Id>123</Id></Othr></Id></Acct><Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy="INR">100.00</Amt><CdtDbtInd>CRDT</CdtDbtInd></Bal>
    <Ntry><Amt Ccy="INR">50.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><BookgDt><Dt>2026-06-02</Dt></BookgDt><AcctSvcrRef>X1</AcctSvcrRef><NtryDtls><TxDtls><RmtInf><Ustrd>RENT JUNE</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry></Stmt></BkToCstmrStmt></Document>`);
  assert.equal(camt.rows[0].withdrawal, 50); assert.equal(camt.rows[0].balance, 50); assert.equal(camt.rows[0].description, 'RENT JUNE');
  const aa = parseAA({ fiData: [{ account: { maskedAccNumber: 'XXXX5678', Summary: { currentBalance: '700' }, Transactions: { Transaction: [{ txnId: 'T1', type: 'CREDIT', mode: 'UPI', amount: '700', currentBalance: '700', valueDate: '2026-06-03', narration: 'UPI/615400000001/RAM/ram@ybl', reference: '' }] } } }] });
  assert.equal(aa.rows[0].txn_id, 'T1'); assert.equal(aa.rows[0].mode, 'UPI'); assert.equal(aa.account, 'XXXX5678');
  assert.equal(parseAny('{"account":{"Transactions":{"Transaction":[{"type":"DEBIT","amount":"1","valueDate":"2026-06-01"}]}}}').source, 'aa');
  assert.throws(() => parseDelimited('a,b\n1,2'), /header row/);
  const u = readNarration('UPI-PATIL CONSTRUCTIONS-patilcon@okicici-ICIC0001234-615412345678-SI 0001');
  assert.deepEqual(u, { mode: 'UPI', utr: '615412345678', vpa: 'patilcon@okicici', name: 'PATIL CONSTRUCTIONS' });
  assert.equal(readNarration('NEFT DR-SBIN0001234-MSEDCL-NETBANK').mode, 'NEFT'); assert.equal(readNarration('NEFT-HDFCN52026060412345-ACME LTD').utr, 'HDFCN52026060412345');
  assert.equal(readNarration('IMPS/P2A/615400000099/RAMESH K').name, 'RAMESH K'); assert.equal(readNarration('CHRG: SMS ALERT CHARGES').mode, 'CHARGES'); assert.equal(readNarration('ACH D- TP ACH BAJAJFIN').mode, 'ACH');
});

test('bfu03.rules-core: rule fits by words, UPI ID, side, mode and amount; first by priority; narration template', () => {
  const R = (x: any) => ({ id: x.id ?? 'r', name: x.name ?? 'r', priority: 100, bank_ledger_id: null, side: 'any', op: 'contains', value: '', mode: null, amount_min: null, amount_max: null, target_ledger_id: 't', narration: null, auto_post: false, active: true, ...x });
  const L = { ledger_id: 'b', description: 'NEFT DR-SBIN0001234-MSEDCL-NETBANK', withdrawal: 12500, deposit: 0, mode: 'NEFT', vpa: null, utr: 'X', name: 'MSEDCL' };
  assert.ok(ruleFits(R({ value: 'msedcl' }), L)); assert.ok(!ruleFits(R({ value: 'msedcl', side: 'in' }), L)); assert.ok(!ruleFits(R({ value: 'msedcl', amount_max: 1000 }), L));
  assert.ok(ruleFits(R({ op: 'regex', value: 'MSEDCL|BESCOM' }), L)); assert.ok(!ruleFits(R({ value: 'msedcl', mode: 'UPI' }), L)); assert.ok(!ruleFits(R({ value: 'msedcl', active: false }), L));
  assert.ok(ruleFits(R({ op: 'vpa', value: 'ram@ybl' }), { ...L, vpa: 'ram@ybl' }));
  assert.equal(firstRule([R({ id: 'b', name: 'b', value: 'NEFT', priority: 50 }), R({ id: 'a', name: 'a', value: 'MSEDCL', priority: 10 })], L)!.id, 'a');
  assert.equal(fillNarration('Power {name} {utr}', L), 'Power MSEDCL X');
});

test('bfu04.fit-core: UPI credit to an invoice by number, UPI ID, amount and name; two equal fits stay for a person', () => {
  const bills = [{ ledger_id: 'p1', party: 'Patil Constructions', bill: 'SI/0001', pending: 5900, date: '2026-06-01' }, { ledger_id: 'p2', party: 'Shah Traders', bill: 'SI/0002', pending: 5900, date: '2026-06-01' }];
  assert.equal(fitCredit(5900, 'UPI PATIL CONSTRUCTIONS SI/0001', null, bills).sure?.bill, 'SI/0001');
  assert.equal(fitCredit(5900, 'UPI 615400000001', 'p2', bills).sure?.ledger_id, 'p2');
  assert.equal(fitCredit(5900, 'UPI 615400000001 someone', null, bills).sure, null);
  assert.equal(fitCredit(100, 'UPI Shah', 'p2', bills).sure?.bill, null);   // known payer, no invoice of that amount: on account
});

test('bfu05.settle-core: settlement file read, refunds and MDR totals', () => {
  const p = parseSettlement(RAZOR); assert.equal(p.settlement_id, 'setl_77'); assert.equal(p.settled_on, '2026-06-07'); assert.equal(p.lines[2].kind, 'refund');
  const t = settlementTotals(p.lines); assert.deepEqual(t, { gross: 3180, refunds: 180, fee: 63.6, tax: 11.45, net: 2924.95, mdr_pct: 2 });
  assert.throws(() => parseSettlement('a,b\n1,2'), /payment id/);
});

test('bfu01.feeds: connect a bank, preview and bring in a statement, duplicates skipped, matching and balance', async () => {
  await bad(S.call('POST', '/api/bfu/connections', { ledger_id: id.cap }), /bank account/);
  id.k = ok(await S.call('POST', '/api/bfu/connections', { ledger_id: id.bank, method: 'file', bank_code: 'HDFC', account_mask: 'XXXX5678', large_debit: 10000 })).id;
  await bad(S.call('POST', '/api/bfu/connections', { ledger_id: id.bank }), /already has a feed/, 409);
  // the opening credit is already in the books: it must match
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-06-01', lines: [{ ledger_id: id.bank, dr: 100000 }, { ledger_id: id.cap, cr: 100000 }] }));
  const pv = ok(await S.call('POST', `/api/bfu/connections/${id.k}/preview`, { text: HDFC })); assert.equal(pv.format, 'HDFC'); assert.equal(pv.lines, 4); assert.equal(pv.balance_ok, true); assert.equal(pv.sample[1].vpa, 'patilcon@okicici');
  const r = ok(await S.call('POST', `/api/bfu/connections/${id.k}/import`, { text: HDFC, file_name: 'hdfc.csv' }));
  assert.equal(r.added, 4); assert.equal(r.matched, 1); assert.equal(r.left, 3);
  const again = ok(await S.call('POST', `/api/bfu/connections/${id.k}/import`, { text: HDFC })); assert.equal(again.added, 0); assert.equal(again.duplicates, 4);
  const ks = ok(await S.call('GET', '/api/bfu/connections')); assert.equal(ks[0].last_balance, 93382.3); assert.equal(ks[0].open_lines, 3);
  const sy = ok(await S.call('GET', '/api/bfu/syncs')); assert.equal(sy.length, 2); assert.equal(sy[1].balance_ok, true);
  ok(await S.call('POST', `/api/bfu/connections/${id.k}/status`, { status: 'paused' }));
  await bad(S.call('POST', `/api/bfu/connections/${id.k}/import`, { text: HDFC }), /paused/, 409);
  ok(await S.call('POST', `/api/bfu/connections/${id.k}/status`, { status: 'active' }));
});

test('bfu03.rules: make, try and run a rule; rule from a line; post on import', async () => {
  await bad(S.call('POST', '/api/bfu/rules', { name: 'x', value: '(', op: 'regex', target_ledger_id: id.elec }), /regular expression/);
  const t = ok(await S.call('POST', '/api/bfu/rules/test', { name: 'Power', value: 'MSEDCL', side: 'out', target_ledger_id: id.elec, narration: 'Electricity {utr}' }));
  assert.equal(t.hits, 1); assert.equal(t.sample[0].amount, -12500);
  id.rule = ok(await S.call('POST', '/api/bfu/rules', { name: 'Power', value: 'MSEDCL', side: 'out', target_ledger_id: id.elec, narration: 'Electricity {utr}' })).id;
  const lines = ok(await S.call('GET', `/api/bfu/lines?open=1&ledger=${id.bank}`));
  const chg = lines.find((l: any) => l.mode === 'CHARGES'); const fromLine = ok(await S.call('GET', '/api/bfu/rules/from-line/' + chg.id)); assert.equal(fromLine.side, 'out'); assert.match(fromLine.value, /SMS/);
  ok(await S.call('POST', '/api/bfu/rules', { ...fromLine, auto_post: true, target_ledger_id: await S.ledger('bank_chg') }));
  const run = ok(await S.call('POST', '/api/bfu/lines/run', { ledger: id.bank })); assert.equal(run.by_rule, 2);
  const rs = ok(await S.call('GET', '/api/bfu/rules')); assert.equal(rs.find((r: any) => r.name === 'Power').hits, 1);
  const v = (await S.db.query(`select v.narration from voucher v join voucher_line vl on vl.voucher_id = v.id where vl.ledger_id = $1`, [id.elec])).rows[0]; assert.equal(v.narration, 'Electricity HDFCN52026060412345');
});

test('bfu04.upi: UPI credit fitted to the open invoice and posted on import; payer UPI ID learned; UPI link and QR', async () => {
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-02', party_id: id.cus, lines: [{ item_id: id.item, qty: 1, rate: 5000 }] }));
  // the UPI line from the first import is still open: fit it now
  const col = ok(await S.call('GET', '/api/bfu/upi/collections?from=2026-06-01&to=2026-06-30')); assert.equal(col.rows.length, 1); assert.equal(col.rows[0].fits[0].bill, inv.number);
  const r = ok(await S.call('POST', '/api/bfu/lines/run', {})); assert.equal(r.by_upi, 1);
  const vp = ok(await S.call('GET', '/api/bfu/vpas')); assert.equal(vp[0].vpa, 'patilcon@okicici'); assert.equal(vp[0].source, 'learned'); assert.equal(vp[0].party, 'Patil Constructions');
  const due = (await S.db.query(`select count(*)::int n from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id where vl.ledger_id = $1 and b.ref_type = 'against' and b.bill_name = $2`, [id.cus, inv.number])).rows[0]; assert.equal(due.n, 1);
  // a second invoice and a payment by the known UPI ID on the next file goes in on import
  const inv2 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-06', party_id: id.cus, lines: [{ item_id: id.item, qty: 2, rate: 5000 }] }));
  const imp = ok(await S.call('POST', `/api/bfu/connections/${id.k}/import`, { text: `Date,Narration,Withdrawal,Deposit,Balance\n07/06/2026,UPI/615499999999/PATIL C/patilcon@okicici/payment,,11800.00,105182.30\n` }));
  assert.equal(imp.posted, 1); assert.equal(imp.left, 0); assert.ok(inv2.number);
  await bad(S.call('GET', '/api/bfu/upi/link?amount=10'), /own UPI ID/);
  await bad(S.call('POST', '/api/bfu/vpas', { vpa: 'bad', own: true, bank_ledger_id: id.bank }), /name@bank/);
  ok(await S.call('POST', '/api/bfu/vpas', { vpa: 'ApiTest@okhdfcbank', own: true, bank_ledger_id: id.bank, label: 'Api Test Co' }));
  await bad(S.call('POST', '/api/bfu/vpas', { vpa: 'patilcon@okicici', party_ledger_id: id.cus }), /already saved/, 409);
  const q = ok(await S.call('GET', '/api/bfu/upi/link?amount=1180&ref=SI/0009&note=Invoice SI/0009'));
  assert.match(q.link, /^upi:\/\/pay\?pa=apitest%40okhdfcbank&pn=Api%20Test%20Co&am=1180\.00&cu=INR&tn=Invoice%20SI%2F0009&tr=SI%2F0009$/); assert.match(q.qr, /^data:image\/png;base64,/);
});

test('bfu02.aa: Account Aggregator consent, AA data pushed with txn ids, repeat push skipped', async () => {
  id.k2 = ok(await S.call('POST', '/api/bfu/connections', { ledger_id: id.sbi, method: 'aa', aa_handle: '9800000000@onemoney', bank_code: 'SBI' })).id;
  await bad(S.call('POST', '/api/bfu/consents', { connection_id: id.k2, aa_name: 'Nobody', fi_from: '2026-04-01', expires_on: '2099-01-01' }), /Account Aggregator/);
  const cid = ok(await S.call('POST', '/api/bfu/consents', { connection_id: id.k2, aa_name: 'OneMoney', fi_from: '2026-04-01', frequency: 'daily', expires_on: '2099-03-31' })).id;
  ok(await S.call('POST', `/api/bfu/consents/${cid}/status`, { status: 'active', handle: 'c-123' }));
  const data = { account: { maskedAccNumber: 'XXXX9999', Transactions: { Transaction: [
    { txnId: 'S1', type: 'DEBIT', mode: 'OTHERS', amount: '2500', currentBalance: '-2500', valueDate: '2026-06-08', narration: 'INT.PD CC A/C', reference: '' },
    { txnId: 'S2', type: 'CREDIT', mode: 'IMPS', amount: '300', currentBalance: '-2200', valueDate: '2026-06-09', narration: 'IMPS/P2A/615400000077/UNKNOWN', reference: '' }] } } };
  const r = ok(await S.call('POST', `/api/bfu/connections/${id.k2}/push`, { data })); assert.equal(r.added, 2); assert.equal(r.format, 'AA');
  const r2 = ok(await S.call('POST', `/api/bfu/connections/${id.k2}/push`, { data })); assert.equal(r2.added, 0);
  const rows = ok(await S.call('POST', `/api/bfu/connections/${id.k2}/push`, { rows: [{ date: '2026-06-10', description: 'CASH DEP', deposit: 100, txn_id: 'S3' }] })); assert.equal(rows.added, 1);
  await bad(S.call('POST', `/api/bfu/connections/${id.k2}/push`, { rows: [{ date: '10-06-2026', deposit: 1 }] }), /yyyy-mm-dd/);
  ok(await S.call('POST', `/api/bfu/consents/${cid}/status`, { status: 'revoked' }));
  await bad(S.call('POST', `/api/bfu/consents/${cid}/status`, { status: 'active' }), /revoked/, 409);
  const cs = ok(await S.call('GET', '/api/bfu/consents')); assert.equal(cs[0].status, 'revoked');
});

test('bfu05.settlements: gateway settlement in, receipts for named invoices, payout journal tied to the bank line', async () => {
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-05', party_id: id.cus, lines: [{ item_id: id.item, qty: 1, rate: 1000 }] }));
  const text = RAZOR.replace('INV KA-9', 'Invoice ' + inv.number);
  const s = ok(await S.call('POST', '/api/bfu/settlements/import', { provider: 'Razorpay', bank_ledger_id: id.bank, text })); assert.equal(s.net, 2924.95); assert.equal(s.mdr_pct, 2);
  await bad(S.call('POST', '/api/bfu/settlements/import', { provider: 'Razorpay', bank_ledger_id: id.bank, text }), /already in/, 409);
  const rc = ok(await S.call('POST', `/api/bfu/settlements/${s.id}/receipts`)); assert.equal(rc.posted, 1); assert.equal(rc.skipped.length, 1);
  ok(await S.call('POST', `/api/bfu/connections/${id.k}/import`, { text: `Date,Narration,Withdrawal,Deposit\n07/06/2026,NEFT CR-RAZORPAY SOFTWARE-AXISR52026060799,,2924.95\n` }));
  const one = ok(await S.call('GET', '/api/bfu/settlements/' + s.id)); assert.equal(one.bank_line.date, '2026-06-07');
  const p = ok(await S.call('POST', `/api/bfu/settlements/${s.id}/post`)); assert.equal(p.matched, true);
  await bad(S.call('POST', `/api/bfu/settlements/${s.id}/post`), /already/, 409);
  const sum = ok(await S.call('GET', '/api/bfu/settlements-summary?from=2026-01-01&to=2026-12-31')); assert.equal(sum[0].fee, 63.6);
  const clr = (await S.db.query(`select sum(vl.dr - vl.cr)::float b from voucher_line vl join ledger l on l.id = vl.ledger_id where l.company_id = $1 and l.system_code = 'pg_account'`, [S.company])).rows[0].b;
  assert.equal(clr, 1180 - 3000);   // receipt of 1,180 in, payout of 3,000 (gross less refunds) out: the card payment and refund are still to be booked
});

test('bfu07.dashboard: balances against the books, large debits, alerts, settings, module switched off', async () => {
  const d = ok(await S.call('GET', '/api/bfu/dashboard')); const h = d.banks.find((b: any) => b.ledger_id === id.bank);
  assert.equal(h.open_lines, 0); assert.equal(d.big.length, 1); assert.ok(d.auto_rate > 0);
  const al = ok(await S.call('GET', '/api/bfu/alerts')); assert.ok(al.some((a: any) => a.code === 'bfu_big'));
  assert.ok(ok(await S.call('GET', '/api/alerts')).alerts.some((a: any) => a.code === 'bfu_big' && a.area === 'Banking'));
  ok(await S.call('PUT', '/api/bfu/settings', { auto_match: true, auto_upi: false, learn_vpa: true }));
  assert.equal(ok(await S.call('GET', '/api/bfu/meta')).settings.auto_upi, false);
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'bankfeeds',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
  try { const off = await S.call('GET', '/api/bfu/dashboard'); assert.equal(off.status, 403);
    assert.ok(!ok(await S.call('GET', '/api/alerts')).alerts.some((a: any) => String(a.code).startsWith('bfu_')));
  } finally { await S.db.query(`delete from company_module where company_id = $1 and module_key = 'bankfeeds'`, [S.company]); forget(); }
});
