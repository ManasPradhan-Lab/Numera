// Payroll issues found while making demo data (7 Dec 2026): BUG-78 posting failed when a ledger named "Salaries and Wages"
// already existed; ESI for low wages (employee share nil up to ₹176 a day, employer share still due) now says so on the slip.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let s: Awaited<ReturnType<typeof signedIn>>; const E: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { s = await signedIn('owner');
  const mk = async (k: string, basic: number) => { E[k] = ok(await s.call('POST', '/api/hr/employees', { doj: '2026-04-01', name: k, gender: 'male', esic_no: '3100123456' })).id;
    ok(await s.call('PUT', `/api/payroll/structure/${E[k]}`, { from_date: '2026-04-01', lines: [{ code: 'BASIC', value: basic }] })); };
  await mk('Ravi', 8000); await mk('Sonu', 4000);
});
after(async () => { await s.done(); });

test('BUG-78: payroll posts when the user already made "Salaries and Wages" (taken over) or a same-named ledger of another kind', async () => {
  const mine = ok(await s.call('POST', '/api/ledgers', { name: 'Salaries and Wages', group_id: await s.group('ie') })).id;
  ok(await s.call('POST', '/api/ledgers', { name: 'Salary Payable', group_id: await s.group('ie') }));   // wrong kind for a payable: left alone
  const r = ok(await s.call('POST', '/api/payroll/runs', { month: '2026-11' }));
  ok(await s.call('POST', `/api/payroll/runs/${r.id}/post`, { allow_unmarked: true }));
  const l = (await s.db.query(`select l.id, l.name, l.system_code from voucher_line e join ledger l on l.id = e.ledger_id join payroll_run p on p.voucher_id = e.voucher_id where p.id = $1`, [r.id])).rows;
  assert.ok(l.some((x: any) => x.id === mine && x.system_code === 'salary_exp'));
  assert.ok(l.some((x: any) => x.system_code === 'salary_pay' && x.name === 'Salary Payable (auto)'));
});

test('ESI at low wages: no employee share up to ₹176 a day, employer share shown with the reason', async () => {
  const p = ok(await s.call('GET', '/api/payroll/preview?month=2026-12'));
  const so = p.slips.find((x: any) => x.employee_id === E.Sonu).lines; const ra = p.slips.find((x: any) => x.employee_id === E.Ravi).lines;
  assert.equal(so.find((l: any) => l.code === 'ESI'), undefined); const er = so.find((l: any) => l.code === 'ESI_ER'); assert.equal(er.amount, 130); assert.match(er.name, /no employee share/);
  assert.equal(ra.find((l: any) => l.code === 'ESI').amount, 60);
});
