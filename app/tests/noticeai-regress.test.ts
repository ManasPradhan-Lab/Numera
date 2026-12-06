// Regression (test thread, 7 Dec 2026): BUG-24 the notice assistant failed (500) when the notice named an invoice by number only
// or a party by GSTIN only; the notice copy is served with nosniff and a sandbox policy.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { setAiForTests } from '../server/src/lib/ai.ts';
let S: Awaited<ReturnType<typeof signedIn>>; const id: Record<string, string> = {}; let next: any[] = [];
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const file = (n: string) => Buffer.concat([Buffer.from(PNG, 'base64'), Buffer.from('#' + n)]).toString('base64');
const reply = (x: any) => ({ model: 'm', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: JSON.stringify(x) }] });
const READ = { is_notice: true, form: 'ASMT-10', ref_no: 'R1', issued_on: '2026-11-20', gstin: '27AABCS1234F1Z5', section: '61', period_from: '2026-04-01', period_to: '2026-06-30', subject: 's',
  tax: 100, interest: null, penalty: null, reply_by: '2026-12-20', hearing_on: null, officer: null, points: [], invoices: [] as any[], legible: 'clear' };
before(async () => {
  S = await signedIn('owner'); setAiForTests(async () => { const n = next.shift(); if (!n) throw new Error('none'); return n; });
  await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1Z5', valid_from: '2025-04-01' });
  id.sup = (await S.call('POST', '/api/ledgers', { name: 'Nr Supplier', group_id: await S.group('sc'), gstin: '27AAACK1234Q1Z1' })).body.id;
  id.item = (await S.call('POST', '/api/items', { name: 'Nr Item', hsn: '690721', uqc: 'BOX', gst_rate: 18 })).body.id;
  const b = await S.call('POST', '/api/invoices', { kind: 'purchase', date: '2026-05-10', ref_no: 'PB-77', party_id: id.sup, lines: [{ item_id: id.item, qty: 1, rate: 500 }] }); assert.equal(b.status, 200, JSON.stringify(b.body));
});
after(async () => { setAiForTests(null); await S.done(); });
const logged = async (inv: any[], tag: string) => {
  next.push(reply({ ...READ, ref_no: tag, invoices: inv }));
  const r = await S.call('POST', '/api/gst/notice-ai/read', { file: file(tag), mime: 'image/png' }); assert.equal(r.status, 200, JSON.stringify(r.body));
  const n = await S.call('POST', `/api/gst/notice-ai/papers/${r.body.id}/log`, {}); assert.equal(n.status, 200, JSON.stringify(n.body)); return { paper: r.body.id, notice: n.body.id };
};
for (const [what, inv] of [['number only', { number: 'pb-77', gstin: null }], ['GSTIN only', { number: null, gstin: '27AAACK1234Q1Z1' }]] as const) {
  test(`noticeai.regress: a notice naming an invoice by ${what} opens and finds the bill`, async () => {
    const x = await logged([inv], what.replace(/\W/g, ''));
    const a = await S.call('GET', `/api/gst/notice-ai/${x.notice}`); assert.equal(a.status, 200, JSON.stringify(a.body));
    assert.equal(a.body.evidence.named[0].found[0]?.ref_no, 'PB-77');
  });
}
test('noticeai.regress: the notice copy is served with nosniff and a sandbox policy', async () => {
  const x = await logged([], 'F');
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) select $1, created_by, company_id, now() + interval '1 hour' from gst_notice_paper where id = $2`, [createHash('sha256').update(tok).digest('hex'), x.paper]);
  const r = await S.app.inject({ method: 'GET', url: `/api/gst/notice-ai/papers/${x.paper}/file`, headers: { cookie: 'nm_sid=' + tok } });
  assert.equal(r.statusCode, 200); assert.equal(r.headers['content-type'], 'image/png');
  assert.equal(r.headers['x-content-type-options'], 'nosniff'); assert.match(String(r.headers['content-security-policy']), /sandbox/);
});

test('noticeai.regress: UX-30 a long notice keeps the latest 24 months and starts at registration', async () => {
  const { monthsOf } = await import('../server/src/routes/noticeai.ts');
  assert.deepEqual([monthsOf('2020-04-01', '2026-03-31')[0], monthsOf('2020-04-01', '2026-03-31').at(-1)], ['2024-04', '2026-03']);
  const n = await S.call('POST', '/api/gst/notices', { form: 'DRC-01', ref_no: 'LONG-1', issued_on: '2026-11-30', gstin: '27AABCS1234F1Z5', period_from: '2023-04-01', period_to: '2026-11-30', subject: 'long' });
  assert.equal(n.status, 200, JSON.stringify(n.body));
  const a = await S.call('GET', `/api/gst/notice-ai/${n.body.id}`); assert.equal(a.status, 200);
  assert.equal(a.body.evidence.months[0].month, '2025-04'); assert.equal(a.body.evidence.months.at(-1).month, '2026-11');
  assert.match(a.body.evidence.notes.join(' '), /before the GSTIN was registered/);
});
