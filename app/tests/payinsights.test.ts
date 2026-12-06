// AI-06 late-payer insights and AI-16 collection coach: learned delay, class, expected date, reminder plan in the customer's language.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const sale = async (party: string, date: string, amount: number) => ok(await S.call('POST', '/api/invoices', { kind: 'sales', date, party_id: party, lines: [{ item_id: id.svc, qty: 1, rate: amount }] }));
const receive = async (party: string, date: string, bill: string, amount: number) => ok(await S.call('POST', '/api/vouchers', { type: 'receipt', date,
  lines: [{ ledger_id: id.bank, dr: amount, bank: { mode: 'upi', instrument_date: date } }, { ledger_id: party, cr: amount, bills: [{ ref_type: 'against', bill_name: bill, amount }] }] }));
before(async () => {
  S = await signedIn('owner');
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Pi Service', hsn: '998314', uqc: 'OTH', is_service: true, gst_rate: 18 })).id;
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Pi Bank', group_id: await S.group('bank') })).id;
  id.good = ok(await S.call('POST', '/api/ledgers', { name: 'Pi Prompt Payer', group_id: await S.group('sd'), is_bill_wise: true, credit_days: 15, contact: { phone: '9800000001' } })).id;
  id.late = ok(await S.call('POST', '/api/ledgers', { name: 'Pi Late Payer', group_id: await S.group('sd'), is_bill_wise: true, credit_days: 15, contact: { email: 'late@example.com' } })).id;
});
after(async () => { await S.done(); });

test('payinsights: delay learned from history; open bill gets expected date; coach plan in Hindi', async () => {
  // prompt: pays on day 14; late: pays 45 days after the bill (30 after due), mostly on Saturdays
  const months = ['2026-04-01', '2026-05-01', '2026-06-01', '2026-07-01'];
  for (const d of months) {
    const g = await sale(id.good, d, 10000); await receive(id.good, new Date(Date.parse(d) + 14 * 864e5).toISOString().slice(0, 10), g.number, 10000);
    const l = await sale(id.late, d, 20000); await receive(id.late, new Date(Date.parse(d) + 45 * 864e5).toISOString().slice(0, 10), l.number, 20000);
  }
  const open = await sale(id.late, '2026-09-01', 30000);
  ok(await S.call('PUT', `/api/insights/language/${id.late}`, { language: 'hi' }));
  const r = ok(await S.call('GET', '/api/insights/payers?on=2026-09-20'));
  const g = r.rows.find((x: any) => x.ledger_id === id.good), l = r.rows.find((x: any) => x.ledger_id === id.late);
  assert.equal(g.avg_late, -1); assert.equal(g.class, 'prompt'); assert.equal(g.late_share, 0);
  assert.equal(l.avg_late, 30); assert.equal(l.late_share, 100); assert.ok(['late', 'very_late'].includes(l.class)); assert.equal(l.mode, 'upi');
  assert.equal(l.open[0].bill, open.number); assert.equal(l.open[0].due, '2026-09-16'); assert.equal(l.open[0].expected, '2026-10-16');
  assert.equal(r.at_risk, 30000);
  const c = ok(await S.call('GET', '/api/insights/coach?on=2026-09-20'));
  const p = c.rows.find((x: any) => x.ledger_id === id.late).plan;
  assert.equal(p.channel, 'email'); assert.equal(p.language, 'hi'); assert.ok(p.message.includes('₹30,000.00')); assert.ok(p.english.includes(open.number));
  assert.ok(p.remind_on >= '2026-10-13' && p.remind_on <= '2026-10-19');
});
