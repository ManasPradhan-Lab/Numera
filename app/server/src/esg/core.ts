// ESG rules that need no database: financial years, emission factor defaults (Indian), emissions and energy from activity
// data, intensities (per rupee, PPP-adjusted, per unit of output), safety rates, water and waste totals, target progress,
// the MSME ESG scorecard and the supplier questionnaire. Tested in tests/esg.test.ts.

export const r2 = (n: number) => Math.round(n * 100) / 100;
export const r4 = (n: number) => Math.round(n * 10000) / 10000;
export const isPeriod = (v: any): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const isFy = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) && (+v.slice(0, 4) + 1) % 100 === +v.slice(5);

/** Indian financial year of a month or date: '2026-05' or '2026-05-10' -> '2026-27'; '2027-02' -> '2026-27'. */
export function fyOf(d: string) {
  const y = +d.slice(0, 4), m = +d.slice(5, 7); const s = m >= 4 ? y : y - 1;
  return `${s}-${String((s + 1) % 100).padStart(2, '0')}`;
}
export const prevFy = (fy: string) => { const s = +fy.slice(0, 4) - 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}`; };
export const fyStart = (fy: string) => `${fy.slice(0, 4)}-04-01`;
export const fyEnd = (fy: string) => `${+fy.slice(0, 4) + 1}-03-31`;
/** The twelve months of a year, April first. */
export const fyMonths = (fy: string) => { const s = +fy.slice(0, 4); return Array.from({ length: 12 }, (_, i) => { const m = (i + 3) % 12 + 1; return `${m >= 4 ? s : s + 1}-${String(m).padStart(2, '0')}`; }); };

export type FactorDef = { code: string; name: string; category: string; scope: 1 | 2 | 3; unit: string; kg: number; gj: number | null; renewable?: boolean; source: string; year: string };
const IPCC = 'IPCC 2006 / India GHG Program (net calorific value)', AR5 = 'IPCC AR5 GWP (100 years)';
const EST = 'Rough spend-based estimate: replace with supplier or activity data when you have it';
/** Starting factors for a new company. All editable in EFL1; the grid factor should be updated when CEA publishes a new version. */
export const DEFAULT_FACTORS: FactorDef[] = [
  { code: 'DSL', name: 'Diesel (DG set, boiler)', category: 'fuel', scope: 1, unit: 'litre', kg: 2.68, gj: 0.0358, source: IPCC, year: '2006' },
  { code: 'PET', name: 'Petrol (stationary)', category: 'fuel', scope: 1, unit: 'litre', kg: 2.31, gj: 0.0322, source: IPCC, year: '2006' },
  { code: 'LPG', name: 'LPG', category: 'fuel', scope: 1, unit: 'kg', kg: 2.98, gj: 0.0473, source: IPCC, year: '2006' },
  { code: 'PNG', name: 'Natural gas (PNG)', category: 'fuel', scope: 1, unit: 'scm', kg: 2.02, gj: 0.036, source: IPCC, year: '2006' },
  { code: 'COAL', name: 'Coal (Indian, non-coking)', category: 'fuel', scope: 1, unit: 'kg', kg: 1.81, gj: 0.0189, source: IPCC, year: '2006' },
  { code: 'FO', name: 'Furnace oil', category: 'fuel', scope: 1, unit: 'kg', kg: 3.13, gj: 0.0404, source: IPCC, year: '2006' },
  { code: 'BIO', name: 'Biomass briquettes', category: 'fuel', scope: 1, unit: 'kg', kg: 0, gj: 0.0156, renewable: true, source: 'Biogenic CO2 reported outside scopes', year: '2006' },
  { code: 'MDSL', name: 'Diesel in vehicles', category: 'mobile', scope: 1, unit: 'litre', kg: 2.68, gj: 0.0358, source: IPCC, year: '2006' },
  { code: 'MPET', name: 'Petrol in vehicles', category: 'mobile', scope: 1, unit: 'litre', kg: 2.31, gj: 0.0322, source: IPCC, year: '2006' },
  { code: 'MCNG', name: 'CNG in vehicles', category: 'mobile', scope: 1, unit: 'kg', kg: 2.69, gj: 0.048, source: IPCC, year: '2006' },
  { code: 'R22', name: 'Refrigerant R-22 (top-up)', category: 'refrigerant', scope: 1, unit: 'kg', kg: 1760, gj: null, source: AR5, year: '2014' },
  { code: 'R410A', name: 'Refrigerant R-410A (top-up)', category: 'refrigerant', scope: 1, unit: 'kg', kg: 1924, gj: null, source: AR5, year: '2014' },
  { code: 'R32', name: 'Refrigerant R-32 (top-up)', category: 'refrigerant', scope: 1, unit: 'kg', kg: 677, gj: null, source: AR5, year: '2014' },
  { code: 'R134A', name: 'Refrigerant R-134a (top-up)', category: 'refrigerant', scope: 1, unit: 'kg', kg: 1300, gj: null, source: AR5, year: '2014' },
  { code: 'GRID', name: 'Grid electricity (India)', category: 'electricity', scope: 2, unit: 'kWh', kg: 0.727, gj: 0.0036, source: 'CEA CO2 Baseline Database v20, weighted average (update when CEA publishes a newer one)', year: '2023-24' },
  { code: 'SOLAR', name: 'Rooftop solar (own use)', category: 'renewable', scope: 2, unit: 'kWh', kg: 0, gj: 0.0036, renewable: true, source: 'Zero-emission renewable', year: '' },
  { code: 'REOA', name: 'Renewable power bought (open access, green tariff)', category: 'renewable', scope: 2, unit: 'kWh', kg: 0, gj: 0.0036, renewable: true, source: 'Contractual instrument with certificates', year: '' },
  { code: 'S3GOODS', name: 'Purchased goods and services (spend)', category: 'spend', scope: 3, unit: 'rupee', kg: 0.0045, gj: null, source: EST, year: '' },
  { code: 'S3CAPEX', name: 'Capital goods (spend)', category: 'spend', scope: 3, unit: 'rupee', kg: 0.004, gj: null, source: EST, year: '' },
  { code: 'S3FRT', name: 'Freight by road (spend)', category: 'freight', scope: 3, unit: 'rupee', kg: 0.006, gj: null, source: EST, year: '' },
  { code: 'S3TKM', name: 'Freight by road (tonne-km)', category: 'freight', scope: 3, unit: 'tonne_km', kg: 0.1, gj: null, source: 'India GHG Program road freight (indicative)', year: '' },
  { code: 'S3TRV', name: 'Business travel (spend)', category: 'travel', scope: 3, unit: 'rupee', kg: 0.006, gj: null, source: EST, year: '' },
  { code: 'S3AIR', name: 'Air travel, domestic', category: 'travel', scope: 3, unit: 'passenger_km', kg: 0.15, gj: null, source: 'DEFRA-style short-haul average (indicative)', year: '' },
  { code: 'S3CAR', name: 'Car travel', category: 'travel', scope: 3, unit: 'km', kg: 0.15, gj: null, source: 'Average Indian car (indicative)', year: '' },
  { code: 'S3COM', name: 'Employee commuting (mixed modes)', category: 'commute', scope: 3, unit: 'passenger_km', kg: 0.05, gj: null, source: 'Indicative mix of two-wheeler, bus and car', year: '' },
  { code: 'S3WST', name: 'Waste sent out (spend)', category: 'spend', scope: 3, unit: 'rupee', kg: 0.003, gj: null, source: EST, year: '' },
];
export const SCOPE3_CATS: Record<string, string> = { c1: '1 Purchased goods and services', c2: '2 Capital goods', c4: '4 Upstream transport', c5: '5 Waste from operations',
  c6: '6 Business travel', c7: '7 Employee commuting', c8: '8 Upstream leased assets', c9: '9 Downstream transport', c12: '12 End-of-life of sold products', excluded: 'Not counted' };

/** kg CO2e and GJ for a quantity of a factor. */
export const emissions = (qty: number, f: { kg_per_unit: number; gj_per_unit: number | null }) => ({ kg: r4(qty * f.kg_per_unit), gj: r4(qty * (f.gj_per_unit ?? 0)) });
export const tonnes = (kg: number) => r4(kg / 1000);

/** Intensity of a total per rupee of revenue (per crore shown to people), per rupee adjusted for PPP, and per unit of output.
 *  BRSR Core: PPP-adjusted revenue = revenue ÷ PPP rate (IMF, rupees per international dollar). Nothing when the base is missing. */
export function intensity(total: number, revenue: number, ppp: number | null, output: number | null) {
  return {
    per_crore: revenue > 0 ? r4(total / (revenue / 1e7)) : null,
    per_rupee: revenue > 0 ? total / revenue : null,
    per_usd_ppp: revenue > 0 && ppp && ppp > 0 ? r4(total / (revenue / ppp) * 1e6) / 1e6 : null,   // per international dollar
    per_million_usd_ppp: revenue > 0 && ppp && ppp > 0 ? r4(total / (revenue / ppp / 1e6)) : null,
    per_output: output && output > 0 ? r4(total / output) : null,
  };
}

/** Lost-time injury frequency rate per one million person-hours worked (BRSR P3). */
export const ltifr = (ltis: number, hours: number) => hours > 0 ? r2(ltis * 1e6 / hours) : null;
/** Person-hours worked when not typed: average headcount × hours per day × working days. */
export const estHours = (headcount: number, hoursPerDay = 8, days = 300) => Math.round(headcount * hoursPerDay * days);

/** Water: consumption = withdrawal − discharge (recycled water is reported apart and not added). */
export function waterTotals(rows: { kind: string; source: string; treatment: string; kl: number }[]) {
  const by = (k: string) => rows.filter(r => r.kind === k);
  const sum = (a: { kl: number }[]) => r2(a.reduce((s, r) => s + r.kl, 0));
  const withdrawal = sum(by('withdrawal')), discharge = sum(by('discharge')), recycled = sum(by('recycled'));
  const bySource: Record<string, number> = {}; for (const r of by('withdrawal')) bySource[r.source] = r2((bySource[r.source] ?? 0) + r.kl);
  const byDest: Record<string, number> = {}; for (const r of by('discharge')) { const k = `${r.source}:${r.treatment}`; byDest[k] = r2((byDest[k] ?? 0) + r.kl); }
  return { withdrawal, discharge, consumption: r2(Math.max(0, withdrawal - discharge)), recycled, bySource, byDest };
}
export const RECOVERY = ['recycled', 'reused', 'recovered'], DISPOSAL = ['incinerated', 'landfilled', 'disposed'];
export function wasteTotals(rows: { category: string; route: string; tonnes: number }[]) {
  const byCat: Record<string, number> = {}, byRoute: Record<string, number> = {};
  for (const r of rows) { byCat[r.category] = r4((byCat[r.category] ?? 0) + r.tonnes); byRoute[r.route] = r4((byRoute[r.route] ?? 0) + r.tonnes); }
  const total = r4(rows.reduce((s, r) => s + r.tonnes, 0)); const rec = r4(RECOVERY.reduce((s, k) => s + (byRoute[k] ?? 0), 0)), disp = r4(DISPOSAL.reduce((s, k) => s + (byRoute[k] ?? 0), 0));
  return { total, recovered: rec, disposed: disp, recovered_pct: total > 0 ? r2(rec * 100 / total) : null, byCat, byRoute };
}

/** Days of accounts payable (BRSR Core 8): payables at year end ÷ cost of goods and services bought × 365. */
export const payableDays = (payables: number, procured: number) => procured > 0 ? r2(payables / procured * 365) : null;
/** Share of the biggest n parties in a total (BRSR Core 9 concentration), in %. */
export function topShare(amounts: number[], n = 10) {
  const t = amounts.reduce((s, x) => s + x, 0); if (!(t > 0)) return null;
  return r2([...amounts].sort((a, b) => b - a).slice(0, n).reduce((s, x) => s + x, 0) * 100 / t);
}
/** Value chain partners (SEBI, Mar 2025): each 2% or more of purchases (or sales), taking the biggest first until 75% is covered. */
export function valueChain<T extends { amount: number }>(parties: T[], minPct = 2, cover = 75) {
  const total = parties.reduce((s, p) => s + p.amount, 0); if (!(total > 0)) return [];
  const out: (T & { share: number; cum: number })[] = []; let cum = 0;
  for (const p of [...parties].sort((a, b) => b.amount - a.amount)) {
    const share = p.amount * 100 / total; if (share < minPct || cum >= cover) break;
    cum += share; out.push({ ...p, share: r2(share), cum: r2(cum) });
  }
  return out;
}

export const LESS = ['scope1', 'scope2', 'scope12', 'scope3', 'energy', 'water', 'waste', 'ltifr'];
export const METRICS: Record<string, { name: string; unit: string }> = {
  scope1: { name: 'Scope 1 emissions', unit: 'tCO2e' }, scope2: { name: 'Scope 2 emissions', unit: 'tCO2e' }, scope12: { name: 'Scope 1 + 2 emissions', unit: 'tCO2e' }, scope3: { name: 'Scope 3 emissions', unit: 'tCO2e' },
  energy: { name: 'Energy used', unit: 'GJ' }, renewable_pct: { name: 'Renewable share of energy', unit: '%' }, water: { name: 'Water consumed', unit: 'kL' }, waste: { name: 'Waste generated', unit: 't' },
  waste_recovered_pct: { name: 'Waste recovered', unit: '%' }, women_pct: { name: 'Women in workforce', unit: '%' }, ltifr: { name: 'LTIFR', unit: 'per million hours' }, training_hours: { name: 'Training hours per person', unit: 'hours' } };
/** Progress of a target: for 'less' metrics the target is a % cut from the base year; for others a level to reach.
 *  Returns the goal value, how far along the way (0-100, can exceed) and on/off track. */
export function targetProgress(metric: string, base: number | null, now: number | null, target: number) {
  if (base == null || now == null) return { goal: null, done_pct: null, status: 'no_data' as const };
  if (LESS.includes(metric)) {
    const goal = r4(base * (1 - target / 100)); const need = base - goal;
    const done = need > 0 ? r2((base - now) * 100 / need) : (now <= goal ? 100 : 0);
    return { goal, done_pct: done, status: now <= goal ? 'met' as const : done >= 50 ? 'on_track' as const : 'behind' as const };
  }
  const goal = target; const need = goal - base; const done = need > 0 ? r2((now - base) * 100 / need) : (now >= goal ? 100 : 0);
  return { goal, done_pct: done, status: now >= goal ? 'met' as const : done >= 50 ? 'on_track' as const : 'behind' as const };
}

// ---------- MSME ESG scorecard (ESG-09) ----------
export type ScoreQ = { id: string; pillar: 'E' | 'S' | 'G'; text: string; weight: number; tip: string; auto?: string };
/** Questions a bank, buyer or rating agency asks a small company. auto = answered from Numera data when that data exists. */
export const MSME_QS: ScoreQ[] = [
  { id: 'e_measure', pillar: 'E', weight: 15, text: 'Energy and fuel use measured every month', tip: 'Enter electricity and fuel for each month in EAC1, or map fuel items so bills fill it in.', auto: 'months_activity' },
  { id: 'e_ghg', pillar: 'E', weight: 10, text: 'Scope 1 and 2 emissions worked out for the year', tip: 'With 12 months of activity data the GHG inventory (EGH1) is complete.', auto: 'ghg_full' },
  { id: 'e_renew', pillar: 'E', weight: 10, text: 'Some energy from renewable sources (solar, green power)', tip: 'Even a small rooftop solar plant counts; record it under Rooftop solar.', auto: 'renewable' },
  { id: 'e_target', pillar: 'E', weight: 10, text: 'An emissions or energy reduction target is set', tip: 'Set a target in ETG1, for example 10% cut in Scope 1 + 2 in three years.', auto: 'target' },
  { id: 'e_water', pillar: 'E', weight: 10, text: 'Water withdrawal and discharge recorded', tip: 'Record water by source in EWT1 (meter, tanker bills, borewell).', auto: 'water' },
  { id: 'e_waste', pillar: 'E', weight: 10, text: 'Waste sent to authorised recyclers (half or more recovered)', tip: 'Give scrap, plastic and e-waste to PCB-authorised recyclers and record them in EWS1.', auto: 'waste_recovered' },
  { id: 'e_consent', pillar: 'E', weight: 15, text: 'Pollution control board consent (CTE/CTO) valid', tip: 'Keep consent to operate valid; store it in the Document Vault.' },
  { id: 'e_ems', pillar: 'E', weight: 10, text: 'Environment management system or ISO 14001', tip: 'Start with a written environment policy (EGV1, principle 6).' },
  { id: 'e_efficiency', pillar: 'E', weight: 10, text: 'Energy efficiency steps taken (LED, VFD, BEE star equipment)', tip: 'Note the steps taken; banks and SIDBI schemes ask for them.' },
  { id: 's_pf', pillar: 'S', weight: 15, text: 'All eligible staff covered by PF and ESI', tip: 'Switch PF/ESI on in the employee master for every eligible person.', auto: 'pf_cover' },
  { id: 's_wage', pillar: 'S', weight: 10, text: 'Minimum wages paid and salary paid on time', tip: 'Run payroll in Numera; the payslips show the dates.' },
  { id: 's_women', pillar: 'S', weight: 10, text: 'Women are 15% or more of the workforce', tip: 'Gender in the employee master gives this number.', auto: 'women' },
  { id: 's_safety', pillar: 'S', weight: 15, text: 'No lost-time injury in the year and incidents are recorded', tip: 'Record every incident, near miss too, in ESO1.', auto: 'safety' },
  { id: 's_training', pillar: 'S', weight: 10, text: 'Safety and skill training given to staff', tip: 'Record trainings in HRMS; hours per person show in ESO1.', auto: 'training' },
  { id: 's_posh', pillar: 'S', weight: 10, text: 'Internal Committee under the POSH Act set up', tip: 'Needed when 10 or more people work for you.' },
  { id: 's_child', pillar: 'S', weight: 15, text: 'No child or forced labour, also checked at contractors', tip: 'Ask contractors for age proof of their workers.' },
  { id: 's_grievance', pillar: 'S', weight: 15, text: 'Grievance channel for staff and the community', tip: 'A complaint box or e-mail; record complaints in EGV1.' },
  { id: 'g_policies', pillar: 'G', weight: 20, text: 'Written policies for 5 or more of the 9 NGRBC principles', tip: 'Tick the policies you have in EGV1.', auto: 'policies' },
  { id: 'g_msme_pay', pillar: 'G', weight: 15, text: 'MSME suppliers paid within 45 days', tip: 'MSME Payments (MSM1) lists what is overdue.', auto: 'payable_days' },
  { id: 'g_returns', pillar: 'G', weight: 15, text: 'GST, TDS and ROC filings on time', tip: 'The compliance calendar keeps them on time.' },
  { id: 'g_audit', pillar: 'G', weight: 10, text: 'Accounts audited and no qualification', tip: '' },
  { id: 'g_fines', pillar: 'G', weight: 15, text: 'No fines or penalties from any regulator in the year', tip: 'Record any in EGV1 so they are not missed.', auto: 'fines' },
  { id: 'g_anticorr', pillar: 'G', weight: 10, text: 'Anti-bribery and conflict-of-interest rules known to staff', tip: '' },
  { id: 'g_cyber', pillar: 'G', weight: 15, text: 'Data backed up and no data breach in the year', tip: 'Numera backups (Settings) count; record any breach in EGV1.', auto: 'breaches' },
];
export const PILLAR_WEIGHT: Record<string, number> = { E: 40, S: 30, G: 30 };
/** Answer per question: 'yes' 1, 'partly' 0.5, 'no' 0, '' unanswered (0, listed as a gap). Pillar = weighted %; overall = 40/30/30. */
export function scorecard(answers: Record<string, string>) {
  const val = (a?: string) => a === 'yes' ? 1 : a === 'partly' ? 0.5 : 0;
  const pillars: Record<string, number> = {};
  for (const p of ['E', 'S', 'G']) { const qs = MSME_QS.filter(q => q.pillar === p); const w = qs.reduce((s, q) => s + q.weight, 0); pillars[p] = Math.round(qs.reduce((s, q) => s + q.weight * val(answers[q.id]), 0) * 100 / w); }
  const overall = Math.round(Object.entries(PILLAR_WEIGHT).reduce((s, [p, w]) => s + pillars[p] * w, 0) / 100);
  const grade = overall >= 80 ? 'A' : overall >= 60 ? 'B' : overall >= 40 ? 'C' : 'D';
  const gaps = MSME_QS.filter(q => answers[q.id] !== 'yes').map(q => ({ id: q.id, pillar: q.pillar, text: q.text, tip: q.tip, answer: answers[q.id] || '', gain: Math.round(q.weight * (1 - val(answers[q.id])) * PILLAR_WEIGHT[q.pillar] / MSME_QS.filter(x => x.pillar === q.pillar).reduce((s, x) => s + x.weight, 0)) }))
    .sort((a, b) => b.gain - a.gain);
  return { pillars, overall, grade, gaps };
}

// ---------- Supplier ESG questionnaire (ESG-07) ----------
export const SUPPLIER_QS: { id: string; text: string; weight: number }[] = [
  { id: 'measure_ghg', text: 'Measures its Scope 1 and 2 emissions', weight: 15 },
  { id: 'target', text: 'Has an emissions or energy target', weight: 10 },
  { id: 'renewable', text: 'Uses some renewable energy', weight: 10 },
  { id: 'pcb', text: 'Pollution control board consents valid', weight: 15 },
  { id: 'waste', text: 'Hazardous waste to authorised handlers only', weight: 10 },
  { id: 'pf_esi', text: 'PF and ESI paid for all eligible workers', weight: 10 },
  { id: 'no_child', text: 'No child or forced labour (declaration given)', weight: 10 },
  { id: 'safety', text: 'Safety incidents recorded; no fatality in 3 years', weight: 10 },
  { id: 'code', text: 'Signed our supplier code of conduct (anti-bribery)', weight: 5 },
  { id: 'cert', text: 'ISO 14001 / 45001 / SA 8000 or similar certificate', weight: 5 },
];
export function supplierScore(a: Record<string, string>) {
  const t = SUPPLIER_QS.reduce((s, q) => s + q.weight, 0);
  const answered = SUPPLIER_QS.filter(q => ['yes', 'partly', 'no'].includes(a[q.id])).length; if (!answered) return null;
  return Math.round(SUPPLIER_QS.reduce((s, q) => s + q.weight * (a[q.id] === 'yes' ? 1 : a[q.id] === 'partly' ? 0.5 : 0), 0) * 100 / t);
}

export const PRINCIPLES = ['Ethics, transparency and accountability', 'Sustainable and safe goods and services', 'Wellbeing of employees and workers',
  'Interests of stakeholders', 'Human rights', 'Protect and restore the environment', 'Responsible public policy advocacy', 'Inclusive growth and equitable development', 'Value to consumers responsibly'];
