// SUB-09 Customer self-service. On the customer portal (the private link of SAL-13) the customer sees their subscriptions,
// what the next bill will be and their usage, and asks for a change of plan or quantity, a pause, a resume or a cancellation.
// Requests wait for the team (SSR1), or are applied on their own when the company allows it and they cannot touch a billed
// period (next period, at renewal, end of period). Hosted sign-up pages (/#/subscribe/<key>) let a new customer pick a plan;
// the team checks and makes the customer and the subscription, or Numera does it straight away.
// Public routes check the module is on for the company (CON-03) and go through the same core routes as the team's screens.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, GSTIN, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { books, type As } from './books.ts';
import { PERIODS, loadSub, settle } from './core.ts';
import { gstinProblem } from '../../../shared/gstin.ts';
import { addDays, isDate, perPeriod, planAmount, r2, r3, type Plan } from './calc.ts';

export const SUBS_PORTAL_OPEN = ['/api/subs-portal/v/:token', '/api/subs-portal/v/:token/request', '/api/subs-portal/v/:token/request/:id/withdraw', '/api/subs-portal/s/:key'];
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const isUuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);
const KINDS: Record<string, string> = { change: 'Change plan', pause: 'Pause', resume: 'Resume', cancel: 'Cancel' };
const WHEN: Record<string, string> = { next_period: 'from the next period', renewal: 'at renewal', now: 'now', period_end: 'at the end of the period', term_end: 'at the end of the term' };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function registerSubsPortal(app: FastifyInstance, db: pg.Pool, opts: { moduleOn: (c: string) => Promise<boolean> }) {
  const B = books(app, db);
  const setOf = async (c: string) => (await db.query(`select self_service, self_auto, run_as from sub_setting where company_id = $1`, [c])).rows[0] ?? { self_service: true, self_auto: false, run_as: null };
  /** A user of the company who may make sales invoices, for what Numera does on its own. */
  const runner = async (c: string) => { const s = await setOf(c);
    return (await db.query(`select u.id from app_user u join user_company uc on uc.user_id = u.id and uc.company_id = $1 join role r on r.id = uc.role_id
      where u.status = 'active' and r.code in ('owner','accountant','sales') order by (u.id = $2) desc nulls last, (r.code = 'owner') desc limit 1`, [c, s.run_as])).rows[0]?.id as string | undefined; };

  // ---------- applying a request (team or automatic) ----------
  const currentLines = async (sub: string) => (await db.query(`select plan_id, qty::float qty, price::float price from sub_line where subscription_id = $1 and to_date is null`, [sub])).rows;
  async function apply(as: As, r: any, over: any = {}) {
    const d = r.detail || {}; const sid = r.subscription_id;
    if (r.kind === 'change') { const had = new Map((await currentLines(sid)).map(l => [l.plan_id, l.price]));
      return B.call(as, 'POST', `/api/subs/${sid}/change`, { when: over.when || d.when, credit: over.credit, lines: d.lines.map((l: any) => ({ plan_id: l.plan_id, qty: l.qty, price: had.get(l.plan_id) ?? null })) }); }
    if (r.kind === 'pause') return B.call(as, 'POST', `/api/subs/${sid}/pause`, { reason: r.reason || 'Asked by the customer' });
    if (r.kind === 'resume') return B.call(as, 'POST', `/api/subs/${sid}/resume`, {});
    return B.call(as, 'POST', `/api/subs/${sid}/cancel`, { when: over.when || d.when, credit: over.credit ?? false, reason: r.reason || 'Asked by the customer' });
  }
  const safe = (r: any) => r.kind !== 'change' || r.detail?.when !== 'now';

  // ---------- the customer's side ----------
  const linkOf = async (token: string) => {
    if (!/^[A-Za-z0-9_-]{30,60}$/.test(token || '')) throw new Bad('This link is not valid', 404);
    const l = (await db.query(`select p.company_id, p.ledger_id, p.revoked_at, to_char(p.expires_on,'YYYY-MM-DD') expires from portal_link p where p.token_hash = $1`, [hash(token)])).rows[0];
    if (!l || l.revoked_at) throw new Bad('This link is not valid or has been withdrawn. Ask for a new one.', 404);
    if (l.expires < todayIst()) throw new Bad('This link has expired. Ask for a new one.', 410);
    if (!(await opts.moduleOn(l.company_id)) || !(await setOf(l.company_id)).self_service) throw new Bad('Subscriptions are not shown here', 404);
    return l as { company_id: string; ledger_id: string };
  };
  const mySub = async (L: any, id: any) => { const s = isUuid(id) ? (await db.query(`select id from sub_subscription where id = $1 and company_id = $2 and customer_id = $3`, [id, L.company_id, L.ledger_id])).rows[0] : null;
    if (!s) throw new Bad('That subscription is not yours', 404); return loadSub(db, L.company_id, s.id); };

  app.get('/api/subs-portal/v/:token', h(async (req) => {
    const L = await linkOf(req.params.token); const c = L.company_id; await settle(db, c); const on = todayIst();
    const subs = (await db.query(`select s.id, s.number, s.status, s.period_months, s.bill_timing, to_char(s.start_date,'YYYY-MM-DD') start_date, to_char(s.trial_end,'YYYY-MM-DD') trial_end, to_char(s.term_end,'YYYY-MM-DD') term_end,
        s.auto_renew, to_char(s.billed_until,'YYYY-MM-DD') billed_until, to_char(s.cancel_at,'YYYY-MM-DD') cancel_at, to_char(s.pause_from,'YYYY-MM-DD') pause_from
      from sub_subscription s where s.company_id = $1 and s.customer_id = $2 and s.status not in ('expired') order by s.start_date desc`, [c, L.ledger_id])).rows;
    const out = [];
    for (const s of subs) {
      const lines = (await db.query(`select sl.plan_id, p.name, p.kind, p.pricing, p.tiers, p.period_months, p.unit_name, p.included_units::float included_units, p.min_charge::float min_charge, p.price::float plan_price, sl.qty::float qty, coalesce(sl.price, p.price)::float price
        from sub_line sl join sub_plan p on p.id = sl.plan_id where sl.subscription_id = $1 and sl.to_date is null order by p.kind, p.name`, [s.id])).rows;
      const usage = (await db.query(`select p.name, to_char(u.on_date,'YYYY-MM-DD') on_date, u.qty::float qty, u.reading::float reading from sub_usage u join sub_plan p on p.id = u.plan_id
        where u.subscription_id = $1 and u.on_date >= $2 order by u.on_date desc limit 20`, [s.id, addDays(on, -62)])).rows;
      const next = s.billed_until && ['active', 'trial'].includes(s.status) && !(s.cancel_at && s.billed_until >= s.cancel_at) && !(s.pause_from && s.billed_until >= s.pause_from) ? s.billed_until : null;
      out.push({ ...s, period: PERIODS[s.period_months], next_bill: next,
        per_period: r2(lines.filter(l => l.pricing !== 'metered').reduce((a, l) => a + planAmount(l as Plan, l.qty, l.price), 0)),
        lines: lines.map(l => ({ plan_id: l.plan_id, name: l.name, kind: l.kind, pricing: l.pricing, qty: l.qty, unit_name: l.unit_name, price: l.price, amount: l.pricing === 'metered' ? null : planAmount(l as Plan, l.qty, l.price), included_units: l.included_units })),
        usage });
    }
    const plans = (await db.query(`select p.id, p.name, p.kind, p.pricing, p.price::float price, p.tiers, p.period_months, p.unit_name, p.description from sub_plan p where p.company_id = $1 and p.active order by p.kind, p.period_months, p.name`, [c])).rows
      .map(p => ({ ...p, period: PERIODS[p.period_months], per_month: p.pricing === 'metered' ? null : perPeriod(p as Plan, 1, 1) }));
    const requests = (await db.query(`select r.id, s.number, r.kind, r.detail, r.reason, r.status, r.reply, to_char(r.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') asked_on
      from sub_request r join sub_subscription s on s.id = r.subscription_id where r.company_id = $1 and s.customer_id = $2 order by r.created_at desc limit 20`, [c, L.ledger_id])).rows;
    return { subscriptions: out, plans, requests: requests.map(r => ({ ...r, what: describe(r, plans) })) };
  }));

  const describe = (r: any, plans: any[]) => { const d = r.detail || {};
    if (r.kind === 'change') return `${(d.lines || []).map((l: any) => `${plans.find(p => p.id === l.plan_id)?.name ?? 'plan'}${l.qty !== 1 ? ' × ' + l.qty : ''}`).join(', ')} ${WHEN[d.when] ?? ''}`.trim();
    if (r.kind === 'cancel') return `Cancel ${WHEN[d.when] ?? ''}`.trim(); return KINDS[r.kind]; };

  app.post('/api/subs-portal/v/:token/request', h(async (req) => {
    const L = await linkOf(req.params.token); const c = L.company_id; const b: any = req.body || {}; const s = await mySub(L, b.subscription_id);
    const kind = b.kind; if (!KINDS[kind]) throw new Bad('Choose what you want to do');
    if ((await db.query(`select 1 from sub_request where subscription_id = $1 and status = 'pending'`, [s.id])).rowCount) throw new Bad('A request for this subscription is already with us. Wait for it, or withdraw it first.');
    const reason = str(b.reason, 300) || null; let detail: any = {};
    if (kind === 'change') {
      if (!['active', 'trial', 'paused'].includes(s.status) || s.cancel_at) throw new Bad(`The subscription is ${s.cancel_at ? 'set to end' : s.status}: it cannot be changed`);
      const when = ['next_period', 'renewal'].includes(b.when) ? b.when : 'next_period'; if (when === 'renewal' && !s.term_end) throw new Bad('It has no fixed term: change it from the next period');
      const lines: any[] = []; for (const l of Array.isArray(b.lines) ? b.lines : []) { if (!l?.plan_id) continue;
        const p = isUuid(l.plan_id) ? (await db.query(`select id, name, kind, pricing, period_months from sub_plan where id = $1 and company_id = $2 and active`, [l.plan_id, c])).rows[0] : null;
        if (!p) throw new Bad('Choose a plan from the list'); if (p.period_months !== s.period_months) throw new Bad(`${p.name} is billed ${PERIODS[p.period_months].toLowerCase()}: ask us to move you to it`);
        const qty = r3(Number(l.qty ?? 1)); if (!(qty > 0 && qty <= 100000)) throw new Bad(`${p.name}: give the quantity`); if (['flat', 'metered'].includes(p.pricing) && qty !== 1) throw new Bad(`${p.name}: quantity is 1`);
        if (lines.some(x => x.plan_id === p.id)) throw new Bad(`${p.name} is there twice`); lines.push({ plan_id: p.id, qty, kind: p.kind }); }
      if (!lines.some(l => l.kind === 'plan')) throw new Bad('Keep at least one plan');
      const now = await currentLines(s.id); if (now.length === lines.length && lines.every(l => now.some(n => n.plan_id === l.plan_id && n.qty === l.qty))) throw new Bad('That is what you have now');
      detail = { when, lines: lines.map(({ plan_id, qty }) => ({ plan_id, qty })) };
    } else if (kind === 'pause') { if (!['active', 'trial'].includes(s.status) || s.pause_from || s.cancel_at) throw new Bad('It cannot be paused now'); }
    else if (kind === 'resume') { if (!s.pause_from) throw new Bad('It is not paused'); }
    else { if (s.cancel_at || ['cancelled', 'expired'].includes(s.status)) throw new Bad('It is already set to end');
      const when = b.when === 'term_end' && s.term_end ? 'term_end' : 'period_end'; detail = { when }; if (!reason) throw new Bad('Tell us why you are leaving'); }
    const r = (await db.query(`insert into sub_request (company_id, subscription_id, kind, detail, reason) values ($1,$2,$3,$4,$5) returning *`, [c, s.id, kind, detail, reason])).rows[0];
    let applied = false;
    const set = await setOf(c);
    if (set.self_auto && safe(r)) { const u = await runner(c);
      if (u) { try { const res = await B.asUser(u, c, as => apply(as, r)); await db.query(`update sub_request set status = 'applied', result = $2, decided_at = now() where id = $1`, [r.id, res ?? {}]); applied = true; }
        catch (e: any) { await db.query(`update sub_request set error = $2 where id = $1`, [r.id, String(e.message).slice(0, 300)]); } } }
    return { id: r.id, status: applied ? 'applied' : 'pending', message: applied ? 'Done. The change shows on your subscription.' : 'Thank you. We have your request and will confirm it shortly.' };
  }));
  app.post('/api/subs-portal/v/:token/request/:id/withdraw', h(async (req) => {
    const L = await linkOf(req.params.token); const r = isUuid(req.params.id) ? (await db.query(`update sub_request r set status = 'withdrawn', decided_at = now() from sub_subscription s
      where r.id = $1 and s.id = r.subscription_id and s.customer_id = $2 and r.company_id = $3 and r.status = 'pending' returning r.id`, [req.params.id, L.ledger_id, L.company_id])).rows[0] : null;
    if (!r) throw new Bad('No pending request like that', 404); return { ok: true }; }));

  // ---------- the team's side: requests ----------
  app.get('/api/subs/requests', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const plans = (await db.query(`select id, name from sub_plan where company_id = $1`, [c])).rows;
    const rows = (await db.query(`select r.id, r.subscription_id, s.number, l.name customer, r.kind, r.detail, r.reason, r.status, r.reply, r.error, r.result, to_char(r.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') asked_at,
        to_char(r.decided_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') decided_at, u.name decided_by, to_char(s.billed_until,'YYYY-MM-DD') billed_until
      from sub_request r join sub_subscription s on s.id = r.subscription_id join ledger l on l.id = s.customer_id left join app_user u on u.id = r.decided_by
      where r.company_id = $1 and ($2 = 'all' or (r.status = 'pending') = ($2 = 'pending')) order by r.created_at desc limit 300`, [c, q.show === 'all' ? 'all' : q.show === 'done' ? 'done' : 'pending'])).rows;
    const s = await setOf(c);
    return { list: rows.map(r => ({ ...r, what: describe(r, plans) })), settings: { self_service: s.self_service, self_auto: s.self_auto } }; }));
  app.post('/api/subs/requests/:id/apply', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const r = isUuid(req.params.id) ? (await db.query(`select * from sub_request where id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null;
    if (!r) throw new Bad('No request like that', 404); if (r.status !== 'pending') throw new Bad(`It is already ${r.status}`);
    const b: any = req.body || {}; const res = await apply(B.asReq(req), r, { when: b.when, credit: b.credit });
    await db.query(`update sub_request set status = 'applied', result = $2, reply = $3, error = null, decided_by = $4, decided_at = now() where id = $1`, [r.id, res ?? {}, str(b.reply, 300) || null, req.user?.id]);
    await audit(db, req, 'sub_request', r.id, 'update', null, { status: 'applied' }); return { ok: true, result: res }; }));
  app.post('/api/subs/requests/:id/reject', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const reply = str(req.body?.reply, 300); if (!reply) throw new Bad('Tell the customer why');
    const r = isUuid(req.params.id) ? (await db.query(`update sub_request set status = 'rejected', reply = $3, decided_by = $4, decided_at = now() where id = $1 and company_id = $2 and status = 'pending' returning id`, [req.params.id, c, reply, req.user?.id])).rows[0] : null;
    if (!r) throw new Bad('No pending request like that', 404); await audit(db, req, 'sub_request', r.id, 'update', null, { status: 'rejected' }); return { ok: true }; }));
  app.put('/api/subs/self-service', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    await db.query(`insert into sub_setting (company_id, self_service, self_auto) values ($1,$2,$3) on conflict (company_id) do update set self_service = $2, self_auto = $3, updated_at = now()`, [c, b.self_service !== false, b.self_auto === true]);
    return { ok: true }; }));

  // ---------- hosted sign-up pages ----------
  const pageOf = async (key: string) => { const p = /^[A-Za-z0-9_-]{10,40}$/.test(key || '') ? (await db.query(`select g.*, c.name company from sub_signup_page g join company c on c.id = g.company_id where g.key = $1`, [key])).rows[0] : null;
    if (!p || !p.is_on || !(await opts.moduleOn(p.company_id))) throw new Bad('This sign-up page is not open', 404); return p; };
  const pagePlans = async (p: any) => (await db.query(`select p.id, p.name, p.kind, p.pricing, p.price::float price, p.tiers, p.period_months, p.unit_name, p.description, p.trial_days, p.setup_fee::float setup_fee,
      p.included_units::float included_units, p.min_charge::float min_charge, (select t.gst_rate::float from item_tax t where t.item_id = p.item_id order by t.valid_from desc limit 1) gst
    from sub_plan p where p.company_id = $1 and p.id = any($2) and p.active and p.kind = 'plan' order by p.period_months, p.price`, [p.company_id, p.plan_ids])).rows.map(x => ({ ...x, period: PERIODS[x.period_months] }));
  app.get('/api/subs-portal/s/:key', h(async (req) => { const p = await pageOf(req.params.key);
    return { company: p.company, title: p.title, intro: p.intro, terms: p.terms, plans: await pagePlans(p) }; }));
  app.post('/api/subs-portal/s/:key', h(async (req) => { const p = await pageOf(req.params.key); const b: any = req.body || {}; const c = p.company_id;
    if (b.website) return { status: 'pending', message: 'Thank you.' };   // filled only by bots
    if (Number((await db.query(`select count(*) from sub_signup where page_id = $1 and created_at > now() - interval '1 hour'`, [p.id])).rows[0].count) >= 30) throw new Bad('Too many sign-ups just now: try again in a while', 429);
    const plan = (await pagePlans(p)).find(x => x.id === b.plan_id); if (!plan) throw new Bad('Choose a plan');
    const qty = r3(Number(b.qty ?? 1)); if (!(qty > 0 && qty <= 100000)) throw new Bad(`Give the number of ${plan.unit_name || 'units'}`); if (['flat', 'metered'].includes(plan.pricing) && qty !== 1) throw new Bad('Quantity is 1 for this plan');
    const name = str(b.name, 120); if (!name) throw new Bad('Give your business name');
    const email = str(b.email, 120).toLowerCase(); if (!EMAIL.test(email)) throw new Bad('Give a valid e-mail address');
    const phone = str(b.phone, 20).replace(/[\s-]/g, '').replace(/^\+?91/, ''); if (!/^[6-9][0-9]{9}$/.test(phone)) throw new Bad('Give a 10-digit mobile number');
    const gstin = str(b.gstin, 15).toUpperCase() || null; if (gstin && !GSTIN.test(gstin)) throw new Bad('The GSTIN is not in the right format (15 characters)'); const gp = gstin ? gstinProblem(gstin) : null; if (gp) throw new Bad(`GSTIN ${gstin}: ${gp}`);
    const state = gstin ? gstin.slice(0, 2) : str(b.state_code, 2); if (!/^[0-9]{2}$/.test(state || '')) throw new Bad('Choose your state (for GST)');
    const pin = str(b.pin, 6) || null; if (pin && !/^[1-9][0-9]{5}$/.test(pin)) throw new Bad('PIN code has 6 digits');
    if (p.terms && b.agree !== true) throw new Bad('Please accept the terms');
    const r = (await db.query(`insert into sub_signup (company_id, page_id, plan_id, qty, name, contact_name, gstin, state_code, email, phone, address, pin) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning *`,
      [c, p.id, plan.id, qty, name, str(b.contact_name, 80) || null, gstin, state, email, phone, str(b.address, 300) || null, pin])).rows[0];
    if (p.auto_create) { const u = await runner(c);
      if (u) { try { const x = await B.asUser(u, c, as => create(as, c, r, u)); return { status: 'created', number: x.number, message: `Welcome aboard. Your subscription ${x.number} is set up${x.trial_end ? `, free till ${x.trial_end.split('-').reverse().join('-')}` : ''}.` }; }
        catch (e: any) { await db.query(`update sub_signup set error = $2 where id = $1`, [r.id, String(e.message).slice(0, 300)]); } } }
    return { status: 'pending', message: `Thank you. ${p.company} will confirm your subscription shortly.` }; }));

  /** Makes (or finds) the customer and starts the subscription for a sign-up. */
  async function create(as: As, c: string, s: any, user: string | null) {
    let cust = s.gstin ? (await db.query(`select id from ledger where company_id = $1 and gstin = $2 limit 1`, [c, s.gstin])).rows[0]?.id : null;
    cust ??= (await db.query(`select id from ledger where company_id = $1 and lower(name) = lower($2) limit 1`, [c, s.name])).rows[0]?.id;
    if (cust) await B.customer(c, cust);   // must be a customer
    else { const g = (await db.query(`select id from account_group where company_id = $1 and code = 'sd'`, [c])).rows[0];
      cust = (await B.call(as, 'POST', '/api/ledgers', { name: s.name, group_id: g.id, gstin: s.gstin, state_code: s.state_code, is_bill_wise: true, party_type: 'customer', gst_treatment: s.gstin ? 'regular' : 'unregistered',
        contact: { email: s.email, phone: s.phone, person: s.contact_name ?? undefined, address: s.address ?? undefined, pin: s.pin ?? undefined } })).id; }
    const x = await B.call(as, 'POST', '/api/subs', { customer_id: cust, start_date: todayIst(), lines: [{ plan_id: s.plan_id, qty: Number(s.qty) }], note: 'Signed up on the web page' });
    await db.query(`update sub_subscription set source = 'portal' where id = $1`, [x.id]);
    await db.query(`update sub_signup set status = 'created', customer_id = $2, subscription_id = $3, error = null, decided_by = $4, decided_at = now() where id = $1`, [s.id, cust, x.id, user]);
    return x as { id: string; number: string; trial_end: string | null };
  }

  app.get('/api/subs/signup-pages', h(async (req) => { const c = companyOf(req);
    const pages = (await db.query(`select g.id, g.key, g.title, g.intro, g.terms, g.plan_ids, g.is_on, g.auto_create, (select count(*)::int from sub_signup s where s.page_id = g.id) signups from sub_signup_page g where g.company_id = $1 order by g.created_at`, [c])).rows;
    const signups = (await db.query(`select s.id, g.title page, p.name plan, s.qty::float qty, s.name, s.contact_name, s.gstin, s.state_code, s.email, s.phone, s.address, s.pin, s.status, s.error, s.reply, sb.number subscription, sb.id subscription_id,
        to_char(s.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at from sub_signup s join sub_signup_page g on g.id = s.page_id join sub_plan p on p.id = s.plan_id left join sub_subscription sb on sb.id = s.subscription_id
      where s.company_id = $1 order by (s.status = 'pending') desc, s.created_at desc limit 300`, [c])).rows;
    return { pages, signups }; }));
  const cleanPage = async (c: string, b: any) => { const title = str(b.title, 120); if (!title) throw new Bad('Give the page a title');
    const ids = (Array.isArray(b.plan_ids) ? b.plan_ids : []).filter(isUuid); if (!ids.length) throw new Bad('Choose the plans to offer');
    const ok = (await db.query(`select id from sub_plan where company_id = $1 and id = any($2) and kind = 'plan' and active`, [c, ids])).rows; if (ok.length !== ids.length) throw new Bad('Offer only plans that are on sale (not add-ons)');
    return { title, intro: str(b.intro, 1000) || null, terms: str(b.terms, 2000) || null, ids, on: b.is_on !== false, auto: b.auto_create === true }; };
  app.post('/api/subs/signup-pages', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const x = await cleanPage(c, req.body || {}); const key = randomBytes(12).toString('base64url');
    const r = (await db.query(`insert into sub_signup_page (company_id, key, title, intro, terms, plan_ids, is_on, auto_create, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id, key`, [c, key, x.title, x.intro, x.terms, x.ids, x.on, x.auto, req.user?.id])).rows[0];
    await audit(db, req, 'sub_signup_page', r.id, 'insert', null, { title: x.title }); return { ...r, path: `/#/subscribe/${r.key}` }; }));
  app.put('/api/subs/signup-pages/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const x = await cleanPage(c, req.body || {});
    const r = isUuid(req.params.id) ? await db.query(`update sub_signup_page set title = $3, intro = $4, terms = $5, plan_ids = $6, is_on = $7, auto_create = $8 where id = $1 and company_id = $2`, [req.params.id, c, x.title, x.intro, x.terms, x.ids, x.on, x.auto]) : null;
    if (!r?.rowCount) throw new Bad('No page like that', 404); return { ok: true }; }));
  app.post('/api/subs/signups/:id/create', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const s = isUuid(req.params.id) ? (await db.query(`select * from sub_signup where id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null;
    if (!s) throw new Bad('No sign-up like that', 404); if (s.status !== 'pending') throw new Bad(`It is already ${s.status}`);
    const x = await create(B.asReq(req), c, s, req.user?.id ?? null); await audit(db, req, 'sub_signup', s.id, 'update', null, { status: 'created', subscription: x.number }); return x; }));
  app.post('/api/subs/signups/:id/reject', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const r = isUuid(req.params.id) ? (await db.query(`update sub_signup set status = 'rejected', reply = $3, decided_by = $4, decided_at = now() where id = $1 and company_id = $2 and status = 'pending' returning id`, [req.params.id, c, str(req.body?.reply, 300) || null, req.user?.id])).rows[0] : null;
    if (!r) throw new Bad('No pending sign-up like that', 404); return { ok: true }; }));
}
