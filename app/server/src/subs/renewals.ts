// SUB-06 Renewals: a worklist of terms ending (with notice dates, value at renewal after the price rise, what the customer
// said), a renewal quotation, and renewal reminders by e-mail (the company's own mail server) or WhatsApp link, logged.
// SUB-07 Payment mandates (UPI Autopay, e-NACH, card, PDC: a register; money is collected by the bank or gateway),
// collections of subscription invoices with receipts, and dunning: reminder steps after the due date, then pause.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { books, type As } from './books.ts';
import { addDays, addMonths, daysIn, dmy, isDate, perPeriod, r2, type Plan } from './calc.ts';
import { event, linesOn, loadSub, settle } from './core.ts';

const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const inr = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const waLink = (phone: string | null, text: string) => { const d = (phone ?? '').replace(/\D/g, ''); const n = d.length === 10 ? '91' + d : d; return `https://wa.me/${n}?text=${encodeURIComponent(text)}`; };
export const MANDATES: Record<string, string> = { upi_autopay: 'UPI Autopay', enach: 'e-NACH', card: 'Card (tokenised)', pdc: 'Post-dated cheques', standing_instruction: 'Bank standing instruction' };

/** Value of the next term: each running line's period price after the rise, for the periods in a term. */
export function renewalValue(s: any) {
  const on = s.term_end ? addDays(s.term_end, 1) : todayIst(); const periods = s.term_months ? s.term_months / s.period_months : 12 / s.period_months;
  const k = 1 + (s.escalation_pct || 0) / 100;
  return r2(linesOn(s, s.term_end ?? on).reduce((a: number, l: any) => a + perPeriod(l as Plan, l.qty, s.period_months, ['flat', 'per_unit'].includes(l.pricing) ? r2((l.price ?? l.plan_price) * k) : l.price ?? l.plan_price) * periods, 0));
}

export function registerSubsRenewals(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean; moduleOn?: (c: string) => Promise<boolean> } = {}) {
  const B = books(app, db);
  const company = async (c: string) => (await db.query(`select name from company where id = $1`, [c])).rows[0]?.name ?? '';
  /** Sends or logs one reminder. E-mail needs the company's mail server and the customer's e-mail; WhatsApp gives a link to open. */
  const notify = async (c: string, s: any, kind: 'renewal' | 'dunning', step: number, channel: string, subject: string, body: string, user: string | null, voucher: string | null = null) => {
    const ct = await B.contactOf(s.customer_id); let sent_to: string | null = null, error: string | null = null, link: string | null = null;
    if (channel === 'email') { if (!ct.email) throw new Bad(`${ct.name} has no e-mail address (Customers, CU01)`);
      const r = await B.sendMail(c, { to: ct.email, subject, body, ledger_id: s.customer_id, user }); if (!r) throw new Bad('Set up the mail server first (Settings, Email Settings)');
      sent_to = ct.email; if (!r.ok) error = r.error ?? 'Could not send'; }
    else if (channel === 'whatsapp') { if (!ct.phone) throw new Bad(`${ct.name} has no mobile number (Customers, CU01)`); sent_to = ct.phone; link = waLink(ct.phone, body); }
    else channel = 'logged';
    await db.query(`insert into sub_reminder (company_id, subscription_id, kind, step, voucher_id, channel, sent_to, subject, body, error, user_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [c, s.id, kind, step, voucher, channel, sent_to, subject, body, error, user]);
    return { channel, sent_to, error, link }; };

  // ---------- SUB-06 renewals ----------
  const renewalText = async (c: string, s: any) => { const v = renewalValue(s); const co = await company(c); const to = s.term_months ? addDays(addMonths(addDays(s.term_end, 1), s.term_months), -1) : null;
    return { subject: `Renewal of ${s.number} on ${dmy(addDays(s.term_end, 1))}`, value: v,
      body: `Dear ${s.customer},\n\nYour subscription ${s.number} (${linesOn(s, s.term_end).map((l: any) => l.name).join(', ')}) runs till ${dmy(s.term_end)}.${s.auto_renew ? ` It renews on its own from ${dmy(addDays(s.term_end, 1))}${to ? ` to ${dmy(to)}` : ''}${s.escalation_pct ? ` with a price revision of ${s.escalation_pct}%` : ''}: about ₹${inr(v)} before GST for the term.` : ' Please let us know if you would like to renew it.'}${s.notice_days ? `\nTo make changes or stop it, please tell us by ${dmy(addDays(s.term_end, -s.notice_days))}.` : ''}\n\nRegards,\n${co}` }; };
  app.get('/api/subs/renewals', h(async (req) => { const c = companyOf(req); await settle(db, c); const days = Math.min(365, Math.max(1, +(req.query?.days ?? 90) || 90)); const on = todayIst();
    const ids = (await db.query(`select id from sub_subscription where company_id = $1 and term_end is not null and ((status in ('trial','active','paused') and cancel_at is null and term_end <= $2::date + $3::int) or (status = 'expired' and term_end >= $2::date - 30)) order by term_end`, [c, on, days])).rows;
    const out: any[] = [];
    for (const { id } of ids) { const s = await loadSub(db, c, id); const last = (await db.query(`select at, channel from sub_reminder where subscription_id = $1 and kind = 'renewal' order by at desc limit 1`, [id])).rows[0];
      const q = s.renewal_quote_id ? (await db.query(`select number from trade_doc where id = $1`, [s.renewal_quote_id])).rows[0] : null; const notice = addDays(s.term_end, -s.notice_days);
      out.push({ id, number: s.number, customer: s.customer, customer_id: s.customer_id, status: s.status, term_end: s.term_end, days_left: daysIn(on, s.term_end) - 1, auto_renew: s.auto_renew, notice_by: notice, notice_passed: notice < on,
        escalation_pct: s.escalation_pct, value: renewalValue(s), plans: linesOn(s, s.term_end).map((l: any) => l.name).join(', '), last_reminder: last ?? null, quote: q?.number ?? null, note: s.renewal_note,
        stage: s.status === 'expired' ? 'lapsed' : !s.auto_renew ? 'not_renewing' : s.renewal_quote_id ? 'quoted' : notice < on ? 'locked_in' : 'renews' }); }
    return { days, list: out, summary: { count: out.filter(x => x.stage !== 'lapsed').length, value: r2(out.filter(x => x.stage !== 'lapsed').reduce((a, x) => a + x.value, 0)), at_risk: r2(out.filter(x => ['not_renewing'].includes(x.stage)).reduce((a, x) => a + x.value, 0)), lapsed: out.filter(x => x.stage === 'lapsed').length } }; }));
  app.post('/api/subs/:id/renewal-note', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await loadSub(db, c, req.params.id); const note = str(req.body?.note, 500) || null;
    await db.query(`update sub_subscription set renewal_note = $2 where id = $1`, [s.id, note]); await event(db, s.id, 'renewal_note', { note }, req.user?.id); return { ok: true }; }));
  app.post('/api/subs/:id/renewal-quote', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await loadSub(db, c, req.params.id);
    if (!s.term_end) throw new Bad('It has no term to renew'); const from = addDays(s.term_end, 1); const months = s.term_months ?? 12; const to = addDays(addMonths(from, months), -1); const k = 1 + (s.escalation_pct || 0) / 100; const periods = months / s.period_months;
    const lines = linesOn(s, s.term_end).filter((l: any) => l.pricing !== 'metered').map((l: any) => { const price = ['flat', 'per_unit'].includes(l.pricing) ? r2((l.price ?? l.plan_price) * k) : l.price ?? l.plan_price; const per = perPeriod(l as Plan, l.qty, s.period_months, price);
      const units = l.pricing === 'flat' ? 1 : l.qty; return { item_id: l.item_id, qty: units, rate: r2(per * periods / units), description: `${l.name}${l.pricing !== 'flat' && l.unit_name ? ` (${l.qty} ${l.unit_name})` : ''} renewal ${dmy(from)} to ${dmy(to)} · ${s.number}`.slice(0, 200) }; });
    if (!lines.length) throw new Bad('Nothing to quote: the plans are charged on usage');
    const q = await B.quotation(B.asReq(req), { date: todayIst(), party_id: s.customer_id, due_date: s.term_end > todayIst() ? s.term_end : undefined, narration: `Renewal of subscription ${s.number}`, lines });
    await db.query(`update sub_subscription set renewal_quote_id = $2 where id = $1`, [s.id, q.id]); await event(db, s.id, 'renewal_quote', { quote: q.number }, req.user?.id); return q; }));
  app.post('/api/subs/:id/remind', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await loadSub(db, c, req.params.id);
    if (!s.term_end) throw new Bad('It has no term to renew'); const t = await renewalText(c, s); const days = daysIn(todayIst(), s.term_end) - 1;
    const r = await notify(c, s, 'renewal', days, req.body?.channel, t.subject, t.body, req.user?.id ?? null); if (r.error) throw new Bad(`Could not send: ${r.error}`); return { ...r, body: t.body }; }));

  // ---------- SUB-07 mandates ----------
  const cleanMandate = async (c: string, b: any) => { const cu = await B.customer(c, b.customer_id); if (!MANDATES[b.kind]) throw new Bad('Choose the kind of mandate');
    const ref = str(b.reference, 60); if (!ref) throw new Bad(b.kind === 'enach' ? 'Give the UMRN' : b.kind === 'upi_autopay' ? 'Give the UPI mandate reference' : 'Give the reference');
    if (!isDate(b.start_date)) throw new Bad('Give the start date'); if (b.end_date && (!isDate(b.end_date) || b.end_date < b.start_date)) throw new Bad('The end date is before the start');
    const max = b.max_amount === '' || b.max_amount == null ? null : Number(b.max_amount); if (max != null && !(max > 0)) throw new Bad('The most per debit must be more than 0, or left empty');
    if (b.kind === 'upi_autopay' && max != null && max > 100000) throw new Bad('UPI Autopay without an extra authentication allows at most ₹1,00,000 a debit for most categories: check the limit with the bank');
    return { cu, ref, max, status: ['pending', 'active', 'paused', 'revoked'].includes(b.status) ? b.status : 'active' }; };
  app.get('/api/subs/mandates', h(async (req) => (await db.query(`select m.id, m.customer_id, l.name customer, m.kind, m.reference, m.bank, m.max_amount::float max_amount, to_char(m.start_date,'YYYY-MM-DD') start_date, to_char(m.end_date,'YYYY-MM-DD') end_date, m.status, m.note,
      (select string_agg(s.number, ', ') from sub_subscription s where s.mandate_id = m.id) subscriptions from sub_mandate m join ledger l on l.id = m.customer_id where m.company_id = $1 order by m.status, l.name`, [companyOf(req)])).rows));
  app.post('/api/subs/mandates', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const x = await cleanMandate(c, b);
    const r = await db.query(`insert into sub_mandate (company_id, customer_id, kind, reference, bank, max_amount, start_date, end_date, status, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [c, x.cu.id, b.kind, x.ref, str(b.bank, 60) || null, x.max, b.start_date, b.end_date || null, x.status, str(b.note, 300) || null, req.user?.id]).catch(e => { if (e.code === '23505') throw new Bad('That mandate is already registered'); throw e; });
    // a customer's subscriptions without a mandate take this one
    await db.query(`update sub_subscription set mandate_id = $3 where company_id = $1 and customer_id = $2 and mandate_id is null and status in ('trial','active','paused')`, [c, x.cu.id, r.rows[0].id]);
    await audit(db, req, 'sub_mandate', r.rows[0].id, 'insert', null, { kind: b.kind, ref: x.ref }); return { id: r.rows[0].id }; }));
  app.put('/api/subs/mandates/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const x = await cleanMandate(c, b);
    const r = isUuid(req.params.id) ? await db.query(`update sub_mandate set customer_id = $3, kind = $4, reference = $5, bank = $6, max_amount = $7, start_date = $8, end_date = $9, status = $10, note = $11 where id = $1 and company_id = $2 returning id`,
      [req.params.id, c, x.cu.id, b.kind, x.ref, str(b.bank, 60) || null, x.max, b.start_date, b.end_date || null, x.status, str(b.note, 300) || null]) : null;
    if (!r?.rowCount) throw new Bad('No mandate like that', 404); await audit(db, req, 'sub_mandate', req.params.id, 'update', null, { status: x.status }); return { ok: true }; }));

  // ---------- SUB-07 collections ----------
  /** Open subscription invoices: what is still owed on each, its due date, days overdue and the mandate to debit. */
  const openInvoices = async (c: string, on: string) => {
    const rows = (await db.query(`select b.id, b.voucher_id, b.number, to_char(b.date,'YYYY-MM-DD') date, b.customer_id, l.name customer, b.total::float total,
        array_agg(distinct s.id) subs, string_agg(distinct s.number, ', ') subscriptions, (array_agg(s.mandate_id) filter (where s.mandate_id is not null))[1] mandate_id
      from sub_bill b join ledger l on l.id = b.customer_id join sub_bill_line bl on bl.bill_id = b.id join sub_subscription s on s.id = bl.subscription_id join voucher v on v.id = b.voucher_id
      where b.company_id = $1 and b.kind = 'invoice' and v.status = 'posted' and b.date <= $2 group by b.id, l.name order by b.date`, [c, on])).rows;
    const pend = new Map<string, any[]>(); const out: any[] = [];
    for (const r of rows) { if (!pend.has(r.customer_id)) pend.set(r.customer_id, await B.openBills(r.customer_id)); const p = pend.get(r.customer_id)!.find((x: any) => x.bill_name === r.number);
      if (!p || !(p.pending > 0.004)) continue; const due = p.due_date ? (p.due_date instanceof Date ? p.due_date.toLocaleDateString('en-CA') : String(p.due_date).slice(0, 10)) : r.date;
      out.push({ ...r, pending: r2(p.pending), due_date: due, overdue_days: due < on ? daysIn(due, on) - 1 : 0 }); }
    const ms = new Map((await db.query(`select m.id, m.customer_id, m.kind, m.reference, m.bank, m.max_amount::float max_amount, m.status from sub_mandate m where m.company_id = $1 and m.status = 'active' and (m.end_date is null or m.end_date >= $2)`, [c, on])).rows.map((m: any) => [m.id, m]));
    const byCust = new Map<string, any>(); for (const m of ms.values()) if (!byCust.has(m.customer_id)) byCust.set(m.customer_id, m);
    return out.map(r => ({ ...r, mandate: (r.mandate_id && ms.get(r.mandate_id)) || byCust.get(r.customer_id) || null })); };
  app.get('/api/subs/collections', h(async (req) => { const c = companyOf(req); const on = isDate(req.query?.on) ? req.query.on : todayIst(); const list = await openInvoices(c, on);
    const steps = (await db.query(`select voucher_id, max(step) step from sub_reminder where company_id = $1 and kind = 'dunning' and error is null group by voucher_id`, [c])).rows; const st = new Map(steps.map((x: any) => [x.voucher_id, x.step]));
    const l2 = list.map(r => ({ ...r, dunning_step: st.get(r.voucher_id) ?? 0 }));
    return { on, list: l2, summary: { open: r2(l2.reduce((a, r) => a + r.pending, 0)), overdue: r2(l2.filter(r => r.overdue_days > 0).reduce((a, r) => a + r.pending, 0)), with_mandate: r2(l2.filter(r => r.mandate).reduce((a, r) => a + r.pending, 0)), count: l2.length } }; }));
  /** Receipts for invoices collected (mandate debit, UPI, cheque...): one receipt per customer. */
  app.post('/api/subs/collections/receipts', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {}; const date = isDate(b.date) ? b.date : todayIst();
    const bank = isUuid(b.bank_ledger_id) ? (await db.query(`with recursive g(id) as (select id from account_group where company_id = $2 and code in ('bank','bod','cash') union all select a.id from account_group a join g on a.parent_id = g.id) select id from ledger where id = $1 and company_id = $2 and group_id in (select id from g)`, [b.bank_ledger_id, c])).rows[0] : null;
    if (!bank) throw new Bad('Choose the bank account the money came into'); const mode = ['nach', 'upi', 'neft', 'cheque', 'card', 'cash'].includes(b.mode) ? b.mode : 'neft';
    const open = await openInvoices(c, date); const want: any[] = (Array.isArray(b.items) ? b.items : []).filter((x: any) => x && Number(x.amount) > 0);
    if (!want.length) throw new Bad('Tick the invoices collected'); const per = new Map<string, any[]>();
    for (const w of want) { const o = open.find(x => x.voucher_id === w.voucher_id); if (!o) throw new Bad('An invoice ticked is not open any more'); const amt = r2(Number(w.amount)); if (amt > o.pending + 0.004) throw new Bad(`${o.number}: only ₹${inr(o.pending)} is due`);
      per.set(o.customer_id, [...(per.get(o.customer_id) ?? []), { o, amt }]); }
    const made: any[] = [];
    for (const [cust, xs] of per) { const r = await B.receipt(B.asReq(req), { date, bank_ledger_id: bank.id, party_id: cust, mode: mode === 'nach' || mode === 'upi' ? 'neft' : mode, ref: str(b.reference, 40) || null, bills: xs.map(x => ({ bill_name: x.o.number, amount: x.amt })),
        narration: `Subscription collection${mode === 'nach' ? ' by e-NACH' : mode === 'upi' ? ' by UPI Autopay' : ''}: ${xs.map(x => x.o.number).join(', ')}` });
      made.push({ ...r, customer: xs[0].o.customer }); }
    await audit(db, req, 'sub_collection', c, 'insert', null, { receipts: made.map(m => m.number) }); return { receipts: made }; }));

  // ---------- SUB-07 dunning ----------
  const dunSettings = async (c: string) => (await db.query(`select dunning, auto_remind, renewal_days from sub_setting where company_id = $1`, [c])).rows[0] ?? { dunning: [{ days: 3, action: 'remind' }, { days: 10, action: 'remind' }, { days: 21, action: 'pause' }], auto_remind: false, renewal_days: [60, 30, 7] };
  app.get('/api/subs/dunning', h(async (req) => { const c = companyOf(req);
    const log = (await db.query(`select r.at, r.kind, r.step, r.channel, r.sent_to, r.subject, r.error, s.number, l.name customer, v.number invoice, u.name by from sub_reminder r join sub_subscription s on s.id = r.subscription_id join ledger l on l.id = s.customer_id
      left join voucher v on v.id = r.voucher_id left join app_user u on u.id = r.user_id where r.company_id = $1 order by r.at desc limit 200`, [c])).rows;
    return { settings: await dunSettings(c), log }; }));
  app.put('/api/subs/dunning', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const steps = (Array.isArray(b.dunning) ? b.dunning : []).map((x: any) => ({ days: Math.round(Number(x.days)), action: x.action === 'pause' ? 'pause' : 'remind' })).filter((x: any) => x.days >= 0);
    if (steps.length > 6) throw new Bad('At most 6 steps'); if (new Set(steps.map((x: any) => x.days)).size !== steps.length) throw new Bad('Two steps have the same number of days'); steps.sort((a: any, b: any) => a.days - b.days);
    const rd = (Array.isArray(b.renewal_days) ? b.renewal_days : []).map((x: any) => Math.round(Number(x))).filter((x: number) => x > 0 && x <= 365).sort((a: number, b: number) => b - a);
    await db.query(`insert into sub_setting (company_id, dunning, auto_remind, renewal_days) values ($1,$2,$3,$4) on conflict (company_id) do update set dunning = $2, auto_remind = $3, renewal_days = $4, updated_at = now()`, [c, JSON.stringify(steps), b.auto_remind === true, rd]);
    await audit(db, req, 'sub_setting', c, 'update', null, { dunning: steps, auto_remind: b.auto_remind === true }); return dunSettings(c); }));
  /** Takes every overdue step not yet taken: a reminder (e-mail when `channel` is email, else logged with a WhatsApp link), or a pause. */
  const runDunning = async (c: string, on: string, channel: string, user: string | null) => {
    const set = await dunSettings(c); const steps = set.dunning as { days: number; action: string }[]; const co = await company(c); const out: any[] = [];
    for (const r of (await openInvoices(c, on)).filter(r => r.overdue_days > 0)) {
      const done = new Set((await db.query(`select step from sub_reminder where voucher_id = $1 and kind = 'dunning' and error is null`, [r.voucher_id])).rows.map((x: any) => x.step));
      const due = steps.map((x, i) => ({ ...x, step: i + 1 })).filter(x => r.overdue_days >= x.days && !done.has(x.step)); if (!due.length) continue;
      const x = due[due.length - 1]; // the latest step reached; earlier ones are not sent late
      const s = await loadSub(db, c, r.subs[0]);
      if (x.action === 'pause') {
        for (const id of r.subs) { const t = await loadSub(db, c, id); if (t.pause_from || t.cancel_at || !['active', 'trial'].includes(t.status)) continue;
          const from = t.billed_until > on ? t.billed_until : on; await db.query(`update sub_subscription set pause_from = $2 where id = $1`, [id, from]);
          await event(db, id, 'paused', { from, reason: `Unpaid invoice ${r.number} (${r.overdue_days} days overdue)` }, user); }
        await db.query(`insert into sub_reminder (company_id, subscription_id, kind, step, voucher_id, channel, subject, body, user_id) values ($1,$2,'dunning',$3,$4,'logged',$5,$6,$7)`, [c, s.id, x.step, r.voucher_id, `Paused for unpaid ${r.number}`, `Paused: ${r.number} unpaid for ${r.overdue_days} days`, user]);
        out.push({ invoice: r.number, customer: r.customer, step: x.step, action: 'paused' });
      } else {
        const body = `Dear ${r.customer},\n\nOur invoice ${r.number} dated ${dmy(r.date)} for your subscription ${r.subscriptions} was due on ${dmy(r.due_date)}; ₹${inr(r.pending)} is still unpaid (${r.overdue_days} days).${r.mandate ? ` The ${MANDATES[r.mandate.kind]} debit could not be completed.` : ''} Please pay at the earliest to avoid a pause in service.\n\nRegards,\n${co}`;
        const ch = channel === 'email' ? 'email' : 'logged';
        try { const n = await notify(c, s, 'dunning', x.step, ch, `Payment reminder: ${r.number}`, body, user, r.voucher_id); const ct = await B.contactOf(r.customer_id);
          out.push({ invoice: r.number, customer: r.customer, step: x.step, action: 'reminded', channel: n.channel, error: n.error, whatsapp: ct.phone ? waLink(ct.phone, body) : null });
        } catch (e: any) { out.push({ invoice: r.number, customer: r.customer, step: x.step, action: 'failed', error: e.message }); }
      }
    }
    await settle(db, c, on); return out; };
  app.post('/api/subs/dunning/run', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const on = isDate(req.body?.on) ? req.body.on : todayIst();
    return { on, actions: await runDunning(c, on, req.body?.channel === 'email' ? 'email' : 'logged', req.user?.id ?? null) }; }));

  if (opts.scheduler) { // daily-ish: dunning and renewal reminders by e-mail for companies that switched it on
    const tick = async () => { const on = todayIst();
      for (const { company_id: c } of (await db.query(`select company_id from sub_setting where auto_remind`)).rows) {
        if (opts.moduleOn && !(await opts.moduleOn(c))) continue;
        await runDunning(c, on, 'email', null).catch(e => app.log.error(e));
        const set = await dunSettings(c);
        for (const d of set.renewal_days as number[]) for (const { id } of (await db.query(`select id from sub_subscription where company_id = $1 and status in ('active','trial') and cancel_at is null and term_end = $2::date + $3::int
            and not exists (select 1 from sub_reminder r where r.subscription_id = sub_subscription.id and r.kind = 'renewal' and r.step = $3)`, [c, on, d])).rows) {
          const s = await loadSub(db, c, id); const t = await renewalText(c, s); await notify(c, s, 'renewal', d, 'email', t.subject, t.body, null).catch(() => null); }
      } };
    setTimeout(() => tick().catch(e => app.log.error(e)), 20000).unref(); setInterval(() => tick().catch(e => app.log.error(e)), 6 * 3600_000).unref();
  }
}
