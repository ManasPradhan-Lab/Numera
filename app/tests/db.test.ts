// Database guards that a CA would check first. Each test runs in a rolled-back transaction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inTx, newCompany, addVoucher } from './helpers.ts';

const immediate = (c: any) => c.query('set constraints all immediate');

test('acc.coa: new company gets the Indian chart of accounts, voucher types and settings', () => inTx(async c => {
  const co = await newCompany(c);
  const q = async (sql: string) => +(await c.query(sql, [co.id])).rows[0].n;
  assert.equal(await q('select count(*) n from account_group where company_id=$1'), 28);
  assert.equal(await q('select count(*) n from voucher_type where company_id=$1'), 10);
  assert.equal(await q('select count(*) n from number_series where company_id=$1'), 10);
  assert.ok(await q('select count(*) n from company_setting where company_id=$1') >= 20);
  const fy = (await c.query('select label, starts_on::text s, ends_on::text e from fiscal_year where company_id=$1', [co.id])).rows[0];
  assert.deepEqual(fy, { label: 'FY 2026-27', s: '2026-04-01', e: '2027-03-31' });
}));

test('acc.coa: capital group is named for the constitution (LLP, partnership, company)', () => inTx(async c => {
  for (const [k, name] of [['llp', "Partners' Contribution"], ['partnership', "Partners' Capital"], ['pvt_ltd', 'Share Capital'], ['proprietor', 'Capital Account']]) {
    const co = await newCompany(c, k);
    const r = (await c.query(`select name from account_group where company_id=$1 and code='cap'`, [co.id])).rows[0];
    assert.equal(r.name, name);
  }
}));

test('acc.voucher: a balanced voucher posts and the trial balance agrees', () => inTx(async c => {
  const co = await newCompany(c);
  await addVoucher(c, co.id, await co.vt('sales'), '2026-05-10',
    [[await co.led('cash'), 1180, 0], [await co.led('sales'), 0, 1000], [await co.led('cgst_out'), 0, 90], [await co.led('sgst_out'), 0, 90]]);
  await immediate(c);
  const tb = (await c.query(`select sum(debit) d, sum(credit) cr, sum(closing) cl from trial_balance($1,'2026-04-01','2027-03-31')`, [co.id])).rows[0];
  assert.equal(+tb.d, 1180); assert.equal(+tb.cr, 1180); assert.equal(+tb.cl, 0);
}));

test('acc.voucher: an unbalanced voucher is refused', () => inTx(async c => {
  const co = await newCompany(c);
  await addVoucher(c, co.id, await co.vt('journal'), '2026-05-10', [[await co.led('cash'), 100, 0], [await co.led('sales'), 0, 90]]);
  await assert.rejects(immediate(c), /does not balance/);
}));

test('acc.voucher: a line cannot carry both debit and credit', () => inTx(async c => {
  const co = await newCompany(c);
  await assert.rejects(addVoucher(c, co.id, await co.vt('journal'), '2026-05-10', [[await co.led('cash'), 100, 100]]), /check constraint/);
}));

test('acc.lock: vouchers on or before the lock date cannot be added or changed', () => inTx(async c => {
  const co = await newCompany(c);
  const cash = await co.led('cash'), sales = await co.led('sales'), jv = await co.vt('journal');
  const v = await addVoucher(c, co.id, jv, '2026-06-15', [[cash, 50, 0], [sales, 0, 50]]);
  await c.query(`update company_setting set value='"2026-06-30"' where company_id=$1 and key='acc.lock_date'`, [co.id]);
  await c.query('savepoint a');
  await assert.rejects(c.query(`update voucher set narration='x' where id=$1`, [v]), /locked up to 2026-06-30/);
  await c.query('rollback to savepoint a');
  await assert.rejects(addVoucher(c, co.id, jv, '2026-06-01', [[cash, 1, 0], [sales, 0, 1]]), /locked/);
  await c.query('rollback to savepoint a');
  await addVoucher(c, co.id, jv, '2026-07-01', [[cash, 1, 0], [sales, 0, 1]]); // after lock date is fine
  await immediate(c);
}));

test('acc.optional: optional vouchers stay out of the books; reversing journals drop out after their date', () => inTx(async c => {
  const co = await newCompany(c);
  const cash = await co.led('cash'), sales = await co.led('sales');
  await addVoucher(c, co.id, await co.vt('journal'), '2026-05-01', [[cash, 500, 0], [sales, 0, 500]], { is_optional: true });
  await addVoucher(c, co.id, await co.vt('revjournal'), '2026-05-31', [[cash, 70, 0], [sales, 0, 70]], { reverse_on: '2026-06-01' });
  await immediate(c);
  const bal = async (to: string) => +(await c.query(`select closing from trial_balance($1,'2026-04-01',$2) where ledger_id=$3`, [co.id, to, cash])).rows[0].closing;
  assert.equal(await bal('2026-05-31'), 70);
  assert.equal(await bal('2026-06-30'), 0);
}));

test('acc.series: number series gives the next number with prefix and padding', () => inTx(async c => {
  const co = await newCompany(c);
  const s = (await c.query(`select ns.id from number_series ns join voucher_type vt on vt.id=ns.voucher_type_id where vt.company_id=$1 and vt.code='sales'`, [co.id])).rows[0].id;
  const a = (await c.query('select next_voucher_number($1) n', [s])).rows[0].n;
  const b = (await c.query('select next_voucher_number($1) n', [s])).rows[0].n;
  assert.equal(a, 'SI/0001'); assert.equal(b, 'SI/0002');
}));

test('plat.audit: the audit log cannot be edited or deleted', () => inTx(async c => {
  const co = await newCompany(c);
  await c.query('savepoint a');
  await assert.rejects(c.query('update audit_log set action=$1 where company_id=$2', ['delete', co.id]), /append-only/);
  await c.query('rollback to savepoint a');
  await assert.rejects(c.query('delete from audit_log where company_id=$1', [co.id]), /append-only/);
}));

test('gst.formats: GSTIN and PAN formats are checked', () => inTx(async c => {
  const co = await newCompany(c);
  await c.query('savepoint a');
  await assert.rejects(c.query(`insert into gst_registration (company_id, gstin, state_code, valid_from) values ($1,'27ABC','27','2026-04-01')`, [co.id]), /check constraint/);
  await c.query('rollback to savepoint a');
  await assert.rejects(c.query(`update company set pan='ABC123' where id=$1`, [co.id]), /check constraint/);
}));

test('plat.multigstin: a company can hold GSTINs in several states with branches', () => inTx(async c => {
  const co = await newCompany(c);
  const g1 = (await c.query(`insert into gst_registration (company_id, gstin, state_code, valid_from) values ($1,'27AABCT1234F1Z5','27','2026-04-01') returning id`, [co.id])).rows[0].id;
  const g2 = (await c.query(`insert into gst_registration (company_id, gstin, state_code, valid_from) values ($1,'29AABCT1234F1Z1','29','2026-04-01') returning id`, [co.id])).rows[0].id;
  await c.query(`insert into branch (company_id, code, name, state_code, gst_registration_id) values ($1,'BLR','Bengaluru','29',$2)`, [co.id, g2]);
  const n = +(await c.query('select count(*) n from gst_registration where company_id=$1', [co.id])).rows[0].n;
  assert.equal(n, 2); assert.ok(g1);
}));
