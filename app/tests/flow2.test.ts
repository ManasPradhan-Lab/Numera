// FLW-07..09 day-to-day flow, round 2: the place of supply suggested from the delivery address; the statement of account
// (screen data, PDF, email with the PDF, WhatsApp share log); the receipt sent to the customer after saving.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Socket } from 'node:net';
import { PDFDocument } from 'pdf-lib';
import { signedIn } from './session.ts';
import { setMailPrivateForTests } from '../server/src/routes/mail.ts';
import { posSuggestion } from '../shared/pos.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

// A small SMTP server that takes every message and keeps it.
const got: { to: string[]; data: string }[] = []; let port = 0;
const smtp = createServer((sock: Socket) => {
  let cur = { to: [] as string[], data: '' }; let inData = false; let buf = '';
  sock.write('220 test.local ESMTP\r\n');
  sock.on('data', (x) => {
    buf += x.toString('latin1'); let at;
    while ((at = buf.indexOf('\r\n')) >= 0) {
      const ln = buf.slice(0, at); buf = buf.slice(at + 2);
      if (inData) { if (ln === '.') { inData = false; got.push(cur); cur = { to: [], data: '' }; sock.write('250 Ok\r\n'); } else cur.data += (ln.startsWith('..') ? ln.slice(1) : ln) + '\n'; continue; }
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
const pdfIn = (mail: string) => { const m = /Content-Type: application\/pdf[\s\S]*?\n\n([A-Za-z0-9+/=\n]+)/.exec(mail); return m ? Buffer.from(m[1].replace(/\n/g, ''), 'base64') : null; };

before(async () => {
  S = await signedIn('owner'); setMailPrivateForTests(true);
  await new Promise<void>(r => smtp.listen(0, '127.0.0.1', () => { port = (smtp.address() as any).port; r(); }));
  ok(await S.call('PUT', '/api/company/profile', { name: 'Api Test Co', legal_name: 'Api Test Co Pvt Ltd', constitution: 'pvt_ltd', state_code: '27', pan: 'AABCS1234F',
    address: { line1: 'Plot 14, MIDC', line2: 'Bhosari', city: 'Pune', pin: '411026' } }));
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('cus', 'Joshi Hardware', 'sd', { gstin: '27AAACJ1234Q1Z0', is_bill_wise: true, credit_days: 15, contact: { email: 'accounts@joshi.example', phone: '9822012345', address: '5 Laxmi Road', city: 'Pune', pin: '411030' } });
  await mk('sup', 'Shah Steel', 'sc', { is_bill_wise: true });
  await mk('bank', 'SBI Current', 'bank', { bank: { acno: '3010001', ifsc: 'SBIN0000123' } });
  await mk('rent', 'Office Rent', 'ie');
  id.item = ok(await S.call('POST', '/api/items', { name: 'Door Hinge', hsn: '83021010', uqc: 'NOS', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.item, qty: 1000, rate: 50 }));
  d.i1 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-02', party_id: id.cus, ref_no: 'PO-77', lines: [{ item_id: id.item, qty: 100, rate: 100 }] }));   // 11,800
  d.i2 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-10', party_id: id.cus, lines: [{ item_id: id.item, qty: 50, rate: 100 }] }));                   // 5,900
  d.rc = ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-05-25', narration: 'Cheque from Joshi', lines: [
    { ledger_id: id.bank, dr: 11800, bank: { mode: 'cheque', instrument_no: '771122', instrument_date: '2026-05-24' } },
    { ledger_id: id.cus, cr: 11800, bills: [{ ref_type: 'against', bill_name: d.i1.number, amount: 11800 }] }] }));
});
after(async () => { setMailPrivateForTests(false); smtp.close(); await S.done(); });

test('flw07: place of supply is suggested from the delivery address (s.10(1)(a) to the buyer, (b) to a third person), never forced', () => {
  const buyer = { gstin: '27AAACJ1234Q1Z0', state_code: '27' };
  // Goods to the buyer's own site in Goa: movement ends in Goa.
  const goa = posSuggestion({ label: 'Goa site', state_code: '30' }, buyer, '');
  assert.equal(goa?.code, '30'); assert.equal(goa?.third, false); assert.match(goa!.why, /10\(1\)\(a\)/);
  // Already set to Goa: nothing to suggest.
  assert.equal(posSuggestion({ label: 'Goa site', state_code: '30' }, buyer, '30'), null);
  // Same PAN, other state (the buyer's own branch): still the buyer, so where the goods end up.
  assert.equal(posSuggestion({ label: 'Goa branch', state_code: '30', gstin: '30AAACJ1234Q1Z3' }, buyer, '')?.code, '30');
  // Delivered to another business on the buyer's direction: the buyer's state, so a Goa place of supply is pointed back to 27.
  const third = posSuggestion({ label: 'Contractor', name: 'Naik Builders', state_code: '30', gstin: '30AAACN9999Q1Z2' }, buyer, '30');
  assert.equal(third?.code, '27'); assert.equal(third?.third, true); assert.match(third!.why, /Naik Builders.*10\(1\)\(b\)/);
  assert.equal(posSuggestion({ label: 'Contractor', state_code: '30', gstin: '30AAACN9999Q1Z2' }, buyer, ''), null);   // party's state already
  assert.equal(posSuggestion(null, buyer, ''), null);
});

test('flw08: statement of account: opening, entries with references, running balance, open bills; PDF; refused for other ledgers', async () => {
  const s = ok(await S.call('GET', `/api/statements/${id.cus}?from=2026-04-01&to=2026-06-30`));
  assert.equal(s.side, 'customer'); assert.equal(s.party.email, 'accounts@joshi.example'); assert.equal(s.opening, 0);
  assert.deepEqual(s.rows.map((r: any) => [r.what, r.number, r.dr, r.cr, r.balance]),
    [['Invoice', d.i1.number, 11800, 0, 11800], ['Receipt', d.rc.number, 0, 11800, 0], ['Invoice', d.i2.number, 5900, 0, 5900]]);
  assert.equal(s.rows[0].ref, 'PO-77'); assert.equal(s.closing, 5900);
  assert.deepEqual(s.open.map((b: any) => [b.bill, b.date, b.due, b.amount, b.side]), [[d.i2.number, '2026-06-10', '2026-06-25', 5900, 'Dr']]);
  assert.ok(s.open[0].overdue > 0); assert.equal(s.overdue, 5900);
  // A shorter period starts from the balance brought forward.
  const later = ok(await S.call('GET', `/api/statements/${id.cus}?from=2026-06-01&to=2026-06-30`));
  assert.equal(later.opening, 0); assert.equal(later.rows.length, 1);
  const may = ok(await S.call('GET', `/api/statements/${id.cus}?from=2026-05-10&to=2026-06-30`));
  assert.equal(may.opening, 11800);
  // PDF
  const r = await S.call('GET', `/api/statements/${id.cus}/pdf?from=2026-04-01&to=2026-06-30`);
  assert.equal(r.status, 200); assert.equal(r.headers['content-type'], 'application/pdf'); assert.match(String(r.headers['content-disposition']), /Statement Joshi Hardware 2026-04-01 to 2026-06-30\.pdf/);
  assert.ok((await PDFDocument.load(r.body)).getPageCount() >= 1);
  // Only customers and suppliers have a statement.
  const bad = await S.call('GET', `/api/statements/${id.rent}`); assert.equal(bad.status, 400); assert.match(bad.body.error, /not a customer or supplier/);
  assert.equal(ok(await S.call('GET', `/api/statements/${id.sup}`)).side, 'supplier');
});

test('flw08: statement by email with the PDF attached, logged; WhatsApp share logged', async () => {
  const pre = ok(await S.call('GET', `/api/mail/statement/${id.cus}?from=2026-04-01&upto=2026-06-30`));
  assert.equal(pre.configured, false); assert.equal(pre.to, 'accounts@joshi.example'); assert.equal(pre.phone, '9822012345');
  assert.match(pre.subject, /Statement of account 01-04-2026 to 30-06-2026/); assert.match(pre.body, /Closing balance: Rs\. 5,900\.00 Dr \(due from you\)/); assert.match(pre.body, /5,900\.00 is past its due date/);
  assert.equal((await S.call('POST', `/api/mail/statement/${id.cus}`, { from: '2026-04-01', upto: '2026-06-30' })).status, 409);   // no mail server yet
  ok(await S.call('PUT', '/api/mail/settings', { host: '127.0.0.1', port, security: 'none', from_email: 'accounts@apitest.example', from_name: 'Api Test Co' }));
  const n = got.length;
  const sent = ok(await S.call('POST', `/api/mail/statement/${id.cus}`, { from: '2026-04-01', upto: '2026-06-30', cc: 'owner@apitest.example' }));
  assert.equal(sent.status, 'sent'); assert.equal(sent.kind, 'statement'); assert.equal(got.length, n + 1);
  assert.deepEqual(got[n].to, ['accounts@joshi.example', 'owner@apitest.example']);
  const pdf = pdfIn(got[n].data); assert.ok(pdf && pdf.subarray(0, 4).toString() === '%PDF', 'PDF attached');
  const share = ok(await S.call('POST', '/api/mail/share', { kind: 'statement', ledger_id: id.cus, to: '9822012345', subject: pre.subject }));
  assert.ok(share.id);
  const log = ok(await S.call('GET', `/api/mail/statement/${id.cus}`)).log;
  assert.deepEqual(log.map((x: any) => [x.channel, x.status]), [['whatsapp', 'shared'], ['email', 'sent']]);
  const noMail = await S.call('POST', `/api/mail/statement/${id.sup}`, {}); assert.equal(noMail.status, 400); assert.match(noMail.body.error, /Shah Steel's email address/);
});

test('flw09: a saved receipt goes to the customer by email with its PDF; only posted receipts', async () => {
  const pre = ok(await S.call('GET', `/api/mail/receipt/${d.rc.id}`));
  assert.equal(pre.to, 'accounts@joshi.example'); assert.match(pre.subject, new RegExp(`Payment receipt ${d.rc.number.replace('/', '\\/')} - Rs\\. 11,800\\.00`));
  assert.match(pre.body, /received Rs\. 11,800\.00 \(.*\) on 25-05-2026 by CHEQUE No\. 771122/); assert.match(pre.body, new RegExp(`set against: ${d.i1.number}`)); assert.match(pre.body, /realisation of the cheque/);
  const n = got.length;
  const sent = ok(await S.call('POST', `/api/mail/receipt/${d.rc.id}`, {}));
  assert.equal(sent.status, 'sent'); assert.equal(sent.kind, 'receipt'); assert.ok(pdfIn(got[n].data));
  assert.equal(ok(await S.call('GET', `/api/mail/receipt/${d.rc.id}`)).log.length, 1);
  // A payment voucher is not a receipt to send.
  const pv = ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-06-01', lines: [{ ledger_id: id.rent, dr: 2000 }, { ledger_id: id.bank, cr: 2000 }] }));
  const r = await S.call('POST', `/api/mail/receipt/${pv.id}`, {}); assert.equal(r.status, 400); assert.match(r.body.error, /Only a receipt/);
  // VP01 knows the party's email for the box.
  assert.equal(ok(await S.call('GET', `/api/vouchers/${d.rc.id}/print`)).party.email, 'accounts@joshi.example');
});
