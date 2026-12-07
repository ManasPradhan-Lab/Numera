// SAL-05 Recurring invoices: a sales invoice template raised on a schedule. Runs on its own every hour, and on demand ("Raise Due Now").
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, h } from './common.ts';
import { computeInvoice, raiseInvoice } from './invoices.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const STEP: Record<string, number> = { monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 };

/** The schedule date on or after `from` for the given day of month. */
export function firstOn(from: string, day: number) {
  const [y, m, d] = from.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + (d > day ? 1 : 0), day));
  return t.toISOString().slice(0, 10);
}
export const addMonths = (date: string, n: number) => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, d)).toISOString().slice(0, 10); };

/** Raise every due invoice of one schedule up to `upto`. Stops at the first failure so it is tried again next run. */
async function runOne(db: pg.Pool, r: any, upto: string, user: any) {
  const made: any[] = []; let next = r.next_date; let n = 0;
  while (next && next <= upto && (!r.end_date || next <= r.end_date) && n++ < 24) {
    const req = { user, body: { ...r.template, kind: 'sales', date: next, party_id: r.party_ledger_id,
      narration: [r.template.narration, `Recurring: ${r.name} (${next.split('-').reverse().join('-')})`].filter(Boolean).join(' · ') } };
    try {
      const v = await raiseInvoice!(req);
      await db.query('insert into recurring_run (recurring_id, for_date, voucher_id) values ($1,$2,$3)', [r.id, next, v.id]);
      made.push({ schedule: r.name, date: next, number: v.number, total: v.total });
    } catch (e: any) {
      await db.query('insert into recurring_run (recurring_id, for_date, error) values ($1,$2,$3)', [r.id, next, String(e.message).slice(0, 300)]);
      made.push({ schedule: r.name, date: next, error: e.message }); break;
    }
    next = addMonths(next, STEP[r.frequency]);
    await db.query(`update recurring_invoice set next_date = $2, status = case when end_date is not null and $2::date > end_date then 'ended' else status end where id = $1`, [r.id, next]);
  }
  return made;
}

/** Everything due in every company, as the person who set each schedule up. */
export async function runAllDue(db: pg.Pool, upto = today()) {
  const rs = (await db.query(`select r.*, to_char(r.next_date,'YYYY-MM-DD') next_date, to_char(r.end_date,'YYYY-MM-DD') end_date, u.id uid, u.email, u.name uname, u.tenant_id,
      (select ro.code from user_company uc join role ro on ro.id = uc.role_id where uc.user_id = u.id and uc.company_id = r.company_id) role
    from recurring_invoice r join app_user u on u.id = r.created_by where r.status = 'active' and r.next_date <= $1 and u.status = 'active'`, [upto])).rows;
  const out: any[] = [];
  for (const r of rs) out.push(...await runOne(db, r, upto, { id: r.uid, email: r.email, name: r.uname, tenant_id: r.tenant_id, company_id: r.company_id, role: r.role }));
  return out;
}

export function registerRecurring(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  const load = async (c: string) => (await db.query(`select r.id, r.name, r.frequency, r.day, to_char(r.start_date,'YYYY-MM-DD') start_date, to_char(r.end_date,'YYYY-MM-DD') end_date,
      to_char(r.next_date,'YYYY-MM-DD') next_date, r.status, r.template, p.name party, r.party_ledger_id party_id,
      (select json_agg(x order by x.run_at desc) from (select to_char(rr.for_date,'YYYY-MM-DD') for_date, rr.error, rr.run_at, v.number, v.id voucher_id, (v.doc #>> '{totals,total}')::float total
        from recurring_run rr left join voucher v on v.id = rr.voucher_id where rr.recurring_id = r.id order by rr.run_at desc limit 12) x) runs
    from recurring_invoice r join ledger p on p.id = r.party_ledger_id where r.company_id = $1 order by r.status, r.next_date nulls last, r.name`, [c])).rows;
  app.get('/api/recurring', h(async (req) => load(companyOf(req))));

  app.post('/api/recurring', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 100); if (!name) throw new Bad('Give the schedule a name');
    if (!STEP[b.frequency]) throw new Bad('Choose how often: monthly, quarterly, half-yearly or yearly');
    const day = Number(b.day); if (!(Number.isInteger(day) && day >= 1 && day <= 28)) throw new Bad('Day of the month must be 1 to 28');
    if (!isDate(b.start_date)) throw new Bad('Enter the start date');
    if (b.end_date && (!isDate(b.end_date) || b.end_date < b.start_date)) throw new Bad('End date must be after the start date');
    const t = b.template || {};
    const template = { lines: Array.isArray(t.lines) ? t.lines : [], charges: Array.isArray(t.charges) ? t.charges : [], place_of_supply: t.place_of_supply || undefined,
      narration: str(t.narration, 500) || undefined, ref_no: str(t.ref_no, 40) || undefined, terms: str(t.terms, 500) || undefined };
    const first = firstOn(b.start_date, day);
    await computeInvoice(db, c, 'sales', { ...template, party_id: b.party_id, date: first }); // the same checks as the invoice itself
    const r = (await db.query(`insert into recurring_invoice (company_id, name, party_ledger_id, template, frequency, day, start_date, end_date, next_date, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, name, b.party_id, JSON.stringify(template), b.frequency, day, b.start_date, b.end_date || null, first, req.user.id])).rows[0];
    await audit(db, req, 'recurring_invoice', r.id, 'insert', null, { name, frequency: b.frequency, day, first });
    // UX-20: the same customer may already be billed monthly through a retainer project.
    const dup = (await db.query(`select name from project where company_id = $1 and customer_ledger_id = $2 and billing = 'retainer' and status <> 'closed' limit 1`, [c, b.party_id])).rows[0];
    return { id: r.id, next_date: first, warning: dup ? `This customer is also billed by the retainer project "${dup.name}": check you are not billing twice` : null };
  }));

  app.post('/api/recurring/:id/status', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const st = req.body?.status;
    if (!['active', 'paused', 'ended'].includes(st)) throw new Bad('Status is active, paused or ended');
    const r = (await db.query(`update recurring_invoice set status = $3 where id = $1 and company_id = $2 and status <> 'ended' returning id`, [req.params.id, c, st])).rows[0];
    if (!r) throw new Bad('No such schedule, or it has ended', 404);
    await audit(db, req, 'recurring_invoice', r.id, 'update', null, { status: st });
    return { ok: true };
  }));

  /** Raise this company's due invoices now (up to today, or a date given). */
  app.post('/api/recurring/run', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const upto = isDate(req.body?.upto) ? req.body.upto : today();
    const rs = (await db.query(`select r.*, to_char(r.next_date,'YYYY-MM-DD') next_date, to_char(r.end_date,'YYYY-MM-DD') end_date from recurring_invoice r
      where r.company_id = $1 and r.status = 'active' and r.next_date <= $2 order by r.next_date`, [c, upto])).rows;
    const out: any[] = []; for (const r of rs) out.push(...await runOne(db, r, upto, req.user));
    return { upto, raised: out.filter(x => !x.error), failed: out.filter(x => x.error) };
  }));

  if (opts.scheduler) {
    const tick = () => runAllDue(db).then(x => x.length && app.log.info({ recurring: x }, 'recurring invoices raised')).catch(e => app.log.error(e));
    setTimeout(tick, 5000).unref(); setInterval(tick, 3600_000).unref();
  }
}
