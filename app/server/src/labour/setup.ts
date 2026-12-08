// LBR-01 establishments, settings and applicability; LBR-02 employee labour details; LBR-03 minimum wages and the pay check.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from '../routes/common.ts';
import { applicability, minWageOn, wagesTest, isDate, isMonth, SKILLS, r2 } from './core.ts';
import { type LabDb, dateOrNull, textOrNull, money, LAB_DEFAULTS } from './common.ts';

const KINDS = ['factory', 'shop', 'office', 'warehouse', 'site', 'other'];
const CATS = ['worker', 'employee', 'supervisor', 'manager'];

/** Headcount and duties for the company and each establishment, on a date. */
export async function duties(db: pg.Pool, L: LabDb, c: string, on: string) {
  const people = await L.people(c, on, on);
  const ests = (await db.query(`select id, name, kind, industrial from lab_establishment where company_id = $1 and active order by name`, [c])).rows;
  const cw = (await db.query(`select w.contractor_id, k.establishment_id, count(*)::int n from lab_contract_worker w join lab_contractor k on k.id = w.contractor_id
    where w.company_id = $1 and w.from_date <= $2 and (w.to_date is null or w.to_date >= $2) and k.active group by 1, 2`, [c, on])).rows;
  const count = (est: string | null) => {
    const ps = people.filter((p: any) => est == null || p.establishment_id === est); const ks = cw.filter((k: any) => est == null || k.establishment_id === est);
    const e = ests.find((x: any) => x.id === est);
    return { employees: ps.length, workers: ps.filter((p: any) => ['worker', 'employee'].includes(p.category)).length, women: ps.filter((p: any) => p.gender === 'female').length,
      contract: ks.reduce((a: number, k: any) => a + k.n, 0), maxContract: Math.max(0, ...ks.map((k: any) => k.n)),
      factory: est == null ? ests.some((x: any) => x.kind === 'factory') : e?.kind === 'factory', industrial: est == null ? ests.some((x: any) => x.industrial || x.kind === 'factory') : !!(e?.industrial || e?.kind === 'factory') };
  };
  const all = count(null);
  return { on, company: { ...all, duties: applicability(all) }, establishments: ests.map((e: any) => { const n = count(e.id); return { id: e.id, name: e.name, ...n, duties: applicability(n) }; }) };
}

/** Pay of each employee against the minimum wage of their state, zone and skill, from posted payslips of a month. */
export async function minWageCheck(db: pg.Pool, L: LabDb, c: string, month: string) {
  const on = month + '-01'; const end = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10);
  const people = await L.people(c, on, end); const slips = await L.slips(c, [month]); const mw = await L.minWages(c);
  return people.map((p: any) => {
    const s = slips.find((x: any) => x.employee_id === p.id); const m = minWageOn(mw, p.state_code, p.zone, p.skill, end);
    const w = s ? wagesTest(s.lines) : null; const pay = w ? w.total : null;   // full-month rate, before loss of pay
    const status = !m ? 'no_rate' : !s ? 'no_slip' : pay! + 0.005 >= m.total ? 'ok' : 'below';
    return { employee_id: p.id, code: p.code, name: p.name, state_code: p.state_code, zone: p.zone, skill: p.skill, establishment: p.establishment, min_wage: m?.total ?? null, from_date: m?.from_date ?? null,
      pay, short: m && pay != null ? r2(Math.max(0, m.total - pay)) : null, status };
  });
}

export function registerLabourSetup(app: FastifyInstance, db: pg.Pool, L: LabDb) {
  // ---- settings ----
  app.get('/api/labour/settings', h(async (req) => ({ settings: await L.settings(companyOf(req)), defaults: LAB_DEFAULTS })));
  app.put('/api/labour/settings', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const cur = await L.settings(c); const x: any = {};
    const n = (k: string, lo: number, hi: number, what: string) => { if (b[k] === undefined || b[k] === '') return; const v = Number(b[k]); if (!Number.isFinite(v) || v < lo || v > hi) throw new Bad(`${what} must be between ${lo} and ${hi}`); x[k] = v; };
    n('bonus_pct', 8.33, 20, 'Bonus %'); n('ot_cap_quarter', 0, 500, 'Overtime hours a quarter'); n('medical_bonus', 0, 100000, 'Medical bonus'); n('creche_allowance', 0, 100000, 'Creche allowance');
    for (const k of ['creche_provided', 'grievance_committee', 'works_committee', 'standing_orders', 'safety_committee', 'canteen']) if (b[k] !== undefined) x[k] = !!b[k];
    const data = { ...cur, ...x };
    await db.query(`insert into lab_settings (company_id, data) values ($1,$2) on conflict (company_id) do update set data = excluded.data, updated_at = now()`, [c, data]);
    await audit(db, req, 'lab_settings', c, 'update', cur, data); return { ok: true, settings: data };
  }));

  // ---- establishments ----
  app.get('/api/labour/establishments', h(async (req) => (await db.query(`select s.id, s.name, s.kind, s.branch_id, b.name branch, s.state_code, st.name state, s.zone, s.address, s.se_reg_no, to_char(s.se_valid_to,'YYYY-MM-DD') se_valid_to,
      s.osh_reg_no, s.factory_licence, to_char(s.factory_valid_to,'YYYY-MM-DD') factory_valid_to, s.lin, s.industrial, s.active,
      (select count(*)::int from lab_profile p join employee e on e.id = p.employee_id where p.establishment_id = s.id and (e.dol is null or e.dol >= current_date)) people
    from lab_establishment s left join branch b on b.id = s.branch_id left join state st on st.code = s.state_code where s.company_id = $1 order by s.active desc, s.name`, [companyOf(req)])).rows));
  const cleanEst = async (c: string, b: any) => {
    const name = str(b.name, 120); if (!name) throw new Bad('Give the establishment a name');
    const kind = KINDS.includes(b.kind) ? b.kind : 'office';
    const state = str(b.state_code, 2); if (!(await db.query(`select 1 from state where code = $1`, [state])).rowCount) throw new Bad('Choose the state');
    let branch: string | null = null; if (b.branch_id) { const r = (await db.query(`select id from branch where id = $1 and company_id = $2`, [b.branch_id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!r) throw new Bad('No branch like that'); branch = r.id; }
    return { name, kind, branch, state, zone: str(b.zone, 20) || 'A', address: textOrNull(b.address, 400), se: textOrNull(b.se_reg_no, 60), seTo: dateOrNull(b.se_valid_to, 'S&E valid to'), osh: textOrNull(b.osh_reg_no, 60),
      fl: textOrNull(b.factory_licence, 60), flTo: dateOrNull(b.factory_valid_to, 'Factory licence valid to'), lin: textOrNull(b.lin, 30), industrial: !!b.industrial || kind === 'factory', active: b.active !== false };
  };
  const estVals = (x: any) => [x.name, x.kind, x.branch, x.state, x.zone, x.address, x.se, x.seTo, x.osh, x.fl, x.flTo, x.lin, x.industrial, x.active];
  app.post('/api/labour/establishments', h(async (req, reply) => {
    mustEdit(req); const c = companyOf(req); const x = await cleanEst(c, req.body || {});
    try { const r = (await db.query(`insert into lab_establishment (company_id, name, kind, branch_id, state_code, zone, address, se_reg_no, se_valid_to, osh_reg_no, factory_licence, factory_valid_to, lin, industrial, active)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`, [c, ...estVals(x)])).rows[0];
      await audit(db, req, 'lab_establishment', r.id, 'insert', null, x); return { id: r.id }; }
    catch (e: any) { if (e.code === '23505') return reply.code(409).send({ error: 'There is already an establishment with that name' }); throw e; }
  }));
  app.put('/api/labour/establishments/:id', h(async (req, reply) => {
    mustEdit(req); const c = companyOf(req); const id = await L.est(c, req.params.id); const x = await cleanEst(c, req.body || {});
    try { await db.query(`update lab_establishment set name=$2, kind=$3, branch_id=$4, state_code=$5, zone=$6, address=$7, se_reg_no=$8, se_valid_to=$9, osh_reg_no=$10, factory_licence=$11, factory_valid_to=$12, lin=$13, industrial=$14, active=$15 where id = $1`, [id, ...estVals(x)]); }
    catch (e: any) { if (e.code === '23505') return reply.code(409).send({ error: 'There is already an establishment with that name' }); throw e; }
    await audit(db, req, 'lab_establishment', id!, 'update', null, x); return { ok: true };
  }));
  app.post('/api/labour/establishments/from-branches', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const r = await db.query(`insert into lab_establishment (company_id, name, kind, branch_id, state_code) select b.company_id, b.name, 'office', b.id, coalesce(b.state_code, co.state_code) from branch b join company co on co.id = b.company_id
      where b.company_id = $1 and not exists (select 1 from lab_establishment s where s.company_id = $1 and (s.branch_id = b.id or s.name = b.name))`, [c]);
    // People of each branch go to its establishment when they have none yet.
    await db.query(`insert into lab_profile (employee_id, company_id, establishment_id) select e.id, e.company_id, s.id from employee e join lab_establishment s on s.branch_id = e.branch_id and s.company_id = e.company_id
      where e.company_id = $1 on conflict (employee_id) do update set establishment_id = coalesce(lab_profile.establishment_id, excluded.establishment_id)`, [c]);
    // People with no branch go to the head office's establishment.
    await db.query(`insert into lab_profile (employee_id, company_id, establishment_id) select e.id, e.company_id, s.id from employee e join branch b on b.company_id = e.company_id and b.is_head_office
        join lab_establishment s on s.branch_id = b.id where e.company_id = $1 and e.branch_id is null
      on conflict (employee_id) do update set establishment_id = coalesce(lab_profile.establishment_id, excluded.establishment_id)`, [c]);
    return { added: r.rowCount };
  }));
  app.get('/api/labour/applicability', h(async (req) => duties(db, L, companyOf(req), isDate(req.query?.on) ? req.query.on : todayIst())));

  // ---- employee labour details ----
  app.get('/api/labour/people', h(async (req) => { const c = companyOf(req); const on = todayIst();
    return (await L.people(c, req.query?.all ? '1900-01-01' : on, req.query?.all ? '2999-12-31' : '2999-12-31', req.query?.establishment_id || null)); }));
  app.put('/api/labour/people/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const e = await L.emp(c, req.params.id); const b: any = req.body || {};
    const est = await L.est(c, b.establishment_id); const category = CATS.includes(b.category) ? b.category : 'employee'; const skill = SKILLS[b.skill] ? b.skill : 'skilled';
    const children = Math.round(Number(b.children ?? 0)); if (!Number.isFinite(children) || children < 0 || children > 20) throw new Bad('Children must be a number from 0');
    if (b.night_consent && e.gender !== 'female') throw new Bad('Night-shift consent is recorded for women employees only');
    const v = [e.id, c, est, category, skill, textOrNull(b.relative, 120), textOrNull(b.address, 400), dateOrNull(b.appointment_on, 'Appointment letter date'), !!b.night_consent, children, textOrNull(b.nominee, 120)];
    await db.query(`insert into lab_profile (employee_id, company_id, establishment_id, category, skill, relative, address, appointment_on, night_consent, children, nominee) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      on conflict (employee_id) do update set establishment_id=$3, category=$4, skill=$5, relative=$6, address=$7, appointment_on=$8, night_consent=$9, children=$10, nominee=$11, updated_at = now()`, v);
    await audit(db, req, 'lab_profile', e.id, 'update', null, { establishment_id: est, category, skill }); return { ok: true };
  }));
  /** Fill appointment letter dates from HR letters already issued (appointment or offer). */
  app.post('/api/labour/people/from-letters', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const r = await db.query(`insert into lab_profile (employee_id, company_id, appointment_on) select l.employee_id, l.company_id, min(l.issued_on) from hr_letter l where l.company_id = $1 and l.kind in ('appointment','offer') group by 1, 2
      on conflict (employee_id) do update set appointment_on = excluded.appointment_on where lab_profile.appointment_on is null`, [c]);
    return { updated: r.rowCount };
  }));

  // ---- minimum wages ----
  app.get('/api/labour/min-wages', h(async (req) => L.minWages(companyOf(req))));
  const cleanMw = async (b: any) => {
    const state = str(b.state_code, 2); if (!(await db.query(`select 1 from state where code = $1`, [state])).rowCount) throw new Bad('Choose the state');
    if (!SKILLS[b.skill]) throw new Bad('Choose the skill category'); const from = dateOrNull(b.from_date, 'From'); if (!from) throw new Bad('Give the date the rate applies from');
    const basic = money(b.basic, 'Basic'); if (!basic) throw new Bad('Give the minimum wage a month');
    return [state, str(b.zone, 20) || 'A', b.skill, from, basic, money(b.vda, 'VDA'), textOrNull(b.source, 200)];
  };
  app.post('/api/labour/min-wages', h(async (req, reply) => {
    mustEdit(req); const c = companyOf(req); const v = await cleanMw(req.body || {});
    try { const r = (await db.query(`insert into lab_min_wage (company_id, state_code, zone, skill, from_date, basic, vda, source) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [c, ...v])).rows[0]; return { id: r.id }; }
    catch (e: any) { if (e.code === '23505') return reply.code(409).send({ error: 'There is already a rate for that state, zone, skill and date' }); throw e; }
  }));
  app.put('/api/labour/min-wages/:id', h(async (req, reply) => {
    mustEdit(req); const c = companyOf(req); const v = await cleanMw(req.body || {});
    try { const r = await db.query(`update lab_min_wage set state_code=$3, zone=$4, skill=$5, from_date=$6, basic=$7, vda=$8, source=$9 where id = $1 and company_id = $2`, [req.params.id, c, ...v]).catch(e => { if (e.code === '22P02') return { rowCount: 0 }; throw e; });
      if (!r.rowCount) throw new Bad('No rate like that', 404); return { ok: true }; }
    catch (e: any) { if (e.code === '23505') return reply.code(409).send({ error: 'There is already a rate for that state, zone, skill and date' }); throw e; }
  }));
  app.delete('/api/labour/min-wages/:id', h(async (req) => { mustEdit(req); await db.query(`delete from lab_min_wage where id = $1 and company_id = $2`, [req.params.id, companyOf(req)]).catch(() => null); return { ok: true }; }));
  /** Paste rows: state, zone, skill, from, basic, vda, source. All or nothing. */
  app.post('/api/labour/min-wages/import', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const rows = Array.isArray(req.body?.rows) ? req.body.rows : []; if (!rows.length) throw new Bad('Nothing to import');
    const vals: any[][] = []; for (const [i, r] of rows.entries()) { try { vals.push(await cleanMw(r)); } catch (e: any) { throw new Bad(`Row ${i + 1}: ${e.message}`); } }
    const cl = await db.connect();
    try { await cl.query('begin'); for (const v of vals) await cl.query(`insert into lab_min_wage (company_id, state_code, zone, skill, from_date, basic, vda, source) values ($1,$2,$3,$4,$5,$6,$7,$8)
        on conflict (company_id, state_code, zone, skill, from_date) do update set basic = excluded.basic, vda = excluded.vda, source = excluded.source`, [c, ...v]); await cl.query('commit'); }
    catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    return { imported: vals.length };
  }));
  app.get('/api/labour/min-wages/check', h(async (req) => {
    const m = isMonth(req.query?.month) ? req.query.month : todayIst().slice(0, 7); return { month: m, rows: await minWageCheck(db, L, companyOf(req), m) };
  }));
}
