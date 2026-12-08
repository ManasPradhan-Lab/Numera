// ESG-01..10 ESG and BRSR: rules (years, intensities, LTIFR, water and waste, value chain, payable days, targets, scorecard)
// and the flows: settings and sites, factors with Indian defaults, activity data with lock, import, pulls from purchase bills
// and the fleet fuel log, Scope 3 from mapped ledgers, water, waste, workforce from HR and payroll, safety, governance,
// value chain partners, BRSR and BRSR Core, scorecard, targets, dashboard, and the module switch.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { fyOf, fyMonths, prevFy, isFy, intensity, ltifr, estHours, waterTotals, wasteTotals, payableDays, topShare, valueChain, targetProgress, scorecard, supplierScore, MSME_QS, emissions } from '../server/src/esg/core.ts';
import { BRSR_QS } from '../server/src/esg/brsr.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const FY = '2026-27';
const fac = async (code: string) => (ok(await S.call('GET', '/api/esg/factors')) as any[]).find(f => f.code === code);

before(async () => {
  S = await signedIn('owner');
  const mk = async (name: string, g: string, extra: any = {}) => ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), state_code: '27', ...extra })).id;
  id.sup1 = await mk('Bharat Petroleum Depot', 'sc', { msme_type: 'small' }); id.sup2 = await mk('Shree Steel', 'sc'); id.cus = await mk('Patil Constructions', 'sd');
  id.freight = await mk('Freight Inward', 'de'); id.travel = await mk('Travelling Expenses', 'ie'); id.salary = await mk('Salaries', 'ie');
  id.diesel = ok(await S.call('POST', '/api/items', { name: 'HSD Diesel (barrel)', hsn: '2710', uqc: 'NOS', gst_rate: 18 })).id;
  id.steel = ok(await S.call('POST', '/api/items', { name: 'MS Plate', hsn: '7208', uqc: 'KGS', gst_rate: 18 })).id;
  id.sell = ok(await S.call('POST', '/api/items', { name: 'Fabrication Job Work', hsn: '998873', uqc: 'NOS', gst_rate: 18, is_service: true })).id;
});
after(async () => { await S.done(); });

test('esg01.rules: years, emissions, intensities, LTIFR, water and waste, payable days, concentration, value chain', () => {
  assert.equal(fyOf('2026-05-10'), '2026-27'); assert.equal(fyOf('2027-02'), '2026-27'); assert.equal(fyOf('2026-03'), '2025-26'); assert.equal(prevFy('2026-27'), '2025-26');
  assert.ok(isFy('2026-27')); assert.ok(!isFy('2026-28')); assert.deepEqual([fyMonths(FY)[0], fyMonths(FY)[11]], ['2026-04', '2027-03']);
  assert.deepEqual(emissions(1000, { kg_per_unit: 0.727, gj_per_unit: 0.0036 }), { kg: 727, gj: 3.6 });
  const i = intensity(100, 5e7, 20, 400); assert.equal(i.per_crore, 20); assert.equal(i.per_million_usd_ppp, 40); assert.equal(i.per_output, 0.25); assert.equal(intensity(1, 0, null, null).per_crore, null);
  assert.equal(ltifr(2, 1e6), 2); assert.equal(ltifr(1, 0), null); assert.equal(estHours(10), 24000);
  const w = waterTotals([{ kind: 'withdrawal', source: 'ground', treatment: 'none', kl: 100 }, { kind: 'withdrawal', source: 'third_party', treatment: 'none', kl: 50 }, { kind: 'discharge', source: 'third_party', treatment: 'secondary', kl: 30 }, { kind: 'recycled', source: 'other', treatment: 'none', kl: 10 }]);
  assert.deepEqual([w.withdrawal, w.discharge, w.consumption, w.recycled, w.bySource.ground, w.byDest['third_party:secondary']], [150, 30, 120, 10, 100, 30]);
  const x = wasteTotals([{ category: 'plastic', route: 'recycled', tonnes: 2 }, { category: 'hazardous', route: 'incinerated', tonnes: 1 }, { category: 'non_hazardous', route: 'landfilled', tonnes: 1 }]);
  assert.deepEqual([x.total, x.recovered, x.disposed, x.recovered_pct], [4, 2, 2, 50]);
  assert.equal(payableDays(100, 365), 100); assert.equal(payableDays(1, 0), null);
  assert.equal(topShare([50, 30, 20], 2), 80); assert.equal(topShare([]), null);
  const vc = valueChain([{ amount: 60 }, { amount: 25 }, { amount: 10 }, { amount: 1 }, { amount: 4 }]); assert.deepEqual(vc.map(v => v.share), [60, 25]);   // 75% covered after two
  assert.deepEqual(valueChain([{ amount: 50 }, { amount: 1 }, { amount: 49 }]).map(v => v.share), [50, 49]);
});

test('esg09.rules: targets, MSME scorecard and supplier score', () => {
  assert.deepEqual(targetProgress('scope12', 100, 95, 10), { goal: 90, done_pct: 50, status: 'on_track' }); assert.equal(targetProgress('scope12', 100, 89, 10).status, 'met');
  assert.equal(targetProgress('scope12', 100, 99, 10).status, 'behind'); assert.equal(targetProgress('women_pct', 10, 15, 20).status, 'on_track'); assert.equal(targetProgress('water', null, 1, 5).status, 'no_data');
  const all = Object.fromEntries(MSME_QS.map(q => [q.id, 'yes'])); assert.deepEqual([scorecard(all).overall, scorecard(all).grade, scorecard(all).gaps.length], [100, 'A', 0]);
  const none = scorecard({}); assert.equal(none.overall, 0); assert.equal(none.grade, 'D'); assert.equal(none.gaps.length, MSME_QS.length); assert.ok(none.gaps[0].gain >= none.gaps.at(-1)!.gain);
  const e = scorecard(Object.fromEntries(MSME_QS.filter(q => q.pillar === 'E').map(q => [q.id, 'yes']))); assert.equal(e.pillars.E, 100); assert.equal(e.overall, 40);
  assert.equal(supplierScore({}), null); assert.equal(supplierScore({ measure_ghg: 'yes', pcb: 'yes', target: 'partly' }), 35);
  assert.equal(new Set(BRSR_QS.map(q => q.id)).size, BRSR_QS.length, 'BRSR question ids are unique');
  assert.deepEqual([...new Set(BRSR_QS.filter(q => q.core).map(q => q.core))].sort(), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('esg01.setup: Indian factors on first use, settings, sites from branches, factor checks', async () => {
  const fs = ok(await S.call('GET', '/api/esg/factors')); const grid = fs.find((f: any) => f.code === 'GRID'); assert.equal(grid.kg_per_unit, 0.727); assert.equal(grid.scope, 2); assert.ok(fs.length >= 20);
  await bad(S.call('PUT', '/api/esg/settings', { ppp_rate: -1 }), /PPP/);
  await bad(S.call('PUT', '/api/esg/settings', { revenue: { '2026-28': 5 } }), /not like 2026-27/);
  ok(await S.call('PUT', '/api/esg/settings', { ppp_rate: 20, output_unit: 'tonne', output: { [FY]: 400 }, commute_km: 5, working_days: 300, worker_departments: 'Shop Floor', listed: true, exchanges: 'NSE', website: 'https://example.in' }));
  const st = ok(await S.call('GET', '/api/esg/settings')); assert.equal(st.settings.ppp_rate, 20); assert.deepEqual(st.settings.worker_departments, ['Shop Floor']); assert.equal(st.settings.output[FY], 400);
  const r = ok(await S.call('POST', '/api/esg/sites/from-branches', {})); assert.ok(r.added >= 1); assert.equal(ok(await S.call('POST', '/api/esg/sites/from-branches', {})).added, 0);
  id.site = ok(await S.call('POST', '/api/esg/sites', { name: 'Chakan Plant', kind: 'plant', state_code: '27' })).id;
  await bad(S.call('POST', '/api/esg/sites', { name: 'Chakan Plant' }), /already a site/, 409);
  await bad(S.call('POST', '/api/esg/factors', { code: 'X', name: 'x', category: 'fuel', scope: 1, unit: 'kg', kg_per_unit: 1 }), /Code/);
  await bad(S.call('POST', '/api/esg/factors', { code: 'DSL', name: 'Dup', category: 'fuel', scope: 1, unit: 'litre', kg_per_unit: 1 }), /already used/, 409);
  id.bio = ok(await S.call('POST', '/api/esg/factors', { code: 'RICEHUSK', name: 'Rice husk', category: 'fuel', scope: 1, unit: 'kg', kg_per_unit: 0, gj_per_unit: 0.0137, renewable: true, source: 'Supplier GCV test' })).id;
});

test('esg02.activity: entries with emissions and energy, evidence, approve, CSV import all-or-nothing, year lock', async () => {
  const grid = await fac('GRID'), dsl = await fac('DSL');
  await bad(S.call('POST', '/api/esg/activity', { period: '2026-13', factor_id: grid.id, quantity: 1 }), /month/);
  await bad(S.call('POST', '/api/esg/activity', { period: '2026-04', factor_id: grid.id, quantity: '' }), /quantity/);
  const png = 'data:image/png;base64,' + Buffer.from('fake-png').toString('base64');
  const a = ok(await S.call('POST', '/api/esg/activity', { period: '2026-04', site_id: id.site, factor_id: grid.id, quantity: 10000, amount: 85000, evidence: png, evidence_name: 'msedcl.png' }));
  assert.equal(a.kg, 7270); assert.equal(a.gj, 36); id.act = a.id;
  const ev = await S.call('GET', `/api/esg/activity/${a.id}/evidence`); assert.equal(ev.status, 200); assert.equal(ev.headers['content-type'], 'image/png');
  ok(await S.call('POST', '/api/esg/activity', { period: '2026-05', site_id: id.site, factor_id: dsl.id, quantity: 500 }));
  ok(await S.call('POST', '/api/esg/activity', { period: '2026-05', factor_id: id.bio, quantity: 1000 }));
  await bad(S.call('POST', '/api/esg/activity/import', { rows: [{ period: '2026-06', code: 'GRID', quantity: '9000' }, { period: '2026-06', code: 'NOPE', quantity: '1' }] }), /no factor with code "NOPE"/);
  assert.equal((ok(await S.call('GET', '/api/esg/activity?period=2026-06')) as any[]).length, 0, 'nothing saved when a row is wrong');
  const im = ok(await S.call('POST', '/api/esg/activity/import', { rows: [{ period: '2026-06', site: 'chakan plant', code: 'grid', quantity: '9,000' }, { month: '2026-07', code: 'GRID', qty: '8000', amount: '70000' }] })); assert.equal(im.imported, 2);
  const list = ok(await S.call('GET', `/api/esg/activity?fy=${FY}`)); assert.equal(list.length, 5); assert.ok(list.every((r: any) => r.status === 'draft'));
  // Lock refuses with drafts unless approve_all; then nothing in the year can change; owner unlocks.
  ok(await S.call('POST', '/api/esg/activity', { period: '2025-12', factor_id: grid.id, quantity: 100 }));
  await bad(S.call('POST', '/api/esg/lock', { fy: '2025-26' }), /not approved/, 409);
  ok(await S.call('POST', '/api/esg/lock', { fy: '2025-26', approve_all: true }));
  await bad(S.call('POST', '/api/esg/activity', { period: '2026-01', factor_id: grid.id, quantity: 1 }), /locked/, 409);
  ok(await S.call('POST', '/api/esg/lock', { fy: '2025-26', unlock: true }));
  ok(await S.call('POST', '/api/esg/activity', { period: '2026-01', factor_id: grid.id, quantity: 1 }));
  const ap = ok(await S.call('POST', '/api/esg/approve', { what: 'activity', ids: [id.act] })); assert.equal(ap.approved, 1);
  ok(await S.call('PUT', '/api/esg/activity/' + id.act, { period: '2026-04', site_id: id.site, factor_id: grid.id, quantity: 11000 }));
  const one = (ok(await S.call('GET', '/api/esg/activity?period=2026-04')) as any[])[0]; assert.equal(one.kg, 7997); assert.equal(one.status, 'draft', 'a change needs approving again');
  // A changed factor works entries out again when asked.
  const r = ok(await S.call('PUT', '/api/esg/factors/' + grid.id, { ...grid, kg_per_unit: 0.71, recalc: true })); assert.ok(r.recalc >= 4);
  assert.equal((ok(await S.call('GET', '/api/esg/activity?period=2026-04')) as any[])[0].kg, 7810);
});

test('esg02.pulls: fuel bought on purchase bills (mapped item) and the fleet fuel log, never twice', async () => {
  const dsl = await fac('DSL');
  ok(await S.call('PUT', '/api/esg/maps/item', { item_id: id.diesel, factor_id: dsl.id, per_unit: 200 }));   // one barrel = 200 litres
  await bad(S.call('PUT', '/api/esg/maps/item', { item_id: id.steel, factor_id: (await fac('S3GOODS')).id }), /Scope 3 spend is mapped by ledger/);
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-08-05', ref_no: 'BP-1', party_id: id.sup1, lines: [{ item_id: id.diesel, qty: 2, rate: 18000 }] }));
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-08-07', ref_no: 'SS-1', party_id: id.sup2, lines: [{ item_id: id.steel, qty: 1000, rate: 60 }] }));
  const p1 = ok(await S.call('POST', '/api/esg/pull/books', { fy: FY })); assert.equal(p1.added, 1);
  assert.equal(ok(await S.call('POST', '/api/esg/pull/books', { fy: FY })).added, 0, 'second pull adds nothing');
  const aug = (ok(await S.call('GET', '/api/esg/activity?period=2026-08')) as any[]).find(r => r.source === 'books'); assert.equal(aug.quantity, 400); assert.equal(aug.kg, 1072); assert.equal(aug.amount, 36000);
  // Fleet
  const v = ok(await S.call('POST', '/api/fleet/vehicles', { reg_no: 'MH12AB1234', kind: 'truck', fuel: 'diesel', tank_litres: 200, odometer: 1000, odometer_on: '2026-08-01' })).id;
  ok(await S.call('POST', '/api/fleet/fuel', { vehicle_id: v, date: '2026-08-10', odometer: 1200, litres: 100, rate: 90, full_tank: true, pay_mode: 'card' }));
  const p2 = ok(await S.call('POST', '/api/esg/pull/fleet', { fy: FY })); assert.equal(p2.added, 1); assert.equal(ok(await S.call('POST', '/api/esg/pull/fleet', { fy: FY })).added, 0);
  const m = ok(await S.call('GET', `/api/esg/metrics?fy=${FY}`)); assert.ok(m.ghg.byFactor.some((f: any) => f.code === 'MDSL' && f.qty === 100));
});

test('esg03.scope3: suggested ledger maps, spend from the books, commuting, inventory', async () => {
  const s = ok(await S.call('POST', '/api/esg/maps/suggest', {})); assert.ok(s.added >= 3);
  const maps = ok(await S.call('GET', '/api/esg/maps')); const cat = (n: string) => maps.spend.find((x: any) => x.ledger === n)?.category;
  assert.equal(cat('Freight Inward'), 'c4'); assert.equal(cat('Travelling Expenses'), 'c6'); assert.equal(cat('Salaries'), 'excluded');
  await bad(S.call('PUT', '/api/esg/maps/spend', { ledger_id: id.travel, category: 'c6', factor_id: (await fac('GRID')).id }), /per rupee/);
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-09-01', lines: [{ ledger_id: await S.ledger('cash'), cr: 10000 }, { ledger_id: id.freight, dr: 10000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-09-02', lines: [{ ledger_id: await S.ledger('cash'), cr: 5000 }, { ledger_id: id.travel, dr: 5000 }] }));
  ok(await S.call('POST', '/api/esg/activity', { period: '2026-09', factor_id: (await fac('S3AIR')).id, quantity: 2000 }));   // 2,000 passenger-km flown
  const m = ok(await S.call('GET', `/api/esg/metrics?fy=${FY}`));
  assert.equal(m.ghg.s3cats.c4.amount, 10000); assert.equal(m.ghg.s3cats.c4.t, 0.06); assert.equal(m.ghg.s3cats.c6.amount, 5000); assert.equal(m.ghg.s3cats.c6.t, 0.33);   // 0.03 spend + 0.3 flights
  assert.ok(m.ghg.scope3 >= 0.39); assert.ok(m.ghg.scope1 > 0 && m.ghg.scope2 > 0); assert.equal(m.ghg.monthsWithData >= 5, true);
  assert.equal(m.energy.renewable_gj, 13.7); assert.ok(m.energy.renewable_pct! > 0);
});

test('esg04.water and waste: checks, totals, handler for hazardous waste', async () => {
  await bad(S.call('POST', '/api/esg/water', { period: '2026-04', kind: 'withdrawal', source: 'ground', kl: -1 }), /kilolitres/);
  ok(await S.call('POST', '/api/esg/water', { period: '2026-04', site_id: id.site, kind: 'withdrawal', source: 'ground', kl: 500, stressed: true }));
  ok(await S.call('POST', '/api/esg/water', { period: '2026-04', kind: 'withdrawal', source: 'third_party', kl: 300 }));
  ok(await S.call('POST', '/api/esg/water', { period: '2026-04', kind: 'discharge', source: 'third_party', treatment: 'secondary', kl: 200 }));
  await bad(S.call('POST', '/api/esg/waste', { period: '2026-04', category: 'e_waste', route: 'recycled', tonnes: 0.2 }), /authorised handler/);
  ok(await S.call('POST', '/api/esg/waste', { period: '2026-04', category: 'e_waste', route: 'recycled', tonnes: 0.2, handler: 'E-Parisaraa (KSPCB)' }));
  ok(await S.call('POST', '/api/esg/waste', { period: '2026-05', category: 'non_hazardous', route: 'landfilled', tonnes: 0.8 }));
  const m = ok(await S.call('GET', `/api/esg/metrics?fy=${FY}`));
  assert.deepEqual([m.water.withdrawal, m.water.discharge, m.water.consumption, m.water.stressed_kl], [800, 200, 600, 500]);
  assert.deepEqual([m.waste.total, m.waste.recovered_pct], [1, 20]); assert.equal(m.water.intensity.per_output, 1.5);
});

test('esg05.people: workforce from HR, turnover, wages by gender from payroll, safety and LTIFR', async () => {
  const e = async (name: string, gender: string, department: string, extra: any = {}) => ok(await S.call('POST', '/api/hr/employees', { name, gender, doj: '2025-01-01', department, ...extra })).id;
  const a = await e('Asha Patil', 'female', 'Accounts'), b = await e('Ravi Kumar', 'male', 'Shop Floor'), c = await e('Sunil Jadhav', 'male', 'Shop Floor'), d = await e('Meena Das', 'female', 'Shop Floor', { fixed_term: true });
  await S.db.query(`update employee set dol = '2026-10-31' where id = $1`, [c]);
  const run = (await S.db.query(`insert into payroll_run (company_id, month, status) values ($1,'2026-06','posted') returning id`, [S.company])).rows[0].id;
  for (const [emp, g] of [[a, 40000], [b, 30000], [c, 20000], [d, 10000]] as const) await S.db.query(`insert into payslip (run_id, company_id, employee_id, month_days, paid_days, lines, gross, deductions, net) values ($1,$2,$3,30,30,'[]',$4,0,$4)`, [run, S.company, emp, g]);
  await bad(S.call('POST', '/api/esg/safety', { date: '2026-07-01', kind: 'lti', what: 'Hand caught in press' }), /days lost/);
  ok(await S.call('POST', '/api/esg/safety', { date: '2026-07-01', kind: 'lti', person: 'worker', days_lost: 3, what: 'Hand caught in press', employee_id: b }));
  const nm = ok(await S.call('POST', '/api/esg/safety', { date: '2026-07-05', kind: 'near_miss', what: 'Oil spill near forklift path' })); assert.equal(nm.number, 'SI/0002');
  ok(await S.call('PUT', '/api/esg/settings', { ...(ok(await S.call('GET', '/api/esg/settings')).settings), hours: { [FY]: 500000 } }));
  const m = ok(await S.call('GET', `/api/esg/metrics?fy=${FY}`));
  assert.deepEqual([m.people.head.employees.total, m.people.head.workers.total, m.people.head.workers.other_than_permanent, m.people.total, m.people.women_pct], [1, 2, 1, 3, 66.67]);
  assert.equal(m.people.leavers.workers.total, 1); assert.equal(m.people.turnover.workers.total, 40);   // 1 left ÷ average of 3 and 2
  assert.equal(m.people.wages.female_pct, 50); assert.equal(m.people.wages.median_male, 25000);
  assert.equal(m.safety.lti, 1); assert.equal(m.safety.near_miss, 1); assert.equal(m.safety.ltifr, 2); assert.equal(m.safety.hours_estimated, false);
  assert.ok(m.ghg.s3cats.c7?.t > 0, 'commuting estimated from headcount and distance');
});

test('esg06.governance: register checks, complaints by stakeholder, policies, book figures', async () => {
  await bad(S.call('POST', '/api/esg/gov', { kind: 'complaint', date: '2026-06-01', title: 'x' }), /who complained/);
  await bad(S.call('POST', '/api/esg/gov', { kind: 'fine', date: '2026-06-01', title: 'PCB' }), /amount/);
  ok(await S.call('POST', '/api/esg/gov', { kind: 'complaint', stakeholder: 'communities', date: '2026-06-01', title: 'Dust from yard' }));
  ok(await S.call('POST', '/api/esg/gov', { kind: 'complaint', stakeholder: 'customers', date: '2026-06-02', title: 'Late delivery', status: 'resolved' }));
  ok(await S.call('POST', '/api/esg/gov', { kind: 'fine', date: '2026-06-03', title: 'Late consent renewal', amount: 25000, authority: 'MPCB' }));
  ok(await S.call('POST', '/api/esg/gov', { kind: 'green_credit', date: '2026-06-04', title: 'Tree plantation credits', amount: 12 }));
  await bad(S.call('PUT', '/api/esg/policies/10', { has_policy: true }), /1 to 9/);
  await bad(S.call('PUT', '/api/esg/policies/1', { has_policy: true, web_link: 'example.in' }), /https/);
  for (const p of [1, 3, 6, 9]) ok(await S.call('PUT', '/api/esg/policies/' + p, { has_policy: true, board_ok: true, web_link: 'https://example.in/p' + p }));
  ok(await S.call('PUT', '/api/esg/policies/2', { has_policy: false, board_ok: true }));
  const pol = ok(await S.call('GET', '/api/esg/policies')); assert.equal(pol.filter((p: any) => p.has_policy).length, 4); assert.equal(pol[1].board_ok, false, 'no board approval without a policy');
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-10', party_id: id.cus, lines: [{ item_id: id.sell, qty: 10, rate: 50000 }] }));
  const m = ok(await S.call('GET', `/api/esg/metrics?fy=${FY}`));
  assert.deepEqual(m.gov.complaints.communities, { filed: 1, pending: 1 }); assert.deepEqual(m.gov.complaints.customers, { filed: 1, pending: 0 });
  assert.equal(m.gov.fines, 1); assert.equal(m.gov.fines_amount, 25000); assert.equal(m.gov.green_credits, 12);
  assert.equal(m.book.revenue, 500000); assert.ok(m.book.payables > 0); assert.ok(m.book.payable_days! > 0); assert.equal(m.book.top10_purchase_pct, 100);
  assert.equal(m.book.msme_pct, Math.round(42480 * 10000 / (42480 + 70800)) / 100);   // bills with 18% GST: 36,000 diesel from the MSME, 60,000 steel
  assert.equal(m.ghg.intensity.per_crore, Math.round(m.ghg.scope12 / 0.05 * 10000) / 10000);
});

test('esg07.value chain: partners from the books and supplier questionnaire', async () => {
  const d = ok(await S.call('GET', `/api/esg/partners?fy=${FY}`)); assert.equal(d.suppliers.length, 2); assert.equal(d.suppliers[0].name, 'Shree Steel'); assert.equal(d.customers.length, 1);
  await bad(S.call('PUT', '/api/esg/partners/' + id.sup2, { fy: '26-27' }), /year/);
  const r = ok(await S.call('PUT', '/api/esg/partners/' + id.sup2, { fy: FY, side: 'supplier', answers: { measure_ghg: 'yes', pcb: 'yes', target: 'partly', junk: 'yes' } })); assert.equal(r.score, 35);
  const d2 = ok(await S.call('GET', `/api/esg/partners?fy=${FY}`)); assert.equal(d2.suppliers[0].score, 35); assert.equal(d2.suppliers[0].answers.junk, undefined);
});

test('esg08.brsr: questions answered from data, typed answers, BRSR Core with nine attributes', async () => {
  const b = ok(await S.call('GET', `/api/esg/brsr?fy=${FY}`)); const q = (x: string) => b.questions.find((y: any) => y.id === x);
  assert.equal(b.total, BRSR_QS.length); assert.equal(q('a9').auto, FY); assert.equal(q('a10').auto, 'NSE');
  assert.ok(Array.isArray(q('p6e7').auto) && q('p6e7').auto[1][1] > 0, 'Scope 1 in the table'); assert.equal(q('p6e7').done, true);
  assert.equal(q('b1').auto[1][1], 'Yes'); assert.equal(q('p3e1c').done, false);
  await bad(S.call('PUT', '/api/esg/answers', { fy: FY, qid: 'brsr.p3e1c', value: 'lots' }), /number/);
  await bad(S.call('PUT', '/api/esg/answers', { fy: FY, qid: 'brsr.p3e3', value: 'maybe' }), /Yes or No/);
  await bad(S.call('PUT', '/api/esg/answers', { fy: FY, qid: 'brsr.nope', value: 'x' }), /No question/);
  ok(await S.call('PUT', '/api/esg/answers', { fy: FY, qid: 'brsr.p3e1c', value: '0.8' })); ok(await S.call('PUT', '/api/esg/answers', { fy: FY, qid: 'brsr.p5e7', value: '0' }));
  const b2 = ok(await S.call('GET', `/api/esg/brsr?fy=${FY}`)); assert.equal(b2.done, b.done + 2);
  const c = ok(await S.call('GET', `/api/esg/brsr-core?fy=${FY}`)); assert.equal(c.attributes.length, 9);
  const kpi = (n: number, k: RegExp) => c.attributes[n - 1].rows.find((r: any) => k.test(r.kpi));
  assert.equal(kpi(5, /wellbeing/).now, 0.8); assert.equal(kpi(6, /females/).now, 50); assert.ok(kpi(1, /PPP/).now > 0); assert.ok(kpi(8, /accounts payable/).now > 0); assert.equal(kpi(2, /consumption \(kL\)/).now, 600);
});

test('esg09.scorecard: answers from data, typed answers win, gaps', async () => {
  const s = ok(await S.call('GET', `/api/esg/scorecard?fy=${FY}`)); const q = (x: string) => s.questions.find((y: any) => y.id === x);
  assert.equal(q('e_renew').auto, 'yes'); assert.equal(q('e_water').auto, 'yes'); assert.equal(q('g_fines').auto, 'no'); assert.equal(q('g_policies').auto, 'partly'); assert.equal(q('s_safety').auto, 'no'); assert.equal(q('e_consent').auto, null);
  await bad(S.call('PUT', '/api/esg/answers', { fy: FY, qid: 'msme.e_consent', value: 'sure' }), /yes, partly or no/);
  ok(await S.call('PUT', '/api/esg/answers', { fy: FY, qid: 'msme.e_consent', value: 'yes' })); ok(await S.call('PUT', '/api/esg/answers', { fy: FY, qid: 'msme.g_fines', value: 'partly' }));
  const s2 = ok(await S.call('GET', `/api/esg/scorecard?fy=${FY}`)); assert.equal(s2.questions.find((y: any) => y.id === 'g_fines').answer, 'partly'); assert.ok(s2.overall > s.overall); assert.ok(['A', 'B', 'C', 'D'].includes(s2.grade));
  assert.ok(!s2.gaps.some((g: any) => g.id === 'e_consent'));
});

test('esg10.targets and dashboard; module switched off: ESG routes 403', async () => {
  await bad(S.call('POST', '/api/esg/targets', { metric: 'scope12', base_fy: FY, target_fy: '2025-26', target_value: 10 }), /after the base year/);
  await bad(S.call('POST', '/api/esg/targets', { metric: 'scope12', base_fy: FY, target_fy: '2029-30', target_value: 150 }), /1 to 100/);
  ok(await S.call('POST', '/api/esg/targets', { metric: 'scope12', base_fy: FY, target_fy: '2029-30', target_value: 10 }));
  ok(await S.call('POST', '/api/esg/targets', { metric: 'women_pct', base_fy: '2025-26', target_fy: '2029-30', target_value: 70 }));
  await bad(S.call('POST', '/api/esg/targets', { metric: 'scope12', base_fy: '2025-26', target_fy: '2029-30', target_value: 5 }), /already a target/, 409);
  const t = ok(await S.call('GET', `/api/esg/targets?fy=${FY}`)); const s12 = t.targets.find((x: any) => x.metric === 'scope12'); assert.equal(s12.status, 'behind'); assert.equal(s12.done_pct, 0);
  const w = t.targets.find((x: any) => x.metric === 'women_pct'); assert.ok(w.now > 60);
  const d = ok(await S.call('GET', `/api/esg/dashboard?fy=${FY}`)); assert.ok(d.tiles.scope12 > 0); assert.equal(d.byMonth.length, 12); assert.ok(d.brsr.done > 0); assert.ok(d.score.overall > 0);
  assert.ok(d.missing.length >= 1, 'months with no data are listed');
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'esg',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
  try { assert.equal((await S.call('GET', '/api/esg/dashboard')).status, 403); assert.equal((await S.call('GET', '/api/ledgers')).status, 200); }
  finally { await S.db.query(`delete from company_module where company_id = $1 and module_key = 'esg'`, [S.company]); forget(); }
});
