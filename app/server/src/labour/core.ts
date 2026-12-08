// Labour law rules (LBR-01..10), kept in one place so a change in the law is one edit. Figures follow the four labour codes
// in force from 21 Nov 2025 and the central rules of 8 May 2026; states may set their own figures, which the settings
// (lab_settings) can override. Pure functions only: no database.

export const LAW = {
  wagePayDay: 7,              // Code on Wages s.17: monthly wages by the 7th of the next month
  fnfWorkingDays: 2,          // Code on Wages s.17(2): wages on removal, retrenchment, resignation within two working days
  wageShare: 50,              // Code on Wages s.2(y): exclusions above 50% of all remuneration are added back to wages
  weekHours: 48,              // OSH Code s.25: 48 hours a week
  otCapQuarter: 125,          // overtime hours a quarter (state rules differ: set in Labour Settings)
  leaveEvery: 20,             // OSH Code s.32: one day leave for every 20 days worked
  leaveAfter: 180,            // ... once 180 days are worked in the calendar year
  bonusWageMax: 21000,        // Code on Wages s.26: employees drawing up to ₹21,000 a month
  bonusCalcMin: 7000,         // bonus worked on ₹7,000 or the minimum wage, whichever is higher
  bonusMin: 8.33, bonusMax: 20, bonusDays: 30, bonusMonths: 8,   // paid within 8 months of the year end
  gratuityCap: 2000000,
  maternityWeeks: 26, maternityWeeksThird: 12, maternityBefore: 8, maternityDays: 80, adoptionWeeks: 12, miscarriageWeeks: 6, tubectomyWeeks: 2,
  medicalBonus: 3500, crecheAllowance: 500,
  clraLicence: 50,            // OSH Code s.47: contractor licence at 50 or more contract workers
  reskillDays: 15,            // IR Code s.83: worker re-skilling fund, 15 days' last wages on retrenchment
};

export type Duty = { key: string; law: string; text: string; applies: boolean; why: string };
/** Which duties apply to a company (or one establishment) from its headcount. */
export function applicability(x: { employees: number; workers: number; women: number; contract: number; maxContract: number; factory: boolean; industrial: boolean }): Duty[] {
  const all = x.employees + x.contract; const d: Duty[] = [];
  const add = (key: string, law: string, text: string, applies: boolean, why: string) => d.push({ key, law, text, applies, why });
  add('wages', 'Code on Wages', 'Minimum wages, timely payment, wage slips, equal pay; registers of employees, wages and muster roll', all > 0, 'every establishment');
  add('bonus', 'Code on Wages', 'Bonus to employees drawing up to ₹21,000 a month (8.33% to 20%)', all >= 20, `${all} people (applies at 20)`);
  add('pf', 'Code on Social Security', 'Provident fund (EPF)', all >= 20, `${all} people (applies at 20)`);
  add('esi', 'Code on Social Security', 'ESI', all >= 10, `${all} people (applies at 10)`);
  add('gratuity', 'Code on Social Security', 'Gratuity (5 years, or 1 year on fixed term)', all >= 10, `${all} people (applies at 10)`);
  add('maternity', 'Code on Social Security', 'Maternity benefit (26 weeks)', all >= 10, `${all} people (applies at 10)`);
  add('creche', 'Code on Social Security', 'Creche, or creche allowance', all >= 50, `${all} people (applies at 50)`);
  add('grievance', 'Industrial Relations Code', 'Grievance redressal committee', x.workers >= 20, `${x.workers} workers (applies at 20)`);
  add('works', 'Industrial Relations Code', 'Works committee', x.industrial && x.workers >= 100, x.industrial ? `${x.workers} workers (applies at 100)` : 'not an industrial establishment');
  add('standing', 'Industrial Relations Code', 'Standing orders certified (or model standing orders)', x.industrial && x.workers >= 300, x.industrial ? `${x.workers} workers (applies at 300)` : 'not an industrial establishment');
  add('osh_reg', 'OSH Code', 'Registration of the establishment', all >= 10 || x.factory, x.factory ? 'factory' : `${all} people (applies at 10)`);
  add('canteen', 'OSH Code', 'Canteen', all >= 100, `${all} people including contract workers (applies at 100)`);
  add('safety', 'OSH Code', 'Safety committee', x.factory && all >= 500, x.factory ? `${all} people (applies at 500)` : 'not a factory');
  add('clra_reg', 'OSH Code', 'Principal employer: contract labour duties (wages if the contractor fails, welfare, records)', x.contract > 0, `${x.contract} contract workers`);
  add('clra_lic', 'OSH Code', 'Contractor licence (each contractor with 50 or more workers)', x.maxContract >= 50, `largest contractor has ${x.maxContract} workers (needed at 50)`);
  add('night', 'OSH Code', 'Women on night shift (before 6 am, after 7 pm): written consent and transport', x.women > 0, `${x.women} women employees`);
  add('annual', 'OSH Code', 'Annual return (Form XVII) by the end of February', all >= 10 || x.factory, 'with registration');
  return d;
}

/** Code on Wages s.2(y): wages = basic + DA (+ retaining allowance); exclusions above half of all pay are added back. */
export function wagesTest(lines: { code: string; kind: string; full: number }[]) {
  const earn = lines.filter(l => l.kind === 'earning' && !['OT', 'ADD', 'REIMB', 'BONUS'].includes(l.code));
  const total = earn.reduce((a, l) => a + (+l.full || 0), 0);
  const core = earn.filter(l => ['BASIC', 'DA', 'RA'].includes(l.code)).reduce((a, l) => a + (+l.full || 0), 0);
  const addBack = Math.max(0, (total - core) - total * LAW.wageShare / 100);
  return { total: r2(total), core: r2(core), share: total ? r2(core * 100 / total) : null, add_back: r2(addBack), wages: r2(core + addBack) };
}

export const r2 = (n: number) => Math.round(n * 100) / 100;
export const r0 = (n: number) => Math.round(n);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
/** n working days after a date (Sundays and the given holidays skipped). */
export function workingDaysAfter(s: string, n: number, holidays: Set<string> = new Set()) {
  let d = s; let k = 0; while (k < n) { d = addDays(d, 1); if (new Date(d + 'T00:00:00Z').getUTCDay() !== 0 && !holidays.has(d)) k++; } return d;
}
export const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export const isFy = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) && (+v.slice(0, 4) + 1) % 100 === +v.slice(5);
export const fyOf = (d: string) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}`; };
export const fyMonths = (fy: string) => { const s = +fy.slice(0, 4); return Array.from({ length: 12 }, (_, i) => { const m = (i + 3) % 12 + 1; return `${m >= 4 ? s : s + 1}-${String(m).padStart(2, '0')}`; }); };
export const monthEnd = (m: string) => { const [y, mo] = m.split('-').map(Number); return iso(new Date(Date.UTC(y, mo, 0))); };
export const nextMonthDay = (m: string, d: number) => { const [y, mo] = m.split('-').map(Number); return iso(new Date(Date.UTC(y, mo, d))); };

/** Bonus for one employee (Code on Wages s.26-28). Each month worked: rate = full monthly wages, earned = wages for the days
 *  paid, share = paid days / days in month. Months with a rate above ₹21,000 do not count; wages count up to ₹7,000 or the
 *  minimum wage (whichever is higher) for the share of the month worked. */
export function bonusFor(months: { rate: number; earned: number; days: number; share: number; minWage?: number | null }[], pct: number) {
  const days = months.reduce((a, m) => a + m.days, 0);
  const ok = months.filter(m => m.rate <= LAW.bonusWageMax);
  const bonusWages = ok.reduce((a, m) => a + Math.min(m.earned, Math.max(LAW.bonusCalcMin, m.minWage ?? 0) * m.share), 0);
  const eligible = days >= LAW.bonusDays && ok.length > 0;
  return { days, bonus_wages: r2(bonusWages), eligible, amount: eligible ? r0(bonusWages * pct / 100) : 0 };
}
export const bonusDue = (fy: string) => `${+fy.slice(0, 4) + 1}-11-30`;   // 8 months after 31 March

/** Maternity weeks and dates (Code on Social Security ch. VI). */
export function maternity(kind: string, children: number) {
  if (kind === 'adoption' || kind === 'commissioning') return LAW.adoptionWeeks;
  if (kind === 'miscarriage') return LAW.miscarriageWeeks;
  if (kind === 'tubectomy') return LAW.tubectomyWeeks;
  return children >= 2 ? LAW.maternityWeeksThird : LAW.maternityWeeks;
}

/** Leave with wages earned in a calendar year from days worked (OSH Code s.32). */
export const leaveEarned = (worked: number) => worked >= LAW.leaveAfter ? Math.floor(worked / LAW.leaveEvery) : 0;

/** Contractor month: what is short, and whether the principal employer must pay. */
export function contractMonth(x: { month: string; wages_due: number; wages_paid: number; paid_on: string | null; pf_ref: string | null; esi_ref: string | null; principal_paid: number }, today: string) {
  const due = nextMonthDay(x.month, LAW.wagePayDay); const short = r2(Math.max(0, x.wages_due - x.wages_paid - x.principal_paid));
  const late = !!x.paid_on && x.paid_on > due; const overdue = short > 0 && today > due;
  const issues: string[] = [];
  if (overdue) issues.push(`₹${short.toLocaleString('en-IN')} wages unpaid after the ${LAW.wagePayDay}th: the principal employer must pay and recover from the contractor`);
  if (late) issues.push(`wages paid late on ${x.paid_on}`);
  if (!x.pf_ref && today > nextMonthDay(x.month, 15)) issues.push('no PF challan seen');
  if (!x.esi_ref && today > nextMonthDay(x.month, 15)) issues.push('no ESI challan seen');
  return { due, short, late, overdue, issues, ok: !issues.length };
}

/** Minimum wage that applies on a date: latest row from on or before it. */
export function minWageOn<T extends { state_code: string; zone: string; skill: string; from_date: string; basic: number; vda: number }>(rows: T[], state: string, zone: string, skill: string, on: string) {
  const m = rows.filter(r => r.state_code === state && r.zone === zone && r.skill === skill && r.from_date <= on).sort((a, b) => a.from_date < b.from_date ? 1 : -1)[0];
  return m ? { ...m, total: r2(+m.basic + +m.vda) } : null;
}

export const SKILLS: Record<string, string> = { unskilled: 'Unskilled', semi_skilled: 'Semi-skilled', skilled: 'Skilled', highly_skilled: 'Highly skilled' };
