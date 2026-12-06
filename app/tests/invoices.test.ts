// Sales invoices and purchase bills with items: GST split, round off, books, stock.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const inv: Record<string, any> = {};
before(async () => {
  S = await signedIn('owner');
  assert.equal((await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' })).status, 200);
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { const r = await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); id[k] = r.body.id; };
  await mk('mum', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5', is_bill_wise: true, credit_days: 30 });
  await mk('blr', 'Hegde Builders', 'sd', { gstin: '29AAACH4321R1Z2', is_bill_wise: true });
  await mk('cap', 'Owner Capital', 'cap', { opening: 60000, opening_dc: 'Cr' });
  await mk('meh', 'Mehta Cement Agency', 'sc', { gstin: '27AAFFM5678L1Z9', is_bill_wise: true });
  const item = async (k: string, b: any) => { const r = await S.call('POST', '/api/items', b); assert.equal(r.status, 200, JSON.stringify(r.body)); id[k] = r.body.id; };
  await item('tile', { name: 'Vitrified Tile 600x600', hsn: '69072100', uqc: 'BOX', gst_rate: 18 });
  await item('cem', { name: 'Cement OPC 53', hsn: '2523', uqc: 'BAG', gst_rate: 18, gst_from: '2025-09-22' });
  assert.equal((await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 100, rate: 600 })).status, 200);
});
after(async () => { await S.done(); });

test('inv.purchase: a supplier bill takes input CGST and SGST, adds stock at cost, and cannot be entered twice', async () => {
  const b = { kind: 'purchase', date: '2026-05-05', party_id: id.meh, ref_no: 'MS/221', lines: [{ item_id: id.cem, qty: 200, rate: 340 }] };
  const r = await S.call('POST', '/api/invoices', b); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.total, 80240);
  const dup = await S.call('POST', '/api/invoices', b); assert.equal(dup.status, 409); assert.match(dup.body.error, /already entered/);
  assert.equal((await S.call('POST', '/api/invoices', { ...b, ref_no: '' })).status, 400);
});

test('inv.sales: same-state sale splits CGST and SGST, other-state sale takes IGST; total rounds to the rupee', async () => {
  const a = await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-10', party_id: id.mum, lines: [
    { item_id: id.tile, qty: 10, rate: 780, discount_pct: 5 }, { item_id: id.cem, qty: 20, rate: 390 }] });
  assert.equal(a.status, 200, JSON.stringify(a.body)); inv.a = a.body;
  const A = (await S.call('GET', '/api/invoices/' + a.body.id)).body;
  assert.equal(A.doc.intra, true); assert.deepEqual(A.doc.totals, { taxable: 15210, cgst: 1368.9, sgst: 1368.9, igst: 0, cess: 0, exact: 17947.8, round: 0.2, total: 17948 });
  assert.equal(A.doc.words, 'Rupees Seventeen Thousand Nine Hundred Forty Eight Only');
  assert.equal(A.hsnSummary.length, 2);
  const b = await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-12', party_id: id.blr, lines: [{ item_id: id.cem, qty: 10, rate: 390 }] });
  inv.b = b.body;
  const B = (await S.call('GET', '/api/invoices/' + b.body.id)).body;
  assert.equal(B.doc.intra, false); assert.equal(B.doc.pos, '29'); assert.equal(B.doc.totals.igst, 702); assert.equal(B.doc.totals.total, 4602);
  const pend = (await S.call('GET', `/api/ledgers/${id.mum}/pending-bills`)).body;
  assert.deepEqual(pend.map((p: any) => [p.bill_name, p.pending, p.due_date?.slice(0, 10)]), [[A.number, 17948, '2026-06-09']]);
  const tb = (await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-05-31')).body;
  const L = (n: string) => tb.ledgers.find((l: any) => l.ledger === n)?.closing;
  assert.equal(L('Sales'), -19110); assert.equal(L('Output CGST'), -1368.9); assert.equal(L('Output IGST'), -702); assert.equal(L('Input CGST'), 6120); assert.equal(L('Round Off'), -0.2);
  assert.equal(tb.totals.debit, tb.totals.credit);
});

test('inv.stock: stock moves with bills and invoices; weighted average values the closing stock; a cancelled invoice gives stock back', async () => {
  let s = (await S.call('GET', '/api/stock/summary?to=2026-05-31')).body;
  const q = (n: string) => s.rows.find((r: any) => r.name === n);
  assert.deepEqual([q('Vitrified Tile 600x600').qty, q('Vitrified Tile 600x600').value], [90, 54000]);
  assert.deepEqual([q('Cement OPC 53').qty, q('Cement OPC 53').value], [170, 57800]);
  assert.equal(s.total, 111800);
  assert.equal((await S.call('PUT', '/api/vouchers/' + inv.b.id, { type: 'sales', date: '2026-05-12', lines: [] })).status, 409);
  assert.equal((await S.call('POST', `/api/vouchers/${inv.b.id}/cancel`, { reason: 'Wrong party' })).status, 200);
  s = (await S.call('GET', '/api/stock/summary?to=2026-05-31')).body;
  assert.equal(q('Cement OPC 53').qty, 180);
  const led = (await S.call('GET', `/api/stock/item/${id.cem}?from=2026-04-01&to=2026-05-31`)).body;
  assert.deepEqual(led.rows.map((r: any) => [r.kind, r.qty, r.balance]), [['purchase', 200, 200], ['sale', -20, 180]]);
});

test('inv.valuation: closing stock in the P&L and balance sheet comes from the stock ledger; opening stock follows the items', async () => {
  const pl = (await S.call('GET', '/api/reports/profit-loss?from=2026-04-01&to=2026-05-31')).body;
  assert.equal(pl.stock.closingSource, 'stock'); assert.equal(pl.stock.closing, 115200); assert.equal(pl.stock.opening, 60000);
  assert.equal(pl.profit, 2410.2);                       // tiles 7,410 - 6,000 + cement 7,800 - 6,800 + round off 0.20
  const bs = (await S.call('GET', '/api/reports/balance-sheet?to=2026-05-31')).body;
  assert.equal(bs.difference, 0); assert.equal(bs.heads.find((h: any) => h.key === 'invt').amount, 115200);
});

test('inv.returns: a sales return credits the customer against the invoice, reverses GST and puts stock back; over-returns and late GST notes are refused', async () => {
  const src = (await S.call('GET', '/api/returns/source/' + inv.a.id)).body;
  assert.equal(src.invoice.deadline, '2027-11-30');
  const tileLine = src.lines.find((l: any) => l.item === 'Vitrified Tile 600x600').line_no;
  const r = await S.call('POST', '/api/returns', { against_id: inv.a.id, date: '2026-05-20', reason: 'Broken in transit', lines: [{ line_no: tileLine, qty: 4 }] });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.total, 3498);
  const N = (await S.call('GET', '/api/invoices/' + r.body.id)).body;
  assert.equal(N.doc.kind, 'credit_note'); assert.equal(N.doc.against.number, inv.a.number);
  assert.deepEqual([N.doc.totals.taxable, N.doc.totals.cgst, N.doc.totals.sgst, N.doc.totals.round], [2964, 266.76, 266.76, 0.48]);
  const over = await S.call('POST', '/api/returns', { against_id: inv.a.id, date: '2026-05-21', lines: [{ line_no: tileLine, qty: 7 }] });
  assert.equal(over.status, 400); assert.match(over.body.error, /only 6 BOX of 10/);
  const late = await S.call('POST', '/api/returns', { against_id: inv.a.id, date: '2027-12-01', lines: [{ line_no: tileLine, qty: 1 }] });
  assert.equal(late.status, 400); assert.match(late.body.error, /section 34/);
  const pend = (await S.call('GET', `/api/ledgers/${id.mum}/pending-bills`)).body;
  assert.equal(pend[0].pending, 17948 - 3498);
});

test('inv.returns: a purchase return debits the supplier against the bill and takes stock out', async () => {
  const bills = (await S.call('GET', '/api/invoices?kind=purchase')).body;
  const r = await S.call('POST', '/api/returns', { against_id: bills[0].id, date: '2026-05-25', lines: [{ line_no: 1, qty: 15 }] });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.total, 6018);
  assert.equal((await S.call('GET', `/api/ledgers/${id.meh}/pending-bills`)).body[0].pending, -(80240 - 6018));
  const s = (await S.call('GET', '/api/stock/summary?to=2026-05-31')).body;
  const q = (n: string) => s.rows.find((x: any) => x.name === n);
  assert.deepEqual([q('Vitrified Tile 600x600').qty, q('Cement OPC 53').qty], [94, 165]);
  const tb = (await S.call('GET', '/api/reports/trial-balance?from=2026-04-01&to=2026-05-31')).body;
  assert.equal(tb.totals.debit, tb.totals.credit);
  assert.equal(tb.ledgers.find((l: any) => l.ledger === 'Output CGST').closing, -(1368.9 - 266.76));
});
