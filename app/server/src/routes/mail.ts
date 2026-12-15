// SAL-10 Invoices and payment reminders by email from Numera, through the company's own mail server (SMTP: Gmail,
// Outlook, Zoho or the web host's), with the invoice PDF attached; sent by hand or automatically (new invoices, and
// reminders to overdue customers once a day). WhatsApp stays a share link (wa.me): the Business API is paid and not
// approved, so a WhatsApp share is only logged. Screens ML01 Email Settings and ML02 Sent Log; buttons on the invoice and RM01.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import nodemailer from 'nodemailer';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from './common.ts';
import { sealP12 as seal, openP12 as unseal, invoicePdf } from '../lib/invoicepdf.ts';
import { templateFor } from './printtemplates.ts';
import { privateIp } from './integrations.ts';
import { reminderList, reminderLetter } from './reminders.ts';
import { buildStatement, statementText, statementPdf, receiptText, receiptPdf } from './statements.ts';
import { voucherPrint } from './voucherprint.ts';
import { payslipPdf } from './flowpay.ts';

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const SECURITY = ['starttls', 'tls', 'none'];
const SALES_KINDS = ['sales', 'creditnote', 'debitnote'];
const inr = (n: number) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = (d: string) => (d || '').slice(0, 10).split('-').reverse().join('-');
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const isUuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);
/** Retry times for automatic sends that failed: 5 minutes, 30 minutes, 2 hours. */
const RETRY_MIN = [5, 30, 120];

export const DEFAULT_SUBJECT = 'Invoice {number} from {company}';
export const DEFAULT_BODY = 'Dear {customer},\n\nPlease find attached our invoice {number} dated {date} for ₹{total}.\n{due_line}\n{upi_line}\n\nThank you for your business.\n\nRegards,\n{company}';
export const PLACEHOLDERS: Record<string, string> = { customer: 'Customer name', number: 'Invoice number', date: 'Invoice date', total: 'Invoice total',
  due: 'Amount still due', due_date: 'Due date', due_line: 'Sentence with the amount due and due date', upi_line: 'Sentence with the UPI ID', company: 'Our name' };

/** Comma-separated addresses, each checked; at most 5. */
export function addresses(v: unknown, what = 'email address'): string[] {
  const list = String(v ?? '').split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
  if (list.length > 5) throw new Bad(`Give at most 5 ${what}es`);
  for (const a of list) if (!EMAIL.test(a) || a.length > 200) throw new Bad(`"${a.slice(0, 60)}" is not an email address`);
  return list;
}

/** Fills {placeholders}; unknown ones stay as typed. Lines left empty by a missing value close up. */
export function fill(tpl: string, vals: Record<string, string>) {
  return tpl.replace(/\{(\w+)\}/g, (m, k) => k in vals ? vals[k] : m).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The subject and body of an invoice email, from the company's wording (or the standard one). */
export function invoiceMessage(v: any, cfg: { invoice_subject?: string | null; invoice_body?: string | null } | null) {
  const d = v.doc || {}; const sup = d.supplier || {}; const company = sup.trade || sup.name || '';
  const due = Number(v.due_amount ?? d.totals?.total ?? 0);
  const vals: Record<string, string> = {
    customer: d.party?.name || '', number: v.number, date: dmy(v.date), total: inr(d.totals?.total), due: inr(due), due_date: d.due_date ? dmy(d.due_date) : '',
    due_line: v.kind === 'sales' && due > 0.004 ? `Amount due: ₹${inr(due)}${d.due_date ? ' by ' + dmy(d.due_date) : ''}.` : '',
    upi_line: v.upi?.id ? `You can pay by UPI to ${v.upi.id}.` : '', company,
  };
  return { subject: fill(cfg?.invoice_subject || DEFAULT_SUBJECT, vals).replace(/\s+/g, ' ').slice(0, 250), body: fill(cfg?.invoice_body || DEFAULT_BODY, vals) };
}

/** BUG-39: a hosted Numera must not be used to reach its own private network or the cloud metadata address. A mail server
 * on an office network (desktop or local install) is allowed with NUMERA_MAIL_ALLOW_PRIVATE=1. */
let allowPrivate = process.env.NUMERA_MAIL_ALLOW_PRIVATE === '1';
export const setMailPrivateForTests = (v: boolean) => { allowPrivate = v; };
/** The address to connect to: the host looked up once, refused when it points inside a private network. */
export async function mailHostIp(host: string) {
  const h = host.replace(/^\[|\]$/g, '');
  const ips = isIP(h) ? [h] : (await lookup(h, { all: true }).catch(() => [])).map(a => a.address);
  if (!ips.length) throw new Bad(`The mail server ${host} could not be found`);
  if (!allowPrivate && ips.some(privateIp)) throw new Bad(`The mail server ${host} points inside a private network; use your email service's public server (like smtp.gmail.com)`);
  return ips[0];
}

type Cfg = { invoice_subject?: string | null; invoice_body?: string | null; host: string; port: number; security: string; username: string | null; password: Buffer | null; from_name: string | null; from_email: string; reply_to: string | null; bcc_self: boolean };
type Msg = { to: string[]; cc?: string[]; subject: string; text: string; html?: string; headers?: Record<string, string>; noBcc?: boolean; attachments?: { filename: string; content: Buffer; contentType: string }[] };

/** Sends one message through the company's mail server. Throws with the server's answer when it is refused. */
export async function smtpSend(cfg: Cfg, m: Msg) {
  // Connect to the address that was checked (not a second lookup), and check the certificate against the server name.
  const ip = await mailHostIp(cfg.host);
  const t = nodemailer.createTransport({
    host: ip, tls: isIP(cfg.host) ? undefined : { servername: cfg.host }, port: cfg.port, secure: cfg.security === 'tls', requireTLS: cfg.security === 'starttls', ignoreTLS: cfg.security === 'none',
    auth: cfg.username ? { user: cfg.username, pass: cfg.password ? unseal(cfg.password).toString('utf8') : '' } : undefined,
    connectionTimeout: 15000, greetingTimeout: 10000, socketTimeout: 30000,
  });
  try {
    const r = await t.sendMail({ from: cfg.from_name ? { name: cfg.from_name, address: cfg.from_email } : cfg.from_email, replyTo: cfg.reply_to || undefined,
      to: m.to, cc: m.cc?.length ? m.cc : undefined, bcc: cfg.bcc_self && !m.noBcc ? cfg.from_email : undefined, subject: m.subject, text: m.text, html: m.html, headers: m.headers, attachments: m.attachments });
    return String(r.messageId || '');
  } finally { t.close(); }
}

const mailError = (e: any) => {
  if (e instanceof Bad) return e.message;
  const s = String(e?.response || e?.message || e || 'Could not send');
  if (e?.code === 'EAUTH') return 'The mail server refused the user name or password' + (s ? `: ${s.slice(0, 200)}` : '');
  if (e?.code === 'ECONNECTION' || e?.code === 'ETIMEDOUT' || e?.code === 'ESOCKET' || e?.code === 'EDNS') return `Could not reach the mail server (${e.code}): ${s.slice(0, 200)}`;
  return s.slice(0, 300);
};

/** Runs fn with a short sign-in as the given user (for automatic sends), removed afterwards. */
async function asUser<T>(db: pg.Pool, user: string, company: string, fn: (headers: Record<string, string>) => Promise<T>) {
  const tok = randomBytes(32).toString('base64url'); const hash = createHash('sha256').update(tok).digest('hex');
  await db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '5 minutes')`, [hash, user, company]);
  try { return await fn({ cookie: 'nm_sid=' + tok }); } finally { await db.query('delete from app_session where token_hash = $1', [hash]); }
}

export let runMailJobs: (opts?: { anyHour?: boolean; today?: string }) => Promise<{ invoices: number; reminders: number; retried: number; receipts: number; statements: number }> = async () => ({ invoices: 0, reminders: 0, retried: 0, receipts: 0, statements: 0 });

export function registerMail(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  const cfgOf = async (c: string): Promise<(Cfg & Record<string, any>) | null> => (await db.query('select * from mail_setting where company_id = $1', [c])).rows[0] || null;
  const mustCfg = async (c: string) => { const x = await cfgOf(c); if (!x) throw new Bad('Set up the mail server first (Settings, Email Settings)', 409); return x; };
  const fwd = (req: any) => ({ cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' });
  const invoice = async (headers: Record<string, string>, id: string) => {
    const x = await app.inject({ method: 'GET', url: `/api/invoices/${id}`, headers });
    const v = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(v.error || 'No such invoice', x.statusCode); return v;
  };
  const pdfOf = async (c: string, v: any) => ({ filename: `${String(v.number).replace(/[\\/:*?"<>|]/g, '-')}.pdf`, content: Buffer.from(await (await invoicePdf(v, null, await templateFor(db, c, v.id))).save()), contentType: 'application/pdf' });

  /** Logs the message, sends it and records the answer. Automatic sends that fail are tried again later. */
  const deliver = async (c: string, cfg: Cfg, row: { id?: string; kind: string; voucher_id?: string | null; ledger_id?: string | null; to: string[]; cc?: string[]; subject: string; body: string; level?: number | null; auto?: boolean; by?: string | null },
    attachments?: Msg['attachments']) => {
    let id = row.id;
    if (!id) {
      const ins = await db.query(`insert into mail_log (company_id, kind, voucher_id, ledger_id, to_addr, cc, subject, body, level, auto, status, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'queued',$11)
        on conflict do nothing returning id`, [c, row.kind, row.voucher_id || null, row.ledger_id || null, row.to.join(', '), (row.cc || []).join(', ') || null, row.subject, row.body, row.level ?? null, !!row.auto, row.by || null]);
      if (!ins.rows[0]) return null;   // an automatic send of this invoice is already logged
      id = ins.rows[0].id;
    }
    try {
      const mid = await smtpSend(cfg, { to: row.to, cc: row.cc, subject: row.subject, text: row.body, attachments });
      await db.query(`update mail_log set status = 'sent', error = null, attempts = attempts + 1, message_id = $2, sent_at = now(), next_at = null where id = $1`, [id, mid]);
    } catch (e: any) {
      const msg = mailError(e);
      await db.query(`update mail_log set status = 'failed', error = $2, attempts = attempts + 1,
        next_at = case when auto and attempts < ${RETRY_MIN.length} then now() + make_interval(mins => (array[${RETRY_MIN.join(',')}])[attempts + 1]) else null end where id = $1`, [id, msg]);
    }
    return (await db.query(`select id, kind, status, error, to_addr, subject, attempts, auto from mail_log where id = $1`, [id])).rows[0];
  };
  /** A logged invoice email made again for a retry: the invoice PDF, and the address and wording when the first try never got that far. */
  const invoiceAgain = async (c: string, cfg: Cfg & Record<string, any>, m: any, headers: Record<string, string>) => {
    const v = await invoice(headers, m.voucher_id);
    let to = addresses(m.to_addr), subject = m.subject, body = m.body;
    if (!to.length || !subject || !body) {
      const base = await invoiceRow(c, cfg, v, {}, m.created_by, !!m.auto);
      to = to.length ? to : base.to; subject = subject || base.subject; body = body || base.body;
      await db.query('update mail_log set to_addr = $2, subject = $3, body = $4, ledger_id = coalesce(ledger_id, $5) where id = $1', [m.id, to.join(', '), subject, body, base.ledger_id]);
    }
    return { row: { id: m.id, kind: m.kind, to, cc: addresses(m.cc), subject, body }, att: cfg.attach_pdf ? [await pdfOf(c, v)] : undefined };
  };
  const sendOrSay = (r: any) => { if (r?.status === 'failed') throw new Bad(`Not sent: ${r.error}`, 502); return r; };

  const invoiceRow = async (c: string, cfg: Cfg & Record<string, any>, v: any, b: any, by: string | null, auto = false) => {
    if (!SALES_KINDS.includes(v.kind)) throw new Bad('Only sales invoices and notes are emailed to customers');
    if (v.status !== 'posted') throw new Bad('Only a posted invoice can be sent', 409);
    const std = invoiceMessage(v, cfg);
    const to = addresses(b.to ?? v.contact?.email ?? v.party_contact?.email); if (!to.length) throw new Bad('Give the customer\'s email address (or save it on the customer ledger)');
    const ledger = (await db.query('select party_ledger_id from voucher where id = $1', [v.id])).rows[0]?.party_ledger_id || null;
    return { kind: 'invoice', voucher_id: v.id, ledger_id: ledger, to, cc: addresses(b.cc), subject: str(b.subject, 250) || std.subject, body: str(b.body, 10000) || std.body, auto, by };
  };

  // ---- Settings ----
  app.get('/api/mail/settings', h(async (req) => {
    const x = await cfgOf(companyOf(req));
    const base = { placeholders: PLACEHOLDERS, default_subject: DEFAULT_SUBJECT, default_body: DEFAULT_BODY };
    if (!x) return { set: false, ...base };
    const { password, run_as, company_id, ...rest } = x;
    return { set: true, ...base, ...rest, has_password: !!password };
  }));
  app.put('/api/mail/settings', h(async (req) => {
    if (req.user?.role !== 'owner') throw new Bad('Only the owner can change the mail server', 403);
    const c = companyOf(req); const b = req.body || {}; const before = await cfgOf(c);
    const host = str(b.host, 200).toLowerCase(); if (!host || /[\s/:@]/.test(host)) throw new Bad('Give the mail server name, like smtp.gmail.com');
    const port = Number(b.port || 587); if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Bad('The port is a number like 587 or 465');
    const security = SECURITY.includes(b.security) ? b.security : port === 465 ? 'tls' : 'starttls';
    await mailHostIp(host);
    const from = addresses(b.from_email); if (from.length !== 1) throw new Bad('Give the one address the mail is sent from');
    const reply = addresses(b.reply_to); if (reply.length > 1) throw new Bad('Give one reply-to address');
    const every = Number(b.reminder_every ?? 7); if (!Number.isInteger(every) || every < 1 || every > 60) throw new Bad('Remind again after 1 to 60 days');
    const hour = Number(b.reminder_hour ?? 10); if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new Bad('The reminder hour is 0 to 23');
    const pw = typeof b.password === 'string' && b.password.length ? seal(Buffer.from(b.password.slice(0, 500), 'utf8')) : b.clear_password ? null : before?.password ?? null;
    const autoInv = !!b.auto_invoice, autoRem = !!b.auto_reminder, autoRc = !!b.auto_receipt, autoSt = !!b.auto_statement;
    const row = [c, host, port, security, str(b.username, 200) || null, pw, str(b.from_name, 100) || null, from[0], reply[0] || null, !!b.bcc_self, b.attach_pdf !== false,
      str(b.invoice_subject, 250) || null, str(b.invoice_body, 5000) || null, autoInv, autoInv ? (before?.auto_invoice ? before.auto_invoice_since : new Date()) : null,
      autoRem, every, hour, autoInv || autoRem || autoRc || autoSt ? req.user.id : null, req.user.id,
      autoRc, autoRc ? (before?.auto_receipt ? before.auto_receipt_since : new Date()) : null, autoSt];
    await db.query(`insert into mail_setting (company_id, host, port, security, username, password, from_name, from_email, reply_to, bcc_self, attach_pdf, invoice_subject, invoice_body,
        auto_invoice, auto_invoice_since, auto_reminder, reminder_every, reminder_hour, run_as, updated_by, auto_receipt, auto_receipt_since, auto_statement) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
      on conflict (company_id) do update set host = excluded.host, port = excluded.port, security = excluded.security, username = excluded.username, password = excluded.password, from_name = excluded.from_name,
        from_email = excluded.from_email, reply_to = excluded.reply_to, bcc_self = excluded.bcc_self, attach_pdf = excluded.attach_pdf, invoice_subject = excluded.invoice_subject, invoice_body = excluded.invoice_body,
        auto_invoice = excluded.auto_invoice, auto_invoice_since = excluded.auto_invoice_since, auto_reminder = excluded.auto_reminder, reminder_every = excluded.reminder_every, reminder_hour = excluded.reminder_hour,
        run_as = excluded.run_as, updated_by = excluded.updated_by, auto_receipt = excluded.auto_receipt, auto_receipt_since = excluded.auto_receipt_since, auto_statement = excluded.auto_statement, updated_at = now()`, row);
    await audit(db, req, 'mail_setting', c, before ? 'update' : 'insert', before ? { host: before.host, from_email: before.from_email, auto_invoice: before.auto_invoice, auto_reminder: before.auto_reminder } : null,
      { host, port, security, from_email: from[0], auto_invoice: autoInv, auto_reminder: autoRem, auto_receipt: autoRc, auto_statement: autoSt, password: pw && pw !== before?.password ? 'changed' : undefined });
    return { ok: true };
  }));
  app.delete('/api/mail/settings', h(async (req) => {
    if (req.user?.role !== 'owner') throw new Bad('Only the owner can change the mail server', 403);
    const c = companyOf(req); const r = await db.query('delete from mail_setting where company_id = $1', [c]); if (!r.rowCount) throw new Bad('No mail server set up', 404);
    await audit(db, req, 'mail_setting', c, 'delete', null, null); return { ok: true };
  }));
  app.post('/api/mail/test', h(async (req) => {
    mustEdit(req, 'acc'); const c = companyOf(req); const cfg = await mustCfg(c);
    const to = addresses(req.body?.to || cfg.from_email);
    return sendOrSay(await deliver(c, cfg, { kind: 'test', to, subject: 'Numera test message', body: `This is a test message from Numera.\n\nYour mail server ${cfg.host}:${cfg.port} is working, and invoices and reminders can be emailed from Numera.`, by: req.user.id }));
  }));

  // ---- Invoices ----
  app.get('/api/mail/invoice/:id', h(async (req) => {
    const c = companyOf(req); const v = await invoice(fwd(req), req.params.id); const cfg = await cfgOf(c);
    const std = invoiceMessage(v, cfg);
    const log = (await db.query(`select m.id, m.channel, m.status, m.error, m.to_addr, m.auto, to_char(coalesce(m.sent_at, m.created_at) at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, u.name by
      from mail_log m left join app_user u on u.id = m.created_by where m.voucher_id = $1 and m.company_id = $2 order by m.created_at desc limit 20`, [v.id, c])).rows;
    return { configured: !!cfg, attach_pdf: cfg ? cfg.attach_pdf : true, to: v.contact?.email || v.party_contact?.email || '', phone: v.contact?.phone || v.party_contact?.phone || '', ...std, log };
  }));
  app.post('/api/mail/invoice/:id', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const cfg = await mustCfg(c);
    const v = await invoice(fwd(req), req.params.id);
    const row = await invoiceRow(c, cfg, v, req.body || {}, req.user.id);
    return sendOrSay(await deliver(c, cfg, row, cfg.attach_pdf ? [await pdfOf(c, v)] : undefined));
  }));

  // ---- Payment reminders (the RM01 letter) ----
  const reminderSend = async (c: string, cfg: Cfg & Record<string, any>, ledger: string, b: any, by: string | null, auto: boolean) => {
    const today = todayIst(); const L = await reminderLetter(db, c, ledger, today, b.level);
    const to = addresses(b.to ?? L.customer.email); if (!to.length) throw new Bad('Give the customer\'s email address (or save it on the customer ledger)');
    const r = await deliver(c, cfg, { kind: 'reminder', ledger_id: ledger, to, cc: addresses(b.cc), subject: L.subject, body: L.text, level: L.level, auto, by });
    if (r?.status === 'sent') {
      const every = Number(cfg.reminder_every) || 7; const next = b.next_on && /^\d{4}-\d{2}-\d{2}$/.test(b.next_on) && b.next_on > today ? b.next_on : addDays(today, every);
      await db.query(`insert into party_reminder (company_id, ledger_id, reminded_on, channel, level, amount, note, next_on, created_by) values ($1,$2,$3,'email',$4,$5,$6,$7,$8)`,
        [c, ledger, today, L.level, L.overdue, `${auto ? 'Sent automatically' : 'Emailed'} to ${to.join(', ')}`.slice(0, 500), next, by]);
    }
    return r;
  };
  app.post('/api/mail/reminder/:ledger', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const cfg = await mustCfg(c);
    if (!isUuid(req.params.ledger)) throw new Bad('Choose a customer', 404);
    return sendOrSay(await reminderSend(c, cfg, req.params.ledger, req.body || {}, req.user.id, false));
  }));

  // ---- FLW-08 Statement of account, FLW-09 receipt ----
  const pdfBuf = async (d: Promise<Buffer>, name: string) => ({ filename: name.replace(/[\\/:*?"<>|]/g, '-') + '.pdf', content: await d, contentType: 'application/pdf' });
  const statementMail = async (c: string, headers: Record<string, string>, ledger: string, from?: string, upto?: string) => {
    const s = await buildStatement(app, db, headers, c, ledger, { from, to: upto });
    const subject = `Statement of account ${dmy(s.from)} to ${dmy(s.to)} - ${s.company.name}`;
    return { s, subject, body: statementText(s), att: await pdfBuf(statementPdf(s), `Statement ${s.party.name} ${s.from} to ${s.to}`) };
  };
  const receiptMail = async (c: string, id: string) => {
    const v = await voucherPrint(db, c, id);
    if (v.kind !== 'receipt') throw new Bad('Only a receipt voucher goes to the customer this way');
    if (v.status !== 'posted') throw new Bad('This receipt is not posted', 409);
    return { v, subject: `Payment receipt ${v.number} - Rs. ${inr(v.amount)} - ${v.us.trade || v.us.name}`, body: receiptText(v), att: await pdfBuf(receiptPdf(v), `Receipt ${v.number}`) };
  };
  /** The PDF of a logged statement (for the period in its subject) or receipt, made again for a retry. */
  const pdfAgain = async (c: string, m: any, headers: Record<string, string>) => {
    if (m.kind === 'receipt' && m.voucher_id) return (await receiptMail(c, m.voucher_id)).att;
    if (m.kind === 'payslip' && m.payslip_id) { const p = await app.inject({ method: 'GET', url: `/api/payroll/payslips/${m.payslip_id}`, headers }); if (p.statusCode !== 200) return null;
      const x = JSON.parse(p.body); return { filename: `Payslip ${x.month} ${x.code}.pdf`, content: await payslipPdf(x), contentType: 'application/pdf' }; }
    if (m.kind === 'statement' && m.ledger_id) { const p = String(m.subject).match(/(\d{2})-(\d{2})-(\d{4}) to (\d{2})-(\d{2})-(\d{4})/);
      return (await statementMail(c, headers, m.ledger_id, p ? `${p[3]}-${p[2]}-${p[1]}` : undefined, p ? `${p[6]}-${p[5]}-${p[4]}` : undefined)).att; }
    return null;
  };
  // FLW-10 Statements to all customers with a balance (by hand from SOA1, or on the 1st of the month when turned on).
  const customersWithBalance = async (c: string, upto: string) => (await db.query(`
      with recursive g(id) as (select id from account_group where company_id = $1 and code = 'sd' union all select a.id from account_group a join g on a.parent_id = g.id)
      select l.id, l.name, coalesce(l.contact->>'email','') email, coalesce(l.contact->>'phone','') phone,
        round((coalesce(l.opening_balance,0) + coalesce((select sum(b.dr - b.cr) from book_line b where b.ledger_id = l.id and b.date <= $2 and (b.reverse_on is null or b.reverse_on > $2)), 0))::numeric, 2)::float closing,
        (select to_char(max(m.created_at) at time zone 'Asia/Kolkata','YYYY-MM-DD') from mail_log m where m.ledger_id = l.id and m.kind = 'statement' and m.status = 'sent') last_sent
      from ledger l where l.company_id = $1 and l.group_id in (select id from g) and l.is_active order by l.name`, [c, upto])).rows.filter((r: any) => Math.abs(r.closing) > 0.004);
  const bulkStatements = async (c: string, cfg: Cfg, headers: Record<string, string>, from: string | undefined, upto: string, by: string | null, auto: boolean, only?: string[]) => {
    const out = { sent: 0, failed: 0, no_email: [] as string[], errors: [] as string[] };
    for (const r of await customersWithBalance(c, upto)) {
      if (only && !only.includes(r.id)) continue;
      if (!r.email) { out.no_email.push(r.name); continue; }
      try {
        const m = await statementMail(c, headers, r.id, from, upto);
        const x = await deliver(c, cfg, { kind: 'statement', ledger_id: r.id, to: addresses(r.email), subject: m.subject, body: m.body, auto, by }, [m.att]);
        if (x?.status === 'sent') out.sent++; else { out.failed++; if (x?.error) out.errors.push(`${r.name}: ${x.error}`); }
      } catch (e: any) { out.failed++; out.errors.push(`${r.name}: ${String(e?.message || e).slice(0, 200)}`); }
    }
    return out;
  };
  const ymdOk = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
  app.get('/api/mail/statements', h(async (req) => {
    const c = companyOf(req); const q = req.query || {}; const upto = ymdOk(q.upto) || todayIst();
    return { upto, configured: !!(await cfgOf(c)), rows: await customersWithBalance(c, upto) };
  }));
  app.post('/api/mail/statements', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const cfg = await mustCfg(c); const b = req.body || {};
    const only = Array.isArray(b.ids) ? b.ids.filter(isUuid) : undefined;
    return bulkStatements(c, cfg, fwd(req), ymdOk(b.from), ymdOk(b.upto) || todayIst(), req.user.id, false, only);
  }));
  app.post('/api/mail/statement/:ledger', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const cfg = await mustCfg(c); const b = req.body || {};
    if (!isUuid(req.params.ledger)) throw new Bad('Choose a customer or supplier', 404);
    const m = await statementMail(c, fwd(req), req.params.ledger, b.from, b.upto);
    const to = addresses(b.to ?? m.s.party.email); if (!to.length) throw new Bad(`Give ${m.s.party.name}'s email address (or save it on the ledger)`);
    return sendOrSay(await deliver(c, cfg, { kind: 'statement', ledger_id: m.s.party.id, to, cc: addresses(b.cc), subject: str(b.subject, 250) || m.subject, body: str(b.body, 5000) || m.body, by: req.user.id }, [m.att]));
  }));
  app.post('/api/mail/receipt/:id', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const cfg = await mustCfg(c); const b = req.body || {};
    const m = await receiptMail(c, req.params.id);
    const to = addresses(b.to ?? m.v.party?.email); if (!to.length) throw new Bad(`Give ${m.v.party?.name || 'the customer'}'s email address (or save it on the ledger)`);
    return sendOrSay(await deliver(c, cfg, { kind: 'receipt', voucher_id: m.v.id, ledger_id: m.v.party?.id || null, to, cc: addresses(b.cc), subject: str(b.subject, 250) || m.subject, body: str(b.body, 5000) || m.body, by: req.user.id }, [m.att]));
  }));
  // The words for the email box and the WhatsApp message, before anything is sent.
  const sentLog = async (c: string, kind: string, col: 'voucher_id' | 'ledger_id', id: string) => (await db.query(`select m.id, m.channel, m.status, m.error, m.to_addr, m.auto, to_char(coalesce(m.sent_at, m.created_at) at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, u.name by
      from mail_log m left join app_user u on u.id = m.created_by where m.${col} = $1 and m.company_id = $2 and m.kind = $3 order by m.created_at desc limit 20`, [id, c, kind])).rows;
  app.get('/api/mail/receipt/:id', h(async (req) => { const c = companyOf(req); const m = await receiptMail(c, req.params.id);
    return { configured: !!(await cfgOf(c)), attach_pdf: true, to: m.v.party?.email || '', phone: m.v.party?.phone || '', subject: m.subject, body: m.body, log: await sentLog(c, 'receipt', 'voucher_id', m.v.id) }; }));
  app.get('/api/mail/statement/:ledger', h(async (req) => {
    const q = req.query || {}; if (!isUuid(req.params.ledger)) throw new Bad('Choose a customer or supplier', 404);
    const s = await buildStatement(app, db, fwd(req), companyOf(req), req.params.ledger, { from: q.from, to: q.upto });
    return { configured: !!(await cfgOf(companyOf(req))), attach_pdf: true, to: s.party.email, phone: s.party.phone, subject: `Statement of account ${dmy(s.from)} to ${dmy(s.to)} - ${s.company.name}`, body: statementText(s), log: await sentLog(companyOf(req), 'statement', 'ledger_id', s.party.id) };
  }));

  // ---- FLW-15 Payslips by email: each employee of a posted run with an email gets their payslip PDF ----
  const payslipsOf = async (c: string, runId: string) => {
    if (!isUuid(runId)) throw new Bad('No such payroll run', 404);
    const r = (await db.query(`select id, month, status from payroll_run where id = $1 and company_id = $2`, [runId, c])).rows[0];
    if (!r) throw new Bad('No such payroll run', 404); if (r.status !== 'posted') throw new Bad('Post the salary first', 409);
    const rows = (await db.query(`select s.id, e.name, e.code, coalesce(e.email,'') email, s.net::float net,
        (select to_char(max(m.sent_at) at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') from mail_log m where m.payslip_id = s.id and m.status = 'sent') sent_at
      from payslip s join employee e on e.id = s.employee_id where s.run_id = $1 order by e.name`, [runId])).rows;
    return { run: r, rows };
  };
  const payslipOnly = (req: any) => { if (!['owner', 'accountant'].includes(req.user?.role)) throw new Bad('Only the owner or accountant sends payslips', 403); };
  app.get('/api/mail/payslips/:run', h(async (req) => { payslipOnly(req); const c = companyOf(req); const x = await payslipsOf(c, req.params.run); return { configured: !!(await cfgOf(c)), month: x.run.month, rows: x.rows }; }));
  app.post('/api/mail/payslips/:run', h(async (req) => {
    payslipOnly(req); const c = companyOf(req); const b = req.body || {};
    const x = await payslipsOf(c, req.params.run); const cfg = await mustCfg(c); const only = Array.isArray(b.ids) ? b.ids.filter(isUuid) : null;
    const out = { sent: 0, failed: 0, no_email: [] as string[], errors: [] as string[] };
    for (const r of x.rows) {
      if (only && !only.includes(r.id)) continue;
      if (!r.email) { out.no_email.push(r.name); continue; }
      try {
        const p = await app.inject({ method: 'GET', url: `/api/payroll/payslips/${r.id}`, headers: fwd(req) }); const s = JSON.parse(p.body || '{}'); if (p.statusCode !== 200) throw new Error(s.error || 'Payslip not found');
        const mon = new Date(x.run.month + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
        const pdf = { filename: `Payslip ${x.run.month} ${r.code}.pdf`, content: await payslipPdf(s), contentType: 'application/pdf' };
        const m = await deliver(c, cfg, { kind: 'payslip', to: addresses(r.email), subject: `Payslip for ${mon} - ${s.company}`, body: `Dear ${r.name},\n\nYour payslip for ${mon} is attached. Net pay: Rs. ${inr(r.net)}.\n\nRegards,\n${s.company}`, by: req.user.id }, [pdf]);
        if (m) await db.query('update mail_log set payslip_id = $2 where id = $1', [m.id, r.id]);
        if (m?.status === 'sent') out.sent++; else { out.failed++; if (m?.error) out.errors.push(`${r.name}: ${m.error}`); }
      } catch (e: any) { out.failed++; out.errors.push(`${r.name}: ${String(e?.message || e).slice(0, 200)}`); }
    }
    return out;
  }));

  // ---- WhatsApp: share links only (wa.me); the share is logged ----
  app.post('/api/mail/share', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    if (!['invoice', 'reminder', 'statement', 'receipt'].includes(b.kind)) throw new Bad('Say what was shared: invoice, reminder, statement or receipt');
    const v = isUuid(b.voucher_id) ? (await db.query('select id, party_ledger_id from voucher where id = $1 and company_id = $2', [b.voucher_id, c])).rows[0] : null;
    const l = isUuid(b.ledger_id) ? (await db.query('select id from ledger where id = $1 and company_id = $2', [b.ledger_id, c])).rows[0] : null;
    if (!v && !l) throw new Bad('Choose the invoice or customer that was shared');
    const phone = String(b.to || '').replace(/\D/g, '').slice(0, 15);
    const r = (await db.query(`insert into mail_log (company_id, kind, channel, voucher_id, ledger_id, to_addr, subject, level, status, created_by, sent_at) values ($1,$2,'whatsapp',$3,$4,$5,$6,$7,'shared',$8, now()) returning id`,
      [c, b.kind, v?.id || null, l?.id || v?.party_ledger_id || null, phone || null, str(b.subject, 250) || null, [1, 2, 3].includes(+b.level) ? +b.level : null, req.user.id])).rows[0];
    return r;
  }));

  // ---- Sent log (ML02) and retry ----
  app.get('/api/mail/log', h(async (req) => {
    const c = companyOf(req); const q = req.query || {};
    const rows = (await db.query(`select m.id, m.kind, m.channel, m.status, m.error, m.to_addr, m.cc, m.subject, m.level, m.auto, m.attempts, m.voucher_id, m.ledger_id,
        to_char(m.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') created, to_char(m.sent_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') sent,
        to_char(m.next_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') next_try, v.number, l.name party, u.name by
      from mail_log m left join voucher v on v.id = m.voucher_id left join ledger l on l.id = m.ledger_id left join app_user u on u.id = m.created_by
      where m.company_id = $1 and ($2::text is null or m.status = $2) and ($3::text is null or m.kind = $3) order by m.created_at desc limit 500`,
      [c, ['queued', 'sent', 'failed', 'shared'].includes(q.status) ? q.status : null, ['invoice', 'reminder', 'test'].includes(q.kind) ? q.kind : null])).rows;
    const totals = (await db.query(`select count(*) filter (where status = 'sent')::int sent, count(*) filter (where status = 'failed')::int failed, count(*) filter (where status = 'shared')::int shared,
      count(*) filter (where auto and status = 'sent')::int auto from mail_log where company_id = $1 and created_at > now() - interval '30 days'`, [c])).rows[0];
    return { rows, totals };
  }));
  app.post('/api/mail/log/:id/retry', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const cfg = await mustCfg(c);
    if (!isUuid(req.params.id)) throw new Bad('No such message', 404);
    const m = (await db.query(`select * from mail_log where id = $1 and company_id = $2`, [req.params.id, c])).rows[0];
    if (!m) throw new Bad('No such message', 404);
    if (m.channel !== 'email' || m.status !== 'failed') throw new Bad('Only a failed email can be sent again', 409);
    if (m.kind === 'invoice' && m.voucher_id) { const x = await invoiceAgain(c, cfg, m, fwd(req)); return sendOrSay(await deliver(c, cfg, x.row, x.att)); }
    if (!m.to_addr) throw new Bad('This message has no address to send to', 409);
    // A statement or receipt goes again with its PDF, made afresh.
    const att = await pdfAgain(c, m, fwd(req));
    if (att) return sendOrSay(await deliver(c, cfg, { id: m.id, kind: m.kind, to: addresses(m.to_addr), cc: addresses(m.cc), subject: m.subject, body: m.body }, [att]));
    return sendOrSay(await deliver(c, cfg, { id: m.id, kind: m.kind, to: addresses(m.to_addr), cc: addresses(m.cc), subject: m.subject, body: m.body }));
  }));

  // ---- Automatic sends ----
  runMailJobs = async (o = {}) => {
    const out = { invoices: 0, reminders: 0, retried: 0, receipts: 0, statements: 0 };
    const cos = (await db.query(`select * from mail_setting where (auto_invoice or auto_reminder or auto_receipt or auto_statement) and run_as is not null`)).rows;
    for (const cfg of cos) {
      const c = cfg.company_id;
      await asUser(db, cfg.run_as, c, async (headers) => {
        if (cfg.auto_invoice) {
          // New posted sales invoices since auto-send was turned on, to customers with an email address, not sent before.
          const ids = (await db.query(`select v.id from voucher v join voucher_type vt on vt.id = v.voucher_type_id join ledger l on l.id = v.party_ledger_id
            where v.company_id = $1 and vt.base_type = 'sales' and v.status = 'posted' and v.doc is not null and v.created_at >= $2 and coalesce(l.contact->>'email','') <> ''
              and not exists (select 1 from mail_log m where m.voucher_id = v.id and m.kind = 'invoice' and m.channel = 'email') order by v.created_at limit 20`, [c, cfg.auto_invoice_since])).rows;
          for (const { id } of ids) {
            try {
              const v = await invoice(headers, id); const row = await invoiceRow(c, cfg, v, {}, cfg.run_as, true);
              if (await deliver(c, cfg, row, cfg.attach_pdf ? [await pdfOf(c, v)] : undefined)) out.invoices++;
            } catch (e: any) {
              // Logged with its first retry time, so it is tried again like any failed send (and can be sent again by hand).
              await db.query(`insert into mail_log (company_id, kind, voucher_id, to_addr, subject, auto, status, error, attempts, next_at, created_by) values ($1,'invoice',$2,'','',true,'failed',$3,1, now() + interval '${RETRY_MIN[0]} minutes',$4) on conflict do nothing`,
                [c, id, String(e?.message || e).slice(0, 300), cfg.run_as]);
            }
          }
        }
        if (cfg.auto_receipt) {
          // FLW-11 New posted receipts since this was turned on, from customers with an email address, not sent before.
          const ids = (await db.query(`select distinct v.id, v.created_at from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_line vl on vl.voucher_id = v.id join ledger l on l.id = vl.ledger_id
            where v.company_id = $1 and vt.base_type = 'receipt' and v.status = 'posted' and v.created_at >= $2 and vl.cr > 0 and coalesce(l.contact->>'email','') <> ''
              and not exists (select 1 from mail_log m where m.voucher_id = v.id and m.kind = 'receipt' and m.channel = 'email') order by v.created_at limit 20`, [c, cfg.auto_receipt_since])).rows;
          for (const { id } of ids) {
            try {
              const m = await receiptMail(c, id); const to = addresses(m.v.party?.email); if (!to.length) continue;
              if (await deliver(c, cfg, { kind: 'receipt', voucher_id: id, ledger_id: m.v.party?.id || null, to, subject: m.subject, body: m.body, auto: true, by: cfg.run_as }, [m.att])) out.receipts++;
            } catch (e: any) {
              await db.query(`insert into mail_log (company_id, kind, voucher_id, to_addr, subject, auto, status, error, attempts, next_at, created_by) values ($1,'receipt',$2,'','',true,'failed',$3,1, null,$4) on conflict do nothing`,
                [c, id, String(e?.message || e).slice(0, 300), cfg.run_as]);
            }
          }
        }
        // Automatic sends that failed, tried again on the back-off times.
        const again = (await db.query(`select * from mail_log where company_id = $1 and auto and status = 'failed' and channel = 'email' and next_at <= now() limit 20`, [c])).rows;
        for (const m of again) {
          try {
            if (m.kind === 'invoice' && m.voucher_id) { const x = await invoiceAgain(c, cfg, m, headers); await deliver(c, cfg, x.row, x.att); }
            else if (m.to_addr) { const att = await pdfAgain(c, m, headers); await deliver(c, cfg, { id: m.id, kind: m.kind, to: addresses(m.to_addr), cc: addresses(m.cc), subject: m.subject, body: m.body }, att ? [att] : undefined); }
            else await db.query('update mail_log set next_at = null where id = $1', [m.id]);
          } catch (e: any) {
            await db.query(`update mail_log set error = $2, attempts = attempts + 1,
              next_at = case when attempts < ${RETRY_MIN.length} then now() + make_interval(mins => (array[${RETRY_MIN.join(',')}])[attempts + 1]) else null end where id = $1`, [m.id, String(e?.message || e).slice(0, 300)]);
          }
          out.retried++;
        }
      });
      // FLW-10 Statements once a month, on or after the 1st at the reminder hour: from the start of the year to the end of last month.
      const hourNow = +new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false });
      if (cfg.auto_statement && (o.anyHour || hourNow >= cfg.reminder_hour)) {
        const today = o.today || todayIst(); const month = today.slice(0, 7);
        const claim = await db.query(`update mail_setting set statement_last_month = $2 where company_id = $1 and statement_last_month is distinct from $2 returning company_id`, [c, month]);
        if (claim.rowCount) {
          const upto = addDays(month + '-01', -1); const y = +upto.slice(0, 4), mo = +upto.slice(5, 7); const from = `${mo >= 4 ? y : y - 1}-04-01`;
          await asUser(db, cfg.run_as, c, async (headers) => { out.statements += (await bulkStatements(c, cfg, headers, from, upto, cfg.run_as, true)).sent; });
        }
      }
      // Reminders: once a day after the chosen hour (IST), to overdue customers whose follow-up is due.
      if (cfg.auto_reminder) {
        const today = todayIst(); const hour = hourNow;
        if (!o.anyHour && hour < cfg.reminder_hour) continue;
        const claim = await db.query(`update mail_setting set reminder_last_run = $2 where company_id = $1 and reminder_last_run is distinct from $2 returning company_id`, [c, today]);
        if (!claim.rowCount) continue;
        const every = Number(cfg.reminder_every) || 7; const since = addDays(today, -every);
        for (const r of await reminderList(db, c, today)) {
          if (!r.followUpDue || !r.email || (r.last && r.last.reminded_on > since)) continue;
          try { const x = await reminderSend(c, cfg, r.id, {}, cfg.run_as, true); if (x?.status === 'sent') out.reminders++; } catch { /* no address or nothing overdue: skipped */ }
        }
      }
    }
    return out;
  };
  if (opts.scheduler) {
    const t = setInterval(() => { runMailJobs().catch(e => app.log.error(e)); }, 60000); app.addHook('onClose', async () => clearInterval(t));
  }
}
