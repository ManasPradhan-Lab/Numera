// ACC-19 Cost categories and job costing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const V = (type: string, date: string, lines: any[]) => S.call('POST', '/api/vouchers', { type, date, lines });
before(async () => {
  S = await signedIn('owner');
  const mk = async (k: string, name: string, g: string, extra = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('lab', 'Site Labour', 'de'); await mk('mat', 'Site Material', 'de'); await mk('rent', 'Office Rent', 'ie'); await mk('cash', 'Site Cash', 'cash');
  await mk('wip', 'Work in Progress', 'ca'); await mk('cus', 'Mehta Builders', 'sd', { gstin: '27AAACK1234Q1ZD' });
  id.cat2 = ok(await S.call('POST', '/api/cost-categories', { name: 'Departments', for_revenue: true, for_other: false })).id;
  id.catj = ok(await S.call('POST', '/api/cost-categories', { name: 'Jobs', for_revenue: true, for_other: true })).id;
  id.civil = ok(await S.call('POST', '/api/cost-centres', { name: 'Civil', category_id: id.cat2 })).id;
  id.elec = ok(await S.call('POST', '/api/cost-centres', { name: 'Electrical', category_id: id.cat2 })).id;
  id.job = ok(await S.call('POST', '/api/cost-centres', { name: 'Mehta Tower Fit-out', category_id: id.catj, is_job: true, job_budget: 100000, job_value: 150000, customer_ledger_id: id.cus, starts_on: '2026-10-01' })).id;
});
after(async () => { await S.done(); });

test('jobcosting: a line split in two categories must add up in each; category rules apply', async () => {
  assert.match((await V('payment', '2026-10-05', [{ ledger_id: id.lab, dr: 10000, cost: [{ cost_centre_id: id.civil, amount: 6000 }, { cost_centre_id: id.elec, amount: 4000 }, { cost_centre_id: id.job, amount: 9000 }] }, { ledger_id: id.cash, cr: 10000 }])).body.error, /in Jobs \(9000\)/);
  ok(await V('payment', '2026-10-05', [{ ledger_id: id.lab, dr: 10000, cost: [{ cost_centre_id: id.civil, amount: 6000 }, { cost_centre_id: id.elec, amount: 4000 }, { cost_centre_id: id.job, amount: 10000 }] }, { ledger_id: id.cash, cr: 10000 }]));
  // Departments do not take asset lines; Jobs do (material held as work in progress)
  assert.match((await V('journal', '2026-10-06', [{ ledger_id: id.wip, dr: 5000, cost: [{ cost_centre_id: id.civil, amount: 5000 }] }, { ledger_id: id.cash, cr: 5000 }])).body.error, /cannot be allocated to Departments/);
  ok(await V('journal', '2026-10-06', [{ ledger_id: id.wip, dr: 5000, cost: [{ cost_centre_id: id.job, amount: 5000 }] }, { ledger_id: id.cash, cr: 5000 }]));
  ok(await V('payment', '2026-10-07', [{ ledger_id: id.rent, dr: 20000, cost: [{ cost_centre_id: id.civil, amount: 20000 }] }, { ledger_id: id.cash, cr: 20000 }]));
  const r = ok(await S.call('GET', '/api/cost-report?from=2026-10-01&to=2026-10-31'));
  const dep = r.categories.find((x: any) => x.name === 'Departments');
  assert.equal(dep.centres.find((x: any) => x.name === 'Civil').expense, 26000);
  assert.equal(dep.centres.find((x: any) => x.name === 'Electrical').expense, 4000);
  assert.equal(r.books.expense - dep.unallocated.expense, 30000);
  const e = ok(await S.call('GET', `/api/cost-centres/${id.civil}/entries?from=2026-10-01&to=2026-10-31`));
  assert.deepEqual(e.ledgers.map((l: any) => [l.ledger, l.dr]), [['Office Rent', 20000], ['Site Labour', 6000]]);
});

test('jobcosting: job income from an invoice, cost against budget, closing the job', async () => {
  const svc = ok(await S.call('POST', '/api/items', { name: 'Fit-out work', hsn: '995472', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-10-20', party_id: id.cus, cost_centre_id: id.job, lines: [{ item_id: svc, qty: 1, rate: 120000 }] }));
  ok(await V('payment', '2026-10-25', [{ ledger_id: id.mat, dr: 90000, cost: [{ cost_centre_id: id.job, amount: 90000 }] }, { ledger_id: id.cash, cr: 90000 }]));
  const j = ok(await S.call('GET', '/api/jobs')).find((x: any) => x.id === id.job);
  assert.equal(j.income, 120000); assert.equal(j.cost, 105000); assert.equal(j.wip, 5000); assert.equal(j.profit, 15000);
  assert.equal(j.budget_used, 105); assert.equal(j.to_bill, 30000); assert.match(j.flags[0], /over budget/);
  // closing: nothing may be booked after the closing date
  assert.equal((await S.call('POST', `/api/jobs/${id.job}/status`, { status: 'closed', on: '2026-10-22' })).status, 409);
  ok(await S.call('POST', `/api/jobs/${id.job}/status`, { status: 'closed', on: '2026-10-31' }));
  assert.match((await V('payment', '2026-11-02', [{ ledger_id: id.lab, dr: 100, cost: [{ cost_centre_id: id.job, amount: 100 }] }, { ledger_id: id.cash, cr: 100 }])).body.error, /is closed/);
  ok(await V('payment', '2026-10-30', [{ ledger_id: id.lab, dr: 100, cost: [{ cost_centre_id: id.job, amount: 100 }] }, { ledger_id: id.cash, cr: 100 }]));
  const k = ok(await S.call('GET', '/api/jobs')).find((x: any) => x.id === id.job);
  assert.equal(k.status, 'closed'); assert.ok(k.flags.some((f: string) => /not billed/.test(f)));
  ok(await S.call('POST', `/api/jobs/${id.job}/status`, { status: 'open' }));
  // centres in use or with centres under them cannot be deleted; categories with centres neither
  assert.equal((await S.call('DELETE', `/api/cost-centres/${id.job}`)).status, 409);
  assert.equal((await S.call('DELETE', `/api/cost-categories/${id.catj}`)).status, 409);
  assert.equal((await S.call('PUT', `/api/cost-centres/${id.civil}`, { parent_id: id.civil })).status, 400);
});
