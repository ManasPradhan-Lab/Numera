// STP-04 Self-service (/api/me/schedule, /api/me/shift-requests): My Schedule for the signed-in person (their employee record), open shifts of their roles they can
// ask to take, and asks to swap or drop their own shifts; the planner approves or rejects (approval re-checks conflicts).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { addDays, at, isDate, istDate, weekStart } from '../apt/core.ts';
import { conflicts, shiftHours } from './core.ts';
import { context, people } from './board.ts';

const isUuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);

export function registerPlnSelf(app: FastifyInstance, db: pg.Pool) {
  // under /api/me so the employee role (phone app staff) can reach them; the module switch is checked here
  const me = async (req: any) => { const c = companyOf(req); if (!(await moduleOn(db, c, 'staffplan'))) throw new Bad('Staff planning is not switched on for this company', 403);
    const e = (await db.query(`select id, name from employee where company_id = $1 and user_id = $2 and dol is null`, [c, req.user.id])).rows[0];
    if (!e) throw new Bad('Your sign-in is not linked to an employee. Ask HR to link it on the employee (Employees, Sign-in)', 404); return { c, e }; };
  const view = (r: any) => ({ ...r, hours: shiftHours(+r.s_ms, +r.e_ms, r.break_min) });
  const SEL = `select s.id, s.employee_id, s.role_id, r.name role, r.color, s.status, s.break_min, s.work_kind, s.work_label, s.note, extract(epoch from s.starts)*1000 s_ms, extract(epoch from s.ends)*1000 e_ms,
    to_char(s.starts at time zone 'Asia/Kolkata','YYYY-MM-DD') date, to_char(s.starts at time zone 'Asia/Kolkata','HH24:MI') starts, to_char(s.ends at time zone 'Asia/Kolkata','HH24:MI') ends
    from pln_shift s left join pln_role r on r.id = s.role_id`;

  app.get('/api/me/schedule', h(async (req) => { const { c, e } = await me(req); const week = weekStart(isDate(req.query?.week) ? req.query.week : todayIst());
    const a = new Date(at(week, '00:00')), z = new Date(at(addDays(week, 7), '00:00'));
    const mine = (await db.query(`${SEL} where s.company_id = $1 and s.employee_id = $2 and s.status = 'published' and s.starts >= $3 and s.starts < $4 order by s.starts`, [c, e.id, a, z])).rows.map(view);
    const roles = (await db.query(`select role_ids from pln_member where employee_id = $1`, [e.id])).rows[0]?.role_ids ?? [];
    const open = (await db.query(`${SEL} where s.company_id = $1 and s.employee_id is null and s.status = 'published' and s.starts > now() and s.starts < now() + interval '28 days' and (s.role_id is null or s.role_id = any($2)) order by s.starts`, [c, roles])).rows.map(view);
    const asks = (await db.query(`select q.id, q.kind, q.status, q.note, q.answer, q.shift_id, t.name to_name, to_char(s.starts at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') starts from pln_request q join pln_shift s on s.id = q.shift_id left join employee t on t.id = q.to_employee
      where q.employee_id = $1 order by q.created_at desc limit 30`, [e.id])).rows;
    const mates = (await db.query(`select id, name from employee where company_id = $1 and dol is null and id <> $2 order by name`, [c, e.id])).rows;
    return { me: e, week, mine, open, asks, mates, hours: Math.round(mine.reduce((x: number, s: any) => x + s.hours, 0) * 100) / 100 }; }));

  app.post('/api/me/shift-requests', h(async (req) => { const { c, e } = await me(req); const b: any = req.body || {};
    const kind = ['take', 'swap', 'drop'].includes(b.kind) ? b.kind : null; if (!kind) throw new Bad('Choose take, swap or drop');
    const s = isUuid(b.shift_id) ? (await db.query(`select * from pln_shift where id = $1 and company_id = $2 and status = 'published'`, [b.shift_id, c])).rows[0] : null; if (!s) throw new Bad('No shift like that', 404);
    if (+new Date(s.starts) <= Date.now()) throw new Bad('That shift has started', 409);
    if (kind === 'take' && s.employee_id) throw new Bad('That shift is no longer open', 409);
    if (kind !== 'take' && s.employee_id !== e.id) throw new Bad('You can only swap or drop your own shift', 403);
    let to = null; if (kind === 'swap') { to = isUuid(b.to_employee) ? (await db.query(`select id from employee where id = $1 and company_id = $2 and dol is null`, [b.to_employee, c])).rows[0]?.id : null; if (!to || to === e.id) throw new Bad('Choose who takes your shift'); }
    if (kind === 'take') { const p = (await people(db, c)).find(x => x.id === e.id); const d = istDate(+new Date(s.starts));
      const hard = p ? conflicts(p, { id: s.id, starts: +new Date(s.starts), ends: +new Date(s.ends), break_min: s.break_min }, await context(db, c, d, d)).find(x => x.hard) : null; if (hard) throw new Bad(hard.text, 409); }
    const id = (await db.query(`insert into pln_request (company_id, shift_id, employee_id, kind, to_employee, note) values ($1,$2,$3,$4,$5,$6) returning id`, [c, s.id, e.id, kind, to, str(b.note, 300) || null])
      .catch(x => { if (x.code === '23505') throw new Bad('You have already asked about this shift', 409); throw x; })).rows[0].id;
    await audit(db, req, 'pln_request', id, 'insert', null, { kind, shift: s.id }); return { id }; }));
  app.post('/api/me/shift-requests/:id/withdraw', h(async (req) => { const { e } = await me(req);
    const r = await db.query(`update pln_request set status = 'withdrawn' where id = $1 and employee_id = $2 and status = 'pending'`, [isUuid(req.params.id) ? req.params.id : null, e.id]); if (!r.rowCount) throw new Bad('Nothing pending to withdraw', 404); return { ok: true }; }));

  app.get('/api/pln/requests', h(async (req) => { const c = companyOf(req); const st = ['pending', 'approved', 'rejected', 'withdrawn'].includes(req.query?.status) ? req.query.status : null;
    return (await db.query(`select q.id, q.kind, q.status, q.note, q.answer, q.employee_id, e.name person, q.to_employee, t.name to_name, s.id shift_id, s.work_label, r.name role,
        to_char(s.starts at time zone 'Asia/Kolkata','YYYY-MM-DD') date, to_char(s.starts at time zone 'Asia/Kolkata','HH24:MI') starts, to_char(s.ends at time zone 'Asia/Kolkata','HH24:MI') ends,
        to_char(q.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') asked
      from pln_request q join employee e on e.id = q.employee_id join pln_shift s on s.id = q.shift_id left join employee t on t.id = q.to_employee left join pln_role r on r.id = s.role_id
      where q.company_id = $1 and ($2::text is null or q.status = $2) order by (q.status = 'pending') desc, q.created_at desc limit 300`, [c, st])).rows; }));
  app.post('/api/pln/requests/:id/decide', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const q = isUuid(req.params.id) ? (await db.query(`select q.*, s.employee_id cur, s.starts, s.ends, s.break_min, s.role_id, s.status s_status from pln_request q join pln_shift s on s.id = q.shift_id where q.id = $1 and q.company_id = $2`, [req.params.id, c])).rows[0] : null;
    if (!q) throw new Bad('No request like that', 404); if (q.status !== 'pending') throw new Bad('Already answered', 409);
    if (b.approve) {
      if (q.s_status !== 'published') throw new Bad('The shift was cancelled', 409);
      const who = q.kind === 'take' ? q.employee_id : q.kind === 'swap' ? q.to_employee : null;
      if (q.kind === 'take' && q.cur) throw new Bad('Someone already has that shift', 409);
      if (q.kind !== 'take' && q.cur !== q.employee_id) throw new Bad('The shift is no longer this person\'s', 409);
      if (who) { const p = (await people(db, c)).find(x => x.id === who); const d = istDate(+new Date(q.starts));
        const hard = p ? conflicts(p, { id: q.shift_id, starts: +new Date(q.starts), ends: +new Date(q.ends), break_min: q.break_min, role_id: q.role_id }, await context(db, c, d, d)).find(x => x.hard) : { text: 'That person cannot be planned' };
        if (hard) throw new Bad(hard.text, 409); }
      await db.query(`update pln_shift set employee_id = $2 where id = $1`, [q.shift_id, who]);
      // other asks for the same shift are answered too
      await db.query(`update pln_request set status = 'rejected', answer = 'The shift went to someone else', decided_by = $2, decided_at = now() where shift_id = $1 and status = 'pending' and id <> $3`, [q.shift_id, req.user.id, q.id]);
    }
    await db.query(`update pln_request set status = $2, answer = $3, decided_by = $4, decided_at = now() where id = $1`, [q.id, b.approve ? 'approved' : 'rejected', str(b.answer, 300) || null, req.user.id]);
    await audit(db, req, 'pln_request', q.id, 'update', { status: 'pending' }, { status: b.approve ? 'approved' : 'rejected' }); return { ok: true }; }));
}
