// DSK-01 Visitor register and gate kiosk: visitors, vehicles and goods in or out at the gate, each with a pass number;
// visitors expected by a host are checked in at arrival; anyone still inside past the set hours shows in alerts.
// Only the last 4 characters of an identity document are kept (never a full Aadhaar number).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { setting } from './settings.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
const KINDS = ['visitor', 'vehicle', 'material_in', 'material_out'];
/** The gate register is kept by the front desk (guard role) as well as the office and store. */
const desk = (req: any) => { if (!['owner', 'accountant', 'store', 'guard'].includes(req.user?.role)) throw new Bad('Your role can view but not change this', 403); };
const IDS = ['aadhaar', 'pan', 'driving', 'voter', 'passport', 'company', 'other'];
const COLS = `g.id, g.pass_no, g.kind, g.name, g.phone, g.from_company, g.purpose, g.host_user_id, coalesce(u.name, g.host_name) host, g.people, g.id_type, g.id_last4, g.vehicle_no, g.carrying, g.doc_ref,
  g.status, to_char(g.expected_on,'YYYY-MM-DD') expected_on, to_char(g.in_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') in_at, to_char(g.out_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') out_at, g.gate,
  round(extract(epoch from (coalesce(g.out_at, now()) - g.in_at)) / 3600, 1)::float hours`;

export async function overstays(db: pg.Pool | pg.PoolClient, c: string) {
  const hrs = Number(await setting(db, c, 'dsk.overstay_hours')) || 8;
  return (await db.query(`select ${COLS} from gate_entry g left join app_user u on u.id = g.host_user_id where g.company_id = $1 and g.status = 'in' and g.kind = 'visitor' and g.in_at < now() - make_interval(hours => $2) order by g.in_at`, [c, hrs])).rows;
}

export function registerVisitors(app: FastifyInstance, db: pg.Pool) {
  const one = async (c: string, id: string) => {
    const g = (await db.query(`select ${COLS} from gate_entry g left join app_user u on u.id = g.host_user_id where g.id = $1 and g.company_id = $2`, [id, c])).rows[0];
    if (!g) throw new Bad('Gate entry not found', 404); return g;
  };
  const clean = async (c: string, b: any) => {
    const kind = KINDS.includes(b?.kind) ? b.kind : 'visitor';
    const name = str(b?.name, 100); if (!name) throw new Bad(kind === 'visitor' ? 'Give the visitor\'s name' : 'Give the name of the driver or person');
    const phone = str(b?.phone, 20).replace(/[^\d+]/g, ''); if (phone && !/^(\+?91)?[6-9]\d{9}$|^\+\d{8,15}$/.test(phone)) throw new Bad('Mobile number not understood: 10 digits');
    const idType = b?.id_type ? String(b.id_type) : null; if (idType && !IDS.includes(idType)) throw new Bad('Choose the kind of identity document');
    const raw = str(b?.id_no ?? b?.id_last4, 30).toUpperCase().replace(/[^A-Z0-9]/g, ''); const last4 = raw ? raw.slice(-4) : null;
    let host: string | null = b?.host_user_id || null;
    if (host && !(await db.query('select 1 from user_company where user_id = $1 and company_id = $2', [host, c])).rowCount) throw new Bad('The person to meet is not a user of this company');
    const vehicle = str(b?.vehicle_no, 20).toUpperCase().replace(/\s+/g, '') || null;
    if ((kind === 'vehicle' || kind.startsWith('material')) && !vehicle && !str(b?.carrying, 10)) throw new Bad('Give the vehicle number or what is carried');
    const people = Math.round(Number(b?.people ?? 1)); if (!(people >= 1 && people <= 500)) throw new Bad('Number of people must be 1 to 500');
    return { kind, name, phone: phone || null, from_company: str(b?.from_company, 100) || null, purpose: str(b?.purpose, 200) || null, host, host_name: host ? null : str(b?.host_name, 100) || null,
      people, id_type: idType, id_last4: last4, vehicle, carrying: str(b?.carrying, 300) || null, doc_ref: str(b?.doc_ref, 60) || null, gate: str(b?.gate, 40) || null };
  };
  const nextPass = async (cl: pg.PoolClient, c: string, on: string) => {
    await cl.query('select pg_advisory_xact_lock(hashtext($1))', ['gate' + c]);
    const pre = 'G' + on.slice(2).replace(/-/g, '') + '-';
    const n = (await cl.query(`select count(*)::int n from gate_entry where company_id = $1 and pass_no like $2`, [c, pre + '%'])).rows[0].n + 1;
    return pre + String(n).padStart(3, '0');
  };

  app.get('/api/visitors', h(async (req) => {
    const c = companyOf(req); const q: any = req.query || {}; const on = isDate(q.date) ? q.date : today();
    const st = ['expected', 'in', 'out', 'cancelled'].includes(q.status) ? q.status : null; const kind = KINDS.includes(q.kind) ? q.kind : null;
    const rows = (await db.query(`select ${COLS} from gate_entry g left join app_user u on u.id = g.host_user_id where g.company_id = $1
        and ((g.in_at at time zone 'Asia/Kolkata')::date = $2 or (g.status = 'expected' and g.expected_on = $2) or (g.status = 'in' and $2 = $5::date))
        and ($3::text is null or g.status = $3) and ($4::text is null or g.kind = $4) order by coalesce(g.in_at, g.created_at) desc`, [c, on, st, kind, today()])).rows;
    const hrs = Number(await setting(db, c, 'dsk.overstay_hours')) || 8;
    for (const r of rows) r.overstay = r.status === 'in' && r.kind === 'visitor' && r.hours > hrs;
    const inside = (await db.query(`select coalesce(sum(people) filter (where kind = 'visitor'), 0)::int people, count(*) filter (where kind <> 'visitor')::int vehicles from gate_entry where company_id = $1 and status = 'in'`, [c])).rows[0];
    return { date: on, rows, inside, overstay_hours: hrs, today: rows.filter((r: any) => r.in_at && r.in_at.slice(0, 10) === on).length, expected: rows.filter((r: any) => r.status === 'expected').length };
  }));
  app.get('/api/visitors/overstay', h(async (req) => overstays(db, companyOf(req))));
  app.get('/api/visitors/hosts', h(async (req) => (await db.query(`select u.id, u.name from user_company uc join app_user u on u.id = uc.user_id where uc.company_id = $1 order by u.name`, [companyOf(req)])).rows));
  // Repeat visitor: last details for a phone number, so the kiosk fills them in.
  app.get('/api/visitors/find', h(async (req) => {
    const c = companyOf(req); const p = String((req.query as any)?.phone || '').replace(/[^\d+]/g, ''); if (p.length < 10) return null;
    return (await db.query(`select g.name, g.phone, g.from_company, g.purpose, g.host_user_id, g.host_name, g.id_type, g.id_last4, g.vehicle_no from gate_entry g where g.company_id = $1 and right(g.phone, 10) = right($2, 10) order by g.created_at desc limit 1`, [c, p])).rows[0] ?? null;
  }));
  app.get('/api/visitors/:id', h(async (req) => one(companyOf(req), req.params.id)));

  // Check in now, or note an expected visitor (expected_on, later today or another day).
  app.post('/api/visitors', h(async (req) => {
    desk(req); const c = companyOf(req); const b: any = req.body || {}; const x = await clean(c, b);
    const expected = b.expect === true || (isDate(b.expected_on) && b.expected_on > today());
    if (expected && !isDate(b.expected_on)) throw new Bad('Give the date the visitor is expected');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      const pass = await nextPass(cl, c, expected ? b.expected_on : today());
      const r = (await cl.query(`insert into gate_entry (company_id, pass_no, kind, name, phone, from_company, purpose, host_user_id, host_name, people, id_type, id_last4, vehicle_no, carrying, doc_ref, gate, status, expected_on, in_at, created_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) returning id`,
        [c, pass, x.kind, x.name, x.phone, x.from_company, x.purpose, x.host, x.host_name, x.people, x.id_type, x.id_last4, x.vehicle, x.carrying, x.doc_ref, x.gate,
          expected ? 'expected' : 'in', expected ? b.expected_on : null, expected ? null : new Date(), req.user.id])).rows[0];
      await audit(cl, req, 'gate_entry', r.id, 'insert', null, { pass, kind: x.kind, name: x.name });
      await cl.query('commit');
      return one(c, r.id);
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
  app.put('/api/visitors/:id', h(async (req) => {
    desk(req); const c = companyOf(req); const g = await one(c, req.params.id); if (g.status === 'out' || g.status === 'cancelled') throw new Bad('This entry is closed', 409);
    const x = await clean(c, { ...g, ...(req.body as any) });
    await db.query(`update gate_entry set kind=$3, name=$4, phone=$5, from_company=$6, purpose=$7, host_user_id=$8, host_name=$9, people=$10, id_type=$11, id_last4=$12, vehicle_no=$13, carrying=$14, doc_ref=$15, gate=$16 where id=$1 and company_id=$2`,
      [g.id, c, x.kind, x.name, x.phone, x.from_company, x.purpose, x.host, x.host_name, x.people, x.id_type, x.id_last4, x.vehicle, x.carrying, x.doc_ref, x.gate]);
    await audit(db, req, 'gate_entry', g.id, 'update', g, x); return one(c, g.id);
  }));
  // Arrival of an expected visitor; leaving (by id or pass number); cancel an expected visit.
  app.post('/api/visitors/:id/in', h(async (req) => {
    desk(req); const c = companyOf(req); const g = await one(c, req.params.id); if (g.status !== 'expected') throw new Bad('Only an expected visitor can be checked in', 409);
    const b: any = req.body || {}; const raw = str(b.id_no, 30).toUpperCase().replace(/[^A-Z0-9]/g, '');
    await db.query(`update gate_entry set status = 'in', in_at = now(), id_type = coalesce($3, id_type), id_last4 = coalesce($4, id_last4), vehicle_no = coalesce($5, vehicle_no) where id = $1 and company_id = $2`,
      [g.id, c, IDS.includes(b.id_type) ? b.id_type : null, raw ? raw.slice(-4) : null, str(b.vehicle_no, 20).toUpperCase().replace(/\s+/g, '') || null]);
    await audit(db, req, 'gate_entry', g.id, 'update', { status: 'expected' }, { status: 'in' }); return one(c, g.id);
  }));
  app.post('/api/visitors/out', h(async (req) => {
    desk(req); const c = companyOf(req); const b: any = req.body || {};
    const g = (await db.query(`select id, status from gate_entry where company_id = $1 and (id::text = $2 or upper(pass_no) = upper($2))`, [c, str(b.id ?? b.pass_no, 60)])).rows[0];
    if (!g) throw new Bad('No pass with that number', 404); if (g.status !== 'in') throw new Bad(g.status === 'out' ? 'Already checked out' : 'Not inside', 409);
    await db.query(`update gate_entry set status = 'out', out_at = now(), carrying = coalesce(nullif($3,''), carrying) where id = $1 and company_id = $2`, [g.id, c, str(b.carrying_out, 300)]);
    await audit(db, req, 'gate_entry', g.id, 'update', { status: 'in' }, { status: 'out' }); return one(c, g.id);
  }));
  app.post('/api/visitors/:id/cancel', h(async (req) => {
    desk(req); const c = companyOf(req); const g = await one(c, req.params.id); if (g.status !== 'expected') throw new Bad('Only an expected visit can be cancelled', 409);
    await db.query(`update gate_entry set status = 'cancelled' where id = $1`, [g.id]); await audit(db, req, 'gate_entry', g.id, 'cancel', { status: 'expected' }, { status: 'cancelled' }); return { ok: true };
  }));
}
