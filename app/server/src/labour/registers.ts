// LBR-04 statutory registers made from HR, attendance and payroll (and the labour module's own records). Each register is a
// table: title, the form it stands for, columns and rows; the screen prints it or saves it as CSV.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, todayIst } from '../routes/common.ts';
import { monthAttendance } from '../routes/hr.ts';
import { gratuityOf } from '../routes/benefits.ts';
import { wagesTest, leaveEarned, isMonth, isFy, fyMonths, SKILLS, LAW, r2, monthEnd } from './core.ts';
import type { LabDb } from './common.ts';

export const REGISTERS: { key: string; title: string; form: string; period: 'month' | 'year' | 'fy' | 'none' }[] = [
  { key: 'employees', title: 'Register of Employees', form: 'Code on Wages Form I · OSH Form XIII', period: 'none' },
  { key: 'wages', title: 'Register of Wages', form: 'Code on Wages Form IV · OSH Form XV', period: 'month' },
  { key: 'muster', title: 'Attendance Register cum Muster Roll', form: 'Code on Wages Form IX · OSH Form XIV', period: 'month' },
  { key: 'overtime', title: 'Register of Overtime', form: 'Code on Wages Form IV (overtime columns)', period: 'month' },
  { key: 'deductions', title: 'Register of Advances, Fines and Deductions', form: 'Code on Wages Form IV (deduction columns)', period: 'month' },
  { key: 'leave', title: 'Register of Leave with Wages', form: 'OSH Code s.32', period: 'year' },
  { key: 'bonus', title: 'Register of Bonus', form: 'Code on Wages s.26-28', period: 'fy' },
  { key: 'gratuity', title: 'Register of Gratuity', form: 'Code on Social Security ch. V', period: 'none' },
  { key: 'maternity', title: 'Register of Maternity Benefit', form: 'Code on Social Security ch. VI', period: 'none' },
  { key: 'accidents', title: 'Register of Accidents and Dangerous Occurrences', form: 'OSH Code s.10', period: 'none' },
  { key: 'contract', title: 'Register of Contract Workers', form: 'OSH Code ch. XI', period: 'none' },
];
const STAT = new Set(['PF', 'VPF', 'ESI', 'PT', 'TDS', 'LWF']);
const sum = (ls: any[], f: (l: any) => boolean, k = 'amount') => r2(ls.filter(f).reduce((a, l) => a + (+l[k] || 0), 0));

export async function register(db: pg.Pool, L: LabDb, c: string, key: string, q: any) {
  const R = REGISTERS.find(r => r.key === key); if (!R) throw new Bad('No register like that', 404);
  const est = q.establishment_id || null; const today = todayIst();
  const month = isMonth(q.month) ? q.month : today.slice(0, 7); const year = /^\d{4}$/.test(q.year ?? '') ? q.year : today.slice(0, 4);
  const fy = isFy(q.fy) ? q.fy : null;
  const out = (cols: string[], rows: any[][], period: string, note?: string) => ({ key, title: R.title, form: R.form, period, cols, rows, note: note ?? null });
  const inEst = (ids: Set<string>) => (r: any) => ids.has(r.employee_id ?? r.id);

  if (key === 'employees') {
    const ps = await L.people(c, '1900-01-01', '2999-12-31', est);
    return out(['Sl', 'Code', 'Name', 'Father / Spouse', 'Gender', 'Date of Birth', 'Designation', 'Category', 'Skill', 'Joined', 'Appointment Letter', 'UAN', 'ESIC', 'Address', 'Left'],
      ps.map((p: any, i: number) => [i + 1, p.code, p.name, p.relative ?? '', p.gender ?? '', p.dob ?? '', p.designation ?? '', p.category, SKILLS[p.skill], p.doj, p.appointment_on ?? '', p.uan ?? '', p.esic_no ?? '', p.address ?? '', p.dol ?? '']), 'all');
  }
  const people = await L.people(c, month + '-01', monthEnd(month), est); const ids = new Set(people.map((p: any) => p.id as string));
  if (key === 'wages' || key === 'deductions') {
    const slips = (await L.slips(c, [month])).filter(inEst(ids));
    const heads = [...new Set(slips.flatMap((s: any) => s.lines.filter((l: any) => key === 'wages' ? l.kind === 'earning' : l.kind === 'deduction').map((l: any) => l.code as string)))];
    if (key === 'wages') return out(['Sl', 'Code', 'Name', 'Designation', 'Days Paid', 'Loss of Pay', 'Rate (Month)', ...heads, 'OT Hours', 'Gross', 'Deductions', 'Net Paid', 'Paid On'],
      slips.map((s: any, i: number) => { const p = people.find((x: any) => x.id === s.employee_id); return [i + 1, p.code, p.name, p.designation ?? '', s.paid_days, s.lop_days, wagesTest(s.lines).total,
        ...heads.map(hd => sum(s.lines, (l: any) => l.code === hd && l.kind === 'earning')), s.ot_hours, s.gross, s.deductions, s.net, s.paid_on ?? 'not paid']; }), month,
      slips.length ? undefined : 'No posted payroll for this month.');
    const rows = slips.map((s: any, i: number) => { const p = people.find((x: any) => x.id === s.employee_id); const adj = (s.adjust ?? []).filter((a: any) => a.kind === 'deduction');
      return [i + 1, p.code, p.name, ...heads.map(hd => sum(s.lines, (l: any) => l.code === hd && l.kind === 'deduction')), r2(adj.reduce((a: number, x: any) => a + (+x.amount || 0), 0)), adj.map((a: any) => a.name).join(', '),
        sum(s.lines, (l: any) => l.kind === 'deduction' && !STAT.has(l.code))]; });
    return out(['Sl', 'Code', 'Name', ...heads, 'One-off Deductions', 'One-off Reason', 'Advances, Fines, Other (not statutory)'], rows, month, slips.length ? undefined : 'No posted payroll for this month.');
  }
  if (key === 'muster' || key === 'overtime') {
    const a = await monthAttendance(db, c, month); const rows = a.rows.filter((r: any) => ids.has(r.id));
    if (key === 'muster') return out(['Code', 'Name', ...a.days.map((d: string) => d.slice(8)), 'Present', 'Absent', 'Leave', 'Weekly Off', 'Holidays', 'OT Hours'],
      rows.map((r: any) => [r.code, r.name, ...r.cells.map((x: any) => x.s ?? '·'), r.totals.present, r.totals.absent, r.totals.paid_leave + r.totals.unpaid_leave, r.totals.weekly_off, r.totals.holiday, r.totals.ot_hours]), month);
    const S = await L.settings(c); const q0 = Math.floor((+month.slice(5) - 1) / 3) * 3 + 1; const qMonths = [0, 1, 2].map(k => `${month.slice(0, 4)}-${String(q0 + k).padStart(2, '0')}`).filter(m => m <= month);
    const qa = await Promise.all(qMonths.filter(m => m !== month).map(m => monthAttendance(db, c, m)));
    const slips = await L.slips(c, [month]);
    return out(['Code', 'Name', 'Days with Overtime', 'OT Hours (Month)', 'OT Hours (Quarter so far)', 'Quarter Cap', 'OT Paid ₹', 'Status'],
      rows.filter((r: any) => r.totals.ot_hours > 0 || slips.some((s: any) => s.employee_id === r.id && s.ot_hours > 0)).map((r: any) => {
        const qh = r2(r.totals.ot_hours + qa.reduce((t, x) => t + (x.rows.find((y: any) => y.id === r.id)?.totals.ot_hours ?? 0), 0));
        const s = slips.find((x: any) => x.employee_id === r.id); const paid = s ? sum(s.lines, (l: any) => l.code === 'OT') : 0;
        return [r.code, r.name, r.cells.filter((x: any) => x.ot > 0).length, r.totals.ot_hours, qh, S.ot_cap_quarter, paid, qh > S.ot_cap_quarter ? 'Over the cap' : 'OK'];
      }), month, `Overtime is paid at twice the ordinary rate. Cap ${S.ot_cap_quarter} hours a quarter (set in Labour Settings).`);
  }
  if (key === 'leave') {
    const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).filter(m => m <= today.slice(0, 7));
    const ps = await L.people(c, `${year}-01-01`, `${year}-12-31`, est); const att = await Promise.all(months.map(m => monthAttendance(db, c, m)));
    const taken = (await db.query(`select r.employee_id, sum(case when r.half_day then 0.5 else (least(r.to_date, $3::date) - greatest(r.from_date, $2::date) + 1) end)::float days from leave_request r join leave_type t on t.id = r.leave_type_id
      where r.company_id = $1 and r.status = 'approved' and t.paid and r.from_date <= $3 and r.to_date >= $2 group by 1`, [c, `${year}-01-01`, `${year}-12-31`])).rows;
    return out(['Code', 'Name', 'Joined', 'Days Worked', 'Leave Earned', 'Paid Leave Taken', 'Eligible (180 days)'], ps.map((p: any) => {
      const worked = r2(att.reduce((t, a) => { const r = a.rows.find((x: any) => x.id === p.id); return t + (r ? r.totals.present : 0); }, 0));
      return [p.code, p.name, p.doj, worked, leaveEarned(worked), taken.find((t: any) => t.employee_id === p.id)?.days ?? 0, worked >= LAW.leaveAfter ? 'Yes' : `No (${LAW.leaveAfter - worked} days to go)`];
    }), year, `One day of leave for every ${LAW.leaveEvery} days worked, once ${LAW.leaveAfter} days are worked in the calendar year.`);
  }
  if (key === 'bonus') {
    const b = (await db.query(`select fy, pct::float pct, status, lines, total::float total, to_char(paid_on,'YYYY-MM-DD') paid_on from lab_bonus where company_id = $1 and status <> 'cancelled' and ($2::text is null or fy = $2) order by fy desc limit 1`, [c, fy])).rows[0];
    if (!b) return out(['Code', 'Name'], [], fy ?? '', 'No bonus worked out yet. Use Bonus (LBB1).');
    return out(['Code', 'Name', 'Days Worked', 'Wages for Bonus', 'Bonus %', 'Bonus', 'Status', 'Paid On'], b.lines.filter((l: any) => l.eligible).map((l: any) => [l.code, l.name, l.days, l.bonus_wages, b.pct, l.amount, b.status, b.paid_on ?? '']), b.fy);
  }
  if (key === 'gratuity') {
    const ps = await L.people(c, today, '2999-12-31', est);
    const rows = await Promise.all(ps.map(async (p: any) => { const g = await gratuityOf(db as any, p.id, today); return [p.code, p.name, p.doj, g.years, g.min_years, g.wages, g.amount, g.eligible ? 'Yes' : 'Not yet', p.nominee ?? 'not given']; }));
    return out(['Code', 'Name', 'Joined', 'Years', 'Years Needed', 'Last Wages', 'Gratuity Today', 'Eligible', 'Nominee'], rows, today);
  }
  if (key === 'maternity') {
    const rs = (await db.query(`select e.code, e.name, m.kind, to_char(m.notice_on,'YYYY-MM-DD') n, to_char(m.expected_on,'YYYY-MM-DD') x, to_char(m.event_on,'YYYY-MM-DD') ev, to_char(m.from_date,'YYYY-MM-DD') f, to_char(m.to_date,'YYYY-MM-DD') t,
      m.days_worked, m.benefit::float, m.medical_bonus::float, to_char(m.paid_on,'YYYY-MM-DD') p, m.status from lab_maternity m join employee e on e.id = m.employee_id where m.company_id = $1 and m.status <> 'cancelled' order by m.from_date desc`, [c])).rows;
    return out(['Code', 'Name', 'Kind', 'Notice', 'Expected', 'Event', 'Leave From', 'Leave To', 'Days Worked (12 Months)', 'Benefit', 'Medical Bonus', 'Paid On', 'Status'], rs.map((r: any) => Object.values(r)), 'all');
  }
  if (key === 'accidents') {
    const rs = (await db.query(`select to_char(a.occurred_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, a.person, a.person_kind, a.kind, s.name, a.place, a.what, a.days_lost, to_char(a.reported_on,'YYYY-MM-DD') rep, a.report_ref
      from lab_accident a left join lab_establishment s on s.id = a.establishment_id where a.company_id = $1 and ($2::uuid is null or a.establishment_id = $2) order by a.occurred_at desc`, [c, est])).rows;
    return out(['When', 'Person', 'Who', 'Kind', 'Establishment', 'Place', 'What Happened', 'Days Lost', 'Reported On', 'Report Ref'], rs.map((r: any) => Object.values(r)), 'all');
  }
  // contract workers
  const rs = (await db.query(`select k.name contractor, w.name, w.relative, w.gender, w.skill, w.uan, w.esic_no, w.monthly_wage::float, to_char(w.from_date,'YYYY-MM-DD') f, to_char(w.to_date,'YYYY-MM-DD') t
    from lab_contract_worker w join lab_contractor k on k.id = w.contractor_id where w.company_id = $1 and ($2::uuid is null or k.establishment_id = $2) order by k.name, w.name`, [c, est])).rows;
  return out(['Contractor', 'Name', 'Father / Spouse', 'Gender', 'Skill', 'UAN', 'ESIC', 'Wage a Month', 'From', 'To'], rs.map((r: any) => [r.contractor, r.name, r.relative ?? '', r.gender ?? '', SKILLS[r.skill], r.uan ?? '', r.esic_no ?? '', r.monthly_wage, r.f, r.t ?? '']), 'all');
}

export function registerLabourRegisters(app: FastifyInstance, db: pg.Pool, L: LabDb) {
  app.get('/api/labour/registers', h(async () => REGISTERS));
  app.get('/api/labour/registers/:key', h(async (req) => register(db, L, companyOf(req), req.params.key, req.query || {})));
}
