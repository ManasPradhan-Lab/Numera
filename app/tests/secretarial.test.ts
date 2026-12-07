// CS-01..02 Company secretarial: directors, meetings with notice and quorum, minutes, registers and the MCA calendar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { boardChecks, quorumNeeded, noticeShort, dueList, fyOf } from '../server/src/routes/secretarial.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => { S = await signedIn('owner'); });
after(async () => { await S.done(); });

test('cs.rules: board gaps, quorum, notice, due dates', () => {
  assert.equal(fyOf('2026-03-31'), '2025-26'); assert.equal(fyOf('2026-04-01'), '2026-27');
  const c = boardChecks(['2025-04-10', '2025-07-05', '2025-12-01', '2026-03-20'], '2025-26', '2026-06-01');
  assert.equal(c[0].ok, true); assert.equal(c.filter(x => !x.ok).length, 1); assert.match(c[1].text, /149 days between meetings of 05-07-2025 and 01-12-2025/);
  assert.equal(boardChecks(['2025-05-01'], '2025-26', '2026-06-01')[0].ok, false);
  assert.equal(quorumNeeded('board', 3, 'pvt_ltd'), 2); assert.equal(quorumNeeded('board', 9, 'pvt_ltd'), 3); assert.equal(quorumNeeded('board', 10, 'pvt_ltd'), 4);
  assert.equal(quorumNeeded('agm', 3, 'pvt_ltd'), 2); assert.equal(quorumNeeded('agm', 3, 'public_ltd'), 5);
  assert.equal(noticeShort('board', '2026-05-01', '2026-05-08'), null); assert.deepEqual(noticeShort('board', '2026-05-03', '2026-05-08'), { clear: 5, need: 7 });
  assert.equal(noticeShort('agm', '2026-08-01', '2026-08-23'), null); assert.deepEqual(noticeShort('agm', '2026-08-02', '2026-08-23'), { clear: 20, need: 21 });
  const d = dueList('2025-26', { constitution: 'pvt_ltd', agm: { date: '2026-09-10', auditor: true }, directors: [{ id: 'x', name: 'A', din: '01234567', role: 'director', appointed_on: '2020-01-01', kyc_fy: '2024-25' }], charges: [], resolutions: [] });
  const by = (f: string) => d.find(x => x.form === f)!.due_on;
  assert.equal(by('AOC-4'), '2026-10-10'); assert.equal(by('MGT-7A'), '2026-11-09'); assert.equal(by('ADT-1'), '2026-09-25'); assert.equal(by('DPT-3'), '2026-06-30');
  assert.equal(d.some(x => x.form === 'DIR-3 KYC'), false);   // next KYC 30-06-2028, not in this year's list
  const k = dueList('2027-28', { constitution: 'pvt_ltd', agm: null, directors: [{ id: 'x', name: 'A', din: '01234567', role: 'director', appointed_on: '2020-01-01', kyc_fy: '2024-25' }], charges: [], resolutions: [] });
  assert.equal(k.find(x => x.form === 'DIR-3 KYC')!.due_on, '2028-06-30');
  assert.deepEqual(dueList('2025-26', { constitution: 'llp', directors: [], charges: [], resolutions: [] }).map(x => [x.form, x.due_on]), [['Form 11', '2026-05-30'], ['Form 8', '2026-10-30']]);
});

test('cs.directors: DIN rules, one DIN once, KMP without DIN', async () => {
  id.a = ok(await S.call('POST', '/api/cs/directors', { name: 'Anil Mehta', din: '01234567', role: 'managing_director', appointed_on: '2020-04-01', kyc_fy: '2024-25' })).id;
  id.b = ok(await S.call('POST', '/api/cs/directors', { name: 'Bina Rao', din: '07654321', role: 'director', appointed_on: '2022-06-15' })).id;
  id.c = ok(await S.call('POST', '/api/cs/directors', { name: 'Chetan Shah', din: '01111111', role: 'independent_director', appointed_on: '2026-05-10' })).id;
  assert.equal((await S.call('POST', '/api/cs/directors', { name: 'Dup', din: '01234567', role: 'director', appointed_on: '2021-01-01' })).status, 409);
  assert.equal((await S.call('POST', '/api/cs/directors', { name: 'No Din', role: 'director', appointed_on: '2021-01-01' })).status, 400);
  assert.equal((await S.call('POST', '/api/cs/directors', { name: 'Bad', din: '123', role: 'director', appointed_on: '2021-01-01' })).status, 400);
  ok(await S.call('POST', '/api/cs/directors', { name: 'Kavya Iyer', role: 'company_secretary', pan: 'abcpi1234k', appointed_on: '2023-01-01' }));
  assert.equal(ok(await S.call('GET', '/api/cs/directors')).length, 4);
});

test('cs.meetings: numbering, short notice flag, quorum, minutes within 30 days, cancel', async () => {
  const m = ok(await S.call('POST', '/api/cs/meetings', { kind: 'board', date: '2026-06-10', notice_on: '2026-06-06', agenda: [{ item: 'Adopt accounts FY 2025-26' }, { item: 'Borrow from bank', kind: 'board', mgt14: true }] }));
  assert.equal(m.number, 'BM/2026-27/1'); assert.deepEqual(m.flags, ['Notice 4 days, 7 needed']); id.m = m.id;
  assert.equal((await S.call('POST', `/api/cs/meetings/${m.id}/sign`, { minutes: 'x' })).status, 400);   // not held yet
  const q = await S.call('POST', `/api/cs/meetings/${m.id}/held`, { present: [id.a], chair: 'Anil Mehta' }); assert.equal(q.status, 400); assert.match(q.body.error, /2 directors needed, 1 present/);
  ok(await S.call('PUT', `/api/cs/meetings/${m.id}`, { short_notice: true }));
  assert.deepEqual(ok(await S.call('GET', `/api/cs/meetings/${m.id}`)).flags, []);   // short notice consented
  // Chetan was appointed 10-05-2026: in office, so three directors, quorum 2.
  assert.deepEqual(ok(await S.call('POST', `/api/cs/meetings/${m.id}/held`, { present: [id.a, id.b], chair: 'Anil Mehta' })), { quorum: 2, present: 2 });
  assert.equal((await S.call('POST', `/api/cs/meetings/${m.id}/sign`, { signed_on: '2026-06-05', minutes: 'Minutes' })).status, 400);
  assert.deepEqual(ok(await S.call('POST', `/api/cs/meetings/${m.id}/sign`, { signed_on: '2026-07-20', minutes: 'Minutes of the board' })), { late: true, days: 40 });
  assert.equal((await S.call('PUT', `/api/cs/meetings/${m.id}`, { minutes: 'changed' })).status, 400);
  const g = ok(await S.call('POST', '/api/cs/meetings', { kind: 'agm', date: '2026-09-15', notice_on: '2026-08-20', agenda: [{ item: 'Adopt accounts', kind: 'ordinary' }, { item: 'Appoint auditor', kind: 'ordinary', auditor: true }, { item: 'Alter articles', kind: 'special' }] }));
  assert.equal(g.number, 'AGM/2026-27/1'); assert.deepEqual(g.flags, []);
  assert.equal((await S.call('POST', `/api/cs/meetings/${g.id}/held`, { members_present: 1, chair: 'Anil Mehta' })).status, 400);
  ok(await S.call('POST', `/api/cs/meetings/${g.id}/held`, { members_present: 4, chair: 'Anil Mehta' })); id.g = g.id;
  const x = ok(await S.call('POST', '/api/cs/meetings', { kind: 'board', date: '2026-12-30', notice_on: '2026-12-01', agenda: [{ item: 'Budget' }] }));
  assert.equal(x.number, 'BM/2026-27/2'); assert.equal((await S.call('POST', `/api/cs/meetings/${x.id}/held`, { present: [id.a, id.b], chair: 'A' })).status, 400);   // still ahead
  ok(await S.call('POST', `/api/cs/meetings/${x.id}/cancel`, { reason: 'Moved to January' }));
  const ch = ok(await S.call('GET', '/api/cs/checks?fy=2026-27')).checks; assert.ok(ch.some((c: any) => /AGM for FY 2025-26 held on 15-09-2026/.test(c.text) && c.ok));
  assert.ok(ch.some((c: any) => /BM\/2026-27\/1: Minutes signed 40 days after/.test(c.text)));
});

test('cs.registers: members, charges with totals; ended entries drop out', async () => {
  ok(await S.call('POST', '/api/cs/registers', { kind: 'members', entry_on: '2020-04-01', party: 'Anil Mehta', data: { folio: 'F1', shares: 6000 } }));
  ok(await S.call('POST', '/api/cs/registers', { kind: 'members', entry_on: '2020-04-01', party: 'Bina Rao', data: { folio: 'F2', shares: 4000 } }));
  assert.equal((await S.call('POST', '/api/cs/registers', { kind: 'members', entry_on: '2020-04-01', party: 'X', data: {} })).status, 400);
  let r = ok(await S.call('GET', '/api/cs/registers?kind=members')); assert.deepEqual(r.totals, { shares: 10000, holders: 2 }); assert.equal(r.rows[0].data.nominal, 10);
  id.ch = ok(await S.call('POST', '/api/cs/registers', { kind: 'charges', entry_on: '2026-07-01', party: 'State Bank of India', data: { amount: 5000000, assets: 'Stock and debtors' } })).id;
  ok(await S.call('POST', '/api/cs/registers', { kind: 'charges', entry_on: '2023-01-10', party: 'HDFC Bank', data: { amount: 1200000 } }));
  r = ok(await S.call('GET', '/api/cs/registers?kind=charges')); assert.deepEqual(r.totals, { amount: 6200000, open: 2 });
  const h = r.rows.find((x: any) => x.party === 'HDFC Bank');
  ok(await S.call('PUT', `/api/cs/registers/${h.id}`, { entry_on: '2023-01-10', party: 'HDFC Bank', data: { amount: 1200000 }, ended_on: '2026-08-05' }));
  assert.deepEqual(ok(await S.call('GET', '/api/cs/registers?kind=charges')).totals, { amount: 5000000, open: 1 });
});

test('cs.calendar: dues from meetings, charges and directors; filing by SRN; not for a proprietor', async () => {
  const cal = ok(await S.call('GET', '/api/cs/calendar?fy=2025-26')); const f = (form: string) => cal.items.find((i: any) => i.form === form);
  assert.equal(f('AGM').state, 'done'); assert.equal(f('AOC-4').due_on, '2026-10-15'); assert.equal(f('MGT-7A').due_on, '2026-11-14'); assert.equal(f('ADT-1').due_on, '2026-09-30');
  assert.equal(cal.items.find((i: any) => i.form === 'CHG-1' && /State Bank/.test(i.what)).due_on, '2026-07-31');
  assert.equal(cal.items.find((i: any) => i.form === 'CHG-4').due_on, '2026-09-04');
  assert.equal(cal.items.find((i: any) => i.form === 'DIR-12').due_on, '2026-06-09');
  const m14 = cal.items.filter((i: any) => i.form === 'MGT-14').map((i: any) => i.what); assert.deepEqual(m14.sort(), ['AGM/2026-27/1: Alter articles', 'BM/2026-27/1: Borrow from bank']);
  assert.equal((await S.call('POST', '/api/cs/filings', { key: f('AOC-4').key, form: 'AOC-4', filed_on: '2026-10-12', srn: '12' })).status, 400);
  const fid = ok(await S.call('POST', '/api/cs/filings', { key: f('AOC-4').key, form: 'AOC-4', due_on: f('AOC-4').due_on, filed_on: '2026-10-12', srn: 'ab1234567', fee: 600 })).id;
  assert.equal((await S.call('POST', '/api/cs/filings', { key: 'XYZ-9|2025-26', form: 'XYZ-9', filed_on: '2026-10-05' })).status, 400);   // UX-44
  assert.equal((await S.call('POST', '/api/cs/filings', { key: f('ADT-1').key, form: 'ADT-1', filed_on: '2026-09-10', srn: 'F12345678' })).status, 400);   // UX-43: before the AGM of 15-09-2026
  ok(await S.call('POST', '/api/cs/filings', { key: f('ADT-1').key, form: 'ADT-1', filed_on: '2026-10-05', srn: 'F12345678' }));
  const c2 = ok(await S.call('GET', '/api/cs/calendar?fy=2025-26')).items; assert.equal(c2.find((i: any) => i.form === 'AOC-4').state, 'done'); assert.equal(c2.find((i: any) => i.form === 'AOC-4').filed.srn, 'AB1234567');
  assert.equal(c2.find((i: any) => i.form === 'ADT-1').state, 'late');
  ok(await S.call('DELETE', `/api/cs/filings/${fid}`));
  const s = ok(await S.call('GET', '/api/cs/summary')); assert.equal(s.applies, true); assert.equal(s.directors, 3);
  await S.db.query(`update company set constitution = 'proprietor' where id = $1`, [S.company]);
  assert.equal(ok(await S.call('GET', '/api/cs/summary')).applies, false);
  assert.equal((await S.call('POST', '/api/cs/meetings', { kind: 'board', date: '2026-06-10', agenda: [{ item: 'x' }] })).status, 400);
  await S.db.query(`update company set constitution = 'pvt_ltd' where id = $1`, [S.company]);
});
