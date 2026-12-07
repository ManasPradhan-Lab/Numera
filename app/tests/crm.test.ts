// CRM-01 leads and follow-ups, CRM-02 pipeline, CRM-03 quote to order.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const ago = (n: number) => { const d = new Date(today() + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
before(async () => {
  S = await signedIn('owner');
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Interior design service', hsn: '998391', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
});
after(async () => { await S.done(); });

test('crm: leads, follow-ups and stages; lost needs a reason; duplicates by phone refused', async () => {
  const a = ok(await S.call('POST', '/api/leads', { name: 'Neha Kulkarni', firm: 'Kulkarni Clinic', phone: '9822012345', city: 'Pune', source: 'Referral', need: 'Clinic interiors', value: 400000, next_follow_up: ago(2) }));
  id.a = a.id; assert.equal(a.stage, 'new');
  assert.equal((await S.call('POST', '/api/leads', { name: 'Neha K', phone: '9822012345' })).status, 409);
  const b = ok(await S.call('POST', '/api/leads', { name: 'Amit Rao', phone: '9890011122', source: 'Website', value: 150000 })); id.b = b.id;
  let al = ok(await S.call('GET', '/api/alerts')); assert.ok(al.alerts.some((x: any) => x.code === 'crm_followup_late'));
  const x = ok(await S.call('POST', `/api/leads/${id.a}/activity`, { kind: 'call', text: 'Wants a site visit on Saturday', next_follow_up: today() }));
  assert.equal(x.stage, 'contacted'); assert.equal(x.next_follow_up, today());
  al = ok(await S.call('GET', '/api/alerts')); assert.ok(!al.alerts.some((y: any) => y.code === 'crm_followup_late')); assert.ok(al.alerts.some((y: any) => y.code === 'crm_followup_today'));
  assert.equal((await S.call('POST', `/api/leads/${id.b}/stage`, { stage: 'lost' })).status, 400);
  ok(await S.call('POST', `/api/leads/${id.b}/stage`, { stage: 'lost', reason: 'Price too high' }));
  assert.equal((await S.call('POST', `/api/leads/${id.a}/stage`, { stage: 'quoted' })).status, 400);
  const d = ok(await S.call('GET', `/api/leads/${id.a}`)); assert.equal(d.activities.length, 1);
});

test('crm: lead becomes a customer, gets a quotation, and is won when the quotation becomes an order; pipeline figures', async () => {
  assert.equal((await S.call('POST', `/api/leads/${id.a}/quote`, { lines: [{ item_id: id.svc, qty: 1, rate: 350000 }] })).status, 400);
  const c = ok(await S.call('POST', `/api/leads/${id.a}/customer`, {}));
  assert.equal(c.customer, 'Kulkarni Clinic');
  const q = ok(await S.call('POST', `/api/leads/${id.a}/quote`, { lines: [{ item_id: id.svc, qty: 1, rate: 350000 }] }));
  assert.equal(q.stage, 'quoted'); assert.equal(q.value, 350000);
  let p = ok(await S.call('GET', '/api/crm/pipeline'));
  assert.equal(p.stages.find((s: any) => s.stage === 'quoted').n, 1); assert.equal(p.win_rate, 0);
  ok(await S.call('POST', '/api/orders', { kind: 'sales_order', date: today(), party_id: c.ledger_id, lines: [{ item_id: id.svc, qty: 1, from_doc_id: q.quote_id, from_line_no: 1 }] }));
  p = ok(await S.call('GET', '/api/crm/pipeline'));
  assert.equal(p.stages.find((s: any) => s.stage === 'won').n, 1); assert.equal(p.win_rate, 50);
  assert.equal(p.sources.find((s: any) => s.source === 'Referral').won, 1); assert.equal(p.reasons[0].reason, 'Price too high');
  const l = ok(await S.call('GET', `/api/leads/${id.a}`)); assert.equal(l.stage, 'won'); assert.equal(l.next_follow_up, null);
});
