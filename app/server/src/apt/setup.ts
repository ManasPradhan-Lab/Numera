// APT-01 appointment types, APT-02 staff, rooms and resources, weekly hours and time off; ASE1 settings (booking page,
// reminders, cut-off, channels). Changes need a sales, accounts or owner role.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { aptSettings, isUuid, typeOf } from './common.ts';
import { at, isDate, isTime, type Question } from './core.ts';

const GST = [0, 0.1, 0.25, 1.5, 3, 5, 12, 18, 28, 40];
const int = (v: any, lo: number, hi: number, what: string, dflt: number) => { if (v === '' || v == null) return dflt; const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw new Bad(`${what} must be a whole number from ${lo} to ${hi}`); return n; };

export function registerAptSetup(app: FastifyInstance, db: pg.Pool) {
  const edit = (req: any) => mustEdit(req, 'sales');
  const staffOk = async (c: string, ids: unknown) => { const list = [...new Set((Array.isArray(ids) ? ids : []).filter(isUuid))];
    if (list.length && (await db.query(`select count(*)::int n from employee where company_id = $1 and id = any($2)`, [c, list])).rows[0].n !== list.length) throw new Bad('A staff member is not in this company');
    return list as string[]; };

  // ---------- settings ----------
  app.get('/api/apt/settings', h(async (req) => { const c = companyOf(req); const s = await aptSettings(db, c);
    const wa = (await db.query(`select 1 from wa_purpose p join mkt_template t on t.id = p.template_id where p.company_id = $1 and p.purpose = 'appointment'`, [c]).catch(() => ({ rows: [] }))).rows.length > 0;
    const mail = !!(await db.query(`select 1 from mail_setting where company_id = $1`, [c])).rows[0];
    const gw = (await db.query(`select gateway from cp_setting where company_id = $1`, [c])).rows[0]?.gateway ?? 'test';
    return { ...s, wa_template: wa, mail_ready: mail, gateway: gw }; }));
  app.put('/api/apt/settings', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const before = await aptSettings(db, c);
    const step = Number(b.slot_step); if (![5, 10, 15, 20, 30, 60].includes(step)) throw new Bad('Slot step is 5, 10, 15, 20, 30 or 60 minutes');
    if (!isTime(b.day_from) || !isTime(b.day_to) || b.day_to <= b.day_from) throw new Bad('Give the usual day as from and to times, like 10:00 to 18:00');
    const rem = [...new Set((Array.isArray(b.remind_hours) ? b.remind_hours : String(b.remind_hours ?? '').split(',')).map((x: any) => String(x).trim()).filter(Boolean).map(Number))] as number[];
    if (rem.some(x => !Number.isInteger(x) || x < 1 || x > 168) || rem.length > 4) throw new Bad('Reminders: up to four hour marks from 1 to 168, like 24, 2');
    const site = str(b.site_url, 200); if (site && !/^https?:\/\/[^\s]+$/.test(site)) throw new Bad('Site address starts with http:// or https://');
    await db.query(`update apt_setting set page_on=$2, title=$3, intro=$4, slot_step=$5, day_from=$6, day_to=$7, remind_hours=$8, cancel_hours=$9, wa_on=$10, mail_on=$11, tell_staff=$12, site_url=$13, updated_at=now() where company_id = $1`,
      [c, b.page_on !== false, str(b.title, 120) || null, str(b.intro, 1000) || null, step, b.day_from, b.day_to, rem.sort((x, y) => y - x), int(b.cancel_hours, 0, 168, 'Cut-off hours', 4), b.wa_on !== false, b.mail_on !== false, b.tell_staff !== false, site || null]);
    await audit(db, req, 'apt_setting', c, 'update', before, b); return { ok: true }; }));
  app.post('/api/apt/settings/new-link', h(async (req) => { edit(req); const c = companyOf(req); await aptSettings(db, c);
    const key = randomBytes(9).toString('base64url'); await db.query(`update apt_setting set page_key = $2 where company_id = $1`, [c, key]);
    await audit(db, req, 'apt_setting', c, 'update', null, { page_key: 'changed' }); return { page_key: key }; }));

  // ---------- lists for the screens ----------
  app.get('/api/apt/lists', h(async (req) => { const c = companyOf(req);
    const staff = (await db.query(`select id, code, name, department, designation, phone from employee where company_id = $1 and dol is null order by name`, [c])).rows;
    const types = (await db.query(`select id, code, name, duration_min, seats, price::float price, color, active, (select array_agg(employee_id) from apt_type_staff where type_id = t.id) staff from apt_type t where company_id = $1 order by active desc, name`, [c])).rows.map((t: any) => ({ ...t, staff: t.staff ?? [] }));
    const resources = (await db.query(`select id, name, kind, capacity, active from apt_resource where company_id = $1 order by name`, [c])).rows;
    const customers = (await db.query(`select l.id, l.name, l.contact->>'phone' phone, l.contact->>'email' email from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'sd' order by l.name limit 1000`, [c])).rows;
    return { staff, types, resources, customers }; }));

  // ---------- resources ----------
  const cleanRes = (b: any) => { const name = str(b.name, 80); if (!name) throw new Bad('Give the name');
    return [name, ['room', 'equipment', 'vehicle', 'other'].includes(b.kind) ? b.kind : 'room', int(b.capacity, 1, 500, 'Capacity', 1), b.active !== false]; };
  app.post('/api/apt/resources', h(async (req) => { edit(req); const c = companyOf(req); const v = cleanRes(req.body || {});
    const id = (await db.query(`insert into apt_resource (company_id, name, kind, capacity, active) values ($1,$2,$3,$4,$5) returning id`, [c, ...v]).catch(e => { if (e.code === '23505') throw new Bad('There is already a resource with that name', 409); throw e; })).rows[0].id;
    await audit(db, req, 'apt_resource', id, 'insert', null, { name: v[0] }); return { id }; }));
  app.put('/api/apt/resources/:id', h(async (req) => { edit(req); const c = companyOf(req); const v = cleanRes(req.body || {});
    const r = await db.query(`update apt_resource set name=$3, kind=$4, capacity=$5, active=$6 where id = $1 and company_id = $2`, [isUuid(req.params.id) ? req.params.id : null, c, ...v]).catch(e => { if (e.code === '23505') throw new Bad('There is already a resource with that name', 409); throw e; });
    if (!r.rowCount) throw new Bad('No resource like that', 404); await audit(db, req, 'apt_resource', req.params.id, 'update', null, { name: v[0] }); return { ok: true }; }));

  // ---------- types ----------
  app.get('/api/apt/types', h(async (req) => { const c = companyOf(req);
    const ids = (await db.query(`select id from apt_type where company_id = $1 order by active desc, name`, [c])).rows;
    const out = []; for (const r of ids) { const t = await typeOf(db, c, r.id);
      const n = (await db.query(`select count(*) filter (where starts >= now() and status = 'booked')::int coming, count(*)::int total from apt_booking where type_id = $1`, [t.id])).rows[0]; out.push({ ...t, ...n }); }
    return out; }));
  const cleanType = async (c: string, b: any) => {
    const code = str(b.code, 12).toUpperCase().replace(/\s+/g, '-'); if (!/^[A-Z0-9-]{2,12}$/.test(code)) throw new Bad('Code: 2 to 12 letters, digits or dashes');
    const name = str(b.name, 100); if (!name) throw new Bad('Give the name');
    const price = b.price === '' || b.price == null ? 0 : Number(b.price); if (!(price >= 0 && price <= 10000000)) throw new Bad('Price must be 0 or more');
    const gst = b.gst_rate === '' || b.gst_rate == null ? 18 : Number(b.gst_rate); if (!GST.includes(gst)) throw new Bad('Choose a GST rate');
    const sac = str(b.sac, 8) || '998599'; if (!/^\d{4,8}$/.test(sac)) throw new Bad('SAC is 4 to 8 digits');
    const pay = ['none', 'optional', 'required'].includes(b.pay_mode) ? b.pay_mode : 'none'; if (pay !== 'none' && !(price > 0)) throw new Bad('Give a price to take payment');
    const qs: Question[] = (Array.isArray(b.questions) ? b.questions : []).slice(0, 10).map((q: any, i: number) => ({ id: str(q?.id, 20) || 'q' + (i + 1), label: str(q?.label, 150), required: !!q?.required,
      kind: ['text', 'long', 'choice'].includes(q?.kind) ? q.kind : 'text', options: q?.kind === 'choice' ? (Array.isArray(q.options) ? q.options : String(q.options ?? '').split(',')).map((x: any) => str(x, 60)).filter(Boolean) : undefined }));
    if (qs.some(q => !q.label)) throw new Bad('Every question needs its text'); if (qs.some(q => q.kind === 'choice' && !q.options?.length)) throw new Bad('A choice question needs its options, separated by commas');
    if (new Set(qs.map(q => q.id)).size !== qs.length) throw new Bad('Two questions share an id');
    const color = /^#[0-9A-Fa-f]{6}$/.test(b.color) ? b.color : '#2F5D8A';
    const staff = await staffOk(c, b.staff); const res = [...new Set((Array.isArray(b.resources) ? b.resources : []).filter(isUuid))] as string[];
    if (res.length && (await db.query(`select count(*)::int n from apt_resource where company_id = $1 and id = any($2)`, [c, res])).rows[0].n !== res.length) throw new Bad('A resource is not in this company');
    if (b.active !== false && !staff.length) throw new Bad('Choose at least one staff member who gives this appointment');
    return { vals: [code, name, str(b.description, 1000) || null, int(b.duration_min, 5, 720, 'Duration (minutes)', 30), int(b.buffer_before, 0, 240, 'Buffer before', 0), int(b.buffer_after, 0, 240, 'Buffer after', 0),
      price, gst, sac, pay, ['office', 'online', 'customer'].includes(b.location) ? b.location : 'office', str(b.location_note, 300) || null, int(b.seats, 1, 500, 'Seats', 1),
      ['pick', 'round_robin', 'least_busy'].includes(b.assign) ? b.assign : 'pick', int(b.notice_hours, 0, 720, 'Minimum notice (hours)', 2), int(b.ahead_days, 1, 365, 'Book up to (days ahead)', 30),
      JSON.stringify(qs), color, b.on_page !== false, b.active !== false], staff, res };
  };
  const links = async (id: string, staff: string[], res: string[]) => {
    await db.query(`delete from apt_type_staff where type_id = $1`, [id]); await db.query(`delete from apt_type_resource where type_id = $1`, [id]);
    for (const s of staff) await db.query(`insert into apt_type_staff values ($1,$2)`, [id, s]);
    for (const r of res) await db.query(`insert into apt_type_resource values ($1,$2)`, [id, r]);
  };
  const dup = (e: any) => { if (e.code === '23505') throw new Bad('That code is already used', 409); throw e; };
  const COLS = 'code, name, description, duration_min, buffer_before, buffer_after, price, gst_rate, sac, pay_mode, location, location_note, seats, assign, notice_hours, ahead_days, questions, color, on_page, active';
  app.post('/api/apt/types', h(async (req) => { edit(req); const c = companyOf(req); const t = await cleanType(c, req.body || {});
    const id = (await db.query(`insert into apt_type (company_id, ${COLS}) values ($1,${t.vals.map((_, i) => '$' + (i + 2)).join(',')}) returning id`, [c, ...t.vals]).catch(dup)).rows[0].id;
    await links(id, t.staff, t.res); await audit(db, req, 'apt_type', id, 'insert', null, { code: t.vals[0], name: t.vals[1] }); return { id }; }));
  app.put('/api/apt/types/:id', h(async (req) => { edit(req); const c = companyOf(req); const old = await typeOf(db, c, req.params.id); const t = await cleanType(c, req.body || {});
    await db.query(`update apt_type set (${COLS}) = (${t.vals.map((_, i) => '$' + (i + 3)).join(',')}) where id = $1 and company_id = $2`, [old.id, c, ...t.vals]).catch(dup);
    // a changed price or GST means a new service item next time it is billed
    if (old.price !== t.vals[6] || old.gst_rate !== t.vals[7] || old.sac !== t.vals[8] || old.name !== t.vals[1]) await db.query(`update apt_type set item_id = null where id = $1`, [old.id]);
    await links(old.id, t.staff, t.res); await audit(db, req, 'apt_type', old.id, 'update', { name: old.name, price: old.price }, { name: t.vals[1], price: t.vals[6] }); return { ok: true }; }));

  // ---------- weekly hours ----------
  app.get('/api/apt/hours', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select e.id, e.name, e.weekly_off, s.code shift, to_char(s.starts,'HH24:MI') s_from, to_char(s.ends,'HH24:MI') s_to,
        coalesce((select json_agg(json_build_object('dow', h.dow, 'starts', to_char(h.starts,'HH24:MI'), 'ends', to_char(h.ends,'HH24:MI')) order by h.dow, h.starts) from apt_hours h where h.employee_id = e.id), '[]') hours,
        exists (select 1 from apt_type_staff x where x.employee_id = e.id) gives
      from employee e left join shift s on s.id = e.shift_id where e.company_id = $1 and e.dol is null order by gives desc, e.name`, [c])).rows;
    return rows; }));
  app.put('/api/apt/hours/:emp', h(async (req) => { edit(req); const c = companyOf(req); const [emp] = await staffOk(c, [req.params.emp]); if (!emp) throw new Bad('No staff member like that', 404);
    const list = (Array.isArray(req.body?.hours) ? req.body.hours : []).map((x: any) => ({ dow: Number(x?.dow), starts: String(x?.starts ?? ''), ends: String(x?.ends ?? '') }));
    for (const x of list) { if (!Number.isInteger(x.dow) || x.dow < 0 || x.dow > 6) throw new Bad('Day of the week is 0 (Sunday) to 6'); if (!isTime(x.starts) || !isTime(x.ends) || x.ends <= x.starts) throw new Bad('Give from and to times, like 10:00 to 13:00'); }
    for (let d = 0; d < 7; d++) { const day = list.filter((x: any) => x.dow === d).sort((a: any, b: any) => a.starts.localeCompare(b.starts)); for (let i = 1; i < day.length; i++) if (day[i].starts < day[i - 1].ends) throw new Bad('Two times overlap on the same day'); }
    await db.query(`delete from apt_hours where employee_id = $1`, [emp]);
    for (const x of list) await db.query(`insert into apt_hours (company_id, employee_id, dow, starts, ends) values ($1,$2,$3,$4,$5)`, [c, emp, x.dow, x.starts, x.ends]);
    await audit(db, req, 'apt_hours', emp, 'update', null, { hours: list.length }); return { ok: true }; }));

  // ---------- time off and blocks ----------
  app.get('/api/apt/blocks', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select b.id, b.employee_id, e.name staff, b.resource_id, r.name resource, to_char(b.starts at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') starts,
        to_char(b.ends at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') ends, b.reason from apt_block b left join employee e on e.id = b.employee_id left join apt_resource r on r.id = b.resource_id
      where b.company_id = $1 and b.ends > now() - interval '30 days' order by b.starts`, [c])).rows; }));
  app.post('/api/apt/blocks', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const emp = isUuid(b.employee_id) ? (await staffOk(c, [b.employee_id]))[0] : null; const res = !emp && isUuid(b.resource_id) ? (await db.query(`select id from apt_resource where id = $1 and company_id = $2`, [b.resource_id, c])).rows[0]?.id : null;
    if (!emp && !res) throw new Bad('Choose the staff member or the resource');
    if (!isDate(b.date) || !isDate(b.to_date || b.date)) throw new Bad('Give the dates');
    const s = at(b.date, isTime(b.from) ? b.from : '00:00'), e = at(b.to_date || b.date, isTime(b.to) ? b.to : '23:59'); if (!(e > s)) throw new Bad('The end must be after the start');
    const id = (await db.query(`insert into apt_block (company_id, employee_id, resource_id, starts, ends, reason, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, emp, res, new Date(s), new Date(e), str(b.reason, 200) || null, req.user.id])).rows[0].id;
    const clash = (await db.query(`select count(*)::int n from apt_booking where company_id = $1 and status = 'booked' and starts < $3 and ends > $2 and (employee_id = $4 or resource_id = $5)`, [c, new Date(s), new Date(e), emp, res])).rows[0].n;
    await audit(db, req, 'apt_block', id, 'insert', null, { employee_id: emp, resource_id: res }); return { id, clashes: clash }; }));
  app.delete('/api/apt/blocks/:id', h(async (req) => { edit(req); const c = companyOf(req);
    const r = await db.query(`delete from apt_block where id = $1 and company_id = $2`, [isUuid(req.params.id) ? req.params.id : null, c]); if (!r.rowCount) throw new Bad('Not found', 404);
    await audit(db, req, 'apt_block', req.params.id, 'delete', null, null); return { ok: true }; }));
}
