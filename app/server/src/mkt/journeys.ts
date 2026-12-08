// MKT-07 Automation journeys: a trigger (new lead, lead stage, new customer, tag, birthday, no purchase for N days, a
// form or survey, or by hand) starts a contact on a path of steps: wait, send a template, add a tag, make a CRM task,
// move the lead's stage, or branch on whether the last message was opened, clicked or read.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { isUuid } from './common.ts';
import { cleanTags, listMembers } from './audience.ts';
import { addrOf } from './sender.ts';
import { crmTask, lapsedContacts, leadContacts, leadStage, newCustomerContacts } from './sources.ts';

type Db = pg.Pool | pg.PoolClient;
export const TRIGGERS: Record<string, { label: string; value?: string }> = {
  manual: { label: 'Added by hand (or from a list)' },
  lead_new: { label: 'A new lead comes in' },
  lead_stage: { label: 'A lead moves to a stage', value: 'Stage' },
  customer_new: { label: 'A new customer is added' },
  tag_added: { label: 'A contact gets a tag', value: 'Tag' },
  birthday: { label: 'On the contact\'s birthday' },
  no_purchase: { label: 'No purchase for some days', value: 'Days' },
  form: { label: 'Fills a sign-up form', value: 'Form' },
  survey: { label: 'Answers a survey', value: 'Survey' },
};
export type Step = { type: 'wait'; days: number; hours?: number } | { type: 'send'; template_id: string | null } | { type: 'tag'; tag: string; remove?: boolean }
  | { type: 'task'; title: string; kind: string; days: number } | { type: 'stage'; stage: string } | { type: 'branch'; if: 'opened' | 'clicked' | 'read'; yes: number; no: number } | { type: 'exit' };

/** Checks the steps; `strict` (to switch it on) also needs every send step to have a template. */
export function cleanSteps(v: unknown, strict = false): Step[] {
  if (!Array.isArray(v)) throw new Bad('Steps must be a list'); if (v.length > 30) throw new Bad('At most 30 steps');
  return v.map((s: any, i): Step => {
    const at = `Step ${i + 1}`;
    switch (s?.type) {
      case 'wait': { const d = Number(s.days ?? 0), hr = Number(s.hours ?? 0); if (!(d >= 0 && d <= 365 && hr >= 0 && hr <= 23) || d + hr === 0) throw new Bad(`${at}: wait 1 hour to 365 days`); return { type: 'wait', days: Math.floor(d), hours: Math.floor(hr) }; }
      case 'send': { const t = s.template_id || null; if (t && !isUuid(t)) throw new Bad(`${at}: choose the template`); if (strict && !t) throw new Bad(`${at}: choose the template to send`); return { type: 'send', template_id: t }; }
      case 'tag': { const [t] = cleanTags([s.tag]); if (!t) throw new Bad(`${at}: give the tag`); return { type: 'tag', tag: t, remove: !!s.remove }; }
      case 'task': { const title = str(s.title, 120); if (!title) throw new Bad(`${at}: give the task`); const d = Number(s.days ?? 0); if (!(d >= 0 && d <= 90)) throw new Bad(`${at}: due in 0 to 90 days`);
        return { type: 'task', title, kind: ['call', 'visit', 'email', 'whatsapp', 'meeting', 'todo'].includes(s.kind) ? s.kind : 'call', days: Math.floor(d) }; }
      case 'stage': { if (!['contacted', 'qualified', 'quoted'].includes(s.stage)) throw new Bad(`${at}: a journey can move a lead to contacted, qualified or quoted`); return { type: 'stage', stage: s.stage }; }
      case 'branch': { if (!['opened', 'clicked', 'read'].includes(s.if)) throw new Bad(`${at}: branch on opened, clicked or read`);
        const ok = (n: any) => Number.isInteger(Number(n)) && Number(n) > i && Number(n) <= v.length; // forward only (no loops); = length means end
        if (!ok(s.yes) || !ok(s.no)) throw new Bad(`${at}: "yes" and "no" must go to a later step or the end`);
        return { type: 'branch', if: s.if, yes: Number(s.yes), no: Number(s.no) }; }
      case 'exit': return { type: 'exit' };
    }
    throw new Bad(`${at}: choose what it does`);
  });
}

export const PRESETS: { key: string; name: string; trigger: string; trigger_value?: string; steps: any[] }[] = [
  { key: 'welcome', name: 'Welcome new leads', trigger: 'lead_new', steps: [{ type: 'send', template_id: null }, { type: 'wait', days: 2 }, { type: 'branch', if: 'opened', yes: 4, no: 3 }, { type: 'send', template_id: null }, { type: 'task', title: 'Call the new lead', kind: 'call', days: 1 }, { type: 'stage', stage: 'contacted' }] },
  { key: 'winback', name: 'Win back customers who stopped buying', trigger: 'no_purchase', trigger_value: '90', steps: [{ type: 'send', template_id: null }, { type: 'wait', days: 7 }, { type: 'branch', if: 'clicked', yes: 5, no: 3 }, { type: 'send', template_id: null }, { type: 'exit' }, { type: 'task', title: 'Follow up the offer', kind: 'call', days: 1 }] },
  { key: 'birthday', name: 'Birthday wishes', trigger: 'birthday', steps: [{ type: 'send', template_id: null }, { type: 'tag', tag: 'birthday-wished' }] },
  { key: 'nurture', name: 'Nurture qualified leads', trigger: 'lead_stage', trigger_value: 'qualified', steps: [{ type: 'send', template_id: null }, { type: 'wait', days: 3 }, { type: 'send', template_id: null }, { type: 'wait', days: 4 }, { type: 'task', title: 'Send a quotation', kind: 'email', days: 0 }] },
];

/** Starts contacts on a journey. Without re-entry a contact goes through once; with it, again after the last run ended. */
export async function enroll(db: Db, j: any, contactIds: string[], note = '') {
  if (j.status !== 'active' || !contactIds.length) return 0;
  const r = await db.query(`insert into mkt_journey_run (journey_id, contact_id, log)
    select $1, k.id, jsonb_build_array(jsonb_build_object('at', now(), 'did', $4::text)) from mkt_contact k where k.company_id = $2 and k.id = any($3::uuid[])
      and not exists (select 1 from mkt_journey_run r where r.journey_id = $1 and r.contact_id = k.id and ($5 = false or r.status = 'active'))`,
    [j.id, j.company_id, [...new Set(contactIds)], ('Started' + (note ? ': ' + note : '')).slice(0, 200), !j.re_enter]);
  return r.rowCount ?? 0;
}

/** Looks for contacts who meet each active journey's trigger since it was last checked. */
export async function checkTriggers(db: Db, company?: string) {
  const js = (await db.query(`select * from mkt_journey where status = 'active' and ($1::uuid is null or company_id = $1)`, [company ?? null])).rows;
  let started = 0;
  for (const j of js) {
    if (!(await moduleOn(db, j.company_id, 'marketing'))) continue;
    const now = new Date(); const since = new Date(Math.max(new Date(j.checked_at ?? j.activated_at).getTime(), new Date(j.activated_at).getTime()));
    let ids: string[] = []; let note = TRIGGERS[j.trigger]?.label ?? j.trigger; let jj = j;
    if (j.trigger === 'lead_new') ids = await leadContacts(db, j.company_id, since);
    else if (j.trigger === 'lead_stage') ids = await leadContacts(db, j.company_id, since, j.trigger_value);
    else if (j.trigger === 'customer_new') ids = await newCustomerContacts(db, j.company_id, since);
    else if (j.trigger === 'tag_added') { ids = (await db.query(`select id from mkt_contact where company_id = $1 and $2 = any(tags)`, [j.company_id, j.trigger_value])).rows.map((r: any) => r.id); jj = { ...j, re_enter: false }; }
    else if (j.trigger === 'birthday') ids = (await db.query(`select k.id from mkt_contact k where k.company_id = $1 and to_char(k.birthday,'MM-DD') = to_char(now() at time zone 'Asia/Kolkata','MM-DD')
        and not exists (select 1 from mkt_journey_run r where r.journey_id = $2 and r.contact_id = k.id and r.started_at > now() - interval '300 days')`, [j.company_id, j.id])).rows.map((r: any) => r.id);
    else if (j.trigger === 'no_purchase') { const d = Number(j.trigger_value) || 90;
      const fresh = new Set((await db.query(`select contact_id from mkt_journey_run where journey_id = $1 and started_at > now() - make_interval(days => $2)`, [j.id, d])).rows.map((r: any) => r.contact_id));
      ids = (await lapsedContacts(db, j.company_id, d)).filter(id => !fresh.has(id)); jj = { ...j, re_enter: true }; note += ` (${d} days)`; }
    if (['birthday'].includes(j.trigger)) jj = { ...j, re_enter: true };
    started += await enroll(db, jj, ids, note);
    await db.query(`update mkt_journey set checked_at = $2 where id = $1`, [j.id, now]);
  }
  return started;
}

/** Moves due runs along their steps. A wait ends the turn; a send queues the message (sent by the queue right after). */
export async function runJourneys(db: Db, company?: string) {
  const runs = (await db.query(`select r.*, j.steps, j.company_id, j.status jstatus, j.provider_ids from mkt_journey_run r join mkt_journey j on j.id = r.journey_id
      where r.status = 'active' and r.next_at <= now() and j.status = 'active' and ($1::uuid is null or j.company_id = $1) order by r.next_at limit 500`, [company ?? null])).rows;
  const on = new Map<string, boolean>(); const crmOn = new Map<string, boolean>(); let moved = 0;
  for (const r of runs) {
    if (!on.has(r.company_id)) { on.set(r.company_id, await moduleOn(db, r.company_id, 'marketing')); crmOn.set(r.company_id, await moduleOn(db, r.company_id, 'crm')); }
    if (!on.get(r.company_id)) continue;
    const k = (await db.query(`select id, name, email, phone, lead_id, ledger_id, tags from mkt_contact where id = $1`, [r.contact_id])).rows[0];
    const steps: Step[] = r.steps; const log: any[] = []; let step = r.step, next: Date | null = null, status = 'active', last = r.last_message_id;
    const say = (did: string) => log.push({ at: new Date().toISOString(), step: step + 1, did });
    for (let guard = 0; guard < 40 && status === 'active' && !next; guard++) {
      const s = steps[step];
      if (!s) { status = 'done'; say('Finished'); break; }
      try {
        if (s.type === 'wait') { next = new Date(Date.now() + ((s.days || 0) * 24 + (s.hours || 0)) * 3600e3); say(`Waiting ${s.days ? s.days + ' day(s)' : ''}${s.hours ? ' ' + s.hours + ' hour(s)' : ''}`.trim()); step++; }
        else if (s.type === 'send') {
          const t = s.template_id ? (await db.query(`select id, channel, name, archived from mkt_template where id = $1 and company_id = $2`, [s.template_id, r.company_id])).rows[0] : null;
          if (!t || t.archived) { say('Template missing or archived: not sent'); step++; continue; }
          const pid = isUuid(r.provider_ids?.[t.channel]) ? r.provider_ids[t.channel] : null;
          last = (await db.query(`insert into mkt_message (company_id, journey_id, contact_id, channel, provider_id, template_id, to_addr, body) values ($1,$2,$3,$4,$5,$6,$7,'') returning id`,
            [r.company_id, r.journey_id, k.id, t.channel, pid, t.id, addrOf(k, t.channel) || '-'])).rows[0].id;
          say(`Queued "${t.name}" by ${t.channel}`); step++;
        }
        else if (s.type === 'tag') {
          await db.query(`update mkt_contact set tags = ${s.remove ? 'array_remove(tags, $2)' : 'array(select distinct unnest(tags || array[$2]::text[]))'}, updated_at = now() where id = $1`, [k.id, s.tag]);
          say(`${s.remove ? 'Removed' : 'Added'} tag ${s.tag}`); step++;
        }
        else if (s.type === 'task') {
          if (!crmOn.get(r.company_id)) say('CRM is not switched on: no task made');
          else if (!k.lead_id && !k.ledger_id) say('Not a lead or customer: no task made');
          else { await crmTask(db, r.company_id, k, s.title, s.kind, s.days); say(`Made CRM task "${s.title}"`); }
          step++;
        }
        else if (s.type === 'stage') { say(k.lead_id && await leadStage(db, k.lead_id, s.stage) ? `Lead moved to ${s.stage}` : 'Lead stage not changed'); step++; }
        else if (s.type === 'branch') {
          const m = last ? (await db.query(`select opened_at, clicked_at, read_at from mkt_message where id = $1`, [last])).rows[0] : null;
          const yes = !!m && (s.if === 'opened' ? !!(m.opened_at || m.read_at) : s.if === 'clicked' ? !!m.clicked_at : !!m.read_at);
          say(`${s.if}? ${yes ? 'yes' : 'no'}`); step = yes ? s.yes : s.no;
        }
        else if (s.type === 'exit') { status = 'exited'; say('Ended here'); }
      } catch (e: any) { status = 'failed'; say('Stopped: ' + String(e?.message || e).slice(0, 150)); }
    }
    if (status === 'active' && !next && !steps[step]) { status = 'done'; say('Finished'); }
    await db.query(`update mkt_journey_run set step = $2, next_at = coalesce($3, next_at), status = $4, last_message_id = $5, log = (log || $6::jsonb), ended_at = case when $4 <> 'active' then now() end where id = $1`,
      [r.id, step, next, status, last, JSON.stringify(log)]);
    moved++;
  }
  return moved;
}

export function registerMktJourneys(app: FastifyInstance, db: pg.Pool) {
  const jOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No journey like that', 404);
    const j = (await db.query(`select * from mkt_journey where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!j) throw new Bad('No journey like that', 404); return j; };
  const fields = async (c: string, b: any, old: any = {}) => {
    const name = str(b.name ?? old.name, 120); if (!name) throw new Bad('Give the journey a name');
    const trigger = String(b.trigger ?? old.trigger ?? ''); if (!TRIGGERS[trigger]) throw new Bad('Choose what starts the journey');
    let tv: string | null = str(b.trigger_value ?? old.trigger_value ?? '', 100) || null;
    if (trigger === 'lead_stage' && !['new', 'contacted', 'qualified', 'quoted', 'won', 'lost'].includes(tv ?? '')) throw new Bad('Choose the lead stage');
    if (trigger === 'tag_added') { tv = cleanTags([tv ?? ''])[0] ?? null; if (!tv) throw new Bad('Give the tag'); }
    if (trigger === 'no_purchase' && !(Number(tv) >= 7 && Number(tv) <= 730)) throw new Bad('No purchase for 7 to 730 days');
    if ((trigger === 'form' || trigger === 'survey') && tv && !isUuid(tv)) throw new Bad(`Choose the ${trigger}`);
    if (!TRIGGERS[trigger].value) tv = null;
    const steps = cleanSteps(b.steps ?? old.steps ?? []);
    const tids = steps.flatMap(s => s.type === 'send' && s.template_id ? [s.template_id] : []);
    if (tids.length && (await db.query(`select count(distinct id)::int n from mkt_template where company_id = $1 and id = any($2::uuid[])`, [c, tids])).rows[0].n !== new Set(tids).size) throw new Bad('A template chosen is not there');
    return { name, trigger, trigger_value: tv, steps, re_enter: b.re_enter === undefined ? old.re_enter ?? false : !!b.re_enter };
  };
  app.get('/api/mkt/journeys/presets', h(async () => ({ triggers: TRIGGERS, presets: PRESETS })));
  app.get('/api/mkt/journeys', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select j.id, j.name, j.trigger, j.trigger_value, j.status, j.re_enter, jsonb_array_length(j.steps) steps, to_char(j.activated_at at time zone 'Asia/Kolkata','YYYY-MM-DD') activated_on,
        count(r.id) filter (where r.status = 'active')::int active, count(r.id) filter (where r.status = 'done')::int done, count(r.id) filter (where r.status in ('exited','failed'))::int exited,
        (select count(*)::int from mkt_message m where m.journey_id = j.id and m.status in ('sent','delivered','read')) sent
      from mkt_journey j left join mkt_journey_run r on r.journey_id = j.id where j.company_id = $1 group by j.id order by j.name`, [c])).rows; }));
  app.get('/api/mkt/journeys/:id', h(async (req) => { const c = companyOf(req); const j = await jOf(c, req.params.id);
    const at = (await db.query(`select step, count(*)::int n from mkt_journey_run where journey_id = $1 and status = 'active' group by 1`, [j.id])).rows;
    const runs = (await db.query(`select r.id, k.name, r.status, r.step, to_char(r.next_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') next_at, to_char(r.started_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') started_at, r.log
      from mkt_journey_run r join mkt_contact k on k.id = r.contact_id where r.journey_id = $1 order by r.started_at desc limit 300`, [j.id])).rows;
    const msgs = (await db.query(`select count(*) filter (where status in ('sent','delivered','read'))::int sent, count(*) filter (where opened_at is not null or read_at is not null)::int opened, count(*) filter (where clicked_at is not null)::int clicked, count(*) filter (where status = 'skipped')::int skipped from mkt_message where journey_id = $1`, [j.id])).rows[0];
    return { ...j, waiting_at: at, runs, messages: msgs }; }));
  app.post('/api/mkt/journeys', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const pre = b.preset ? PRESETS.find(p => p.key === b.preset) : null; if (b.preset && !pre) throw new Bad('No ready-made journey like that');
    const v = await fields(c, pre ? { ...pre, name: b.name || pre.name } : b);
    const id = (await db.query(`insert into mkt_journey (company_id, name, trigger, trigger_value, steps, re_enter, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, v.name, v.trigger, v.trigger_value, JSON.stringify(v.steps), v.re_enter, req.user?.id ?? null]))
      .rows[0].id;
    await audit(db, req, 'mkt_journey', id, 'insert', null, { name: v.name, trigger: v.trigger }); return { id }; }));
  app.put('/api/mkt/journeys/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const j = await jOf(c, req.params.id);
    if (j.status === 'active') throw new Bad('Pause the journey before changing it', 409);
    const v = await fields(c, req.body || {}, j);
    if (j.status === 'paused' && JSON.stringify(v.steps) !== JSON.stringify(j.steps) && v.steps.length < j.steps.length && (await db.query(`select 1 from mkt_journey_run where journey_id = $1 and status = 'active' and step >= $2 limit 1`, [j.id, v.steps.length])).rows[0])
      throw new Bad('Some contacts are on steps you removed. Add steps at the end instead, or end their runs first.', 409);
    await db.query(`update mkt_journey set name=$2, trigger=$3, trigger_value=$4, steps=$5, re_enter=$6, updated_at=now() where id=$1`, [j.id, v.name, v.trigger, v.trigger_value, JSON.stringify(v.steps), v.re_enter]);
    await audit(db, req, 'mkt_journey', j.id, 'update', { name: j.name, steps: j.steps.length }, { name: v.name, steps: v.steps.length }); return { ok: true }; }));
  app.delete('/api/mkt/journeys/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const j = await jOf(c, req.params.id);
    if (j.status === 'active') throw new Bad('Pause the journey first', 409);
    if ((await db.query(`select 1 from mkt_journey_run where journey_id = $1 limit 1`, [j.id])).rows[0]) throw new Bad('Contacts have been through this journey: pause it instead, to keep its history', 409);
    await db.query(`delete from mkt_journey where id = $1`, [j.id]); await audit(db, req, 'mkt_journey', j.id, 'delete', { name: j.name }, null); return { ok: true }; }));
  app.post('/api/mkt/journeys/:id/activate', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const j = await jOf(c, req.params.id);
    if (j.status === 'active') return { ok: true, status: 'active' };
    const steps = cleanSteps(j.steps, true); if (!steps.length) throw new Bad('Add at least one step');
    if (!steps.some(s => s.type === 'send' || s.type === 'task' || s.type === 'tag' || s.type === 'stage')) throw new Bad('The journey does nothing yet: add a send, tag, task or stage step');
    // from now on: earlier leads, customers and tags do not start it (birthdays and lapsed customers are checked daily)
    await db.query(`update mkt_journey set status = 'active', activated_at = coalesce(case when status = 'draft' then null else activated_at end, now()), checked_at = case when status = 'draft' then now() else checked_at end, updated_at = now() where id = $1`, [j.id]);
    await audit(db, req, 'mkt_journey', j.id, 'update', { status: j.status }, { status: 'active' }); return { ok: true, status: 'active' }; }));
  app.post('/api/mkt/journeys/:id/pause', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const j = await jOf(c, req.params.id);
    if (j.status !== 'active') throw new Bad('The journey is not running', 409);
    await db.query(`update mkt_journey set status = 'paused', updated_at = now() where id = $1`, [j.id]); await audit(db, req, 'mkt_journey', j.id, 'update', { status: 'active' }, { status: 'paused' }); return { ok: true, status: 'paused' }; }));
  /** Puts chosen contacts, or everyone on a list, on the journey now. */
  app.post('/api/mkt/journeys/:id/enroll', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const j = await jOf(c, req.params.id); const b: any = req.body || {};
    if (j.status !== 'active') throw new Bad('Switch the journey on first', 409);
    let ids: string[] = (Array.isArray(b.contact_ids) ? b.contact_ids : []).filter(isUuid);
    if (b.list_id) { if (!isUuid(b.list_id)) throw new Bad('No list like that', 404); const l = (await db.query(`select id, kind, rules from mkt_list where id = $1 and company_id = $2`, [b.list_id, c])).rows[0]; if (!l) throw new Bad('No list like that', 404); ids = [...ids, ...(await listMembers(db, c, l)).map((k: any) => k.id)]; }
    if (!ids.length) throw new Bad('Choose contacts or a list');
    const n = await enroll(db, j, ids, 'added by hand'); await audit(db, req, 'mkt_journey', j.id, 'update', null, { enrolled: n }); return { started: n, already: new Set(ids).size - n }; }));
  app.post('/api/mkt/journeys/:id/runs/:run/exit', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const j = await jOf(c, req.params.id);
    if (!isUuid(req.params.run)) throw new Bad('Not found', 404);
    const r = await db.query(`update mkt_journey_run set status = 'exited', ended_at = now(), log = log || jsonb_build_array(jsonb_build_object('at', now(), 'did', 'Taken off by hand')) where id = $1 and journey_id = $2 and status = 'active'`, [req.params.run, j.id]);
    if (!r.rowCount) throw new Bad('That run is not active', 409); return { ok: true }; }));
}

/** Starts a contact on the active journeys started by this form or survey (or by any form / any survey). */
export async function enrollFor(db: Db, c: string, trigger: 'form' | 'survey', id: string, contactId: string) {
  const js = (await db.query(`select * from mkt_journey where company_id = $1 and status = 'active' and trigger = $2 and (trigger_value is null or trigger_value = $3)`, [c, trigger, id])).rows;
  let n = 0; for (const j of js) n += await enroll(db, j, [contactId], trigger === 'form' ? 'filled a sign-up form' : 'answered a survey'); return n;
}
