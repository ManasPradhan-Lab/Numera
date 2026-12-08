// WA-04 Business messages from every module through the one service: invoices, receipts, payment reminders, payslips,
// approval requests, one-time codes, helpdesk replies, and broadcasts to opted-in lists. Each route only gathers the
// facts (erp.ts) and calls waSend(); the purpose decides the template, so a company sets each up once in WAS1.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomInt } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { reminderLetter } from '../routes/reminders.ts';
import { isUuid, normPhone } from '../mkt/common.ts';
import { waSend, convFor } from './service.ts';
import { PURPOSES, dmy, inr, sha, waSetting, windowOpen } from './common.ts';
import { approvalFacts, ledgerPhone, payslipFacts, voucherFacts } from './erp.ts';

export function registerWaSend(app: FastifyInstance, db: pg.Pool) {
  const base = (req: any) => process.env.APP_URL || `${req.protocol}://${req.headers.host}`;
  /** A customer link (statement, invoices, UPI) made through the portal's own route, so its rules apply. */
  const portalLink = async (req: any, c: string, ledgerId: string) => {
    const s = await waSetting(db, c); if (!s.portal_link_days) return '';
    const x = await app.inject({ method: 'POST', url: '/api/portal/links', payload: { ledger_id: ledgerId, days: s.portal_link_days, replace: false }, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    if (x.statusCode !== 200) return ''; return base(req) + JSON.parse(x.body).path;
  };
  const toOf = (b: any, fallback: string | null, what: string) => { const to = normPhone(b?.to || fallback); if (!to) throw new Bad(`${what} has no mobile number. Type one, or add it to the master.`); return to; };

  app.post('/api/wa/send/invoice/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); if (!isUuid(req.params.id)) throw new Bad('No such invoice', 404);
    const v = await voucherFacts(db, c, req.params.id); if (!v || v.kind !== 'sales' || v.status !== 'posted') throw new Bad('Choose a posted sales invoice', 404);
    const to = toOf(req.body, v.phone, v.party ?? 'The customer');
    const link = await portalLink(req, c, v.ledger_id);
    const r = await waSend(db, { company: c, to, name: v.party, purpose: 'invoice', values: { name: v.party ?? '', number: v.number, date: dmy(v.date), amount: inr(v.total), link: link || '-' }, ledger_id: v.ledger_id, ref_table: 'voucher', ref_id: v.id, by: req.user.id });
    await audit(db, req, 'voucher', v.id, 'export', null, { whatsapp: r.status, to }); return r; }));
  app.post('/api/wa/send/receipt/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); if (!isUuid(req.params.id)) throw new Bad('No such receipt', 404);
    const v = await voucherFacts(db, c, req.params.id); if (!v || v.kind !== 'receipt' || v.status !== 'posted' || !v.ledger_id) throw new Bad('Choose a posted receipt from a customer', 404);
    const to = toOf(req.body, v.phone, v.party ?? 'The customer');
    return waSend(db, { company: c, to, name: v.party, purpose: 'receipt', values: { name: v.party ?? '', number: v.number ?? '', date: dmy(v.date), amount: inr(v.total) }, ledger_id: v.ledger_id, ref_table: 'voucher', ref_id: v.id, by: req.user.id }); }));
  app.post('/api/wa/send/reminder/:ledger', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); if (!isUuid(req.params.ledger)) throw new Bad('Choose a customer', 404);
    const L = await reminderLetter(db, c, req.params.ledger, todayIst(), req.body?.level);
    const lp = await ledgerPhone(db, c, req.params.ledger); const to = toOf(req.body, L.customer.phone || lp?.phone, L.customer.name);
    const link = await portalLink(req, c, req.params.ledger);
    const r = await waSend(db, { company: c, to, name: L.customer.name, purpose: 'reminder', values: { name: L.customer.name, amount: inr(L.overdue), bills: String(L.bills.length), link: link || '-' }, ledger_id: req.params.ledger, ref_table: 'ledger', ref_id: req.params.ledger, by: req.user.id });
    if (r.status === 'sent') await db.query(`insert into party_reminder (company_id, ledger_id, reminded_on, channel, level, amount, note, created_by) values ($1,$2,$3,'whatsapp',$4,$5,$6,$7)`,
      [c, req.params.ledger, todayIst(), L.level, L.overdue, 'Sent on WhatsApp', req.user.id]);   // shows in Payment Reminders (RM01)
    return { ...r, level: L.level, overdue: L.overdue }; }));
  app.post('/api/wa/send/payslip/:id', h(async (req) => { if (!['owner', 'accountant'].includes(req.user?.role)) throw new Bad('Only the owner or accountant sends payslips', 403);
    const c = companyOf(req); if (!isUuid(req.params.id)) throw new Bad('No such payslip', 404);
    const s = await payslipFacts(db, c, req.params.id); if (!s || s.status !== 'posted') throw new Bad('Choose a payslip of a posted payroll', 404);
    const to = toOf(req.body, s.phone, s.name);
    const month = new Date(s.month + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return waSend(db, { company: c, to, name: s.name, purpose: 'payslip', values: { name: s.name, month, net: inr(s.net) }, employee_id: s.employee_id, ref_table: 'payslip', ref_id: s.id, by: req.user.id }); }));
  /** Every payslip of a payroll month, to employees with a mobile. */
  app.post('/api/wa/send/payslips', h(async (req) => { if (!['owner', 'accountant'].includes(req.user?.role)) throw new Bad('Only the owner or accountant sends payslips', 403);
    const c = companyOf(req); const month = str(req.body?.month, 7); if (!/^\d{4}-\d{2}$/.test(month)) throw new Bad('Choose the month');
    const ids = (await db.query(`select s.id from payslip s join payroll_run p on p.id = s.run_id where s.company_id = $1 and p.month = $2 and p.status = 'posted'`, [c, month])).rows;
    const out = { sent: 0, failed: 0, skipped: 0, no_mobile: 0 };
    for (const { id } of ids) { const s = await payslipFacts(db, c, id); if (!normPhone(s.phone)) { out.no_mobile++; continue; }
      const m = new Date(month + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      const r = await waSend(db, { company: c, to: s.phone, name: s.name, purpose: 'payslip', values: { name: s.name, month: m, net: inr(s.net) }, employee_id: s.employee_id, ref_table: 'payslip', ref_id: s.id, by: req.user.id });
      out[r.status]++; }
    return out; }));
  /** An approval request to each approver with a mobile; they answer APPROVE / REJECT with the code. */
  app.post('/api/wa/send/approval/:id', h(async (req) => { const c = companyOf(req); if (!isUuid(req.params.id)) throw new Bad('No such approval', 404);
    const q = await approvalFacts(db, c, req.params.id); if (!q) throw new Bad('No such approval', 404); if (q.status !== 'pending') throw new Bad(`Already ${q.status}`, 409);
    if (!q.people.length) throw new Bad('No approver has a mobile number. Add it to the user (Settings › Users).');
    const code = q.id.replace(/-/g, '').slice(0, 8).toUpperCase(); const what = `${q.doc_type.replace(/_/g, ' ')} ${q.number ?? ''}`.trim();
    const out = [];
    for (const u of q.people) out.push({ to: u.name, ...(await waSend(db, { company: c, to: u.phone, name: u.name, purpose: 'approval', user_id: u.id, values: { name: u.name, what, amount: inr(q.amount), code }, ref_table: 'approval_request', ref_id: q.id, by: req.user.id,
      buttons: [{ id: `apv:${code.toLowerCase()}:approve`, title: 'Approve' }, { id: `apv:${code.toLowerCase()}:reject`, title: 'Reject' }] })) });
    return { code, sent: out }; }));
  /** Any approved template to any number, for a module that has no route of its own. */
  app.post('/api/wa/send', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const values: Record<string, string> = {}; for (const [x, v] of Object.entries(b.values ?? {})) values[x] = str(v, 300);
    return waSend(db, { company: c, to: b.to, name: str(b.name, 100) || null, purpose: PURPOSES[b.purpose] ? b.purpose : 'other', template_id: b.template_id || null, text: str(b.text, 4096) || null, values, by: req.user.id }); }));

  // ---------- one-time codes ----------
  /** Sends a 6-digit code (valid 10 minutes, 5 an hour per number). Other modules call app.waOtp / app.waOtpCheck. */
  const otpSend = async (c: string, raw: string, purpose: string) => {
    const phone = normPhone(raw); if (!phone) throw new Bad('Give a valid mobile number');
    const n = (await db.query(`select count(*)::int n from wa_otp where company_id = $1 and phone = $2 and created_at > now() - interval '1 hour'`, [c, phone])).rows[0].n; if (n >= 5) throw new Bad('Too many codes asked for this number. Try after an hour.', 429);
    const code = String(randomInt(0, 1e6)).padStart(6, '0');
    await db.query(`insert into wa_otp (company_id, phone, purpose, code_hash, expires_at) values ($1,$2,$3,$4, now() + interval '10 minutes')`, [c, phone, purpose, sha(`${c}:${phone}:${code}`)]);
    const r = await waSend(db, { company: c, to: phone, purpose: 'otp', values: { code } });
    return { sent: r.status === 'sent', status: r.status, error: r.error, test_mode: r.test_mode, ...(r.test_mode && process.env.NODE_ENV !== 'production' ? { test_code: code } : {}) };
  };
  const otpCheck = async (c: string, raw: string, purpose: string, code: string) => {
    const phone = normPhone(raw); if (!phone) return false;
    const o = (await db.query(`select * from wa_otp where company_id = $1 and phone = $2 and purpose = $3 and used_at is null and expires_at > now() order by created_at desc limit 1`, [c, phone, purpose])).rows[0];
    if (!o || o.tries >= 5) return false;
    if (o.code_hash !== sha(`${c}:${phone}:${String(code).trim()}`)) { await db.query(`update wa_otp set tries = tries + 1 where id = $1`, [o.id]); return false; }
    await db.query(`update wa_otp set used_at = now() where id = $1`, [o.id]); return true;
  };
  (app as any).waOtp = otpSend; (app as any).waOtpCheck = otpCheck;
  app.post('/api/wa/otp/send', h(async (req) => { const c = companyOf(req); return otpSend(c, req.body?.phone, str(req.body?.purpose, 40) || 'verify'); }));
  app.post('/api/wa/otp/verify', h(async (req) => { const c = companyOf(req); const ok = await otpCheck(c, req.body?.phone, str(req.body?.purpose, 40) || 'verify', str(req.body?.code, 10));
    if (!ok) throw new Bad('The code is wrong or has expired', 400); return { ok: true }; }));

  // ---------- broadcast to opted-in people ----------
  app.get('/api/wa/lists', h(async (req) => (await db.query(`select l.id, l.name, (select count(*)::int from mkt_list_member m join mkt_contact k on k.id = m.contact_id where m.list_id = l.id and k.phone is not null and k.consent_whatsapp = 'yes') n
    from mkt_list l where l.company_id = $1 and l.kind = 'static' order by l.name`, [companyOf(req)])).rows));
  app.post('/api/wa/broadcast', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    if (!isUuid(b.template_id)) throw new Bad('Choose an approved template');
    const who = b.list_id === 'all' ? (await db.query(`select phone, name from mkt_contact where company_id = $1 and phone is not null and consent_whatsapp = 'yes' order by name`, [c])).rows
      : isUuid(b.list_id) ? (await db.query(`select k.phone, k.name from mkt_list_member m join mkt_contact k on k.id = m.contact_id join mkt_list l on l.id = m.list_id where m.list_id = $1 and l.company_id = $2 and k.phone is not null and k.consent_whatsapp = 'yes'`, [b.list_id, c])).rows
      : (() => { throw new Bad('Choose who gets it: a list, or everyone who opted in'); })();
    if (!who.length) throw new Bad('Nobody on that list has opted in to WhatsApp');
    if (who.length > 1000) throw new Bad('Up to 1,000 people at a time here. For bigger sends use Marketing campaigns (throttled, with approval).');
    if (b.confirm !== who.length) return { confirm_needed: who.length };
    const out = { sent: 0, failed: 0, skipped: 0, cost: 0 };
    for (const k of who) { const r = await waSend(db, { company: c, to: k.phone, name: k.name, purpose: 'broadcast', template_id: b.template_id, values: { name: k.name }, by: req.user.id }); out[r.status]++; out.cost += r.cost; }
    await audit(db, req, 'mkt_template', b.template_id, 'export', null, { whatsapp_broadcast: out }); return out; }));

  // ---------- helpdesk replies go back on WhatsApp ----------
  (app as any).waTicketReply = async (c: string, t: any, body: string) => {
    if (t.channel !== 'whatsapp' || !t.contact_phone) return null;
    const phone = normPhone(t.contact_phone); if (!phone) return null;
    const conv = await convFor(db, c, phone, { name: t.contact_name });
    if (!conv.ticket_id) await db.query(`update wa_conversation set ticket_id = $2 where id = $1`, [conv.id, t.id]);
    const r = await waSend(db, { company: c, to: phone, purpose: 'ticket', text: windowOpen(conv.last_in_at) ? body : null, values: { name: t.contact_name ?? '', number: t.number, text: body.slice(0, 900) }, ref_table: 'hd_ticket', ref_id: t.id }).catch((e: any) => ({ status: 'failed', error: e.message }));
    return r.status === 'sent' ? 'sent' : 'failed';
  };
}
