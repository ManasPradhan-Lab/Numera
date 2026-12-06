// ACC-12 Recurring journals and deferrals. A recurring journal posts the same balanced entry on a day each month,
// quarter, half-year or year (for example depreciation, rent or salary provisions). A deferral spreads an amount paid or
// received in advance over a number of months: a prepaid expense from its asset ledger to the expense, or advance income
// from its liability ledger to the income; the last month takes the rounding. Entries are made on their own every hour,
// or on demand, as the person who set the schedule up, through the normal voucher rules.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, h } from './common.ts';
import { saveVoucher, voucherType, checkVoucher } from './vouchers.ts';
import { firstOn, addMonths } from './recurring.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const STEP: Record<string, number> = { monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 };
const r2 = (n: number) => Math.round(n * 100) / 100;
const dmy = (d: string) => d.split('-').reverse().join('-');

/** The entry for run number k (0-based) of a schedule. */
export function entryFor(r: any, k: number) {
  const t = r.template;
  if (r.kind === 'recurring') return { type: t.type || 'journal', lines: t.lines.map((l: any) => ({ ledger_id: l.ledger_id, dr: l.dr || undefined, cr: l.cr || undefined })), narration: t.narration };
  const n = r.total_runs, each = r2(Math.floor(t.total * 100 / n) / 100), amt = k === n - 1 ? r2(t.total - each * (n - 1)) : each;
  const lines = t.side === 'expense' ? [{ ledger_id: t.pl_ledger_id, dr: amt }, { ledger_id: t.bs_ledger_id, cr: amt }] : [{ ledger_id: t.bs_ledger_id, dr: amt }, { ledger_id: t.pl_ledger_id, cr: amt }];
  return { type: 'journal', lines, narration: `${t.narration ? t.narration + ' · ' : ''}${t.side === 'expense' ? 'Prepaid expense' : 'Income received in advance'}: part ${k + 1} of ${n}` };
}

async function runOne(db: pg.Pool, r: any, upto: string, user: any) {
  const made: any[] = []; let next = r.next_date; let done = r.runs_done; let guard = 0;
  const t = await voucherType(db, r.company_id, r.kind === 'recurring' ? (r.template.type || 'journal') : 'journal');
  while (next && next <= upto && (!r.end_date || next <= r.end_date) && (!r.total_runs || done < r.total_runs) && guard++ < 36) {
    const e = entryFor(r, done);
    const body = { ...e, date: next, narration: [e.narration, `${r.kind === 'recurring' ? 'Recurring' : 'Deferral'}: ${r.name} (${dmy(next)})`].filter(Boolean).join(' · ') };
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const v = await saveVoucher(cl, { user, body }, r.company_id, t, body, null);
      await cl.query('insert into recurring_journal_run (journal_id, for_date, voucher_id) values ($1,$2,$3)', [r.id, next, v.id]);
      await cl.query('commit');
      made.push({ schedule: r.name, date: next, number: v.number }); done++;
    } catch (err: any) {
      await cl.query('rollback').catch(() => {});
      await db.query('insert into recurring_journal_run (journal_id, for_date, error) values ($1,$2,$3)', [r.id, next, String(err.message).slice(0, 300)]);
      made.push({ schedule: r.name, date: next, error: err.message }); cl.release(); break;
    }
    cl.release();
    next = addMonths(next, STEP[r.frequency]);
    const ended = (r.end_date && next > r.end_date) || (r.total_runs && done >= r.total_runs);
    await db.query(`update recurring_journal set next_date = $2, runs_done = $3, status = case when $4 then 'ended' else status end where id = $1`, [r.id, ended ? null : next, done, !!ended]);
    if (ended) break;
  }
  return made;
}

const SEL = `select r.*, to_char(r.next_date,'YYYY-MM-DD') next_date, to_char(r.end_date,'YYYY-MM-DD') end_date, to_char(r.start_date,'YYYY-MM-DD') start_date`;

export async function runAllJournals(db: pg.Pool, upto = today()) {
  const rs = (await db.query(`${SEL}, u.id uid, u.email, u.name uname, u.tenant_id,
      (select ro.code from user_company uc join role ro on ro.id = uc.role_id where uc.user_id = u.id and uc.company_id = r.company_id) role
    from recurring_journal r join app_user u on u.id = r.created_by where r.status = 'active' and r.next_date <= $1 and u.status = 'active'`, [upto])).rows;
  const out: any[] = [];
  for (const r of rs) out.push(...await runOne(db, r, upto, { id: r.uid, email: r.email, name: r.uname, tenant_id: r.tenant_id, company_id: r.company_id, role: r.role }));
  return out;
}

export function registerRecurJournals(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  app.get('/api/recurring-journals', h(async (req) => {
    const rows = (await db.query(`${SEL}, (select json_agg(x order by x.run_at desc) from (select to_char(rr.for_date,'YYYY-MM-DD') for_date, rr.error, rr.run_at, v.number, v.id voucher_id
        from recurring_journal_run rr left join voucher v on v.id = rr.voucher_id where rr.journal_id = r.id order by rr.run_at desc limit 12) x) runs
      from recurring_journal r where r.company_id = $1 order by r.status, r.next_date nulls last, r.name`, [companyOf(req)])).rows;
    const names = new Map((await db.query('select id, name from ledger where company_id = $1', [companyOf(req)])).rows.map((l: any) => [l.id, l.name]));
    return rows.map((r: any) => ({ ...r, created_by: undefined, ledgers: (entryFor(r, Math.min(r.runs_done, (r.total_runs || 1) - 1)).lines as any[]).map(l => ({ name: names.get(l.ledger_id), dr: l.dr || 0, cr: l.cr || 0 })) }));
  }));

  app.post('/api/recurring-journals', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 100); if (!name) throw new Bad('Give the schedule a name');
    const kind = b.kind === 'deferral' ? 'deferral' : 'recurring';
    const frequency = kind === 'deferral' ? 'monthly' : b.frequency; if (!STEP[frequency]) throw new Bad('Choose how often: monthly, quarterly, half-yearly or yearly');
    const day = Number(b.day); if (!(Number.isInteger(day) && day >= 1 && day <= 28)) throw new Bad('Day of the month must be 1 to 28');
    if (!isDate(b.start_date)) throw new Bad('Enter the start date');
    if (b.end_date && (!isDate(b.end_date) || b.end_date < b.start_date)) throw new Bad('End date must be after the start date');
    let template: any, total_runs: number | null = null;
    if (kind === 'recurring') {
      const lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l?.ledger_id && (Number(l.dr) || Number(l.cr))).map((l: any) => ({ ledger_id: String(l.ledger_id), dr: r2(Number(l.dr) || 0), cr: r2(Number(l.cr) || 0) }));
      template = { type: ['journal', 'payment', 'receipt'].includes(b.type) ? b.type : 'journal', lines, narration: str(b.narration, 300) || undefined };
      total_runs = b.total_runs ? Math.max(1, Math.min(120, Math.round(+b.total_runs))) : null;
    } else {
      const total = r2(Number(b.total)); if (!(total > 0)) throw new Bad('Enter the amount to spread');
      const months = Math.round(Number(b.months)); if (!(months >= 2 && months <= 120)) throw new Bad('Spread over 2 to 120 months');
      if (!b.pl_ledger_id || !b.bs_ledger_id) throw new Bad('Choose both ledgers: where it waits (prepaid or advance) and where it goes (expense or income)');
      const L = (await db.query(`select l.id, g.nature from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.id = any($2)`, [c, [b.pl_ledger_id, b.bs_ledger_id]])).rows;
      const pl = L.find((x: any) => x.id === b.pl_ledger_id), bs = L.find((x: any) => x.id === b.bs_ledger_id);
      if (!pl || !bs) throw new Bad('Choose ledgers of this company');
      const side = b.side === 'revenue' ? 'revenue' : 'expense';
      if (pl.nature !== (side === 'expense' ? 'E' : 'I')) throw new Bad(side === 'expense' ? 'The expense ledger must be an expense' : 'The income ledger must be an income');
      if (bs.nature !== (side === 'expense' ? 'A' : 'L')) throw new Bad(side === 'expense' ? 'Prepaid expenses wait in an asset ledger (e.g. Prepaid Expenses under Current Assets)' : 'Income received in advance waits in a liability ledger (e.g. Income Received in Advance under Current Liabilities)');
      template = { side, total, pl_ledger_id: pl.id, bs_ledger_id: bs.id, narration: str(b.narration, 300) || undefined }; total_runs = months;
    }
    const first = firstOn(b.start_date, day);
    const probe = entryFor({ kind, template, total_runs }, 0);
    await checkVoucher(db, c, probe.type, { ...probe, date: first }, true);   // the same checks as the voucher itself
    const r = (await db.query(`insert into recurring_journal (company_id, name, kind, template, frequency, day, start_date, end_date, next_date, total_runs, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [c, name, kind, JSON.stringify(template), frequency, day, b.start_date, b.end_date || null, first, total_runs, req.user.id])).rows[0];
    await audit(db, req, 'recurring_journal', r.id, 'insert', null, { name, kind, frequency, day, first, total_runs });
    return { id: r.id, next_date: first };
  }));

  app.post('/api/recurring-journals/:id/status', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const st = req.body?.status;
    if (!['active', 'paused', 'ended'].includes(st)) throw new Bad('Status is active, paused or ended');
    const r = (await db.query(`update recurring_journal set status = $3 where id = $1 and company_id = $2 and status <> 'ended' returning id`, [req.params.id, c, st])).rows[0];
    if (!r) throw new Bad('No such schedule, or it has ended', 404);
    await audit(db, req, 'recurring_journal', r.id, 'update', null, { status: st });
    return { ok: true };
  }));

  app.post('/api/recurring-journals/run', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const upto = isDate(req.body?.upto) ? req.body.upto : today();
    const rs = (await db.query(`${SEL} from recurring_journal r where r.company_id = $1 and r.status = 'active' and r.next_date <= $2 order by r.next_date`, [c, upto])).rows;
    const out: any[] = []; for (const r of rs) out.push(...await runOne(db, r, upto, req.user));
    return { upto, made: out.filter(x => !x.error), failed: out.filter(x => x.error) };
  }));

  if (opts.scheduler) {
    const tick = () => runAllJournals(db).then(x => x.length && app.log.info({ journals: x }, 'recurring journals posted')).catch(e => app.log.error(e));
    setTimeout(tick, 8000).unref(); setInterval(tick, 3600_000).unref();
  }
}
