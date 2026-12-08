// LIC-01..08 Licences and renewals: rules (validity, states, return due dates, reminder steps, prepaid spread, score), register
// with ready types and returns, import, files, renewal workflow with approval and history, fees and penalties to the books,
// prepaid spread journal, returns marked done, inspections, Compliance Calendar and alerts, reminders log, module switched off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { validTo, stateOf, occurrences, ruleError, reminderStep, spreadTo, score, addDays } from '../server/src/lic/core.ts';
import { TYPES } from '../server/src/lic/types.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const ist = (n = 0) => new Date(Date.now() + 330 * 6e4 + n * 864e5).toISOString().slice(0, 10);
const file = (text: string, mime = 'application/pdf') => `data:${mime};base64,` + Buffer.from(text).toString('base64');

before(async () => { S = await signedIn('owner'); id.cash = await S.ledger('cash'); });
after(async () => { await S.done(); });

test('lic01.rules: validity, states, return due dates, reminder steps, prepaid spread, score', () => {
  assert.equal(validTo('2026-04-01', 12), '2027-03-31'); assert.equal(validTo('2026-01-31', 1), '2026-02-27'); assert.equal(validTo('2026-03-15', 60), '2031-03-14');
  const L = (valid_to: string | null, status = 'active', lead = 60) => ({ status, valid_to, lead_days: lead });
  assert.equal(stateOf(L('2026-12-31'), '2026-06-01').state, 'valid');
  assert.equal(stateOf(L('2026-12-31'), '2026-11-15').state, 'renew_now');
  assert.equal(stateOf(L('2026-12-31'), '2026-12-10').state, 'expiring');
  assert.equal(stateOf(L('2026-12-31'), '2027-01-02').state, 'expired');
  assert.equal(stateOf(L('2026-12-31'), '2027-01-02', { status: 'applied', applied_on: '2026-12-20' }).state, 'deemed');
  assert.equal(stateOf(L('2026-12-31'), '2027-01-02', { status: 'applied', applied_on: '2027-01-01' }).state, 'expired');
  assert.equal(stateOf(L('2026-12-31'), '2026-12-10', { status: 'applied', applied_on: '2026-12-01' }).state, 'applied');
  assert.equal(stateOf(L('2026-12-31'), '2026-12-10', { status: 'open', applied_on: null }).state, 'expiring');
  assert.equal(stateOf(L(null), '2026-12-10').state, 'lifetime'); assert.equal(stateOf(L('2026-12-31', 'surrendered'), '2026-12-10').state, 'closed'); assert.equal(stateOf(L(null, 'applied'), '2026-12-10').state, 'pending');
  assert.deepEqual(occurrences('annual', '09-30', '2026-01-01', '2027-12-31'), ['2026-09-30', '2027-09-30']);
  assert.deepEqual(occurrences('half_yearly', '06-01,12-01', '2026-01-01', '2026-12-31'), ['2026-06-01', '2026-12-01']);
  assert.deepEqual(occurrences('half_yearly', '07-31', '2026-01-01', '2026-12-31'), ['2026-01-31', '2026-07-31']);
  assert.deepEqual(occurrences('quarterly', '15', '2026-04-01', '2026-12-31'), ['2026-04-15', '2026-07-15', '2026-10-15']);
  assert.equal(occurrences('monthly', '31', '2026-02-01', '2026-02-28')[0], '2026-02-28');
  assert.deepEqual(occurrences('once', '2026-08-01', '2026-01-01', '2026-12-31'), ['2026-08-01']);
  assert.match(ruleError('annual', '9-30')!, /MM-DD/); assert.match(ruleError('monthly', '40')!, /day/); assert.equal(ruleError('annual', '02-29'), null); assert.match(ruleError('weekly', '1')!, /how often/);
  assert.equal(reminderStep(100, [60, 30, 15, 7, 0], 90), 100 <= 90 ? 90 : null); assert.equal(reminderStep(85, [60, 30, 15, 7, 0], 90), 90); assert.equal(reminderStep(20, [60, 30, 15, 7, 0], 90), 30);
  assert.equal(reminderStep(0, [60, 30, 15, 7, 0], 90), 0); assert.equal(reminderStep(-1, [60], 90), -1); assert.equal(reminderStep(-30, [60], 90), -1); assert.equal(reminderStep(-31, [60], 90), -31); assert.equal(reminderStep(null, [60], 90), null);
  assert.equal(spreadTo(3650, '2026-01-01', '2035-12-31', '2025-12-31'), 0); assert.equal(spreadTo(1200, '2026-01-01', '2026-12-31', '2027-01-05'), 1200); assert.ok(Math.abs(spreadTo(365, '2026-01-01', '2026-12-31', '2026-01-10') - 10) < 0.01);
  assert.equal(score(['valid', 'expired'], ['on_time', 'late']), 63); assert.equal(score([], []), null);
  for (const t of TYPES) { for (const r of t.returns) assert.equal(ruleError(r.freq, r.due), null, `${t.code}: ${r.title}`); assert.ok(t.lead_days >= 0 && t.lead_days <= 365); }
  assert.ok(TYPES.length >= 30); for (const k of ['FACTORY', 'CTE', 'CTO', 'FSSAI_STATE', 'FIRE', 'TRADE', 'SHOPS', 'IEC', 'BIS', 'DRUG_RETAIL', 'LM_VERIFY', 'CLRA_LIC', 'BOILER', 'PESO']) assert.ok(TYPES.some(t => t.code === k), k);
});

test('lic01.register: ready types, add with default validity and returns, own type, edit, import, duplicates', async () => {
  const T = ok(await S.call('GET', '/api/lic/types')); assert.ok(T.types.length >= 30 && T.categories.environment);
  const own = ok(await S.call('POST', '/api/lic/types', { name: 'Mining lease', code: 'mining', category: 'other', validity_months: 240, lead_days: 365, docs: 'Lease deed\nMining plan', returns: [{ title: 'Mining annual return', freq: 'annual', due: '07-01' }] }));
  assert.equal(own.code, 'X-MINING');
  await bad(S.call('POST', '/api/lic/types', { name: 'Bad', returns: [{ title: 'x', freq: 'annual', due: '13-40' }] }), /MM-DD/);
  // CTO from 1 Apr for the usual 60 months: valid to 31 Mar five years on, with the Environmental Statement added.
  id.cto = ok(await S.call('POST', '/api/lic/licences', { type_code: 'CTO', number: 'CTO/RO-THN/2026/123', site: 'Bhiwandi Plant', valid_from: '2026-04-01', owner_id: S.user, file: file('consent order'), file_name: 'CTO.pdf' })).id;
  let one = ok(await S.call('GET', '/api/lic/licences/' + id.cto)); assert.equal(one.valid_to, '2031-03-31'); assert.equal(one.state, 'valid'); assert.equal(one.title, 'Consent to Operate (air and water) - Bhiwandi Plant');
  assert.equal(one.obligations.length, 1); assert.equal(one.obligations[0].form, 'Form V'); assert.equal(one.files.length, 1); assert.equal(one.authority, 'State Pollution Control Board');
  await bad(S.call('POST', '/api/lic/licences', { type_code: 'CTO', number: 'CTO/RO-THN/2026/123', valid_from: '2026-04-01' }), /already/, 409);
  await bad(S.call('POST', '/api/lic/licences', { type_code: 'NOPE' }), /kind of licence/);
  await bad(S.call('POST', '/api/lic/licences', { type_code: 'FIRE', number: 'F1' }), /valid to/);
  // Fire NOC expiring in 10 days, trade licence expired, IEC with no expiry, a factory licence applied for.
  id.fire = ok(await S.call('POST', '/api/lic/licences', { type_code: 'FIRE', number: 'FIRE/22/889', site: 'Bhiwandi Plant', valid_from: ist(-355), valid_to: ist(10), owner_id: S.user })).id;
  id.trade = ok(await S.call('POST', '/api/lic/licences', { type_code: 'TRADE', number: 'TL-4471', site: 'Andheri Office', valid_from: ist(-370), valid_to: ist(-5) })).id;
  id.iec = ok(await S.call('POST', '/api/lic/licences', { type_code: 'IEC', number: '0316912345', no_expiry: true })).id;
  id.factory = ok(await S.call('POST', '/api/lic/licences', { type_code: 'FACTORY', site: 'Bhiwandi Plant', status: 'applied' })).id;
  id.mine = ok(await S.call('POST', '/api/lic/licences', { type_code: 'X-MINING', number: 'ML-9', valid_from: '2020-01-01', site: 'Quarry' })).id;
  const ls = ok(await S.call('GET', '/api/lic/licences')); const st = (k: string) => ls.find((x: any) => x.id === id[k]).state;
  assert.equal(st('fire'), 'expiring'); assert.equal(st('trade'), 'expired'); assert.equal(st('iec'), 'lifetime'); assert.equal(st('factory'), 'pending'); assert.equal(ls.find((x: any) => x.id === id.mine).valid_to, '2039-12-31');
  ok(await S.call('PUT', '/api/lic/licences/' + id.fire, { ...ls.find((x: any) => x.id === id.fire), capacity: 'Built-up area 4,200 sq m', lead_days: 45 }));
  assert.equal(ok(await S.call('GET', '/api/lic/licences/' + id.fire)).capacity, 'Built-up area 4,200 sq m');
  // Import: all or nothing.
  await bad(S.call('POST', '/api/lic/licences/import', { rows: [['FSSAI_STATE', '', '11526999000123', 'FSSAI', 'Bhiwandi Plant', '', '01-04-2026', '31-03-2027'], ['WHAT', 'x']] }), /Row 2: kind/);
  const im = ok(await S.call('POST', '/api/lic/licences/import', { rows: [['FSSAI_STATE', '', '11526999000123', '', 'Bhiwandi Plant', '', '01-04-2026', '31-03-2027'], ['Shops and establishment registration', 'S&E Andheri', '760331', '', 'Andheri Office', '', '', '']] }));
  assert.equal(im.added, 2);
  const fs = ok(await S.call('GET', '/api/lic/licences')).find((x: any) => x.type_code === 'FSSAI_STATE'); id.fssai = fs.id; assert.equal(fs.valid_to, '2027-03-31');
  assert.equal(ok(await S.call('GET', '/api/lic/licences/' + id.fssai)).obligations[0].form, 'Form D-1');
  await bad(S.call('DELETE', '/api/lic/types/X-MINING'), /exist/);
});

test('lic03.files: keep, download, refuse wrong kinds, remove', async () => {
  const f = ok(await S.call('POST', `/api/lic/licences/${id.fire}/files`, { kind: 'certificate', name: 'Fire AMC.pdf', file: file('amc') }));
  const g = await S.call('GET', '/api/lic/files/' + f.id); assert.equal(g.status, 200); assert.equal(String(g.headers['content-type']), 'application/pdf'); assert.equal(String(g.body), 'amc');
  await bad(S.call('POST', `/api/lic/licences/${id.fire}/files`, { kind: 'other', name: 'x.exe', file: file('MZ', 'application/x-msdownload') }), /PDF/);
  await bad(S.call('POST', `/api/lic/licences/${id.fire}/files`, { kind: 'other', name: 'x.pdf', file: file('x'.repeat(5 * 1024 * 1024 + 10)) }), /5 MB/);
  assert.equal(ok(await S.call('GET', '/api/lic/licences/' + id.fire)).files.length, 1);
  ok(await S.call('DELETE', '/api/lic/files/' + f.id)); assert.equal(ok(await S.call('GET', '/api/lic/licences/' + id.fire)).files.length, 0);
});

test('lic04.renewal: start, checklist, apply (deemed valid), approve with new validity and history, reject, one open at a time', async () => {
  const r = ok(await S.call('POST', '/api/lic/renewals', { licence_id: id.trade })); assert.match(r.number, /^LR\/\d{4}$/); id.ren = r.id;
  await bad(S.call('POST', '/api/lic/renewals', { licence_id: id.trade }), /already open/, 409);
  await bad(S.call('POST', '/api/lic/renewals', { licence_id: id.iec, kind: 'renewal' }), /no expiry/);
  const d = ok(await S.call('GET', '/api/lic/renewals/' + id.ren)); assert.ok(d.docs_needed.includes('Property tax receipt')); assert.equal(d.validity_months, 12);
  await bad(S.call('POST', `/api/lic/renewals/${id.ren}/approve`, {}), /applied/);
  await bad(S.call('PUT', '/api/lic/renewals/' + id.ren, { applied_on: ist(3) }), /future/);
  // Applied after the expiry: still expired. (The trade licence lapsed 5 days ago.)
  assert.equal(ok(await S.call('PUT', '/api/lic/renewals/' + id.ren, { docs_done: ['Property tax receipt'], applied_on: ist(-1), app_ref: 'MCGM/TL/2026/55', fee: 2500, late_fee: 300 })).status, 'applied');
  assert.equal(ok(await S.call('GET', '/api/lic/licences/' + id.trade)).state, 'expired');
  // The fire NOC renewal applied in time shows as applied.
  id.ren2 = ok(await S.call('POST', '/api/lic/renewals', { licence_id: id.fire })).id;
  ok(await S.call('PUT', '/api/lic/renewals/' + id.ren2, { applied_on: ist(-2), app_ref: 'FIRE-ACK-77' }));
  assert.equal(ok(await S.call('GET', '/api/lic/licences/' + id.fire)).state, 'applied');
  // Approve the trade licence: new period from the day after the old expiry for 12 months; old period goes to history.
  const old = ok(await S.call('GET', '/api/lic/licences/' + id.trade));
  const a = ok(await S.call('POST', `/api/lic/renewals/${id.ren}/approve`, { approved_on: ist(0), new_number: 'TL-4471/R1' }));
  assert.equal(a.valid_from, addDays(old.valid_to, 1)); assert.equal(a.valid_to, addDays(validTo(a.valid_from, 12), 0));
  const now = ok(await S.call('GET', '/api/lic/licences/' + id.trade)); assert.equal(now.number, 'TL-4471/R1'); assert.equal(now.state, 'valid'); assert.equal(now.periods.length, 1); assert.equal(now.periods[0].number, 'TL-4471');
  await bad(S.call('PUT', '/api/lic/renewals/' + id.ren, { app_ref: 'changed' }), /closed/);
  await bad(S.call('POST', `/api/lic/renewals/${id.ren}/approve`, {}), /closed/);
  // First application of the factory licence approved: it becomes active without a history row.
  const fr = ok(await S.call('POST', '/api/lic/renewals', { licence_id: id.factory })); ok(await S.call('PUT', '/api/lic/renewals/' + fr.id, { applied_on: ist(-10) }));
  ok(await S.call('POST', `/api/lic/renewals/${fr.id}/approve`, { new_number: 'FL/THN/2026/0042', new_from: ist(-1) }));
  const fac = ok(await S.call('GET', '/api/lic/licences/' + id.factory)); assert.equal(fac.status, 'active'); assert.equal(fac.periods.length, 0); assert.equal(fac.number, 'FL/THN/2026/0042'); assert.equal(fac.state, 'valid');
  // Reject and cancel.
  const x = ok(await S.call('POST', '/api/lic/renewals', { licence_id: id.cto, kind: 'amendment' }));
  await bad(S.call('POST', `/api/lic/renewals/${x.id}/reject`, {}), /made/); ok(await S.call('POST', `/api/lic/renewals/${x.id}/cancel`, { reason: 'Not needed' }));
  assert.equal(ok(await S.call('GET', '/api/lic/renewals?status=open')).length, 1);
});

test('lic05.fees: fee and late fee posted as payment, once; prepaid fee spread by journal', async () => {
  await bad(S.call('POST', `/api/lic/renewals/${id.ren}/post`, {}), /date the fee was paid/);
  ok(await S.call('PUT', '/api/lic/renewals/' + id.ren, { paid_on: ist(-1), paid_from_ledger_id: id.cash }));
  const v = ok(await S.call('POST', `/api/lic/renewals/${id.ren}/post`, {})); assert.ok(v.number);
  const lines = (await S.db.query(`select l.name, e.dr::float dr, e.cr::float cr from voucher_line e join ledger l on l.id = e.ledger_id where e.voucher_id = $1 order by l.name`, [v.id])).rows;
  assert.deepEqual(lines.map((x: any) => [x.name, x.dr, x.cr]), [['Cash', 0, 2800], ['Licence and Registration Fees', 2500, 0], ['Penalties and Compounding Fees', 300, 0]]);
  await bad(S.call('POST', `/api/lic/renewals/${id.ren}/post`, {}), /already/);
  await bad(S.call('PUT', '/api/lic/renewals/' + id.ren, { fee: 3000 }), /in the books/);
  // PESO licence renewed for five years, fee of ₹1,82,500 paid in advance: goes to Prepaid Licence Fees, then spread.
  id.peso = ok(await S.call('POST', '/api/lic/licences', { type_code: 'PESO', number: 'P/HQ/MH/15/1234', site: 'Bhiwandi Plant', valid_from: addDays(ist(-31), -1825), valid_to: ist(-31) })).id;
  const p = ok(await S.call('POST', '/api/lic/renewals', { licence_id: id.peso }));
  ok(await S.call('PUT', '/api/lic/renewals/' + p.id, { applied_on: ist(-40), fee: 182500, paid_on: ist(-40), paid_from_ledger_id: id.cash, prepaid: true }));
  ok(await S.call('POST', `/api/lic/renewals/${p.id}/approve`, { new_from: ist(-30), new_to: addDays(ist(-30), 1824) }));
  const pv = ok(await S.call('POST', `/api/lic/renewals/${p.id}/post`, {}));
  const pl = (await S.db.query(`select l.name from voucher_line e join ledger l on l.id = e.ledger_id where e.voucher_id = $1 and e.dr > 0`, [pv.id])).rows; assert.deepEqual(pl.map((x: any) => x.name), ['Prepaid Licence Fees']);
  const pp = ok(await S.call('GET', '/api/lic/prepaid?upto=' + ist(0))); const row = pp.find((x: any) => x.id === p.id); assert.ok(row.to_move > 2900 && row.to_move <= 3100, String(row.to_move));
  await bad(S.call('POST', '/api/lic/prepaid/post', { upto: ist(5) }), /today/);
  const j = ok(await S.call('POST', '/api/lic/prepaid/post', { upto: ist(0) })); assert.equal(j.amount, row.to_move);
  await bad(S.call('POST', '/api/lic/prepaid/post', { upto: ist(0) }), /Nothing/);
  const f = ok(await S.call('GET', `/api/lic/fees?from=${ist(-60)}&to=${ist(0)}`)); assert.equal(f.totals.fee, 185000); assert.equal(f.totals.late_fee, 300); assert.equal(f.not_posted, 0);
});

test('lic06.returns: due dates, mark done with reference, undo, own return, calendar shows licence items', async () => {
  const from = ist(-400), to = ist(400);
  const rs = ok(await S.call('GET', `/api/lic/returns?from=${from}&to=${to}`)); const env = rs.filter((r: any) => r.form === 'Form V'); assert.ok(env.length >= 2);
  const o = env[0]; await bad(S.call('POST', `/api/lic/obligations/${o.id}/done`, { due: '2026-09-29', done_on: ist(-1) }), /due date/);
  ok(await S.call('POST', `/api/lic/obligations/${o.id}/done`, { due: o.due, done_on: ist(-1), ref: 'ES/2026/1188' }));
  const again = ok(await S.call('GET', `/api/lic/returns?from=${from}&to=${to}`)).find((r: any) => r.id === o.id && r.due === o.due); assert.equal(again.ref, 'ES/2026/1188');
  ok(await S.call('DELETE', `/api/lic/obligations/${o.id}/done?due=${o.due}`)); ok(await S.call('POST', `/api/lic/obligations/${o.id}/done`, { due: o.due, done_on: ist(-1), ref: 'ES/2026/1188' }));
  await bad(S.call('POST', '/api/lic/obligations', { licence_id: id.cto, title: 'Stack monitoring', freq: 'monthly', due_rule: '45' }), /day/);
  id.ob = ok(await S.call('POST', '/api/lic/obligations', { licence_id: id.cto, kind: 'condition', title: 'Stack monitoring report', freq: 'monthly', due_rule: '10' })).id;
  // Compliance Calendar: renewals, expiry, returns and the reply due from LIS1 appear under "Licence".
  const cal = ok(await S.call('GET', `/api/compliance/calendar?from=${ist(-30)}&to=${ist(60)}`)); const lic = cal.items.filter((x: any) => x.area === 'Licence');
  assert.ok(lic.some((x: any) => x.title.startsWith('Stack monitoring'))); assert.ok(lic.some((x: any) => x.title === 'Fire NOC expires' && x.status === 'done'));
  ok(await S.call('DELETE', '/api/lic/obligations/' + id.ob));
});

test('lic07.inspections: notice with reply due, overdue, replied, penalty to books once', async () => {
  await bad(S.call('POST', '/api/lic/inspections', { date: ist(1), subject: 'x' }), /future/);
  id.boiler = ok(await S.call('POST', '/api/lic/licences', { type_code: 'BOILER', number: 'MR-4411', site: 'Bhiwandi Plant', valid_from: ist(-367), valid_to: ist(-2), owner_id: S.user })).id;
  const n = ok(await S.call('POST', '/api/lic/inspections', { licence_id: id.cto, kind: 'show_cause', authority: 'MPCB Sub-Regional Office', ref_no: 'MPCB/SRO/SCN/77', date: ist(-20), subject: 'Effluent above limits', reply_due: ist(-3) }));
  assert.match(n.number, /^LN\/\d{4}$/);
  let x = ok(await S.call('GET', '/api/lic/inspections')).find((i: any) => i.id === n.id); assert.equal(x.overdue, true);
  const al = ok(await S.call('GET', '/api/lic/alerts')); assert.ok(al.some((a: any) => a.code === 'lic_reply_overdue')); assert.ok(al.some((a: any) => a.code === 'lic_expired' || a.code === 'lic_expiring' || a.code === 'lic_renew_now'));
  const all = ok(await S.call('GET', '/api/alerts')); assert.ok(all.alerts.some((a: any) => a.area === 'Licences'));
  ok(await S.call('PUT', '/api/lic/inspections/' + n.id, { ...x, status: 'replied', replied_on: ist(-1), action: 'ETP upgraded, reply filed', penalty: 25000, paid_from_ledger_id: id.cash }));
  const v = ok(await S.call('POST', `/api/lic/inspections/${n.id}/post`, {})); assert.ok(v.number);
  await bad(S.call('POST', `/api/lic/inspections/${n.id}/post`, {}), /already/);
  x = ok(await S.call('GET', '/api/lic/inspections')).find((i: any) => i.id === n.id); assert.equal(x.overdue, false);
  await bad(S.call('PUT', '/api/lic/inspections/' + n.id, { ...x, penalty: 1 }), /in the books/);
});

test('lic08.dashboard: states, site score, fees, reminders logged, settings, close, module switched off', async () => {
  const d = ok(await S.call('GET', '/api/lic/dashboard')); assert.ok(d.total >= 7); assert.ok(d.sites.some((s: any) => s.site === 'Bhiwandi Plant' && s.score != null)); assert.ok(d.fees.this_year >= 0);
  ok(await S.call('PUT', '/api/lic/settings', { auto_remind: true, steps: '60, 30, 7', escalate_to: S.user }));
  assert.deepEqual(ok(await S.call('GET', '/api/lic/settings')).steps, [60, 30, 7]);
  const r = ok(await S.call('POST', '/api/lic/reminders/run', {})); assert.ok(r.sent.length >= 1); assert.ok(r.sent.every((x: any) => x.channel === 'logged'));
  assert.equal(ok(await S.call('POST', '/api/lic/reminders/run', {})).sent.length, 0);   // once per step
  assert.ok(ok(await S.call('GET', '/api/lic/reminders')).length >= 1);
  ok(await S.call('POST', `/api/lic/licences/${id.iec}/close`, { status: 'surrendered', reason: 'Business closed' }));
  assert.ok(!ok(await S.call('GET', '/api/lic/licences')).some((x: any) => x.id === id.iec)); assert.ok(ok(await S.call('GET', '/api/lic/licences?all=1')).some((x: any) => x.id === id.iec && x.state === 'closed'));
  await bad(S.call('DELETE', '/api/lic/licences/' + id.trade), /books/);
  // A role that only views cannot change licences.
  const V = await signedIn('viewer'); try { await bad(V.call('POST', '/api/lic/licences', { type_code: 'IEC', no_expiry: true }), /view/, 403); } finally { await V.done(); }
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'licences',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
  try {
    assert.equal((await S.call('GET', '/api/lic/licences')).status, 403);
    const cal = ok(await S.call('GET', `/api/compliance/calendar?from=${ist(-30)}&to=${ist(60)}`)); assert.ok(!cal.items.some((x: any) => x.area === 'Licence'));
    const a2 = ok(await S.call('GET', '/api/alerts')); assert.ok(!a2.alerts.some((a: any) => String(a.code).startsWith('lic_')));
  } finally { await S.db.query(`delete from company_module where company_id = $1 and module_key = 'licences'`, [S.company]); forget(); }
});
