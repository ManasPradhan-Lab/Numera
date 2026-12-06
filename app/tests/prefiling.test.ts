// AI-09 Pre-filing auditor: one verdict before GSTR-1 or 3B, with invoice-level checks and one-click fixes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const audit = async (ret = 'gstr1') => ok(await S.call('GET', `/api/gst/audit?period=2026-10&ret=${ret}`));
const issue = (r: any, code: string) => r.issues.find((i: any) => i.code === code);
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01', einvoice_on: true }));
  id.buyer = ok(await S.call('POST', '/api/ledgers', { name: 'Kiran Builders', group_id: await S.group('sd'), gstin: '27AAACK1234Q1ZD', state_code: '27', gst_reg_type: 'regular', contact: { address: 'Plot 4, Hadapsar', city: 'Pune', pin: '411028' } })).id;
  ok(await S.call('PUT', '/api/company/profile', { name: 'Test Traders', legal_name: 'Test Traders Pvt Ltd', address: { line1: '12 MG Road', city: 'Pune', pin: '411001' } }));
  // Cement still at 28% after 22-09-2025 (it is 18%).
  id.cement = ok(await S.call('POST', '/api/items', { name: 'Cement OPC 53 Grade', hsn: '2523', uqc: 'BAG', gst_rate: 28, is_service: false })).id;
  ok(await S.call('PUT', '/api/settings/inv.allow_negative_stock', { value: true }));
  for (const d of ['2026-10-05', '2026-10-08', '2026-10-20']) id[d] = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: d, party_id: id.buyer, lines: [{ item_id: id.cement, qty: 10, rate: 350 }] }));
  // A gap: the third invoice's number moved two on.
  const n = id['2026-10-20'].number as string; const m = /^(.*?)(\d+)$/.exec(n)!;
  await S.db.query('update voucher set number = $2 where id = $1', [id['2026-10-20'].id, m[1] + String(+m[2] + 2).padStart(m[2].length, '0')]);
  // September's GSTR-1 was filed on 10-10; a September invoice entered now goes into October's return.
  await S.db.query(`insert into compliance_done (company_id, key, done_on) values ($1, 'GSTR1|27AABCS1234F1ZR|2026-09', '2026-10-10')`, [S.company]);
  id.sep = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-28', party_id: id.buyer, lines: [{ item_id: id.cement, qty: 2, rate: 350 }] }));
});
after(async () => { await S.done(); });

test('prefiling: GSTR-1 verdict with rate, IRN, number gap and late-entry checks', async () => {
  const r = await audit();
  assert.equal(r.verdict, 'not_ready');
  assert.equal(issue(r, 'line_rate_law').rows.length, 3); assert.match(issue(r, 'line_rate_law').rows[0].detail, /charged 28%; No. 9\/2025-CT\(Rate\), Schedule II lists 18%/);
  assert.equal(issue(r, 'irn_missing').rows.length, 3);
  assert.equal(issue(r, 'number_gap').rows.length, 1); assert.match(issue(r, 'number_gap').rows[0].name, /2 numbers missing/);
  assert.deepEqual(issue(r, 'after_filing').rows.map((x: any) => x.ref), [id.sep.number]);
  assert.equal(issue(r, 'no_2b'), undefined);   // 2B is for 3B only
  // One-click fixes: the item's rate in force, then the IRNs.
  const fixRate = issue(r, 'item_rate_law').actions[0]; assert.equal(fixRate.post, '/api/hsn/apply');
  assert.equal(ok(await S.call('POST', fixRate.post, fixRate.body)).updated, 1);
  const irn = issue(r, 'irn_missing').actions[0]; const g = ok(await S.call('POST', irn.post, irn.body)); assert.ok(g.results.every((x: any) => x.ok), JSON.stringify(g.results));
  const r2 = await audit();
  assert.equal(issue(r2, 'item_rate_law'), undefined); assert.equal(issue(r2, 'irn_missing'), undefined);
  assert.equal(issue(r2, 'line_rate_law').rows.length, 3);    // the invoices still carry 28%: correct them or issue notes
});

test('prefiling: GSTR-3B asks for the 2B before credit is claimed', async () => {
  const r = await audit('gstr3b');
  assert.ok(issue(r, 'no_2b')); assert.equal(issue(r, 'number_gap'), undefined);
  assert.ok(issue(r, 'swing'));
});
