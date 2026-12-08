// ESG-08 BRSR (SEBI format, Annexure I of the May 2021 circular as revised in July 2023 and March 2025) and BRSR Core.
// Each question is answered from Numera data ("auto"), or typed by the company (text, number, yes/no). Answers that are
// tables come back as rows (first row = headings). The question list keeps the official numbering so a filer can copy across.
import type { Metrics } from './metrics.ts';
import { PRINCIPLES, SCOPE3_CATS } from './core.ts';

export type Q = { id: string; sec: 'A' | 'B' | 'C'; p?: number; lead?: boolean; core?: number; no: string; text: string; type: 'auto' | 'text' | 'number' | 'yesno' };
const A = (no: string, text: string, type: Q['type'] = 'text', id?: string): Q => ({ id: id ?? 'a' + no.replace(/\W/g, ''), sec: 'A', no, text, type });
const C = (p: number, no: string, text: string, type: Q['type'] = 'text', o: Partial<Q> = {}): Q => ({ id: `p${p}${o.lead ? 'l' : 'e'}${no.replace(/\W/g, '')}`, sec: 'C', p, no, text, type, ...o });

export const BRSR_QS: Q[] = [
  A('1', 'Corporate Identity Number (CIN)', 'auto'), A('2', 'Name of the listed entity', 'auto'), A('3', 'Year of incorporation'), A('4', 'Registered office address', 'auto'),
  A('6', 'E-mail', 'auto'), A('7', 'Telephone', 'auto'), A('8', 'Website', 'auto'), A('9', 'Financial year for which reporting is being done', 'auto'), A('10', 'Name of the stock exchange(s) where shares are listed', 'auto'),
  A('11', 'Paid-up capital', 'auto'), A('12', 'Contact person for queries on the BRSR', 'auto'), A('13', 'Reporting boundary (standalone or consolidated)', 'auto'), A('14', 'Name of assessment or assurance provider', 'auto'), A('15', 'Type of assessment or assurance obtained', 'auto'),
  A('16', 'Details of business activities (accounting for 90% of turnover)'), A('17', 'Products/services sold (NIC code, % of turnover)', 'auto'), A('18', 'Number of locations where plants and/or operations/offices are situated', 'auto'),
  A('19', 'Markets served: number of states, exports as % of turnover, types of customers'),
  A('20a', 'Employees and workers (including differently abled), by gender', 'auto'), A('20b', 'Differently abled employees and workers'), A('21', 'Participation/inclusion/representation of women (Board, KMP)'),
  A('22', 'Turnover rate for permanent employees and workers', 'auto'), A('23', 'Holding, subsidiary, associate companies and joint ventures'), A('24', 'Whether CSR is applicable; turnover; net worth', 'auto'),
  A('25', 'Complaints/grievances by stakeholder group (filed, pending, remarks)', 'auto'), A('26', 'Overview of material responsible business conduct issues (risks and opportunities)'),
  { id: 'b1', sec: 'B', no: '1-6', text: 'Policy and management processes: policy for each principle, board approval, web link, value chain, certifications', type: 'auto' },
  { id: 'b7', sec: 'B', no: '7', text: 'Statement by the director responsible for the business responsibility report', type: 'text' },
  { id: 'b8', sec: 'B', no: '8', text: 'Highest authority responsible for implementation and oversight of the BR policy', type: 'text' },
  { id: 'b9', sec: 'B', no: '9', text: 'Board committee responsible for decision making on sustainability issues', type: 'text' },
  C(1, '1', 'Percentage coverage by training and awareness programmes on the principles'), C(1, '2', 'Fines, penalties, punishment, settlement, compounding fees (monetary and non-monetary)', 'auto'),
  C(1, '4', 'Anti-corruption or anti-bribery policy (and web link)', 'auto'), C(1, '5', 'Directors/KMPs/employees/workers against whom disciplinary action was taken for bribery or corruption', 'auto'),
  C(1, '6', 'Complaints with regard to conflict of interest', 'auto'), C(1, '8', 'Number of days of accounts payable', 'auto', { core: 8 }), C(1, '9', 'Openness of business: concentration of purchases and sales, related-party share', 'auto', { core: 9 }),
  C(2, '1', 'Percentage of R&D and capex investments in specific technologies to improve environmental and social impacts'), C(2, '2', 'Procedures for sustainable sourcing; % of inputs sourced sustainably'),
  C(2, '3', 'Processes to safely reclaim products for reuse, recycling and disposal at end of life'), C(2, '4', 'Whether Extended Producer Responsibility (EPR) applies; is the waste collection plan in line with the plan submitted to PCBs'),
  C(3, '1', 'Measures for the wellbeing of employees and workers (health, accident insurance, maternity, paternity, day care)'), C(3, '1c', 'Spending on wellbeing measures as % of total revenue', 'number', { core: 5 }),
  C(3, '2', 'Retirement benefits: PF, gratuity, ESI coverage', 'auto'), C(3, '3', 'Are premises accessible to differently abled employees and workers?', 'yesno'), C(3, '5', 'Return to work and retention rates after parental leave'),
  C(3, '7', 'Membership of employees and workers in associations or unions'), C(3, '8', 'Training given to employees and workers (health and safety, skill upgradation)', 'auto'),
  C(3, '9', 'Performance and career development reviews (% of employees and workers)'), C(3, '10', 'Occupational health and safety management system'), C(3, '11', 'Safety related incidents (LTIFR, recordable injuries, fatalities, high-consequence injuries)', 'auto', { core: 5 }),
  C(3, '13', 'Complaints on working conditions and health and safety', 'auto'),
  C(4, '1', 'Processes for identifying key stakeholder groups'), C(4, '2', 'Stakeholder groups identified as key, and channels of engagement'),
  C(5, '1', 'Employees and workers given training on human rights issues and policies'), C(5, '2', 'Minimum wages paid to employees and workers', 'yesno'), C(5, '3', 'Median remuneration/wages by gender', 'auto'),
  C(5, '3b', 'Gross wages paid to females as % of total wages', 'auto', { core: 6 }), C(5, '6', 'Complaints: sexual harassment, discrimination, child labour, forced labour, wages, other human rights', 'auto'),
  C(5, '7', 'Complaints under the POSH Act: total, as % of female employees/workers, upheld', 'number', { core: 6 }),
  C(6, '1', 'Total energy consumption (renewable and non-renewable) and energy intensity', 'auto', { core: 3 }), C(6, '2', 'Designated consumer under PAT scheme of the Government of India?', 'yesno'),
  C(6, '3', 'Water withdrawal by source, consumption and water intensity', 'auto', { core: 2 }), C(6, '4', 'Water discharged by destination and level of treatment', 'auto', { core: 2 }), C(6, '5', 'Mechanism for Zero Liquid Discharge', 'text'),
  C(6, '6', 'Air emissions other than GHG (NOx, SOx, PM, POP, VOC, HAP)'), C(6, '7', 'Scope 1 and Scope 2 emissions and intensity', 'auto', { core: 1 }), C(6, '8', 'Projects related to reducing GHG emissions'),
  C(6, '9', 'Waste generated by category, recovered, disposed, and waste intensity', 'auto', { core: 4 }), C(6, '10', 'Waste management practices; hazardous and toxic chemicals'),
  C(6, '11', 'Operations in or around ecologically sensitive areas'), C(6, '12', 'Environmental impact assessments in the year'), C(6, '13', 'Compliance with environmental law (Water Act, Air Act, EP Act)', 'yesno'),
  C(6, '2', 'Water withdrawal, consumption and discharge in areas of water stress', 'auto', { lead: true }), C(6, '4', 'Scope 3 emissions and intensity', 'auto', { lead: true }),
  C(6, '9', 'Green credits generated or procured (entity and top-10 value chain partners)', 'auto', { lead: true }),
  C(7, '1', 'Affiliations with trade and industry chambers/associations'), C(7, '2', 'Corrective action on anti-competitive conduct by the entity, based on adverse orders', 'auto'),
  C(8, '1', 'Social impact assessments of projects'), C(8, '3', 'Mechanisms to receive and redress grievances of the community'),
  C(8, '4', 'Input material sourced from MSMEs/small producers and from within India', 'auto', { core: 7 }), C(8, '5', 'Job creation in smaller towns: wages paid in rural, semi-urban, urban and metro locations (% of total wage cost)', 'text', { core: 7 }),
  C(9, '1', 'Mechanisms in place to receive and respond to consumer complaints and feedback'), C(9, '3', 'Consumer complaints (data privacy, advertising, cyber security, delivery of essential services, restrictive/unfair trade practices, other)', 'auto'),
  C(9, '4', 'Instances of product recalls on account of safety issues', 'auto'), C(9, '5', 'Framework/policy on cyber security and risks related to data privacy (web link)', 'auto'),
  C(9, '7', 'Data breaches: number, % involving personally identifiable information of customers, impact', 'auto', { core: 8 }),
];

const n = (v: number | null | undefined, d = 2) => v == null ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: d });
const pct = (v: number | null | undefined) => v == null ? '—' : `${n(v)}%`;
const SH: Record<string, string> = { communities: 'Communities', investors: 'Investors (other than shareholders)', shareholders: 'Shareholders', employees: 'Employees', workers: 'Workers', customers: 'Customers', value_chain: 'Value chain partners', regulator: 'Regulator', other: 'Other' };
const W_SRC: Record<string, string> = { surface: 'Surface water', ground: 'Groundwater', third_party: 'Third party water', seawater: 'Seawater / desalinated water', rain: 'Rain water', other: 'Others' };
const WASTE: Record<string, string> = { plastic: 'Plastic waste (A)', e_waste: 'E-waste (B)', bio_medical: 'Bio-medical waste (C)', c_and_d: 'Construction and demolition waste (D)', battery: 'Battery waste (E)', radioactive: 'Radioactive waste (F)', hazardous: 'Other hazardous waste (G)', non_hazardous: 'Other non-hazardous waste (H)' };
export type Cell = string | number | null; export type Val = string | Cell[][];

/** Intensity rows used by several Core attributes. */
const intens = (name: string, unit: string, i: any, prev: any, outUnit: string) => [
  [`${name} per rupee of turnover (${unit} per ₹ crore)`, i.per_crore, prev?.per_crore ?? null],
  [`${name} per rupee of turnover adjusted for PPP (${unit} per US$ million PPP)`, i.per_million_usd_ppp, prev?.per_million_usd_ppp ?? null],
  [`${name} in terms of physical output (${unit} per ${outUnit || 'unit'})`, i.per_output, prev?.per_output ?? null]];

/** Answers worked out from the data, by question id. m = this year, p = previous year (may be empty). */
export function brsrAuto(m: Metrics, p: Metrics | null, co: any, S: any, sites: any[]): Record<string, Val> {
  const fy = m.fy, pf = p?.fy ?? 'Previous year'; const H = ['', `FY ${fy}`, `FY ${pf}`];
  const addr = co?.address ? [co.address.line1, co.address.line2, co.address.city, co.address.pin].filter(Boolean).join(', ') : '';
  const kinds = (k: string[]) => sites.filter(s => s.active && k.includes(s.kind)).length;
  const hd = m.people.head; const tw = (k: 'employees' | 'workers') => [[k === 'employees' ? 'Employees' : 'Workers', 'Total', 'Male', 'Female', 'Other'],
    ['Permanent', hd[k].permanent, null, null, null], ['Other than permanent', hd[k].other_than_permanent, null, null, null], ['Total', hd[k].total, hd[k].male, hd[k].female, hd[k].other]];
  const g = m.gov; const fine = g.fines ? `${g.fines} (₹${n(g.fines_amount, 0)})` : 'Nil';
  const pol = (i: number) => m.policies.find((x: any) => x.principle === i);
  const v: Record<string, Val> = {
    a1: co?.cin || '', a2: co?.legal_name || co?.name || '', a4: addr, a6: co?.email || '', a7: co?.phone || '', a8: S.website || '', a9: fy, a10: S.listed ? (S.exchanges || 'Listed (exchanges not given)') : 'Not listed',
    a11: S.paid_up != null ? `₹${n(S.paid_up, 0)}` : '', a12: S.contact || '', a13: S.boundary === 'consolidated' ? 'Consolidated' : 'Standalone', a14: S.assurance_by || '', a15: S.assurance_type || '', a17: S.nic || '',
    a18: [['Location', 'Plants', 'Offices', 'Other'], ['National', kinds(['plant']), kinds(['office']), kinds(['warehouse', 'store', 'other'])]],
    a20a: [...tw('employees'), ...tw('workers')],
    a22: [['', 'Male', 'Female', 'Total'], ['Permanent employees', ...['male', 'female', 'total'].map(x => m.people.turnover.employees[x] == null ? '—' : pct(m.people.turnover.employees[x]))], ['Permanent workers', ...['male', 'female', 'total'].map(x => m.people.turnover.workers[x] == null ? '—' : pct(m.people.turnover.workers[x]))]],
    a24: `Turnover in the books: ₹${n(m.book.revenue, 0)}. CSR applies under section 135 when turnover is ₹1,000 crore or more, net worth ₹500 crore or more, or net profit ₹5 crore or more.`,
    a25: [['Stakeholder group', 'Filed in the year', 'Pending at year end'], ...Object.entries(SH).map(([k, nm]) => [nm, g.complaints[k]?.filed ?? 0, g.complaints[k]?.pending ?? 0])],
    b1: [['Principle', 'Policy', 'Board approved', 'Web link', 'Extends to value chain'], ...PRINCIPLES.map((t, i) => { const x = pol(i + 1); return [`P${i + 1} ${t}`, x?.has_policy ? 'Yes' : 'No', x?.board_ok ? 'Yes' : 'No', x?.web_link ?? '', x?.value_chain ? 'Yes' : 'No']; })],
    p1e2: [['', 'Count', 'Amount (₹)'], ['Fines and penalties in the year', g.fines, g.fines_amount]], p1e4: pol(1)?.has_policy ? `Yes${pol(1)?.web_link ? ', ' + pol(1)!.web_link : ''}` : 'No',
    p1e5: `${g.corruption} case(s) of bribery or corruption recorded`, p1e6: `${g.conflict} complaint(s) on conflict of interest`,
    p1e8: [H, ['Days of accounts payable', m.book.payable_days, p?.book.payable_days ?? null], ['Accounts payable at year end (₹)', m.book.payables, p?.book.payables ?? null], ['Cost of goods and services procured (₹)', m.book.procured, p?.book.procured ?? null]],
    p1e9: [H, ['Purchases from top 10 suppliers (% of total purchases)', m.book.top10_purchase_pct, p?.book.top10_purchase_pct ?? null], ['Sales to top 10 customers/dealers (% of total sales)', m.book.top10_sales_pct, p?.book.top10_sales_pct ?? null],
      ['Purchases from related parties (% of total purchases)', m.book.related_purchase_pct, p?.book.related_purchase_pct ?? null], ['Number of suppliers', m.book.suppliers, p?.book.suppliers ?? null], ['Number of customers', m.book.customers, p?.book.customers ?? null]],
    p3e2: [['Benefit', '% of employees and workers covered'], ['PF', m.people.pf_pct], ['ESI', m.people.esi_pct], ['Gratuity', m.people.total ? 100 : null]],
    p3e8: [['', 'Value'], ['Training hours in the year', m.people.training.hours], ['Training hours per person', m.people.training.per_person], ['Attendances', m.people.training.seats]],
    p3e11: [['Safety incident/number', `FY ${fy}`, `FY ${pf}`], ['Lost Time Injury Frequency Rate (per one million person-hours)', m.safety.ltifr, p?.safety.ltifr ?? null], ['Total recordable work-related injuries', m.safety.recordable, p?.safety.recordable ?? null],
      ['Number of fatalities', m.safety.fatalities, p?.safety.fatalities ?? null], ['High consequence work-related injury or ill-health (excluding fatalities)', m.safety.high_consequence, p?.safety.high_consequence ?? null], ['Person-hours worked' + (m.safety.hours_estimated ? ' (estimated)' : ''), m.safety.hours, p?.safety.hours ?? null]],
    p3e13: [['', 'Filed in the year', 'Pending at year end'], ['Employees', g.complaints.employees?.filed ?? 0, g.complaints.employees?.pending ?? 0], ['Workers', g.complaints.workers?.filed ?? 0, g.complaints.workers?.pending ?? 0]],
    p5e3: [['', 'Median yearly gross (₹)'], ['Male', m.people.wages.median_male], ['Female', m.people.wages.median_female]],
    p5e3b: [H, ['Gross wages paid to females as % of total wages', m.people.wages.female_pct, p?.people.wages.female_pct ?? null]],
    p5e6: `Employee and worker complaints recorded: ${(g.complaints.employees?.filed ?? 0) + (g.complaints.workers?.filed ?? 0)}. Split them by type in the Governance Register notes.`,
    p6e1: [H, ['From renewable sources (GJ)', m.energy.renewable_gj, p?.energy.renewable_gj ?? null], ['From non-renewable sources (GJ)', m.energy.non_renewable_gj, p?.energy.non_renewable_gj ?? null], ['Total energy consumed (GJ)', m.energy.gj, p?.energy.gj ?? null],
      ['Renewable share (%)', m.energy.renewable_pct, p?.energy.renewable_pct ?? null], ...intens('Energy', 'GJ', m.energy.intensity, p?.energy.intensity, m.settings.output_unit)],
    p6e3: [H, ...Object.entries(W_SRC).map(([k, nm]) => [nm + ' (kL)', m.water.bySource[k] ?? 0, p?.water.bySource[k] ?? null]), ['Total water withdrawal (kL)', m.water.withdrawal, p?.water.withdrawal ?? null],
      ['Total water consumption (kL)', m.water.consumption, p?.water.consumption ?? null], ...intens('Water', 'kL', m.water.intensity, p?.water.intensity, m.settings.output_unit)],
    p6e4: [['Destination and treatment', `FY ${fy} (kL)`], ...Object.entries(m.water.byDest).map(([k, x]) => { const [d, t] = k.split(':'); return [`${W_SRC[d] ?? d}: ${t === 'none' ? 'no treatment' : t + ' treatment'}`, x]; }), ['Total water discharged', m.water.discharge]],
    p6e7: [['Parameter', `FY ${fy} (tCO2e)`, `FY ${pf}`], ['Scope 1', m.ghg.scope1, p?.ghg.scope1 ?? null], ['Scope 2 (location-based)', m.ghg.scope2, p?.ghg.scope2 ?? null], ['Scope 1 + 2', m.ghg.scope12, p?.ghg.scope12 ?? null],
      ...intens('Scope 1 + 2', 'tCO2e', m.ghg.intensity, p?.ghg.intensity, m.settings.output_unit)],
    p6e9: [H, ...Object.entries(WASTE).map(([k, nm]) => [nm + ' (t)', m.waste.byCat[k] ?? 0, p?.waste.byCat[k] ?? null]), ['Total waste generated (t)', m.waste.total, p?.waste.total ?? null],
      ['Recycled (t)', m.waste.byRoute.recycled ?? 0, null], ['Re-used (t)', m.waste.byRoute.reused ?? 0, null], ['Other recovery (t)', m.waste.byRoute.recovered ?? 0, null],
      ['Incineration (t)', m.waste.byRoute.incinerated ?? 0, null], ['Landfilling (t)', m.waste.byRoute.landfilled ?? 0, null], ['Other disposal (t)', m.waste.byRoute.disposed ?? 0, null], ...intens('Waste', 't', m.waste.intensity, p?.waste.intensity, m.settings.output_unit)],
    p6l2: `Water withdrawn in areas of water stress: ${n(m.water.stressed_kl)} kL of ${n(m.water.withdrawal)} kL.`,
    p6l4: [['Category', 'tCO2e'], ...Object.entries(m.ghg.s3cats).map(([k, x]) => [SCOPE3_CATS[k] ?? k, x.t]), ['Total Scope 3', m.ghg.scope3]],
    p6l9: `Green credits recorded by the entity: ${n(g.green_credits)}. Partners' green credits: record them on the value chain screen.`,
    p7e2: `${g.fines} adverse order(s) recorded; add anti-competitive ones in notes.`,
    p8e4: [H, ['Directly sourced from MSMEs/small producers (% of purchases)', m.book.msme_pct, p?.book.msme_pct ?? null], ['Directly from within India (% of purchases)', m.book.india_pct, p?.book.india_pct ?? null]],
    p9e3: [['', 'Received in the year', 'Pending at year end'], ['Customer complaints (helpdesk)', g.helpdesk.complaints, g.helpdesk.open], ['Customer complaints (register)', g.complaints.customers?.filed ?? 0, g.complaints.customers?.pending ?? 0], ['Cyber security incidents', g.cyber, null]],
    p9e4: `${g.recalls} recall(s)`, p9e5: pol(9)?.has_policy ? `Yes${pol(9)?.web_link ? ', ' + pol(9)!.web_link : ''}` : 'No', p9e7: [['', 'Number'], ['Data breaches', g.data_breach]],
  };
  return v;
}

/** BRSR Core: the nine attributes with their KPIs, this year and last year, and where each number comes from. */
export function brsrCore(m: Metrics, p: Metrics | null, typed: Record<string, string>) {
  const ou = m.settings.output_unit || 'unit';
  const row = (kpi: string, now: Cell, before: Cell, from: string) => ({ kpi, now, before, from });
  const I = (nm: string, unit: string, a: any, b: any) => [row(`${nm} per ₹ crore of turnover (${unit})`, a.per_crore, b?.per_crore ?? null, 'Books revenue'),
    row(`${nm} per US$ million of turnover adjusted for PPP (${unit})`, a.per_million_usd_ppp, b?.per_million_usd_ppp ?? null, 'PPP rate in ESG Settings'), row(`${nm} per ${ou} of output (${unit})`, a.per_output, b?.per_output ?? null, 'Output in ESG Settings')];
  const num = (s?: string) => s == null || s === '' || isNaN(Number(s)) ? null : Number(s);
  return [
    { no: 1, name: 'Green-house gas (GHG) footprint', rows: [row('Scope 1 (tCO2e)', m.ghg.scope1, p?.ghg.scope1 ?? null, 'Activity data (EAC1)'), row('Scope 2 (tCO2e)', m.ghg.scope2, p?.ghg.scope2 ?? null, 'Activity data, CEA grid factor'), ...I('Scope 1 + 2', 'tCO2e', m.ghg.intensity, p?.ghg.intensity)] },
    { no: 2, name: 'Water footprint', rows: [row('Total water consumption (kL)', m.water.consumption, p?.water.consumption ?? null, 'Water (EWT1)'), ...I('Water consumption', 'kL', m.water.intensity, p?.water.intensity), row('Water discharged (kL)', m.water.discharge, p?.water.discharge ?? null, 'Water (EWT1)')] },
    { no: 3, name: 'Energy footprint', rows: [row('Total energy consumed (GJ)', m.energy.gj, p?.energy.gj ?? null, 'Activity data'), row('Energy from renewable sources (%)', m.energy.renewable_pct, p?.energy.renewable_pct ?? null, 'Activity data'), ...I('Energy', 'GJ', m.energy.intensity, p?.energy.intensity)] },
    { no: 4, name: 'Embracing circularity: waste management', rows: [row('Total waste generated (t)', m.waste.total, p?.waste.total ?? null, 'Waste (EWS1)'), ...I('Waste', 't', m.waste.intensity, p?.waste.intensity),
      row('Waste recovered: recycled, re-used, other (t)', m.waste.recovered, p?.waste.recovered ?? null, 'Waste (EWS1)'), row('Waste disposed: incineration, landfill, other (t)', m.waste.disposed, p?.waste.disposed ?? null, 'Waste (EWS1)')] },
    { no: 5, name: 'Enhancing employee wellbeing and safety', rows: [row('Spending on wellbeing measures (% of total revenue)', num(typed['brsr.p3e1c']), null, 'Typed in the BRSR report (P3 1c)'),
      row('Lost Time Injury Frequency Rate (per million person-hours)', m.safety.ltifr, p?.safety.ltifr ?? null, 'Safety incidents (ESO1)'), row('Fatalities', m.safety.fatalities, p?.safety.fatalities ?? null, 'Safety incidents'), row('High-consequence injuries', m.safety.high_consequence, p?.safety.high_consequence ?? null, 'Safety incidents')] },
    { no: 6, name: 'Enabling gender diversity in business', rows: [row('Gross wages paid to females (% of total wages)', m.people.wages.female_pct, p?.people.wages.female_pct ?? null, 'Payroll (posted runs)'), row('POSH complaints', num(typed['brsr.p5e7']), null, 'Typed in the BRSR report (P5 7)')] },
    { no: 7, name: 'Enabling inclusive development', rows: [row('Input material from MSMEs/small producers (% of purchases)', m.book.msme_pct, p?.book.msme_pct ?? null, 'Purchase bills, MSME flag on supplier'), row('Input material from within India (% of purchases)', m.book.india_pct, p?.book.india_pct ?? null, 'Purchase bills, supplier currency'),
      row('Wages paid in smaller towns (% of wage cost)', typed['brsr.p8e5'] || null, null, 'Typed in the BRSR report (P8 5)')] },
    { no: 8, name: 'Fairness in engaging with customers and suppliers', rows: [row('Data breaches involving customer information', m.gov.data_breach, p?.gov.data_breach ?? null, 'Governance register (EGV1)'), row('Days of accounts payable', m.book.payable_days, p?.book.payable_days ?? null, 'Books: creditors ÷ purchases and expenses × 365')] },
    { no: 9, name: 'Open-ness of business', rows: [row('Purchases from top 10 suppliers (% of total purchases)', m.book.top10_purchase_pct, p?.book.top10_purchase_pct ?? null, 'Purchase bills'), row('Sales to top 10 customers/dealers (% of total sales)', m.book.top10_sales_pct, p?.book.top10_sales_pct ?? null, 'Sales invoices'),
      row('Purchases from related parties (% of total purchases)', m.book.related_purchase_pct, p?.book.related_purchase_pct ?? null, 'Supplier onboarding related-party flag')] },
  ];
}
