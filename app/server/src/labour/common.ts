// Helpers shared by the labour routes: settings with law defaults, id checks within the company, people with their labour
// details, posted payslips, minimum wage rows.
import type pg from 'pg';
import { Bad, str } from '../routes/common.ts';
import { LAW, isDate } from './core.ts';

export type LabSettings = { bonus_pct?: number; ot_cap_quarter?: number; medical_bonus?: number; creche_allowance?: number; creche_provided?: boolean; grievance_committee?: boolean; works_committee?: boolean; standing_orders?: boolean; safety_committee?: boolean; canteen?: boolean };
export const LAB_DEFAULTS: Required<Pick<LabSettings, 'bonus_pct' | 'ot_cap_quarter' | 'medical_bonus' | 'creche_allowance'>> = { bonus_pct: LAW.bonusMin, ot_cap_quarter: LAW.otCapQuarter, medical_bonus: LAW.medicalBonus, creche_allowance: LAW.crecheAllowance };
export const dateOrNull = (v: unknown, what: string) => { if (v == null || v === '') return null; if (!isDate(v)) throw new Bad(`${what}: give a date like 2026-04-01`); return v as string; };
export const textOrNull = (v: unknown, max = 200) => str(v, max) || null;
export const money = (v: unknown, what: string) => { const n = Number(v ?? 0); if (!Number.isFinite(n) || n < 0) throw new Bad(`${what} must be a number, 0 or more`); return Math.round(n * 100) / 100; };

export function labDb(db: pg.Pool) {
  return {
    async settings(c: string): Promise<LabSettings & typeof LAB_DEFAULTS> { const d = (await db.query(`select data from lab_settings where company_id = $1`, [c])).rows[0]?.data ?? {}; return { ...LAB_DEFAULTS, ...d }; },
    async est(c: string, id: unknown) {
      if (!id) return null; const r = (await db.query(`select id from lab_establishment where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0];
      if (!r) throw new Bad('No establishment like that'); return r.id as string;
    },
    async emp(c: string, id: unknown) {
      const r = id ? (await db.query(`select id, name, gender from employee where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0] : null;
      if (!r) throw new Bad('Choose the employee'); return r as { id: string; name: string; gender: string | null };
    },
    async contractor(c: string, id: unknown) {
      const r = id ? (await db.query(`select id, name from lab_contractor where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0] : null;
      if (!r) throw new Bad('No contractor like that'); return r.id as string;
    },
    /** Employees in service at any time between from and to, with labour details and the establishment's state and zone. */
    async people(c: string, from = '1900-01-01', to = '2999-12-31', est?: string | null) {
      return (await db.query(`select e.id, e.code, e.name, e.gender, to_char(e.dob,'YYYY-MM-DD') dob, to_char(e.doj,'YYYY-MM-DD') doj, to_char(e.dol,'YYYY-MM-DD') dol, e.department, e.designation,
          e.uan, e.esic_no, e.fixed_term, p.establishment_id, coalesce(p.category,'employee') category, coalesce(p.skill,'skilled') skill, p.relative, p.address, to_char(p.appointment_on,'YYYY-MM-DD') appointment_on,
          coalesce(p.night_consent,false) night_consent, coalesce(p.children,0) children, p.nominee, s.name establishment, coalesce(s.state_code, b.state_code, co.state_code) state_code, coalesce(s.zone,'A') zone
        from employee e join company co on co.id = e.company_id left join lab_profile p on p.employee_id = e.id left join lab_establishment s on s.id = p.establishment_id left join branch b on b.id = e.branch_id
        where e.company_id = $1 and e.doj <= $3 and (e.dol is null or e.dol >= $2) and ($4::uuid is null or p.establishment_id = $4) order by e.name`, [c, from, to, est || null])).rows;
    },
    /** Posted payslips of a month (or months), with the date salary was paid. */
    async slips(c: string, months: string[], empId?: string) {
      return (await db.query(`select s.employee_id, p.month, s.month_days, s.paid_days::float paid_days, s.lop_days::float lop_days, s.ot_hours::float ot_hours, s.lines, s.adjust, s.gross::float gross, s.deductions::float deductions, s.net::float net,
          to_char(v.date,'YYYY-MM-DD') paid_on from payslip s join payroll_run p on p.id = s.run_id left join voucher v on v.id = p.pay_voucher_id
        where s.company_id = $1 and p.status = 'posted' and p.month = any($2::text[]) and ($3::uuid is null or s.employee_id = $3) order by p.month`, [c, months, empId ?? null])).rows;
    },
    async minWages(c: string) {
      return (await db.query(`select id, state_code, zone, skill, to_char(from_date,'YYYY-MM-DD') from_date, basic::float basic, vda::float vda, source from lab_min_wage where company_id = $1 order by state_code, zone, skill, from_date desc`, [c])).rows;
    },
  };
}
export type LabDb = ReturnType<typeof labDb>;
