// EXM-01..04 Exports and imports: LUT, shipping bills, incentives, EDPMS / IDPMS tracking, Advance and EPCG licences.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { fyOf, realisation } from '../server/src/routes/exim.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bal = async (name: string) => (await S.db.query(`select coalesce(sum(b.dr - b.cr),0)::float b from book_line b join ledger l on l.id = b.ledger_id where l.company_id = $1 and l.name = $2`, [S.company, name])).rows[0].b;
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.us = ok(await S.call('POST', '/api/ledgers', { name: 'Atlantic Home Inc', group_id: await S.group('sd'), currency: 'USD', gst_treatment: 'overseas', state_code: '96', is_bill_wise: true })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'EEFC Bank', group_id: await S.group('bank') })).id;
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Shenzhen Tools Ltd', group_id: await S.group('sc'), gst_treatment: 'overseas' })).id;
  id.item = ok(await S.call('POST', '/api/items', { name: 'Brass Lamp', hsn: '7418', uqc: 'NOS', gst_rate: 12 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.item, qty: 1000, rate: 400 }));
  ok(await S.call('PUT', '/api/fx/rates', { currency: 'USD', on_date: '2026-05-01', rate: 84 }));
  id.inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.us, lut: true, lines: [{ item_id: id.item, qty: 200, rate: 10 }] })).id;   // USD 2,000
});
after(async () => { await S.done(); });

test('exim.calc: FY label and proceeds status', () => {
  assert.equal(fyOf('2026-05-10'), '2026-27'); assert.equal(fyOf('2027-03-31'), '2026-27'); assert.equal(fyOf('2027-04-01'), '2027-28');
  assert.equal(realisation(2000, 2000, [{ amount_fc: 2000 }], '2027-01-01', '2026-06-01').state, 'realised');
  assert.equal(realisation(2000, 2000, [{ amount_fc: 500 }], '2026-05-01', '2026-06-01').state, 'overdue');
  assert.equal(realisation(2000, 2000, [], '2026-06-20', '2026-06-01').state, 'due_soon');
});

test('exim.lut: LUT for the year, refused without an ARN', async () => {
  assert.equal((await S.call('POST', '/api/exim/lut', { arn: '', filed_on: '2026-03-25' })).status, 400);
  const r = ok(await S.call('POST', '/api/exim/lut', { arn: 'AD270326123456X', filed_on: '2026-03-25', fy: '2026-27' }));
  assert.equal(r.fy, '2026-27'); const l = ok(await S.call('GET', '/api/exim/lut'));
  assert.equal(l.luts[0].valid_from, '2026-04-01'); assert.equal(l.luts[0].valid_to, '2027-03-31');
  ok(await S.call('POST', '/api/exim/lut', { arn: 'AD270326999999X', filed_on: '2026-03-26', fy: '2026-27' }));   // re-filed: one row per year
  assert.equal(ok(await S.call('GET', '/api/exim/lut')).luts.length, 1);
});

test('exim.sb: shipping bill on the export invoice, FOB from the invoice, 9-month realisation date, packing list', async () => {
  const ex = ok(await S.call('GET', '/api/exim/exports')); const inv = ex.find((r: any) => r.voucher_id === id.inv);
  assert.equal(inv.id, null); assert.equal(inv.invoice_fc, 2000); assert.equal(inv.currency, 'USD');
  assert.equal((await S.call('POST', '/api/exim/shipping-bills', { voucher_id: id.inv, sb_no: '7712345', sb_date: '2026-05-12', port_code: 'NSA' })).status, 400);
  assert.equal((await S.call('POST', '/api/exim/shipping-bills', { voucher_id: id.inv, sb_no: '7712345', sb_date: '2026-05-01', port_code: 'INNSA1' })).status, 400);   // before invoice
  const r = ok(await S.call('POST', '/api/exim/shipping-bills', { voucher_id: id.inv, sb_no: '7712345', sb_date: '2026-05-12', leo_date: '2026-05-13', port_code: 'innsa1', exch_rate: 83.5,
    scheme: 'both', rodtep_pct: 1.5, drawback_pct: 2, packages: [{ marks: 'AHI/1-20', description: '20 cartons brass lamps', qty: 200, net_kg: 180, gross_kg: 210 }, {}] }));
  assert.equal(r.fob_inr, 167000); assert.equal(r.realise_by, '2027-02-12'); id.sb = r.id;
  const sb = ok(await S.call('GET', '/api/exim/shipping-bills/' + id.sb));
  assert.equal(sb.port_code, 'INNSA1'); assert.equal(sb.packages.length, 1); assert.equal(sb.rodtep_amount, 2505); assert.equal(sb.drawback_amount, 3340);
  assert.equal(sb.state, 'open'); assert.equal(sb.pending_fc, 2000);
});

test('exim.incentive: RoDTEP and drawback booked as income, drawback received in bank, RoDTEP used for duty', async () => {
  const a = ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb}/accrue`, {}));
  assert.ok(a.number); assert.equal(await bal('Export Incentives'), -5845);
  assert.equal(await bal('RoDTEP Receivable'), 2505); assert.equal(await bal('Duty Drawback Receivable'), 3340);
  assert.equal((await S.call('POST', `/api/exim/shipping-bills/${id.sb}/accrue`, {})).status, 409);
  assert.equal((await S.call('POST', '/api/exim/shipping-bills', { voucher_id: id.inv, sb_no: '7712345', sb_date: '2026-05-12', port_code: 'INNSA1', exch_rate: 83.5, scheme: 'both', rodtep_pct: 2, drawback_pct: 2 })).status, 400);
  assert.equal((await S.call('POST', `/api/exim/shipping-bills/${id.sb}/receive`, { kind: 'drawback', amount: 4000, date: '2026-06-10', bank_ledger_id: id.bank })).status, 400);
  ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb}/receive`, { kind: 'drawback', amount: 3340, date: '2026-06-10', bank_ledger_id: id.bank }));
  ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb}/receive`, { kind: 'rodtep', amount: 1000, date: '2026-06-15' }));
  assert.equal(await bal('Duty Drawback Receivable'), 0); assert.equal(await bal('RoDTEP Receivable'), 1505); assert.equal(await bal('EEFC Bank'), 3340);
  const t = ok(await S.call('GET', '/api/exim/incentives')).totals; assert.equal(t.drawback_received, 3340); assert.equal(t.rodtep_received, 1000); assert.equal(t.to_book, 0);
});

test('exim.edpms: proceeds realised in parts with IRM, closed when the full value comes in', async () => {
  assert.equal((await S.call('POST', `/api/exim/shipping-bills/${id.sb}/realise`, { amount_fc: 1200, date: '2026-07-01' })).status, 400);   // no IRM
  assert.equal((await S.call('POST', `/api/exim/shipping-bills/${id.sb}/realise`, { amount_fc: 2500, date: '2026-07-01', irm: 'IRM001' })).status, 400);
  const p = ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb}/realise`, { amount_fc: 1200, date: '2026-07-01', irm: 'IRM001', inr: 100200 }));
  assert.equal(p.pending_fc, 800); assert.notEqual(p.state, 'realised');
  const f = ok(await S.call('POST', `/api/exim/shipping-bills/${id.sb}/realise`, { amount_fc: 800, date: '2026-08-01', irm: 'IRM002', brc: 'BRC-2026-77' }));
  assert.equal(f.state, 'realised'); assert.equal(ok(await S.call('GET', '/api/exim/shipping-bills/' + id.sb)).edpms_status, 'closed');
});

test('exim.idpms: import payments against a bill of entry, due in 6 months, closed when paid', async () => {
  const bill = ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-09-10', ref_no: 'SZ-88', party_id: id.sup, lines: [{ item_id: id.item, qty: 50, rate: 800 }] })).id;
  ok(await S.call('POST', '/api/bills-of-entry', { be_no: '5512345', be_date: '2026-09-18', port_code: 'INNSA1', purchase_id: bill, pay_ledger_id: id.bank, lines: [{ description: 'Lamp parts', hsn: '7418', assessable: 40000, bcd_rate: 10, igst_rate: 18 }] }));
  const be = ok(await S.call('GET', '/api/exim/imports'))[0]; assert.equal(be.state, 'not_set');
  assert.equal((await S.call('POST', `/api/exim/imports/${be.id}/payments`, { amount_fc: 100, date: '2026-10-01' })).status, 400);
  assert.equal(ok(await S.call('PUT', `/api/exim/imports/${be.id}`, { currency: 'usd', invoice_fc: 480 })).pay_by, '2027-03-18');
  ok(await S.call('POST', `/api/exim/imports/${be.id}/payments`, { amount_fc: 300, date: '2026-10-01', ref: 'SWIFT1' }));
  assert.equal((await S.call('POST', `/api/exim/imports/${be.id}/payments`, { amount_fc: 300, date: '2026-10-05' })).status, 400);
  assert.equal(ok(await S.call('POST', `/api/exim/imports/${be.id}/payments`, { amount_fc: 180, date: '2026-10-05' })).closed, true);
  const x = ok(await S.call('GET', '/api/exim/imports'))[0]; assert.equal(x.state, 'paid'); assert.equal(x.idpms_status, 'closed'); assert.equal(x.payments.length, 2);
});

test('exim.licence: EPCG obligation 6x duty saved, exports count towards it, redeem only when met', async () => {
  const e = ok(await S.call('POST', '/api/exim/licences', { kind: 'epcg', number: '0330012345', issued_on: '2026-04-15', duty_saved: 50000 }));
  assert.equal(e.obligation, 300000); assert.equal(e.obligation_until, '2032-04-15');
  const a = ok(await S.call('POST', '/api/exim/licences', { kind: 'advance', number: '0310055555', issued_on: '2026-04-20', obligation: 150000 }));
  ok(await S.call('POST', `/api/exim/licences/${a.id}/imports`, { date: '2026-05-01', item: 'Brass ingots', value: 90000, duty_saved: 12000 }));
  assert.equal((await S.call('POST', '/api/exim/licences', { kind: 'advance', number: '0310055555', issued_on: '2026-04-20', obligation: 1 })).status, 409);
  ok(await S.call('POST', '/api/exim/shipping-bills', { voucher_id: id.inv, sb_no: '7712345', sb_date: '2026-05-12', port_code: 'INNSA1', exch_rate: 83.5, scheme: 'both', rodtep_pct: 1.5, drawback_pct: 2, licence_id: a.id }));
  const L = ok(await S.call('GET', '/api/exim/licences')); const adv = L.find((x: any) => x.id === a.id);
  assert.equal(adv.fulfilled, 167000); assert.equal(adv.state, 'met'); assert.equal(adv.duty_saved, 12000);
  assert.equal((await S.call('POST', `/api/exim/licences/${e.id}/close`, {})).status, 400);
  ok(await S.call('POST', `/api/exim/licences/${a.id}/close`, { date: '2026-09-30' }));
  const s = ok(await S.call('GET', '/api/exim/summary')); assert.equal(s.licences_open, 1); assert.equal(s.lut.fy, '2026-27');
});

test('exim.roles: viewer reads, cannot write', async () => {
  const V = await signedIn('viewer');
  try { ok(await V.call('GET', '/api/exim/exports')); assert.equal((await V.call('POST', '/api/exim/lut', { arn: 'AD270326123456X', filed_on: '2026-03-25' })).status, 403); }
  finally { await V.done(); }
});
