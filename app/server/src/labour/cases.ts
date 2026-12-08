// LBR-05 contractors and contract workers (principal employer duties under the OSH Code), LBR-06 bonus, LBR-07 gratuity,
// LBR-08 maternity benefit, LBR-09 accidents and inspections.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst, PAN } from '../routes/common.ts';
import { gratuityOf } from '../routes/benefits.ts';
import { LAW, bonusFor, bonusDue, contractMonth, maternity, minWageOn, wagesTest, isFy, isMonth, fyMonths, addDays, SKILLS, r2, r0, monthEnd } from './core.ts';
import { type LabDb, dateOrNull, textOrNull, money } from './common.ts';

const GENDERS = ['male', 'female', 'other'];
const catchDup = (reply: any, msg: string) => (e: any) => { if (e.code === '23505') return reply.code(409).send({ error: msg }); throw e; };
const monthsBack = (m: string, n: number) => { const out: string[] = []; const d = new Date(m + '-01T00:00:00Z'); for (let i = 0; i < n; i++) { d.setUTCMonth(d.getUTCMonth() - 1); out.push(d.toISOString().slice(0, 7)); } return out; };

/** Contractors with headcount today and the state of the last months. */
export async function contractors(db: pg.Pool, c: string, today = todayIst()) {
  const ks = (await db.query(`select k.id, k.name, k.pan, k.ledger_id, l.name ledger, k.establishment_id, s.name establishment, k.work, k.max_workers, k.licence_no, to_char(k.licence_valid_to,'YYYY-MM-DD') licence_valid_to,
      k.pf_code, k.esic_code, to_char(k.start_on,'YYYY-MM-DD') start_on, to_char(k.end_on,'YYYY-MM-DD') end_on, k.active,
      (select count(*)::int from lab_contract_worker w where w.contractor_id = k.id and w.from_date <= $2 and (w.to_date is null or w.to_date >= $2)) workers
    from lab_contractor k left join ledger l on l.id = k.ledger_id left join lab_establishment s on s.id = k.establishment_id where k.company_id = $1 order by k.active desc, k.name`, [c, today])).rows;
  const ms = (await db.query(`select id, contractor_id, month, workers, mandays::float, wages_due::float, wages_paid::float, to_char(paid_on,'YYYY-MM-DD') paid_on, pf_ref, esi_ref, principal_paid::float, note
    from lab_contract_month where company_id = $1 order by month desc`, [c])).rows.map((m: any) => ({ ...m, ...contractMonth(m, today) }));
  return ks.map((k: any) => {
    const issues: string[] = []; const need = Math.max(k.workers, k.max_workers) >= LAW.clraLicence;
    if (need && !k.licence_no) issues.push(`licence needed (${Math.max(k.workers, k.max_workers)} workers, needed at ${LAW.clraLicence})`);
    if (k.licence_valid_to && k.licence_valid_to < today) issues.push('licence expired'); else if (k.licence_valid_to && k.licence_valid_to <= addDays(today, 90)) issues.push('licence ends within 90 days: apply to renew 90 to 30 days before');
    if (k.max_workers && k.workers > k.max_workers) issues.push(`more workers (${k.workers}) than the licence allows (${k.max_workers})`);
    const months = ms.filter((m: any) => m.contractor_id === k.id); for (const m of months.slice(0, 3)) for (const i of m.issues) issues.push(`${m.month}: ${i}`);
    return { ...k, licence_needed: need, months, issues };
  });
}

/** Bonus worked out for a year from posted payslips. */
export async function bonusRun(db: pg.Pool, L: LabDb, c: string, fy: string, pct: number) {
  const months = fyMonths(fy); const slips = await L.slips(c, months); const mw = await L.minWages(c);
  const people = await L.people(c, months[0] + '-01', monthEnd(months[11]));
  const lines = people.map((p: any) => {
    const ms = slips.filter((s: any) => s.employee_id === p.id).map((s: any) => {
      const rate = wagesTest(s.lines).wages; const earned = wagesTest(s.lines.map((l: any) => ({ ...l, full: l.amount }))).wages;
      return { rate, earned, days: s.paid_days, share: s.month_days ? s.paid_days / s.month_days : 0, minWage: minWageOn(mw, p.state_code, p.zone, p.skill, monthEnd(s.month))?.total ?? null };
    });
    const b = bonusFor(ms, pct); return { employee_id: p.id, code: p.code, name: p.name, months: ms.length, ...b, top_rate: Math.max(0, ...ms.map(m => m.rate)) };
  }).filter(l => l.months > 0);
  return { fy, pct, due: bonusDue(fy), lines, total: lines.reduce((a, l) => a + l.amount, 0), eligible: lines.filter(l => l.eligible).length };
}

export function registerLabourCases(app: FastifyInstance, db: pg.Pool, L: LabDb) {
  // ---- contractors ----
  app.get('/api/labour/contractors', h(async (req) => contractors(db, companyOf(req))));
  const cleanK = async (c: string, b: any) => {
    const name = str(b.name, 120); if (!name) throw new Bad('Give the contractor name'); const work = str(b.work, 200); if (!work) throw new Bad('Say what work the contractor does');
    const pan = str(b.pan, 10).toUpperCase() || null; if (pan && !PAN.test(pan)) throw new Bad('PAN is not valid');
    let ledger: string | null = null; if (b.ledger_id) { const r = (await db.query(`select id from ledger where id = $1 and company_id = $2`, [b.ledger_id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!r) throw new Bad('No ledger like that'); ledger = r.id; }
    const max = Math.round(Number(b.max_workers ?? 0)); if (!Number.isFinite(max) || max < 0) throw new Bad('Maximum workers must be a number');
    const start = dateOrNull(b.start_on, 'Start'), end = dateOrNull(b.end_on, 'End'); if (start && end && end < start) throw new Bad('The end is before the start');
    return [name, pan, ledger, await L.est(c, b.establishment_id), work, max, textOrNull(b.licence_no, 60), dateOrNull(b.licence_valid_to, 'Licence valid to'), textOrNull(b.pf_code, 40), textOrNull(b.esic_code, 40), start, end, b.active !== false];
  };
  app.post('/api/labour/contractors', h(async (req, reply) => {
    mustEdit(req); const c = companyOf(req); const v = await cleanK(c, req.body || {});
    return db.query(`insert into lab_contractor (company_id, name, pan, ledger_id, establishment_id, work, max_workers, licence_no, licence_valid_to, pf_code, esic_code, start_on, end_on, active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`, [c, ...v])
      .then(async r => { await audit(db, req, 'lab_contractor', r.rows[0].id, 'insert', null, { name: v[0] }); return { id: r.rows[0].id }; }, catchDup(reply, 'There is already a contractor with that name'));
  }));
  app.put('/api/labour/contractors/:id', h(async (req, reply) => {
    mustEdit(req); const c = companyOf(req); const id = await L.contractor(c, req.params.id); const v = await cleanK(c, req.body || {});
    return db.query(`update lab_contractor set name=$2, pan=$3, ledger_id=$4, establishment_id=$5, work=$6, max_workers=$7, licence_no=$8, licence_valid_to=$9, pf_code=$10, esic_code=$11, start_on=$12, end_on=$13, active=$14 where id = $1`, [id, ...v])
      .then(() => ({ ok: true }), catchDup(reply, 'There is already a contractor with that name'));
  }));
  app.get('/api/labour/contractors/:id/workers', h(async (req) => { const c = companyOf(req); const k = await L.contractor(c, req.params.id);
    return (await db.query(`select id, name, relative, gender, skill, uan, esic_no, monthly_wage::float, to_char(from_date,'YYYY-MM-DD') from_date, to_char(to_date,'YYYY-MM-DD') to_date from lab_contract_worker where contractor_id = $1 order by to_date nulls first, name`, [k])).rows; }));
  const cleanW = (b: any) => {
    const name = str(b.name, 120); if (!name) throw new Bad('Give the worker name'); const from = dateOrNull(b.from_date, 'From'); if (!from) throw new Bad('Give the date the worker started');
    const to = dateOrNull(b.to_date, 'To'); if (to && to < from) throw new Bad('The end is before the start');
    const uan = str(b.uan, 12) || null; if (uan && !/^\d{12}$/.test(uan)) throw new Bad('UAN has 12 digits'); const esic = str(b.esic_no, 17) || null; if (esic && !/^\d{10,17}$/.test(esic)) throw new Bad('ESIC number is 10 to 17 digits');
    return [name, textOrNull(b.relative, 120), GENDERS.includes(b.gender) ? b.gender : null, SKILLS[b.skill] ? b.skill : 'unskilled', uan, esic, money(b.monthly_wage, 'Wage'), from, to];
  };
  app.post('/api/labour/contractors/:id/workers', h(async (req) => { mustEdit(req); const c = companyOf(req); const k = await L.contractor(c, req.params.id); const v = cleanW(req.body || {});
    const r = (await db.query(`insert into lab_contract_worker (company_id, contractor_id, name, relative, gender, skill, uan, esic_no, monthly_wage, from_date, to_date) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`, [c, k, ...v])).rows[0]; return { id: r.id }; }));
  app.put('/api/labour/contract-workers/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = cleanW(req.body || {});
    const r = await db.query(`update lab_contract_worker set name=$3, relative=$4, gender=$5, skill=$6, uan=$7, esic_no=$8, monthly_wage=$9, from_date=$10, to_date=$11 where id = $1 and company_id = $2`, [req.params.id, c, ...v]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No worker like that', 404); return { ok: true }; }));
  app.put('/api/labour/contractors/:id/months/:month', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const k = await L.contractor(c, req.params.id); const m = req.params.month; if (!isMonth(m)) throw new Bad('Month like 2026-04'); const b: any = req.body || {};
    const workers = Math.round(Number(b.workers ?? 0)); if (!Number.isFinite(workers) || workers < 0) throw new Bad('Workers must be a number');
    const v = [k, m, workers, money(b.mandays, 'Man-days'), money(b.wages_due, 'Wages due'), money(b.wages_paid, 'Wages paid'), dateOrNull(b.paid_on, 'Paid on'), textOrNull(b.pf_ref, 60), textOrNull(b.esi_ref, 60), money(b.principal_paid, 'Paid by us'), textOrNull(b.note, 300)];
    if (+v[5]! > 0 && !v[6]) throw new Bad('Give the date the contractor paid the wages');
    await db.query(`insert into lab_contract_month (company_id, contractor_id, month, workers, mandays, wages_due, wages_paid, paid_on, pf_ref, esi_ref, principal_paid, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      on conflict (contractor_id, month) do update set workers=$4, mandays=$5, wages_due=$6, wages_paid=$7, paid_on=$8, pf_ref=$9, esi_ref=$10, principal_paid=$11, note=$12`, [c, ...v]);
    await audit(db, req, 'lab_contract_month', k!, 'update', null, { month: m, wages_due: v[4], wages_paid: v[5] });
    return contractMonth({ month: m, wages_due: +v[4]!, wages_paid: +v[5]!, paid_on: v[6] as any, pf_ref: v[7] as any, esi_ref: v[8] as any, principal_paid: +v[9]! }, todayIst());
  }));
  /** Fill a month from the contract workers register (workers in service, wages a month). */
  app.get('/api/labour/contractors/:id/months/:month/suggest', h(async (req) => { const c = companyOf(req); const k = await L.contractor(c, req.params.id); const m = req.params.month; if (!isMonth(m)) throw new Bad('Month like 2026-04');
    const r = (await db.query(`select count(*)::int workers, coalesce(sum(monthly_wage),0)::float wages from lab_contract_worker where contractor_id = $1 and from_date <= $3 and (to_date is null or to_date >= $2)`, [k, m + '-01', monthEnd(m)])).rows[0];
    return { workers: r.workers, wages_due: r.wages }; }));

  // ---- bonus ----
  app.get('/api/labour/bonus', h(async (req) => { const c = companyOf(req); const fy = isFy(req.query?.fy) ? req.query.fy : null; if (!fy) throw new Bad('Give the year like 2026-27');
    const saved = (await db.query(`select id, fy, pct::float pct, status, lines, total::float total, to_char(paid_on,'YYYY-MM-DD') paid_on from lab_bonus where company_id = $1 and fy = $2 and status <> 'cancelled'`, [c, fy])).rows[0];
    if (saved) return { ...saved, due: bonusDue(fy), saved: true, eligible: saved.lines.filter((l: any) => l.eligible).length };
    const S = await L.settings(c); const pct = Number(req.query?.pct) || S.bonus_pct; if (pct < LAW.bonusMin || pct > LAW.bonusMax) throw new Bad(`Bonus is ${LAW.bonusMin}% to ${LAW.bonusMax}%`);
    return { ...(await bonusRun(db, L, c, fy, pct)), saved: false, status: 'preview' }; }));
  app.post('/api/labour/bonus', h(async (req, reply) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; if (!isFy(b.fy)) throw new Bad('Give the year like 2026-27');
    const pct = Number(b.pct); if (!Number.isFinite(pct) || pct < LAW.bonusMin || pct > LAW.bonusMax) throw new Bad(`Bonus is ${LAW.bonusMin}% to ${LAW.bonusMax}%`);
    const run = await bonusRun(db, L, c, b.fy, pct); if (!run.lines.length) throw new Bad('No posted payroll in that year');
    return db.query(`insert into lab_bonus (company_id, fy, pct, lines, total, created_by) values ($1,$2,$3,$4,$5,$6) returning id`, [c, b.fy, pct, JSON.stringify(run.lines), run.total, req.user?.id ?? null])
      .then(async r => { await audit(db, req, 'lab_bonus', r.rows[0].id, 'insert', null, { fy: b.fy, pct, total: run.total }); return { id: r.rows[0].id, total: run.total }; }, catchDup(reply, 'Bonus for that year is already saved: cancel it to work it out again'));
  }));
  app.post('/api/labour/bonus/:id/:action', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const act = req.params.action; const b = (await db.query(`select id, status from lab_bonus where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!b) throw new Bad('No bonus like that', 404);
    const next: Record<string, [string[], string]> = { approve: [['draft'], 'approved'], paid: [['approved'], 'paid'], cancel: [['draft', 'approved'], 'cancelled'] };
    if (!next[act]) throw new Bad('Unknown action', 404); if (!next[act][0].includes(b.status)) throw new Bad(`A ${b.status} bonus cannot be ${act === 'paid' ? 'marked paid' : act + 'd'}`, 409);
    const paid = act === 'paid' ? (dateOrNull(req.body?.paid_on, 'Paid on') ?? todayIst()) : null;
    await db.query(`update lab_bonus set status = $2, paid_on = coalesce($3, paid_on) where id = $1`, [b.id, next[act][1], paid]); await audit(db, req, 'lab_bonus', b.id, act === 'paid' ? 'update' : act, { status: b.status }, { status: next[act][1] });
    return { ok: true, status: next[act][1] };
  }));

  // ---- gratuity ----
  app.get('/api/labour/gratuity', h(async (req) => { const c = companyOf(req); const on = todayIst(); const ps = await L.people(c, on, '2999-12-31');
    const rows = await Promise.all(ps.map(async (p: any) => ({ ...(await gratuityOf(db as any, p.id, on)), nominee: p.nominee, establishment: p.establishment })));
    const exits = (await db.query(`select e.code, e.name, to_char(x.last_day,'YYYY-MM-DD') last_day, x.status, to_char(v.date,'YYYY-MM-DD') paid_on,
        coalesce((select sum((l->>'amount')::numeric) from jsonb_array_elements(x.lines) l where l->>'code' = 'GRATUITY'),0)::float gratuity
      from exit_settlement x join employee e on e.id = x.employee_id left join voucher v on v.id = x.pay_voucher_id where x.company_id = $1 and x.status <> 'cancelled' order by x.last_day desc limit 50`, [c])).rows
      .map((x: any) => ({ ...x, due: addDays(x.last_day, 30), late: x.gratuity > 0 && (x.paid_on ? x.paid_on > addDays(x.last_day, 30) : on > addDays(x.last_day, 30)) }));
    return { on, rows, liability: r2(rows.reduce((a, r) => a + r.amount, 0)), eligible: rows.filter(r => r.eligible).length, exits };
  }));

  // ---- maternity ----
  const matList = async (c: string) => (await db.query(`select m.id, m.employee_id, e.code, e.name, m.kind, to_char(m.notice_on,'YYYY-MM-DD') notice_on, to_char(m.expected_on,'YYYY-MM-DD') expected_on, to_char(m.event_on,'YYYY-MM-DD') event_on,
      to_char(m.from_date,'YYYY-MM-DD') from_date, to_char(m.to_date,'YYYY-MM-DD') to_date, m.days_worked, m.daily_wage::float, m.benefit::float, m.medical_bonus::float, to_char(m.paid_on,'YYYY-MM-DD') paid_on, m.status, m.note
    from lab_maternity m join employee e on e.id = m.employee_id where m.company_id = $1 order by m.from_date desc`, [c])).rows.map((m: any) => ({ ...m, eligible: m.days_worked >= LAW.maternityDays }));
  app.get('/api/labour/maternity', h(async (req) => matList(companyOf(req))));
  /** Works out weeks, dates, days worked, average daily wage and the benefit from payroll. */
  const matWork = async (c: string, b: any) => {
    const e = await L.emp(c, b.employee_id); if (e.gender !== 'female' && !['adoption', 'commissioning'].includes(b.kind)) throw new Bad('Maternity benefit is for women employees');
    const kind = ['delivery', 'adoption', 'commissioning', 'miscarriage', 'tubectomy'].includes(b.kind) ? b.kind : 'delivery';
    const expected = dateOrNull(b.expected_on, 'Expected date'), event = dateOrNull(b.event_on, 'Date of the event'); const base = expected ?? event; if (!base) throw new Bad('Give the expected date (or the date of the event)');
    const children = (await db.query(`select coalesce(children,0) n from lab_profile where employee_id = $1`, [e.id])).rows[0]?.n ?? 0;
    const weeks = maternity(kind, children); const S = await L.settings(c);
    const from = dateOrNull(b.from_date, 'Leave from') ?? (kind === 'delivery' ? addDays(base, -7 * Math.min(LAW.maternityBefore, weeks)) : base);
    const to = dateOrNull(b.to_date, 'Leave to') ?? addDays(from, weeks * 7 - 1); if (to < from) throw new Bad('Leave ends before it starts');
    if (to > addDays(from, weeks * 7 - 1)) throw new Bad(`The leave is longer than ${weeks} weeks`);
    const back12 = monthsBack(base.slice(0, 7), 12), back3 = back12.slice(0, 3);
    const slips = await L.slips(c, back12, e.id); const worked = Math.round(slips.reduce((a: number, s: any) => a + s.paid_days, 0));
    const s3 = slips.filter((s: any) => back3.includes(s.month)); const pd = s3.reduce((a: number, s: any) => a + s.paid_days, 0);
    const daily = pd ? r2(s3.reduce((a: number, s: any) => a + s.gross, 0) / pd) : money(b.daily_wage, 'Daily wage');
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
    const med = ['delivery', 'miscarriage'].includes(kind) ? (b.medical_bonus === undefined || b.medical_bonus === '' ? S.medical_bonus : money(b.medical_bonus, 'Medical bonus')) : 0;
    return { e, kind, weeks, v: [e.id, kind, dateOrNull(b.notice_on, 'Notice date'), expected, event, from, to, worked, daily, worked >= LAW.maternityDays ? r0(daily * days) : 0, worked >= LAW.maternityDays ? med : 0, textOrNull(b.note, 300)] };
  };
  app.post('/api/labour/maternity/preview', h(async (req) => { const c = companyOf(req); const x = await matWork(c, req.body || {});
    const [, kind, , , , from_date, to_date, days_worked, daily_wage, benefit, medical_bonus] = x.v; return { kind, weeks: x.weeks, from_date, to_date, days_worked, daily_wage, benefit, medical_bonus, eligible: (days_worked as number) >= LAW.maternityDays }; }));
  app.post('/api/labour/maternity', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = await matWork(c, req.body || {});
    const r = (await db.query(`insert into lab_maternity (company_id, employee_id, kind, notice_on, expected_on, event_on, from_date, to_date, days_worked, daily_wage, benefit, medical_bonus, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`, [c, ...x.v])).rows[0];
    await audit(db, req, 'lab_maternity', r.id, 'insert', null, { employee: x.e.name, kind: x.kind }); return { id: r.id, benefit: x.v[9], weeks: x.weeks }; }));
  app.put('/api/labour/maternity/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const cur = (await db.query(`select id, status from lab_maternity where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!cur) throw new Bad('No case like that', 404);
    if (b.status && b.status !== cur.status) { if (!['open', 'paid', 'closed', 'cancelled'].includes(b.status)) throw new Bad('Unknown status');
      const paid = b.status === 'paid' ? (dateOrNull(b.paid_on, 'Paid on') ?? todayIst()) : null;
      await db.query(`update lab_maternity set status = $2, paid_on = coalesce($3, paid_on) where id = $1`, [cur.id, b.status, paid]); return { ok: true }; }
    if (cur.status !== 'open') throw new Bad('Only an open case can be changed', 409);
    const x = await matWork(c, b); await db.query(`update lab_maternity set employee_id=$2, kind=$3, notice_on=$4, expected_on=$5, event_on=$6, from_date=$7, to_date=$8, days_worked=$9, daily_wage=$10, benefit=$11, medical_bonus=$12, note=$13 where id = $1`, [cur.id, ...x.v]);
    return { ok: true }; }));

  // ---- accidents ----
  app.get('/api/labour/accidents', h(async (req) => (await db.query(`select a.id, a.establishment_id, s.name establishment, a.employee_id, a.person, a.person_kind, to_char(a.occurred_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') occurred_at,
      a.kind, a.place, a.what, a.days_lost, to_char(a.reported_on,'YYYY-MM-DD') reported_on, a.report_ref from lab_accident a left join lab_establishment s on s.id = a.establishment_id where a.company_id = $1 order by a.occurred_at desc`, [companyOf(req)])).rows));
  const cleanA = async (c: string, b: any) => {
    const at = str(b.occurred_at, 16); if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) throw new Bad('Give the date and time of the accident');
    let emp: string | null = null, person = str(b.person, 120); if (b.employee_id) { const e = await L.emp(c, b.employee_id); emp = e.id; person = person || e.name; }
    if (!person) throw new Bad('Who was hurt?'); const what = str(b.what, 1000); if (!what) throw new Bad('Say what happened');
    const days = Math.round(Number(b.days_lost ?? 0)); if (!Number.isFinite(days) || days < 0) throw new Bad('Days lost must be a number');
    return [await L.est(c, b.establishment_id), emp, person, ['employee', 'contract', 'visitor'].includes(b.person_kind) ? b.person_kind : 'employee', at + ':00+05:30',
      ['injury', 'fatal', 'dangerous_occurrence', 'occupational_disease'].includes(b.kind) ? b.kind : 'injury', textOrNull(b.place, 200), what, days, dateOrNull(b.reported_on, 'Reported on'), textOrNull(b.report_ref, 80)];
  };
  app.post('/api/labour/accidents', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = await cleanA(c, req.body || {});
    const r = (await db.query(`insert into lab_accident (company_id, establishment_id, employee_id, person, person_kind, occurred_at, kind, place, what, days_lost, reported_on, report_ref) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`, [c, ...v])).rows[0];
    await audit(db, req, 'lab_accident', r.id, 'insert', null, { person: v[2], kind: v[5] }); return { id: r.id }; }));
  app.put('/api/labour/accidents/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = await cleanA(c, req.body || {});
    const r = await db.query(`update lab_accident set establishment_id=$3, employee_id=$4, person=$5, person_kind=$6, occurred_at=$7, kind=$8, place=$9, what=$10, days_lost=$11, reported_on=$12, report_ref=$13 where id = $1 and company_id = $2`, [req.params.id, c, ...v]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No accident like that', 404); return { ok: true }; }));

  // ---- inspections and notices ----
  app.get('/api/labour/inspections', h(async (req) => { const today = todayIst(); return (await db.query(`select i.id, i.establishment_id, s.name establishment, i.kind, i.law, i.authority, to_char(i.received_on,'YYYY-MM-DD') received_on, to_char(i.reply_due,'YYYY-MM-DD') reply_due,
      to_char(i.replied_on,'YYYY-MM-DD') replied_on, i.penalty::float, i.status, i.what from lab_inspection i left join lab_establishment s on s.id = i.establishment_id where i.company_id = $1 order by i.status = 'closed', i.received_on desc`, [companyOf(req)])).rows
      .map((i: any) => ({ ...i, overdue: i.status === 'open' && !!i.reply_due && i.reply_due < today })); }));
  const cleanI = async (c: string, b: any) => {
    const law = str(b.law, 120); if (!law) throw new Bad('Which law (Code on Wages, OSH Code, Shops Act ...)?'); const what = str(b.what, 1000); if (!what) throw new Bad('Say what the inspection or notice is about');
    const rec = dateOrNull(b.received_on, 'Received on'); if (!rec) throw new Bad('Give the date of the visit or notice'); const due = dateOrNull(b.reply_due, 'Reply due'); if (due && due < rec) throw new Bad('The reply is due before it was received');
    const replied = dateOrNull(b.replied_on, 'Replied on'); const status = ['open', 'replied', 'closed'].includes(b.status) ? b.status : replied ? 'replied' : 'open';
    return [await L.est(c, b.establishment_id), ['inspection', 'notice', 'show_cause', 'claim', 'prosecution'].includes(b.kind) ? b.kind : 'inspection', law, textOrNull(b.authority, 120), rec, due, replied, money(b.penalty, 'Penalty'), status, what];
  };
  app.post('/api/labour/inspections', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = await cleanI(c, req.body || {});
    const r = (await db.query(`insert into lab_inspection (company_id, establishment_id, kind, law, authority, received_on, reply_due, replied_on, penalty, status, what) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`, [c, ...v])).rows[0];
    await audit(db, req, 'lab_inspection', r.id, 'insert', null, { law: v[2], kind: v[1] }); return { id: r.id }; }));
  app.put('/api/labour/inspections/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = await cleanI(c, req.body || {});
    const r = await db.query(`update lab_inspection set establishment_id=$3, kind=$4, law=$5, authority=$6, received_on=$7, reply_due=$8, replied_on=$9, penalty=$10, status=$11, what=$12 where id = $1 and company_id = $2`, [req.params.id, c, ...v]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No inspection like that', 404); return { ok: true }; }));
}
