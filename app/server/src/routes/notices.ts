// GST-10 GST notice tracking: log each notice from the department with its reply due date (worked out from the form,
// changeable to the date printed on the notice), then its replies, hearings, extensions, the order, payments and appeal.
// Open notices due within 7 days or overdue also show on GQ01.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, num } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
// days: time allowed to reply from the date of the notice; working: count working days (Sundays skipped; public holidays are not known, so check the notice).
export const FORMS: Record<string, { name: string; law: string; reply: string; days: number; working?: boolean; months?: number }> = {
  'ASMT-10': { name: 'Scrutiny of returns', law: 'Section 61, Rule 99', reply: 'ASMT-11', days: 30 },
  'DRC-01A': { name: 'Intimation before show cause notice', law: 'Section 73/74/74A, Rule 142(1A)', reply: 'DRC-01A Part B', days: 30 },
  'DRC-01':  { name: 'Show cause notice (demand)', law: 'Section 73/74/74A, Rule 142(1)', reply: 'DRC-06', days: 30 },
  'DRC-01B': { name: 'GSTR-1 tax more than GSTR-3B', law: 'Section 75(12), Rule 88C', reply: 'DRC-01B Part B', days: 7 },
  'DRC-01C': { name: 'ITC in GSTR-3B more than GSTR-2B', law: 'Rule 88D', reply: 'DRC-01C Part B', days: 7 },
  'REG-03':  { name: 'Clarification on registration application', law: 'Rule 9(2)', reply: 'REG-04', days: 7, working: true },
  'REG-17':  { name: 'Show cause notice for cancelling registration', law: 'Section 29, Rule 22(1)', reply: 'REG-18', days: 7, working: true },
  'GSTR-3A': { name: 'Notice for return not filed', law: 'Section 46, Rule 68', reply: 'File the return', days: 15 },
  'CMP-05':  { name: 'Show cause notice on composition eligibility', law: 'Rule 6(4)', reply: 'CMP-06', days: 15 },
  'ADT-01':  { name: 'Notice of audit by the department', law: 'Section 65, Rule 101', reply: 'Records on the date given', days: 15 },
  'RFD-08':  { name: 'Show cause notice on refund claim', law: 'Rule 92(3)', reply: 'RFD-09', days: 15 },
  'DRC-07':  { name: 'Order: summary of demand', law: 'Section 73/74/74A, Rule 142(5)', reply: 'Pay (DRC-03) or appeal (APL-01)', days: 0, months: 3 },
  'OTHER':   { name: 'Other notice or letter', law: '', reply: 'As stated in the notice', days: 30 },
};
const STATUS = ['open', 'replied', 'hearing', 'order', 'appeal', 'closed'];
const KINDS = ['reply', 'hearing', 'extension', 'order', 'payment', 'appeal', 'note'];
const D = (s: string) => new Date(s + 'T00:00:00Z');
const iso = (d: Date) => d.toISOString().slice(0, 10);
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(D(v).getTime());
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export function addMonths(s: string, m: number) { const d = D(s); const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + m);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return iso(d); }
export function dueFor(form: string, issued: string) {
  const f = FORMS[form] || FORMS.OTHER; if (f.months) return addMonths(issued, f.months);
  const d = D(issued); let n = f.days;
  while (n > 0) { d.setUTCDate(d.getUTCDate() + 1); if (!f.working || d.getUTCDay() !== 0) n--; }
  return iso(d);
}
const daysBetween = (a: string, b: string) => Math.round((D(b).getTime() - D(a).getTime()) / 86400000);
const r2 = (n: number) => Math.round(n * 100) / 100;

function shape(n: any, steps: any[], on: string) {
  const f = FORMS[n.form] || FORMS.OTHER;
  const paid = r2(steps.filter(s => s.kind === 'payment').reduce((s, x) => s + Number(x.amount || 0), 0));
  const demand = r2(Number(n.tax) + Number(n.interest) + Number(n.penalty));
  const hearing = steps.filter(s => s.kind === 'hearing' && s.next_date && s.next_date >= on).map(s => s.next_date).sort()[0] || null;
  const left = n.status === 'closed' ? null : daysBetween(on, n.due_on);
  const what = n.status === 'order' ? 'Appeal or pay by' : n.status === 'appeal' ? 'Appeal filed' : n.status === 'replied' || n.status === 'hearing' ? 'Replied; awaiting decision' : `Reply (${f.reply}) by`;
  const state = n.status === 'closed' ? 'Closed' : ['replied', 'hearing', 'appeal'].includes(n.status) ? (hearing ? 'Hearing ' + hearing.split('-').reverse().join('-') : what)
    : left! < 0 ? `Overdue by ${-left!} day${left === -1 ? '' : 's'}` : left === 0 ? 'Due today' : `Due in ${left} day${left === 1 ? '' : 's'}`;
  const urgent = ['open', 'order'].includes(n.status) && left !== null && left <= 7;
  return { ...n, tax: Number(n.tax), interest: Number(n.interest), penalty: Number(n.penalty), form_name: f.name, law: f.law, reply_form: f.reply,
    demand, paid, balance: r2(Math.max(0, demand - paid)), days_left: left, next_hearing: hearing, state, urgent, overdue: urgent && left! < 0, steps };
}

export async function notices(db: Db, c: string, q: any = {}) {
  const on = isDate(q.on) ? q.on : today();
  const rows = (await db.query(`select id, gstin, form, ref_no, to_char(issued_on,'YYYY-MM-DD') issued_on, to_char(received_on,'YYYY-MM-DD') received_on, section,
      to_char(period_from,'YYYY-MM-DD') period_from, to_char(period_to,'YYYY-MM-DD') period_to, subject, tax, interest, penalty, to_char(due_on,'YYYY-MM-DD') due_on,
      status, owner_name, outcome from gst_notice where company_id = $1 order by status = 'closed', due_on, issued_on`, [c])).rows;
  const st = rows.length ? (await db.query(`select s.id, s.notice_id, s.kind, to_char(s.on_date,'YYYY-MM-DD') on_date, s.ref_no, s.text, s.amount::float amount,
      to_char(s.next_date,'YYYY-MM-DD') next_date, u.name by from gst_notice_step s left join app_user u on u.id = s.created_by
      where s.notice_id = any($1) order by s.on_date, s.created_at`, [rows.map((r: any) => r.id)])).rows : [];
  const list = rows.map((n: any) => shape(n, st.filter((s: any) => s.notice_id === n.id), on));
  const live = list.filter(n => n.status !== 'closed');
  return { on, forms: Object.entries(FORMS).map(([code, f]) => ({ code, ...f })), notices: list,
    counts: { open: live.length, overdue: live.filter(n => n.overdue).length, due7: live.filter(n => n.urgent && !n.overdue).length, closed: list.length - live.length },
    demand_open: r2(live.reduce((s, n) => s + n.balance, 0)) };
}

async function load(db: Db, c: string, id: string) {
  const r = (await notices(db, c)).notices.find((n: any) => n.id === id); if (!r) throw new Bad('Notice not found', 404); return r;
}

function fields(b: any, cur?: any) {
  const v = { ...cur, ...b };
  const form = str(v.form, 20).toUpperCase(); if (!FORMS[form]) throw new Bad('Choose the notice form');
  const ref_no = str(v.ref_no, 60); if (!ref_no) throw new Bad('Enter the reference number printed on the notice');
  if (!isDate(v.issued_on)) throw new Bad('Enter the date of the notice');
  if (v.issued_on > today()) throw new Bad('The notice date cannot be in the future');
  for (const k of ['received_on', 'period_from', 'period_to']) if (v[k] && !isDate(v[k])) throw new Bad('Dates are dd-mm-yyyy');
  if (v.received_on && v.received_on < v.issued_on) throw new Bad('Received date is before the notice date');
  if (v.period_from && v.period_to && v.period_to < v.period_from) throw new Bad('Period to is before period from');
  const subject = str(v.subject, 500); if (!subject) throw new Bad('Say in a line what the notice is about');
  const due_on = v.due_on && (!cur || v.due_on !== cur.due_on) ? v.due_on : cur?.due_on ?? dueFor(form, v.issued_on);
  if (!isDate(due_on)) throw new Bad('Due date is not a date'); if (due_on < v.issued_on) throw new Bad('Due date is before the notice date');
  const amt = (k: string) => { const n = num(v[k]); if (n < 0) throw new Bad('Amounts cannot be negative'); return n; };
  return { form, ref_no, issued_on: v.issued_on, received_on: v.received_on || null, section: str(v.section, 60) || null, period_from: v.period_from || null, period_to: v.period_to || null,
    subject, tax: amt('tax'), interest: amt('interest'), penalty: amt('penalty'), due_on, owner_name: str(v.owner_name, 100) || null };
}

export function registerNotices(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/gst/notices', h(async (req) => notices(db, companyOf(req), req.query)));
  app.get('/api/gst/notices/due', h(async (req) => { const q: any = req.query; return { form: str(q.form, 20).toUpperCase(), due_on: isDate(q.issued_on) ? dueFor(str(q.form, 20).toUpperCase(), q.issued_on) : null }; }));
  app.get('/api/gst/notices/:id', h(async (req) => load(db, companyOf(req), req.params.id)));

  app.post('/api/gst/notices', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const regs = (await db.query(`select gstin from gst_registration where company_id = $1 order by gstin`, [c])).rows.map((r: any) => r.gstin);
    if (!regs.length) throw new Bad('Add the company’s GST registration on GS01 first');
    const gstin = b.gstin ? str(b.gstin, 15).toUpperCase() : regs[0]; if (!regs.includes(gstin)) throw new Bad('That GSTIN is not one of this company’s registrations');
    const f = fields(b);
    const dup = await db.query(`select 1 from gst_notice where company_id = $1 and gstin = $2 and form = $3 and ref_no = $4`, [c, gstin, f.form, f.ref_no]);
    if (dup.rowCount) throw new Bad(`${f.form} ${f.ref_no} is already logged`, 409);
    const id = (await db.query(`insert into gst_notice (company_id, gstin, form, ref_no, issued_on, received_on, section, period_from, period_to, subject, tax, interest, penalty, due_on, owner_name, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`,
      [c, gstin, f.form, f.ref_no, f.issued_on, f.received_on, f.section, f.period_from, f.period_to, f.subject, f.tax, f.interest, f.penalty, f.due_on, f.owner_name, req.user.id])).rows[0].id;
    await audit(db, req, 'gst_notice', id, 'insert', null, { gstin, ...f });
    return load(db, c, id);
  }));

  app.put('/api/gst/notices/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const cur = await load(db, c, req.params.id); const b = req.body || {};
    const f = fields(b, cur);
    let status = cur.status, outcome = cur.outcome;
    if (b.status !== undefined) {
      if (!STATUS.includes(b.status)) throw new Bad('Unknown status');
      status = b.status; outcome = str(b.outcome ?? cur.outcome, 500) || null;
      if (status === 'closed' && !outcome) throw new Bad('Say how the notice ended before closing it (for example: dropped after reply, demand paid)');
    }
    await db.query(`update gst_notice set form=$2, ref_no=$3, issued_on=$4, received_on=$5, section=$6, period_from=$7, period_to=$8, subject=$9, tax=$10, interest=$11, penalty=$12,
      due_on=$13, owner_name=$14, status=$15, outcome=$16, updated_at=now() where id=$1 and company_id=$17`,
      [cur.id, f.form, f.ref_no, f.issued_on, f.received_on, f.section, f.period_from, f.period_to, f.subject, f.tax, f.interest, f.penalty, f.due_on, f.owner_name, status, outcome, c]);
    await audit(db, req, 'gst_notice', cur.id, 'update', { status: cur.status, due_on: cur.due_on }, { ...f, status, outcome });
    return load(db, c, cur.id);
  }));

  app.post('/api/gst/notices/:id/steps', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const n = await load(db, c, req.params.id); const b = req.body || {};
    if (n.status === 'closed') throw new Bad('This notice is closed. Reopen it to add more.');
    const kind = str(b.kind, 20); if (!KINDS.includes(kind)) throw new Bad('Choose what happened: reply, hearing, extension, order, payment, appeal or note');
    if (!isDate(b.on_date)) throw new Bad('Enter the date'); if (b.on_date < n.issued_on) throw new Bad('That date is before the notice');
    if (b.on_date > today() && kind !== 'note') throw new Bad('That date is in the future');
    const text = str(b.text, 2000) || null, ref_no = str(b.ref_no, 60) || null;
    let next = b.next_date && isDate(b.next_date) ? b.next_date : null, amount: number | null = null;
    let status = n.status, due = n.due_on; const set: any = {};
    if (kind === 'reply') { if (!ref_no && !text) throw new Bad('Give the acknowledgement number or what the reply said'); if (['open'].includes(status)) status = 'replied'; }
    if (kind === 'hearing') { if (!next) throw new Bad('Enter the hearing date'); if (status === 'open' || status === 'replied') status = 'hearing'; }
    if (kind === 'extension') { if (!next) throw new Bad('Enter the new due date'); if (next <= n.due_on) throw new Bad('The new due date must be after the current one (' + n.due_on.split('-').reverse().join('-') + ')'); due = next; }
    if (kind === 'order') {
      for (const k of ['tax', 'interest', 'penalty']) { const v = num(b[k]); if (v < 0) throw new Bad('Amounts cannot be negative'); set[k] = v; }
      amount = r2(set.tax + set.interest + set.penalty); next = addMonths(b.on_date, 3); due = next; status = amount > 0 ? 'order' : 'closed';
      if (status === 'closed') set.outcome = text || 'Order with no demand';
    }
    if (kind === 'payment') { amount = num(b.amount); if (amount <= 0) throw new Bad('Enter the amount paid'); if (!ref_no) throw new Bad('Give the DRC-03 or challan (CPIN) reference'); }
    if (kind === 'appeal') { if (!ref_no) throw new Bad('Give the appeal (APL-01) acknowledgement number'); status = 'appeal'; }
    if (kind === 'note' && !text) throw new Bad('Write the note');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      await cl.query(`insert into gst_notice_step (notice_id, kind, on_date, ref_no, text, amount, next_date, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [n.id, kind, b.on_date, ref_no, text, amount, next, req.user.id]);
      await cl.query(`update gst_notice set status=$2, due_on=$3, tax=coalesce($4,tax), interest=coalesce($5,interest), penalty=coalesce($6,penalty), outcome=coalesce($7,outcome), updated_at=now() where id=$1`,
        [n.id, status, due, set.tax ?? null, set.interest ?? null, set.penalty ?? null, set.outcome ?? null]);
      await audit(cl, req, 'gst_notice', n.id, 'update', { status: n.status, due_on: n.due_on }, { step: kind, on_date: b.on_date, ref_no, amount, next_date: next, status, due_on: due });
      await cl.query('commit');
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    return load(db, c, n.id);
  }));
}
