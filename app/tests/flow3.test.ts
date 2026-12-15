// FLW-10..12 day-to-day flow, round 3: statements to every customer with a balance (by hand and on the 1st of the month);
// every new receipt emailed automatically; "Deliver to" our branch on purchase orders.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Socket } from 'node:net';
import { signedIn } from './session.ts';
import { setMailPrivateForTests, runMailJobs } from '../server/src/routes/mail.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

const got: { to: string[]; data: string }[] = []; let port = 0;
const smtp = createServer((sock: Socket) => {
  let cur = { to: [] as string[], data: '' }; let inData = false; let buf = '';
  sock.write('220 test.local ESMTP\r\n');
  sock.on('data', (x) => {
    buf += x.toString('latin1'); let at;
    while ((at = buf.indexOf('\r\n')) >= 0) {
      const ln = buf.slice(0, at); buf = buf.slice(at + 2);
      if (inData) { if (ln === '.') { inData = false; got.push(cur); cur = { to: [], data: '' }; sock.write('250 Ok\r\n'); } else cur.data += ln + '\n'; continue; }
      const cmd = ln.slice(0, 4).toUpperCase();
      if (cmd === 'EHLO') sock.write('250-test.local\r\n250 8BITMIME\r\n');
      else if (cmd === 'RCPT') { cur.to.push(ln.replace(/.*<(.*)>.*/, '$1')); sock.write('250 Ok\r\n'); }
      else if (cmd === 'DATA') { inData = true; sock.write('354 go\r\n'); }
      else if (cmd === 'QUIT') { sock.write('221 Bye\r\n'); sock.end(); }
      else sock.write('250 Ok\r\n');
    }
  });
  sock.on('error', () => {});
});
const logOf = async (kind: string) => (await S.db.query(`select m.ledger_id, m.voucher_id, m.to_addr, m.status, m.auto from mail_log m where m.company_id = $1 and m.kind = $2 order by m.created_at`, [S.company, kind])).rows;

before(async () => {
  S = await signedIn('owner'); setMailPrivateForTests(true);
  await new Promise<void>(r => smtp.listen(0, '127.0.0.1', () => { port = (smtp.address() as any).port; r(); }));
  ok(await S.call('PUT', '/api/company/profile', { name: 'Api Test Co', legal_name: 'Api Test Co Pvt Ltd', constitution: 'pvt_ltd', state_code: '27', pan: 'AABCS1234F',
    address: { line1: 'Plot 14, MIDC', line2: 'Bhosari', city: 'Pune', pin: '411026' } }));
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('a', 'Arora Traders', 'sd', { is_bill_wise: true, contact: { email: 'a@arora.example' } });
  await mk('b', 'Bhide Stores', 'sd', { is_bill_wise: true, contact: { email: 'b@bhide.example' } });
  await mk('c', 'Chavan Paper Mart', 'sd', { is_bill_wise: true });                 // no email
  await mk('z', 'Zero Balance Co', 'sd', { is_bill_wise: true, contact: { email: 'z@zero.example' } });
  await mk('sup', 'Deshmukh Metals', 'sc', { gstin: '27AAFFD5678L1Z4', state_code: '27', is_bill_wise: true });
  await mk('bank', 'Axis Current', 'bank', { bank: { acno: '9110001', ifsc: 'UTIB0000123' } });
  id.item = ok(await S.call('POST', '/api/items', { name: 'Steel Bracket', hsn: '73269099', uqc: 'NOS', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.item, qty: 1000, rate: 50 }));
  for (const k of ['a', 'b', 'c']) ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id[k], lines: [{ item_id: id.item, qty: 10, rate: 100 }] }));
  ok(await S.call('PUT', '/api/mail/settings', { host: '127.0.0.1', port, security: 'none', from_email: 'accounts@apitest.example', reminder_hour: 0 }));
});
after(async () => { setMailPrivateForTests(false); smtp.close(); await S.done(); });

test('flw10: statements to every customer with a balance: list, send by hand (skipping those without email), and once a month by itself', async () => {
  const list = ok(await S.call('GET', '/api/mail/statements?upto=2026-05-31'));
  assert.deepEqual(list.rows.map((r: any) => [r.name, r.closing, !!r.email]), [['Arora Traders', 1180, true], ['Bhide Stores', 1180, true], ['Chavan Paper Mart', 1180, false]]);
  const n = got.length;
  const r = ok(await S.call('POST', '/api/mail/statements', { from: '2026-04-01', upto: '2026-05-31', ids: [id.a, id.c] }));   // Bhide unticked
  assert.equal(r.sent, 1); assert.deepEqual(r.no_email, ['Chavan Paper Mart']); assert.equal(got.length, n + 1); assert.deepEqual(got[n].to, ['a@arora.example']);
  assert.match(got[n].data, /Statement of account 01-04-2026 to 31-05-2026/);
  assert.equal(ok(await S.call('GET', '/api/mail/statements?upto=2026-05-31')).rows[0].last_sent != null, true);
  // Monthly: turned on, the first run of July sends April-June to everyone with a balance and an email; a second run that month does nothing.
  ok(await S.call('PUT', '/api/mail/settings', { host: '127.0.0.1', port, security: 'none', from_email: 'accounts@apitest.example', reminder_hour: 0, auto_statement: true }));
  const before = (await logOf('statement')).length;
  await runMailJobs({ anyHour: true, today: '2026-07-01' });
  const auto = (await logOf('statement')).slice(before);
  assert.deepEqual(auto.map((x: any) => [x.to_addr, x.status, x.auto]).sort(), [['a@arora.example', 'sent', true], ['b@bhide.example', 'sent', true]]);
  assert.match(got[got.length - 1].data, /01-04-2026 to 30-06-2026/);
  await runMailJobs({ anyHour: true, today: '2026-07-15' });
  assert.equal((await logOf('statement')).length, before + 2);
});

test('flw11: with automatic receipts on, each new receipt is emailed once with its PDF; earlier receipts and suppliers are not', async () => {
  const old = ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-05-20', lines: [{ ledger_id: id.bank, dr: 500 }, { ledger_id: id.b, cr: 500, bills: [{ ref_type: 'on_account', bill_name: '', amount: 500 }] }] }));
  ok(await S.call('PUT', '/api/mail/settings', { host: '127.0.0.1', port, security: 'none', from_email: 'accounts@apitest.example', reminder_hour: 0, auto_receipt: true }));
  const s1 = ok(await S.call('GET', '/api/mail/settings')); assert.equal(s1.auto_receipt, true); assert.ok(s1.auto_receipt_since); assert.equal(s1.auto_statement, false);
  d.rc = ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-05-21', lines: [{ ledger_id: id.bank, dr: 1180 }, { ledger_id: id.a, cr: 1180, bills: [{ ref_type: 'fifo', bill_name: '', amount: 1180 }] }] }));
  d.rcNoMail = ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-05-21', lines: [{ ledger_id: id.bank, dr: 100 }, { ledger_id: id.c, cr: 100, bills: [{ ref_type: 'on_account', bill_name: '', amount: 100 }] }] }));
  const n = got.length;
  await runMailJobs({ anyHour: true });
  await runMailJobs({ anyHour: true });
  const rows = await logOf('receipt');
  assert.deepEqual(rows.map((x: any) => [x.voucher_id, x.to_addr, x.status, x.auto]), [[d.rc.id, 'a@arora.example', 'sent', true]]);
  assert.ok(!rows.some((x: any) => x.voucher_id === old.id));
  assert.equal(got.length, n + 1); assert.match(got[n].data, /Payment receipt/); assert.match(got[n].data, /application\/pdf/);
  // Saving again later keeps the "since" time (no flood of old receipts when settings are re-saved).
  ok(await S.call('PUT', '/api/mail/settings', { host: '127.0.0.1', port, security: 'none', from_email: 'accounts@apitest.example', reminder_hour: 0, auto_receipt: true }));
  assert.equal(ok(await S.call('GET', '/api/mail/settings')).auto_receipt_since, s1.auto_receipt_since);
});

test('flw12: a purchase order for another branch carries "Deliver to" that branch and buys on its GSTIN (inter-state)', async () => {
  const reg = ok(await S.call('POST', '/api/gst-registrations', { gstin: '29AABCS1234F1ZN', valid_from: '2025-04-01' }));
  id.blr = ok(await S.call('POST', '/api/branches', { code: 'BLR', name: 'Bengaluru Depot', gst_registration_id: reg.id, address: { line1: 'Plot 7, Peenya Industrial Area', city: 'Bengaluru', pin: '560058' } })).id;
  const bad = await S.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-06-02', party_id: id.sup, branch_id: '00000000-0000-0000-0000-000000000000', lines: [{ item_id: id.item, qty: 10, rate: 40 }] });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /one of your branches/);
  const po = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-06-02', party_id: id.sup, branch_id: id.blr, lines: [{ item_id: id.item, qty: 100, rate: 40 }] }));
  const doc = ok(await S.call('GET', '/api/orders/' + po.id)).doc;
  assert.equal(doc.deliver_to.name, 'Bengaluru Depot'); assert.equal(doc.deliver_to.city, 'Bengaluru'); assert.equal(doc.deliver_to.gstin, '29AABCS1234F1ZN'); assert.equal(doc.deliver_to.state, '29');
  assert.equal(doc.supplier.gstin, '29AABCS1234F1ZN');
  assert.ok(doc.totals.igst > 0, 'Maharashtra supplier to a Karnataka branch is inter-state'); assert.equal(doc.totals.cgst || 0, 0);
  // Without a branch: the main registration, intra-state.
  const po2 = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-06-02', party_id: id.sup, lines: [{ item_id: id.item, qty: 10, rate: 40 }] }));
  const d2 = ok(await S.call('GET', '/api/orders/' + po2.id)).doc; assert.equal(d2.deliver_to, undefined); assert.ok(d2.totals.cgst > 0);
});
