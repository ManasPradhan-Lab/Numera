// TDS-03: paying the month's TDS with challan details and late interest, quarterly statement data (Form 140) and certificate summaries.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { depositDue, monthsOrPart, lateInterest, quarterOf } from '../server/src/routes/tdsreturn.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bill = (party: string, ref: string, date: string, rate: number) =>
  S.call('POST', '/api/invoices', { kind: 'purchase', date, ref_no: ref, party_id: id[party], lines: [{ item_id: id.svc, qty: 1, rate }] }).then(ok);

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' }));
  const sc = await S.group('sc');
  id.ca = ok(await S.call('POST', '/api/ledgers', { name: 'Joshi and Co', group_id: sc, gstin: '27AAPFU0939F1ZV', tds_section: 'professional' })).id;
  id.nopan = ok(await S.call('POST', '/api/ledgers', { name: 'Ravi Designs', group_id: sc, gst_treatment: 'unregistered', state_code: '27', tds_section: 'professional' })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Services', hsn: '998519', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  id.bank = (await S.db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'bank' limit 1`, [S.company])).rows[0]?.id
    ?? ok(await S.call('POST', '/api/ledgers', { name: 'HDFC Current', group_id: await S.group('bank') })).id;
});
after(async () => { await S.done(); });

test('tds.deposit rules: due by the 7th (March by 30 April); 1.5% a month or part when late', () => {
  assert.deepEqual([depositDue('2026-05'), depositDue('2026-12'), depositDue('2027-03')], ['2026-06-07', '2027-01-07', '2027-04-30']);
  assert.equal(monthsOrPart('2026-05-20', '2026-06-10'), 2);
  assert.equal(lateInterest('tds', [{ date: '2026-05-20', tax: 10000 }], '2026-05', '2026-06-07'), 0);
  assert.equal(lateInterest('tds', [{ date: '2026-05-20', tax: 10000 }], '2026-05', '2026-06-10'), 300);
  assert.deepEqual([quarterOf('2026-04').due, quarterOf('2027-01').due, quarterOf('2027-01').label], ['2026-07-31', '2027-05-31', 'Q4 2026-27']);
});

test('tds.challan: pay a month, interest if late, statement and certificates for the quarter', async () => {
  const a = await bill('ca', 'J-1', '2026-05-10', 60000), b = await bill('nopan', 'R-1', '2026-05-20', 60000), c = await bill('ca', 'J-2', '2026-06-05', 10000);
  let d = ok(await S.call('GET', '/api/tds/deposits?kind=tds&on=2026-06-10'));
  assert.deepEqual(d.pending.map((m: any) => [m.month, m.tax, m.overdue]), [['2026-05', 6000 + 12000, true], ['2026-06', 1000, false]]);
  assert.equal(d.pending[0].interest_today, Math.round(6000 * 0.015 * 2 + 12000 * 0.015 * 2));
  const pay = (body: any) => S.call('POST', '/api/tds/challans', { kind: 'tds', bank_ledger_id: id.bank, ...body });
  const low = await pay({ month: '2026-05', paid_on: '2026-06-10', bsr_code: '0510002', challan_no: '00123', interest: 0 });
  assert.equal(low.status, 400); assert.match(low.body.error, /interest of at least ₹540/);
  assert.equal((await pay({ month: '2026-05', paid_on: '2026-06-10', bsr_code: '051002', challan_no: '00123' })).status, 400);
  const ch = ok(await pay({ month: '2026-05', paid_on: '2026-06-10', bsr_code: '0510002', challan_no: '00123' }));
  assert.deepEqual([ch.tax, ch.interest, ch.entries], [18000, 540, 2]);
  assert.equal((await pay({ month: '2026-05', paid_on: '2026-06-10', bsr_code: '0510002', challan_no: '00124' })).status, 400);   // nothing left for May
  // A bill whose TDS is paid cannot change its TDS.
  const ch1 = await S.call('PUT', `/api/invoices/${a.id}`, { kind: 'purchase', date: '2026-05-10', ref_no: 'J-1', party_id: id.ca, lines: [{ item_id: id.svc, qty: 1, rate: 70000 }] });
  assert.equal(ch1.status, 409); assert.match(ch1.body.error, /already paid/);

  let st = ok(await S.call('GET', '/api/tds/statement?kind=tds&quarter=2026-04'));
  assert.equal(st.form, '140'); assert.equal(st.due, '2026-07-31');
  assert.deepEqual(st.rows.map((r: any) => [r.party, r.pan, r.tax, r.flag, !!r.challan_id]), [['Joshi and Co', 'AAPFU0939F', 6000, '', true], ['Ravi Designs', 'PANNOTAVBL', 12000, 'C', true], ['Joshi and Co', 'AAPFU0939F', 1000, '', false]]);
  assert.ok(st.problems.some((p: string) => /TAN/.test(p))); assert.ok(st.problems.some((p: string) => /1 TDS entry is not yet paid/.test(p)));
  ok(await S.call('PUT', '/api/settings/tds.tan', { value: 'PNES12345A' }));
  ok(await pay({ month: '2026-06', paid_on: '2026-07-07', bsr_code: '0510002', challan_no: '00211' }));
  st = ok(await S.call('GET', '/api/tds/statement?kind=tds&quarter=2026-04'));
  assert.deepEqual([st.challans.length, st.totals.tax, st.totals.deposited, st.problems.length], [2, 19000, 19000, 1]);   // only the no-PAN note is left
  const cert = ok(await S.call('GET', '/api/tds/certificates?kind=tds&quarter=2026-04'));
  const j = cert.parties.find((p: any) => p.party === 'Joshi and Co');
  assert.deepEqual([cert.form, j.tax, j.rows.length, j.rows[0].challan.bsr_code], ['131', 7000, 2, '0510002']);
  // Cancelling the challan's payment voucher puts the month back to unpaid.
  ok(await S.call('POST', `/api/vouchers/${(await S.db.query(`select voucher_id from tds_challan where id = $1`, [ch.id])).rows[0].voucher_id}/cancel`, { reason: 'Wrong bank' }));
  d = ok(await S.call('GET', '/api/tds/deposits?kind=tds&on=2026-07-10'));
  assert.deepEqual(d.pending.map((m: any) => m.month), ['2026-05']); assert.equal(d.challans.length, 1);
  void b; void c;
});
