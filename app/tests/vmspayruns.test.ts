// VMS-07 Payment runs: proposal (MSME 45-day first, overdue, due; held bills and blocked suppliers out; advances set off; cash limit),
// maker-checker approval making one payment per supplier and an e-payment batch; the supplier sees the scheduled payment.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { planRun, dueOf } from '../server/src/vms/payruns.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
let other: (m: string, u: string, p?: any) => Promise<{ status: number; body: any }>;
const bill = (sup: string, name: string, date: string, due: string, amount: number) => S.call('POST', '/api/vouchers', { type: 'journal', date, narration: `Bill ${name}`,
  lines: [{ ledger_id: id.exp, dr: amount }, { ledger_id: id[sup], cr: amount, bills: [{ ref_type: 'new', bill_name: name, due_date: due, amount }] }] });

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  const tenant = (await S.db.query(`select tenant_id from company where id = $1`, [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,'Checker') returning id`, [tenant, `chk${Date.now()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='accountant'))`, [u, S.company]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  other = async (method, url, payload) => { const r = await S.app.inject({ method: method as any, url, payload, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
  const sc = await S.group('sc');
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Run Bank', group_id: await S.group('bank'), opening: 1000000, opening_dc: 'Dr', bank: { acno: '50200012345678', ifsc: 'HDFC0001234' } })).id;
  id.exp = ok(await S.call('POST', '/api/ledgers', { name: 'Run Purchases', group_id: await S.group('pur') })).id;
  id.M = ok(await S.call('POST', '/api/ledgers', { name: 'Mini Tools', group_id: sc, is_bill_wise: true, msme_type: 'micro', udyam_no: 'UDYAM-MH-26-0054321', bank: { acno: '11112222333', ifsc: 'SBIN0001111' } })).id;
  id.N = ok(await S.call('POST', '/api/ledgers', { name: 'Nova Metals', group_id: sc, is_bill_wise: true, bank: { acno: '44445555666', ifsc: 'ICIC0002222' } })).id;
  id.X = ok(await S.call('POST', '/api/ledgers', { name: 'Xeno Traders', group_id: sc, is_bill_wise: true, bank: { acno: '77778888999', ifsc: 'UTIB0003333' } })).id;
  ok(await bill('M', 'M-1', day(-50), day(10), 10000));
  ok(await bill('N', 'N-1', day(-40), day(-10), 20000)); ok(await bill('N', 'N-2', day(-5), day(5), 15000)); ok(await bill('N', 'N-3', day(-1), day(40), 9000));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: day(-30), lines: [{ ledger_id: id.N, dr: 5000, bills: [{ ref_type: 'advance', bill_name: 'ADV-N', amount: 5000 }] }, { ledger_id: id.bank, cr: 5000 }] }));
  ok(await bill('X', 'X-1', day(-20), day(-1), 7000));
  await S.db.query(`insert into vendor_profile (company_id, ledger_id, status, blocked_reason) values ($1,$2,'blocked','GSTIN cancelled') on conflict (company_id, ledger_id) do update set status = 'blocked', blocked_reason = 'GSTIN cancelled'`, [S.company, id.X]);
  // a purchase bill on payment hold (VMS-04)
  id.item = ok(await S.call('POST', '/api/items', { name: 'Run Item', hsn: '8481', uqc: 'NOS', gst_rate: 18 })).id;
  const pb = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: day(-15), party_id: id.N, ref_no: 'N-H', lines: [{ item_id: id.item, qty: 1, rate: 1000 }] }));
  ok(await S.call('POST', '/api/vms/holds', { voucher_id: pb.id, reason: 'Short supply' }));
});
after(async () => { await S.done(); });

test('vms07.rules: MSME due at most 45 days; priority, holds, blocks, advances, cash limit', () => {
  assert.equal(dueOf({ msme: true, bill_date: '2026-10-01', due_date: '2026-12-31' }), '2026-11-15'); assert.equal(dueOf({ msme: false, bill_date: '2026-10-01', due_date: null }), '2026-10-01');
  const B = (o: any) => ({ ledger_id: 'n', supplier: 'N', msme: false, bill_date: '2026-11-01', due_date: '2026-12-05', amount: 100, ...o });
  const p = planRun([B({ bill_name: 'c', due_date: '2026-12-09' }), B({ bill_name: 'b' }), B({ ledger_id: 'm', msme: true, bill_name: 'a', bill_date: '2026-10-25', due_date: '2027-01-30' }), B({ bill_name: 'h', held: 'On payment hold' }), B({ bill_name: 'late', due_date: '2027-02-01' })],
    { n: 30 }, { date: '2026-12-08', due_by: '2026-12-15', cash_limit: 180 });
  assert.deepEqual(p.lines.map(l => [l.bill_name, l.priority, l.include]), [['a', 1, true], ['b', 2, true], ['h', 2, false], ['c', 3, false]]);
  assert.equal(p.lines[1].advance, 30); assert.equal(p.totals.cash, 170); assert.equal(p.totals.advance, 30); assert.equal(p.totals.left_out, 2);
  assert.match(p.lines[3].reason!, /cash limit/);
});

test('vms07.run: proposal, maker-checker, vouchers per supplier with advance set off, e-payment batch, supplier sees it', async () => {
  const pr = ok(await S.call('POST', '/api/vms/pay-runs/propose', { date: T, due_by: day(7) }));
  const by = Object.fromEntries(pr.lines.map((l: any) => [l.bill_name, l]));
  assert.deepEqual(pr.lines.map((l: any) => l.bill_name), ['M-1', 'N-H', 'N-1', 'X-1', 'N-2']);                  // MSME, then overdue by due date (N-H was due on its bill date), then due; N-3 not due
  assert.equal(by['M-1'].due, day(-5)); assert.equal(by['N-1'].advance, 5000); assert.equal(by['X-1'].reason, 'Supplier blocked'); assert.equal(by['N-H'].reason, 'On payment hold');
  assert.equal(pr.totals.cash, 40000); assert.equal(pr.totals.msme, 10000);
  const run = ok(await S.call('POST', '/api/vms/pay-runs', { date: T, due_by: day(7), bank_ledger_id: id.bank, cash_limit: 30000 }));
  assert.equal(run.totals.cash, 25000); assert.match(run.number, /^PR\/0001$/);
  const d = ok(await S.call('GET', `/api/vms/pay-runs/${run.id}`)); const n2 = d.lines.find((l: any) => l.bill_name === 'N-2'); assert.equal(n2.include, false); assert.match(n2.reason, /cash limit/);
  assert.equal((await S.call('PUT', `/api/vms/pay-runs/${run.id}/lines/${d.lines.find((l: any) => l.bill_name === 'N-H').id}`, { include: true })).status, 400);   // held
  assert.equal((await S.call('POST', `/api/vms/pay-runs/${run.id}/approve`, {})).status, 403);                    // maker cannot approve
  const ap = ok(await other('POST', `/api/vms/pay-runs/${run.id}/approve`, {}));
  assert.equal(ap.vouchers.length, 2); assert.deepEqual(ap.vouchers.map((v: any) => v.amount).sort(), [10000, 15000]); assert.equal(ap.failed.length, 0); assert.ok(ap.batch);
  const items = (await S.db.query(`select i.amount::float amount, i.acno from epay_item i where i.batch_id = $1 order by i.amount`, [ap.batch_id])).rows; assert.deepEqual(items.map((i: any) => i.amount), [10000, 15000]);
  const pend = (await S.call('GET', `/api/ledgers/${id.N}/pending-bills`)).body; const names = (pend.bills ?? pend).map((b: any) => b.bill_name);
  assert.ok(!names.includes('N-1') && !names.includes('ADV-N') && names.includes('N-2'), JSON.stringify(names));
  assert.equal((await other('POST', `/api/vms/pay-runs/${run.id}/approve`, {})).status, 409);
  // the next proposal no longer has the paid bills
  const next = ok(await S.call('POST', '/api/vms/pay-runs/propose', { date: T, due_by: day(7) })); assert.ok(!next.lines.some((l: any) => ['M-1', 'N-1'].includes(l.bill_name)));
  // the supplier sees it in its portal
  const inv = ok(await S.call('POST', '/api/vendor-logins', { ledger_id: id.N, email: 'ac@nova.in', name: 'Accounts' })); ok(await S.call('POST', `/api/vp/invite/${inv.invite_token}`, { password: 'NovaPay@2026x' }));
  const lg = await S.app.inject({ method: 'POST', url: '/api/vp/login', payload: { email: 'ac@nova.in', password: 'NovaPay@2026x' } });
  const sp = await S.app.inject({ method: 'GET', url: '/api/vp/scheduled-payments', headers: { cookie: String(lg.headers['set-cookie']).split(';')[0] } }); const rows = JSON.parse(sp.body);
  assert.equal(rows.length, 1); assert.equal(rows[0].bill_name, 'N-1'); assert.equal(rows[0].amount, 15000); assert.equal(rows[0].advance, 5000); assert.equal(rows[0].status, 'queued');
});
