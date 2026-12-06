// HR-03 PF, ESI, professional tax and LWF: wages under the Code on Wages (50% rule), ceilings, coverage, state slabs,
// the salary journal with employer shares, the PF ECR file and paying the dues.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const E: Record<string, string> = {};
const slip = (p: any, id: string) => { const x = p.slips.find((s: any) => s.employee_id === id); return Object.fromEntries(x.lines.map((l: any) => [l.code, l.amount])); };

before(async () => {
  s = await signedIn('owner');                       // company state 27 (Maharashtra)
  const mk = async (k: string, b: any, lines: any[]) => { E[k] = ok(await s.call('POST', '/api/hr/employees', { doj: '2026-04-01', uan: '100200300400', esic_no: '3100123456', ...b })).id;
    ok(await s.call('PUT', `/api/payroll/structure/${E[k]}`, { from_date: '2026-04-01', lines })); };
  await mk('asha', { name: 'Asha Rao', gender: 'female' }, [{ code: 'BASIC', value: 12000 }, { code: 'HRA', value: 40 }, { code: 'SPL', value: 3000 }]);   // gross 19,800
  await mk('ben', { name: 'Ben Dsouza', gender: 'male' }, [{ code: 'BASIC', value: 10000 }, { code: 'HRA', value: 50 }, { code: 'CONV', value: 10000 }]); // gross 25,000
  await mk('chet', { name: 'Chetan Mehta', gender: 'male', dob: '1966-05-10' }, [{ code: 'BASIC', value: 40000 }]);                                     // 60 years old
});
after(async () => { await s.done(); });

test('statutory: PF wages, 50% rule, ceiling and age 58', async () => {
  const p = ok(await s.call('GET', '/api/payroll/preview?month=2026-11'));
  const a = slip(p, E.asha); assert.equal(a.PF, 1800); assert.equal(a.EPS, 1250); assert.equal(a.PF_ER, 550); assert.equal(a.EDLI, 75); assert.equal(a.PF_ADM, 75);
  const b = slip(p, E.ben); assert.equal(b.PF, 1500);              // wages 10,000 + (15,000 excluded - 12,500 half) = 12,500
  const c = slip(p, E.chet); assert.equal(c.PF, 3000); assert.equal(c.EPS, undefined); assert.equal(c.PF_ER, 3000);   // ceiling 25,000 from 17 Sep 2026; no pension after 58
  const aug = ok(await s.call('GET', '/api/payroll/preview?month=2026-08'));
  assert.equal(slip(aug, E.chet).PF, 1800);                         // ceiling 15,000 before
  const r = ok(await s.call('GET', '/api/payroll/statutory/rules?month=2026-11')); assert.equal(r.pf.ceiling, 25000);
});

test('statutory: ESI coverage and rounding up; professional tax and LWF by state and month', async () => {
  const p = ok(await s.call('GET', '/api/payroll/preview?month=2026-11'));
  const a = slip(p, E.asha); assert.equal(a.ESI, 149); assert.equal(a.ESI_ER, 644);       // 0.75% and 3.25% of 19,800, rounded up
  assert.equal(slip(p, E.ben).ESI, undefined);                                              // 25,000 is over 21,000
  assert.equal(a.PT, undefined);                                                            // woman under 25,000 in Maharashtra
  assert.equal(slip(p, E.ben).PT, 200); assert.equal(slip(p, E.chet).PT, 200);
  const feb = ok(await s.call('GET', '/api/payroll/preview?month=2027-02')); assert.equal(slip(feb, E.ben).PT, 300);
  const dec = ok(await s.call('GET', '/api/payroll/preview?month=2026-12')); assert.equal(slip(dec, E.ben).LWF, 25); assert.equal(slip(dec, E.ben).LWF_ER, 75);
  assert.equal(slip(p, E.ben).LWF, undefined);
  const net = p.slips.find((x: any) => x.employee_id === E.asha); assert.equal(net.net, 19800 - 1800 - 149);   // employer shares are not taken from pay
});

test('statutory: journal with employer shares, ECR file and paying PF', async () => {
  let run = ok(await s.call('POST', '/api/payroll/runs', { month: '2026-11' }));
  assert.equal((await s.call('POST', `/api/payroll/runs/${run.id}/post`, {})).status, 422);   // attendance not marked
  run = ok(await s.call('POST', `/api/payroll/runs/${run.id}/post`, { allow_unmarked: true }));
  const v = ok(await s.call('GET', `/api/vouchers/${run.voucher_id}`));
  const dr = v.lines.reduce((t: number, l: any) => t + (+l.dr || 0), 0), cr = v.lines.reduce((t: number, l: any) => t + (+l.cr || 0), 0);
  assert.equal(dr, cr);
  const st = ok(await s.call('GET', '/api/payroll/statutory?month=2026-11'));
  assert.equal(st.pf.rows.length, 3);
  const ecr = st.pf.ecr.split('\n').find((l: string) => l.includes('Asha')).split('#~#'); assert.equal(ecr.length, 11);
  assert.deepEqual(ecr.slice(2, 9).map(Number), [19800, 15000, 15000, 15000, 1800, 1250, 550]);
  assert.equal(st.esi.rows.length, 1); assert.equal(st.esi.rows[0].wages, 19800);
  assert.equal(st.pt.rows.length, 2);
  const pfDue = st.dues.pf.amount; assert.equal(st.dues.pf.due_date, '2026-12-15');
  assert.equal(st.pf.totals.admin_min_topup, 500 - st.pf.totals.admin);
  const bank = await s.ledger('cash');
  const paid = ok(await s.call('POST', '/api/payroll/statutory/pay', { kind: 'pf', month: '2026-11', bank_ledger_id: bank, date: '2026-12-10', ref_no: 'TRRN123' }));
  assert.equal(paid.amount, pfDue); assert.equal(paid.late, false);
  assert.equal((await s.call('POST', '/api/payroll/statutory/pay', { kind: 'pf', month: '2026-11', bank_ledger_id: bank })).status, 409);
  const late = ok(await s.call('POST', '/api/payroll/statutory/pay', { kind: 'esi', month: '2026-11', bank_ledger_id: bank, date: '2026-12-20' })); assert.equal(late.late, true);
  const after2 = ok(await s.call('GET', '/api/payroll/statutory?month=2026-11')); assert.equal(after2.dues.pf.paid, pfDue);
  assert.equal((await s.call('PUT', '/api/payroll/components/PF', { name: 'PF', kind: 'deduction' })).status, 400);
});
