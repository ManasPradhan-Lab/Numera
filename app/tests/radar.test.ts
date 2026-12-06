// AI-12 Compliance radar: limits close to being crossed show before they are crossed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>; let reg: any;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const ago = (n: number) => { const d = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const sig = (r: any, code: string) => r.signals.find((s: any) => s.code === code);
before(async () => { S = await signedIn('owner'); reg = ok(await S.call('POST', '/api/gst-registrations', { gstin: '27AABCS1234F1ZR', valid_from: '2025-04-01' })); });
after(async () => { await S.done(); });

test('radar: turnover limits, IRN waiting, TDS party limit and MSME 45 days', async () => {
  let r = ok(await S.call('GET', '/api/radar'));
  assert.equal(sig(r, 'einvoice_turnover').level, 'ok');
  assert.equal(sig(r, 'tax_audit').level, 'ok');
  // Last year's turnover above ₹5 crore (books do not have it): e-invoicing applies and is off.
  ok(await S.call('PUT', '/api/settings/gst.aato_prev', { value: 60000000 }));
  r = ok(await S.call('GET', '/api/radar'));
  assert.equal(sig(r, 'einvoice_turnover').level, 'error');
  assert.equal(sig(r, 'irp_30day_limit').level, 'ok');
  ok(await S.call('PUT', `/api/gst-registrations/${reg.id}`, { ...reg, valid_from: '2025-04-01', valid_to: null, einvoice_on: true }));

  // A B2B invoice 25 days old without an IRN.
  const buyer = ok(await S.call('POST', '/api/ledgers', { name: 'Kiran Traders', group_id: await S.group('sd'), gstin: '27AAACK1234Q1ZD' })).id;
  const item = ok(await S.call('POST', '/api/items', { name: 'Floor Tiles 600x600', hsn: '6907', uqc: 'BOX', gst_rate: 18 })).id;
  const svc = ok(await S.call('POST', '/api/items', { name: 'Tiling work', hsn: '995474', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: ago(25), party_id: buyer, lines: [{ item_id: svc, qty: 1, rate: 8000 }] }));
  // A contractor with three bills below ₹30,000 each: ₹84,000 of the ₹1,00,000 yearly limit.
  const con = ok(await S.call('POST', '/api/ledgers', { name: 'Ravi Contractors', group_id: await S.group('sc'), pan: 'AAAFR1234K', tds_section: 'contract' })).id;
  const lab = ok(await S.call('POST', '/api/items', { name: 'Tile laying labour', hsn: '995474', uqc: 'OTH', gst_rate: 18, is_service: true })).id;
  for (const n of [1, 2, 3]) ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: ago(20 + n), ref_no: 'RC-' + n, party_id: con, lines: [{ item_id: lab, qty: 1, rate: 28000 }] }));
  // A micro supplier on 45 days with a bill 40 days old.
  const ms = ok(await S.call('POST', '/api/ledgers', { name: 'Om Packaging', group_id: await S.group('sc'), is_bill_wise: true, credit_days: 45, msme_type: 'micro', udyam_no: 'UDYAM-MH-26-0054321' })).id;
  ok(await S.call('POST', '/api/invoices', { kind: 'purchase', date: ago(40), ref_no: 'OM-7', party_id: ms, lines: [{ item_id: item, qty: 5, rate: 500 }] }));

  r = ok(await S.call('GET', '/api/radar'));
  assert.equal(sig(r, 'einvoice_turnover').level, 'ok');
  const irn = sig(r, 'irn_pending'); assert.equal(irn.level, 'warn'); assert.equal(irn.rows.length, 1); assert.match(irn.rows[0].note, /25 days/);
  const tds = sig(r, 'tds_party_limit'); assert.equal(tds.level, 'warn'); assert.match(tds.rows[0].name, /Ravi Contractors/); assert.match(tds.rows[0].note, /16,000 left/);
  const m = sig(r, 'msme_due'); assert.equal(m.level, 'warn'); assert.match(m.rows[0].name, /Om Packaging/);
  // With the 30-day rule on, invoices past 30 days would be refused: still a warning at 25 days.
  ok(await S.call('PUT', '/api/settings/gst.einv_30day', { value: true }));
  assert.equal(sig(ok(await S.call('GET', '/api/radar')), 'irn_pending').level, 'warn');
  // The bell shows the radar's warnings.
  const a = ok(await S.call('GET', '/api/alerts'));
  assert.ok(a.alerts.some((x: any) => x.code === 'radar_tds_party_limit' && x.go === 'RD01'));
});
