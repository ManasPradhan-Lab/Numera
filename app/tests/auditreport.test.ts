// PLT-33 audit trail report: summary, entries changed field by field, cancelled, back-dated, master changes, the integrity
// check (row hashes and seals) finding a row changed behind the application's back, and the Excel workbook.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { signedIn } from './session.ts';
import { verifyAudit, sealAudit, diff } from '../server/src/routes/auditreport.ts';

let s: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const id: Record<string, string> = {};
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

before(async () => {
  s = await signedIn('owner');
  id.rent = ok(await s.call('POST', '/api/ledgers', { name: 'Office Rent', group_id: await s.group('ie') })).id;
  id.cash = await s.ledger('cash');
  const v1 = ok(await s.call('POST', '/api/vouchers', { type: 'payment', date: today, narration: 'Rent', lines: [{ ledger_id: id.rent, dr: 25000 }, { ledger_id: id.cash, cr: 25000 }] }));
  id.v1 = v1.id;
  ok(await s.call('PUT', `/api/vouchers/${v1.id}`, { type: 'payment', date: today, narration: 'Rent for November', lines: [{ ledger_id: id.rent, dr: 27000 }, { ledger_id: id.cash, cr: 27000 }] }));
  const v2 = ok(await s.call('POST', '/api/vouchers', { type: 'payment', date: '2026-04-10', narration: 'Old rent', lines: [{ ledger_id: id.rent, dr: 1000 }, { ledger_id: id.cash, cr: 1000 }] }));
  ok(await s.call('POST', `/api/vouchers/${v2.id}/cancel`, { reason: 'Entered twice' }));
  ok(await s.call('PUT', `/api/ledgers/${id.rent}`, { name: 'Office Rent Paid', group_id: await s.group('ie') }));
});
after(async () => { await s.done(); });

test('audit.diff: nested values and lines, field by field', () => {
  const d = diff({ narration: 'a', lines: [{ dr: 1 }, { cr: 1 }], updated_at: 1 }, { narration: 'b', lines: [{ dr: 2 }, { cr: 1 }], updated_at: 2 });
  assert.deepEqual(d.map(x => x.field), ['narration', 'lines[1].dr']);
});

test('audit.report: changes, cancellations, back-dated entries and master changes', async () => {
  assert.equal((await s.call('GET', '/api/audit-trail/report?from=2026-12-31&to=2026-01-01')).status, 400);
  const r = ok(await s.call('GET', `/api/audit-trail/report?from=${today}&to=${today}`));
  assert.ok(r.totals.created >= 2); assert.equal(r.totals.changed, 1); assert.equal(r.totals.cancelled, 1); assert.equal(r.totals.missing, 0);
  const ch = r.changes.find((x: any) => x.action === 'Changed'); assert.ok(ch.fields.some((f: any) => f.field === 'narration' && f.to === 'Rent for November'));
  assert.ok(ch.fields.some((f: any) => /lines\[\d\]\.(dr|cr)/.test(f.field) && f.from === '25000' && f.to === '27000'), JSON.stringify(ch.fields));
  assert.equal(r.changes.find((x: any) => x.action === 'Cancelled').reason, 'Entered twice');
  assert.ok(r.late.some((x: any) => x.date === '2026-04-10' && x.days > 7));
  assert.ok(r.masters.some((m: any) => m.record === 'Ledgers' && m.fields.some((f: any) => f.field === 'name' && f.to === 'Office Rent Paid')));
  assert.ok(r.integrity.ok); assert.ok(r.integrity.seals >= 1); assert.equal(r.integrity.unsealed, 0);
  assert.equal(r.by_user[0].name, 'Api Tester');
});

test('audit.integrity: a row changed outside the application is found; seals chain', async () => {
  ok(await s.call('POST', '/api/vouchers', { type: 'payment', date: today, narration: 'Tea', lines: [{ ledger_id: id.rent, dr: 50 }, { ledger_id: id.cash, cr: 50 }] }));
  const sealed = await sealAudit(s.db, s.company); assert.ok(sealed && sealed.rows >= 1);
  assert.equal(await sealAudit(s.db, s.company), null);                                  // nothing new
  const v = ok(await s.call('POST', '/api/audit-trail/verify', {})); assert.equal(v.ok, true); assert.ok(v.seals >= 2);
  const cl = await s.db.connect();
  try {
    await cl.query('begin');
    await cl.query('alter table audit_log disable trigger audit_log_no_update');
    await cl.query(`update audit_log set after = jsonb_set(after, '{narration}', '"Rent"') where company_id = $1 and entity = 'voucher' and action = 'update'`, [s.company]);
    const bad = await verifyAudit(cl, s.company);
    assert.equal(bad.ok, false); assert.equal(bad.bad_rows.length, 1); assert.equal(bad.broken_seals.length, 0);
    // a tamperer who also rewrites the row's hash is caught by the seal over it
    await cl.query(`update audit_log a set row_hash = audit_row_hash(a) where company_id = $1 and entity = 'voucher' and action = 'update'`, [s.company]);
    const re = await verifyAudit(cl, s.company); assert.equal(re.bad_rows.length, 0); assert.equal(re.broken_seals.length, 1); assert.equal(re.ok, false);
    await cl.query(`delete from audit_log where company_id = $1 and entity = 'ledger' and action = 'update'`, [s.company]);
    assert.ok((await verifyAudit(cl, s.company)).broken_seals.length >= 1);
  } finally { await cl.query('rollback'); cl.release(); }
  assert.equal((await verifyAudit(s.db, s.company)).ok, true);
});

test('audit.export: one workbook for the auditor; only the owner, accountant or CA reviewer', async () => {
  const x = await s.call('GET', `/api/audit-trail/export?from=${today}&to=${today}`); assert.equal(x.status, 200); assert.match(String(x.headers['content-type']), /spreadsheetml/);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load((x.body as Buffer) as any);
  assert.deepEqual(wb.worksheets.map(w => w.name), ['Summary', 'By record and action', 'By user', 'Entries changed', 'Entered late', 'Masters and settings', 'Without log row', 'Integrity']);
  assert.ok(wb.getWorksheet('Entries changed')!.rowCount >= 3);
  await s.db.query(`update user_company set role_id = (select id from role where tenant_id is null and code = 'sales') where user_id = $1`, [s.user]);
  assert.equal((await s.call('GET', '/api/audit-trail/report')).status, 403);
});
