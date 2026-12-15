// LNS-01..07 Loans and subsidies: subvention from the daily outstanding, grant release, PMEGP lock-in, CGTMSE slabs, Mudra and
// scheme limits, document lists, repeating conditions, claim moves; claims from eligible to received with their journals (deferred
// capital grant, interest subvention reducing interest, asset cost), release, clawback, PMEGP TDR set off; guarantees and fees;
// loan applications booked into Treasury; calendar, dashboard, alerts, module switched off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { subvention, releaseDue, pmegpLockIn, cgtmseFeePct, guaranteeFee, mudraCategory, schemeProblem, docsFor, nextDue, canMove, addDays, addMonths } from '../server/src/lns/core.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const ago = (n: number) => addDays(today, -n);
const bal = async (name: string) => (await S.db.query(`select coalesce(sum(vl.dr - vl.cr),0)::float s from voucher_line vl join voucher v on v.id = vl.voucher_id join ledger l on l.id = vl.ledger_id where l.company_id = $1 and l.name = $2 and v.status = 'posted'`, [S.company, name])).rows[0].s;

before(async () => {
  S = await signedIn('owner');
  for (const y of [2022, 2023, 2024, 2025]) await S.db.query(`insert into fiscal_year (company_id, label, starts_on, ends_on) select $1, $2, $3, $4 where not exists (select 1 from fiscal_year where company_id = $1 and starts_on = $3)`, [S.company, `${y}-${String(y + 1).slice(2)}`, `${y}-04-01`, `${y + 1}-03-31`]);
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'SBI Current', group_id: await S.group('bank') })).id;
  id.plant = ok(await S.call('POST', '/api/ledgers', { name: 'Plant and Machinery', group_id: await S.group('fa') })).id;
  id.cap = ok(await S.call('POST', '/api/ledgers', { name: 'Capital', group_id: await S.group('cap') })).id;
  const L = ok(await S.call('POST', '/api/treasury/loans', { kind: 'term_loan', lender: 'SBI', sanction: 1000000, sanctioned_on: ago(120), start_date: ago(100), rate: 10, tenure_months: 60 })); id.loan = L.id; id.loanLedger = L.ledger_id;
  ok(await S.call('POST', `/api/treasury/loans/${id.loan}/disburse`, { bank_ledger_id: id.bank, amount: 1000000, date: ago(100) }));
  const P = ok(await S.call('POST', '/api/treasury/loans', { kind: 'term_loan', lender: 'Bank of Baroda', sanction: 500000, sanctioned_on: addMonths(today, -40), start_date: addMonths(today, -38), rate: 11, tenure_months: 84 })); id.pm = P.id; id.pmLedger = P.ledger_id;
  ok(await S.call('POST', `/api/treasury/loans/${id.pm}/disburse`, { bank_ledger_id: id.bank, amount: 500000, date: addMonths(today, -38) }));
});
after(async () => { await S.done(); });

test('lns01.core: subvention, release, PMEGP, guarantee fee, Mudra, scheme limits, documents, conditions, moves', () => {
  const s = subvention(0, [{ date: '2026-04-01', amount: 1000000 }, { date: '2026-04-16', amount: -500000 }], '2026-04-01', '2026-04-30', 3, 10, null);
  assert.equal(s.days, 30); assert.equal(s.average, 750000); assert.equal(s.amount, 1849.32);
  assert.equal(subvention(1000000, [], '2026-04-01', '2026-04-30', 5, 4, null).rate, 4);               // never above the loan's own rate
  assert.deepEqual(subvention(1000000, [], '2026-04-01', '2026-04-30', 3, 10, 1000), { days: 30, average: 1000000, rate: 3, amount: 1000, capped: true });
  assert.equal(releaseDue(100000, 10, '2025-01-01', '2026-01-01', 0), 10000); assert.equal(releaseDue(100000, 10, '2025-01-01', '2026-01-01', 10000), 0); assert.equal(releaseDue(100000, 2, '2020-01-01', '2026-01-01', 0), 100000);
  assert.equal(pmegpLockIn('2023-02-28'), '2026-02-28');
  assert.equal(cgtmseFeePct(800000), 0.37); assert.equal(cgtmseFeePct(4000000), 0.55); assert.equal(cgtmseFeePct(9000000), 0.6); assert.equal(cgtmseFeePct(20000000), null);
  assert.deepEqual(guaranteeFee(1000000, 0.37), { fee: 3700, gst: 666, total: 4366 });
  assert.equal(mudraCategory(40000), 'Shishu'); assert.equal(mudraCategory(300000), 'Kishore'); assert.equal(mudraCategory(900000), 'Tarun'); assert.equal(mudraCategory(1500000), 'Tarun Plus'); assert.equal(mudraCategory(2500000), null);
  assert.match(schemeProblem('standup', 500000)!, /10 lakh/); assert.equal(schemeProblem('standup', 5000000), null); assert.match(schemeProblem('mudra', 2500000)!, /20 lakh/);
  assert.ok(docsFor('pmegp', 'term_loan').includes('EDP training certificate')); assert.ok(docsFor(null, 'cash_credit').includes('Stock and debtors statement'));
  assert.equal(nextDue('2026-01-31', 12, '2026-02-10'), '2027-01-31'); assert.equal(nextDue('2026-01-31', null, '2026-02-10'), null); assert.equal(nextDue('2026-01-31', 3, null), '2026-01-31');
  assert.ok(canMove('applied', 'sanctioned')); assert.ok(!canMove('eligible', 'sanctioned')); assert.ok(!canMove('received', 'applied'));
});

test('lns02.claims: capital subsidy as deferred grant, receipt, release, conditions, clawback', async () => {
  ok(await S.call('GET', '/api/lns/meta'));
  await bad(S.call('POST', '/api/lns/claims', { kind: 'capital_subsidy', scheme: 'PSI 2019' }), /asset life/);
  await bad(S.call('POST', '/api/lns/claims', { kind: 'nope', scheme: 'x' }), /kind/);
  await bad(S.call('POST', '/api/lns/claims', { kind: 'capital_subsidy', scheme: 'PSI', treatment: 'asset_cost' }), /fixed asset/);
  const k = ok(await S.call('POST', '/api/lns/claims', { kind: 'capital_subsidy', scheme: 'Maharashtra PSI 2019', authority: 'DIC Pune', life_years: 10, cap: 500000 })); id.cs = k.id;
  await bad(S.call('POST', `/api/lns/claims/${k.id}/status`, { status: 'applied' }), /amount claimed/);
  await bad(S.call('POST', `/api/lns/claims/${k.id}/status`, { status: 'sanctioned' }), /cannot be marked/, 409);
  ok(await S.call('POST', `/api/lns/claims/${k.id}/status`, { status: 'applied', claimed: 400000, date: ago(90) }));
  ok(await S.call('POST', `/api/lns/claims/${k.id}/status`, { status: 'query', date: ago(60) }));
  await bad(S.call('POST', `/api/lns/claims/${k.id}/status`, { status: 'sanctioned', sanctioned: 600000 }), /limit/);
  const s = ok(await S.call('POST', `/api/lns/claims/${k.id}/status`, { status: 'sanctioned', sanctioned: 360000, date: ago(30), ref_no: 'DIC/PSI/77', lock_in_until: addMonths(today, 60) })); assert.ok(s.voucher);
  assert.equal(await bal('Government Subsidy Receivable'), 360000); assert.equal(await bal('Deferred Government Grants'), -360000);
  await bad(S.call('POST', `/api/lns/claims/${k.id}/receive`, { amount: 400000, bank_ledger_id: id.bank }), /still to come/);
  ok(await S.call('POST', `/api/lns/claims/${k.id}/receive`, { amount: 200000, bank_ledger_id: id.bank, date: ago(20) }));
  let x = ok(await S.call('GET', `/api/lns/claims/${k.id}`)); assert.equal(x.status, 'sanctioned'); assert.equal(x.pending, 160000);
  ok(await S.call('POST', `/api/lns/claims/${k.id}/receive`, { bank_ledger_id: id.bank, date: ago(10) }));
  x = ok(await S.call('GET', `/api/lns/claims/${k.id}`)); assert.equal(x.status, 'received'); assert.equal(await bal('Government Subsidy Receivable'), 0);
  assert.ok(x.releasable > 0);   // 30 days of a 10-year life
  const r = ok(await S.call('POST', `/api/lns/claims/${k.id}/release`, {})); assert.equal(r.amount, Math.round(360000 / 10 * 30 / 365 * 100) / 100);
  await bad(S.call('POST', `/api/lns/claims/${k.id}/release`, {}), /Nothing to release/);
  // a yearly utilisation certificate: done moves it a year on
  const cnd = ok(await S.call('POST', `/api/lns/claims/${k.id}/conditions`, { what: 'Annual return to DIC', due_on: ago(5), every_months: 12 }));
  ok(await S.call('POST', `/api/lns/claims/${k.id}/conditions`, { what: 'Commercial production certificate', due_on: addDays(today, 10) }));
  const al = ok(await S.call('GET', '/api/lns/alerts')); assert.ok(al.some((a: any) => a.code === 'lns_conditions'));
  const d = ok(await S.call('POST', `/api/lns/conditions/${cnd.id}/done`, {})); assert.equal(d.next_due, addMonths(ago(5), 12));
  await bad(S.call('DELETE', `/api/lns/claims/${k.id}`), /Only a claim/, 409);
  // limited edit once in the books
  assert.equal(ok(await S.call('PUT', `/api/lns/claims/${k.id}`, { note: 'File at DIC' })).limited, true);
});

test('lns03.subvention: worked out from the loan, credited to interest', async () => {
  await bad(S.call('POST', '/api/lns/claims', { kind: 'interest_subvention', scheme: 'State 5% subvention', rate: 5 }), /Link the loan/);
  const k = ok(await S.call('POST', '/api/lns/claims', { kind: 'interest_subvention', scheme: 'State 5% subvention', borrowing_id: id.loan, rate: 5, period_from: ago(100), period_to: ago(71) }));
  const s = ok(await S.call('GET', `/api/lns/claims/${k.id}/subvention`)); assert.equal(s.days, 30); assert.equal(s.average, 1000000); assert.equal(s.rate, 5); assert.equal(s.amount, 4109.59);
  ok(await S.call('POST', `/api/lns/claims/${k.id}/status`, { status: 'applied', claimed: s.amount }));
  ok(await S.call('POST', `/api/lns/claims/${k.id}/status`, { status: 'sanctioned' }));
  assert.equal(await bal('Interest on Borrowings'), -4109.59);
  const cal = ok(await S.call('GET', `/api/compliance/calendar?from=${ago(10)}&to=${addMonths(today, 61)}`)); const items = cal.items ?? cal;
  assert.ok(items.some((i: any) => String(i.key).startsWith('LNSLOCK|' + id.cs)), 'lock-in on the calendar');
  assert.ok(items.some((i: any) => String(i.key).startsWith('LNSCON|')), 'conditions on the calendar');
});

test('lns04.pmegp: margin money as TDR, lock-in from first disbursement, set off against the loan, clawback before', async () => {
  await bad(S.call('POST', '/api/lns/claims', { kind: 'pmegp_margin', scheme: 'PMEGP' }), /PMEGP loan/);
  const k = ok(await S.call('POST', '/api/lns/claims', { kind: 'pmegp_margin', scheme: 'PMEGP', authority: 'KVIC', borrowing_id: id.pm, life_years: 10 }));
  ok(await S.call('POST', `/api/lns/claims/${k.id}/status`, { status: 'applied', claimed: 175000 }));
  ok(await S.call('POST', `/api/lns/claims/${k.id}/status`, { status: 'sanctioned', sanctioned: 175000, date: addMonths(today, -37) }));
  const r = ok(await S.call('POST', `/api/lns/claims/${k.id}/receive`, { date: addMonths(today, -37) })); assert.equal(r.lock_in_until, addMonths(addMonths(today, -38), 36));
  assert.equal(await bal('PMEGP Margin Money TDR'), 175000);
  const out0 = -(await bal(ok(await S.call('GET', '/api/treasury/loans')).find((l: any) => l.id === id.pm).ledger));
  const a = ok(await S.call('POST', `/api/lns/claims/${k.id}/adjust`, {})); assert.ok(a.voucher);
  assert.equal(await bal('PMEGP Margin Money TDR'), 0);
  const out1 = -(await bal(ok(await S.call('GET', '/api/treasury/loans')).find((l: any) => l.id === id.pm).ledger)); assert.equal(r2(out0 - out1), 175000);
  await bad(S.call('POST', `/api/lns/claims/${k.id}/adjust`, {}), /Already/, 409);
  // a second PMEGP claim still in its lock-in cannot be set off; a clawback reverses the TDR
  const k2 = ok(await S.call('POST', '/api/lns/claims', { kind: 'pmegp_margin', scheme: 'PMEGP unit 2', borrowing_id: id.pm, lock_in_until: addMonths(today, 12) }));
  ok(await S.call('POST', `/api/lns/claims/${k2.id}/status`, { status: 'applied', claimed: 50000 })); ok(await S.call('POST', `/api/lns/claims/${k2.id}/status`, { status: 'sanctioned' }));
  ok(await S.call('POST', `/api/lns/claims/${k2.id}/receive`, {}));
  await bad(S.call('POST', `/api/lns/claims/${k2.id}/adjust`, {}), /lock-in runs/);
  await bad(S.call('POST', `/api/lns/claims/${k2.id}/clawback`, {}), /Say why/);
  ok(await S.call('POST', `/api/lns/claims/${k2.id}/clawback`, { reason: 'Unit closed within 3 years' }));
  assert.equal(await bal('PMEGP Margin Money TDR'), 0); assert.equal(ok(await S.call('GET', `/api/lns/claims/${k2.id}`)).status, 'clawed_back');
});
const r2 = (n: number) => Math.round(n * 100) / 100;

test('lns05.guarantees: CGTMSE slab, fee on outstanding with GST, years unpaid', async () => {
  await bad(S.call('POST', '/api/lns/guarantees', { borrowing_id: id.loan, scheme: 'CGTMSE', covered_amount: 20000000 }), /annual fee %/);
  const g = ok(await S.call('POST', '/api/lns/guarantees', { borrowing_id: id.loan, scheme: 'CGTMSE', guarantee_no: 'CG-1', start_on: addMonths(today, -13) })); assert.equal(g.fee_pct, 0.37);
  await bad(S.call('POST', '/api/lns/guarantees', { borrowing_id: id.loan, scheme: 'CGTMSE', fee_pct: 1 }), /already/, 409);
  let x = ok(await S.call('GET', '/api/lns/guarantees')).find((y: any) => y.id === g.id); assert.equal(x.unpaid_years.length, 2); assert.deepEqual(x.next_fee, { fee: 3700, gst: 666, total: 4366 });
  const al = ok(await S.call('GET', '/api/lns/alerts')); assert.ok(al.some((a: any) => a.code === 'lns_cg_fee'));
  const p = ok(await S.call('POST', `/api/lns/guarantees/${g.id}/pay`, { bank_ledger_id: id.bank })); assert.equal(p.total, 4366);
  ok(await S.call('POST', `/api/lns/guarantees/${g.id}/pay`, { bank_ledger_id: id.bank, base: 900000 }));
  x = ok(await S.call('GET', '/api/lns/guarantees')).find((y: any) => y.id === g.id); assert.equal(x.unpaid_years.length, 0); assert.equal(x.fees[1].fee, 3330);
  await bad(S.call('POST', `/api/lns/guarantees/${g.id}/pay`, {}), /No fee is due/, 409);
  assert.equal(await bal('Credit Guarantee Fee'), 7030);
});

test('lns06.applications: scheme limits, Mudra, documents, sanction, booked in Treasury', async () => {
  await bad(S.call('POST', '/api/lns/applications', { lender: 'Canara', scheme: 'standup', amount: 500000 }), /10 lakh/);
  const a = ok(await S.call('POST', '/api/lns/applications', { lender: 'Canara Bank', product: 'term_loan', scheme: 'mudra', amount: 800000, purpose: 'CNC machine' })); assert.equal(a.mudra, 'Tarun'); assert.ok(a.docs > 5);
  await bad(S.call('POST', `/api/lns/applications/${a.id}/status`, { status: 'submitted' }), /Documents not ready/);
  const list = ok(await S.call('GET', '/api/lns/applications')); const x = list.find((y: any) => y.id === a.id);
  for (const d of x.docs) ok(await S.call('POST', `/api/lns/applications/${a.id}/docs`, { doc: d.doc, done: true }));
  ok(await S.call('POST', `/api/lns/applications/${a.id}/status`, { status: 'submitted' }));
  await bad(S.call('POST', `/api/lns/applications/${a.id}/book`, {}), /Only a sanctioned/, 409);
  await bad(S.call('POST', `/api/lns/applications/${a.id}/status`, { status: 'sanctioned' }), /rate/);
  ok(await S.call('POST', `/api/lns/applications/${a.id}/status`, { status: 'sanctioned', sanctioned: 750000, rate: 9.5, tenure_months: 60 }));
  const b = ok(await S.call('POST', `/api/lns/applications/${a.id}/book`, {})); const loans = ok(await S.call('GET', '/api/treasury/loans'));
  const L = loans.find((l: any) => l.id === b.borrowing_id); assert.equal(L.sanction, 750000); assert.equal(L.rate, 9.5); assert.equal(L.lender, 'Canara Bank');
  assert.equal(ok(await S.call('GET', '/api/lns/applications')).find((y: any) => y.id === a.id).status, 'booked');
  const w = ok(await S.call('POST', '/api/lns/applications', { lender: 'HDFC', product: 'cash_credit', amount: 2000000 }));
  await bad(S.call('POST', `/api/lns/applications/${w.id}/status`, { status: 'withdrawn' }), /Say why/);
  ok(await S.call('POST', `/api/lns/applications/${w.id}/status`, { status: 'withdrawn', reason: 'Better rate elsewhere' }));
});

test('lns07.dashboard: totals, alerts aggregate, module switched off', async () => {
  const d = ok(await S.call('GET', '/api/lns/dashboard'));
  assert.ok(d.claims.received_fy >= 360000 || d.claims.received_fy > 0); assert.equal(d.applications.booked.n, 1); assert.ok(d.by_kind.length >= 3); assert.equal(d.guarantees.length, 1);
  const all = ok(await S.call('GET', '/api/alerts')); assert.ok(Array.isArray(all.alerts));
  try {
    await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'loansubsidy',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
    assert.notEqual((await S.call('GET', '/api/lns/dashboard')).status, 200);
  } finally { await S.db.query(`delete from company_module where company_id = $1 and module_key = 'loansubsidy'`, [S.company]); forget(); }
});
