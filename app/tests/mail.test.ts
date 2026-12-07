// SAL-10 email from Numera through the company's mail server (a small SMTP server stands in here), automatic sends,
// the sent log and WhatsApp share logging. SAL-11 print templates: layout, pictures, customer templates, PDF follows them.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Socket } from 'node:net';
import { PDFDocument } from 'pdf-lib';
import { signedIn } from './session.ts';
import { runMailJobs, fill, invoiceMessage, addresses, setMailPrivateForTests } from '../server/src/routes/mail.ts';
import { normLayout } from '../shared/printlayout.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

// A tiny SMTP server: takes every message (or refuses all with refuse = true) and keeps what it got.
type Got = { from: string; to: string[]; data: string; auth: string | null };
const got: Got[] = []; let refuse = false; let port = 0;
const smtp = createServer((sock: Socket) => {
  let cur: Got = { from: '', to: [], data: '', auth: null }; let inData = false; let buf = '';
  sock.write('220 test.local ESMTP\r\n');
  sock.on('data', (d) => {
    buf += d.toString('latin1');
    let at;
    while ((at = buf.indexOf('\r\n')) >= 0) {
      const ln = buf.slice(0, at); buf = buf.slice(at + 2);
      if (inData) { if (ln === '.') { inData = false; got.push(cur); cur = { from: '', to: [], data: '', auth: cur.auth }; sock.write('250 2.0.0 Ok: queued as T1\r\n'); } else cur.data += (ln.startsWith('..') ? ln.slice(1) : ln) + '\n'; continue; }
      const cmd = ln.slice(0, 4).toUpperCase();
      if (cmd === 'EHLO') sock.write('250-test.local\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n');
      else if (cmd === 'HELO') sock.write('250 test.local\r\n');
      else if (cmd === 'AUTH') { cur.auth = Buffer.from(ln.split(' ')[2] || '', 'base64').toString(); sock.write(refuse ? '535 5.7.8 Authentication failed\r\n' : '235 2.7.0 Ok\r\n'); }
      else if (cmd === 'MAIL') { if (refuse) sock.write('550 5.7.1 Not allowed\r\n'); else { cur.from = ln; sock.write('250 Ok\r\n'); } }
      else if (cmd === 'RCPT') { cur.to.push(ln.replace(/.*<(.*)>.*/, '$1')); sock.write('250 Ok\r\n'); }
      else if (cmd === 'DATA') { inData = true; sock.write('354 End data with <CR><LF>.<CR><LF>\r\n'); }
      else if (cmd === 'QUIT') { sock.write('221 Bye\r\n'); sock.end(); }
      else if (cmd === 'RSET' || cmd === 'NOOP') sock.write('250 Ok\r\n');
      else sock.write('502 Command not implemented\r\n');
    }
  });
  sock.on('error', () => {});
});
const cfg = (extra: any = {}) => ({ host: '127.0.0.1', port, security: 'none', from_email: 'accounts@apitest.example', from_name: 'Api Test Co', ...extra });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

before(async () => {
  S = await signedIn('owner'); setMailPrivateForTests(true);   // the fake mail server is on this machine
  await new Promise<void>(r => smtp.listen(0, '127.0.0.1', () => { port = (smtp.address() as any).port; r(); }));
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Mail Customer', group_id: await S.group('sd'), is_bill_wise: true, credit_days: 15, contact: { email: 'buyer@cust.example', phone: '9876543210' } })).id;
  id.nomail = ok(await S.call('POST', '/api/ledgers', { name: 'Paper Customer', group_id: await S.group('sd'), is_bill_wise: true })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Mail Consulting', hsn: '998311', uqc: 'OTH', is_service: true, gst_rate: 18 })).id;
  id.inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-10', party_id: id.cust, lines: [{ item_id: id.svc, qty: 2, rate: 7500 }] })).id;
});
after(async () => { setMailPrivateForTests(false); smtp.close(); await S.done(); });

test('mail.words: placeholders, addresses and the standard invoice message', () => {
  assert.equal(fill('Hi {customer},\n{due_line}\n\n\n{x}', { customer: 'Ram', due_line: '' }), 'Hi Ram,\n\n{x}');
  assert.deepEqual(addresses('a@b.in, c@d.com'), ['a@b.in', 'c@d.com']);
  assert.throws(() => addresses('not-an-address'), /not an email/);
  const m = invoiceMessage({ kind: 'sales', number: 'INV/1', date: '2026-09-10', due_amount: 100, upi: { id: 'shop@upi' }, doc: { party: { name: 'Ram' }, supplier: { name: 'Shop' }, totals: { total: 17700 }, due_date: '2026-09-25' } }, null);
  assert.equal(m.subject, 'Invoice INV/1 from Shop'); assert.match(m.body, /₹17,700\.00/); assert.match(m.body, /Amount due: ₹100\.00 by 25-09-2026/); assert.match(m.body, /UPI to shop@upi/);
});

test('mail.settings: owner sets the server; password kept sealed and never shown; test message goes out', async () => {
  assert.equal((await S.call('POST', '/api/mail/test', {})).status, 409);   // nothing set up yet
  assert.equal((await S.call('PUT', '/api/mail/settings', cfg({ from_email: 'bad' }))).status, 400);
  ok(await S.call('PUT', '/api/mail/settings', cfg({ username: 'accounts', password: 'S3cret!pass' })));
  const raw = (await S.db.query('select password from mail_setting where company_id = $1', [S.company])).rows[0].password as Buffer;
  assert.ok(!raw.toString('latin1').includes('S3cret'));
  const st = ok(await S.call('GET', '/api/mail/settings')); assert.equal(st.has_password, true); assert.ok(!JSON.stringify(st).includes('S3cret')); assert.equal(st.password, undefined);
  ok(await S.call('PUT', '/api/mail/settings', cfg({ username: 'accounts' })));   // blank password keeps the old one
  got.length = 0; const t = ok(await S.call('POST', '/api/mail/test', { to: 'me@apitest.example' })); assert.equal(t.status, 'sent');
  assert.equal(got.length, 1); assert.deepEqual(got[0].to, ['me@apitest.example']); assert.match(got[0].auth || '', /accounts.S3cret!pass/);
  refuse = true; const bad = await S.call('POST', '/api/mail/test', {}); refuse = false;
  assert.equal(bad.status, 502); assert.match(bad.body.error, /Not sent/);
  ok(await S.call('PUT', '/api/mail/settings', cfg()));   // no user name: no sign-in
});

test('mail.invoice: preview, send with the PDF attached, logged; WhatsApp share logged; failed send retried', async () => {
  const p = ok(await S.call('GET', `/api/mail/invoice/${id.inv}`)); assert.equal(p.to, 'buyer@cust.example'); assert.equal(p.configured, true); assert.match(p.subject, /^Invoice /);
  got.length = 0;
  const r = ok(await S.call('POST', `/api/mail/invoice/${id.inv}`, { cc: 'owner@apitest.example', body: p.body + '\nPS: thank you' })); assert.equal(r.status, 'sent');
  assert.deepEqual(got[0].to.sort(), ['buyer@cust.example', 'owner@apitest.example']);
  assert.match(got[0].data, /Content-Type: application\/pdf/); assert.match(got[0].data, /PS: thank you/);
  assert.equal((await S.call('POST', `/api/mail/invoice/${id.inv}`, { to: 'x' })).status, 400);
  ok(await S.call('POST', '/api/mail/share', { kind: 'invoice', voucher_id: id.inv, to: '+91 98765 43210' }));
  refuse = true; const f = await S.call('POST', `/api/mail/invoice/${id.inv}`, {}); refuse = false; assert.equal(f.status, 502);
  const log = ok(await S.call('GET', '/api/mail/log'));
  const failed = log.rows.find((x: any) => x.status === 'failed'); assert.ok(failed && failed.number && failed.party === 'Mail Customer');
  assert.ok(log.rows.some((x: any) => x.channel === 'whatsapp' && x.to_addr === '919876543210'));
  assert.equal(ok(await S.call('POST', `/api/mail/log/${failed.id}/retry`, {})).status, 'sent');
  assert.equal((await S.call('POST', `/api/mail/log/${failed.id}/retry`, {})).status, 409);   // already sent
  assert.ok(ok(await S.call('GET', `/api/mail/invoice/${id.inv}`)).log.length >= 3);
});

test('mail.reminder: the RM01 letter by email, logged as a reminder with a follow-up date', async () => {
  got.length = 0;
  const r = ok(await S.call('POST', `/api/mail/reminder/${id.cust}`, { level: 2 })); assert.equal(r.status, 'sent');
  assert.match(got[0].data, /We wrote to you earlier/);
  const L = ok(await S.call('GET', `/api/reminders/${id.cust}/log`)); assert.equal(L[0].channel, 'email'); assert.equal(L[0].level, 2); assert.ok(L[0].next_on);
});

test('mail.auto: new invoices go out once by themselves; reminders once a day to customers due a follow-up', async () => {
  ok(await S.call('PUT', '/api/mail/settings', cfg({ auto_invoice: true, auto_reminder: true, reminder_every: 7 })));
  const old = id.inv;   // made before auto-send was on: not sent
  const fresh = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-20', party_id: id.cust, lines: [{ item_id: id.svc, qty: 1, rate: 1000 }] })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-20', party_id: id.nomail, lines: [{ item_id: id.svc, qty: 1, rate: 1000 }] }));   // no email: skipped
  got.length = 0; await S.db.query(`delete from party_reminder where ledger_id = $1`, [id.cust]);
  const a = await runMailJobs({ anyHour: true });
  const mine = got.filter(g => g.data.includes('Mail Customer') || g.to.includes('buyer@cust.example'));
  assert.ok(mine.some(g => /application\/pdf/.test(g.data)), 'invoice sent with PDF'); assert.ok(a.invoices >= 1 && a.reminders >= 1);
  const sent = (await S.db.query(`select voucher_id, auto from mail_log where company_id = $1 and kind = 'invoice' and auto`, [S.company])).rows;
  assert.deepEqual(sent.map((x: any) => x.voucher_id), [fresh]); assert.ok(!sent.some((x: any) => x.voucher_id === old));
  const rem = (await S.db.query(`select note, created_by from party_reminder where ledger_id = $1`, [id.cust])).rows; assert.equal(rem.length, 1); assert.match(rem[0].note, /Sent automatically/);
  await runMailJobs({ anyHour: true });   // second run the same day: nothing new
  assert.equal((await S.db.query(`select count(*)::int n from mail_log where company_id = $1 and auto`, [S.company])).rows[0].n, 2);
  assert.equal((await S.db.query(`select count(*)::int n from app_session where user_id = $1`, [S.user])).rows[0].n, 1);   // the job's sign-in is removed
  ok(await S.call('PUT', '/api/mail/settings', cfg()));
});

test('mail.private (BUG-39): a mail server inside a private network or the cloud metadata address is refused', async () => {
  setMailPrivateForTests(false);
  try {
    for (const host of ['169.254.169.254', '127.0.0.1', '10.0.0.5', 'localhost'])
      assert.match((await S.call('PUT', '/api/mail/settings', cfg({ host }))).body.error, /private network/, host);
    // A server saved earlier (or that now points inside) is refused at send time too, without connecting.
    const n = got.length; const r = await S.call('POST', '/api/mail/test', {}); assert.equal(r.status, 502); assert.match(r.body.error, /private network/); assert.equal(got.length, n);
  } finally { setMailPrivateForTests(true); }
});

test('mail.retry (BUG-39 note): an automatic invoice send that failed before sending is tried again with the customer address', async () => {
  ok(await S.call('PUT', '/api/mail/settings', cfg({ auto_invoice: true })));
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-22', party_id: id.cust, lines: [{ item_id: id.svc, qty: 1, rate: 300 }] })).id;
  // As the job logs it when the invoice could not be read or drawn:
  await S.db.query(`insert into mail_log (company_id, kind, voucher_id, to_addr, subject, auto, status, error, attempts, next_at, created_by) values ($1,'invoice',$2,'','',true,'failed','boom',1, now() - interval '1 minute',$3)`, [S.company, inv, S.user]);
  got.length = 0; await runMailJobs();
  const m = (await S.db.query(`select status, to_addr, subject from mail_log where voucher_id = $1`, [inv])).rows; assert.equal(m.length, 1);
  assert.equal(m[0].status, 'sent'); assert.equal(m[0].to_addr, 'buyer@cust.example'); assert.match(m[0].subject, /^Invoice /); assert.ok(got.some(g => /application\/pdf/.test(g.data)));
  // By hand: Send Again on such a row fills the address too.
  const inv2 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-22', party_id: id.cust, lines: [{ item_id: id.svc, qty: 1, rate: 200 }] })).id;
  const row = (await S.db.query(`insert into mail_log (company_id, kind, voucher_id, to_addr, subject, auto, status, error, attempts, created_by) values ($1,'invoice',$2,'','',true,'failed','boom',3,$3) returning id`, [S.company, inv2, S.user])).rows[0];
  assert.equal(ok(await S.call('POST', `/api/mail/log/${row.id}/retry`, {})).status, 'sent');
  ok(await S.call('PUT', '/api/mail/settings', cfg()));
});

test('print.templates: layout made safe, one default, pictures checked, customer template, PDF follows', async () => {
  assert.deepEqual(normLayout({ accent: 'red', paper: 'a5', show: { bank: false, x: 1 } }).accent, 'ink');
  assert.equal(normLayout({ paper: 'a5' }).paper, 'a5');
  const a = ok(await S.call('POST', '/api/print-templates', { name: 'Classic', layout: { accent: 'blue', footer: 'Thank you for shopping', show: { bank: false } } }));
  assert.equal(a.is_default, true); assert.equal(a.layout.show.bank, false); assert.equal(a.layout.show.words, true);
  const b = ok(await S.call('POST', '/api/print-templates', { name: 'Export A5', layout: { paper: 'a5', font: 'serif' }, parties: [id.cust] }));
  assert.equal(b.is_default, false); assert.equal(b.parties[0].name, 'Mail Customer');
  assert.equal((await S.call('POST', '/api/print-templates', { name: 'classic' })).status, 400);   // same name
  assert.equal((await S.call('PUT', `/api/print-templates/${a.id}/logo`, { file: Buffer.from('GIF89a....').toString('base64') })).status, 400);
  ok(await S.call('PUT', `/api/print-templates/${a.id}/logo`, { file: PNG.toString('base64') }));
  const img = await S.call('GET', `/api/print-templates/${a.id}/logo`); assert.equal(img.headers['content-type'], 'image/png');
  // Which template an invoice uses: the customer's own, else the default.
  assert.equal(ok(await S.call('GET', `/api/print-templates/for/${id.inv}`)).name, 'Export A5');
  const other = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-21', party_id: id.nomail, lines: [{ item_id: id.svc, qty: 1, rate: 500 }] })).id;
  const f = ok(await S.call('GET', `/api/print-templates/for/${other}`)); assert.equal(f.name, 'Classic'); assert.equal(f.has_logo, true);
  // The PDF is A5 for the customer with the A5 template, A4 otherwise.
  const size = async (v: string) => { const p = ok(await S.call('POST', `/api/invoices/${v}/pdf`, {})); const d = await PDFDocument.load(Buffer.from(p.pdf, 'base64')); return Math.round(d.getPage(0).getWidth()); };
  assert.equal(await size(id.inv), 420); assert.equal(await size(other), 595);
  ok(await S.call('PUT', `/api/print-templates/${b.id}`, { name: 'Export A5', layout: { paper: 'a5' }, is_default: true, parties: [] }));
  const list = ok(await S.call('GET', '/api/print-templates')).templates; assert.deepEqual(list.map((t: any) => [t.name, t.is_default]), [['Export A5', true], ['Classic', false]]);
  ok(await S.call('DELETE', `/api/print-templates/${b.id}`));
  assert.equal(ok(await S.call('GET', '/api/print-templates')).templates[0].is_default, true);   // the remaining one takes over
});
