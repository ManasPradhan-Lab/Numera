// GEM-01..10 Government tenders: rules (watch score, go/no-go, price build-up, EMD exemption, MSE and Make in India preference,
// ranking, LD, CRAC and payment stages, MSMED interest) and the flows: profile, watch-lists, capture and paste import, bid
// stages with checklist and EMD gates, corrigendum, tasks, results and reverse auction, EMD paid / exempt / refunded with books
// entries, GeM order with consignees and sales order, PBG as a Treasury bank guarantee, delivery, CRAC, payment with deductions
// booked, document library, competitors, dashboard, reports, alerts, module switched off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { watchScore, bestWatch, goScore, priceBuild, marginAt, emdRule, avgTurnover, eligibility, msePreference, miiPreference, rankBids, ldAmount, deliveryStage, msmedInterest, netDue, gstTds, canMove } from '../server/src/tenders/core.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const bal = async (ledger: string) => +(await S.db.query(`select (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id), 0))::float b from ledger l where l.id = $1`, [ledger])).rows[0].b;
const sys = async (code: string) => (await S.db.query(`select id from ledger where company_id = $1 and system_code = $2`, [S.company, code])).rows[0]?.id;

before(async () => {
  S = await signedIn('owner');
  id.bank = await S.ledger('cash');
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Northern Railway Stores', group_id: await S.group('sd'), state_code: '07', is_bill_wise: true })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'LED Flood Light 100W', hsn: '9405', uqc: 'NOS', gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('gem01.rules: watch score, go/no-go, price, EMD, preferences, rank, LD, CRAC stages, interest', () => {
  const w = { name: 'LED', keywords: ['led', 'flood light'], states: ['07'], sources: ['gem'], min_value: 100000, max_value: 5000000 };
  assert.equal(watchScore({ title: 'Supply of LED Flood Light 100W', state: '07', source: 'gem', value_est: 800000 }, w), 100);
  assert.equal(watchScore({ title: 'Office chairs', state: '07', source: 'gem', value_est: 800000 }, w), 0);
  assert.equal(watchScore({ title: 'LED tube lights', state: '27', source: 'cppp', value_est: 50000 }, w), 45);
  assert.deepEqual(bestWatch({ title: 'LED flood light', source: 'gem', state: '07', value_est: null }, [w]).hits, ['LED']);
  assert.deepEqual(goScore([{ name: 'a', weight: 3, mark: 5 }, { name: 'b', weight: 1, mark: 0 }]), { pct: 75, go: true });
  assert.equal(goScore([]).go, false);
  const p = priceBuild({ lines: [{ qty: 100, unit_cost: 1000 }], margin_pct: 10, freight: 5000, gst_rate: 18 });
  assert.deepEqual(p, { cost: 105000, margin: 10500, basic: 115500, gst: 20790, total: 136290, breakeven: 105000, margin_pct: 10 });
  assert.equal(marginAt(110250, 105000), 5);
  const mse = { mse: 'micro', udyam_no: 'UDYAM-DL-07-0001234', mii: 'class1', turnover: { '2023-24': 9e6, '2024-25': 12e6, '2025-26': 15e6, '2022-23': 1 } };
  assert.equal(emdRule(mse, { emd_amount: 20000, emd_exempt_ok: true }, '2026-12-01').exempt, true);
  assert.equal(emdRule(mse, { emd_amount: 20000, emd_exempt_ok: false }, '2026-12-01').due, 20000);
  assert.equal(emdRule({ startup_no: 'DIPP123', startup_to: '2026-01-01' }, { emd_amount: 5, emd_exempt_ok: true }, '2026-12-01').exempt, false);
  assert.equal(emdRule({ startup_no: 'DIPP123' }, { emd_amount: 5, emd_exempt_ok: true }, '2026-12-01').exempt, true);
  assert.equal(avgTurnover(mse), 12e6);
  const e = eligibility(mse, { min_turnover: 13e6, min_experience: 3, mii_applies: true, due_on: '2026-12-20' }, [{ title: 'GST', valid_to: '2026-12-10', required: true, have: true }]);
  assert.deepEqual(e.checks.map(c => c.ok), [false, false, true, false]); assert.equal(e.ok, false);
  assert.equal(eligibility({ startup_no: 'X' }, { min_turnover: 13e6, startup_relax: true, due_on: '2026-12-20' }, []).ok, true);
  assert.equal(msePreference(110, 100, true, false).status, 'match'); assert.equal(msePreference(116, 100, true, false).status, 'outside');
  assert.equal(msePreference(110, 100, false, false).status, 'na'); assert.equal(msePreference(110, 100, true, true).status, 'outside'); assert.equal(msePreference(99, 100, false, false).status, 'l1');
  assert.equal(miiPreference(118, 100, 'class1', false).status, 'match'); assert.equal(miiPreference(118, 100, 'class2', false).status, 'na');
  assert.deepEqual(rankBids([{ quoted: 300, tech_ok: true }, { quoted: 100, tech_ok: false }, { quoted: 200, tech_ok: true }, { quoted: 200, tech_ok: true }]).map(b => b.rank), [3, null, 1, 1]);
  assert.deepEqual(ldAmount(100000, '2026-12-01', '2026-12-09', 0.5, 10), { days: 8, weeks: 2, ld: 1000 });
  assert.equal(ldAmount(100000, '2026-01-01', '2026-12-31', 0.5, 10).ld, 10000); assert.equal(ldAmount(100000, '2026-12-01', '2026-11-30').ld, 0);
  assert.equal(deliveryStage({ delivered_on: null, crac_on: null, paid_on: null }, '2026-12-08').stage, 'to_deliver');
  assert.equal(deliveryStage({ delivered_on: '2026-12-01', crac_on: null, paid_on: null }, '2026-12-08').stage, 'crac_pending');
  assert.equal(deliveryStage({ delivered_on: '2026-11-01', crac_on: null, paid_on: null }, '2026-12-08').stage, 'crac_overdue');
  const pd = deliveryStage({ delivered_on: '2026-11-01', crac_on: '2026-11-05', paid_on: null }, '2026-12-08'); assert.equal(pd.stage, 'pay_overdue'); assert.equal(pd.pay_due, '2026-11-15'); assert.equal(pd.late, 23);
  assert.deepEqual(msmedInterest(100000, '2026-10-01', '2026-11-15', 6), { days: 0, interest: 0 });
  assert.equal(msmedInterest(100000, '2026-10-01', '2026-12-15', 6).interest, Math.round(100000 * (Math.pow(1.015, 30 / 30) - 1) * 100) / 100);
  assert.equal(netDue({ amount: 1000, gst_tds: 20, it_tds: 10, ld: 5 }), 965); assert.equal(gstTds(100000, 300000), 2000); assert.equal(gstTds(100000, 200000), 0);
  assert.equal(canMove('new', 'preparing'), null); assert.match(canMove('won', 'lost')!, /cannot/);
});

test('gem02.profile, watch-lists, capture and paste import', async () => {
  await bad(S.call('PUT', '/api/tenders/settings', { profile: { udyam_no: 'BAD' } }), /Udyam/);
  ok(await S.call('PUT', '/api/tenders/settings', { profile: { udyam_no: 'udyam-dl-07-0001234', mse: 'micro', mii: 'class1', local_pct: 62, turnover: { '2023-24': 9000000, '2024-25': 12000000, '2025-26': 15000000 }, experience_years: 6 }, crac_days: 10, pay_days: 10 }));
  const s = ok(await S.call('GET', '/api/tenders/settings')); assert.equal(s.mse_ok, true); assert.equal(s.avg_turnover, 12000000); assert.equal(s.profile.udyam_no, 'UDYAM-DL-07-0001234');
  await bad(S.call('POST', '/api/tenders/watch', { name: 'Empty', keywords: [] }), /keyword/);
  ok(await S.call('POST', '/api/tenders/watch', { name: 'LED lighting', keywords: 'led, flood light, street light', states: ['07', '09'], sources: ['gem', 'cppp'], min_value: 100000 }));
  const t = ok(await S.call('POST', '/api/tenders', { source: 'gem', ref_no: 'GEM/2026/B/7000001', title: 'Supply of LED Flood Light 100W IP66', buyer_org: 'Northern Railway', state: '07', category: 'LED Flood Light',
    value_est: 1200000, emd_amount: 24000, pbg_pct: 5, min_turnover: 3000000, min_experience: 3, due_at: '2026-12-11T15:00', opening_at: '2026-12-11T15:30' }));
  id.t1 = t.id; assert.match(t.number, /^TND\/\d{4}$/);
  await bad(S.call('POST', '/api/tenders', { source: 'gem', ref_no: 'gem/2026/b/7000001', title: 'Again' }), /already/, 409);
  await bad(S.call('POST', '/api/tenders', { title: 'X', due_at: '2026-12-11T15:00', opening_at: '2026-12-10' }), /open after/);
  const im = ok(await S.call('POST', '/api/tenders/import', { rows: [
    { 'Bid No': 'GEM/2026/B/7000001', 'Title': 'dup', 'Due Date': '20-12-2026' },
    { 'Bid No': 'CPPP/2026/55', 'Source': 'eprocure.gov.in', 'Title': 'Street light poles with LED fittings', 'Department': 'CPWD', 'Value': '₹45,00,000', 'EMD': '90,000', 'Due Date': '18-12-2026 11:00' },
    { 'Bid No': 'GEM/2026/B/7000003', 'Title': 'Office stationery', 'Department': 'Income Tax Dept', 'Due Date': '19-12-2026' },
    { 'Bid No': 'X1', 'Title': '', 'Due Date': '19-12-2026' }] }));
  assert.deepEqual([im.added, im.skipped, im.errors.length], [2, 1, 1]); assert.match(im.errors[0], /Row 5/);
  const list = ok(await S.call('GET', '/api/tenders?scope=all'));
  const cp = list.find((x: any) => x.ref_no === 'CPPP/2026/55'); assert.equal(cp.source, 'cppp'); assert.equal(cp.value_est, 4500000); assert.ok(cp.watch_score >= 50); assert.deepEqual(cp.watch_hits, ['LED lighting']);
  assert.equal(list.find((x: any) => x.ref_no === 'GEM/2026/B/7000003').watch_score, 0); id.t2 = cp.id; id.t3 = list.find((x: any) => x.ref_no === 'GEM/2026/B/7000003').id;
  assert.equal(ok(await S.call('GET', '/api/tenders/watch'))[0].matches, 2);
  ok(await S.call('POST', '/api/tenders/rescore'));
});

test('gem03-04.bid: go/no-go, library checklist, eligibility, price, gates, EMD exempt, corrigendum, tasks', async () => {
  ok(await S.call('POST', '/api/tenders/docs', { kind: 'gst', title: 'GST certificate', number: '07AAACN1234A1Z5', file: 'data:application/pdf;base64,' + Buffer.from('%PDF gst').toString('base64'), file_name: 'gst.pdf' }));
  ok(await S.call('POST', '/api/tenders/docs', { kind: 'udyam', title: 'Udyam certificate', valid_to: '2030-03-31' }));
  ok(await S.call('POST', '/api/tenders/docs', { kind: 'turnover_ca', title: 'CA turnover certificate 3 years', valid_to: '2026-12-01' }));   // expired before the due date
  const docs = ok(await S.call('GET', '/api/tenders/docs')); assert.equal(docs.length, 3); assert.ok(docs.find((d: any) => d.kind === 'turnover_ca').days_left < 0);
  const f = await S.call('GET', `/api/tenders/docs/${docs.find((d: any) => d.kind === 'gst').id}/file`); assert.equal(f.status, 200);
  const g = ok(await S.call('PUT', `/api/tenders/${id.t1}/go`, { marks: [{ name: 'Fit', weight: 3, mark: 5 }, { name: 'Margin', weight: 2, mark: 3 }] })); assert.equal(g.pct, 84); assert.equal(g.go, true);
  ok(await S.call('POST', `/api/tenders/${id.t1}/stage`, { to: 'preparing' }));
  const std = ok(await S.call('POST', `/api/tenders/${id.t1}/checklist/standard`)); assert.ok(std.lines >= 6);
  await bad(S.call('POST', `/api/tenders/${id.t1}/checklist/standard`), /already/, 409);
  let t = ok(await S.call('GET', `/api/tenders/${id.t1}`));
  assert.equal(t.emd_rule.exempt, true); assert.match(t.emd_rule.reason, /micro/);
  assert.equal(t.checklist.find((k: any) => /GST/.test(k.title)).done, true); assert.equal(t.checklist.find((k: any) => /Turnover/.test(k.title)).doc_id, null);   // expired one not attached
  assert.equal(t.eligibility.ok, false);
  await bad(S.call('POST', `/api/tenders/${id.t1}/stage`, { to: 'submitted' }), /Checklist not done/, 409);
  ok(await S.call('PUT', `/api/tenders/${id.t1}/checklist`, { lines: t.checklist.map((k: any) => ({ ...k, done: true })) }));
  await bad(S.call('POST', `/api/tenders/${id.t1}/stage`, { to: 'submitted' }), /quoted price/, 409);
  const pr = ok(await S.call('PUT', `/api/tenders/${id.t1}/price`, { lines: [{ text: 'LED 100W', qty: 500, unit_cost: 1800 }], margin_pct: 12, freight: 20000, gst_rate: 18 }));
  assert.equal(pr.cost, 920000); assert.equal(pr.quoted, 1030400); assert.equal(pr.quoted_margin, 12);
  ok(await S.call('PUT', `/api/tenders/${id.t1}/price`, { lines: [{ text: 'LED 100W', qty: 500, unit_cost: 1800 }], margin_pct: 12, freight: 20000, gst_rate: 18, quoted: 1000000 }));
  await bad(S.call('POST', `/api/tenders/${id.t1}/stage`, { to: 'submitted' }), /EMD/, 409);
  const ex = ok(await S.call('POST', '/api/tenders/security', { kind: 'emd', tender_id: id.t1, mode: 'exempt' })); assert.equal(ex.status, 'exempt'); assert.match(ex.exempt_reason, /UDYAM/);
  await bad(S.call('POST', '/api/tenders/security', { kind: 'emd', tender_id: id.t1, mode: 'online', amount: 24000, bank_ledger_id: id.bank }), /already/, 409);
  ok(await S.call('POST', `/api/tenders/${id.t1}/corrigenda`, { what: 'Bid end date extended', new_due: '2026-12-15T15:00' }));
  ok(await S.call('POST', `/api/tenders/${id.t1}/tasks`, { title: 'Get OEM authorisation', due_on: '2026-12-10' }));
  t = ok(await S.call('GET', `/api/tenders/${id.t1}`)); assert.equal(t.due_at, '2026-12-15T15:00'); assert.equal(t.corrigenda[0].old_due, '2026-12-11T15:00');
  ok(await S.call('PUT', `/api/tenders/tasks/${t.tasks[0].id}`, { done: true }));
  ok(await S.call('POST', `/api/tenders/${id.t1}/stage`, { to: 'submitted' }));
  await bad(S.call('POST', `/api/tenders/${id.t1}/stage`, { to: 'preparing' }), /cannot/, 409);
  await bad(S.call('DELETE', `/api/tenders/${id.t1}`), /not bid/, 409);
});

test('gem05-06.EMD paid and refunded in the books; results, MSE preference, reverse auction, lost', async () => {
  ok(await S.call('PUT', `/api/tenders/${id.t2}`, { source: 'cppp', ref_no: 'CPPP/2026/55', title: 'Street light poles with LED fittings', buyer_org: 'CPWD', value_est: 4500000, emd_amount: 90000, emd_exempt_ok: false, due_at: '2026-12-18T11:00' }));
  ok(await S.call('POST', `/api/tenders/${id.t2}/stage`, { to: 'preparing' }));
  ok(await S.call('PUT', `/api/tenders/${id.t2}/price`, { lines: [{ qty: 50, unit_cost: 70000 }], margin_pct: 15 }));
  await bad(S.call('POST', '/api/tenders/security', { kind: 'emd', tender_id: id.t2, mode: 'exempt' }), /Not exempt/);
  const cash0 = await bal(id.bank);
  const e = ok(await S.call('POST', '/api/tenders/security', { kind: 'emd', tender_id: id.t2, mode: 'online', bank_ledger_id: id.bank, ref_no: 'UTR123', paid_on: '2026-12-05' }));
  assert.equal(e.amount, 90000); assert.ok(e.voucher); assert.equal(await bal(id.bank), cash0 - 90000); assert.equal(await bal(await sys('emd_deposits')), 90000);
  ok(await S.call('POST', `/api/tenders/${id.t2}/stage`, { to: 'submitted' }));
  const r = ok(await S.call('PUT', `/api/tenders/${id.t2}/results`, { tech_result: 'qualified', bidders: [{ is_us: true, quoted: 4025000 }, { name: 'Bright Poles Ltd', quoted: 3600000 }, { name: 'Surya Infra', quoted: 3900000, mse: true }, { name: 'Bad Co', quoted: 3000000, tech_ok: false }] }));
  assert.deepEqual(r, { our_rank: 3, l1_value: 3600000 });
  let t = ok(await S.call('GET', `/api/tenders/${id.t2}`)); assert.equal(t.status, 'fin_open'); assert.equal(t.preference.mse.status, 'match');
  ok(await S.call('POST', `/api/tenders/${id.t2}/ra`, { our_price: 3700000, l1_price: 3550000, our_rank: 2 }));
  await bad(S.call('POST', `/api/tenders/${id.t2}/ra`, { our_price: 3800000 }), /only comes down/);
  t = ok(await S.call('GET', `/api/tenders/${id.t2}`)); assert.equal(t.status, 'ra'); assert.equal(t.ra.length, 1); assert.equal(t.quoted, 3700000);
  await bad(S.call('POST', `/api/tenders/${id.t2}/outcome`, { status: 'lost' }), /reason/);
  ok(await S.call('POST', `/api/tenders/${id.t2}/outcome`, { status: 'lost', loss_reason: 'price', note: 'L1 at 35.5 lakh' }));
  const sec = ok(await S.call('GET', '/api/tenders/security?kind=emd')); const row = sec.rows.find((x: any) => x.tender_id === id.t2); assert.equal(row.refund_due, true); assert.equal(sec.totals.held, 90000);
  await bad(S.call('POST', `/api/tenders/security/${row.id}/close`, { action: 'release' }), /refunded, forfeited/);
  const rf = ok(await S.call('POST', `/api/tenders/security/${row.id}/close`, { action: 'refund', date: '2026-12-07' })); assert.ok(rf.voucher);
  assert.equal(await bal(id.bank), cash0); assert.equal(await bal(await sys('emd_deposits')), 0);
  await bad(S.call('POST', `/api/tenders/security/${row.id}/close`, { action: 'refund' }), /already/, 409);
  const comps = ok(await S.call('GET', '/api/tenders/competitors')); assert.equal(comps.length, 3); assert.equal(comps.find((k: any) => k.name === 'Bright Poles Ltd').l1, 1);
  ok(await S.call('POST', `/api/tenders/${id.t3}/stage`, { to: 'no_go', note: 'Not our line' }));
  ok(await S.call('DELETE', `/api/tenders/${id.t3}`));
});

test('gem07-09.order, sales order, PBG in Treasury, delivery, CRAC, payment with deductions', async () => {
  const o = ok(await S.call('POST', '/api/tenders/orders', { tender_id: id.t1, kind: 'gem', order_no: 'GEMC-511687712345678', order_date: '2026-11-20', buyer_org: 'Northern Railway', buyer_ledger_id: id.cust,
    deliver_by: '2026-11-28', lines: [{ item_id: id.item, description: 'LED Flood Light 100W', qty: 500, rate: 2000, gst_rate: 18 }], consignees: [{ name: 'Sr DMM Delhi', state: '07', deliver_by: '2026-11-28', value: 600000 }, { name: 'Sr DMM Ambala', state: '06', value: 400000 }] }));
  id.o = o.id; assert.equal(o.value, 1000000); assert.equal(o.pbg_due, 50000);
  assert.equal(ok(await S.call('GET', `/api/tenders/${id.t1}`)).status, 'won');
  await bad(S.call('POST', '/api/tenders/orders', { order_no: 'GEMC-511687712345678', order_date: '2026-11-20', buyer_org: 'X', value: 1 }), /already/, 409);
  const so = ok(await S.call('POST', `/api/tenders/orders/${id.o}/sales-order`)); assert.ok(so.number);
  await bad(S.call('POST', `/api/tenders/orders/${id.o}/sales-order`), /already/, 409);
  const pbg = ok(await S.call('POST', '/api/tenders/security', { kind: 'pbg', order_id: id.o, mode: 'bg', bank_ledger_id: id.bank, ref_no: 'BG/NR/77', paid_on: '2026-11-22', valid_to: '2027-12-31', margin_pct: 10, commission: 500 }));
  assert.equal(pbg.bg, true); assert.equal(pbg.amount, 50000);
  const bg = (await S.db.query(`select status, amount::float amount from lc_bg where company_id = $1 and number = 'BG/NR/77'`, [S.company])).rows[0]; assert.deepEqual(bg, { status: 'open', amount: 50000 });
  let od = ok(await S.call('GET', `/api/tenders/orders/${id.o}`)); assert.equal(od.lines.length, 1); assert.equal(od.consignees.length, 2); assert.equal(od.sales_order, so.number);
  const delhi = od.consignees.find((g: any) => g.name === 'Sr DMM Delhi').id;
  const d = ok(await S.call('POST', '/api/tenders/deliveries', { order_id: id.o, consignee_id: delhi, invoice_no: 'INV/26/101', invoice_date: '2026-11-25', amount: 708000, taxable: 600000, delivered_on: '2026-12-02' })).id;
  await bad(S.call('POST', `/api/tenders/deliveries/${d}/payment`, { paid_amount: 1 }), /No CRAC/, 409);
  await bad(S.call('PUT', `/api/tenders/deliveries/${d}`, { crac_on: '2026-12-01' }), /before delivery/);
  ok(await S.call('PUT', `/api/tenders/deliveries/${d}`, { crac_on: '2026-12-04', crac_no: 'CRAC-998' }));
  od = ok(await S.call('GET', `/api/tenders/orders/${id.o}`)); const row = od.deliveries[0];
  assert.equal(row.crac_due, '2026-12-12'); assert.equal(row.pay_due, '2026-12-14'); assert.equal(row.late_days, 4); assert.equal(row.ld_suggested, 3000); assert.equal(row.gst_tds_suggested, 12000);
  // A journal for the invoice so the receipt has something to settle (the invoice itself is made in Sales).
  ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-11-25', narration: 'Invoice INV/26/101', lines: [{ ledger_id: id.cust, dr: 708000 }, { ledger_id: await S.ledger('cash'), cr: 708000 }] }));
  const custBefore = await bal(id.cust);
  await bad(S.call('POST', `/api/tenders/deliveries/${d}/payment`, { paid_amount: 700000, gst_tds: 12000, bank_ledger_id: id.bank }), /more than the invoice/);
  const p = ok(await S.call('POST', `/api/tenders/deliveries/${d}/payment`, { paid_on: '2026-12-07', gst_tds: 12000, it_tds: 6000, ld: 3000, bank_ledger_id: id.bank, ref_no: 'PFMS-55' }));
  assert.equal(p.paid, 687000); assert.equal(p.short, 0); assert.ok(p.voucher);
  assert.equal(await bal(id.cust), custBefore - 708000); assert.equal(await bal(await sys('gst_tds_receivable')), 12000); assert.equal(await bal(await sys('tds_receivable')), 6000); assert.equal(await bal(await sys('liquidated_damages')), 3000);
  const pay = ok(await S.call('GET', '/api/tenders/payments')); assert.equal(pay.rows.find((x: any) => x.id === d).stage, 'paid');
  ok(await S.call('DELETE', `/api/tenders/deliveries/${d}/payment`)); assert.equal(await bal(id.cust), custBefore);
  ok(await S.call('POST', `/api/tenders/deliveries/${d}/payment`, { paid_on: '2026-12-07', gst_tds: 12000, it_tds: 6000, ld: 3000, bank_ledger_id: id.bank }));
  // second consignee: delivered long ago, no CRAC: overdue, shows in alerts
  ok(await S.call('POST', '/api/tenders/deliveries', { order_id: id.o, invoice_no: 'INV/26/102', invoice_date: '2026-11-10', amount: 472000, delivered_on: '2026-11-12' }));
  await bad(S.call('POST', `/api/tenders/orders/${id.o}/status`, { status: 'closed' }), /not paid/, 409);
  const pays = ok(await S.call('GET', '/api/tenders/payments?stage=open')); assert.equal(pays.rows.length, 1); assert.equal(pays.rows[0].stage, 'crac_overdue'); assert.equal(pays.totals.crac_overdue, 472000); assert.equal(pays.by_buyer[0].buyer, 'Northern Railway');
  const pb = ok(await S.call('GET', '/api/tenders/security?kind=pbg')).rows[0];
  ok(await S.call('POST', `/api/tenders/security/${pb.id}/close`, { action: 'release', date: '2026-12-08' }));
  assert.equal((await S.db.query(`select status from lc_bg where company_id = $1 and number = 'BG/NR/77'`, [S.company])).rows[0].status, 'closed');
});

test('gem10.dashboard, reports, alerts, roles, module off', async () => {
  const d = ok(await S.call('GET', '/api/tenders/dashboard')); assert.equal(d.win_rate, 50); assert.equal(d.crac_late.length, 1); assert.ok(d.docs.some((x: any) => x.title.startsWith('CA turnover')));
  const r = ok(await S.call('GET', '/api/tenders/reports')); assert.equal(r.by_buyer.find((x: any) => x.k === 'Northern Railway').won, 1); assert.deepEqual(r.loss, [{ k: 'price', n: 1 }]);
  const al = ok(await S.call('GET', '/api/tenders/alerts')); assert.ok(al.some((a: any) => a.code === 'tender_crac_late')); assert.ok(al.some((a: any) => a.code === 'tender_docs'));
  const all = ok(await S.call('GET', '/api/alerts')); assert.ok(all.alerts.some((a: any) => a.code === 'tender_crac_late' && a.area === 'Tenders'));
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'tenders',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
  try {
    const x = await S.call('GET', '/api/tenders'); assert.equal(x.status, 403); assert.equal(x.body.module_off, 'tenders');
    assert.ok(!ok(await S.call('GET', '/api/alerts')).alerts.some((a: any) => a.area === 'Tenders'));
  } finally { await S.db.query(`delete from company_module where company_id = $1 and module_key = 'tenders'`, [S.company]); forget(); }
});
