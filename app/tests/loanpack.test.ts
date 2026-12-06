// AI-22 Loan-ready pack: statements, ratios, 12 months of trade and GST, banks month by month with cheque returns,
// receivables, largest customers, borrowings, warnings; AI covering note from the same figures.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { setAiForTests } from '../server/src/lib/ai.ts';
import { last12, RETURN_WORDS } from '../server/src/routes/loanpack.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const seen: any[] = [];
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const inv = (kind: string, date: string, party: string, qty: number, rate: number) => S.call('POST', '/api/invoices', { kind, date, party_id: id[party], lines: [{ item_id: id.tile, qty, rate }], ref_no: kind === 'purchase' ? 'KD-77' : undefined }).then(ok);

before(async () => {
  S = await signedIn('owner');
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  const mk = async (k: string, name: string, g: string, extra: any = {}) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g), ...extra })).id; };
  await mk('patil', 'Patil Constructions', 'sd', { gstin: '27AAACP1234Q1Z5' }); await mk('hegde', 'Hegde Builders', 'sd', { gstin: '27AAACH4321R1Z2' });
  await mk('kaj', 'Kajaria Depot Pune', 'sc', { gstin: '27AAACK1234Q1Z1' }); await mk('bank', 'SBI Cash Credit', 'bank'); await mk('loan', 'HDFC Term Loan', 'sec');
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  ok(await S.call('PUT', '/api/stock/opening', { item_id: id.tile, qty: 1000, rate: 500 }));
  await inv('purchase', '2026-05-03', 'kaj', 100, 500);              // 50,000 + 9,000
  await inv('sales', '2026-05-10', 'patil', 60, 1000);               // 60,000 + 10,800
  await inv('sales', '2026-06-12', 'hegde', 20, 1000);               // 20,000 + 3,600
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-05-20', lines: [{ ledger_id: id.bank, dr: 70800 }, { ledger_id: id.patil, cr: 70800 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date: '2026-06-01', lines: [{ ledger_id: id.bank, dr: 500000 }, { ledger_id: id.loan, cr: 500000 }] }));
  ok(await S.call('POST', '/api/vouchers', { type: 'payment', date: '2026-06-15', lines: [{ ledger_id: id.kaj, dr: 59000 }, { ledger_id: id.bank, cr: 59000 }] }));
  ok(await S.call('POST', `/api/bank/${id.bank}/statement`, { rows: [
    { date: '2026-05-21', description: 'CLG PATIL CONSTRUCTIONS', deposit: 70800, balance: 70800 },
    { date: '2026-05-25', description: 'CHQ RETURN INSUFFICIENT FUNDS 004512', withdrawal: 15000, balance: 55800 },
    { date: '2026-05-26', description: 'REPRESENTED 004512', deposit: 15000, balance: 70800 }] }));
  setAiForTests(async (p: any) => { seen.push(p); return { model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 2000, output_tokens: 600 },
    content: [{ type: 'text', text: JSON.stringify({ summary: 'Tile trader with growing sales.', strengths: ['Sales paid on time'], concerns: [{ point: 'One cheque return', explain: 'Re-presented next day' }],
      note: 'To the Branch Manager...', documents_to_add: ['Filed GSTR-3B', 'ITR for 2 years'] }) }] }; });
});
after(async () => { setAiForTests(null); await S.done(); });

test('loan.pack: 12 months and return words', () => {
  const m = last12('2026-07-15'); assert.equal(m.length, 12); assert.deepEqual([m[0].month, m[11].month, m[11].to, m[10].to], ['2025-08', '2026-07', '2026-07-15', '2026-06-30']);
  assert.equal(RETURN_WORDS.test('CHQ RETURN INSUFFICIENT FUNDS'), true); assert.equal(RETURN_WORDS.test('I/W CHQ DISHONOURED'), true); assert.equal(RETURN_WORDS.test('RETURNS DEPT RENT'), false);
});

test('loan.pack: statements, trade and GST by month, banks, receivables, customers, borrowings, note', async () => {
  const p = ok(await S.call('GET', '/api/loan-pack?to=2026-07-31'));
  assert.equal(p.fy.from, '2026-04-01'); assert.equal(p.gst[0].gstin, '27AABCS1234F1Z5');
  const may = p.trade.find((t: any) => t.month === '2026-05'), jun = p.trade.find((t: any) => t.month === '2026-06');
  assert.deepEqual([may.sales, may.purchases, may.gst_out, may.gst_in, may.gst_net, may.setoff_posted], [60000, 50000, 10800, 9000, 1800, false]);
  assert.deepEqual([jun.sales, jun.invoices, p.tradeTotals.sales], [20000, 1, 80000]);
  const b = p.banks.find((x: any) => x.name === 'SBI Cash Credit');
  const bm = b.months.find((x: any) => x.month === '2026-06');
  assert.deepEqual([bm.opening, bm.credits, bm.debits, bm.closing], [70800, 500000, 59000, 511800]);
  assert.deepEqual([b.totals.returns, b.months.find((x: any) => x.month === '2026-05').returns, b.totals.lowest], [1, 1, 0]);
  assert.equal(p.receivables.total, 23600); assert.equal(p.payables.total, 0);
  assert.deepEqual(p.customers.map((x: any) => [x.name, x.share]), [['Patil Constructions', 75], ['Hegde Builders', 25]]);
  assert.deepEqual(p.borrowings.map((x: any) => [x.name, x.kind, x.balance]), [['HDFC Term Loan', 'Long-term', 500000]]);
  assert.ok(p.ratios.some((r: any) => r.name === 'Current ratio'));
  assert.ok(p.statements.balanceSheet.rows.length > 5); assert.equal(p.statements.profitLoss.rows.find((r: any) => r.label === 'Revenue from operations').amount, 80000);
  assert.ok(p.warnings.some((w: string) => /set-off/.test(w)));

  const n = ok(await S.call('POST', '/api/loan-pack/note?to=2026-07-31', { purpose: 'Renewal of cash credit limit', amount: 1500000 }));
  assert.equal(n.note.concerns[0].point, 'One cheque return');
  const sent = JSON.parse(seen.at(-1).messages[0].content[0].text);
  assert.deepEqual([sent.purpose, sent.amount_sought, sent.trade_12_months.sales], ['Renewal of cash credit limit', 1500000, 80000]);
  assert.equal(sent.banks[0].returns, 1);
});
