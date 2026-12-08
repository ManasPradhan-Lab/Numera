// PLT-04 Compliance calendar: every filing and payment due for the company, worked out from its GST registrations
// (monthly, QRMP or composition), TDS and TCS, income tax and open GST notices. Filings are marked done with the date and
// acknowledgement; TDS deposits are known from the books.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { setting } from './settings.ts';
import { depositDue, quarterOf } from './tdsreturn.ts';
import { moduleOn } from '../lib/console.ts';

type Db = pg.Pool | pg.PoolClient;
const DUE22 = new Set(['22', '23', '24', '25', '26', '27', '29', '30', '31', '32', '33', '34', '35', '36', '37', '38']);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
/** Day d of the month after month m ('YYYY-MM'), or `plus` months after. */
const after = (m: string, d: number, plus = 1) => { const [y, mo] = m.split('-').map(Number); return iso(new Date(Date.UTC(y, mo - 1 + plus, d))); };
const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const monthName = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const fyOf = (m: string) => { const [y, mo] = m.split('-').map(Number); const s = mo >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
const COMPANY = ['pvt_ltd', 'public_ltd', 'opc'];
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** Other modules add their own due dates to the calendar (Licences, Labour): module key -> source. A source runs only when its
 *  module is on for the company; its items carry auto: true when they are marked done on the module's own screens. */
export type CalendarSource = (db: Db, c: string, from: string, to: string) => Promise<Item[]>;
export const calendarSources = new Map<string, CalendarSource>();

export type Item = { key: string; date: string; area: string; title: string; detail: string; go?: string; status?: string; done_on?: string | null; ref?: string | null; auto?: boolean };

export async function calendar(db: Db, c: string, q: any) {
  const on = isDate(q.on) ? q.on : today();
  const from = isDate(q.from) ? q.from : addDays(on, -31), to = isDate(q.to) ? q.to : addDays(on, 92);
  if (to < from) throw new Bad('The end date is before the start');
  // Months whose filings can fall in the window: from 14 months before `from` (annual returns) to the month of `to`.
  const months: string[] = []; { const d = new Date(from.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 14); while (iso(d).slice(0, 7) <= to.slice(0, 7)) { months.push(iso(d).slice(0, 7)); d.setUTCMonth(d.getUTCMonth() + 1); } }
  const co = (await db.query(`select name, constitution from company where id = $1`, [c])).rows[0];
  const regs = (await db.query(`select gstin, state_code, reg_type, return_freq, to_char(valid_from,'YYYY-MM-DD') vf, to_char(valid_to,'YYYY-MM-DD') vt from gst_registration where company_id = $1 order by gstin`, [c])).rows;
  const items: Item[] = [];
  const add = (x: Item) => { if (x.date >= from && x.date <= to) items.push(x); };
  const live = (r: any, m: string) => r.vf.slice(0, 7) <= m && (!r.vt || r.vt.slice(0, 7) >= m);

  for (const r of regs) for (const m of months) {
    if (!live(r, m)) continue;
    const mo = Number(m.slice(5)); const qEnd = mo % 3 === 0; const g = r.gstin; const p = monthName(m);
    if (r.reg_type === 'composition') {
      if (qEnd) add({ key: `CMP08|${g}|${m}`, date: after(m, 18), area: 'GST', title: 'CMP-08', detail: `Composition tax for the quarter to ${p} · ${g}`, go: 'CMP1' });
      if (mo === 3) add({ key: `GSTR4|${g}|${fyOf(m)}`, date: after(m, 30, 1), area: 'GST', title: 'GSTR-4 (annual)', detail: `Composition annual return FY ${fyOf(m)} · ${g}` });
      continue;
    }
    if (!['regular', 'sez_unit', 'sez_developer'].includes(r.reg_type)) continue;
    if (r.return_freq === 'qrmp') {
      if (!qEnd) { add({ key: `IFF|${g}|${m}`, date: after(m, 13), area: 'GST', title: 'IFF (optional)', detail: `B2B invoices of ${p} · ${g}`, go: 'QR01' });
        add({ key: `PMT06|${g}|${m}`, date: after(m, 25), area: 'GST', title: 'PMT-06', detail: `Tax for ${p} (QRMP) · ${g}`, go: 'QR01' }); }
      else { add({ key: `GSTR1|${g}|${m}`, date: after(m, 13), area: 'GST', title: 'GSTR-1 (quarterly)', detail: `Quarter to ${p} · ${g}`, go: 'G101' });
        add({ key: `GSTR3B|${g}|${m}`, date: after(m, DUE22.has(r.state_code) ? 22 : 24), area: 'GST', title: 'GSTR-3B (quarterly)', detail: `Quarter to ${p} · ${g}`, go: 'G3B1' }); }
    } else {
      add({ key: `GSTR1|${g}|${m}`, date: after(m, 11), area: 'GST', title: 'GSTR-1', detail: `${p} · ${g}`, go: 'G101' });
      add({ key: `GSTR3B|${g}|${m}`, date: after(m, 20), area: 'GST', title: 'GSTR-3B', detail: `${p} · ${g}`, go: 'G3B1' });
    }
    if (mo === 3) add({ key: `GSTR9|${g}|${fyOf(m)}`, date: after(m, 31, 9), area: 'GST', title: 'GSTR-9 (annual)', detail: `FY ${fyOf(m)} · ${g}; GSTR-9C too if turnover is above ₹5 crore`, go: 'G901' });
  }

  // TDS and TCS: deposits each month, statements and certificates each quarter, once the company deducts or collects.
  const tan = String(await setting(db, c, 'tds.tan') || '').replace(/"/g, '');
  const kinds = (await db.query(`select distinct kind from tds_entry where company_id = $1`, [c])).rows.map((x: any) => x.kind);
  if (tan && !kinds.includes('tds')) kinds.push('tds');
  const owed = new Map((await db.query(`select e.kind || '|' || to_char(e.date,'YYYY-MM') k, count(*)::int n, sum(e.tax)::float tax from tds_entry e join voucher v on v.id = e.voucher_id and v.status = 'posted'
      where e.company_id = $1 and e.tax > 0 and not exists (select 1 from tds_challan ch join voucher cv on cv.id = ch.voucher_id and cv.status = 'posted' where ch.id = e.challan_id) group by 1`, [c])).rows.map((x: any) => [x.k, x]));
  const paid = new Map((await db.query(`select ch.kind || '|' || ch.month k, max(to_char(ch.paid_on,'YYYY-MM-DD')) d, string_agg(ch.bsr_code || '/' || ch.challan_no, ', ') ref from tds_challan ch join voucher v on v.id = ch.voucher_id and v.status = 'posted' where ch.company_id = $1 group by 1`, [c])).rows.map((x: any) => [x.k, x]));
  for (const kind of kinds) for (const m of months) {
    const K = kind.toUpperCase(); const o: any = owed.get(`${kind}|${m}`), pd: any = paid.get(`${kind}|${m}`);
    const it: Item = { key: `${K}DEP|${m}`, date: depositDue(m), area: 'TDS', title: `${K} deposit`, detail: o ? `${K} of ${monthName(m)}: ₹${o.tax.toLocaleString('en-IN')} on ${o.n} entr${o.n > 1 ? 'ies' : 'y'}` : `${K} of ${monthName(m)}`, go: 'TD01', auto: true };
    if (!o) { it.status = 'done'; it.done_on = pd?.d ?? null; it.ref = pd?.ref ?? 'Nothing to pay'; }
    add(it);
    if ([3, 6, 9, 12].includes(Number(m.slice(5)))) {
      const qs = after(m, 1, -2).slice(0, 7); const Q = quarterOf(qs, kind as any); const form = kind === 'tds' ? '140' : '143', cert = kind === 'tds' ? '131' : '133';
      add({ key: `${K}${form}|${qs}`, date: Q.due, area: 'TDS', title: `Form ${form}`, detail: `${K} statement ${Q.label}`, go: 'TD01' });
      add({ key: `${K}${cert}|${qs}`, date: addDays(Q.due, 15), area: 'TDS', title: `Form ${cert} certificates`, detail: `Download from TRACES and issue to parties · ${Q.label}`, go: 'TD01' });
    }
  }

  // Income tax: advance tax instalments, the return and the tax audit report.
  const audited = COMPANY.includes(co.constitution) || String(await setting(db, c, 'it.tax_audit')) === 'true';
  const taxAudit = String(await setting(db, c, 'it.tax_audit')) === 'true';
  for (const m of months) {
    const mo = Number(m.slice(5)), y = Number(m.slice(0, 4));
    const inst: Record<number, string> = { 6: '15%', 9: '45%', 12: '75%', 3: '100%' };
    if (inst[mo]) add({ key: `ADVTAX|${m}`, date: `${m}-15`, area: 'Income tax', title: 'Advance tax', detail: `Pay at least ${inst[mo]} of the year’s tax (tax year ${fyOf(m)})` });
    if (mo === 3) {
      if (taxAudit) add({ key: `TAXAUDIT|${fyOf(m)}`, date: `${y}-09-30`, area: 'Income tax', title: 'Tax audit report', detail: `Tax year ${fyOf(m)}` });
      add({ key: `ITR|${fyOf(m)}`, date: audited ? `${y}-10-31` : `${y}-07-31`, area: 'Income tax', title: 'Income tax return', detail: `Tax year ${fyOf(m)}${audited ? ' (audited)' : ''}` });
    }
  }

  // Open GST notices.
  for (const n of (await db.query(`select id, form, ref_no, subject, status, to_char(due_on,'YYYY-MM-DD') due from gst_notice where company_id = $1 and status <> 'closed'`, [c])).rows)
    add({ key: `NOTICE|${n.id}`, date: n.due, area: 'Notice', title: `${n.form} ${n.status === 'order' ? 'appeal or payment' : 'reply'}`, detail: `${n.ref_no}: ${n.subject}`, go: 'NT01', auto: true, status: ['replied', 'hearing', 'appeal'].includes(n.status) ? 'done' : undefined, ref: ['replied', 'hearing', 'appeal'].includes(n.status) ? 'Replied' : null });

  for (const [mod, src] of calendarSources) if (await moduleOn(db, c, mod)) for (const x of await src(db, c, from, to)) add(x);

  const done = new Map((await db.query(`select key, to_char(done_on,'YYYY-MM-DD') d, ref from compliance_done where company_id = $1`, [c])).rows.map((x: any) => [x.key, x]));
  for (const x of items) {
    const d: any = done.get(x.key); if (d && !x.auto) { x.status = 'done'; x.done_on = d.d; x.ref = d.ref; }
    if (!x.status) x.status = x.date < on ? 'overdue' : x.date <= addDays(on, 7) ? 'due_soon' : 'upcoming';
    if (x.status === 'done' && x.done_on && x.done_on > x.date) x.status = 'done_late';
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || a.area.localeCompare(b.area) || a.title.localeCompare(b.title));
  const n = (s: string) => items.filter(x => x.status === s).length;
  return { on, from, to, items, counts: { overdue: n('overdue'), due_soon: n('due_soon'), upcoming: n('upcoming'), done: n('done') + n('done_late') } };
}

export function registerCompliance(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/compliance/calendar', h(async (req) => calendar(db, companyOf(req), req.query)));
  app.post('/api/compliance/done', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {}; const key = str(b.key, 120);
    if (!key || key.startsWith('NOTICE|') || /DEP\|/.test(key)) throw new Bad('This item is updated from its own screen');
    if (!/^[A-Z0-9]+\|/.test(key)) throw new Bad('Unknown item');
    if (!isDate(b.done_on) || b.done_on > today()) throw new Bad('Enter the date it was filed or paid (not in the future)');
    const ref = str(b.ref, 60) || null;
    await db.query(`insert into compliance_done (company_id, key, done_on, ref, done_by) values ($1,$2,$3,$4,$5) on conflict (company_id, key) do update set done_on = excluded.done_on, ref = excluded.ref, done_by = excluded.done_by`, [c, key, b.done_on, ref, req.user.id]);
    await audit(db, req, 'compliance_done', c, 'update', null, { key, done_on: b.done_on, ref });
    return { ok: true };
  }));
  app.delete('/api/compliance/done', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const key = str((req.query as any)?.key, 120);
    const r = await db.query(`delete from compliance_done where company_id = $1 and key = $2 returning to_char(done_on,'YYYY-MM-DD') d, ref`, [c, key]); if (!r.rowCount) throw new Bad('Not marked done', 404);
    await audit(db, req, 'compliance_done', c, 'delete', { key, ...r.rows[0] }, null);
    return { ok: true };
  }));
}
