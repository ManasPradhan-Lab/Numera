// AI-23 Peer benchmarks. With the owner's consent, the company's year figures (margins, days, current ratio, growth: no names,
// no amounts, turnover only as a band) go into a pool shared by the businesses on this Numera server, under a key that cannot be
// traced back. Each figure is compared with the middle half of similar businesses (same industry and turnover band, else same
// industry, else all), shown only when at least MIN_PEERS others are there. Withdrawing consent removes the company's figures.
import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, audit, h } from './common.ts';
import { aiJson, aiStatus } from '../lib/ai.ts';

type Db = pg.Pool | pg.PoolClient;
const SEE = ['owner', 'accountant', 'ca_reviewer', 'viewer'];
export const MIN_PEERS = 5;
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
export const INDUSTRY: Record<string, string> = { trade: 'Trading', mfg: 'Manufacturing', svc: 'Services', retail: 'Retail' };
export const BANDS: [string, number][] = [['Up to ₹1 crore', 1e7], ['₹1–5 crore', 5e7], ['₹5–25 crore', 25e7], ['₹25–100 crore', 1e9], ['Above ₹100 crore', Infinity]];
export const bandOf = (annual: number) => BANDS.find(([, top]) => annual <= top)![0];
/** better: which way is good for the business (neutral: neither, for example creditor days). */
export const METRICS: { key: string; name: string; unit: string; better: 'high' | 'low' | 'neutral'; note: string }[] = [
  { key: 'sales_growth', name: 'Sales growth', unit: '%', better: 'high', note: 'Revenue against the same period last year' },
  { key: 'gross_margin', name: 'Gross margin', unit: '%', better: 'high', note: 'Gross profit ÷ revenue' },
  { key: 'net_margin', name: 'Net margin', unit: '%', better: 'high', note: 'Profit before tax ÷ revenue' },
  { key: 'expense_ratio', name: 'Overheads', unit: '%', better: 'low', note: 'Other expenses ÷ revenue' },
  { key: 'debtor_days', name: 'Collection days', unit: 'days', better: 'low', note: 'How long customers take to pay' },
  { key: 'creditor_days', name: 'Payment days', unit: 'days', better: 'neutral', note: 'How long you take to pay suppliers' },
  { key: 'inventory_days', name: 'Stock days', unit: 'days', better: 'low', note: 'How long stock sits before it is sold' },
  { key: 'current_ratio', name: 'Current ratio', unit: '×', better: 'high', note: 'Current assets ÷ current liabilities' },
];
const secret = () => String(process.env.SESSION_SECRET || 'numera-local');
/** The pool key: a one-way hash of the company and year with this server's secret. */
export const poolKey = (company: string, fy: string) => createHash('sha256').update(`${secret()}|bench|${company}|${fy}`).digest('hex');

/** Quartiles by linear interpolation. */
export function quartiles(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b); const at = (p: number) => { const i = (s.length - 1) * p; const lo = Math.floor(i), hi = Math.ceil(i); return Math.round((s[lo] + (s[hi] - s[lo]) * (i - lo)) * 100) / 100; };
  return { p25: at(0.25), median: at(0.5), p75: at(0.75) };
}
/** UX-32: the marks shown are rounded (whole percent, 5 days, 0.1×), so a small group of peers cannot be read off them. */
export function coarse(q: { p25: number; median: number; p75: number }, unit: string) {
  const step = unit === '%' ? 1 : unit === 'days' ? 5 : 0.1; const r = (v: number) => Math.round(Math.round(v / step) * step * 10) / 10;
  return { p25: r(q.p25), median: r(q.median), p75: r(q.p75) };
}
export function standing(v: number | null, q: { p25: number; median: number; p75: number }, better: string) {
  if (v == null) return null;
  const pos = v < q.p25 ? 'below' : v > q.p75 ? 'above' : 'middle';
  if (better === 'neutral' || pos === 'middle') return { pos, word: pos === 'middle' ? 'In the middle half' : pos === 'above' ? 'Higher than most' : 'Lower than most', tone: pos === 'middle' ? 'ok' : 'info' };
  const good = (pos === 'above') === (better === 'high');
  return { pos, word: good ? 'Better than most' : 'Weaker than most', tone: good ? 'ok' : 'bad' };
}

/** UX-33: refreshes the pool rows of consenting companies, so peers see current figures even when nobody opens BM01. */
export let refreshPool: () => Promise<number> = async () => 0;

export function registerBenchmarks(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  const get = async (req: any, url: string) => {
    const x = await app.inject({ method: 'GET', url, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const b = x.body ? JSON.parse(x.body) : {}; if (x.statusCode !== 200) throw new Bad(b.error || `${url} failed`, x.statusCode); return b;
  };

  async function mine(req: any, c: string, to: string) {
    const fy = (await db.query(`select to_char(starts_on,'YYYY-MM-DD') s, to_char(ends_on,'YYYY-MM-DD') e, label from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, to])).rows[0];
    if (!fy) throw new Bad('No financial year covers that date');
    const co = (await db.query(`select industry, sub_industry from company where id = $1`, [c])).rows[0];
    const pl = await get(req, `/api/reports/profit-loss?from=${fy.s}&to=${to}`);
    const ratios = (await get(req, `/api/reports/ratios?from=${fy.s}&to=${to}`)).ratios;
    const R = (n: string) => ratios.find((r: any) => r.name === n)?.value ?? null;
    const head = (x: any, k: string) => x?.heads?.find((hd: any) => hd.key === k)?.amount ?? 0;
    const rev = head(pl, 'rev'); const days = Math.max(1, Math.round((Date.parse(to) - Date.parse(fy.s)) / 864e5) + 1);
    const prevRev = pl.previous ? head(pl.previous, 'rev') : 0;
    const pc = (n: number, d: number) => d ? Math.round(n / d * 10000) / 100 : null;
    const metrics: Record<string, number | null> = {
      sales_growth: prevRev > 0 ? pc(rev - prevRev, prevRev) : null, gross_margin: R('Gross profit margin'), net_margin: R('Net profit margin'), expense_ratio: pc(head(pl, 'oe'), rev),
      debtor_days: R('Debtor days'), creditor_days: R('Creditor days'), inventory_days: R('Inventory days'), current_ratio: R('Current ratio'),
    };
    return { fy, industry: co?.industry || 'trade', sub_industry: co?.sub_industry || null, band: bandOf(rev * 365 / days), days, revenue: rev, metrics, usable: rev > 0 && days >= 28 };
  }

  async function contribute(c: string, m: any) {
    const key = poolKey(c, m.fy.label);
    if (!m.usable) { await db.query('delete from benchmark_pool where key = $1', [key]); return false; }
    await db.query(`insert into benchmark_pool (key, industry, band, fy, metrics) values ($1,$2,$3,$4,$5)
      on conflict (key) do update set industry = excluded.industry, band = excluded.band, metrics = excluded.metrics, updated_at = now()`, [key, m.industry, m.band, m.fy.label, JSON.stringify(m.metrics)]);
    return true;
  }

  async function compare(c: string, m: any) {
    const own = poolKey(c, m.fy.label);
    const pool = (await db.query(`select industry, band, metrics from benchmark_pool where fy = $1 and key <> $2`, [m.fy.label, own])).rows;
    const scopes: [string, (p: any) => boolean][] = [[`${INDUSTRY[m.industry] || m.industry}, ${m.band}`, p => p.industry === m.industry && p.band === m.band],
      [`${INDUSTRY[m.industry] || m.industry}, all sizes`, p => p.industry === m.industry], ['All businesses', () => true]];
    return METRICS.map(x => {
      for (const [scope, f] of scopes) {
        const vals = pool.filter(f).map((p: any) => p.metrics?.[x.key]).filter((v: any) => typeof v === 'number' && Number.isFinite(v));
        if (vals.length >= MIN_PEERS) { const q = quartiles(vals); return { ...x, you: m.metrics[x.key], scope, n: vals.length, ...coarse(q, x.unit), standing: standing(m.metrics[x.key], q, x.better) }; }
      }
      return { ...x, you: m.metrics[x.key], scope: null, n: 0, p25: null, median: null, p75: null, standing: null };
    });
  }

  // Runs as the owner who gave consent (a five-minute session made for the run and removed after), only while they still own the company.
  refreshPool = async () => {
    const rows = (await db.query(`select c.company_id, c.given_by from benchmark_consent c join user_company uc on uc.company_id = c.company_id and uc.user_id = c.given_by
      join role r on r.id = uc.role_id and r.code = 'owner'`)).rows;
    const to = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); let n = 0;
    for (const x of rows) {
      const tok = randomBytes(32).toString('base64url'); const hash = createHash('sha256').update(tok).digest('hex');
      await db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '5 minutes')`, [hash, x.given_by, x.company_id]);
      try { if (await contribute(x.company_id, await mine({ headers: { cookie: 'nm_sid=' + tok } }, x.company_id, to))) n++; }
      catch (e) { app.log.warn({ company: x.company_id, err: String(e) }, 'benchmark refresh skipped'); }
      finally { await db.query('delete from app_session where token_hash = $1', [hash]); }
    }
    // UX-34: rows of companies that no longer consent or no longer exist (the key cannot be traced back, so keep only known keys).
    const live = (await db.query(`select c.company_id, f.label from benchmark_consent c join fiscal_year f on f.company_id = c.company_id`)).rows.map((r: any) => poolKey(r.company_id, r.label));
    await db.query('delete from benchmark_pool where not (key = any($1::text[]))', [live]);
    return n;
  };
  if (opts.scheduler) {
    const tick = () => refreshPool().then(n => n && app.log.info({ benchmarks: n }, 'benchmark pool refreshed')).catch(e => app.log.error(e));
    setTimeout(tick, 5 * 60_000).unref(); setInterval(tick, 24 * 3600_000).unref();
  }

  app.get('/api/benchmarks', h(async (req) => {
    const c = companyOf(req); if (!SEE.includes(req.user.role)) throw new Bad('Your role cannot see this', 403);
    const to = isDate(req.query?.to) ? req.query.to : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const consent = (await db.query(`select to_char(c.given_at at time zone 'Asia/Kolkata','YYYY-MM-DD') given_on, u.name given_by from benchmark_consent c left join app_user u on u.id = c.given_by where c.company_id = $1`, [c])).rows[0] || null;
    const m = await mine(req, c, to);
    let shared = false; if (consent) shared = await contribute(c, m);
    const rows = consent ? await compare(c, m) : METRICS.map(x => ({ ...x, you: m.metrics[x.key], scope: null, n: 0, p25: null, median: null, p75: null, standing: null }));
    const peers = consent ? (await db.query(`select count(*)::int n from benchmark_pool where fy = $1 and industry = $2 and key <> $3`, [m.fy.label, m.industry, poolKey(c, m.fy.label)])).rows[0].n : null;
    const st = await aiStatus(db, c);
    return { to, fy: m.fy.label, industry: INDUSTRY[m.industry] || m.industry, band: m.band, days: m.days, consent, shared, usable: m.usable, peers, min_peers: MIN_PEERS, rows, ai: { ready: st.ready && !!consent, reason: consent ? st.reason : 'Share your figures first to compare.' } };
  }));

  // Consent: owner only. Withdrawing removes the company's figures for every year.
  app.post('/api/benchmarks/consent', h(async (req) => {
    const c = companyOf(req); if (req.user.role !== 'owner') throw new Bad('Only the owner can decide whether to share the company’s figures', 403);
    const give = req.body?.give === true;
    if (give) await db.query(`insert into benchmark_consent (company_id, given_by) values ($1,$2) on conflict (company_id) do update set given_by = excluded.given_by, given_at = now()`, [c, req.user.id]);
    else {
      await db.query(`delete from benchmark_consent where company_id = $1`, [c]);
      const fys = (await db.query(`select label from fiscal_year where company_id = $1`, [c])).rows.map((r: any) => poolKey(c, r.label));
      await db.query(`delete from benchmark_pool where key = any($1)`, [fys]);
    }
    await audit(db, req, 'benchmark_consent', c, give ? 'insert' : 'delete', null, { give });
    return { consent: give };
  }));

  // What the comparison means and what to try (AI), from the comparison only.
  app.post('/api/benchmarks/explain', h(async (req) => {
    const c = companyOf(req); if (!SEE.includes(req.user.role)) throw new Bad('Your role cannot see this', 403);
    if (!(await db.query(`select 1 from benchmark_consent where company_id = $1`, [c])).rowCount) throw new Bad('Share your figures first to compare.');
    const to = isDate(req.query?.to) ? req.query.to : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const m = await mine(req, c, to); const rows = await compare(c, m);
    const facts = { industry: INDUSTRY[m.industry], sub_industry: m.sub_industry, band: m.band, fy: m.fy.label, days_into_year: m.days,
      figures: rows.map(r => ({ name: r.name, unit: r.unit, good_when: r.better, you: r.you, peers: r.n ? { scope: r.scope, count: r.n, p25: r.p25, median: r.median, p75: r.p75 } : null })) };
    const { out } = await aiJson<any>(db, req, 'benchmarks', {
      system: `You explain to the owner of an Indian small business how its figures compare with similar businesses, from the comparison given.
Plain words, short sentences, no jargon. Use only the figures given. Where peers are missing, say so rather than guess. A part-year is less reliable for days figures: say so when days_into_year is under 180.
Give at most three practical things to try, each tied to a figure (for example collection days: send reminders earlier, offer a small discount for early payment).`,
      content: [{ type: 'text', text: JSON.stringify(facts) }], effort: 'low',
      schema: { type: 'object', additionalProperties: false, required: ['headline', 'reading', 'try'], properties: { headline: { type: 'string' }, reading: { type: 'array', items: { type: 'string' } },
        try: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['figure', 'action'], properties: { figure: { type: 'string' }, action: { type: 'string' } } } } } },
    });
    return { explain: out };
  }));
}
