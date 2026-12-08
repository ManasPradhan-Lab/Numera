// MKT-08 Surveys and NPS: a public page for each survey (anonymous link or a personal link from an email, which ties the
// answer to the contact), NPS, satisfaction (1-5), choice and text questions. Answers tag the contact, can start a
// journey, and a low score makes a CRM call task. Results: NPS, spread of scores, each question, comments.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { isUuid, sha } from './common.ts';
import { cleanTags } from './audience.ts';
import { enrollFor } from './journeys.ts';
import { crmTask } from './sources.ts';

type Db = pg.Pool | pg.PoolClient;
type Q = { id: string; type: 'nps' | 'rating' | 'choice' | 'multi' | 'text'; text: string; options?: string[]; required?: boolean };
export const QTYPES = { nps: 'Score 0-10 (would you recommend us)', rating: 'Rating 1-5', choice: 'Pick one', multi: 'Pick any', text: 'Written answer' };
export const STARTER: Record<string, Q[]> = {
  nps: [{ id: 'q1', type: 'nps', text: 'How likely are you to recommend {{company}} to a friend or business colleague?', required: true }, { id: 'q2', type: 'text', text: 'What is the main reason for your score?' }],
  csat: [{ id: 'q1', type: 'rating', text: 'How satisfied are you with {{company}}?', required: true }, { id: 'q2', type: 'text', text: 'What could we do better?' }],
  custom: [{ id: 'q1', type: 'choice', text: 'Which of these do you buy from us most?', options: ['Option 1', 'Option 2'], required: true }],
};
export const ipHash = (req: any) => sha('mkt:' + String(req.headers['x-forwarded-for'] ?? req.ip ?? '').split(',')[0].trim()).slice(0, 24);

export function cleanQuestions(v: unknown): Q[] {
  if (!Array.isArray(v) || !v.length) throw new Bad('Add at least one question'); if (v.length > 20) throw new Bad('At most 20 questions');
  return v.map((q: any, i): Q => {
    const at = `Question ${i + 1}`; const type = q?.type; if (!(type in QTYPES)) throw new Bad(`${at}: choose its kind`);
    const text = str(q.text, 300); if (!text) throw new Bad(`${at}: write the question`);
    const out: Q = { id: 'q' + (i + 1), type, text, required: !!q.required };
    if (type === 'choice' || type === 'multi') { const o = [...new Set((Array.isArray(q.options) ? q.options : String(q.options ?? '').split('\n')).map((x: any) => str(x, 100)).filter(Boolean))] as string[];
      if (o.length < 2 || o.length > 12) throw new Bad(`${at}: give 2 to 12 choices`); out.options = o; }
    return out;
  });
}
/** Checks one set of answers against the questions. Returns the clean answers, the score and the first written answer. */
export function cleanAnswers(qs: Q[], a: any) {
  const out: Record<string, any> = {}; let score: number | null = null, comment: string | null = null;
  for (const q of qs) {
    const v = a?.[q.id]; const empty = v == null || v === '' || (Array.isArray(v) && !v.length);
    if (empty) { if (q.required) throw new Bad(`Please answer: ${q.text}`); continue; }
    if (q.type === 'nps' || q.type === 'rating') { const n = Number(v); const [lo, hi] = q.type === 'nps' ? [0, 10] : [1, 5]; if (!Number.isInteger(n) || n < lo || n > hi) throw new Bad(`Choose ${lo} to ${hi}`); out[q.id] = n; if (score == null) score = n; }
    else if (q.type === 'choice') { if (!q.options!.includes(String(v))) throw new Bad('Pick one of the choices'); out[q.id] = String(v); }
    else if (q.type === 'multi') { const arr = (Array.isArray(v) ? v : [v]).map(String); if (arr.some(x => !q.options!.includes(x))) throw new Bad('Pick from the choices'); out[q.id] = [...new Set(arr)]; }
    else { const t = str(v, 1000); if (t) { out[q.id] = t; comment ??= t; } }
  }
  return { answers: out, score, comment };
}
const npsOf = (scores: number[]) => { const n = scores.length; if (!n) return null; const p = scores.filter(s => s >= 9).length, d = scores.filter(s => s <= 6).length; return { score: Math.round((p - d) * 100 / n), promoters: p, passives: n - p - d, detractors: d, answers: n }; };
const low = (qs: Q[], score: number | null) => score != null && (qs.find(q => q.type === 'nps' || q.type === 'rating')?.type === 'nps' ? score <= 6 : score <= 2);

export async function surveyResults(db: Db, sv: any) {
  const rows = (await db.query(`select a.answers, a.score, a.comment, to_char(a.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, k.name, k.email, k.phone from mkt_survey_answer a left join mkt_contact k on k.id = a.contact_id where a.survey_id = $1 order by a.created_at desc limit 5000`, [sv.id])).rows;
  const qs: Q[] = sv.questions;
  const per = qs.map(q => {
    const vals = rows.map(r => r.answers[q.id]).filter(v => v != null);
    if (q.type === 'nps') { const spread = Array.from({ length: 11 }, (_, i) => vals.filter(v => v === i).length); return { ...q, answered: vals.length, nps: npsOf(vals), spread }; }
    if (q.type === 'rating') { const spread = Array.from({ length: 5 }, (_, i) => vals.filter(v => v === i + 1).length); return { ...q, answered: vals.length, average: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) * 10 / vals.length) / 10 : null, satisfied: vals.length ? Math.round(vals.filter(v => v >= 4).length * 100 / vals.length) : null, spread }; }
    if (q.type === 'choice' || q.type === 'multi') return { ...q, answered: vals.length, counts: q.options!.map(o => ({ option: o, n: vals.filter(v => Array.isArray(v) ? v.includes(o) : v === o).length })) };
    return { ...q, answered: vals.length, texts: rows.filter(r => r.answers[q.id]).slice(0, 200).map(r => ({ text: r.answers[q.id], name: r.name ?? 'Anonymous', at: r.at })) };
  });
  const npsQ = per.find((q: any) => q.type === 'nps') as any;
  return { answers: rows.length, named: rows.filter(r => r.name).length, nps: npsQ?.nps ?? null, questions: per, rows };
}

export function registerMktSurveys(app: FastifyInstance, db: pg.Pool) {
  const svOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No survey like that', 404);
    const s = (await db.query(`select * from mkt_survey where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!s) throw new Bad('No survey like that', 404); return s; };
  const fields = (b: any, old: any = {}) => {
    const name = str(b.name ?? old.name, 120); if (!name) throw new Bad('Give the survey a name');
    const kind = String(b.kind ?? old.kind ?? 'nps'); if (!STARTER[kind]) throw new Bad('Choose NPS, satisfaction or your own questions');
    const questions = cleanQuestions(b.questions ?? old.questions ?? STARTER[kind]);
    const closes = b.closes_on === undefined ? old.closes_on ?? null : b.closes_on || null; if (closes && !/^\d{4}-\d{2}-\d{2}$/.test(String(closes))) throw new Bad('Closing date is not a date');
    const tag = b.tag_answered === undefined ? old.tag_answered ?? null : (b.tag_answered ? cleanTags([b.tag_answered])[0] : null);
    return { name, kind, questions, title: str(b.title ?? old.title ?? name, 200) || name, intro: str(b.intro ?? old.intro ?? '', 1000) || null, thanks: str(b.thanks ?? old.thanks ?? '', 500) || null,
      closes_on: closes, tag_answered: tag, detractor_task: b.detractor_task === undefined ? old.detractor_task ?? true : !!b.detractor_task };
  };
  const view = (s: any, base: string) => ({ ...s, closes_on: s.closes_on ? new Date(s.closes_on).toLocaleDateString('en-CA') : null, link: `${base}/#/survey/${s.token}`, email_link: `${base}/#/survey/${s.token}.{{contact_key}}` });
  const base = (req: any) => `${req.protocol}://${req.headers.host}`;

  app.get('/api/mkt/surveys', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select s.id, s.name, s.kind, s.status, to_char(s.closes_on,'YYYY-MM-DD') closes_on, count(a.id)::int answers,
        case when count(a.score) filter (where s.kind = 'nps') > 0 then round((count(*) filter (where a.score >= 9) - count(*) filter (where a.score <= 6)) * 100.0 / count(a.score))::int end nps,
        round(avg(a.score) filter (where s.kind = 'csat'), 1)::float rating
      from mkt_survey s left join mkt_survey_answer a on a.survey_id = s.id where s.company_id = $1 group by s.id order by s.created_at desc`, [c])).rows;
    return { types: QTYPES, starters: STARTER, rows }; }));
  app.get('/api/mkt/surveys/:id', h(async (req) => { const c = companyOf(req); const s = await svOf(c, req.params.id); return { ...view(s, base(req)), results: await surveyResults(db, s) }; }));
  app.post('/api/mkt/surveys', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v = fields(req.body || {});
    const id = (await db.query(`insert into mkt_survey (company_id, name, kind, title, intro, thanks, questions, closes_on, tag_answered, detractor_task, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [c, v.name, v.kind, v.title, v.intro, v.thanks, JSON.stringify(v.questions), v.closes_on, v.tag_answered, v.detractor_task, req.user?.id ?? null])).rows[0].id;
    await audit(db, req, 'mkt_survey', id, 'insert', null, { name: v.name, kind: v.kind }); return { id }; }));
  app.put('/api/mkt/surveys/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await svOf(c, req.params.id); const b: any = req.body || {};
    const v = fields(b, s);
    const has = (await db.query(`select 1 from mkt_survey_answer where survey_id = $1 limit 1`, [s.id])).rows[0];
    if (has && JSON.stringify(v.questions.map(q => [q.id, q.type, q.options])) !== JSON.stringify((s.questions as Q[]).map(q => [q.id, q.type, q.options])))
      throw new Bad('People have answered: the wording can change, but not the kind, order or choices of questions. Make a copy for a new set.', 409);
    const status = ['draft', 'open', 'closed'].includes(b.status) ? b.status : s.status;
    await db.query(`update mkt_survey set name=$2, kind=$3, title=$4, intro=$5, thanks=$6, questions=$7, closes_on=$8, tag_answered=$9, detractor_task=$10, status=$11, updated_at=now() where id=$1`,
      [s.id, v.name, v.kind, v.title, v.intro, v.thanks, JSON.stringify(v.questions), v.closes_on, v.tag_answered, v.detractor_task, status]);
    await audit(db, req, 'mkt_survey', s.id, 'update', { status: s.status }, { status }); return { ok: true }; }));
  app.delete('/api/mkt/surveys/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const s = await svOf(c, req.params.id);
    if ((await db.query(`select 1 from mkt_survey_answer where survey_id = $1 limit 1`, [s.id])).rows[0]) throw new Bad('People have answered: close it instead, to keep the answers', 409);
    await db.query(`delete from mkt_survey where id = $1`, [s.id]); await audit(db, req, 'mkt_survey', s.id, 'delete', { name: s.name }, null); return { ok: true }; }));

  // ---------- public page ----------
  const open = async (param: string) => {
    const [tok, key] = String(param).split('.');
    const s = /^[0-9a-f]{32}$/.test(tok) ? (await db.query(`select s.*, co.name company from mkt_survey s join company co on co.id = s.company_id where s.token = $1`, [tok])).rows[0] : null;
    if (!s || s.status === 'draft' || !(await moduleOn(db, s.company_id, 'marketing'))) throw new Bad('This survey is not there', 404);
    const k = key && /^[0-9a-f]{32}$/.test(key) ? (await db.query(`select id, name, lead_id, ledger_id from mkt_contact where unsub_token = $1 and company_id = $2`, [key, s.company_id])).rows[0] : null;
    const closed = s.status === 'closed' || (s.closes_on && new Date(s.closes_on).toLocaleDateString('en-CA') < new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
    return { s, k, closed };
  };
  const fill = (t: string, co: string) => String(t ?? '').replace(/\{\{\s*company\s*\}\}/g, co);
  app.get('/api/mkt-pub/survey/:token', h(async (req) => { const { s, k, closed } = await open(req.params.token);
    const prev = k ? (await db.query(`select answers from mkt_survey_answer where survey_id = $1 and contact_id = $2`, [s.id, k.id])).rows[0]?.answers ?? null : null;
    return { company: s.company, title: fill(s.title, s.company), intro: fill(s.intro, s.company), closed, name: k?.name?.split(/\s+/)[0] ?? null, previous: prev,
      questions: (s.questions as Q[]).map(q => ({ ...q, text: fill(q.text, s.company) })) }; }));
  app.post('/api/mkt-pub/survey/:token', h(async (req) => { const { s, k, closed } = await open(req.params.token);
    if (closed) throw new Bad('This survey is closed. Thank you.', 409);
    const ip = ipHash(req);
    if (!k && (await db.query(`select count(*)::int n from mkt_survey_answer where survey_id = $1 and ip_hash = $2 and created_at > now() - interval '1 hour'`, [s.id, ip])).rows[0].n >= 20) throw new Bad('Too many answers from here. Try later.', 429);
    const a = cleanAnswers(s.questions, (req.body as any)?.answers);
    let isNew = true;
    if (k) { const r = await db.query(`insert into mkt_survey_answer (survey_id, contact_id, answers, score, comment, ip_hash) values ($1,$2,$3,$4,$5,$6)
        on conflict (survey_id, contact_id) where contact_id is not null do update set answers = $3, score = $4, comment = $5, updated_at = now() returning (xmax = 0) inserted`, [s.id, k.id, JSON.stringify(a.answers), a.score, a.comment, ip]);
      isNew = r.rows[0].inserted; }
    else await db.query(`insert into mkt_survey_answer (survey_id, answers, score, comment, ip_hash) values ($1,$2,$3,$4,$5)`, [s.id, JSON.stringify(a.answers), a.score, a.comment, ip]);
    if (k && isNew) {
      if (s.tag_answered) await db.query(`update mkt_contact set tags = array(select distinct unnest(tags || array[$2]::text[])), updated_at = now() where id = $1`, [k.id, s.tag_answered]);
      if (s.detractor_task && low(s.questions, a.score) && (k.lead_id || k.ledger_id) && await moduleOn(db, s.company_id, 'crm'))
        await crmTask(db, s.company_id, k, `Low survey score ${a.score} on "${s.name}": call back`, 'call', 1);
      await enrollFor(db, s.company_id, 'survey', s.id, k.id);
    }
    return { ok: true, thanks: fill(s.thanks || 'Thank you for your answers.', s.company) }; }));
}
