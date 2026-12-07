// VMS-03 Invoice integration: e-invoice JSON and signed QR read, checks (buyer/seller GSTIN, IRN hash, totals, tax split,
// PO total, duplicates), PO flip from the supplier login, buyer import, booking into a bill from the GRN first then the PO.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { readEinvoice, invoiceChecks, irnOf, sourcesFor, normNo } from '../server/src/vms/invoices.ts';
import { gstinCheckChar } from '../shared/gstin.ts';
import { todayIst } from '../server/src/routes/common.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const gst = (b: string) => b + gstinCheckChar(b);
const US = gst('27AABCS1234F1Z'), SUP = gst('27AAFCK5678M1Z'), OTHER = gst('29AAGCT4321P1Z'), OTHER2 = gst('33AAHCR9876K1Z');
const T = todayIst(); const day = (n: number) => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dmy = (d: string) => d.split('-').reverse().join('/');
const b64u = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
const einv = (no: string, date: string, o: any = {}) => ({ Version: '1.1', TranDtls: { TaxSch: 'GST', SupTyp: 'B2B' }, DocDtls: { Typ: 'INV', No: no, Dt: dmy(date) },
  SellerDtls: { Gstin: o.seller ?? SUP }, BuyerDtls: { Gstin: o.buyer ?? US, Pos: '27' },
  ItemList: [{ SlNo: '1', PrdDesc: 'MS Plate 10mm', HsnCd: '7208', Qty: 40, Unit: 'NOS', UnitPrice: 500, AssAmt: 20000, GstRt: 18, CgstAmt: 1800, SgstAmt: 1800, IgstAmt: 0, TotItemVal: 23600 }],
  ValDtls: { AssVal: 20000, CgstVal: o.igst ? 0 : 1800, SgstVal: o.igst ? 0 : 1800, IgstVal: o.igst ? 3600 : 0, TotInvVal: o.total ?? 23600 }, Irn: o.irn ?? irnOf(o.seller ?? SUP, date, 'INV', no), AckNo: 112610000123456, AckDt: `${date} 10:15:00` });

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  await S.db.query(`insert into gst_registration (company_id, gstin, state_code, valid_from) values ($1,$2,'27','2026-04-01')`, [S.company, US]);
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Kaveri Steel', group_id: await S.group('sc'), gstin: SUP, state_code: '27' })).id;
  id.plate = ok(await S.call('POST', '/api/items', { name: 'MS Plate 10mm', hsn: '7208', uqc: 'NOS', gst_rate: 18 })).id;
  id.rod = ok(await S.call('POST', '/api/items', { name: 'TMT Rod 12mm', hsn: '7214', uqc: 'NOS', gst_rate: 18 })).id;
  id.po = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: day(-10), party_id: id.sup, lines: [{ item_id: id.plate, qty: 100, rate: 500 }, { item_id: id.rod, qty: 50, rate: 300 }] }));
  id.grn = ok(await S.call('POST', '/api/orders', { kind: 'goods_receipt', date: day(-3), party_id: id.sup, lines: [{ item_id: id.plate, qty: 30, from_doc_id: id.po.id, from_line_no: 1 }] }));
  const inv = ok(await S.call('POST', '/api/vendor-logins', { ledger_id: id.sup, email: 'bills@kaveri.in', name: 'Accounts' }));
  ok(await S.call('POST', `/api/vp/invite/${inv.invite_token}`, { password: 'Kaveri@2026x' }));
  const lg = await S.app.inject({ method: 'POST', url: '/api/vp/login', payload: { email: 'bills@kaveri.in', password: 'Kaveri@2026x' } }); id.ck = String(lg.headers['set-cookie']).split(';')[0];
});
after(async () => { await S.done(); });
const V = async (m: string, u: string, p?: any) => { const r = await S.app.inject({ method: m as any, url: u, payload: p, headers: { cookie: id.ck } }); return { status: r.statusCode, body: JSON.parse(r.body || 'null') }; };

test('vms03.rules: read JSON and signed QR, IRN hash, checks, sources from GRN then PO', () => {
  const e = readEinvoice(JSON.stringify(einv('KS/101', '2026-11-20')));
  assert.equal(e.doc_no, 'KS/101'); assert.equal(e.doc_date, '2026-11-20'); assert.equal(e.total, 23600); assert.equal(e.items[0].qty, 40); assert.equal(e.seller_gstin, SUP);
  const good = invoiceChecks(e, { ours: [US], supplier: SUP }); assert.ok(good.every(x => x.ok), JSON.stringify(good));
  const qr = `${b64u({ alg: 'RS256' })}.${b64u({ data: JSON.stringify({ SellerGstin: SUP, BuyerGstin: US, DocNo: 'KS/9', DocTyp: 'INV', DocDt: '01/12/2026', TotInvVal: 1180, ItemCnt: 1, MainHsnCode: '7208', Irn: irnOf(SUP, '2026-12-01', 'INV', 'KS/9'), IrnDt: '2026-12-01 10:00:00' }), iss: 'NIC' })}.c2ln`;
  const q = readEinvoice(qr); assert.equal(q.doc_no, 'KS/9'); assert.equal(q.total, 1180); assert.equal(q.source, 'qr'); assert.ok(invoiceChecks(q, { ours: [US], supplier: SUP }).every(x => x.ok));
  const bad = invoiceChecks(readEinvoice(einv('KS/102', '2026-11-20', { buyer: OTHER2, seller: OTHER, irn: 'f'.repeat(64), total: 25000 })), { ours: [US], supplier: SUP, dupNo: 'entered as PUR/1' });
  assert.deepEqual(bad.filter(x => !x.ok).map(x => x.key).sort(), ['buyer', 'dup', 'irn', 'seller', 'tax', 'total']);
  assert.throws(() => readEinvoice('not a qr'), /signed QR/);
  assert.deepEqual(sourcesFor(50, [{ doc_id: 'g1', line_no: 1, left: 30 }], 70, { doc_id: 'p', line_no: 1 }), { out: [{ from_doc_id: 'g1', from_line_no: 1, qty: 30 }, { from_doc_id: 'p', from_line_no: 1, qty: 20 }], short: 0 });
  assert.equal(sourcesFor(80, [], 70, { doc_id: 'p', line_no: 1 }).short, 10);
  assert.equal(normNo('ks/0101 '), 'KS0101'); assert.equal(normNo('0012'), '12');
});

test('vms03.flip: supplier bills from its PO, cannot overbill or repeat; buyer books from GRN first, then PO', async () => {
  const open = ok(await V('GET', '/api/vp/invoiceable')); assert.equal(open.length, 1); assert.deepEqual(open[0].lines.map((l: any) => l.left), [70, 50]);   // 30 of the plates are received
  assert.equal((await V('POST', '/api/vp/invoices', { po_id: id.po.id, invoice_no: 'KS/101', invoice_date: day(-1), lines: [{ line_no: 2, qty: 60 }] })).status, 400);  // more than left
  const r = ok(await V('POST', '/api/vp/invoices', { po_id: id.po.id, invoice_no: 'KS/101', invoice_date: day(-1), lines: [{ line_no: 1, qty: 40 }, { line_no: 2, qty: 10 }] }));
  assert.equal(r.total, 27140); assert.match(r.number, /^SIV\/0001$/);                                                     // (20000 + 3000) * 1.18
  assert.equal((await V('POST', '/api/vp/invoices', { po_id: id.po.id, invoice_no: 'ks-101', invoice_date: day(-1), lines: [{ line_no: 1, qty: 1 }] })).status, 409);   // same number
  assert.deepEqual(ok(await V('GET', '/api/vp/invoiceable'))[0].lines.map((l: any) => l.left), [30, 40]);                  // pending invoice holds the quantity
  const inbox = ok(await S.call('GET', '/api/vms/invoices')); assert.equal(inbox.counts.waiting, 1); const sid = inbox.invoices[0].id;
  const det = ok(await S.call('GET', `/api/vms/invoices/${sid}`)); assert.equal(det.po, id.po.number); assert.ok(det.checks.every((x: any) => x.ok), JSON.stringify(det.checks));
  const bk = ok(await S.call('POST', `/api/vms/invoices/${sid}/book`, {}));
  const bill = (await S.db.query(`select v.ref_no, to_char(v.ref_date,'YYYY-MM-DD') ref_date, json_agg(json_build_object('k', d.kind, 'q', vi.qty::float) order by vi.line_no) src from voucher v join voucher_item vi on vi.voucher_id = v.id join trade_doc d on d.id = vi.from_doc_id where v.id = $1 group by v.id`, [bk.bill_id])).rows[0];
  assert.equal(bill.ref_no, 'KS/101'); assert.equal(bill.ref_date, day(-1));
  assert.deepEqual(bill.src, [{ k: 'goods_receipt', q: 30 }, { k: 'purchase_order', q: 10 }, { k: 'purchase_order', q: 10 }]);
  assert.equal((await S.call('POST', `/api/vms/invoices/${sid}/book`, {})).status, 409);
  const mine = ok(await V('GET', '/api/vp/invoices')); assert.equal(mine[0].status, 'booked'); assert.equal(mine[0].bill, bk.bill);
  // the bill now exists: the same number cannot come in again, even as an e-invoice
  assert.equal((await V('POST', '/api/vp/invoices', { einvoice: JSON.stringify(einv('KS/101', day(-1))) })).status, 409);
});

test('vms03.einvoice: supplier sends its e-invoice; buyer imports one from an e-mail; mismatches need a decision; reject', async () => {
  const e1 = einv('KS/105', day(-2));
  const s = ok(await V('POST', '/api/vp/invoices', { einvoice: JSON.stringify(e1), po_id: id.po.id, lines: [{ line_no: 1, qty: 40 }] }));
  assert.ok(s.checks.find((x: any) => x.key === 'irn').ok); assert.ok(s.checks.find((x: any) => x.key === 'po').ok);
  assert.equal((await V('POST', '/api/vp/invoices', { einvoice: JSON.stringify({ ...einv('KS/106', day(-2)), Irn: e1.Irn }) })).status, 409);  // same IRN
  // buyer pastes an e-invoice whose seller GSTIN finds the supplier; no PO, so items are chosen when booking
  const rd = ok(await S.call('POST', '/api/vms/invoices/read', { einvoice: JSON.stringify(einv('KS/107', day(-1), { total: 23000 })) })); assert.equal(rd.supplier.name, 'Kaveri Steel');
  const im = ok(await S.call('POST', '/api/vms/invoices/import', { einvoice: JSON.stringify(einv('KS/107', day(-1), { total: 23000 })) })); assert.equal(im.checks.find((x: any) => x.key === 'total').ok, false);
  assert.equal((await S.call('POST', `/api/vms/invoices/${im.id}/book`, {})).status, 422);
  assert.match((await S.call('POST', `/api/vms/invoices/${im.id}/book`, { override: true })).body.error, /choose our item/);
  ok(await S.call('POST', `/api/vms/invoices/${im.id}/reject`, { reason: 'Total does not match the items: send a corrected e-invoice' }));
  const re = ok(await S.call('POST', '/api/vms/invoices/import', { einvoice: JSON.stringify(einv('KS/107', day(-1))) }));    // a rejected number can come again
  const bk = ok(await S.call('POST', `/api/vms/invoices/${re.id}/book`, { items: { 0: id.rod } })); assert.ok(bk.bill);
  assert.equal((await S.call('POST', '/api/vms/invoices/import', { einvoice: JSON.stringify(einv('X/1', day(-1), { seller: OTHER })) })).status, 400);  // unknown supplier
  const all = ok(await S.call('GET', '/api/vms/invoices')); assert.equal(all.counts.waiting, 1); assert.equal(all.counts.einv, 1);
});
