// ESG-02 activity data (fuel, power, refrigerants, Scope 3 activity) with evidence, approval, CSV import and pulls from purchase
// bills and the fleet fuel log; ESG-04 water and waste; ESG-05 safety incidents; ESG-06 governance register and NGRBC policies.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { upload, type EsgDb } from './common.ts';
import { emissions, fyMonths, fyOf, isFy, isPeriod, r4 } from './core.ts';

const n = (v: any) => v === '' || v == null ? null : Number(v);
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const W_KINDS = ['withdrawal', 'discharge', 'recycled'], W_SRC = ['surface', 'ground', 'third_party', 'seawater', 'rain', 'other'], W_TREAT = ['none', 'primary', 'secondary', 'tertiary'];
const WASTE = ['plastic', 'e_waste', 'bio_medical', 'c_and_d', 'battery', 'radioactive', 'hazardous', 'non_hazardous'], ROUTES = ['recycled', 'reused', 'recovered', 'incinerated', 'landfilled', 'disposed', 'stored'];
const S_KINDS = ['lti', 'recordable', 'high_consequence', 'fatality', 'near_miss', 'first_aid'], PERSONS = ['employee', 'worker', 'contractor', 'visitor'];
const G_KINDS = ['complaint', 'fine', 'corruption', 'conflict', 'cyber', 'data_breach', 'green_credit', 'product_recall'];
const HOLDERS = ['communities', 'investors', 'shareholders', 'employees', 'workers', 'customers', 'value_chain', 'regulator', 'other'];
/** The months to list: a year ('2026-27') or one month. */
const months = (q: any) => isFy(q.fy) ? fyMonths(q.fy) : isPeriod(q.period) ? [q.period] : fyMonths(fyOf(todayIst()));

export function registerEsgData(app: FastifyInstance, db: pg.Pool, E: EsgDb) {
  // ---------- activity ----------
  app.get('/api/esg/activity', h(async (req) => { const c = companyOf(req); await E.ensure(c); const q: any = req.query || {};
    return (await db.query(`select a.id, a.site_id, s.name site, a.period, a.factor_id, f.code, f.name factor, f.category, f.scope, f.unit, a.quantity::float quantity, a.kg::float kg, a.gj::float gj, a.amount::float amount,
      a.source, a.note, a.status, a.evidence_name, a.evidence is not null has_evidence from esg_activity a join esg_factor f on f.id = a.factor_id left join esg_site s on s.id = a.site_id
      where a.company_id = $1 and a.period = any($2) and ($3::uuid is null or a.site_id = $3) and ($4::int is null or f.scope = $4) order by a.period desc, f.scope, f.name, s.name`, [c, months(q), q.site_id || null, n(q.scope)])).rows; }));
  const cleanA = async (c: string, b: any) => {
    const period = await E.open(c, b.period); const site = await E.site(c, b.site_id); const f = await E.factor(c, b.factor_id); if (!f.active) throw new Bad(`${f.name} is switched off`);
    const qty = Number(b.quantity); if (b.quantity === '' || b.quantity == null || !(qty >= 0)) throw new Bad(`Give the quantity in ${f.unit}`);
    const amt = n(b.amount); if (amt != null && !(amt >= 0)) throw new Bad('Amount cannot be below 0');
    const e = emissions(qty, f); return { period, site, f, qty, amt, e };
  };
  app.post('/api/esg/activity', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const x = await cleanA(c, b); const file = upload(b.evidence);
    const id = (await db.query(`insert into esg_activity (company_id, site_id, period, factor_id, quantity, kg, gj, amount, source, note, evidence, evidence_mime, evidence_name, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,'manual',$9,$10,$11,$12,$13) returning id`, [c, x.site, x.period, x.f.id, x.qty, x.e.kg, x.e.gj, x.amt, str(b.note, 500) || null, file?.data ?? null, file?.mime ?? null, file ? str(b.evidence_name, 120) || 'evidence' : null, req.user?.id])).rows[0].id;
    await audit(db, req, 'esg_activity', id, 'insert', null, { period: x.period, factor: x.f.code, qty: x.qty, kg: x.e.kg }); return { id, kg: x.e.kg, gj: x.e.gj }; }));
  const oneA = async (c: string, id: string) => { const a = (await db.query(`select id, period, status, quantity::float quantity, factor_id from esg_activity where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!a) throw new Bad('No entry like that', 404); return a; };
  app.put('/api/esg/activity/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const a = await oneA(c, req.params.id); await E.open(c, a.period); const b: any = req.body || {}; const x = await cleanA(c, b);
    const file = upload(b.evidence);
    await db.query(`update esg_activity set site_id=$3, period=$4, factor_id=$5, quantity=$6, kg=$7, gj=$8, amount=$9, note=$10, status='draft', approved_by=null ${file ? ', evidence=$11, evidence_mime=$12, evidence_name=$13' : ''} where id = $1 and company_id = $2`,
      file ? [a.id, c, x.site, x.period, x.f.id, x.qty, x.e.kg, x.e.gj, x.amt, str(b.note, 500) || null, file.data, file.mime, str(b.evidence_name, 120) || 'evidence'] : [a.id, c, x.site, x.period, x.f.id, x.qty, x.e.kg, x.e.gj, x.amt, str(b.note, 500) || null]);
    await audit(db, req, 'esg_activity', a.id, 'update', { qty: a.quantity, status: a.status }, { qty: x.qty, kg: x.e.kg }); return { ok: true }; }));
  app.delete('/api/esg/activity/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const a = await oneA(c, req.params.id); await E.open(c, a.period);
    await db.query(`delete from esg_activity where id = $1`, [a.id]); await audit(db, req, 'esg_activity', a.id, 'delete', { period: a.period, qty: a.quantity }, null); return { ok: true }; }));
  app.get('/api/esg/activity/:id/evidence', h(async (req, reply) => { const c = companyOf(req);
    const r = (await db.query(`select evidence, evidence_mime, evidence_name from esg_activity where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!r?.evidence) throw new Bad('No file attached', 404); reply.header('content-type', r.evidence_mime).header('content-disposition', `inline; filename="${String(r.evidence_name).replace(/[^\w.\- ]/g, '_')}"`); return r.evidence; }));
  /** Approve entries (a reviewer's tick before the year is locked). Ids, or every draft of a month/year. */
  app.post('/api/esg/approve', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const table = ({ activity: 'esg_activity', water: 'esg_water', waste: 'esg_waste' } as Record<string, string>)[b.what || 'activity'];
    if (!table) throw new Bad('Approve what?'); const ms = Array.isArray(b.ids) && b.ids.length ? null : months(b);
    const r = ms ? await db.query(`update ${table} set status = 'approved'${table === 'esg_activity' ? ', approved_by = $3' : ''} where company_id = $1 and period = any($2) and status = 'draft'`, table === 'esg_activity' ? [c, ms, req.user?.id] : [c, ms])
      : await db.query(`update ${table} set status = 'approved'${table === 'esg_activity' ? ', approved_by = $3' : ''} where company_id = $1 and id = any($2::uuid[]) and status = 'draft'`, table === 'esg_activity' ? [c, b.ids, req.user?.id] : [c, b.ids]);
    await audit(db, req, table, c, 'approve', null, { count: r.rowCount, months: ms?.length ?? null }); return { approved: r.rowCount }; }));

  /** CSV/Excel rows pasted from a meter sheet or bills: month, site, factor code, quantity[, amount, note]. All rows checked first. */
  app.post('/api/esg/activity/import', h(async (req) => { mustEdit(req); const c = companyOf(req); await E.ensure(c); const rows: any[] = Array.isArray((req.body as any)?.rows) ? (req.body as any).rows : [];
    if (!rows.length) throw new Bad('No rows to import'); if (rows.length > 2000) throw new Bad('Import up to 2000 rows at a time');
    const fac = new Map((await db.query(`select id, code, name, unit, kg_per_unit::float kg_per_unit, gj_per_unit::float gj_per_unit from esg_factor where company_id = $1 and active`, [c])).rows.map((f: any) => [f.code, f]));
    const sites = new Map((await db.query(`select id, lower(name) n from esg_site where company_id = $1`, [c])).rows.map((s: any) => [s.n, s.id]));
    const errs: string[] = []; const ok: any[] = [];
    for (const [i, r] of rows.entries()) {
      const p = String(r.period ?? r.month ?? '').trim(), f = fac.get(String(r.code ?? r.factor ?? '').trim().toUpperCase()), q = Number(String(r.quantity ?? r.qty ?? '').replace(/,/g, ''));
      const sn = String(r.site ?? '').trim().toLowerCase(); const site = sn ? sites.get(sn) : null;
      if (!isPeriod(p)) errs.push(`Row ${i + 1}: month "${p}" is not like 2026-04`); else if (!f) errs.push(`Row ${i + 1}: no factor with code "${r.code ?? r.factor ?? ''}"`);
      else if (!(q >= 0) || String(r.quantity ?? r.qty ?? '').trim() === '') errs.push(`Row ${i + 1}: quantity is not a number`); else if (sn && !site) errs.push(`Row ${i + 1}: no site "${r.site}"`);
      else ok.push({ p, f, q, site, amt: n(String(r.amount ?? '').replace(/,/g, '') || null), note: str(r.note, 500) || null });
    }
    if (errs.length) throw new Bad(errs.slice(0, 8).join('; ') + (errs.length > 8 ? ` and ${errs.length - 8} more` : ''));
    for (const p of new Set(ok.map(x => x.p))) await E.open(c, p);
    const cl = await db.connect();
    try { await cl.query('begin');
      for (const x of ok) { const e = emissions(x.q, x.f); await cl.query(`insert into esg_activity (company_id, site_id, period, factor_id, quantity, kg, gj, amount, source, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,'import',$9,$10)`, [c, x.site, x.p, x.f.id, x.q, e.kg, e.gj, x.amt, x.note, req.user?.id]); }
      await audit(cl, req, 'esg_activity', c, 'insert', null, { imported: ok.length }); await cl.query('commit');
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    return { imported: ok.length }; }));

  /** Fuel and power bought on purchase bills, for items mapped to a factor (ESG-01 maps). One entry per bill and factor; never twice. */
  app.post('/api/esg/pull/books', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const ms = months(b); const locked = (await E.locked(c)).flatMap(fyMonths);
    const rows = (await db.query(`select v.id voucher_id, v.number, to_char(v.date,'YYYY-MM') period, m.factor_id, sum(vi.qty * coalesce(vi.factor,1) * m.per_unit)::float qty, sum(vi.taxable)::float amount,
        (select s.id from esg_site s where s.company_id = v.company_id and s.branch_id = v.branch_id limit 1) site_id
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id join esg_item_map m on m.company_id = v.company_id and m.item_id = vi.item_id
      where v.company_id = $1 and vt.base_type = 'purchase' and v.status = 'posted' and to_char(v.date,'YYYY-MM') = any($2) and not (to_char(v.date,'YYYY-MM') = any($3))
        and not exists (select 1 from esg_activity a where a.company_id = v.company_id and a.source = 'books' and a.ref_id = v.id and a.factor_id = m.factor_id)
      group by v.id, v.number, v.date, v.branch_id, v.company_id, m.factor_id`, [c, ms, locked])).rows;
    let added = 0;
    for (const r of rows) { const f = await E.factor(c, r.factor_id); const e = emissions(r.qty, f);
      const ins = await db.query(`insert into esg_activity (company_id, site_id, period, factor_id, quantity, kg, gj, amount, source, ref_id, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,'books',$9,$10,$11) on conflict do nothing`,
        [c, r.site_id, r.period, f.id, r4(r.qty), e.kg, e.gj, r.amount, r.voucher_id, `Purchase bill ${r.number ?? ''}`.trim(), req.user?.id]); added += ins.rowCount ?? 0; }
    if (added) await audit(db, req, 'esg_activity', c, 'insert', null, { from_books: added }); return { added }; }));
  /** Diesel, petrol and CNG from the fleet fuel log as mobile combustion (Scope 1), one entry per fill. Electric vehicles are skipped. */
  app.post('/api/esg/pull/fleet', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const ms = months(b); const locked = (await E.locked(c)).flatMap(fyMonths);
    const code: Record<string, string> = { diesel: 'MDSL', petrol: 'MPET', cng: 'MCNG' }; const fs: Record<string, any> = {};
    for (const [k, cd] of Object.entries(code)) fs[k] = await E.factorByCode(c, cd);
    const rows = (await db.query(`select x.id, to_char(x.date,'YYYY-MM') period, x.litres::float litres, x.amount::float amount, v.fuel, v.reg_no from fleet_fuel x join fleet_vehicle v on v.id = x.vehicle_id
      where x.company_id = $1 and to_char(x.date,'YYYY-MM') = any($2) and not (to_char(x.date,'YYYY-MM') = any($3)) and v.fuel in ('diesel','petrol','cng')
        and not exists (select 1 from esg_activity a where a.company_id = x.company_id and a.source = 'fleet' and a.ref_id = x.id)`, [c, ms, locked]).catch(() => ({ rows: [] as any[] }))).rows;
    let added = 0, missing = 0;
    for (const r of rows) { const f = fs[r.fuel]; if (!f) { missing++; continue; } const e = emissions(r.litres, f);
      const ins = await db.query(`insert into esg_activity (company_id, period, factor_id, quantity, kg, gj, amount, source, ref_id, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,'fleet',$8,$9,$10) on conflict do nothing`,
        [c, r.period, f.id, r.litres, e.kg, e.gj, r.amount, r.id, `Fuel ${r.reg_no}`, req.user?.id]); added += ins.rowCount ?? 0; }
    if (added) await audit(db, req, 'esg_activity', c, 'insert', null, { from_fleet: added }); return { added, missing }; }));

  // ---------- water and waste ----------
  app.get('/api/esg/water', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select w.id, w.site_id, s.name site, w.period, w.kind, w.source, w.treatment, w.kl::float kl, w.stressed, w.note, w.status from esg_water w left join esg_site s on s.id = w.site_id
      where w.company_id = $1 and w.period = any($2) order by w.period desc, w.kind, w.source`, [c, months(q)])).rows; }));
  const cleanW = async (c: string, b: any) => { const period = await E.open(c, b.period); const site = await E.site(c, b.site_id);
    if (!W_KINDS.includes(b.kind)) throw new Bad('Choose withdrawal, discharge or recycled'); if (!W_SRC.includes(b.source)) throw new Bad(b.kind === 'discharge' ? 'Choose where it was discharged' : 'Choose the water source');
    const kl = Number(b.kl); if (b.kl === '' || b.kl == null || !(kl >= 0)) throw new Bad('Give kilolitres (1 kL = 1,000 litres)');
    return [site, period, b.kind, b.source, b.kind === 'discharge' && W_TREAT.includes(b.treatment) ? b.treatment : 'none', kl, !!b.stressed, str(b.note, 500) || null]; };
  app.post('/api/esg/water', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = await cleanW(c, req.body || {});
    const id = (await db.query(`insert into esg_water (company_id, site_id, period, kind, source, treatment, kl, stressed, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [c, ...v, req.user?.id])).rows[0].id;
    await audit(db, req, 'esg_water', id, 'insert', null, { period: v[1], kind: v[2], kl: v[5] }); return { id }; }));
  const oneRow = async (t: string, c: string, id: string) => { const r = (await db.query(`select * from ${t} where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!r) throw new Bad('No entry like that', 404); return r; };
  app.put('/api/esg/water/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const o = await oneRow('esg_water', c, req.params.id); await E.open(c, o.period); const v = await cleanW(c, req.body || {});
    await db.query(`update esg_water set site_id=$3, period=$4, kind=$5, source=$6, treatment=$7, kl=$8, stressed=$9, note=$10, status='draft' where id = $1 and company_id = $2`, [o.id, c, ...v]);
    await audit(db, req, 'esg_water', o.id, 'update', { kl: o.kl }, { kl: v[5] }); return { ok: true }; }));
  app.get('/api/esg/waste', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select w.id, w.site_id, s.name site, w.period, w.category, w.route, w.tonnes::float tonnes, w.handler, w.note, w.status from esg_waste w left join esg_site s on s.id = w.site_id
      where w.company_id = $1 and w.period = any($2) order by w.period desc, w.category`, [c, months(q)])).rows; }));
  const cleanX = async (c: string, b: any) => { const period = await E.open(c, b.period); const site = await E.site(c, b.site_id);
    if (!WASTE.includes(b.category)) throw new Bad('Choose the kind of waste'); if (!ROUTES.includes(b.route)) throw new Bad('Choose what was done with it');
    const t = Number(b.tonnes); if (b.tonnes === '' || b.tonnes == null || !(t >= 0)) throw new Bad('Give the weight in tonnes (500 kg = 0.5)');
    if (['hazardous', 'e_waste', 'bio_medical', 'battery', 'radioactive'].includes(b.category) && !['stored'].includes(b.route) && !str(b.handler)) throw new Bad('Give the authorised handler (recycler, TSDF or CBMWTF) for this waste');
    return [site, period, b.category, b.route, t, str(b.handler, 200) || null, str(b.note, 500) || null]; };
  app.post('/api/esg/waste', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = await cleanX(c, req.body || {});
    const id = (await db.query(`insert into esg_waste (company_id, site_id, period, category, route, tonnes, handler, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [c, ...v, req.user?.id])).rows[0].id;
    await audit(db, req, 'esg_waste', id, 'insert', null, { period: v[1], category: v[2], tonnes: v[4] }); return { id }; }));
  app.put('/api/esg/waste/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const o = await oneRow('esg_waste', c, req.params.id); await E.open(c, o.period); const v = await cleanX(c, req.body || {});
    await db.query(`update esg_waste set site_id=$3, period=$4, category=$5, route=$6, tonnes=$7, handler=$8, note=$9, status='draft' where id = $1 and company_id = $2`, [o.id, c, ...v]);
    await audit(db, req, 'esg_waste', o.id, 'update', { tonnes: o.tonnes }, { tonnes: v[4] }); return { ok: true }; }));
  for (const t of ['water', 'waste']) app.delete(`/api/esg/${t}/:id`, h(async (req) => { mustEdit(req); const c = companyOf(req); const o = await oneRow('esg_' + t, c, req.params.id); await E.open(c, o.period);
    await db.query(`delete from esg_${t} where id = $1`, [o.id]); await audit(db, req, 'esg_' + t, o.id, 'delete', { period: o.period }, null); return { ok: true }; }));

  // ---------- safety incidents ----------
  app.get('/api/esg/safety', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const fy = isFy(q.fy) ? q.fy : fyOf(todayIst());
    return (await db.query(`select x.id, x.number, to_char(x.date,'YYYY-MM-DD') date, x.site_id, s.name site, x.person, x.kind, x.days_lost::float days_lost, x.employee_id, e.name employee, x.what, x.action, x.status
      from esg_safety x left join esg_site s on s.id = x.site_id left join employee e on e.id = x.employee_id where x.company_id = $1 and x.date between $2 and $3 order by x.date desc`, [c, `${fy.slice(0, 4)}-04-01`, `${+fy.slice(0, 4) + 1}-03-31`])).rows; }));
  const cleanS = async (c: string, b: any) => { if (!isDate(b.date)) throw new Bad('Give the date'); if (b.date > todayIst()) throw new Bad('The date is in the future'); await E.open(c, b.date.slice(0, 7));
    if (!S_KINDS.includes(b.kind)) throw new Bad('Choose the kind of incident'); const site = await E.site(c, b.site_id);
    const emp = b.employee_id ? (await db.query(`select id from employee where id = $1 and company_id = $2`, [b.employee_id, c]).catch(() => ({ rows: [] }))).rows[0]?.id : null; if (b.employee_id && !emp) throw new Bad('No employee like that');
    const what = str(b.what, 1000); if (!what) throw new Bad('Say what happened'); const days = Number(b.days_lost || 0); if (!(days >= 0)) throw new Bad('Days lost cannot be below 0');
    if (b.kind === 'lti' && !(days > 0)) throw new Bad('A lost-time injury needs the days lost (1 or more)');
    return [site, b.date, PERSONS.includes(b.person) ? b.person : 'employee', b.kind, days, emp, what, str(b.action, 1000) || null, b.status === 'closed' ? 'closed' : 'open']; };
  app.post('/api/esg/safety', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = await cleanS(c, req.body || {});
    for (let k = 0; k < 5; k++) {
      const num = 'SI/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from esg_safety where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
      try { const id = (await db.query(`insert into esg_safety (company_id, number, site_id, date, person, kind, days_lost, employee_id, what, action, status, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`, [c, num, ...v, req.user?.id])).rows[0].id;
        await audit(db, req, 'esg_safety', id, 'insert', null, { number: num, kind: v[3] }); return { id, number: num }; } catch (e: any) { if (e.code !== '23505') throw e; }
    }
    throw new Bad('Could not number it: try again', 409); }));
  app.put('/api/esg/safety/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const o = await oneRow('esg_safety', c, req.params.id); await E.open(c, (await db.query(`select to_char(date,'YYYY-MM') p from esg_safety where id = $1`, [o.id])).rows[0].p); const v = await cleanS(c, req.body || {});
    await db.query(`update esg_safety set site_id=$3, date=$4, person=$5, kind=$6, days_lost=$7, employee_id=$8, what=$9, action=$10, status=$11 where id = $1 and company_id = $2`, [o.id, c, ...v]);
    await audit(db, req, 'esg_safety', o.id, 'update', { kind: o.kind, status: o.status }, { kind: v[3], status: v[8] }); return { ok: true }; }));

  // ---------- governance register and policies ----------
  app.get('/api/esg/gov', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const fy = isFy(q.fy) ? q.fy : fyOf(todayIst());
    return (await db.query(`select id, kind, stakeholder, to_char(date,'YYYY-MM-DD') date, title, amount::float amount, authority, status, to_char(resolved_on,'YYYY-MM-DD') resolved_on, note from esg_gov
      where company_id = $1 and date between $2 and $3 order by date desc`, [c, `${fy.slice(0, 4)}-04-01`, `${+fy.slice(0, 4) + 1}-03-31`])).rows; }));
  const cleanG = (b: any) => { if (!G_KINDS.includes(b.kind)) throw new Bad('Choose the kind of entry'); if (!isDate(b.date)) throw new Bad('Give the date'); const title = str(b.title, 300); if (!title) throw new Bad('Give a short title');
    const st = ['pending', 'resolved', 'appealed'].includes(b.status) ? b.status : 'pending'; if (b.kind === 'complaint' && !HOLDERS.includes(b.stakeholder)) throw new Bad('Choose who complained (stakeholder group)');
    const amt = n(b.amount); if (amt != null && !(amt >= 0)) throw new Bad('Amount cannot be below 0'); if (b.kind === 'fine' && !(amt! > 0)) throw new Bad('Give the amount of the fine or penalty');
    return [b.kind, HOLDERS.includes(b.stakeholder) ? b.stakeholder : null, b.date, title, amt, str(b.authority, 200) || null, st, st === 'resolved' ? (isDate(b.resolved_on) ? b.resolved_on : todayIst()) : null, str(b.note, 1000) || null]; };
  app.post('/api/esg/gov', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = cleanG(req.body || {});
    const id = (await db.query(`insert into esg_gov (company_id, kind, stakeholder, date, title, amount, authority, status, resolved_on, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`, [c, ...v, req.user?.id])).rows[0].id;
    await audit(db, req, 'esg_gov', id, 'insert', null, { kind: v[0], title: v[3] }); return { id }; }));
  app.put('/api/esg/gov/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const o = await oneRow('esg_gov', c, req.params.id); const v = cleanG(req.body || {});
    await db.query(`update esg_gov set kind=$3, stakeholder=$4, date=$5, title=$6, amount=$7, authority=$8, status=$9, resolved_on=$10, note=$11 where id = $1 and company_id = $2`, [o.id, c, ...v]);
    await audit(db, req, 'esg_gov', o.id, 'update', { status: o.status }, { status: v[6] }); return { ok: true }; }));
  app.get('/api/esg/policies', h(async (req) => { const c = companyOf(req); await E.ensure(c);
    return (await db.query(`select principle, has_policy, board_ok, web_link, value_chain, standard, owner, note from esg_policy where company_id = $1 order by principle`, [c])).rows; }));
  app.put('/api/esg/policies/:p', h(async (req) => { mustEdit(req); const c = companyOf(req); await E.ensure(c); const p = Number(req.params.p); if (!(p >= 1 && p <= 9)) throw new Bad('Principle is 1 to 9'); const b: any = req.body || {};
    const link = str(b.web_link, 300); if (link && !/^https?:\/\//i.test(link)) throw new Bad('Web link starts with https://');
    await db.query(`update esg_policy set has_policy=$3, board_ok=$4, web_link=$5, value_chain=$6, standard=$7, owner=$8, note=$9 where company_id = $1 and principle = $2`,
      [c, p, !!b.has_policy, !!b.has_policy && !!b.board_ok, link || null, !!b.has_policy && !!b.value_chain, str(b.standard, 120) || null, str(b.owner, 120) || null, str(b.note, 500) || null]);
    await audit(db, req, 'esg_policy', c, 'update', null, { principle: p, has_policy: !!b.has_policy }); return { ok: true }; }));
}
