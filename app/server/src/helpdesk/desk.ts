// HDK-01 Tickets and inbox, HDK-02 SLA and business hours, HDK-03 Assignment, rules and canned replies (Helpdesk menu: HDT1 Tickets,
// HDS1 SLA Policies, HDA1 Rules and Canned Replies, HDC1 Teams and Hours). A ticket comes in from any channel (phone, e-mail,
// portal, WhatsApp, walk-in), is matched to the customer ledger and, when an item and serial are given, to its warranty or AMC
// contract (service module). The SLA chosen (customer's own, AMC customers', or the default) sets first-response and resolution
// due times in working hours; the clock stops while the ticket waits on the customer. A sweep flags breaches and escalates to the
// team lead (level 1) and to the SLA's second-level person (level 2). Rules run on create and on a customer reply; teams can
// assign round robin or to the least loaded member. Self-contained: hd_* tables; the service module is reached through its API.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { addWorking, workingBetween, DEFAULT_TARGETS, PRIORITIES, type Cal } from './hours.ts';
import { registerHelpdeskReports } from './reports.ts';
import { registerHelpdeskPlans } from './plans.ts';

export const STATUSES = ['new', 'open', 'pending', 'on_hold', 'resolved', 'closed', 'merged'];
export const ACTIVE = ['new', 'open', 'pending', 'on_hold'];
const PAUSED = ['pending', 'on_hold'];
const CHANNELS = ['phone', 'email', 'portal', 'whatsapp', 'web', 'walk_in', 'manual'];
const TYPES = ['question', 'incident', 'problem', 'request', 'complaint'];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const uuidOk = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const AGENT_ROLES = ['owner', 'accountant', 'sales'];
const ADMIN_ROLES = ['owner', 'accountant'];

// ---------------------------------------------------------------- rules (pure, tested)
export type Cond = { field: string; op: string; value: string };
export type Act = { do: string; value: string };
export const RULE_FIELDS: Record<string, string> = { text: 'Subject or description', subject: 'Subject', channel: 'Channel', priority: 'Priority', type: 'Type', category: 'Category', customer_id: 'Customer', email_domain: 'E-mail domain', cover: 'Cover' };
export const RULE_OPS: Record<string, string> = { contains: 'contains any of', equals: 'is', not_equals: 'is not' };
export const RULE_ACTIONS: Record<string, string> = { set_priority: 'Set priority', set_type: 'Set type', set_category: 'Set category', set_team: 'Send to team', assign: 'Assign to', add_tag: 'Add tag', add_note: 'Add internal note' };
const fieldOf = (t: any, f: string) => f === 'text' ? `${t.subject || ''} ${t.description || ''}` : f === 'email_domain' ? String(t.contact_email || '').split('@')[1] || '' : String(t[f] ?? '');
/** Does a ticket meet every condition? (no conditions = always) */
export function ruleMatches(t: any, conds: Cond[]) {
  return conds.every(c => {
    const v = fieldOf(t, c.field).toLowerCase(), w = String(c.value ?? '').toLowerCase().trim();
    if (c.op === 'contains') return w.split(',').map(s => s.trim()).filter(Boolean).some(s => v.includes(s));
    if (c.op === 'equals') return v === w; if (c.op === 'not_equals') return v !== w; return false;
  });
}
/** The changes a list of actions makes to a ticket (tags added, notes collected). */
export function applyActions(t: any, acts: Act[]) {
  const out: any = { ...t, tags: [...(t.tags || [])] }; const notes: string[] = [];
  for (const a of acts) {
    if (a.do === 'set_priority' && PRIORITIES.includes(a.value)) out.priority = a.value;
    else if (a.do === 'set_type' && TYPES.includes(a.value)) out.type = a.value;
    else if (a.do === 'set_category') out.category = a.value || null;
    else if (a.do === 'set_team') out.team_id = a.value || null;
    else if (a.do === 'assign') out.agent_id = a.value || null;
    else if (a.do === 'add_tag' && a.value && !out.tags.includes(a.value.toLowerCase())) out.tags.push(a.value.toLowerCase());
    else if (a.do === 'add_note' && a.value) notes.push(a.value);
  }
  return { ticket: out, notes };
}
/** Fills {customer} {contact} {number} {subject} {agent} {company} in a canned reply. */
export function fillCanned(body: string, v: Record<string, string | null | undefined>) {
  return body.replace(/\{(customer|contact|number|subject|agent|company)\}/g, (_, k) => v[k] || '');
}
/** Next member for round robin: the one after the last assigned, among active members in a fixed order. */
export function roundRobin(members: string[], last: string | null) {
  if (!members.length) return null; const i = last ? members.indexOf(last) : -1; return members[(i + 1) % members.length];
}

export const HD_OPEN: string[] = [];

export function registerHelpdesk(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  const inject = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };

  // ---------- settings, calendar ----------
  const settingsOf = async (c: string) => {
    await db.query(`insert into hd_setting (company_id) values ($1) on conflict do nothing`, [c]);
    return (await db.query(`select prefix, hours, always_open, auto_close_days from hd_setting where company_id = $1`, [c])).rows[0];
  };
  const calOf = async (c: string): Promise<Cal> => {
    const s = await settingsOf(c);
    const hol = (await db.query(`select to_char(day,'YYYY-MM-DD') d from hd_holiday where company_id = $1`, [c])).rows.map((r: any) => r.d);
    return { hours: s.hours, holidays: new Set(hol), always: s.always_open };
  };
  const isAdmin = (req: any) => ADMIN_ROLES.includes(req.user?.role);
  const mustAdmin = (req: any) => { if (!isAdmin(req)) throw new Bad('Only the owner or accountant can change helpdesk settings', 403); };
  /** Agents: owner, accountant, sales users, and anyone who is in a helpdesk team. */
  const mustAgent = async (req: any) => {
    if (AGENT_ROLES.includes(req.user?.role)) return;
    const r = await db.query(`select 1 from hd_team_member m join hd_team t on t.id = m.team_id where t.company_id = $1 and m.user_id = $2 and t.active`, [companyOf(req), req.user?.id]);
    if (!r.rowCount) throw new Bad('Only helpdesk agents can work on tickets', 403);
  };
  const userIn = async (c: string, id: any) => {
    if (!id) return null; if (!uuidOk(id)) throw new Bad('No such person');
    const r = (await db.query(`select u.id, u.name from user_company uc join app_user u on u.id = uc.user_id where uc.company_id = $1 and u.id = $2`, [c, id])).rows[0];
    if (!r) throw new Bad('That person is not a user of this company'); return r;
  };

  app.get('/api/hd/settings', h(async (req) => { const c = companyOf(req); const s = await settingsOf(c);
    const holidays = (await db.query(`select to_char(day,'YYYY-MM-DD') as day, name from hd_holiday where company_id = $1 order by day`, [c])).rows;
    return { ...s, holidays }; }));
  app.put('/api/hd/settings', h(async (req) => { mustAdmin(req); const c = companyOf(req); const b: any = req.body || {}; await settingsOf(c);
    const hours: Record<string, [string, string] | null> = {};
    for (let d = 1; d <= 7; d++) { const w = b.hours?.[d] ?? b.hours?.[String(d)];
      if (!w || !w[0]) { hours[d] = null; continue; }
      if (!HM.test(w[0]) || !HM.test(w[1]) || w[1] <= w[0]) throw new Bad(`Working hours for day ${d}: give from and to as HH:MM, to after from`);
      hours[d] = [w[0], w[1]]; }
    const always = !!b.always_open; if (!always && !Object.values(hours).some(Boolean)) throw new Bad('Give working hours for at least one day, or mark the desk open all hours');
    const days = Number(b.auto_close_days ?? 3); if (!Number.isInteger(days) || days < 0 || days > 60) throw new Bad('Auto-close after 0 to 60 days');
    const prefix = str(b.prefix, 8) || 'HD/'; if (!/^[A-Za-z0-9/-]{1,8}$/.test(prefix)) throw new Bad('Number prefix: letters, digits, / or - only');
    await db.query(`update hd_setting set hours = $2, always_open = $3, auto_close_days = $4, prefix = $5, updated_at = now() where company_id = $1`, [c, JSON.stringify(hours), always, days, prefix]);
    await audit(db, req, 'hd_setting', c, 'update', null, { hours, always, days, prefix }); return { ok: true }; }));
  app.post('/api/hd/holidays', h(async (req) => { mustAdmin(req); const c = companyOf(req); const b: any = req.body || {};
    if (!isDate(b.day)) throw new Bad('Give the date'); const name = str(b.name, 60); if (!name) throw new Bad('Name the holiday');
    await db.query(`insert into hd_holiday (company_id, day, name) values ($1,$2,$3) on conflict (company_id, day) do update set name = excluded.name`, [c, b.day, name]); return { ok: true }; }));
  app.delete('/api/hd/holidays/:day', h(async (req) => { mustAdmin(req); if (!isDate(req.params.day)) throw new Bad('Give the date');
    await db.query(`delete from hd_holiday where company_id = $1 and day = $2`, [companyOf(req), req.params.day]); return { ok: true }; }));

  // ---------- teams ----------
  app.get('/api/hd/agents', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select u.id, u.name, ro.code role, (select count(*)::int from hd_ticket t where t.agent_id = u.id and t.company_id = $1 and t.status = any($2)) open
      from user_company uc join app_user u on u.id = uc.user_id join role ro on ro.id = uc.role_id where uc.company_id = $1 and u.status = 'active'
        and (ro.code = any($3) or exists (select 1 from hd_team_member m join hd_team t on t.id = m.team_id where t.company_id = $1 and m.user_id = u.id)) order by u.name`, [c, ACTIVE, AGENT_ROLES])).rows; }));
  app.get('/api/hd/teams', h(async (req) => { const c = companyOf(req);
    const ts = (await db.query(`select t.id, t.name, t.assign_mode, t.escalate_to, e.name escalate_name, t.active,
      (select count(*)::int from hd_ticket k where k.team_id = t.id and k.status = any($2)) open from hd_team t left join app_user e on e.id = t.escalate_to where t.company_id = $1 order by t.name`, [c, ACTIVE])).rows;
    const ms = (await db.query(`select m.team_id, m.user_id, u.name, m.active from hd_team_member m join hd_team t on t.id = m.team_id join app_user u on u.id = m.user_id where t.company_id = $1 order by u.name`, [c])).rows;
    return ts.map((t: any) => ({ ...t, members: ms.filter((m: any) => m.team_id === t.id) })); }));
  const saveTeam = async (req: any, id: string | null) => { mustAdmin(req); const c = companyOf(req); const b: any = req.body || {};
    const name = str(b.name, 60); if (!name) throw new Bad('Name the team');
    const mode = ['manual', 'round_robin', 'least_loaded'].includes(b.assign_mode) ? b.assign_mode : 'manual';
    const esc = await userIn(c, b.escalate_to || null);
    const members: { user_id: string; active: boolean }[] = Array.isArray(b.members) ? b.members : [];
    for (const m of members) await userIn(c, m.user_id);
    if (mode !== 'manual' && !members.some(m => m.active !== false)) throw new Bad('Automatic assignment needs at least one active member');
    const cl = await db.connect();
    try { await cl.query('begin');
      if (id) { const r = await cl.query(`update hd_team set name = $3, assign_mode = $4, escalate_to = $5, active = $6 where id = $1 and company_id = $2`, [id, c, name, mode, esc?.id ?? null, b.active !== false]); if (!r.rowCount) throw new Bad('No such team', 404); }
      else id = (await cl.query(`insert into hd_team (company_id, name, assign_mode, escalate_to) values ($1,$2,$3,$4) returning id`, [c, name, mode, esc?.id ?? null])).rows[0].id;
      await cl.query(`delete from hd_team_member where team_id = $1`, [id]);
      for (const m of members) await cl.query(`insert into hd_team_member (team_id, user_id, active) values ($1,$2,$3) on conflict do nothing`, [id, m.user_id, m.active !== false]);
      await audit(cl, req, 'hd_team', id!, b.id ? 'update' : 'insert', null, { name, mode, members: members.length }); await cl.query('commit');
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    return { id }; };
  app.post('/api/hd/teams', h(async (req) => saveTeam(req, null)));
  app.put('/api/hd/teams/:id', h(async (req) => saveTeam(req, req.params.id)));

  // ---------- SLA policies ----------
  const cleanTargets = (t: any) => { const out: Record<string, { first: number; resolve: number }> = {};
    for (const p of PRIORITIES) { const x = t?.[p]; const f = Math.round(Number(x?.first)), r = Math.round(Number(x?.resolve));
      if (!(f > 0) || !(r > 0)) throw new Bad(`Give first response and resolution times for ${p} priority`);
      if (r < f) throw new Bad(`${p}: resolution time cannot be shorter than first response`);
      if (r > 60 * 24 * 60) throw new Bad(`${p}: resolution time is too long`); out[p] = { first: f, resolve: r }; }
    return out; };
  app.get('/api/hd/slas', h(async (req) => (await db.query(`select s.id, s.name, s.targets, s.customer_id, l.name customer, s.for_amc, s.is_default, s.escalate_l2, u.name escalate_l2_name, s.active
    from hd_sla s left join ledger l on l.id = s.customer_id left join app_user u on u.id = s.escalate_l2 where s.company_id = $1 order by s.is_default desc, s.name`, [companyOf(req)])).rows));
  const saveSla = async (req: any, id: string | null) => { mustAdmin(req); const c = companyOf(req); const b: any = req.body || {};
    const name = str(b.name, 60); if (!name) throw new Bad('Name the SLA policy'); const targets = cleanTargets(b.targets);
    let cust = null; if (b.customer_id) { cust = (await db.query(`select id from ledger where id = $1 and company_id = $2`, [uuidOk(b.customer_id) ? b.customer_id : null, c])).rows[0]; if (!cust) throw new Bad('No such customer'); }
    const l2 = await userIn(c, b.escalate_l2 || null); const isDef = !!b.is_default && !cust; const amc = !!b.for_amc && !cust;
    const cl = await db.connect();
    try { await cl.query('begin');
      if (isDef) await cl.query(`update hd_sla set is_default = false where company_id = $1`, [c]);
      if (id) { const r = await cl.query(`update hd_sla set name=$3, targets=$4, customer_id=$5, for_amc=$6, is_default=$7, escalate_l2=$8, active=$9 where id=$1 and company_id=$2`, [id, c, name, JSON.stringify(targets), cust?.id ?? null, amc, isDef, l2?.id ?? null, b.active !== false]); if (!r.rowCount) throw new Bad('No such SLA policy', 404); }
      else id = (await cl.query(`insert into hd_sla (company_id, name, targets, customer_id, for_amc, is_default, escalate_l2) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, name, JSON.stringify(targets), cust?.id ?? null, amc, isDef, l2?.id ?? null])).rows[0].id;
      await audit(cl, req, 'hd_sla', id!, b.id ? 'update' : 'insert', null, { name, targets }); await cl.query('commit');
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    return { id }; };
  app.post('/api/hd/slas', h(async (req) => saveSla(req, null)));
  app.put('/api/hd/slas/:id', h(async (req) => saveSla(req, req.params.id)));

  /** The policy for a ticket: the customer's own, else AMC customers' (contract in force), else the default; null = built-in targets. */
  const slaFor = async (c: string, customerId: string | null, onAmc: boolean, planSla: string | null = null) => {
    const all = (await db.query(`select id, name, targets, customer_id, for_amc, is_default, escalate_l2 from hd_sla where company_id = $1 and active`, [c])).rows;
    return (planSla && all.find((s: any) => s.id === planSla)) || (customerId && all.find((s: any) => s.customer_id === customerId)) || (onAmc && all.find((s: any) => s.for_amc)) || all.find((s: any) => s.is_default) || null;
  };
  const targetsOf = (sla: any, priority: string) => (sla?.targets?.[priority]) || DEFAULT_TARGETS[priority];
  const dues = (cal: Cal, from: number, sla: any, priority: string) => { const t = targetsOf(sla, priority);
    return { first: new Date(addWorking(from, t.first, cal)), resolve: new Date(addWorking(from, t.resolve, cal)) }; };

  // ---------- canned replies ----------
  app.get('/api/hd/canned', h(async (req) => (await db.query(`select k.id, k.title, k.body, k.team_id, t.name team, k.uses from hd_canned k left join hd_team t on t.id = k.team_id where k.company_id = $1 order by k.uses desc, k.title`, [companyOf(req)])).rows));
  const saveCanned = async (req: any, id: string | null) => { await mustAgent(req); const c = companyOf(req); const b: any = req.body || {};
    const title = str(b.title, 80), body = str(b.body, 4000); if (!title || !body) throw new Bad('Give a title and the reply text');
    const team = b.team_id ? (await db.query(`select id from hd_team where id = $1 and company_id = $2`, [uuidOk(b.team_id) ? b.team_id : null, c])).rows[0] : null; if (b.team_id && !team) throw new Bad('No such team');
    if (id) { const r = await db.query(`update hd_canned set title=$3, body=$4, team_id=$5 where id=$1 and company_id=$2`, [id, c, title, body, team?.id ?? null]); if (!r.rowCount) throw new Bad('No such reply', 404); }
    else id = (await db.query(`insert into hd_canned (company_id, title, body, team_id) values ($1,$2,$3,$4) returning id`, [c, title, body, team?.id ?? null])).rows[0].id;
    return { id }; };
  app.post('/api/hd/canned', h(async (req) => saveCanned(req, null)));
  app.put('/api/hd/canned/:id', h(async (req) => saveCanned(req, req.params.id)));
  app.delete('/api/hd/canned/:id', h(async (req) => { await mustAgent(req); await db.query(`delete from hd_canned where id = $1 and company_id = $2`, [req.params.id, companyOf(req)]); return { ok: true }; }));
  app.get('/api/hd/canned/:id/fill', h(async (req) => { const c = companyOf(req);
    const k = (await db.query(`select id, body from hd_canned where id = $1 and company_id = $2`, [req.params.id, c])).rows[0]; if (!k) throw new Bad('No such reply', 404);
    const t = req.query?.ticket ? await ticketRow(c, String(req.query.ticket)) : null;
    const co = (await db.query(`select name from company where id = $1`, [c])).rows[0].name;
    await db.query(`update hd_canned set uses = uses + 1 where id = $1`, [k.id]);
    return { body: fillCanned(k.body, { customer: t?.customer || t?.contact_name, contact: t?.contact_name || t?.customer, number: t?.number, subject: t?.subject, agent: req.user?.name, company: co }) }; }));

  // ---------- rules ----------
  const cleanRule = (b: any) => {
    const name = str(b.name, 80); if (!name) throw new Bad('Name the rule');
    const conds: Cond[] = (Array.isArray(b.conditions) ? b.conditions : []).map((x: any) => ({ field: String(x.field), op: String(x.op), value: str(x.value, 300) }));
    for (const x of conds) { if (!RULE_FIELDS[x.field] || !RULE_OPS[x.op]) throw new Bad('A condition has an unknown field or test'); if (!x.value) throw new Bad(`Give a value for "${RULE_FIELDS[x.field]}"`); }
    const acts: Act[] = (Array.isArray(b.actions) ? b.actions : []).map((x: any) => ({ do: String(x.do), value: str(x.value, 500) }));
    if (!acts.length) throw new Bad('Give at least one action'); for (const a of acts) { if (!RULE_ACTIONS[a.do]) throw new Bad('Unknown action'); if (!a.value) throw new Bad(`Give a value for "${RULE_ACTIONS[a.do]}"`); }
    return { name, event: b.event === 'customer_reply' ? 'customer_reply' : 'created', conds, acts, sort: Number.isInteger(b.sort) ? b.sort : 0 };
  };
  app.get('/api/hd/rules', h(async (req) => ({ rules: (await db.query(`select id, name, event, conditions, actions, sort, active, runs from hd_rule where company_id = $1 order by sort, created_at`, [companyOf(req)])).rows, fields: RULE_FIELDS, ops: RULE_OPS, actions: RULE_ACTIONS })));
  app.post('/api/hd/rules', h(async (req) => { mustAdmin(req); const c = companyOf(req); const r = cleanRule(req.body || {});
    const id = (await db.query(`insert into hd_rule (company_id, name, event, conditions, actions, sort) values ($1,$2,$3,$4,$5,$6) returning id`, [c, r.name, r.event, JSON.stringify(r.conds), JSON.stringify(r.acts), r.sort])).rows[0].id;
    await audit(db, req, 'hd_rule', id, 'insert', null, r); return { id }; }));
  app.put('/api/hd/rules/:id', h(async (req) => { mustAdmin(req); const c = companyOf(req); const r = cleanRule(req.body || {});
    const x = await db.query(`update hd_rule set name=$3, event=$4, conditions=$5, actions=$6, sort=$7, active=$8 where id=$1 and company_id=$2`, [req.params.id, c, r.name, r.event, JSON.stringify(r.conds), JSON.stringify(r.acts), r.sort, req.body?.active !== false]);
    if (!x.rowCount) throw new Bad('No such rule', 404); return { ok: true }; }));
  app.delete('/api/hd/rules/:id', h(async (req) => { mustAdmin(req); await db.query(`delete from hd_rule where id = $1 and company_id = $2`, [req.params.id, companyOf(req)]); return { ok: true }; }));

  // ---------- tickets ----------
  const SEL = `select t.*, l.name customer, i.name item, tm.name team, u.name agent, k.number contract, st.number service_ticket, m.number merged_number, s.name sla,
      to_char(t.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') opened, to_char(t.first_due_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') first_due,
      to_char(t.resolve_due_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') resolve_due, to_char(t.first_response_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') first_response,
      to_char(t.resolved_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') resolved, to_char(t.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') updated
    from hd_ticket t left join ledger l on l.id = t.customer_id left join item i on i.id = t.item_id left join hd_team tm on tm.id = t.team_id left join app_user u on u.id = t.agent_id
      left join service_contract k on k.id = t.contract_id left join service_ticket st on st.id = t.service_ticket_id left join hd_ticket m on m.id = t.merged_into left join hd_sla s on s.id = t.sla_id`;
  const shape = (t: any, now = Date.now()) => {
    const live = ACTIVE.includes(t.status) && !t.paused_at;
    const firstLate = t.first_breached || (live && !t.first_response_at && t.first_due_at && new Date(t.first_due_at).getTime() < now);
    const resolveLate = t.resolve_breached || (live && t.resolve_due_at && new Date(t.resolve_due_at).getTime() < now);
    return { id: t.id, number: t.number, plan_id: t.plan_id ?? null, csat: t.csat ?? null, csat_comment: t.csat_comment ?? null, subject: t.subject, description: t.description, channel: t.channel, status: t.status, priority: t.priority, type: t.type, category: t.category, tags: t.tags,
      team_id: t.team_id, team: t.team, agent_id: t.agent_id, agent: t.agent, customer_id: t.customer_id, customer: t.customer, contact_name: t.contact_name, contact_email: t.contact_email, contact_phone: t.contact_phone,
      item_id: t.item_id, item: t.item, serial_no: t.serial_no, cover: t.cover, contract: t.contract, sla: t.sla, opened: t.opened, first_due: t.first_due, resolve_due: t.resolve_due, first_response: t.first_response,
      resolved: t.resolved, updated: t.updated, paused: !!t.paused_at, first_late: !!firstLate, resolve_late: !!resolveLate, escalation: t.escalation, merged_number: t.merged_number, service_ticket: t.service_ticket, service_ticket_id: t.service_ticket_id };
  };
  const ticketRow = async (c: string, id: string) => { if (!uuidOk(id)) throw new Bad('No such ticket', 404);
    const t = (await db.query(SEL + ` where t.id = $1 and t.company_id = $2`, [id, c])).rows[0]; if (!t) throw new Bad('No such ticket', 404); return t; };

  app.get('/api/hd/tickets', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const view = String(q.view || 'open');
    const where: string[] = ['t.company_id = $1']; const args: any[] = [c];
    if (view === 'mine') { args.push(req.user?.id); where.push(`t.agent_id = $${args.length} and t.status = any('{new,open,pending,on_hold}')`); }
    else if (view === 'unassigned') where.push(`t.agent_id is null and t.status = any('{new,open,pending,on_hold}')`);
    else if (view === 'open') where.push(`t.status = any('{new,open,pending,on_hold}')`);
    else if (view === 'overdue') where.push(`t.status = any('{new,open,pending,on_hold}') and t.paused_at is null and ((t.first_response_at is null and t.first_due_at < now()) or t.resolve_due_at < now())`);
    else if (view === 'resolved') where.push(`t.status in ('resolved','closed')`);
    if (q.customer_id && uuidOk(q.customer_id)) { args.push(q.customer_id); where.push(`t.customer_id = $${args.length}`); }
    if (q.team_id && uuidOk(q.team_id)) { args.push(q.team_id); where.push(`t.team_id = $${args.length}`); }
    const s = str(q.q, 80); if (s) { args.push('%' + s.toLowerCase() + '%'); where.push(`(lower(t.number) like $${args.length} or lower(t.subject) like $${args.length} or lower(coalesce(l.name,'')) like $${args.length} or lower(coalesce(t.contact_name,'')) like $${args.length} or lower(coalesce(t.serial_no,'')) like $${args.length})`); }
    const rows = (await db.query(SEL + ` where ${where.join(' and ')} order by (t.status in ('resolved','closed','merged')), array_position(array['urgent','high','medium','low'], t.priority), coalesce(t.resolve_due_at, t.created_at) limit 500`, args)).rows;
    return rows.map((t: any) => shape(t)); }));

  app.get('/api/hd/tickets/:id', h(async (req) => { const c = companyOf(req); const t = await ticketRow(c, req.params.id);
    const messages = (await db.query(`select m.id, m.kind, m.body, coalesce(u.name, m.author) author, to_char(m.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') at from hd_message m left join app_user u on u.id = m.user_id where m.ticket_id = $1 order by m.created_at, m.id`, [t.id])).rows;
    const merged = (await db.query(`select id, number, subject from hd_ticket where merged_into = $1`, [t.id])).rows;
    let customer: any = null;
    if (t.customer_id) {
      const bal = (await db.query(`select (coalesce(l.opening_balance,0) + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id), 0))::float bal from ledger l where l.id = $1`, [t.customer_id])).rows[0]?.bal ?? 0;
      const others = (await db.query(`select id, number, subject, status, to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') opened from hd_ticket where customer_id = $1 and id <> $2 order by created_at desc limit 8`, [t.customer_id, t.id])).rows;
      const invoices = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, (v.doc->'totals'->>'total')::float total from voucher v join voucher_type vt on vt.id = v.voucher_type_id
        where v.company_id = $1 and vt.base_type = 'sales' and v.status <> 'cancelled' and v.party_ledger_id = $2 order by v.date desc limit 5`, [c, t.customer_id])).rows;
      customer = { balance: Math.round(bal * 100) / 100, open_tickets: others.filter((x: any) => ACTIVE.includes(x.status)).length, tickets: others, invoices };
    }
    return { ...shape(t), messages, merged, customer }; }));

  /** Warranty / AMC cover through the service module (skipped if it is off or the details are missing). */
  const coverOf = async (req: any, customerId: string | null, itemId: string | null, serial: string | null) => {
    if (!customerId) return null;
    try { const q = new URLSearchParams({ customer_id: customerId, ...(itemId ? { item_id: itemId } : {}), ...(serial ? { serial_no: serial } : {}) });
      return await inject(req, 'GET', '/api/service/cover?' + q.toString()); } catch { return null; }
  };
  const nextNumber = async (cl: pg.PoolClient, c: string, prefix: string) => {
    await cl.query(`select pg_advisory_xact_lock(hashtext('hd_ticket' || $1))`, [c]);
    const n = +(await cl.query(`select coalesce(max(substring(number from '([0-9]+)$')::int), 0) n from hd_ticket where company_id = $1`, [c])).rows[0].n + 1;
    return prefix + String(n).padStart(4, '0');
  };
  /** Assigns from the team when it auto-assigns and no agent is set. */
  const autoAssign = async (cl: pg.PoolClient, t: any) => {
    if (t.agent_id || !t.team_id) return t.agent_id;
    const team = (await cl.query(`select id, assign_mode, last_user from hd_team where id = $1 and active for update`, [t.team_id])).rows[0];
    if (!team || team.assign_mode === 'manual') return null;
    const ms = (await cl.query(`select m.user_id, u.name, (select count(*) from hd_ticket k where k.agent_id = m.user_id and k.status = any($2)) load from hd_team_member m join app_user u on u.id = m.user_id
      where m.team_id = $1 and m.active and u.status = 'active' order by u.name, m.user_id`, [team.id, ACTIVE])).rows;
    if (!ms.length) return null;
    const pick = team.assign_mode === 'round_robin' ? roundRobin(ms.map((m: any) => m.user_id), team.last_user)
      : [...ms].sort((a: any, b: any) => Number(a.load) - Number(b.load) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))[0].user_id;
    await cl.query(`update hd_team set last_user = $2 where id = $1`, [team.id, pick]); return pick;
  };
  const runRules = async (cl: pg.PoolClient, c: string, event: string, t: any) => {
    const rules = (await cl.query(`select id, name, conditions, actions from hd_rule where company_id = $1 and event = $2 and active order by sort, created_at`, [c, event])).rows;
    let cur = t; const notes: string[] = [];
    for (const r of rules) if (ruleMatches(cur, r.conditions)) { const x = applyActions(cur, r.actions); cur = x.ticket; notes.push(...x.notes.map(n => `${n} (rule: ${r.name})`), `Rule applied: ${r.name}`); await cl.query(`update hd_rule set runs = runs + 1 where id = $1`, [r.id]); }
    // check ids the rule set still exist in this company
    if (cur.team_id && !(await cl.query(`select 1 from hd_team where id = $1 and company_id = $2`, [uuidOk(cur.team_id) ? cur.team_id : null, c])).rowCount) cur.team_id = t.team_id;
    if (cur.agent_id && !(await cl.query(`select 1 from user_company where user_id = $1 and company_id = $2`, [uuidOk(cur.agent_id) ? cur.agent_id : null, c])).rowCount) cur.agent_id = t.agent_id;
    return { ticket: cur, notes };
  };
  const sysNote = (cl: pg.PoolClient | pg.Pool, ticket: string, body: string) => cl.query(`insert into hd_message (ticket_id, kind, body, author) values ($1,'system',$2,'Numera')`, [ticket, body]);

  /** Creates a ticket (staff, or the portal / e-mail / WhatsApp intake with by = null). Returns id and number. */
  async function createTicket(req: any, c: string, b: any, by: { id: string | null; name: string }) {
    const subject = str(b.subject, 200); if (!subject) throw new Bad('Give the subject: what is the problem?');
    const channel = CHANNELS.includes(b.channel) ? b.channel : 'phone';
    const email = str(b.contact_email, 120).toLowerCase() || null; if (email && !EMAIL.test(email)) throw new Bad('That e-mail address does not look right');
    const phone = str(b.contact_phone, 15).replace(/[^\d+]/g, '') || null;
    let customerId: string | null = null;
    if (b.customer_id) { const r = (await db.query(`select id from ledger where id = $1 and company_id = $2`, [uuidOk(b.customer_id) ? b.customer_id : null, c])).rows[0]; if (!r) throw new Bad('No such customer'); customerId = r.id; }
    else if (email || phone) { // find the customer by the contact's e-mail or mobile on the ledger, or an earlier ticket
      const r = (await db.query(`select customer_id id from hd_ticket where company_id = $1 and customer_id is not null and ((contact_email = $2::text and $2::text is not null) or (contact_phone = $3::text and $3::text is not null)) order by created_at desc limit 1`, [c, email, phone])).rows[0]
        || (await db.query(`select id from ledger where company_id = $1 and ((lower(contact->>'email') = $2::text and $2::text is not null) or (right(regexp_replace(coalesce(contact->>'phone', contact->>'mobile', ''),'\\D','','g'),10) = right($3::text,10) and $3::text is not null)) limit 1`, [c, email, phone])).rows[0];
      customerId = r?.id ?? null; }
    let itemId: string | null = null; if (b.item_id) { const r = (await db.query(`select id from item where id = $1 and company_id = $2`, [uuidOk(b.item_id) ? b.item_id : null, c])).rows[0]; if (!r) throw new Bad('No such item'); itemId = r.id; }
    const serial = str(b.serial_no, 60).toUpperCase() || null;
    let team_id = null; if (b.team_id) { const r = (await db.query(`select id from hd_team where id = $1 and company_id = $2`, [uuidOk(b.team_id) ? b.team_id : null, c])).rows[0]; if (!r) throw new Bad('No such team'); team_id = r.id; }
    const agent = await userIn(c, b.agent_id || null);
    const cov = await coverOf(req, customerId, itemId, serial);
    let t: any = { subject, description: str(b.description, 8000) || null, channel, priority: PRIORITIES.includes(b.priority) ? b.priority : 'medium', type: TYPES.includes(b.type) ? b.type : 'question',
      category: str(b.category, 60) || null, tags: (Array.isArray(b.tags) ? b.tags : []).map((x: any) => str(x, 30).toLowerCase()).filter(Boolean).slice(0, 10), team_id, agent_id: agent?.id ?? null,
      customer_id: customerId, contact_name: str(b.contact_name, 100) || null, contact_email: email, contact_phone: phone, item_id: itemId, serial_no: serial, cover: cov?.cover ?? null };
    const cl = await db.connect();
    try { await cl.query('begin');
      const rr = await runRules(cl, c, 'created', t); t = rr.ticket;
      t.agent_id = await autoAssign(cl, t) ?? t.agent_id;
      const plan = customerId ? await (app as any).hdPlanFor?.(c, customerId) : null;   // HDK-07: the customer's support plan
      const sla = await slaFor(c, customerId, cov?.cover === 'amc', plan?.sla_id ?? null); const cal = await calOf(c); const now = Date.now();
      // an AMC promising a response time faster than the SLA wins for the first response
      const d = dues(cal, now, sla, t.priority); if (cov?.response_hours && cov.cover === 'amc') { const amc = new Date(now + cov.response_hours * 36e5); if (amc < d.resolve) d.resolve = amc; if (amc < d.first) d.first = amc; }
      const s = await settingsOf(c); const number = await nextNumber(cl, c, s.prefix);
      const id = (await cl.query(`insert into hd_ticket (company_id, number, subject, description, channel, status, priority, type, category, tags, team_id, agent_id, customer_id, contact_name, contact_email, contact_phone,
          item_id, serial_no, cover, warranty_id, contract_id, sla_id, first_due_at, resolve_due_at, created_by, plan_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26) returning id`,
        [c, number, t.subject, t.description, t.channel, t.agent_id ? 'open' : 'new', t.priority, t.type, t.category, t.tags, t.team_id, t.agent_id, t.customer_id, t.contact_name, t.contact_email, t.contact_phone,
          t.item_id, t.serial_no, t.cover, cov?.warranty_id ?? null, cov?.contract_id ?? null, sla?.id ?? null, d.first, d.resolve, by.id, plan?.id ?? null])).rows[0].id;
      if (plan) await sysNote(cl, id, `Support plan: ${plan.name}`);
      if (t.description) await cl.query(`insert into hd_message (ticket_id, kind, body, user_id, author) values ($1,'customer',$2,null,$3)`, [id, t.description, t.contact_name || 'Customer']);
      if (cov?.detail) await sysNote(cl, id, cov.detail);
      for (const n of rr.notes) await cl.query(`insert into hd_message (ticket_id, kind, body, author) values ($1,'note',$2,'Numera')`, [id, n]);
      if (t.agent_id && !agent) await sysNote(cl, id, `Assigned automatically to ${(await cl.query('select name from app_user where id = $1', [t.agent_id])).rows[0]?.name}`);
      if (req.user) await audit(cl, req, 'hd_ticket', id, 'insert', null, { number, channel, priority: t.priority });
      await cl.query('commit'); return { id, number, agent_id: t.agent_id, priority: t.priority, team_id: t.team_id, cover: t.cover };
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
  }
  app.post('/api/hd/tickets', h(async (req) => { await mustAgent(req); return createTicket(req, companyOf(req), req.body || {}, { id: req.user.id, name: req.user.name }); }));

  /** Moves a ticket to a status, stopping or restarting the SLA clock and stamping resolution. */
  async function setStatus(cl: pg.PoolClient | pg.Pool, c: string, t: any, status: string) {
    const now = new Date(); const cal = await calOf(c); const sets: string[] = ['status = $2', 'updated_at = now()']; const args: any[] = [t.id, status];
    const wasPaused = !!t.paused_at, pause = PAUSED.includes(status), live = ['new', 'open'].includes(status);
    if (pause && !wasPaused) sets.push('paused_at = now()');
    if (!pause && wasPaused) { const m = workingBetween(new Date(t.paused_at).getTime(), now.getTime(), cal);
      args.push(m); sets.push(`paused_at = null, paused_minutes = paused_minutes + $${args.length}`);
      if (live && m > 0) { // push the due times on by the working minutes the clock was stopped
        if (!t.first_response_at && t.first_due_at) { args.push(new Date(addWorking(new Date(t.first_due_at).getTime(), m, cal))); sets.push(`first_due_at = $${args.length}`); }
        if (t.resolve_due_at) { args.push(new Date(addWorking(new Date(t.resolve_due_at).getTime(), m, cal))); sets.push(`resolve_due_at = $${args.length}`); } } }
    if (status === 'resolved') { sets.push('resolved_at = now()'); if (t.resolve_due_at && new Date(t.resolve_due_at) < now && !wasPaused) sets.push('resolve_breached = true'); }
    if (status === 'closed') sets.push('closed_at = now()', 'resolved_at = coalesce(resolved_at, now())');
    if (live && ['resolved', 'closed'].includes(t.status)) sets.push('resolved_at = null, closed_at = null');
    await cl.query(`update hd_ticket set ${sets.join(', ')} where id = $1`, args);
    if (status === 'resolved' && t.status !== 'resolved') await (app as any).hdAskRating?.(cl, c, t);   // HDK-06: rating link
  }

  app.put('/api/hd/tickets/:id', h(async (req) => { await mustAgent(req); const c = companyOf(req); const t = await ticketRow(c, req.params.id); const b: any = req.body || {};
    if (['closed', 'merged'].includes(t.status)) throw new Bad(`The ticket is ${t.status}: reopen it to change it`, 409);
    const sets: string[] = ['updated_at = now()']; const args: any[] = [t.id]; const changed: string[] = [];
    const put = (col: string, v: any, label: string) => { args.push(v); sets.push(`${col} = $${args.length}`); changed.push(label); };
    if (b.subject !== undefined) { const s = str(b.subject, 200); if (!s) throw new Bad('Give the subject'); put('subject', s, 'subject'); }
    if (b.type !== undefined) { if (!TYPES.includes(b.type)) throw new Bad('Unknown type'); put('type', b.type, 'type'); }
    if (b.category !== undefined) put('category', str(b.category, 60) || null, 'category');
    if (b.tags !== undefined) put('tags', (Array.isArray(b.tags) ? b.tags : String(b.tags).split(',')).map((x: any) => str(x, 30).toLowerCase()).filter(Boolean).slice(0, 10), 'tags');
    if (b.team_id !== undefined) { const r = b.team_id ? (await db.query(`select id from hd_team where id = $1 and company_id = $2`, [uuidOk(b.team_id) ? b.team_id : null, c])).rows[0] : null; if (b.team_id && !r) throw new Bad('No such team'); put('team_id', r?.id ?? null, 'team'); }
    if (b.agent_id !== undefined) { const u = await userIn(c, b.agent_id || null); put('agent_id', u?.id ?? null, u ? `agent ${u.name}` : 'agent removed'); if (u && t.status === 'new') put('status', 'open', 'status'); }
    if (b.customer_id !== undefined) { const r = b.customer_id ? (await db.query(`select id from ledger where id = $1 and company_id = $2`, [uuidOk(b.customer_id) ? b.customer_id : null, c])).rows[0] : null; if (b.customer_id && !r) throw new Bad('No such customer'); put('customer_id', r?.id ?? null, 'customer'); }
    for (const [k, n] of [['contact_name', 100], ['contact_phone', 15]] as const) if (b[k] !== undefined) put(k, str(b[k], n) || null, k.replace('_', ' '));
    if (b.contact_email !== undefined) { const e = str(b.contact_email, 120).toLowerCase(); if (e && !EMAIL.test(e)) throw new Bad('That e-mail address does not look right'); put('contact_email', e || null, 'e-mail'); }
    if (b.item_id !== undefined || b.serial_no !== undefined) {
      const itemId = b.item_id !== undefined ? (b.item_id ? (await db.query(`select id from item where id = $1 and company_id = $2`, [uuidOk(b.item_id) ? b.item_id : null, c])).rows[0]?.id : null) : t.item_id;
      if (b.item_id && !itemId) throw new Bad('No such item'); const serial = b.serial_no !== undefined ? (str(b.serial_no, 60).toUpperCase() || null) : t.serial_no;
      put('item_id', itemId, 'item'); put('serial_no', serial, 'serial');
      const cov = await coverOf(req, b.customer_id !== undefined ? b.customer_id : t.customer_id, itemId, serial); put('cover', cov?.cover ?? null, 'cover'); put('warranty_id', cov?.warranty_id ?? null, 'warranty'); put('contract_id', cov?.contract_id ?? null, 'contract'); changed.splice(-3);
    }
    if (b.priority !== undefined && b.priority !== t.priority) { if (!PRIORITIES.includes(b.priority)) throw new Bad('Unknown priority'); put('priority', b.priority, `priority ${b.priority}`);
      // due times worked out again from when the ticket came in, less the time the clock was stopped
      const sla = t.sla_id ? (await db.query(`select targets from hd_sla where id = $1`, [t.sla_id])).rows[0] : null; const cal = await calOf(c);
      const d = dues(cal, new Date(t.created_at).getTime(), sla, b.priority);
      put('first_due_at', new Date(addWorking(d.first.getTime(), t.paused_minutes, cal)), 'first due'); put('resolve_due_at', new Date(addWorking(d.resolve.getTime(), t.paused_minutes, cal)), 'resolve due'); changed.splice(-2); }
    if (changed.length) { await db.query(`update hd_ticket set ${sets.join(', ')} where id = $1`, args);
      await sysNote(db, t.id, `${req.user.name} changed ${[...new Set(changed)].join(', ')}`); await audit(db, req, 'hd_ticket', t.id, 'update', null, b); }
    return { ok: true }; }));

  app.post('/api/hd/tickets/:id/reply', h(async (req) => { await mustAgent(req); const c = companyOf(req); const t = await ticketRow(c, req.params.id);
    const body = str(req.body?.body, 8000); if (!body) throw new Bad('Write the reply');
    if (['closed', 'merged'].includes(t.status)) throw new Bad(`The ticket is ${t.status}`, 409);
    const status = ['open', 'pending', 'on_hold', 'resolved'].includes(req.body?.status) ? req.body.status : 'pending';
    const cl = await db.connect();
    try { await cl.query('begin');
      await cl.query(`insert into hd_message (ticket_id, kind, body, user_id) values ($1,'reply',$2,$3)`, [t.id, body, req.user.id]);
      if (!t.first_response_at) await cl.query(`update hd_ticket set first_response_at = now(), first_breached = first_breached or (first_due_at < now() and paused_at is null) where id = $1`, [t.id]);
      if (!t.agent_id) await cl.query(`update hd_ticket set agent_id = $2 where id = $1`, [t.id, req.user.id]);
      const fresh = (await cl.query(`select * from hd_ticket where id = $1`, [t.id])).rows[0];
      if (status !== t.status) await setStatus(cl, c, fresh, status); else await cl.query(`update hd_ticket set updated_at = now() where id = $1`, [t.id]);
      await audit(cl, req, 'hd_ticket', t.id, 'update', null, { reply: true, status }); await cl.query('commit');
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    const mailed = await (app as any).hdMailReply?.(c, t, body);   // HDK-04: e-mail the reply when switched on
    if (mailed) await sysNote(db, t.id, mailed === 'sent' ? `Reply e-mailed to ${t.contact_email}` : `Reply could not be e-mailed to ${t.contact_email} (see Portal and Channels)`);
    // WA-06: a WhatsApp ticket's reply goes back on WhatsApp when that module is on
    const waed = t.channel === 'whatsapp' && await moduleOn(db, c, 'whatsapp') ? await (app as any).waTicketReply?.(c, t, body) : null;
    if (waed) await sysNote(db, t.id, waed === 'sent' ? `Reply sent on WhatsApp to ${t.contact_phone}` : `Reply could not be sent on WhatsApp to ${t.contact_phone} (see WhatsApp Message Log)`);
    return { ok: true, status, mailed: mailed ?? null, whatsapp: waed ?? null }; }));

  app.post('/api/hd/tickets/:id/note', h(async (req) => { await mustAgent(req); const c = companyOf(req); const t = await ticketRow(c, req.params.id);
    const body = str(req.body?.body, 8000); if (!body) throw new Bad('Write the note');
    await db.query(`insert into hd_message (ticket_id, kind, body, user_id) values ($1,'note',$2,$3)`, [t.id, body, req.user.id]); await db.query(`update hd_ticket set updated_at = now() where id = $1`, [t.id]); return { ok: true }; }));

  /** What the customer said (a call, e-mail or portal reply): reopens and restarts the clock, runs customer-reply rules. */
  async function customerSays(c: string, t: any, body: string, who: string) {
    if (t.status === 'merged') { const m = (await db.query(`select * from hd_ticket where id = $1`, [t.merged_into])).rows[0]; if (m) return customerSays(c, m, body, who); }
    const cl = await db.connect();
    try { await cl.query('begin');
      await cl.query(`insert into hd_message (ticket_id, kind, body, author) values ($1,'customer',$2,$3)`, [t.id, body, who]);
      const cur = (await cl.query(`select * from hd_ticket where id = $1 for update`, [t.id])).rows[0];
      if (cur.status !== 'open' && cur.status !== 'new') await setStatus(cl, c, cur, 'open'); else await cl.query(`update hd_ticket set updated_at = now() where id = $1`, [t.id]);
      const rr = await runRules(cl, c, 'customer_reply', { ...cur, description: body });
      if (rr.ticket.priority !== cur.priority || rr.ticket.agent_id !== cur.agent_id || rr.ticket.team_id !== cur.team_id || rr.ticket.tags.join() !== cur.tags.join())
        await cl.query(`update hd_ticket set priority = $2, agent_id = $3, team_id = $4, tags = $5, category = $6 where id = $1`, [t.id, rr.ticket.priority, rr.ticket.agent_id, rr.ticket.team_id, rr.ticket.tags, rr.ticket.category]);
      for (const n of rr.notes) await cl.query(`insert into hd_message (ticket_id, kind, body, author) values ($1,'note',$2,'Numera')`, [t.id, n]);
      await cl.query('commit');
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    return { ok: true, id: t.id };
  }
  app.post('/api/hd/tickets/:id/customer', h(async (req) => { await mustAgent(req); const c = companyOf(req); const t = await ticketRow(c, req.params.id);
    const body = str(req.body?.body, 8000); if (!body) throw new Bad("Write what the customer said"); if (t.status === 'closed') throw new Bad('The ticket is closed: open a new one', 409);
    return customerSays(c, t, body, t.contact_name || t.customer || 'Customer'); }));

  app.post('/api/hd/tickets/:id/status', h(async (req) => { await mustAgent(req); const c = companyOf(req); const t = await ticketRow(c, req.params.id); const to = String(req.body?.status || '');
    if (!['open', 'pending', 'on_hold', 'resolved', 'closed'].includes(to)) throw new Bad('Unknown status');
    if (t.status === 'merged') throw new Bad(`Merged into ${t.merged_number}`, 409); if (t.status === to) return { ok: true };
    if (t.status === 'closed') throw new Bad('A closed ticket cannot be reopened: open a new one', 409);
    const note = str(req.body?.note, 2000); if (to === 'resolved' && !note && !(await db.query(`select 1 from hd_message where ticket_id = $1 and kind = 'reply'`, [t.id])).rowCount) throw new Bad('Say how it was resolved (or reply to the customer first)');
    await setStatus(db, c, t, to);
    await sysNote(db, t.id, `${req.user.name}: ${t.status} → ${to}${note ? ` (${note})` : ''}`);
    if (note && to === 'resolved') await db.query(`insert into hd_message (ticket_id, kind, body, user_id) values ($1,'note',$2,$3)`, [t.id, 'Resolution: ' + note, req.user.id]);
    await audit(db, req, 'hd_ticket', t.id, 'update', { status: t.status }, { status: to }); return { ok: true }; }));

  app.post('/api/hd/tickets/:id/merge', h(async (req) => { await mustAgent(req); const c = companyOf(req); const t = await ticketRow(c, req.params.id); const into = await ticketRow(c, String(req.body?.into || ''));
    if (t.id === into.id) throw new Bad('Choose a different ticket'); if (['closed', 'merged'].includes(t.status) || ['closed', 'merged'].includes(into.status)) throw new Bad('Both tickets must be open', 409);
    if (t.customer_id && into.customer_id && t.customer_id !== into.customer_id) throw new Bad('The tickets are for different customers', 409);
    const cl = await db.connect();
    try { await cl.query('begin');
      await cl.query(`update hd_message set ticket_id = $2 where ticket_id = $1`, [t.id, into.id]);
      await cl.query(`update hd_ticket set status = 'merged', merged_into = $2, paused_at = null, updated_at = now(), closed_at = now() where id = $1`, [t.id, into.id]);
      await cl.query(`update hd_ticket set tags = (select array(select distinct unnest(tags || $2::text[]))), customer_id = coalesce(customer_id, $3), updated_at = now() where id = $1`, [into.id, t.tags, t.customer_id]);
      await sysNote(cl, into.id, `${t.number} (${t.subject}) merged into this ticket by ${req.user.name}`);
      await audit(cl, req, 'hd_ticket', t.id, 'update', null, { merged_into: into.number }); await cl.query('commit');
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    return { ok: true, into: into.number }; }));

  /** Sends an engineer: opens a service ticket (Sales › Service) from this ticket. */
  app.post('/api/hd/tickets/:id/field-service', h(async (req) => { await mustAgent(req); const c = companyOf(req); const t = await ticketRow(c, req.params.id);
    if (t.service_ticket_id) throw new Bad(`Already sent as ${t.service_ticket}`, 409); if (!t.customer_id) throw new Bad('Link the customer first');
    const pri: Record<string, string> = { urgent: 'critical', high: 'high', medium: 'normal', low: 'low' };
    const r = await inject(req, 'POST', '/api/service/tickets', { customer_id: t.customer_id, item_id: t.item_id, serial_no: t.serial_no, contact: [t.contact_name, t.contact_phone].filter(Boolean).join(' '), site: str(req.body?.site, 200) || null,
      kind: 'breakdown', priority: pri[t.priority], problem: `${t.subject} (helpdesk ${t.number})`, engineer: str(req.body?.engineer, 80) || null });
    await db.query(`update hd_ticket set service_ticket_id = $2, updated_at = now() where id = $1`, [t.id, r.id]);
    await sysNote(db, t.id, `Engineer visit opened: service ticket ${r.number} (${r.cover})`); return r; }));

  // ---------- summary and the SLA sweep ----------
  app.get('/api/hd/summary', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select count(*) filter (where status = any($2))::int open, count(*) filter (where status = 'new')::int new, count(*) filter (where status = any($2) and agent_id is null)::int unassigned,
      count(*) filter (where status = any($2) and agent_id = $3)::int mine, count(*) filter (where status = any($2) and paused_at is null and ((first_response_at is null and first_due_at < now()) or resolve_due_at < now()))::int overdue,
      count(*) filter (where status = any($2) and paused_at is null and resolve_due_at::date = (now() at time zone 'Asia/Kolkata')::date)::int due_today,
      count(*) filter (where status = 'pending')::int pending, count(*) filter (where status in ('resolved','closed') and resolved_at > now() - interval '1 day')::int resolved_today
      from hd_ticket where company_id = $1`, [c, ACTIVE, req.user?.id])).rows[0]; }));

  /** A fresh rating link for a resolved ticket, to send by WhatsApp or SMS (the old one stops working). */
  app.post('/api/hd/tickets/:id/rating-link', h(async (req) => { await mustAgent(req); const c = companyOf(req); const t = await ticketRow(c, req.params.id);
    if (!['resolved', 'closed'].includes(t.status)) throw new Bad('Resolve the ticket first', 409);
    const tok = await (app as any).hdAskRating?.(db, c, { ...t, contact_email: null }); if (!tok) throw new Bad('Satisfaction ratings are switched off in Portal and Channels', 409);
    return { url: `#/rate/${tok}` }; }));
  app.post('/api/hd/sweep', h(async (req) => { mustAdmin(req); return hdSweep(db, companyOf(req)); }));
  if (opts.scheduler) { const tick = () => hdSweep(db).catch(e => app.log.error(e)); setTimeout(tick, 30000).unref(); setInterval(tick, 5 * 60000).unref(); }

  registerHelpdeskReports(app, db, calOf); registerHelpdeskPlans(app, db);
  (app as any).hdCreateTicket = createTicket; (app as any).hdCustomerSays = customerSays; (app as any).hdSetStatus = setStatus;
}

/** Flags SLA breaches, escalates (level 1: team lead or agent; level 2: the SLA's second level once overdue by half the target again), and auto-closes resolved tickets. */
export async function hdSweep(db: pg.Pool, company?: string, at: Date = new Date()) {
  const out = { first: 0, resolve: 0, level2: 0, closed: 0 };
  if (!company) { // scheduler: every company with live tickets that has the module on
    for (const r of (await db.query(`select distinct company_id from hd_ticket where status in ('new','open','resolved')`)).rows)
      if (await moduleOn(db, r.company_id, 'helpdesk')) { const x = await hdSweep(db, r.company_id, at); out.first += x.first; out.resolve += x.resolve; out.level2 += x.level2; out.closed += x.closed; }
    return out;
  }
  const where = company ? 'and t.company_id = $2' : ''; const args: any[] = company ? [at, company] : [at];
  const note = (id: string, body: string) => db.query(`insert into hd_message (ticket_id, kind, body, author) values ($1,'system',$2,'Numera')`, [id, body]);
  const who = (r: any) => r.lead || r.agent || 'the owner';
  const live = `t.status in ('new','open') and t.paused_at is null`;
  const base = `select t.id, t.number, t.escalation, l.name lead, a.name agent, s2.name l2, extract(epoch from (t.resolve_due_at - t.created_at)) span from hd_ticket t left join hd_team tm on tm.id = t.team_id
    left join app_user l on l.id = tm.escalate_to left join app_user a on a.id = t.agent_id left join hd_sla s on s.id = t.sla_id left join app_user s2 on s2.id = s.escalate_l2`;
  for (const r of (await db.query(`${base} where ${live} and t.first_response_at is null and not t.first_breached and t.first_due_at < $1::timestamptz ${where}`, args)).rows) {
    await db.query(`update hd_ticket set first_breached = true, escalation = greatest(escalation, 1) where id = $1`, [r.id]); await note(r.id, `First response overdue: escalated to ${who(r)}`); out.first++; }
  for (const r of (await db.query(`${base} where ${live} and not t.resolve_breached and t.resolve_due_at < $1::timestamptz ${where}`, args)).rows) {
    await db.query(`update hd_ticket set resolve_breached = true, escalation = greatest(escalation, 1) where id = $1`, [r.id]); await note(r.id, `Resolution overdue: escalated to ${who(r)}`); out.resolve++; }
  for (const r of (await db.query(`${base} where ${live} and t.escalation = 1 and t.resolve_due_at + (t.resolve_due_at - t.created_at) / 2 < $1::timestamptz ${where}`, args)).rows) {
    await db.query(`update hd_ticket set escalation = 2 where id = $1`, [r.id]); await note(r.id, `Still not resolved well past the due time: escalated to ${r.l2 || 'the owner'} (level 2)`); out.level2++; }
  for (const r of (await db.query(`select t.id from hd_ticket t join hd_setting s on s.company_id = t.company_id where t.status = 'resolved' and s.auto_close_days > 0 and t.resolved_at < $1::timestamptz - make_interval(days => s.auto_close_days) ${where}`, args)).rows) {
    await db.query(`update hd_ticket set status = 'closed', closed_at = $2 where id = $1`, [r.id, at]); await note(r.id, 'Closed automatically: no reply after it was resolved'); out.closed++; }
  return out;
}
