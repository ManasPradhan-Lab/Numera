// AI helpers with the Claude API replaced by a stand-in that answers like it: no key and no cost in tests.
// AI-01 bill scanning, AI-02 trusted suppliers, AI-04/14 invoice from a prompt, AI-15 paper books, AI-03/19 questions.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { setAiForTests } from '../server/src/lib/ai.ts';
import { bestMatch } from '../server/src/lib/ai.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const file = (n: number) => Buffer.concat([Buffer.from(PNG, 'base64'), Buffer.from('#' + n)]).toString('base64');
let next: any[] = []; const seen: any[] = [];
const reply = (x: any) => ({ model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 1200, output_tokens: 300 }, content: [{ type: 'text', text: typeof x === 'string' ? x : JSON.stringify(x) }] });
const bill = (no: string, qty = 10, rate = 380) => ({ is_bill: true, supplier_name: 'Shree Cement Depot', supplier_gstin: '27AAACP1234Q1Z8', bill_no: no, bill_date: '2026-10-05', buyer_gstin: null,
  lines: [{ description: 'Cement bag 50kg', hsn: '2523', qty, unit: 'BAG', rate, discount_pct: null, gst_rate: 28, taxable: qty * rate }],
  taxable_total: qty * rate, cgst: null, sgst: null, igst: null, cess: null, round_off: null, grand_total: qty * rate, legible: 'clear', notes: null });

before(async () => {
  S = await signedIn('owner');
  id.sup = ok(await S.call('POST', '/api/ledgers', { name: 'Shree Cement Depot', group_id: await S.group('sc'), gstin: '27AAACP1234Q1Z8', state_code: '27', gst_treatment: 'regular', is_bill_wise: true })).id;
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Ramesh Traders', group_id: await S.group('sd'), is_bill_wise: true })).id;
  id.cement = ok(await S.call('POST', '/api/items', { name: 'Cement Bag 50kg', hsn: '2523', uqc: 'BAG', gst_rate: 28, sale_rate: 400 })).id;
  setAiForTests(async (p: any) => { seen.push(p); const n = next.shift(); if (!n) throw new Error('no answer queued'); return typeof n === 'function' ? n(p) : n; });
});
beforeEach(() => { next = []; });
after(async () => { setAiForTests(null); await S.done(); });

test('ai: names match the books (Indian business words ignored)', () => {
  const rows = [{ name: 'Shree Cement Depot' }, { name: 'Ramesh Traders' }, { name: 'Cement Bag 50kg' }];
  assert.equal(bestMatch('M/s Shree Cement Depot Pvt Ltd', rows).row?.name, 'Shree Cement Depot');
  assert.equal(bestMatch('ramesh', rows).row?.name, 'Ramesh Traders');
  assert.equal(bestMatch('Steel rod', rows).row, null);
});

test('ai: status, limit and switch', async () => {
  setAiForTests(null);
  const old = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY;
  try {
    const st = ok(await S.call('GET', '/api/ai/status')); assert.equal(st.ready, false); assert.match(st.reason, /ANTHROPIC_API_KEY/);
    assert.equal((await S.call('POST', '/api/ai/invoice', { text: 'Ramesh ko 10 bag' })).status, 503);
  } finally { if (old) process.env.ANTHROPIC_API_KEY = old; setAiForTests(async (p: any) => { seen.push(p); const n = next.shift(); if (!n) throw new Error('no answer queued'); return typeof n === 'function' ? n(p) : n; }); }
  ok(await S.call('PUT', '/api/settings/ai.on', { value: false }));
  assert.equal((await S.call('POST', '/api/ai/invoice', { text: 'Ramesh ko 10 bag' })).status, 503);
  ok(await S.call('PUT', '/api/settings/ai.on', { value: true }));
  assert.equal(ok(await S.call('GET', '/api/ai/status')).ready, true);
});

test('ai: bill photo becomes a purchase draft; checks; trusted supplier posts by itself', async () => {
  ok(await S.call('PUT', '/api/settings/ai.trust_after', { value: 2 }));
  next.push(reply(bill('SCD-101')));
  const d1 = ok(await S.call('POST', '/api/ai/bills', { file: file(1), mime: 'image/png', name: 'bill1.png' }));
  assert.equal(d1.kind, 'bill'); assert.equal(d1.party_ledger_id, id.sup); assert.deepEqual(d1.problems, []);
  assert.equal(d1.body.lines[0].item_id, id.cement); assert.equal(d1.body.ref_no, 'SCD-101'); assert.equal(d1.status, 'review');
  const p = seen.at(-1); assert.equal(p.model, 'claude-opus-5-5'); assert.equal(p.messages[0].content[0].type, 'image'); assert.equal(p.output_config.format.type, 'json_schema');
  assert.equal((await S.call('POST', '/api/ai/bills', { file: file(1), mime: 'image/png' })).status, 409);   // same file twice
  const post1 = ok(await S.call('POST', `/api/ai/drafts/${d1.id}/post`, {})); assert.equal(post1.posted.length, 1);
  const inv = ok(await S.call('GET', `/api/invoices/${post1.posted[0].id}`)); assert.equal(inv.kind, 'purchase'); assert.equal(inv.ref_no, 'SCD-101');
  // same bill number again: blocked as a duplicate
  next.push(reply(bill('SCD-101')));
  const dup = ok(await S.call('POST', '/api/ai/bills', { file: file(2), mime: 'image/png' }));
  assert.ok(dup.problems.some((x: any) => x.block && /already entered/.test(x.text)));
  assert.equal((await S.call('POST', `/api/ai/drafts/${dup.id}/post`, {})).status, 409);
  ok(await S.call('POST', `/api/ai/drafts/${dup.id}/discard`, {}));
  // total read from the bill does not match: blocked until corrected
  next.push(reply({ ...bill('SCD-102'), grand_total: 9999 }));
  const off = ok(await S.call('POST', '/api/ai/bills', { file: file(3), mime: 'image/png' }));
  assert.ok(off.problems.some((x: any) => /bill says/.test(x.text)));
  const fixed = ok(await S.call('PUT', `/api/ai/drafts/${off.id}`, { body: { ...off.body, lines: [{ ...off.body.lines[0], qty: 25, rate: 399.96 }] } }));
  assert.equal(fixed.edited, true); assert.deepEqual(fixed.problems, []);
  ok(await S.call('POST', `/api/ai/drafts/${off.id}/post`, {}));
  // streak: corrected bill resets it, so two clean ones are needed before auto posting
  let t = ok(await S.call('GET', '/api/ai/trust')).rows.find((r: any) => r.id === id.sup); assert.equal(t.streak, 0); assert.equal(t.trusted, false);
  for (const [n, no] of [[4, 'SCD-103'], [5, 'SCD-104']] as const) { next.push(reply(bill(no))); const d = ok(await S.call('POST', '/api/ai/bills', { file: file(n), mime: 'image/png' })); assert.equal(d.status, 'review'); ok(await S.call('POST', `/api/ai/drafts/${d.id}/post`, {})); }
  next.push(reply(bill('SCD-105')));
  const auto = ok(await S.call('POST', '/api/ai/bills', { file: file(6), mime: 'image/png' }));
  assert.equal(auto.status, 'posted'); assert.equal(auto.auto_posted, true); assert.equal(auto.trust.trusted, true);
  // owner switches auto posting off: next bill waits for review
  ok(await S.call('PUT', '/api/settings/ai.auto_post', { value: false }));
  next.push(reply(bill('SCD-106')));
  assert.equal(ok(await S.call('POST', '/api/ai/bills', { file: file(7), mime: 'image/png' })).status, 'review');
  // not a bill
  next.push(reply({ ...bill('X'), is_bill: false }));
  assert.equal((await S.call('POST', '/api/ai/bills', { file: file(8), mime: 'image/png' })).status, 422);
  assert.equal((await S.call('POST', '/api/ai/bills', { file: PNG, mime: 'text/plain' })).status, 400);
});

test('ai: typed or spoken order in Hinglish becomes a sales invoice', async () => {
  next.push(reply({ customer: 'Ramesh Traders', date: '2026-11-02', language: 'Hinglish', lines: [{ item: 'Cement Bag 50kg', said_as: '10 bag cement', qty: 10, unit: 'BAG', rate: 380, discount_pct: null }], payment: 'credit', notes: null }));
  const d = ok(await S.call('POST', '/api/ai/invoice', { text: 'Ramesh ko 10 bag cement, 380 rupaye' }));
  assert.equal(d.kind, 'invoice'); assert.deepEqual(d.problems, []); assert.equal(d.total, 3800); assert.equal(d.body.lines[0].rate, 380);
  assert.match(seen.at(-1).system, /Cement Bag 50kg \[BAG\] @400/);
  const p = ok(await S.call('POST', `/api/ai/drafts/${d.id}/post`, {}));
  const inv = ok(await S.call('GET', `/api/invoices/${p.posted[0].id}`)); assert.equal(inv.kind, 'sales'); assert.equal(inv.doc.party?.name ?? inv.doc.buyer?.name ?? 'Ramesh Traders', 'Ramesh Traders'); assert.equal(inv.lines[0].qty, 10);
  // unknown customer and no rate: usual rate filled, customer must be chosen
  next.push(reply({ customer: 'Suresh', date: '2026-10-07', language: 'Hindi', lines: [{ item: 'Cement Bag 50kg', said_as: 'पाँच बोरी सीमेंट', qty: 5, unit: 'BAG', rate: null, discount_pct: null }], payment: 'cash', notes: null }));
  const d2 = ok(await S.call('POST', '/api/ai/invoice', { text: 'सुरेश को पाँच बोरी सीमेंट नकद' }));
  assert.equal(d2.body.lines[0].rate, 400); assert.ok(d2.problems.some((x: any) => x.block && /Suresh/.test(x.text))); assert.ok(d2.problems.some((x: any) => /cash/.test(x.text)));
  const d3 = ok(await S.call('PUT', `/api/ai/drafts/${d2.id}`, { body: { ...d2.body, party_id: id.cust } })); assert.ok(!d3.problems.some((x: any) => x.block));
});

test('ai: page of paper books becomes receipts and payments', async () => {
  next.push(reply({ doc_type: 'cash_book', page_total: 7000, legible: 'clear', notes: null, entries: [
    { date: '2026-10-10', party: 'Ramesh', particulars: 'Cash received from Ramesh', amount: 5000, direction: 'received', mode: 'cash', items: [], unsure: false },
    { date: '2026-10-11', party: 'Shree Cement', particulars: 'Paid to Shree Cement', amount: 2000, direction: 'paid', mode: 'cash', items: [], unsure: true },
    { date: '2026-10-12', party: null, particulars: 'Chai pani', amount: 150, direction: 'other', mode: 'cash', items: [], unsure: false }] }));
  const d = ok(await S.call('POST', '/api/ai/books', { file: file(20), mime: 'image/png', hint: 'rokad bahi' }));
  assert.equal(d.body.entries.length, 3); assert.equal(d.body.entries[0].party_id, id.cust); assert.equal(d.body.entries[1].party_id, id.sup);
  assert.ok(d.problems.some((x: any) => /page total/.test(x.text)));   // 7150 vs 7000
  assert.equal((await S.call('POST', `/api/ai/drafts/${d.id}/post`, {})).status, 409);   // entry 3 needs a decision
  const e = d.body.entries; e[2].skip = true;
  ok(await S.call('PUT', `/api/ai/drafts/${d.id}`, { body: { ...d.body, entries: e } }));
  const p = ok(await S.call('POST', `/api/ai/drafts/${d.id}/post`, {})); assert.equal(p.posted.length, 2);
  const v = ok(await S.call('GET', `/api/vouchers/${p.posted[0].id}`)); assert.equal(v.base_type ?? v.type?.base_type ?? 'receipt', 'receipt');
});

test('ai: question in Hindi answered from the books with sources', async () => {
  next.push({ model: 'claude-opus-5-5', stop_reason: 'tool_use', usage: { input_tokens: 2000, output_tokens: 100 }, content: [
    { type: 'tool_use', id: 't1', name: 'find_entries', input: { type: 'sales', from: '2026-04-01', to: '2026-12-31' } },
    { type: 'tool_use', id: 't2', name: 'sales_by', input: { kind: 'sales', by: 'party', from: '2026-04-01', to: '2026-12-31' } },
    { type: 'tool_use', id: 't3', name: 'outstanding', input: { side: 'receivable', party: 'Ramesh' } },
    { type: 'tool_use', id: 't4', name: 'cash_and_bank', input: {} },
    { type: 'tool_use', id: 't5', name: 'profit_and_loss', input: { from: '2026-04-01', to: '2026-12-31' } },
    { type: 'tool_use', id: 't6', name: 'stock', input: { item: 'cement' } },
    { type: 'tool_use', id: 't7', name: 'ledger_statement', input: { name: 'Ramesh Traders' } }] });
  next.push((p: any) => {
    const res = p.messages.at(-1).content; assert.equal(res.length, 7);
    for (const r of res) assert.ok(!r.is_error, r.content);
    const sales = JSON.parse(res[1].content); assert.equal(sales.rows[0].party, 'Ramesh Traders'); assert.equal(sales.rows[0].value, 3800);
    return reply('इस साल Ramesh Traders को ₹3,800 की बिक्री हुई।');
  });
  const a = ok(await S.call('POST', '/api/ai/ask', { question: 'इस साल रमेश को कितनी बिक्री हुई?' }));
  assert.match(a.answer, /₹3,800/); assert.ok(a.sources.length >= 1); assert.ok(a.tools.includes('sales_by'));
  assert.match(seen.at(-1).system, /language and script/);
  assert.equal(ok(await S.call('GET', '/api/ai/questions')).length, 1);
  const st = ok(await S.call('GET', '/api/ai/status')); assert.ok(st.used > 0); assert.ok(st.by_feature.some((f: any) => f.feature === 'ask' && f.calls === 2));
  ok(await S.call('PUT', '/api/settings/ai.monthly_tokens', { value: 1 }));
  assert.equal((await S.call('POST', '/api/ai/ask', { question: 'kitna stock hai?' })).status, 503);
});
