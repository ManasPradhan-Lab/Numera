// FLW-13..16 day-to-day flow, round 4: UPI QR on the statement of account; salary bank advice (letter + CSV); payslips by
// email with their PDF; what is owed on GST Payable after the GSTR-3B set-off (for "Pay GST").
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Socket } from 'node:net';
import { signedIn } from './session.ts';
import { setMailPrivateForTests } from '../server/src/routes/mail.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; let run: any;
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

before(async () => {
  S = await signedIn('owner'); setMailPrivateForTests(true);
  await new Promise<void>(r => smtp.listen(0, '127.0.0.1', () => { port = (smtp.address() as any).port; r(); }));
  ok(await S.call('PUT', '/api/company/profile', { name: 'Api Test Co', legal_name: 'Api Test Co Pvt Ltd', constitution: 'pvt_ltd', state_code: '27', pan: 'AABCS1234F',
    address: { line1: 'Plot 14, MIDC', line2: 'Bhosari', city: 'Pune', pin: '411026' } }));
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  id.cus = ok(await S.call('POST', '/api/ledgers', { name: 'Kulkarni Agencies', group_id: await S.group('sd'), gstin: '27AAACK1234Q1Z1', is_bill_wise: true })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Shinde Wire', group_id: await S.group('sc'), gstin: '27AAFFS5678L1Z4', is_bill_wise: true })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Salary A/c', group_id: await S.group('bank'), bank: { acno: '50200012345678', ifsc: 'HDFC0000123' } })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Copper Wire', hsn: '74081110', uqc: 'KGS', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.item, qty: 500, rate: 500 }));
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-06-03', party_id: id.sup, ref_no: 'SW/101', lines: [{ item_id: id.item, qty: 10, rate: 600 }] }));    // ITC 1,080
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-10', party_id: id.cus, lines: [{ item_id: id.item, qty: 20, rate: 1000 }] }));                   // tax 3,600
  ok(await S.call('PUT', '/api/mail/settings', { host: '127.0.0.1', port, security: 'none', from_email: 'accounts@apitest.example' }));
  // Payroll: two people with bank details, one without, one without an email.
  const emp = async (name: string, extra: any) => ok(await S.call('POST', '/api/hr/employees', { name, doj: '2026-04-01', pf_on: false, esi_on: false, ...extra })).id;
  id.e1 = await emp('Meera Joshi', { email: 'meera@apitest.example', bank: { acno: '1234567890', ifsc: 'SBIN0001234', name: 'MEERA S JOSHI' } });
  id.e2 = await emp('Sunil Pawar', { email: 'sunil@apitest.example', bank: { acno: '9876543210', ifsc: 'ICIC0000456' } });
  id.e3 = await emp('Kiran More', {});
  for (const e of [id.e1, id.e2, id.e3]) ok(await S.call('PUT', `/api/payroll/structure/${e}`, { from_date: '2026-04-01', lines: [{ code: 'BASIC', value: 20000 }] }));
  const marks: any[] = [];
  for (let d = 1; d <= 30; d++) { const dt = `2026-11-${String(d).padStart(2, '0')}`; if (new Date(dt).getUTCDay() !== 0) for (const e of [id.e1, id.e2, id.e3]) marks.push({ employee_id: e, date: dt, status: 'P' }); }
  ok(await S.call('POST', '/api/hr/attendance/bulk', { marks }));
  run = ok(await S.call('POST', '/api/payroll/runs', { month: '2026-11' }));
});
after(async () => { setMailPrivateForTests(false); smtp.close(); await S.done(); });

test('flw13: a customer who owes us gets the UPI ID and a QR for the balance on the statement (and none when no UPI ID or nothing owed)', async () => {
  assert.equal(ok(await S.call('GET', `/api/statements/${id.cus}?from=2026-04-01&to=2026-06-30`)).upi, null);
  ok(await S.call('PUT', '/api/settings/sales.upi_id', { value: 'apitest@okhdfcbank' }));
  const s = ok(await S.call('GET', `/api/statements/${id.cus}?from=2026-04-01&to=2026-06-30`));
  assert.equal(s.upi.amount, 23600); assert.equal(s.upi.id, 'apitest@okhdfcbank'); assert.match(s.upi.link, /^upi:\/\/pay\?pa=apitest%40okhdfcbank&pn=.*&am=23600\.00&cu=INR/);
  const pre = ok(await S.call('GET', `/api/mail/statement/${id.cus}?from=2026-04-01&upto=2026-06-30`)); assert.match(pre.body, /Pay by UPI to apitest@okhdfcbank/);
  assert.equal(ok(await S.call('GET', `/api/statements/${id.sup}?from=2026-04-01&to=2026-06-30`)).upi, null);   // a supplier: we owe them
  const pdf = await S.call('GET', `/api/statements/${id.cus}/pdf?from=2026-04-01&to=2026-06-30`); assert.equal(pdf.status, 200);
  assert.ok(pdf.body.includes(Buffer.from('/Subtype /Image')), 'QR image in the PDF');
});

test('flw14: salary bank advice lists each account and net pay, names those without bank details, and gives a CSV; only after posting', async () => {
  assert.equal((await S.call('GET', `/api/payroll/runs/${run.id}/bank-advice`)).status, 409);
  run = ok(await S.call('POST', `/api/payroll/runs/${run.id}/post`, {}));
  ok(await S.call('POST', `/api/payroll/runs/${run.id}/pay`, { bank_ledger_id: id.bank, date: '2026-12-01' }));
  const a = ok(await S.call('GET', `/api/payroll/runs/${run.id}/bank-advice`));
  const net = run.slips.find((x: any) => x.employee_id === id.e1).net;
  assert.deepEqual(a.rows.map((r: any) => [r.name, r.acno, r.ifsc]), [['MEERA S JOSHI', '1234567890', 'SBIN0001234'], ['Sunil Pawar', '9876543210', 'ICIC0000456']]);
  assert.equal(a.rows[0].net, net); assert.equal(a.total, Math.round(a.rows.reduce((t: number, r: any) => t + r.net, 0) * 100) / 100);
  assert.deepEqual(a.missing.map((m: any) => m.name), ['Kiran More']); assert.equal(a.bank, 'HDFC Salary A/c'); assert.equal(a.bank_acno, '50200012345678'); assert.match(a.words, /Rupees/);
  const csv = await S.call('GET', `/api/payroll/runs/${run.id}/bank-advice.csv`);
  assert.equal(csv.status, 200); assert.match(String(csv.headers['content-type']), /text\/csv/);
  const lines = String(csv.body).trim().split('\r\n'); assert.equal(lines.length, 3); assert.match(lines[1], /^1,MEERA S JOSHI,1234567890,SBIN0001234,\d+\.\d\d,Salary 2026-11 /);
  const clerk = await signedIn('accountant'); try { /* another company: not found */ assert.equal((await clerk.call('GET', `/api/payroll/runs/${run.id}/bank-advice`)).status, 404); } finally { await clerk.done(); }
});

test('flw15: payslips go by email to each employee with an email, as a PDF, logged once per payslip', async () => {
  const pre = ok(await S.call('GET', `/api/mail/payslips/${run.id}`));
  assert.equal(pre.configured, true); assert.deepEqual(pre.rows.map((r: any) => [r.name, !!r.email]), [['Kiran More', false], ['Meera Joshi', true], ['Sunil Pawar', true]]);
  const n = got.length;
  const r = ok(await S.call('POST', `/api/mail/payslips/${run.id}`, {}));
  assert.equal(r.sent, 2); assert.deepEqual(r.no_email, ['Kiran More']); assert.equal(got.length, n + 2);
  const m = got.slice(n).find(x => x.to[0] === 'meera@apitest.example')!; assert.match(m.data, /Payslip for November 2026/); assert.match(m.data, /application\/pdf/);
  const after = ok(await S.call('GET', `/api/mail/payslips/${run.id}`)); assert.ok(after.rows.find((x: any) => x.name === 'Meera Joshi').sent_at);
  // Only one person again.
  const one = ok(await S.call('POST', `/api/mail/payslips/${run.id}`, { ids: [after.rows.find((x: any) => x.name === 'Sunil Pawar').id] })); assert.equal(one.sent, 1);
  const clerk = await signedIn('accountant'); try { assert.equal((await clerk.call('POST', `/api/mail/payslips/${run.id}`, {})).status, 404); } finally { await clerk.done(); }
});

test('flw16: after the GSTR-3B set-off, GST Payable shows what is still to pay in cash; paying it clears it', async () => {
  assert.equal(ok(await S.call('GET', '/api/gst/payable')).due, 0);
  ok(await S.call('POST', '/api/gst/gstr3b/setoff', { period: '2026-06' }));
  const p = ok(await S.call('GET', '/api/gst/payable'));
  assert.equal(p.due, 2520); assert.equal(p.ledger, 'GST Payable');            // 3,600 output - 1,080 credit
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-07-18', narration: 'GST paid for 2026-06 by challan (PMT-06)', lines: [{ ledger_id: p.ledger_id, dr: 2520 }, { ledger_id: id.bank, cr: 2520 }] }));
  assert.equal(ok(await S.call('GET', '/api/gst/payable')).due, 0);
});
