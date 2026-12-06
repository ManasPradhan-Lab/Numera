// ACC-21 e-payments: pending NEFT/RTGS/IMPS payments, checks, batch file, sent, paid with UTR, followed from the statement, returns.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pay = async (party: string, amount: number, mode: string, date = '2026-09-10') => ok(await S.call('POST', '/api/vouchers', { type: 'payment', date,
  lines: [{ ledger_id: party, dr: amount }, { ledger_id: id.bank, cr: amount, bank: { mode, instrument_date: date } }] }));
before(async () => {
  S = await signedIn('owner');
  id.bank = ok(await S.call('POST', '/api/ledgers', { name: 'Ep Bank', group_id: await S.group('bank'), opening: 1000000, opening_dc: 'Dr', bank: { acno: '50200012345678', ifsc: 'HDFC0001234' } })).id;
  id.a = ok(await S.call('POST', '/api/ledgers', { name: 'Ep Supplier A', group_id: await S.group('sc'), bank: { acno: '1234 5678 9012', ifsc: 'sbin0005678' } })).id;
  id.b = ok(await S.call('POST', '/api/ledgers', { name: 'Ep Supplier B, & Co', group_id: await S.group('sc'), bank: { acno: '998877665544', ifsc: 'ICIC0000999' } })).id;
  id.nob = ok(await S.call('POST', '/api/ledgers', { name: 'Ep No Bank', group_id: await S.group('sc') })).id;
});
after(async () => { await S.done(); });

test('epay: pending list with checks; batch, file, sent; paid by UTR; follow statement; return fails it; re-queue', async () => {
  const v1 = await pay(id.a, 45000, 'neft'), v2 = await pay(id.b, 250000, 'rtgs'), v3 = await pay(id.nob, 5000, 'imps'), v4 = await pay(id.a, 150000, 'rtgs');
  await pay(id.a, 1000, 'cheque');
  const p = ok(await S.call('GET', '/api/epay/pending'));
  assert.equal(p.length, 4);
  assert.ok(p.find((x: any) => x.id === v3.id).problems[0].includes('account number'));
  assert.ok(p.find((x: any) => x.id === v4.id).problems[0].includes('RTGS'));
  assert.equal((await S.call('POST', '/api/epay/batches', { voucher_ids: [v1.id, v4.id] })).status, 400);
  const b = ok(await S.call('POST', '/api/epay/batches', { voucher_ids: [v1.id, v2.id], date: '2026-09-10' }));
  assert.equal(b.number, 'EP/0001');
  assert.equal((await S.call('POST', '/api/epay/batches', { voucher_ids: [v1.id] })).status, 400);   // already in a batch
  const f = ok(await S.call('GET', `/api/epay/batches/${b.id}/file`));
  const L = f.text.trim().split('\r\n'); assert.equal(L.length, 3);
  assert.equal(L[1], `NEFT,50200012345678,Ep Supplier A,123456789012,SBIN0005678,45000.00,10/09/2026,${v1.number.replace(/[^A-Za-z0-9/-]/g, '')},Payment ${v1.number}`);
  assert.ok(L[2].startsWith('RTGS,50200012345678,Ep Supplier B  & Co,998877665544,ICIC0000999,250000.00'));
  const it = (await S.call('GET', `/api/epay/batches/${b.id}`)).body.items;
  assert.equal((await S.call('POST', `/api/epay/items/${it[0].id}/status`, { status: 'paid', utr: 'N253261234567890' })).status, 409);   // not sent yet
  ok(await S.call('POST', `/api/epay/batches/${b.id}/sent`));
  assert.equal((await S.call('POST', `/api/epay/batches/${b.id}/cancel`)).status, 409);
  const ia = it.find((x: any) => x.voucher_id === v1.id), ib = it.find((x: any) => x.voucher_id === v2.id);
  assert.equal((await S.call('POST', `/api/epay/items/${ia.id}/status`, { status: 'paid', utr: 'x' })).status, 400);
  ok(await S.call('POST', `/api/epay/items/${ia.id}/status`, { status: 'paid', utr: 'N253261234567890', on: '2026-09-11' }));
  // statement: B's RTGS goes, then comes back as a return
  ok(await S.call('POST', `/api/bank/${id.bank}/statement`, { rows: [
    { date: '2026-09-11', description: 'NEFT DR N253261234567890 EP SUPPLIER A', withdrawal: 45000 },
    { date: '2026-09-11', description: 'RTGS DR HDFCR52026091100012345 EP SUPPLIER B', ref: 'HDFCR52026091100012345', withdrawal: 250000 }] }));
  ok(await S.call('POST', `/api/bank/${id.bank}/auto-match`, {}));
  let fl = ok(await S.call('POST', '/api/epay/follow', {}));
  assert.equal(fl.paid, 1);
  let d = ok(await S.call('GET', `/api/epay/batches/${b.id}`));
  assert.equal(d.items.find((x: any) => x.id === ib.id).utr, 'HDFCR52026091100012345'); assert.equal(d.status, 'done');
  // a later batch, returned by the bank
  const v5 = await pay(id.b, 30000, 'imps', '2026-09-12');
  const b2 = ok(await S.call('POST', '/api/epay/batches', { voucher_ids: [v5.id], date: '2026-09-12', format: 'pipe' }));
  assert.ok(ok(await S.call('GET', `/api/epay/batches/${b2.id}/file`)).text.startsWith('Payment Type|Debit Account No'));
  ok(await S.call('POST', `/api/epay/batches/${b2.id}/sent`));
  ok(await S.call('POST', `/api/bank/${id.bank}/statement`, { rows: [{ date: '2026-09-13', description: 'IMPS RETURN ACCOUNT CLOSED', deposit: 30000 }] }));
  fl = ok(await S.call('POST', '/api/epay/follow', {}));
  assert.equal(fl.failed, 1);
  d = ok(await S.call('GET', `/api/epay/batches/${b2.id}`)); assert.ok(d.items[0].reason.includes('ACCOUNT CLOSED')); assert.equal(d.status, 'done');
  assert.ok(ok(await S.call('GET', '/api/epay/pending')).some((x: any) => x.id === v5.id));   // can be sent again
  const list = ok(await S.call('GET', '/api/epay/batches')); assert.equal(list.length, 2); assert.equal(list.find((x: any) => x.id === b.id).paid, 2);
});
