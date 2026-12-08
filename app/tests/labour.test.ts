// LBR-01..10 labour law compliance: rules of the labour codes, establishments and applicability, employee labour details,
// minimum wages and the pay check, registers from HR and payroll, contract labour, bonus, gratuity, maternity, accidents,
// inspections, the dues calendar with filings, labour code checks and the dashboard.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { LAW, applicability, wagesTest, bonusFor, bonusDue, maternity, leaveEarned, workingDaysAfter, contractMonth, minWageOn, isFy, fyOf } from '../server/src/labour/core.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const oct = (d: number) => `2026-10-${String(d).padStart(2, '0')}`;

before(async () => {
  S = await signedIn('owner');
  const emp = async (name: string, gender: string, doj: string, pf_on = false) => ok(await S.call('POST', '/api/hr/employees', { name, gender, doj, pf_on, esi_on: false })).id;
  id.asha = await emp('Asha Rao', 'female', '2025-04-01'); id.ravi = await emp('Ravi Kumar', 'male', '2026-04-01', true); id.meena = await emp('Meena Iyer', 'female', '2020-01-01');
  ok(await S.call('PUT', `/api/payroll/structure/${id.asha}`, { from_date: '2025-04-01', lines: [{ code: 'BASIC', value: 9000 }, { code: 'SPL', value: 12000 }, { code: 'OT', value: 2 }] }));
  ok(await S.call('PUT', `/api/payroll/structure/${id.ravi}`, { from_date: '2026-04-01', lines: [{ code: 'BASIC', value: 12000 }, { code: 'HRA', value: 40 }] }));
  ok(await S.call('PUT', `/api/payroll/structure/${id.meena}`, { from_date: '2020-01-01', lines: [{ code: 'BASIC', value: 30000 }] }));
  const marks: any[] = [];
  for (let d = 1; d <= 31; d++) if (new Date(oct(d)).getUTCDay() !== 0) for (const e of [id.asha, id.ravi, id.meena]) marks.push({ employee_id: e, date: oct(d), status: 'P', ot_hours: e === id.asha && d <= 20 ? 8 : 0 });
  ok(await S.call('POST', '/api/hr/attendance/bulk', { marks }));
  const run = ok(await S.call('POST', '/api/payroll/runs', { month: '2026-10' })); ok(await S.call('POST', `/api/payroll/runs/${run.id}/post`, {}));
  ok(await S.call('POST', `/api/payroll/runs/${run.id}/pay`, { bank_ledger_id: await S.ledger('cash'), date: '2026-11-10' }));   // after the 7th: late
});
after(async () => { await S.done(); });

test('lbr01.rules: applicability, wages test, bonus, maternity, leave, working days, contractor month, minimum wage', () => {
  const d = (x: any) => Object.fromEntries(applicability({ employees: 0, workers: 0, women: 0, contract: 0, maxContract: 0, factory: false, industrial: false, ...x }).map(y => [y.key, y.applies]));
  assert.deepEqual([d({ employees: 9 }).esi, d({ employees: 10 }).esi, d({ employees: 19 }).bonus, d({ employees: 15, contract: 5 }).bonus], [false, true, false, true]);
  assert.equal(d({ employees: 60 }).creche, true); assert.equal(d({ employees: 99, contract: 1 }).canteen, true);
  assert.equal(d({ workers: 400, industrial: false }).standing, false); assert.equal(d({ workers: 300, industrial: true }).standing, true); assert.equal(d({ maxContract: 49 }).clra_lic, false); assert.equal(d({ maxContract: 50 }).clra_lic, true);
  const w = wagesTest([{ code: 'BASIC', kind: 'earning', full: 9000 }, { code: 'SPL', kind: 'earning', full: 12000 }, { code: 'OT', kind: 'earning', full: 5000 }, { code: 'PF', kind: 'deduction', full: 1080 }]);
  assert.deepEqual([w.total, w.core, w.add_back, w.wages], [21000, 9000, 1500, 10500]); assert.equal(wagesTest([{ code: 'BASIC', kind: 'earning', full: 10000 }, { code: 'HRA', kind: 'earning', full: 5000 }]).add_back, 0);
  const full = { rate: 15000, earned: 15000, days: 30, share: 1 };
  assert.deepEqual(bonusFor(Array(12).fill(full), 8.33), { days: 360, bonus_wages: 84000, eligible: true, amount: 6997 });
  assert.equal(bonusFor([{ ...full, minWage: 12000 }], 10).bonus_wages, 12000); assert.equal(bonusFor([{ rate: 25000, earned: 25000, days: 30, share: 1 }], 10).eligible, false);
  assert.equal(bonusFor([{ rate: 15000, earned: 10000, days: 20, share: 2 / 3 }], 10).eligible, false);   // under 30 days
  assert.equal(bonusDue('2025-26'), '2026-11-30'); assert.ok(isFy('2026-27')); assert.ok(!isFy('2026-28')); assert.equal(fyOf('2027-03-31'), '2026-27');
  assert.deepEqual([maternity('delivery', 0), maternity('delivery', 2), maternity('adoption', 0), maternity('miscarriage', 1), maternity('tubectomy', 3)], [26, 12, 12, 6, 2]);
  assert.deepEqual([leaveEarned(179), leaveEarned(180), leaveEarned(250)], [0, 9, 12]);
  assert.equal(workingDaysAfter('2026-12-04', 2), '2026-12-07'); assert.equal(workingDaysAfter('2026-12-04', 2, new Set(['2026-12-05'])), '2026-12-08');   // Sat 5th is a holiday, Sun skipped
  const cm = contractMonth({ month: '2026-10', wages_due: 100000, wages_paid: 60000, paid_on: '2026-11-09', pf_ref: null, esi_ref: 'E1', principal_paid: 0 }, '2026-11-20');
  assert.deepEqual([cm.due, cm.short, cm.late, cm.overdue, cm.issues.length], ['2026-11-07', 40000, true, true, 3]);
  assert.equal(contractMonth({ month: '2026-10', wages_due: 100, wages_paid: 100, paid_on: '2026-11-05', pf_ref: 'P', esi_ref: 'E', principal_paid: 0 }, '2026-11-20').ok, true);
  const rows = [{ state_code: '27', zone: 'A', skill: 'unskilled', from_date: '2026-04-01', basic: 12000, vda: 3000 }, { state_code: '27', zone: 'A', skill: 'unskilled', from_date: '2026-10-01', basic: 13000, vda: 3000 }];
  assert.equal(minWageOn(rows, '27', 'A', 'unskilled', '2026-09-30')!.total, 15000); assert.equal(minWageOn(rows, '27', 'A', 'unskilled', '2026-10-31')!.total, 16000); assert.equal(minWageOn(rows, '27', 'B', 'unskilled', '2026-10-31'), null);
  assert.equal(LAW.wagePayDay, 7);
});

test('lbr01.setup: settings, establishments from branches, applicability by headcount', async () => {
  await bad(S.call('PUT', '/api/labour/settings', { bonus_pct: 25 }), /Bonus/);
  const st = ok(await S.call('PUT', '/api/labour/settings', { bonus_pct: 10, ot_cap_quarter: 100, grievance_committee: true })); assert.equal(st.settings.bonus_pct, 10); assert.equal(st.settings.medical_bonus, LAW.medicalBonus);
  await bad(S.call('POST', '/api/labour/establishments', { name: 'Bhosari Plant' }), /state/);
  id.plant = ok(await S.call('POST', '/api/labour/establishments', { name: 'Bhosari Plant', kind: 'factory', state_code: '27', zone: 'A', osh_reg_no: 'OSH/27/1', factory_licence: 'FL-1', factory_valid_to: '2027-12-31' })).id;
  await bad(S.call('POST', '/api/labour/establishments', { name: 'Bhosari Plant', state_code: '27' }), /already/, 409);
  await bad(S.call('PUT', '/api/labour/establishments/' + id.plant, { name: 'Bhosari Plant', state_code: '27', se_valid_to: '31-12-2027' }), /date/);
  const fb = ok(await S.call('POST', '/api/labour/establishments/from-branches', {})); assert.ok(fb.added >= 1); assert.equal(ok(await S.call('POST', '/api/labour/establishments/from-branches', {})).added, 0);
  const es = ok(await S.call('GET', '/api/labour/establishments')); assert.ok(es.find((e: any) => e.name === 'Bhosari Plant').industrial);
  const a = ok(await S.call('GET', '/api/labour/applicability')); assert.equal(a.company.employees, 3); assert.equal(a.company.women, 2);
  const duty = (k: string) => a.company.duties.find((x: any) => x.key === k); assert.equal(duty('wages').applies, true); assert.equal(duty('esi').applies, false); assert.equal(duty('night').applies, true);
});

test('lbr02.people: labour details, night-shift consent for women only, appointment dates from HR letters', async () => {
  await bad(S.call('PUT', '/api/labour/people/' + id.ravi, { night_consent: true }), /women/);
  await bad(S.call('PUT', '/api/labour/people/' + id.ravi, { appointment_on: 'yesterday' }), /date/);
  ok(await S.call('PUT', '/api/labour/people/' + id.ravi, { establishment_id: id.plant, category: 'worker', skill: 'unskilled', relative: 'Suresh Kumar', address: 'Pune', appointment_on: '2026-04-01' }));
  ok(await S.call('PUT', '/api/labour/people/' + id.asha, { establishment_id: id.plant, category: 'worker', skill: 'skilled', relative: 'Mohan Rao', night_consent: true, children: 1 }));
  ok(await S.call('PUT', '/api/labour/people/' + id.meena, { establishment_id: id.plant, category: 'supervisor', skill: 'highly_skilled', nominee: 'Arun Iyer' }));
  const ps = ok(await S.call('GET', '/api/labour/people')); const r = ps.find((p: any) => p.id === id.ravi); assert.deepEqual([r.skill, r.category, r.establishment, r.state_code], ['unskilled', 'worker', 'Bhosari Plant', '27']);
  assert.equal(ok(await S.call('POST', '/api/labour/people/from-letters', {})).updated, 0);
});

test('lbr03.min_wages: rates, import all-or-nothing, pay below the minimum is caught', async () => {
  await bad(S.call('POST', '/api/labour/min-wages', { state_code: '27', zone: 'A', skill: 'expert', from_date: '2026-04-01', basic: 1 }), /skill/);
  id.mw = ok(await S.call('POST', '/api/labour/min-wages', { state_code: '27', zone: 'A', skill: 'unskilled', from_date: '2026-04-01', basic: 15000, vda: 2000, source: 'test rate' })).id;
  await bad(S.call('POST', '/api/labour/min-wages', { state_code: '27', zone: 'A', skill: 'unskilled', from_date: '2026-04-01', basic: 15000 }), /already/, 409);
  await bad(S.call('POST', '/api/labour/min-wages/import', { rows: [{ state_code: '27', zone: 'A', skill: 'skilled', from_date: '2026-04-01', basic: 17000 }, { state_code: 'ZZ', skill: 'skilled', from_date: '2026-04-01', basic: 1 }] }), /Row 2/);
  assert.equal(ok(await S.call('GET', '/api/labour/min-wages')).length, 1);
  assert.equal(ok(await S.call('POST', '/api/labour/min-wages/import', { rows: [{ state_code: '27', zone: 'A', skill: 'skilled', from_date: '2026-04-01', basic: 17000, vda: 1500 }, { state_code: '27', zone: 'A', skill: 'highly_skilled', from_date: '2026-04-01', basic: 20000 }] })).imported, 2);
  const ch = ok(await S.call('GET', '/api/labour/min-wages/check?month=2026-10')); const by = (n: string) => ch.rows.find((r: any) => r.name === n);
  assert.deepEqual([by('Ravi Kumar').status, by('Ravi Kumar').min_wage, by('Ravi Kumar').pay, by('Ravi Kumar').short], ['below', 17000, 16800, 200]);
  assert.equal(by('Asha Rao').status, 'ok'); assert.equal(by('Meena Iyer').status, 'ok');
});

test('lbr04.registers: employees, wages, muster roll, overtime, deductions, leave, gratuity', async () => {
  const list = ok(await S.call('GET', '/api/labour/registers')); assert.ok(list.length >= 10);
  const em = ok(await S.call('GET', '/api/labour/registers/employees')); assert.equal(em.rows.length, 3); assert.match(em.form, /Form I/); assert.ok(em.rows.some((r: any[]) => r.includes('Suresh Kumar')));
  const wg = ok(await S.call('GET', '/api/labour/registers/wages?month=2026-10')); assert.equal(wg.rows.length, 3); assert.ok(wg.cols.includes('BASIC')); assert.ok(wg.rows.every((r: any[]) => r.at(-1) === '2026-11-10'));
  const mu = ok(await S.call('GET', '/api/labour/registers/muster?month=2026-10')); assert.equal(mu.cols.length, 2 + 31 + 6); assert.equal(mu.rows[0][2], 'P');
  const ot = ok(await S.call('GET', '/api/labour/registers/overtime?month=2026-10')); assert.equal(ot.rows.length, 1); assert.equal(ot.rows[0][3], 136); assert.equal(ot.rows[0].at(-1), 'Over the cap');
  ok(await S.call('GET', '/api/labour/registers/deductions?month=2026-10'));
  const lv = ok(await S.call('GET', '/api/labour/registers/leave?year=2026')); assert.equal(lv.rows.length, 3);
  const gr = ok(await S.call('GET', '/api/labour/registers/gratuity')); assert.equal(gr.rows.find((r: any[]) => r[1] === 'Meena Iyer')[7], 'Yes');
  const est = ok(await S.call('GET', `/api/labour/registers/employees?establishment_id=${id.plant}`)); assert.equal(est.rows.length, 3);
  await bad(S.call('GET', '/api/labour/registers/nothing'), /register/, 404);
});

test('lbr05.contract: contractors, licence at 50 workers, workers register, monthly wage proof and principal employer liability', async () => {
  await bad(S.call('POST', '/api/labour/contractors', { name: 'Shree Labour Services' }), /work/);
  await bad(S.call('POST', '/api/labour/contractors', { name: 'Shree Labour Services', work: 'Loading', pan: 'BAD' }), /PAN/);
  id.k = ok(await S.call('POST', '/api/labour/contractors', { name: 'Shree Labour Services', work: 'Loading and housekeeping', establishment_id: id.plant, max_workers: 60, pan: 'ABCDE1234F' })).id;
  await bad(S.call('POST', '/api/labour/contractors', { name: 'Shree Labour Services', work: 'x' }), /already/, 409);
  await bad(S.call('POST', `/api/labour/contractors/${id.k}/workers`, { name: 'Ramu', from_date: '2026-09-01', uan: '12' }), /UAN/);
  for (const n of ['Ramu', 'Shyam', 'Gita']) ok(await S.call('POST', `/api/labour/contractors/${id.k}/workers`, { name: n, gender: n === 'Gita' ? 'female' : 'male', skill: 'unskilled', monthly_wage: 16000, from_date: '2026-09-01' }));
  const sug = ok(await S.call('GET', `/api/labour/contractors/${id.k}/months/2026-10/suggest`)); assert.deepEqual(sug, { workers: 3, wages_due: 48000 });
  await bad(S.call('PUT', `/api/labour/contractors/${id.k}/months/2026-10`, { workers: 3, wages_due: 48000, wages_paid: 30000 }), /date/);
  const m = ok(await S.call('PUT', `/api/labour/contractors/${id.k}/months/2026-10`, { workers: 3, mandays: 78, wages_due: 48000, wages_paid: 30000, paid_on: '2026-11-06', pf_ref: 'PF-1' }));
  assert.equal(m.short, 18000); assert.equal(m.overdue, true);
  const ks = ok(await S.call('GET', '/api/labour/contractors')); const k = ks.find((x: any) => x.id === id.k);
  assert.equal(k.workers, 3); assert.equal(k.licence_needed, true); assert.ok(k.issues.some((i: string) => /licence needed/.test(i))); assert.ok(k.issues.some((i: string) => /principal employer must pay/.test(i)));
  ok(await S.call('PUT', `/api/labour/contractors/${id.k}`, { name: 'Shree Labour Services', work: 'Loading and housekeeping', max_workers: 60, licence_no: 'CLRA/27/9', licence_valid_to: '2031-03-31' }));
  ok(await S.call('PUT', `/api/labour/contractors/${id.k}/months/2026-10`, { workers: 3, wages_due: 48000, wages_paid: 30000, paid_on: '2026-11-06', principal_paid: 18000, pf_ref: 'PF-1', esi_ref: 'ESI-1' }));
  const k2 = ok(await S.call('GET', '/api/labour/contractors')).find((x: any) => x.id === id.k); assert.deepEqual(k2.issues, []);
  const reg = ok(await S.call('GET', '/api/labour/registers/contract')); assert.equal(reg.rows.length, 3);
  assert.equal(ok(await S.call('GET', '/api/labour/applicability')).company.contract, 3);
});

test('lbr06.bonus: worked out from payroll, 8.33% to 20%, save once, approve and pay', async () => {
  await bad(S.call('GET', '/api/labour/bonus?fy=2026'), /year/);
  await bad(S.call('GET', '/api/labour/bonus?fy=2026-27&pct=25'), /8.33/);
  const p = ok(await S.call('GET', '/api/labour/bonus?fy=2026-27')); assert.equal(p.pct, 10); assert.equal(p.status, 'preview'); assert.equal(p.due, '2027-11-30');
  const line = (n: string) => p.lines.find((l: any) => l.name === n);
  assert.equal(line('Meena Iyer').eligible, false);                      // ₹30,000 a month: above ₹21,000
  assert.equal(line('Ravi Kumar').eligible, true); assert.equal(line('Ravi Kumar').bonus_wages, 12000); assert.equal(line('Ravi Kumar').amount, 1200);
  assert.equal(line('Asha Rao').days, 31); assert.equal(line('Asha Rao').bonus_wages, 10500);   // basic 9,000 + 1,500 added back
  const b = ok(await S.call('POST', '/api/labour/bonus', { fy: '2026-27', pct: 8.33 }));
  await bad(S.call('POST', '/api/labour/bonus', { fy: '2026-27', pct: 8.33 }), /already saved/, 409);
  await bad(S.call('POST', `/api/labour/bonus/${b.id}/paid`, {}), /cannot/, 409);
  ok(await S.call('POST', `/api/labour/bonus/${b.id}/approve`, {})); assert.equal(ok(await S.call('POST', `/api/labour/bonus/${b.id}/paid`, { paid_on: '2027-10-15' })).status, 'paid');
  const g = ok(await S.call('GET', '/api/labour/bonus?fy=2026-27')); assert.equal(g.saved, true); assert.equal(g.status, 'paid');
  ok(await S.call('GET', '/api/labour/registers/bonus?fy=2026-27'));
});

test('lbr07.gratuity: liability per employee, eligibility after 5 years, exits paid within 30 days', async () => {
  const g = ok(await S.call('GET', '/api/labour/gratuity')); const m = g.rows.find((r: any) => r.name === 'Meena Iyer');
  assert.equal(m.eligible, true); assert.ok(m.amount > 100000); assert.equal(m.nominee, 'Arun Iyer'); assert.equal(g.eligible, 1); assert.ok(Array.isArray(g.exits));
});

test('lbr08.maternity: weeks by kind and children, 80 days worked, average daily wage and benefit', async () => {
  await bad(S.call('POST', '/api/labour/maternity/preview', { employee_id: id.ravi, kind: 'delivery', expected_on: '2027-01-15' }), /women/);
  await bad(S.call('POST', '/api/labour/maternity/preview', { employee_id: id.asha, kind: 'delivery' }), /expected/);
  const p = ok(await S.call('POST', '/api/labour/maternity/preview', { employee_id: id.asha, kind: 'delivery', expected_on: '2027-01-15' }));
  assert.equal(p.weeks, 26); assert.equal(p.from_date, '2026-11-20'); assert.equal(p.to_date, '2027-05-20'); assert.equal(p.days_worked, 31); assert.equal(p.eligible, false); assert.equal(p.benefit, 0);
  await bad(S.call('POST', '/api/labour/maternity', { employee_id: id.asha, kind: 'delivery', expected_on: '2027-01-15', to_date: '2027-12-31' }), /longer than 26 weeks/);
  id.mat = ok(await S.call('POST', '/api/labour/maternity', { employee_id: id.asha, kind: 'delivery', expected_on: '2027-01-15', notice_on: '2026-11-01', daily_wage: 700 })).id;
  ok(await S.call('PUT', '/api/labour/maternity/' + id.mat, { status: 'paid', paid_on: '2026-12-01' }));
  await bad(S.call('PUT', '/api/labour/maternity/' + id.mat, { employee_id: id.asha, kind: 'delivery', expected_on: '2027-01-20' }), /open/, 409);
  const ls = ok(await S.call('GET', '/api/labour/maternity')); assert.equal(ls[0].status, 'paid'); assert.ok(ls[0].daily_wage > 0);
  assert.equal(ok(await S.call('GET', '/api/labour/registers/maternity')).rows.length, 1);
});

test('lbr09.accidents_inspections_dues: registers, replies due, returns calendar and filings', async () => {
  await bad(S.call('POST', '/api/labour/accidents', { person: 'Ramu', what: 'Cut' }), /date and time/);
  id.acc = ok(await S.call('POST', '/api/labour/accidents', { establishment_id: id.plant, employee_id: id.ravi, occurred_at: '2026-10-12T11:30', kind: 'injury', place: 'Press shop', what: 'Hand caught in press', days_lost: 3, reported_on: '2026-10-13' })).id;
  const ac = ok(await S.call('GET', '/api/labour/accidents')); assert.equal(ac[0].person, 'Ravi Kumar'); assert.equal(ac[0].occurred_at, '2026-10-12T11:30');
  assert.equal(ok(await S.call('GET', '/api/labour/registers/accidents')).rows[0][0], '2026-10-12 11:30');
  await bad(S.call('POST', '/api/labour/inspections', { law: 'OSH Code', what: 'Visit', received_on: '2026-11-10', reply_due: '2026-11-01' }), /before/);
  id.ins = ok(await S.call('POST', '/api/labour/inspections', { establishment_id: id.plant, kind: 'notice', law: 'Code on Wages', authority: 'Labour Inspector, Pune', what: 'Registers to be produced', received_on: '2026-11-10', reply_due: '2026-11-25' })).id;
  assert.equal(ok(await S.call('GET', '/api/labour/inspections'))[0].overdue, true);
  const du = ok(await S.call('GET', '/api/labour/dues?from=2026-10-01&to=2027-03-31'));
  const k = (key: string) => du.items.find((x: any) => x.key === key);
  assert.equal(k('WAGES|2026-10').status, 'done'); assert.equal(k('WAGES|2026-10').ref, 'paid late'); assert.equal(k('OSHAR|2026').date, '2027-02-28'); assert.equal(k(`INS|${id.ins}`).status, 'overdue');
  assert.equal(k('PF|2026-10').status, 'overdue'); assert.equal(k('ESI|2026-10'), undefined); assert.equal(k('PF|2026-11'), undefined);   // PF only where payroll deducted it
  assert.ok(k(`CLW|${id.k}|2026-10`)); assert.ok(ok(await S.call('GET', '/api/labour/dues?from=2027-11-01&to=2027-12-31')).items.some((x: any) => x.key.startsWith('FL|') && x.date === '2027-12-01'));
  ok(await S.call('PUT', '/api/labour/filings', { key: 'OSHAR|2026', done_on: '2027-02-10', ref: 'ACK-1' }));
  assert.equal(ok(await S.call('GET', '/api/labour/dues?from=2027-02-01&to=2027-03-31')).items.find((x: any) => x.key === 'OSHAR|2026').ref, 'ACK-1');
  ok(await S.call('PUT', '/api/labour/filings', { key: 'OSHAR|2026', done: false }));
  const cal = ok(await S.call('GET', '/api/compliance/calendar?from=2026-10-01&to=2027-03-31')); const ci = (key: string) => cal.items.find((x: any) => x.key === key);
  assert.equal(ci('WAGES|2026-10').status, 'done_late'); assert.equal(ci('PF|2026-10').status, 'overdue'); assert.equal(ci('OSHAR|2026').area, 'Labour'); assert.ok(!cal.items.some((x: any) => x.key.startsWith('FL|')));
  ok(await S.call('PUT', '/api/labour/inspections/' + id.ins, { establishment_id: id.plant, kind: 'notice', law: 'Code on Wages', what: 'Registers to be produced', received_on: '2026-11-10', reply_due: '2026-11-25', replied_on: '2026-11-20' }));
});

test('lbr10.checks: labour code checks, score and dashboard', async () => {
  const c = ok(await S.call('GET', '/api/labour/checks')); const f = (k: string) => c.findings.find((x: any) => x.key === k);
  assert.equal(c.last_payroll, '2026-10'); assert.equal(f('min_wage').count, 1); assert.equal(f('wage_50').count, 1); assert.match(f('wage_50').items[0], /Asha Rao/);
  assert.equal(f('wage_late').count, 1); assert.equal(f('notices').count, 0); assert.equal(f('appointment').count, 2); assert.ok(c.score < 100 && c.score > 0);
  const dsh = ok(await S.call('GET', '/api/labour/dashboard')); assert.equal(dsh.people, 3); assert.equal(dsh.contract, 3); assert.equal(dsh.score, c.score); assert.ok(dsh.findings.length > 0);
  const v = await signedIn('viewer'); try { assert.equal((await v.call('PUT', '/api/labour/settings', { bonus_pct: 9 })).status, 403); } finally { await v.done(); }
});
