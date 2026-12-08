// GEM-02 tender finder (capture, paste import, watch-list score), GEM-03 bid register (stages, dates, corrigenda, tasks, go/no-go),
// GEM-04 bid preparation (document checklist, eligibility, price build-up), GEM-06 results (bidders, rank, MSE and Make in India
// preference, reverse auction rounds, win/loss).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { edit, settings, numbered, n } from './common.ts';
import { SOURCES, STATUSES, OPEN, LOSS, GO_CRITERIA, canMove, bestWatch, goScore, priceBuild, marginAt, emdRule, eligibility, msePreference, miiPreference, rankBids, isMse, r2, isDate, type Status, type Watch } from './core.ts';

const IST = `'Asia/Kolkata'`;
const ts = (col: string, as = col) => `to_char(${col} at time zone ${IST},'YYYY-MM-DD"T"HH24:MI') ${as}`;
/** "2026-12-20T15:00", "2026-12-20" or "20-12-2026 15:00" as IST, to a timestamptz string; null when empty. */
export function istTime(v: unknown, label: string): string | null {
  const s = str(v, 30); if (!s) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?$/.exec(s); let y, mo, d, hh, mm;
  if (m) [, y, mo, d, hh, mm] = m; else { m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(s); if (!m) throw new Bad(`Give the ${label} as a date (and time)`); [, d, mo, y, hh, mm] = m; }
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; if (!isDate(iso)) throw new Bad(`The ${label} is not a real date`);
  return `${iso}T${String(hh ?? '17').padStart(2, '0')}:${mm ?? '00'}:00+05:30`;
}
const STD_CHECK: [string, string][] = [['GST registration certificate', 'gst'], ['PAN card', 'pan'], ['Udyam registration (MSE)', 'udyam'], ['Turnover certificate from CA (last 3 years)', 'turnover_ca'],
  ['Income-tax returns (last 3 years)', 'itr'], ['Experience / past supply orders', 'experience'], ['OEM authorisation', 'oem_auth'], ['Make in India local content certificate', 'mii_cert'], ['ISO / BIS certificate', 'iso']];

export function registerTenderBids(app: FastifyInstance, db: pg.Pool) {
  const watches = async (c: string): Promise<Watch[]> => (await db.query(`select name, keywords, states, sources, min_value::float min_value, max_value::float max_value from gt_watch where company_id = $1 and active`, [c])).rows;
  const one = async (c: string, id: unknown) => { const t = id ? (await db.query(`select t.*, t.value_est::float value_est, t.emd_amount::float emd_amount, t.pbg_pct::float pbg_pct, t.tender_fee::float tender_fee,
      t.min_turnover::float min_turnover, t.quoted::float quoted, t.l1_value::float l1_value, to_char(t.published_on,'YYYY-MM-DD') published_on, to_char(t.query_by,'YYYY-MM-DD') query_by, to_char(t.result_on,'YYYY-MM-DD') result_on,
      ${ts('t.prebid_at', 'prebid_at')}, ${ts('t.due_at', 'due_at')}, ${ts('t.opening_at', 'opening_at')}, ${ts('t.submitted_at', 'submitted_at')}, u.name owner
    from gt_tender t left join app_user u on u.id = t.owner_id where t.id = $1 and t.company_id = $2`, [id, c]).catch(() => ({ rows: [] as any[] }))).rows[0] : null;
    if (!t) throw new Bad('No such tender', 404); return t; };

  // ---------- GEM-02 / GEM-03 list and capture ----------
  app.get('/api/tenders', h(async (req) => { const c = companyOf(req); const q = str(req.query?.q, 80).toLowerCase(); const scope = str(req.query?.scope, 10) || 'open';
    const st = (STATUSES as readonly string[]).includes(req.query?.status) ? req.query.status : null; const on = todayIst();
    return (await db.query(`select t.id, t.number, t.source, t.ref_no, t.title, t.buyer_org, t.state, t.category, t.value_est::float value_est, t.emd_amount::float emd_amount, t.status, t.watch_score, t.watch_hits,
        ${ts('t.due_at', 'due_at')}, (t.due_at at time zone ${IST})::date - $5::date days_left, u.name owner, t.quoted::float quoted, t.our_rank,
        (select s.status from gt_security s where s.tender_id = t.id and s.kind = 'emd' order by s.created_at desc limit 1) emd_status,
        (select count(*)::int from gt_check k where k.tender_id = t.id and k.required and not k.done) checks_left
      from gt_tender t left join app_user u on u.id = t.owner_id
      where t.company_id = $1 and ($2::text is null or t.status = $2) and ($3 = '' or lower(t.number || ' ' || coalesce(t.ref_no,'') || ' ' || t.title || ' ' || coalesce(t.buyer_org,'') || ' ' || coalesce(t.category,'')) like '%' || $3 || '%')
        and ($4 = 'all' or ($4 = 'open' and t.status = any($6::text[])) or ($4 = 'due7' and t.status = any($6::text[]) and t.due_at < now() + interval '7 days') or ($4 = 'new' and t.status = 'new'))
      order by t.status = 'new' desc, t.due_at nulls last, t.created_at desc limit 500`, [c, st, q, scope, on, OPEN])).rows;
  }));

  const clean = async (c: string, b: any) => {
    const title = str(b.title, 300); if (!title) throw new Bad('Give the tender title');
    const source = (SOURCES as readonly string[]).includes(b.source) ? b.source : 'gem';
    const state = str(b.state, 2) || null; if (state && !/^\d{2}$/.test(state)) throw new Bad('Choose the state');
    const amt = (k: string, label: string) => { const v = n(b[k]); if (v != null && !(v >= 0)) throw new Bad(`${label} cannot be negative`); return v; };
    const pbg = Number(b.pbg_pct ?? 0); if (!(pbg >= 0 && pbg <= 100)) throw new Bad('Performance security is 0 to 100%');
    const bt = ['single', 'two_bid', 'ra', 'l1', 'direct'].includes(b.bid_type) ? b.bid_type : 'two_bid';
    const due = istTime(b.due_at, 'bid due date'), opening = istTime(b.opening_at, 'opening date'), prebid = istTime(b.prebid_at, 'pre-bid meeting');
    if (due && opening && opening < due) throw new Bad('Bids open after they are due');
    if (b.owner_id && !(await db.query(`select 1 from user_company where user_id = $1 and company_id = $2`, [b.owner_id, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose the owner');
    return { source, portal: str(b.portal, 80) || null, ref_no: str(b.ref_no, 80) || null, title, buyer_org: str(b.buyer_org, 150) || null, buyer_office: str(b.buyer_office, 150) || null, state, category: str(b.category, 80) || null,
      value_est: amt('value_est', 'Estimated value'), qty_note: str(b.qty_note, 200) || null, emd_amount: amt('emd_amount', 'EMD') ?? 0, emd_exempt_ok: b.emd_exempt_ok !== false, pbg_pct: pbg, tender_fee: amt('tender_fee', 'Tender fee') ?? 0,
      bid_type: bt, mse_pref: b.mse_pref !== false, mii_applies: b.mii_applies !== false, startup_relax: !!b.startup_relax, min_turnover: amt('min_turnover', 'Turnover'), min_experience: n(b.min_experience),
      published_on: isDate(b.published_on) ? b.published_on : null, prebid_at: prebid, query_by: isDate(b.query_by) ? b.query_by : null, due_at: due, opening_at: opening,
      url: /^https?:\/\//.test(str(b.url, 400)) ? str(b.url, 400) : null, description: str(b.description, 4000) || null, owner_id: b.owner_id || null };
  };
  const insert = async (req: any, c: string, v: Record<string, any>, ws: Watch[]) => {
    const w = bestWatch(v as any, ws); const cols = Object.keys(v);
    return numbered(db, c, 'gt_tender', 'TND/', async no => (await db.query(`insert into gt_tender (company_id, number, created_by, watch_score, watch_hits, ${cols.join(',')}) values ($1,$2,$3,$4,$5,${cols.map((_, i) => '$' + (i + 6)).join(',')}) returning id, number`,
      [c, no, req.user.id, w.score, w.hits, ...Object.values(v)]).catch(e => { if (e.code === '23505' && String(e.constraint).includes('ref')) throw new Bad(`Tender ${v.ref_no} is already entered`, 409); throw e; })).rows[0]);
  };
  app.post('/api/tenders', h(async (req) => { edit(req); const c = companyOf(req); const v = await clean(c, req.body || {}); if (!v.owner_id) v.owner_id = req.user.id;
    const r = await insert(req, c, v, await watches(c)); await audit(db, req, 'gt_tender', r.id, 'insert', null, { number: r.number, title: v.title, ref_no: v.ref_no }); return r; }));
  app.put('/api/tenders/:id', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const v = await clean(c, { ...req.body, owner_id: req.body?.owner_id ?? t.owner_id });
    const w = bestWatch(v as any, await watches(c)); const cols = Object.keys(v);
    await db.query(`update gt_tender set ${cols.map((k, i) => `${k} = $${i + 3}`).join(', ')}, watch_score = $${cols.length + 3}, watch_hits = $${cols.length + 4}, updated_at = now() where id = $1 and company_id = $2`,
      [t.id, c, ...Object.values(v), w.score, w.hits]).catch(e => { if (e.code === '23505') throw new Bad(`Tender ${v.ref_no} is already entered`, 409); throw e; });
    await audit(db, req, 'gt_tender', t.id, 'update', { title: t.title, due_at: t.due_at }, { title: v.title, due_at: v.due_at }); return { ok: true }; }));
  app.delete('/api/tenders/:id', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id);
    if (!['new', 'no_go', 'cancelled', 'evaluating'].includes(t.status)) throw new Bad('Only a tender not bid on can be removed', 409);
    if ((await db.query(`select 1 from gt_security where tender_id = $1`, [t.id])).rowCount) throw new Bad('It has an EMD entry: close that first', 409);
    await db.query(`delete from gt_tender where id = $1`, [t.id]); await audit(db, req, 'gt_tender', t.id, 'delete', { number: t.number }, null); return { ok: true }; }));

  /** Paste from Excel or a portal list: one tender per row. Columns by header name; rows already entered (same portal and bid number) are skipped. */
  app.post('/api/tenders/import', { bodyLimit: 4 * 1024 * 1024 }, h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const rows: any[] = Array.isArray(b.rows) ? b.rows.slice(0, 1000) : []; if (!rows.length) throw new Bad('Paste the rows with a header line');
    const ws = await watches(c); const out = { added: 0, skipped: 0, errors: [] as string[] };
    const pick = (r: any, ...ks: string[]) => { for (const k of ks) for (const [kk, v] of Object.entries(r)) if (kk.toLowerCase().replace(/[^a-z]/g, '') === k) return v; return undefined; };
    const srcOf = (v: any) => { const s = String(v || b.source || 'gem').toLowerCase(); return (SOURCES as readonly string[]).find(x => s.includes(x)) ?? (s.includes('eprocure') ? 'cppp' : 'state'); };
    for (const [i, r] of rows.entries()) {
      try { const v = await clean(c, { source: srcOf(pick(r, 'source', 'portal')), portal: pick(r, 'portal', 'website'), ref_no: pick(r, 'refno', 'bidno', 'bidnumber', 'tenderid', 'tenderno', 'referenceno'),
          title: pick(r, 'title', 'item', 'items', 'work', 'description', 'tendertitle'), buyer_org: pick(r, 'buyer', 'department', 'organisation', 'organization', 'ministry'), state: pick(r, 'statecode'),
          category: pick(r, 'category'), value_est: String(pick(r, 'value', 'estimatedvalue', 'tendervalue') ?? '').replace(/[₹,\s]/g, '') || null, emd_amount: String(pick(r, 'emd', 'emdamount') ?? '').replace(/[₹,\s]/g, '') || 0,
          due_at: pick(r, 'due', 'duedate', 'closingdate', 'bidenddate', 'enddate', 'submissiondate'), opening_at: pick(r, 'opening', 'openingdate', 'bidopeningdate'), url: pick(r, 'url', 'link') });
        v.owner_id = req.user.id;
        if (v.ref_no && (await db.query(`select 1 from gt_tender where company_id = $1 and source = $2 and lower(ref_no) = lower($3)`, [c, v.source, v.ref_no])).rowCount) { out.skipped++; continue; }
        await insert(req, c, v, ws); out.added++;
      } catch (e: any) { out.errors.push(`Row ${i + 2}: ${e.message}`); }
    }
    await audit(db, req, 'gt_tender', c, 'insert', null, { import: out }); return out; }));
  app.post('/api/tenders/rescore', h(async (req) => { edit(req); const c = companyOf(req); const ws = await watches(c);
    const ts_ = (await db.query(`select id, title, category, description, buyer_org, state, source, value_est::float value_est from gt_tender where company_id = $1 and status = any($2::text[])`, [c, OPEN])).rows;
    for (const t of ts_) { const w = bestWatch(t, ws); await db.query(`update gt_tender set watch_score = $2, watch_hits = $3 where id = $1`, [t.id, w.score, w.hits]); }
    return { scored: ts_.length }; }));

  // ---------- one bid with everything worked out ----------
  app.get('/api/tenders/:id', h(async (req) => { const c = companyOf(req); const t = await one(c, req.params.id); const s = await settings(db, c); const on = todayIst();
    const [cor, tasks, checks, bidders, ra, sec, orders] = await Promise.all([
      db.query(`select id, to_char(on_date,'YYYY-MM-DD') on_date, what, ${ts('old_due', 'old_due')}, ${ts('new_due', 'new_due')} from gt_corrigendum where tender_id = $1 order by on_date, created_at`, [t.id]),
      db.query(`select k.id, k.title, k.assignee_id, u.name assignee, to_char(k.due_on,'YYYY-MM-DD') due_on, k.done from gt_task k left join app_user u on u.id = k.assignee_id where k.tender_id = $1 order by k.done, k.due_on nulls last, k.created_at`, [t.id]),
      db.query(`select k.line_no, k.title, k.doc_id, k.required, k.done, d.title doc_title, to_char(d.valid_to,'YYYY-MM-DD') valid_to, d.file is not null has_file from gt_check k left join gt_doc d on d.id = k.doc_id where k.tender_id = $1 order by k.line_no`, [t.id]),
      db.query(`select id, competitor_id, is_us, name, quoted::float quoted, tech_ok, mse, rank from gt_bidder where tender_id = $1 order by rank nulls last, quoted nulls last`, [t.id]),
      db.query(`select round, our_price::float our_price, l1_price::float l1_price, our_rank, ${ts('at', 'at')} from gt_ra_round where tender_id = $1 order by round`, [t.id]),
      db.query(`select id, kind, mode, amount::float amount, status, to_char(paid_on,'YYYY-MM-DD') paid_on, to_char(valid_to,'YYYY-MM-DD') valid_to from gt_security where tender_id = $1 order by created_at`, [t.id]),
      db.query(`select id, order_no, kind, value::float value, status from gt_order where tender_id = $1 order by order_date`, [t.id])]);
    const dueOn = t.due_at ? t.due_at.slice(0, 10) : on;
    const emd = emdRule(s.profile, t, dueOn);
    const elig = eligibility(s.profile, { ...t, due_on: dueOn }, checks.rows.filter((k: any) => k.required).map((k: any) => ({ title: k.title, valid_to: k.valid_to, required: true, have: !!k.doc_id })));
    const p = t.price && Array.isArray(t.price.lines) ? priceBuild(t.price) : null;
    const go = goScore(Array.isArray(t.go_marks) ? t.go_marks : []);
    const l1 = bidders.rows.find((b: any) => b.rank === 1 && !b.is_us); const us = bidders.rows.find((b: any) => b.is_us);
    const pref = us?.quoted && t.l1_value ? { mse: t.mse_pref ? msePreference(us.quoted, t.l1_value, isMse(s.profile), !!l1?.mse) : null, mii: t.mii_applies ? miiPreference(us.quoted, t.l1_value, s.profile.mii, false) : null } : null;
    return { ...t, corrigenda: cor.rows, tasks: tasks.rows, checklist: checks.rows, bidders: bidders.rows, ra: ra.rows, securities: sec.rows, orders: orders.rows,
      emd_rule: emd, eligibility: elig, price_calc: p, quoted_margin: p && t.quoted ? marginAt(t.quoted, p.cost) : null, go: { ...go, criteria: GO_CRITERIA.map(([name, weight]) => ({ name, weight })) }, preference: pref,
      days_left: t.due_at ? Math.round((Date.parse(t.due_at.slice(0, 10)) - Date.parse(on)) / 864e5) : null, profile: { mse: isMse(s.profile), mii: s.profile.mii ?? 'none' } };
  }));

  // ---------- GEM-03 stage, corrigenda, tasks, go/no-go ----------
  app.post('/api/tenders/:id/stage', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const b: any = req.body || {}; const to = b.to as Status;
    const why = canMove(t.status, to); if (why) throw new Bad(why, 409);
    if (to === 'submitted' && !b.force) {
      const left = (await db.query(`select title from gt_check where tender_id = $1 and required and not done order by line_no`, [t.id])).rows;
      if (left.length) throw new Bad(`Checklist not done: ${left.slice(0, 3).map((x: any) => x.title).join(', ')}${left.length > 3 ? '…' : ''}`, 409);
      if (!t.quoted) throw new Bad('Give our quoted price first (Price build-up)', 409);
      const s = await settings(db, c); const e = emdRule(s.profile, t, t.due_at ? t.due_at.slice(0, 10) : todayIst());
      if (t.emd_amount > 0 && !(await db.query(`select 1 from gt_security where tender_id = $1 and kind = 'emd' and status in ('held','exempt')`, [t.id])).rowCount)
        throw new Bad(e.exempt ? `Record the EMD exemption first (${e.reason}; EMD and Bid Security, GTE1)` : `Record the EMD of ₹${e.due.toLocaleString('en-IN')} first (EMD and Bid Security, GTE1)`, 409);
    }
    await db.query(`update gt_tender set status = $2, submitted_at = case when $2 = 'submitted' then now() else submitted_at end, go_note = coalesce($3, go_note), updated_at = now() where id = $1`, [t.id, to, str(b.note, 500) || null]);
    await audit(db, req, 'gt_tender', t.id, 'update', { status: t.status }, { status: to }); return { ok: true }; }));
  app.post('/api/tenders/:id/corrigenda', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const b: any = req.body || {};
    const what = str(b.what, 500); if (!what) throw new Bad('Say what the corrigendum changes'); const nd = istTime(b.new_due, 'new due date');
    const old = (await db.query(`select due_at from gt_tender where id = $1`, [t.id])).rows[0].due_at;
    await db.query(`insert into gt_corrigendum (tender_id, on_date, what, old_due, new_due, by_user) values ($1,$2,$3,$4,$5,$6)`, [t.id, isDate(b.on_date) ? b.on_date : todayIst(), what, nd ? old : null, nd, req.user.id]);
    if (nd) await db.query(`update gt_tender set due_at = $2, updated_at = now() where id = $1`, [t.id, nd]); return { ok: true }; }));
  app.post('/api/tenders/:id/tasks', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const b: any = req.body || {};
    const title = str(b.title, 200); if (!title) throw new Bad('Say what is to be done');
    const id = (await db.query(`insert into gt_task (tender_id, title, assignee_id, due_on) values ($1,$2,$3,$4) returning id`, [t.id, title, b.assignee_id || null, isDate(b.due_on) ? b.due_on : null])).rows[0].id; return { id }; }));
  app.put('/api/tenders/tasks/:task', h(async (req) => { edit(req); const c = companyOf(req);
    const r = await db.query(`update gt_task k set done = $3, done_at = case when $3 then now() end from gt_tender t where k.id = $1 and t.id = k.tender_id and t.company_id = $2`, [req.params.task, c, !!req.body?.done]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No such task', 404); return { ok: true }; }));
  app.put('/api/tenders/:id/go', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const b: any = req.body || {};
    const marks = (Array.isArray(b.marks) ? b.marks : []).slice(0, 20).map((m: any) => ({ name: str(m.name, 80), weight: Math.max(0, Math.min(5, Number(m.weight) || 0)), mark: Math.max(0, Math.min(5, Number(m.mark) || 0)) })).filter((m: any) => m.name);
    await db.query(`update gt_tender set go_marks = $2, go_note = $3, status = case when status = 'new' then 'evaluating' else status end, updated_at = now() where id = $1`, [t.id, JSON.stringify(marks), str(b.note, 500) || null]);
    return goScore(marks); }));

  // ---------- GEM-04 checklist, price ----------
  app.put('/api/tenders/:id/checklist', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const ls: any[] = Array.isArray(req.body?.lines) ? req.body.lines.slice(0, 60) : [];
    const docs = new Set((await db.query(`select id from gt_doc where company_id = $1`, [c])).rows.map((r: any) => r.id));
    const cl = await db.connect(); try { await cl.query('begin'); await cl.query(`delete from gt_check where tender_id = $1`, [t.id]); let k = 0;
      for (const l of ls) { const title = str(l.title, 200); if (!title) continue; if (l.doc_id && !docs.has(l.doc_id)) throw new Bad('Choose a document from the library');
        await cl.query(`insert into gt_check (tender_id, line_no, title, doc_id, required, done) values ($1,$2,$3,$4,$5,$6)`, [t.id, ++k, title, l.doc_id || null, l.required !== false, !!l.done || !!l.doc_id && l.done !== false]); }
      await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    return { ok: true }; }));
  /** Standard list filled from the library: the latest valid document of each kind is attached and ticked. */
  app.post('/api/tenders/:id/checklist/standard', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const s = await settings(db, c);
    if ((await db.query(`select 1 from gt_check where tender_id = $1`, [t.id])).rowCount) throw new Bad('The checklist already has lines', 409);
    const due = t.due_at ? t.due_at.slice(0, 10) : todayIst(); let k = 0;
    for (const [title, kind] of STD_CHECK) {
      if (kind === 'udyam' && !s.profile.udyam_no) continue; if (kind === 'mii_cert' && !t.mii_applies) continue; if (kind === 'turnover_ca' && !t.min_turnover) continue; if (kind === 'experience' && !t.min_experience) continue;
      const d = (await db.query(`select id from gt_doc where company_id = $1 and kind = $2 and (valid_to is null or valid_to >= $3) order by valid_to desc nulls first limit 1`, [c, kind, due])).rows[0];
      await db.query(`insert into gt_check (tender_id, line_no, title, doc_id, required, done) values ($1,$2,$3,$4,$5,$6)`, [t.id, ++k, title, d?.id ?? null, !['oem_auth', 'iso'].includes(kind), !!d]); }
    for (const x of ['Technical bid / compliance sheet', 'Price bid (BOQ / financial bid)']) await db.query(`insert into gt_check (tender_id, line_no, title, required) values ($1,$2,$3,true)`, [t.id, ++k, x]);
    return { lines: k }; }));
  app.put('/api/tenders/:id/price', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const b: any = req.body || {}; const s = await settings(db, c);
    const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 100).map((l: any) => ({ text: str(l.text, 150), qty: Number(l.qty) || 0, unit_cost: Number(l.unit_cost) || 0 })).filter((l: any) => l.text || l.qty);
    if (lines.some((l: any) => l.qty < 0 || l.unit_cost < 0)) throw new Bad('Quantities and costs cannot be negative');
    const p = { lines, margin_pct: b.margin_pct == null || b.margin_pct === '' ? s.margin_pct : Number(b.margin_pct), freight: Number(b.freight) || 0, other: Number(b.other) || 0, gst_rate: b.gst_rate == null || b.gst_rate === '' ? 18 : Number(b.gst_rate) };
    if (![0, 0.1, 0.25, 1.5, 3, 5, 12, 18, 28, 40].includes(p.gst_rate)) throw new Bad('Choose the GST rate');
    const calc = priceBuild(p); const quoted = b.quoted == null || b.quoted === '' ? calc.basic : r2(Number(b.quoted)); if (!(quoted >= 0)) throw new Bad('Give our price');
    await db.query(`update gt_tender set price = $2, quoted = $3, updated_at = now() where id = $1`, [t.id, JSON.stringify(p), quoted || null]);
    return { ...calc, quoted, quoted_margin: marginAt(quoted, calc.cost) }; }));

  // ---------- GEM-06 results, reverse auction, outcome ----------
  app.put('/api/tenders/:id/results', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const b: any = req.body || {};
    if (!['submitted', 'tech_open', 'fin_open', 'ra', 'won', 'lost'].includes(t.status)) throw new Bad('Results come after the bid is submitted', 409);
    const raw = (Array.isArray(b.bidders) ? b.bidders : []).slice(0, 60).map((x: any) => ({ name: str(x.name, 120), competitor_id: x.competitor_id || null, quoted: n(x.quoted), tech_ok: x.tech_ok !== false, mse: !!x.mse, is_us: !!x.is_us })).filter((x: any) => x.name || x.is_us);
    if (raw.filter((x: any) => x.is_us).length > 1) throw new Bad('Only one line is us');
    if (!raw.some((x: any) => x.is_us)) raw.unshift({ name: 'Us', competitor_id: null, quoted: t.quoted, tech_ok: b.tech_result !== 'disqualified', mse: false, is_us: true });
    const ranked: any[] = rankBids(raw.map((x: any) => ({ ...x, quoted: x.quoted == null ? null : Number(x.quoted) })));
    const cl = await db.connect(); let usRank: number | null = null, l1: number | null = null;
    try { await cl.query('begin'); await cl.query(`delete from gt_bidder where tender_id = $1`, [t.id]);
      for (const x of ranked) {
        let comp = x.competitor_id; if (!x.is_us && !comp && x.name) comp = (await cl.query(`insert into gt_competitor (company_id, name, mse) values ($1,$2,$3) on conflict (company_id, lower(name)) do update set mse = gt_competitor.mse or excluded.mse returning id`, [c, x.name, x.mse])).rows[0].id;
        if (comp && !(await cl.query(`select 1 from gt_competitor where id = $1 and company_id = $2`, [comp, c])).rowCount) throw new Bad('Choose the competitor');
        await cl.query(`insert into gt_bidder (tender_id, competitor_id, is_us, name, quoted, tech_ok, mse, rank) values ($1,$2,$3,$4,$5,$6,$7,$8)`, [t.id, x.is_us ? null : comp, x.is_us, x.is_us ? 'Us' : x.name, x.quoted, x.tech_ok, x.mse, x.rank]);
        if (x.is_us) usRank = x.rank; if (x.rank === 1 && x.quoted) l1 = x.quoted; }
      const tech = b.tech_result === 'disqualified' ? 'disqualified' : b.tech_result === 'qualified' ? 'qualified' : t.tech_result;
      const status = ['submitted', 'tech_open'].includes(t.status) && ranked.some((x: any) => x.quoted) ? 'fin_open' : t.status === 'submitted' ? 'tech_open' : t.status;
      await cl.query(`update gt_tender set our_rank = $2, l1_value = $3, tech_result = $4, status = $5, updated_at = now() where id = $1`, [t.id, usRank, l1, tech, status]);
      await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await audit(db, req, 'gt_tender', t.id, 'update', null, { our_rank: usRank, l1 }); return { our_rank: usRank, l1_value: l1 }; }));
  app.post('/api/tenders/:id/ra', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const b: any = req.body || {};
    if (!['submitted', 'tech_open', 'fin_open', 'ra'].includes(t.status)) throw new Bad('Reverse auction rounds are entered while the bid is open', 409);
    const our = r2(Number(b.our_price)); if (!(our > 0)) throw new Bad('Give our price in this round');
    const last = (await db.query(`select coalesce(max(round),0) r, min(our_price)::float low from gt_ra_round where tender_id = $1`, [t.id])).rows[0];
    if (last.low != null && our > last.low) throw new Bad(`In a reverse auction the price only comes down (last ₹${last.low.toLocaleString('en-IN')})`);
    await db.query(`insert into gt_ra_round (tender_id, round, our_price, l1_price, our_rank) values ($1,$2,$3,$4,$5)`, [t.id, last.r + 1, our, n(b.l1_price), n(b.our_rank)]);
    await db.query(`update gt_tender set status = 'ra', quoted = $2, our_rank = coalesce($3, our_rank), l1_value = coalesce($4, l1_value), updated_at = now() where id = $1`, [t.id, our, n(b.our_rank), n(b.l1_price)]);
    return { round: last.r + 1 }; }));
  app.post('/api/tenders/:id/outcome', h(async (req) => { edit(req); const c = companyOf(req); const t = await one(c, req.params.id); const b: any = req.body || {};
    const to = b.status === 'won' ? 'won' : b.status === 'lost' ? 'lost' : null; if (!to) throw new Bad('Won or lost?');
    const why = canMove(t.status, to); if (why) throw new Bad(why, 409);
    const reason = to === 'lost' ? ((LOSS as readonly string[]).includes(b.loss_reason) ? b.loss_reason : null) : null; if (to === 'lost' && !reason) throw new Bad('Give the reason it was lost');
    await db.query(`update gt_tender set status = $2, loss_reason = $3, result_note = $4, result_on = $5, our_rank = case when $2 = 'won' then coalesce(our_rank, 1) else our_rank end, updated_at = now() where id = $1`,
      [t.id, to, reason, str(b.note, 500) || null, isDate(b.date) ? b.date : todayIst()]);
    await audit(db, req, 'gt_tender', t.id, 'update', { status: t.status }, { status: to, reason }); return { ok: true }; }));
}
