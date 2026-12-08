// ESG-03 GHG inventory, ESG-05/06 figures, ESG-07 value chain partners, ESG-08 BRSR and BRSR Core, ESG-09 MSME scorecard,
// ESG-10 targets and dashboard. All read the year's metrics (metrics.ts); typed answers are kept in esg_answer.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import type { EsgDb } from './common.ts';
import { BRSR_QS, brsrAuto, brsrCore } from './brsr.ts';
import { LESS, METRICS, MSME_QS, SUPPLIER_QS, fyEnd, fyOf, fyStart, isFy, prevFy, r2, scorecard, supplierScore, targetProgress, valueChain } from './core.ts';
import { metrics, type Metrics } from './metrics.ts';

const fyQ = (q: any) => isFy(q?.fy) ? q.fy : fyOf(todayIst());
/** The value of a target metric in a year's metrics. */
export function metricValue(m: Metrics, k: string): number | null {
  switch (k) {
    case 'scope1': return m.ghg.scope1; case 'scope2': return m.ghg.scope2; case 'scope12': return m.ghg.scope12; case 'scope3': return m.ghg.scope3;
    case 'energy': return m.energy.gj; case 'renewable_pct': return m.energy.renewable_pct; case 'water': return m.water.consumption; case 'waste': return m.waste.total;
    case 'waste_recovered_pct': return m.waste.recovered_pct; case 'women_pct': return m.people.women_pct; case 'ltifr': return m.safety.ltifr; case 'training_hours': return m.people.training.per_person;
  }
  return null;
}
/** Scorecard answers the data can give. Blank = ask the person. */
export function autoAnswers(m: Metrics, hasTarget: boolean): Record<string, string> {
  const a: Record<string, string> = {}; const set = (id: string, v: string | null) => { if (v) a[id] = v; };
  const mw = m.ghg.monthsWithData;
  set('e_measure', mw >= 12 ? 'yes' : mw >= 6 ? 'partly' : mw > 0 ? 'no' : null); set('e_ghg', mw >= 12 ? 'yes' : mw > 0 ? 'partly' : null);
  set('e_renew', m.energy.gj > 0 ? (m.energy.renewable_gj > 0 ? 'yes' : 'no') : null); set('e_target', hasTarget ? 'yes' : null);
  set('e_water', m.water.withdrawal > 0 ? 'yes' : null); set('e_waste', m.waste.recovered_pct == null ? null : m.waste.recovered_pct >= 50 ? 'yes' : m.waste.recovered_pct > 0 ? 'partly' : 'no');
  if (m.people.total > 0) {
    set('s_pf', m.people.pf_pct == null ? null : m.people.pf_pct >= 95 ? 'yes' : m.people.pf_pct >= 50 ? 'partly' : 'no');
    set('s_women', m.people.women_pct == null ? null : m.people.women_pct >= 15 ? 'yes' : m.people.women_pct > 0 ? 'partly' : 'no');
    const recorded = m.safety.recordable + m.safety.near_miss > 0; set('s_safety', m.safety.lti + m.safety.fatalities + m.safety.high_consequence > 0 ? 'no' : recorded ? 'yes' : 'partly');
    set('s_training', m.people.training.per_person == null ? null : m.people.training.per_person >= 8 ? 'yes' : m.people.training.per_person > 0 ? 'partly' : 'no');
  }
  const pol = m.policies.filter((p: any) => p.has_policy).length; set('g_policies', pol >= 5 ? 'yes' : pol > 0 ? 'partly' : 'no');
  set('g_msme_pay', m.book.payable_days == null ? null : m.book.payable_days <= 45 ? 'yes' : m.book.payable_days <= 90 ? 'partly' : 'no');
  set('g_fines', m.gov.fines > 0 ? 'no' : null); set('g_cyber', m.gov.data_breach > 0 ? 'no' : null);
  return a;
}

export function registerEsgReport(app: FastifyInstance, db: pg.Pool, E: EsgDb) {
  const both = async (c: string, fy: string) => { const [m, p] = await Promise.all([metrics(db, E, c, fy), metrics(db, E, c, prevFy(fy))]); return { m, p }; };
  const typed = async (c: string, fy: string, prefix: string) => Object.fromEntries((await db.query(`select qid, value from esg_answer where company_id = $1 and fy = $2 and qid like $3`, [c, fy, prefix + '%'])).rows.map((r: any) => [r.qid, r.value]));

  /** GHG inventory, energy, water, waste, people, safety, governance and book figures for a year with the year before. */
  app.get('/api/esg/metrics', h(async (req) => { const c = companyOf(req); const { m, p } = await both(c, fyQ(req.query)); return { ...m, prev: p }; }));

  // ---------- BRSR ----------
  app.get('/api/esg/brsr', h(async (req) => { const c = companyOf(req); const fy = fyQ(req.query); const { m, p } = await both(c, fy);
    const [co, sites, t] = await Promise.all([db.query(`select name, legal_name, cin, email, phone, address from company where id = $1`, [c]).then(r => r.rows[0]), db.query(`select kind, active from esg_site where company_id = $1`, [c]).then(r => r.rows), typed(c, fy, 'brsr.')]);
    const auto = brsrAuto(m, p, co, await E.settings(c), sites);
    const qs = BRSR_QS.map(q => { const a = auto[q.id]; const ty = t['brsr.' + q.id] ?? '';
      const empty = a == null || a === '' || (Array.isArray(a) && a.length < 2);
      return { ...q, principle: q.p, auto: empty ? null : a, typed: ty, done: q.type === 'auto' ? !empty || !!ty : !!ty.trim() }; });
    return { fy, prev: prevFy(fy), questions: qs, done: qs.filter(q => q.done).length, total: qs.length, locked: (await E.locked(c)).includes(fy) }; }));
  app.put('/api/esg/answers', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; if (!isFy(b.fy)) throw new Bad('Give the year like 2026-27');
    const qid = str(b.qid, 60); const isB = qid.startsWith('brsr.') && BRSR_QS.some(q => 'brsr.' + q.id === qid), isM = qid.startsWith('msme.') && MSME_QS.some(q => 'msme.' + q.id === qid);
    if (!isB && !isM) throw new Bad('No question like that');
    if ((await E.locked(c)).includes(b.fy)) throw new Bad(`${b.fy} is approved and locked`, 409);
    const value = str(b.value, 8000); if (isM && !['', 'yes', 'partly', 'no'].includes(value)) throw new Bad('Answer yes, partly or no');
    if (isB) { const q = BRSR_QS.find(x => 'brsr.' + x.id === qid)!; if (q.type === 'number' && value && isNaN(Number(value))) throw new Bad('Give a number'); if (q.type === 'yesno' && value && !['Yes', 'No'].includes(value)) throw new Bad('Answer Yes or No'); }
    await db.query(`insert into esg_answer (company_id, fy, qid, value, updated_by) values ($1,$2,$3,$4,$5) on conflict (company_id, fy, qid) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`, [c, b.fy, qid, value, req.user?.id]);
    await audit(db, req, 'esg_answer', c, 'update', null, { fy: b.fy, qid }); return { ok: true }; }));
  app.get('/api/esg/brsr-core', h(async (req) => { const c = companyOf(req); const fy = fyQ(req.query); const { m, p } = await both(c, fy);
    return { fy, prev: prevFy(fy), attributes: brsrCore(m, p, await typed(c, fy, 'brsr.')), settings: m.settings, revenue: m.book.revenue, revenue_typed: m.book.revenue_typed, drafts: m.ghg.drafts, months: m.ghg.monthsWithData }; }));

  // ---------- value chain partners ----------
  app.get('/api/esg/partners', h(async (req) => { const c = companyOf(req); const fy = fyQ(req.query);
    const parts = async (base: string, side: 'cr' | 'dr') => (await db.query(`select v.party_ledger_id id, l.name, l.gstin, l.msme_type, sum(bl.${side})::float amount from book_line bl join voucher v on v.id = bl.voucher_id join ledger l on l.id = v.party_ledger_id
      where bl.company_id = $1 and bl.base_type = $2 and bl.ledger_id = v.party_ledger_id and bl.date between $3 and $4 group by v.party_ledger_id, l.name, l.gstin, l.msme_type having sum(bl.${side}) > 0`, [c, base, fyStart(fy), fyEnd(fy)])).rows;
    const saved = new Map((await db.query(`select ledger_id, side, answers, score, to_char(assessed_on,'YYYY-MM-DD') assessed_on, note from esg_partner where company_id = $1 and fy = $2`, [c, fy])).rows.map((r: any) => [r.ledger_id, r]));
    const tag = (side: string) => (p: any) => ({ ...p, side, ...(saved.get(p.id) ? { answers: saved.get(p.id).answers, score: saved.get(p.id).score, assessed_on: saved.get(p.id).assessed_on, note: saved.get(p.id).note } : { answers: {}, score: null, assessed_on: null, note: '' }) });
    const [buy, sell] = await Promise.all([parts('purchase', 'cr'), parts('sales', 'dr')]);
    return { fy, questions: SUPPLIER_QS, suppliers: valueChain(buy).map(tag('supplier')), customers: valueChain(sell).map(tag('customer')) }; }));
  app.put('/api/esg/partners/:ledger', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; if (!isFy(b.fy)) throw new Bad('Give the year like 2026-27');
    const l = (await db.query(`select id, name from ledger where id = $1 and company_id = $2`, [req.params.ledger, c]).catch(() => ({ rows: [] }))).rows[0]; if (!l) throw new Bad('No party like that', 404);
    const answers: Record<string, string> = {}; for (const q of SUPPLIER_QS) { const v = b.answers?.[q.id]; if (['yes', 'partly', 'no'].includes(v)) answers[q.id] = v; }
    const score = supplierScore(answers);
    await db.query(`insert into esg_partner (company_id, ledger_id, fy, side, answers, score, assessed_on, note) values ($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict (company_id, ledger_id, fy) do update set side = excluded.side, answers = excluded.answers, score = excluded.score, assessed_on = excluded.assessed_on, note = excluded.note`,
      [c, l.id, b.fy, b.side === 'customer' ? 'customer' : 'supplier', JSON.stringify(answers), score, todayIst(), str(b.note, 1000) || null]);
    await audit(db, req, 'esg_partner', l.id, 'update', null, { fy: b.fy, score }); return { ok: true, score }; }));

  // ---------- MSME ESG scorecard ----------
  const card = async (c: string, fy: string) => { const m = await metrics(db, E, c, fy); const hasT = !!(await db.query(`select 1 from esg_target where company_id = $1 limit 1`, [c])).rowCount;
    const auto = autoAnswers(m, hasT); const t = await typed(c, fy, 'msme.'); const answers: Record<string, string> = {};
    for (const q of MSME_QS) answers[q.id] = t['msme.' + q.id] || auto[q.id] || '';
    return { fy, questions: MSME_QS.map(q => ({ ...q, auto: auto[q.id] ?? null, typed: t['msme.' + q.id] ?? '', answer: answers[q.id] })), ...scorecard(answers) }; };
  app.get('/api/esg/scorecard', h(async (req) => { const c = companyOf(req); const fy = fyQ(req.query); const [now, before] = await Promise.all([card(c, fy), card(c, prevFy(fy))]);
    return { ...now, prev: { fy: before.fy, overall: before.overall, grade: before.grade, pillars: before.pillars } }; }));

  // ---------- targets ----------
  app.get('/api/esg/targets', h(async (req) => { const c = companyOf(req); const fy = fyQ(req.query);
    const ts = (await db.query(`select id, metric, base_fy, target_fy, target_value::float target_value, note from esg_target where company_id = $1 order by target_fy, metric`, [c])).rows;
    const cache = new Map<string, Metrics>(); const mm = async (y: string) => { if (!cache.has(y)) cache.set(y, await metrics(db, E, c, y)); return cache.get(y)!; };
    const out = []; for (const t of ts) { const base = metricValue(await mm(t.base_fy), t.metric), now = metricValue(await mm(fy), t.metric);
      out.push({ ...t, name: METRICS[t.metric]?.name, unit: METRICS[t.metric]?.unit, less: LESS.includes(t.metric), base, now, ...targetProgress(t.metric, base, now, t.target_value) }); }
    return { fy, metrics: METRICS, targets: out }; }));
  const cleanT = (b: any) => { if (!METRICS[b.metric]) throw new Bad('Choose what to measure'); if (!isFy(b.base_fy) || !isFy(b.target_fy)) throw new Bad('Give the years like 2026-27');
    if (b.target_fy <= b.base_fy) throw new Bad('The target year must be after the base year'); const v = Number(b.target_value); if (b.target_value === '' || !Number.isFinite(v)) throw new Bad('Give the target');
    if (LESS.includes(b.metric) && !(v > 0 && v <= 100)) throw new Bad('For a cut, give the % to cut (1 to 100)'); if (b.metric.endsWith('_pct') && !(v > 0 && v <= 100)) throw new Bad('Give the % to reach (1 to 100)');
    return [b.metric, b.base_fy, b.target_fy, v, str(b.note, 500) || null]; };
  const dupT = (e: any) => { if (e.code === '23505') throw new Bad('There is already a target for that measure and year', 409); throw e; };
  app.post('/api/esg/targets', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = cleanT(req.body || {});
    const id = (await db.query(`insert into esg_target (company_id, metric, base_fy, target_fy, target_value, note) values ($1,$2,$3,$4,$5,$6) returning id`, [c, ...v]).catch(dupT)).rows[0].id;
    await audit(db, req, 'esg_target', id, 'insert', null, { metric: v[0], target: v[3] }); return { id }; }));
  app.put('/api/esg/targets/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = cleanT(req.body || {});
    const r = await db.query(`update esg_target set metric=$3, base_fy=$4, target_fy=$5, target_value=$6, note=$7 where id = $1 and company_id = $2`, [req.params.id, c, ...v]).catch(dupT); if (!r.rowCount) throw new Bad('No target like that', 404);
    await audit(db, req, 'esg_target', req.params.id, 'update', null, { metric: v[0], target: v[3] }); return { ok: true }; }));
  app.delete('/api/esg/targets/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const r = await db.query(`delete from esg_target where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rowCount: 0 })); if (!r.rowCount) throw new Bad('No target like that', 404);
    await audit(db, req, 'esg_target', req.params.id, 'delete', null, null); return { ok: true }; }));

  // ---------- dashboard ----------
  app.get('/api/esg/dashboard', h(async (req) => { const c = companyOf(req); const fy = fyQ(req.query); const { m, p } = await both(c, fy);
    const sc = await card(c, fy); const t = await typed(c, fy, 'brsr.');
    const [co, sites] = await Promise.all([db.query(`select name, legal_name, cin, email, phone, address from company where id = $1`, [c]).then(r => r.rows[0]), db.query(`select kind, active from esg_site where company_id = $1`, [c]).then(r => r.rows)]);
    const auto = brsrAuto(m, p, co, await E.settings(c), sites);
    const brsrDone = BRSR_QS.filter(q => { const a = auto[q.id]; const empty = a == null || a === '' || (Array.isArray(a) && a.length < 2); return q.type === 'auto' ? !empty || !!t['brsr.' + q.id] : !!(t['brsr.' + q.id] ?? '').trim(); }).length;
    const ch = (a: number | null, b: number | null | undefined) => a != null && b != null && b !== 0 ? r2((a - b) * 100 / Math.abs(b)) : null;
    const missing = m.ghg.byMonth.filter(x => x.month < todayIst().slice(0, 7) && x.entries === 0).map(x => x.month);
    return { fy, tiles: { scope12: m.ghg.scope12, scope12_change: ch(m.ghg.scope12, p.ghg.scope12), scope3: m.ghg.scope3, energy: m.energy.gj, renewable_pct: m.energy.renewable_pct, water: m.water.consumption, waste: m.waste.total, waste_recovered_pct: m.waste.recovered_pct,
      people: m.people.total, women_pct: m.people.women_pct, ltifr: m.safety.ltifr, fines: m.gov.fines, complaints_pending: Object.values(m.gov.complaints).reduce((s: number, x: any) => s + x.pending, 0), intensity: m.ghg.intensity.per_crore },
      byMonth: m.ghg.byMonth, missing, drafts: m.ghg.drafts, brsr: { done: brsrDone, total: BRSR_QS.length }, score: { overall: sc.overall, grade: sc.grade, pillars: sc.pillars, gaps: sc.gaps.slice(0, 5) },
      locked: (await E.locked(c)).includes(fy) }; }));
}
