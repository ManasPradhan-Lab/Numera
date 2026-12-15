// PRN-01..08 print formats: export and SEZ tax, quotations/orders in the print template, the invoice PDF, voucher print,
// payslip and reminder letter additions.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { signedIn } from './session.ts';
import { pdfTitle } from '../server/src/lib/invoicepdf.ts';
import { normLayout, DEFAULT_LAYOUT } from '../shared/printlayout.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('cus', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5', is_bill_wise: true, contact: { address: 'Plot 4, MIDC', city: 'Pune', pin: '411019' } });
  await mk('uae', 'Gulf Tiles LLC', 'sd', { gst_treatment: 'overseas', is_bill_wise: true });
  await mk('sez', 'Magarpatta SEZ Unit', 'sd', { gstin: '27AAACM9999Z1Z5', gst_treatment: 'sez', state_code: '27', is_bill_wise: true });
  await mk('sup', 'Mehta Cement Agency', 'sc', { gstin: '27AAFFM5678L1Z9', is_bill_wise: true });
  await mk('bank', 'Axis Bank 4411', 'bank', { opening: 100000, opening_dc: 'Dr' });
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile 600x600', hsn: '69072100', uqc: 'BOX', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 500, rate: 600 }));
});
after(async () => { await S.done(); });

test('prn.export: an export goes to place of supply 96 and an SEZ supply in our own state is inter-State, so both take IGST', async () => {
  const ex = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-10', party_id: id.uae, lines: [{ item_id: id.tile, qty: 10, rate: 1000 }] }));
  const E = ok(await S.call('GET', '/api/invoices/' + ex.id));
  assert.equal(E.doc.pos, '96'); assert.equal(E.doc.intra, false); assert.equal(E.doc.totals.igst, 1800); assert.equal(E.doc.totals.cgst, 0);
  assert.equal(E.doc.kind, 'export_invoice'); assert.equal(E.party_treatment, 'overseas');
  assert.equal(pdfTitle(E), 'Export Invoice (with payment of IGST)');
  const sz = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-10', party_id: id.sez, lut: true, lines: [{ item_id: id.tile, qty: 5, rate: 1000 }] }));
  const Z = ok(await S.call('GET', '/api/invoices/' + sz.id));
  assert.equal(Z.doc.pos, '27'); assert.equal(Z.doc.intra, false); assert.equal(Z.doc.totals.igst, 0); assert.equal(Z.doc.totals.cgst, 0);
  assert.equal(pdfTitle(Z), 'Export Invoice (supply under LUT without payment of IGST)');
  const sz2 = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-11', party_id: id.sez, lines: [{ item_id: id.tile, qty: 1, rate: 1000 }] }));
  const Z2 = ok(await S.call('GET', '/api/invoices/' + sz2.id)); assert.equal(Z2.doc.totals.igst, 180); assert.equal(Z2.doc.totals.sgst, 0);
});

test('prn.pdf: the invoice PDF carries the title, place of supply, HSN summary, words and the credit note reference', async () => {
  const a = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-12', party_id: id.cus, lines: [{ item_id: id.tile, qty: 3, rate: 1000 }] }));
  const r = ok(await S.call('POST', `/api/invoices/${a.id}/pdf`, {}));
  const pdf = await PDFDocument.load(Buffer.from(r.pdf, 'base64')); assert.equal(pdf.getPageCount(), 1);
  const V = ok(await S.call('GET', '/api/invoices/' + a.id)); assert.equal(pdfTitle(V), 'Tax Invoice');
  const cn = ok(await S.call('POST', '/api/returns', { against_id: a.id, date: '2026-06-15', reason: 'Broken in transit', lines: [{ line_no: 1, qty: 1 }] }));
  const C = ok(await S.call('GET', '/api/invoices/' + cn.id)); assert.equal(pdfTitle(C), 'Credit Note'); assert.equal(C.doc.against.number, V.number);
  const rc = ok(await S.call('POST', `/api/invoices/${cn.id}/pdf`, {})); assert.ok(Buffer.from(rc.pdf, 'base64').length > 1000);
});

test('prn.tpl: doc terms are kept in the template and a quotation follows the customer’s template', async () => {
  const L = normLayout({ doc_terms: { quotation: 'Valid 15 days', purchase_order: 'Deliver to Gate 2', junk: 'x' } });
  assert.equal(L.doc_terms.quotation, 'Valid 15 days'); assert.equal(L.doc_terms.sales_order, ''); assert.equal((L.doc_terms as any).junk, undefined);
  assert.deepEqual(normLayout(null).doc_terms, DEFAULT_LAYOUT.doc_terms);
  ok(await S.call('POST', '/api/print-templates', { name: 'Standard', is_default: true, layout: { accent: 'blue' } }));
  const t = ok(await S.call('POST', '/api/print-templates', { name: 'Patil', layout: { accent: 'green', doc_terms: { quotation: 'Valid 15 days' } }, parties: [id.cus] }));
  const q = ok(await S.call('POST', '/api/orders', { kind: 'quotation', date: '2026-06-12', due_date: '2026-06-27', party_id: id.cus, lines: [{ item_id: id.tile, qty: 2, rate: 1100 }] }));
  const f = ok(await S.call('GET', '/api/print-templates/for/' + q.id)); assert.equal(f.id, t.id); assert.equal(f.layout.doc_terms.quotation, 'Valid 15 days');
  const Q = ok(await S.call('GET', '/api/orders/' + q.id)); assert.equal(Q.doc.supplier.gstin, '27AABCS1234F1Z5'); assert.equal(Q.doc.party.name, 'Patil Constructions');
  const po = ok(await S.call('POST', '/api/orders', { kind: 'purchase_order', date: '2026-06-12', party_id: id.sup, lines: [{ item_id: id.tile, qty: 2, rate: 500 }] }));
  const P = ok(await S.call('GET', '/api/orders/' + po.id)); assert.equal(P.doc.supplier.gstin, '27AABCS1234F1Z5', 'a PO carries our name as the issuer'); assert.equal(P.doc.party.name, 'Mehta Cement Agency');
  const f2 = ok(await S.call('GET', '/api/print-templates/for/' + po.id)); assert.equal(f2.name, 'Standard');
});

test('prn.voucher: a receipt prints with the payer, cheque, amount in words; a journal with its lines', async () => {
  const r = ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-06-20', narration: 'June dues', lines: [{ ledger_id: id.bank, dr: 12500.5, bank: { mode: 'cheque', instrument_no: '445566' } }, { ledger_id: id.cus, cr: 12500.5 }] }));
  const p = ok(await S.call('GET', `/api/vouchers/${r.id}/print`));
  assert.equal(p.title, 'Receipt Voucher'); assert.equal(p.amount, 12500.5); assert.equal(p.words, 'Rupees Twelve Thousand Five Hundred and Paise Fifty Only');
  assert.equal(p.party.name, 'Patil Constructions'); assert.equal(p.party.address, 'Plot 4, MIDC, Pune, 411019'); assert.equal(p.instrument.instrument_no, '445566');
  assert.deepEqual(p.via, ['Axis Bank 4411']); assert.equal(p.us.gstin, '27AABCS1234F1Z5'); assert.equal(p.template.layout.accent, 'blue');
  const pay = ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-06-21', lines: [{ ledger_id: id.sup, dr: 4000 }, { ledger_id: id.bank, cr: 4000 }] }));
  const P = ok(await S.call('GET', `/api/vouchers/${pay.id}/print`)); assert.equal(P.title, 'Payment Voucher'); assert.equal(P.party.name, 'Mehta Cement Agency'); assert.equal(P.amount, 4000);
  assert.equal((await S.call('GET', '/api/vouchers/not-a-uuid/print')).status, 404);
  assert.equal((await S.call('GET', '/api/vouchers/00000000-0000-0000-0000-000000000000/print')).status, 404);
});

test('prn.letter: the reminder letter carries our letterhead and the customer’s address', async () => {
  const kale = ok(await S.call('POST', '/api/ledgers', { name: 'Kale Traders', group_id: await S.group('sd'), is_bill_wise: true, contact: { address: 'Shop 7, Market Yard', city: 'Pune' } })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-04-05', due_date: '2026-05-05', party_id: kale, lines: [{ item_id: id.tile, qty: 1, rate: 1000 }] }));
  const list = ok(await S.call('GET', '/api/reminders?to=2026-07-31'));
  const row = list.rows.find((x: any) => x.id === kale); assert.ok(row, 'Kale is overdue');
  const L = ok(await S.call('GET', `/api/reminders/${kale}/letter?to=2026-07-31`));
  assert.equal(L.customer.address, 'Shop 7, Market Yard, Pune'); assert.equal(L.letterhead.gstin, '27AABCS1234F1Z5');
});

test('prn.iec: the company IEC is kept and checked, and the export list carries it with our address for the packing list', async () => {
  const pr = ok(await S.call('GET', '/api/company/profile'));
  assert.equal((await S.call('PUT', '/api/company/profile', { ...pr, iec: 'BAD' })).status, 400);
  ok(await S.call('PUT', '/api/company/profile', { ...pr, iec: 'aabcs1234f', address: { line1: 'Plot 12, MIDC', city: 'Pune', pin: '411026' } }));
  assert.equal(ok(await S.call('GET', '/api/company/profile')).iec, 'AABCS1234F');
  const ex = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-06-12', party_id: id.uae, lines: [{ item_id: id.tile, qty: 2, rate: 1000 }] }));
  const row = ok(await S.call('GET', '/api/exim/exports')).find((r: any) => r.voucher_id === ex.id);
  assert.equal(row.iec, 'AABCS1234F'); assert.equal(row.co_address.city, 'Pune'); assert.equal(row.exporter.gstin, '27AABCS1234F1Z5');
});

test('prn.minutes: long minutes are kept whole (they were cut at 200 characters) and an HR letter carries the letterhead', async () => {
  const d1 = ok(await S.call('POST', '/api/cs/directors', { name: 'Ravi Joshi', din: '04444444', role: 'managing_director', appointed_on: '2020-04-01' })).id;
  const d2 = ok(await S.call('POST', '/api/cs/directors', { name: 'Meera Joshi', din: '05555555', role: 'director', appointed_on: '2020-04-01' })).id;
  const m = ok(await S.call('POST', '/api/cs/meetings', { kind: 'board', date: '2026-05-10', notice_on: '2026-05-01', agenda: [{ item: 'Approve accounts', kind: 'board' }] }));
  ok(await S.call('POST', `/api/cs/meetings/${m.id}/held`, { present: [d1, d2], chair: 'Ravi Joshi' }));
  const text = 'RESOLVED THAT '.repeat(60).trim();
  ok(await S.call('PUT', `/api/cs/meetings/${m.id}`, { minutes: text }));
  assert.equal(ok(await S.call('GET', `/api/cs/meetings/${m.id}`)).minutes.length, text.length);
  ok(await S.call('POST', `/api/cs/meetings/${m.id}/sign`, { minutes: text + ' Done.', signed_on: '2026-05-20' }));
  assert.equal(ok(await S.call('GET', `/api/cs/meetings/${m.id}`)).minutes, text + ' Done.');
  const emp = ok(await S.call('GET', '/api/hr/employees'))[0]; const tp = ok(await S.call('GET', '/api/hrms/letter-templates')).find((t: any) => t.code === 'EXPR');
  if (emp && tp) { const l = ok(await S.call('POST', '/api/hrms/letters', { employee_id: emp.id, template_id: tp.id, fields: {} }));
    const L = ok(await S.call('GET', `/api/hrms/letters/${l.id}`)); assert.equal(L.co_address.city, 'Pune'); }
});
