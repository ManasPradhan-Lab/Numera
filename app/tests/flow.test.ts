// FLW-01..05 day-to-day flow: delivery addresses (Bill to / Ship to) on orders and invoices, e-invoice ShipDtls and
// e-way bill "Bill to - Ship to"; voucher print data for receipts, payments and journals; the pending bill a receipt settles.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const d: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('PUT', '/api/company/profile', { name: 'Api Test Co', legal_name: 'Api Test Co Pvt Ltd', constitution: 'pvt_ltd', state_code: '27', pan: 'AABCS1234F',
    address: { line1: 'Plot 14, MIDC', line2: 'Bhosari', city: 'Pune', pin: '411026' } }));
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01', einvoice_on: true }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('cus', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5', is_bill_wise: true, credit_days: 30, contact: { address: '12 FC Road', city: 'Pune', pin: '411004' } });
  await mk('oth', 'Kale Interiors', 'sd', { gstin: '27AAACK1234Q1Z1', is_bill_wise: true });
  await mk('sup', 'Mehta Cement Agency', 'sc', { gstin: '27AAFFM5678L1Z9', is_bill_wise: true });
  await mk('bank', 'HDFC Current', 'bank', { bank: { acno: '5020001', ifsc: 'HDFC0000123' } });
  await mk('rent', 'Office Rent', 'ie');
  await mk('cap', 'Owner Capital', 'cap', { opening: 500000, opening_dc: 'Cr' });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile 600x600', hsn: '69072100', uqc: 'BOX', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 500, rate: 600 }));
});
after(async () => { await S.done(); });

test('flw04: delivery addresses are kept on the party, checked, and one is the default', async () => {
  const bad = async (b: any, re: RegExp) => { const r = await S.call('POST', `/api/ledgers/${id.cus}/addresses`, b); assert.equal(r.status, 400, JSON.stringify(r.body)); assert.match(r.body.error, re); };
  await bad({ line1: 'x', city: 'Pune', pin: '411001', state_code: '27' }, /short name/);
  await bad({ label: 'A', line1: 'x', city: 'Pune', pin: '011001', state_code: '27' }, /PIN/);
  await bad({ label: 'A', line1: 'x', city: 'Panaji', pin: '403001', state_code: '30', gstin: '27AAACP1234Q1Z8' }, /state 27/);
  id.site = ok(await S.call('POST', `/api/ledgers/${id.cus}/addresses`, { label: 'Hinjewadi site', name: 'Patil Constructions Site Office', line1: 'Survey 45, Phase 2', line2: 'Hinjewadi', city: 'Pune', pin: '411057', state_code: '27', is_default: true })).id;
  id.goa = ok(await S.call('POST', `/api/ledgers/${id.cus}/addresses`, { label: 'Goa project', line1: 'Panjim Road', city: 'Panaji', pin: '403001', state_code: '30', is_default: true })).id;
  assert.equal((await S.call('POST', `/api/ledgers/${id.cus}/addresses`, { label: 'goa PROJECT', line1: 'x', city: 'Panaji', pin: '403001', state_code: '30' })).status, 409);
  let list = ok(await S.call('GET', `/api/ledgers/${id.cus}/addresses`));
  assert.deepEqual(list.map((a: any) => [a.label, a.is_default]), [['Goa project', true], ['Hinjewadi site', false]]);   // only one default
  ok(await S.call('PUT', `/api/party-addresses/${id.site}`, { label: 'Hinjewadi site', name: 'Patil Constructions Site Office', line1: 'Survey 45, Phase 2', line2: 'Hinjewadi', city: 'Pune', pin: '411057', state_code: '27', is_default: true }));
  list = ok(await S.call('GET', `/api/ledgers/${id.cus}/addresses`));
  assert.equal(list[0].label, 'Hinjewadi site'); assert.equal(list.filter((a: any) => a.is_default).length, 1);
  ok(await S.call('DELETE', `/api/party-addresses/${id.goa}`));
  assert.equal(ok(await S.call('GET', `/api/ledgers/${id.cus}/addresses`)).length, 1);
});

test('flw01: "Make Invoice" pulls the order\'s pending lines; the ship-to address is copied onto the order and the invoice; another party\'s address is refused', async () => {
  const wrong = await S.call('POST', '/api/orders', { kind: 'sales_order', date: '2026-05-04', party_id: id.oth, ship_to_id: id.site, lines: [{ item_id: id.tile, qty: 10, rate: 800 }] });
  assert.equal(wrong.status, 400); assert.match(wrong.body.error, /Patil Constructions, not of this party/);
  d.so = ok(await S.call('POST', '/api/orders', { kind: 'sales_order', date: '2026-05-04', party_id: id.cus, ship_to_id: id.site, lines: [{ item_id: id.tile, qty: 40, rate: 800 }] }));
  const so = ok(await S.call('GET', '/api/orders/' + d.so.id));
  assert.equal(so.doc.ship_to.label, 'Hinjewadi site'); assert.equal(so.doc.ship_to.pin, '411057'); assert.equal(so.doc.ship_to.name, 'Patil Constructions Site Office');
  // FLW-01 "Make Invoice": the order's pending lines are pulled into the invoice, with the same ship-to.
  const pend = ok(await S.call('GET', `/api/orders/pending?for=sales&party_id=${id.cus}`)).filter((x: any) => x.doc_id === d.so.id);
  assert.equal(pend.length, 1); assert.equal(pend[0].left, 40);
  d.inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-06', party_id: id.cus, ship_to_id: id.site, lines: pend.map((x: any) => ({ item_id: id.tile, qty: x.left, rate: x.rate, from_doc_id: x.doc_id, from_line_no: x.line_no })) }));
  const inv = ok(await S.call('GET', '/api/invoices/' + d.inv.id));
  assert.equal(inv.doc.ship_to.city, 'Pune'); assert.equal(inv.doc.ship_to.address, 'Survey 45, Phase 2, Hinjewadi');
  assert.equal(ok(await S.call('GET', '/api/orders/' + d.so.id)).state, 'Completed');
  // Changing the address later does not change the invoice already made (it keeps its copy).
  ok(await S.call('PUT', `/api/party-addresses/${id.site}`, { label: 'Hinjewadi site', line1: 'New Block C', city: 'Pune', pin: '411057', state_code: '27' }));
  assert.equal(ok(await S.call('GET', '/api/invoices/' + d.inv.id)).doc.ship_to.line1, 'Survey 45, Phase 2');
  // The invoice opened for changing still knows its ship-to.
  assert.equal(ok(await S.call('GET', `/api/invoices/${d.inv.id}/edit`)).doc.ship_to.id, id.site);
});

test('flw04: e-invoice carries ShipDtls and the e-way bill is "Bill to - Ship to" to the delivery address', async () => {
  const e = ok(await S.call('GET', `/api/einvoice/${d.inv.id}`));
  assert.deepEqual(e.json.ShipDtls, { LglNm: 'Patil Constructions Site Office', Addr1: 'Survey 45, Phase 2', Addr2: 'Hinjewadi', Loc: 'Pune', Pin: 411057, Stcd: '27' });
  assert.equal(e.json.BuyerDtls.Pin, 411004);                                   // the bill stays with the buyer's own address
  const w = ok(await S.call('POST', '/api/ewaybill/check', { voucher_id: d.inv.id, distance_km: 25, vehicle_no: 'MH12AB1234' }));
  assert.equal(w.json.transactionType, 2); assert.equal(w.json.toPincode, 411057); assert.equal(w.json.toAddr1, 'Survey 45, Phase 2'); assert.equal(w.json.actToStateCode, 27);
  // Without a ship-to the e-way bill stays "Regular".
  const plain = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-07', party_id: id.cus, ship_to_id: undefined, lines: [{ item_id: id.tile, qty: 100, rate: 800 }] }));
  assert.equal(ok(await S.call('GET', '/api/invoices/' + plain.id)).doc.ship_to, undefined);
  assert.equal(ok(await S.call('POST', '/api/ewaybill/check', { voucher_id: plain.id, distance_km: 25, vehicle_no: 'MH12AB1234' })).json.transactionType, 1);
});

test('flw02: an invoice opened for copying gives the party, ship-to and lines as entered', async () => {
  const e = ok(await S.call('GET', `/api/invoices/${d.inv.id}/edit`));
  assert.equal(e.party, 'Patil Constructions'); assert.equal(e.party_id, id.cus);
  assert.deepEqual(e.lines.map((l: any) => [l.item, l.qty, l.uqc, l.rate]), [['Vitrified Tile 600x600', 40, 'BOX', 800]]);
  const copy = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-08', party_id: e.party_id, ship_to_id: e.doc.ship_to.id, lines: e.lines.map((l: any) => ({ item_id: l.item_id, qty: l.qty, rate: l.rate })) }));
  assert.notEqual(copy.number, d.inv.number); assert.equal(copy.total, 37760);
  ok(await S.call('POST', `/api/vouchers/${copy.id}/cancel`, { reason: 'copy test' }));
});

test('flw05: a receipt against the invoice settles its pending bill (what "Receive Payment" fills in)', async () => {
  const pend = ok(await S.call('GET', `/api/ledgers/${id.cus}/pending-bills`));
  const bill = pend.find((b: any) => b.bill_name === d.inv.number); assert.ok(bill, 'invoice is a pending bill');
  const due = Math.abs(bill.pending); assert.equal(due, 37760);                 // 40 x 800 + 18%
  d.rc = ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-05-20', narration: `Received against ${d.inv.number}`, lines: [
    { ledger_id: id.bank, dr: due, bank: { mode: 'cheque', instrument_no: '004512', instrument_date: '2026-05-19' } },
    { ledger_id: id.cus, cr: due, bills: [{ ref_type: 'against', bill_name: d.inv.number, amount: due }] }] }));
  assert.ok(!ok(await S.call('GET', `/api/ledgers/${id.cus}/pending-bills`)).some((b: any) => b.bill_name === d.inv.number));
});

test('flw03: voucher print has the company, the party, the amount in words, the bills settled and the cheque', async () => {
  const p = ok(await S.call('GET', `/api/vouchers/${d.rc.id}/print`));
  assert.equal(p.title, 'Receipt'); assert.equal(p.amount, 37760); assert.equal(p.words, 'Rupees Thirty Seven Thousand Seven Hundred Sixty Only');
  assert.equal(p.company.gstin, '27AABCS1234F1ZR'); assert.equal(p.company.address.city, 'Pune');
  assert.equal(p.party.name, 'Patil Constructions'); assert.equal(p.party.city, 'Pune');
  assert.deepEqual(p.instrument, { mode: 'cheque', instrument_no: '004512', instrument_date: '2026-05-19', favouring: null, bank: 'HDFC Current' });
  const cl = p.lines.find((l: any) => l.ledger === 'Patil Constructions');
  assert.deepEqual(cl.bills.map((b: any) => [b.ref_type, b.bill_name, b.amount, b.bill_date]), [['against', d.inv.number, 37760, '2026-05-06']]);
  assert.deepEqual(p.through, ['HDFC Current']);
  // Payment to a supplier: the slip amount is the money paid out.
  const py = ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-05-21', lines: [{ ledger_id: id.sup, dr: 15000, bills: [{ ref_type: 'advance', bill_name: 'ADV-1', amount: 15000 }] }, { ledger_id: id.bank, cr: 15000, bank: { mode: 'neft', instrument_no: 'UTR998877' } }] }));
  const pp = ok(await S.call('GET', `/api/vouchers/${py.id}/print`));
  assert.equal(pp.title, 'Payment Voucher'); assert.equal(pp.amount, 15000); assert.equal(pp.party.name, 'Mehta Cement Agency'); assert.equal(pp.instrument.instrument_no, 'UTR998877');
  // Journal: no party slip, the total of one side in words.
  const jv = ok(await S.call('POST', '/api/vouchers', { type: 'journal', date: '2026-05-31', narration: 'Rent provision', lines: [{ ledger_id: id.rent, dr: 25000 }, { ledger_id: id.cap, cr: 25000 }] }));
  const jp = ok(await S.call('GET', `/api/vouchers/${jv.id}/print`));
  assert.equal(jp.title, 'Journal Voucher'); assert.equal(jp.amount, 25000); assert.equal(jp.party, null); assert.equal(jp.lines.length, 2);
  // Another company's voucher is not found.
  assert.equal((await S.call('GET', '/api/vouchers/00000000-0000-0000-0000-000000000000/print')).status, 404);
});
