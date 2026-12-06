// AI-20 GST notice assistant: a notice copy is read into the NT01 fields, the books give the figures for its period
// (GSTR-1, 3B, credit in books and 2B, bills not in 2B, invoices it names), AI drafts the reply, the CA edits, checks and records it filed.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { setAiForTests } from '../server/src/lib/ai.ts';
import { monthsOf, fieldsOf } from '../server/src/routes/noticeai.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const v: Record<string, any> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const file = (n: number) => Buffer.concat([Buffer.from(PNG, 'base64'), Buffer.from('#notice' + n)]).toString('base64');
let next: any[] = []; const seen: any[] = [];
const reply = (x: any) => ({ model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 3000, output_tokens: 900 }, content: [{ type: 'text', text: JSON.stringify(x) }] });
const it = (txval: number) => [{ rt: 18, txval, igst: 0, cgst: txval * 0.09, sgst: txval * 0.09, cess: 0 }];
const READ = { is_notice: true, form: 'DRC-01C', ref_no: 'ZD271126009911', issued_on: '2026-11-20', gstin: '27AABCS1234F1Z5', section: 'Rule 88D', period_from: '2026-05-01', period_to: '2026-05-31',
  subject: 'ITC availed in GSTR-3B exceeds ITC in GSTR-2B for May 2026', tax: 540, interest: null, penalty: null, reply_by: '2026-11-27', hearing_on: null, officer: 'Superintendent, Range IV, Pune',
  points: [{ issue: 'ITC in GSTR-3B more than GSTR-2B', return_name: 'GSTR-3B', period: '2026-05', amount: 540 }], invoices: [{ number: 'KD/2026/0015', gstin: '27AAACK1234Q1Z1' }], legible: 'clear' };
const DRAFT = { summary: 'Difference is one bill the supplier reported late.', points: [{ issue: 'ITC in 3B more than 2B', department_says: '₹540 excess', books_show: 'Bill KD/2026/0015 not in 2B', position: 'explain', amount_accepted: null, documents: ['Copy of bill KD/2026/0015'] }],
  to_pay: { tax: 0, note: 'Nothing to pay if the supplier reports it.' }, reply_letter: 'To the Proper Officer,\n1. The difference of ₹540 is bill KD/2026/0015...\n[signature]', annexures: ['Bill copy'], questions_for_ca: ['Has the supplier filed GSTR-1 for May?'] };

before(async () => {
  S = await signedIn('owner');
  setAiForTests(async (p: any) => { seen.push(p); const n = next.shift(); if (!n) throw new Error('no answer queued'); return n; });
  ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' }));
  id.kaj = ok(await S.call('POST', '/api/ledgers', { name: 'Kajaria Depot Pune', group_id: await S.group('sc'), gstin: '27AAACK1234Q1Z1' })).id;
  id.mum = ok(await S.call('POST', '/api/ledgers', { name: 'Patil Constructions', group_id: await S.group('sd'), gstin: '27AAACP1234Q1Z5' })).id;
  id.tile = ok(await S.call('POST', '/api/items', { name: 'Vitrified Tile', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).id;
  const bill = (ref: string, qty: number) => S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-10', ref_no: ref, party_id: id.kaj, lines: [{ item_id: id.tile, qty, rate: 500 }] }).then(ok);
  v.a = await bill('KD/2026/0012', 20);   // 10,000 + 1,800, in 2B
  v.b = await bill('KD/2026/0015', 6);    // 3,000 + 540, supplier has not reported it
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-05-12', party_id: id.mum, lines: [{ item_id: id.tile, qty: 10, rate: 1000 }] }));
  ok(await S.call('POST', '/api/gst/gstr2b', { period: '2026-05', file_name: '2B_May.json', data: JSON.stringify({ data: { gstin: '27AABCS1234F1Z5', rtnprd: '052026', docdata: {
    b2b: [{ ctin: '27AAACK1234Q1Z1', trdnm: 'KAJARIA DEPOT', inv: [{ inum: 'KD-2026-12', dt: '10-05-2026', val: 11800, rev: 'N', itcavl: 'Y', items: it(10000) }] }] } } }) }));
});
beforeEach(() => { next = []; });
after(async () => { setAiForTests(null); await S.done(); });

test('notice.ai: months of the notice period; fields for NT01', () => {
  assert.deepEqual(monthsOf('2024-04-01', '2025-03-31').length, 12);
  assert.deepEqual(monthsOf('2026-11-15', '2027-01-10'), ['2026-11', '2026-12', '2027-01']);
  assert.deepEqual(monthsOf(null, '2026-01-01'), []);
  assert.equal(monthsOf('2020-04-01', '2026-03-31').length, 24);
  const f = fieldsOf({ form: 'XYZ-9', tax: '1200', issued_on: '20-11-2026', gstin: '27 aabcs1234f1z5' });
  assert.deepEqual([f.form, f.tax, f.issued_on, f.gstin], ['OTHER', 1200, undefined, '27AABCS1234F1Z5']);
});

test('notice.ai: read the copy, log it, figures from the books, draft, edit, check, record filed', async () => {
  next.push(reply(READ));
  const r = ok(await S.call('POST', '/api/gst/notice-ai/read', { file: file(1), mime: 'image/png', name: 'drc01c.png' }));
  assert.deepEqual([r.fields.form, r.fields.ref_no, r.fields.tax, r.fields.due_on, r.again], ['DRC-01C', 'ZD271126009911', 540, '2026-11-27', false]);
  // The same copy again is not read twice.
  const again = ok(await S.call('POST', '/api/gst/notice-ai/read', { file: file(1), mime: 'image/png' })); assert.equal(again.again, true); assert.equal(seen.length, 1);
  // Not a notice.
  next.push(reply({ ...READ, is_notice: false }));
  assert.equal((await S.call('POST', '/api/gst/notice-ai/read', { file: file(2), mime: 'image/png' })).status, 422);

  const n = ok(await S.call('POST', `/api/gst/notice-ai/papers/${r.id}/log`, { owner_name: 'CA Joshi' }));
  assert.deepEqual([n.form, n.ref_no, n.due_on, n.owner_name, n.period_from], ['DRC-01C', 'ZD271126009911', '2026-11-27', 'CA Joshi', '2026-05-01']);
  assert.equal((await S.call('POST', `/api/gst/notice-ai/papers/${r.id}/log`, {})).status, 409);
  const img = await S.call('GET', `/api/gst/notice-ai/papers/${r.id}/file`); assert.equal(img.status, 200);

  const a = ok(await S.call('GET', `/api/gst/notice-ai/${n.id}`));
  assert.equal(a.paper.read.ref_no, 'ZD271126009911');
  const m = a.evidence.months[0];
  assert.deepEqual([m.month, m.itc_claimed, m.itc_books, m.itc_2b, m.gstr1_tax], ['2026-05', 2340, 2340, 1800, 1800]);
  assert.deepEqual([a.evidence.gaps.itc_over_2b, a.evidence.gaps.gstr1_over_3b], [540, 0]);
  const miss = a.evidence.mismatches.find((x: any) => x.bill_no === 'KD/2026/0015'); assert.equal(miss.status, 'In books only'); assert.equal(miss.tax, 540);
  assert.equal(a.evidence.named[0].found.some((x: any) => x.ref_no === 'KD/2026/0015'), true);   // the bill the notice names is found
  assert.equal(a.drafts.length, 0); assert.equal(a.ai.ready, true);

  next.push(reply(DRAFT));
  const d = ok(await S.call('POST', `/api/gst/notice-ai/${n.id}/draft`, { notes: 'Supplier says he will file GSTR-1 amendment in December.' }));
  const sent = seen.at(-1).messages[0].content[0].text;
  assert.match(sent, /"itc_over_2b":540/); assert.match(sent, /KD\/2026\/0015/); assert.match(sent, /amendment in December/); assert.match(sent, /DRC-01C Part B/);
  assert.equal(seen.at(-1).output_config.format.type, 'json_schema');
  assert.deepEqual([d.status, d.draft.points[0].position, d.reply.startsWith('To the Proper Officer')], ['draft', 'explain', true]);

  // Record filed only after checking; checked drafts are locked; filed adds a reply step.
  assert.match((await S.call('POST', `/api/gst/notice-ai/drafts/${d.id}/filed`, { ref_no: 'AD271126000123X' })).body.error, /checked/);
  const e = ok(await S.call('PUT', `/api/gst/notice-ai/drafts/${d.id}`, { reply: d.reply + '\nAnnexure A: bill copy.' })); assert.match(e.reply, /Annexure A/);
  const k = ok(await S.call('PUT', `/api/gst/notice-ai/drafts/${d.id}`, { status: 'checked' })); assert.equal(k.status, 'checked'); assert.ok(k.checked_by);
  assert.equal((await S.call('PUT', `/api/gst/notice-ai/drafts/${d.id}`, { reply: 'x' })).status, 400);
  assert.equal((await S.call('POST', `/api/gst/notice-ai/drafts/${d.id}/filed`, {})).status, 400);
  const fl = ok(await S.call('POST', `/api/gst/notice-ai/drafts/${d.id}/filed`, { ref_no: 'AD271126000123X', on_date: '2026-11-25' }));
  assert.equal(fl.notice.status, 'replied'); assert.equal(fl.notice.steps.at(-1).ref_no, 'AD271126000123X');
  const after = ok(await S.call('GET', `/api/gst/notice-ai/${n.id}`)); assert.equal(after.drafts[0].status, 'filed');
});

test('notice.ai: no period means no return figures, with a note; closed notices get no draft', async () => {
  const n = ok(await S.call('POST', '/api/gst/notices', { form: 'OTHER', ref_no: 'LTR-4', issued_on: '2026-11-30', subject: 'Letter asking for stock statement' }));
  const a = ok(await S.call('GET', `/api/gst/notice-ai/${n.id}`));
  assert.equal(a.evidence.months.length, 0); assert.match(a.evidence.notes[0], /no period/);
  ok(await S.call('PUT', `/api/gst/notices/${n.id}`, { status: 'closed', outcome: 'Stock statement given' }));
  assert.equal((await S.call('POST', `/api/gst/notice-ai/${n.id}/draft`, {})).status, 400);
});
