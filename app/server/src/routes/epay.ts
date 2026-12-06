// ACC-21 e-payments from the books. Payment vouchers paid by NEFT, RTGS or IMPS that the bank has not shown yet are put in a
// batch, checked (beneficiary account and IFSC, RTGS from ₹2 lakh, IMPS up to ₹5 lakh), and written as a bulk-upload file
// for net banking. The batch is then tracked: sent, paid (UTR) or failed/returned. Statuses also follow the bank
// statement: a payment matched in bank reconciliation is paid; a deposit of the same amount marked as a return fails it.
// A live connection to a bank's API needs the bank's tie-up (and usually a fee), so this works through the upload file.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
const dmy = (d: string) => d.split('-').reverse().join('/');
export const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACNO = /^[0-9A-Z]{6,20}$/;
const MONEY = `(select g.code from account_group g where g.id = l.group_id) in ('cash','bank','bod')`;

/** Payment vouchers by NEFT/RTGS/IMPS, posted, not yet seen by the bank and not already in a live batch. */
export async function pendingPayments(db: Db, c: string, bank: string | null = null) {
  const rows = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.narration, bl.ledger_id bank_ledger_id, b.name bank, bi.mode, bl.cr::float amount, bi.instrument_no,
      p.id party_id, p.name party, p.bank->>'acno' acno, upper(p.bank->>'ifsc') ifsc, p.bank->>'name' bank_name, p.contact->>'email' email
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      join voucher_line bl on bl.voucher_id = v.id and bl.cr > 0 join ledger b on b.id = bl.ledger_id
      join bank_instrument bi on bi.voucher_line_id = bl.id and bi.mode in ('neft','rtgs','imps')
      left join lateral (select l.* from voucher_line pl join ledger l on l.id = pl.ledger_id where pl.voucher_id = v.id and pl.dr > 0 and not ${MONEY} order by pl.dr desc limit 1) p on true
    where v.company_id = $1 and vt.base_type = 'payment' and v.status = 'posted' and not v.is_optional and bl.bank_date is null
      and (select g.code from account_group g where g.id = b.group_id) in ('bank','bod') and ($2::uuid is null or bl.ledger_id = $2)
      and not exists (select 1 from epay_item e where e.voucher_id = v.id and e.status in ('queued','sent','paid'))
    order by v.date, v.number`, [c, bank])).rows;
  for (const r of rows) r.problems = problems(r);
  return rows;
}
function problems(r: any) {
  const p: string[] = [];
  if (!r.party_id) p.push('No party on the payment');
  if (!r.acno || !ACNO.test(String(r.acno).replace(/\s/g, '').toUpperCase())) p.push('Beneficiary account number missing or wrong (Ledgers, bank details)');
  if (!r.ifsc || !IFSC.test(r.ifsc)) p.push('IFSC missing or wrong: 4 letters, 0, then 6 letters or digits');
  if (r.mode === 'rtgs' && r.amount < 200000) p.push('RTGS is for ₹2 lakh and above: use NEFT');
  if (r.mode === 'imps' && r.amount > 500000) p.push('IMPS is up to ₹5 lakh: use NEFT or RTGS');
  return p;
}

async function batchOf(db: Db, c: string, id: string) {
  const b = (await db.query(`select e.*, to_char(e.date,'YYYY-MM-DD') date, l.name bank, l.bank->>'acno' debit_acno from epay_batch e join ledger l on l.id = e.bank_ledger_id where e.id = $1 and e.company_id = $2`, [id, c])).rows[0];
  if (!b) throw new Bad('Batch not found', 404);
  b.items = (await db.query(`select i.*, i.amount::float amount, to_char(i.settled_on,'YYYY-MM-DD') settled_on, v.number voucher, to_char(v.date,'YYYY-MM-DD') voucher_date, v.narration
    from epay_item i join voucher v on v.id = i.voucher_id where i.batch_id = $1 order by v.number`, [id])).rows;
  b.total = r2(b.items.reduce((a: number, i: any) => a + i.amount, 0));
  return b;
}
async function closeIfDone(db: Db, id: string) {
  await db.query(`update epay_batch set status = 'done' where id = $1 and status = 'sent' and not exists (select 1 from epay_item where batch_id = $1 and status in ('queued','sent'))`, [id]);
}

export function fileFor(b: any) {
  const head = ['Payment Type', 'Debit Account No', 'Beneficiary Name', 'Beneficiary Account No', 'IFSC', 'Amount', 'Value Date', 'Customer Reference', 'Remarks'];
  const rows = b.items.filter((i: any) => i.status !== 'failed').map((i: any) => [i.mode.toUpperCase(), b.debit_acno || '', i.beneficiary.replace(/[^A-Za-z0-9 .&-]/g, ' ').slice(0, 35).trim(), i.acno, i.ifsc,
    i.amount.toFixed(2), dmy(b.date), i.voucher.replace(/[^A-Za-z0-9/-]/g, '').slice(0, 20), (i.narration || `Payment ${i.voucher}`).replace(/[,|\r\n"]/g, ' ').slice(0, 30).trim()]);
  const sep = b.format === 'pipe' ? '|' : ',';
  const q = (v: string) => sep === ',' && /[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  return { name: `${b.number.replace(/\//g, '-')}.${b.format === 'pipe' ? 'txt' : 'csv'}`, text: [head, ...rows].map(r => r.map(q).join(sep)).join('\r\n') + '\r\n', count: rows.length };
}

/** Follow the bank statement: reconciled payments are paid (UTR from the statement); same-amount returns fail them. */
export async function followStatement(db: Db, c: string) {
  let paid = 0, failed = 0;
  const items = (await db.query(`select i.id, i.batch_id, i.amount::float amount, i.beneficiary, i.voucher_id, to_char(b.date,'YYYY-MM-DD') sent, b.bank_ledger_id
    from epay_item i join epay_batch b on b.id = i.batch_id where i.company_id = $1 and i.status = 'sent'`, [c])).rows;
  for (const it of items) {
    const m = (await db.query(`select to_char(vl.bank_date,'YYYY-MM-DD') d, s.ref, s.description from voucher_line vl left join bank_statement_line s on s.matched_line_id = vl.id
      where vl.voucher_id = $1 and vl.ledger_id = $2 and vl.cr > 0 and vl.bank_date is not null limit 1`, [it.voucher_id, it.bank_ledger_id])).rows[0];
    if (m) {
      const utr = (m.ref && /^[A-Z0-9]{10,22}$/i.test(m.ref) ? m.ref : (String(m.description || '').match(/\b[A-Z]{4}[RHN0-9][0-9A-Z]{9,17}\b/i)?.[0])) || null;
      await db.query(`update epay_item set status = 'paid', settled_on = $2, utr = coalesce(utr, $3) where id = $1`, [it.id, m.d, utr]); paid++; await closeIfDone(db, it.batch_id); continue;
    }
    const back = (await db.query(`select id, to_char(txn_date,'YYYY-MM-DD') d, description from bank_statement_line where company_id = $1 and ledger_id = $2 and deposit = $3 and matched_line_id is null
      and txn_date >= coalesce($4::date, '1900-01-01') and upper(description || ' ' || coalesce(ref,'')) ~ '(RETURN|RTN|REJECT|REVERS|FAIL|UNPAID)' limit 1`, [c, it.bank_ledger_id, it.amount, it.sent])).rows[0];
    if (back) { await db.query(`update epay_item set status = 'failed', settled_on = $2, reason = $3 where id = $1`, [it.id, back.d, 'Returned by the bank: ' + String(back.description).slice(0, 120)]); failed++; await closeIfDone(db, it.batch_id); }
  }
  return { paid, failed };
}

export function registerEpay(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/epay/pending', h(async (req) => pendingPayments(db, companyOf(req), (req.query as any)?.bank || null)));
  app.get('/api/epay/batches', h(async (req) => {
    const c = companyOf(req);
    return (await db.query(`select e.id, e.number, to_char(e.date,'YYYY-MM-DD') date, e.status, e.format, l.name bank, count(i.id)::int items, coalesce(sum(i.amount), 0)::float total,
        count(*) filter (where i.status = 'paid')::int paid, count(*) filter (where i.status = 'failed')::int failed
      from epay_batch e join ledger l on l.id = e.bank_ledger_id left join epay_item i on i.batch_id = e.id where e.company_id = $1 group by e.id, l.name order by e.date desc, e.number desc limit 200`, [c])).rows;
  }));
  app.get('/api/epay/batches/:id', h(async (req) => batchOf(db, companyOf(req), req.params.id)));
  app.get('/api/epay/batches/:id/file', h(async (req) => {
    const b = await batchOf(db, companyOf(req), req.params.id); if (b.status === 'cancelled') throw new Bad('This batch is cancelled');
    if (!b.debit_acno) throw new Bad(`Give the account number of ${b.bank} (Ledgers, bank details): the bank needs the account to debit`);
    return fileFor(b);
  }));

  app.post('/api/epay/batches', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const body: any = req.body || {};
    const ids: string[] = Array.isArray(body.voucher_ids) ? body.voucher_ids : []; if (!ids.length) throw new Bad('Choose the payments to send');
    const date = isDate(body.date) ? body.date : today(); const format = body.format === 'pipe' ? 'pipe' : 'csv';
    const all = await pendingPayments(db, c); const pick = all.filter((p: any) => ids.includes(p.id));
    if (pick.length !== ids.length) throw new Bad('Some payments are already in a batch, not posted, or not by NEFT, RTGS or IMPS');
    const banks = new Set(pick.map((p: any) => p.bank_ledger_id)); if (banks.size > 1) throw new Bad('One batch is for one bank account: choose payments from the same bank');
    const bad = pick.filter((p: any) => p.problems.length); if (bad.length) throw new Bad(`${bad[0].number}: ${bad[0].problems.join('; ')}`);
    const cl = await db.connect();
    try {
      await cl.query('begin');
      await cl.query('select pg_advisory_xact_lock(hashtext($1))', ['epay' + c]);
      const n = (await cl.query(`select count(*)::int n from epay_batch where company_id = $1`, [c])).rows[0].n + 1;
      const number = `EP/${String(n).padStart(4, '0')}`;
      const b = (await cl.query(`insert into epay_batch (company_id, number, date, bank_ledger_id, format, created_by) values ($1,$2,$3,$4,$5,$6) returning id`, [c, number, date, [...banks][0], format, req.user.id])).rows[0];
      for (const p of pick) await cl.query(`insert into epay_item (company_id, batch_id, voucher_id, party_ledger_id, mode, amount, beneficiary, acno, ifsc) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [c, b.id, p.id, p.party_id, p.mode, p.amount, str(p.bank_name || p.party, 100), String(p.acno).replace(/\s/g, '').toUpperCase(), p.ifsc]);
      await audit(cl, req, 'epay_batch', b.id, 'insert', null, { number, vouchers: ids.length });
      await cl.query('commit');
      return { id: b.id, number };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));
  app.post('/api/epay/batches/:id/sent', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = await batchOf(db, c, req.params.id); if (b.status !== 'draft') throw new Bad('Only a new batch can be marked as sent', 409);
    await db.query(`update epay_batch set status = 'sent', sent_at = now() where id = $1`, [b.id]); await db.query(`update epay_item set status = 'sent' where batch_id = $1 and status = 'queued'`, [b.id]);
    await audit(db, req, 'epay_batch', b.id, 'post', { status: 'draft' }, { status: 'sent' }); return { ok: true };
  }));
  app.post('/api/epay/batches/:id/cancel', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = await batchOf(db, c, req.params.id); if (b.status !== 'draft') throw new Bad('A batch sent to the bank cannot be cancelled: mark each payment paid or failed', 409);
    await db.query(`update epay_batch set status = 'cancelled' where id = $1`, [b.id]); await db.query(`update epay_item set status = 'failed', reason = 'Batch cancelled' where batch_id = $1`, [b.id]);
    await audit(db, req, 'epay_batch', b.id, 'cancel', { status: 'draft' }, { status: 'cancelled' }); return { ok: true };
  }));
  app.post('/api/epay/items/:id/status', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const body: any = req.body || {};
    const it = (await db.query(`select i.*, b.status bstatus from epay_item i join epay_batch b on b.id = i.batch_id where i.id = $1 and i.company_id = $2`, [req.params.id, c])).rows[0];
    if (!it) throw new Bad('Payment not found', 404); if (it.bstatus !== 'sent' && it.bstatus !== 'done') throw new Bad('Mark the batch as sent first', 409);
    const on = isDate(body.on) ? body.on : today();
    if (body.status === 'paid') {
      const utr = str(body.utr, 30).toUpperCase(); if (!/^[A-Z0-9]{10,22}$/.test(utr)) throw new Bad('Give the UTR (bank reference) the bank gave: 10 to 22 letters or digits');
      await db.query(`update epay_item set status = 'paid', utr = $2, settled_on = $3, reason = null where id = $1`, [it.id, utr, on]);
      await db.query(`update bank_instrument bi set instrument_no = $2 from voucher_line vl where bi.voucher_line_id = vl.id and vl.voucher_id = $1 and vl.cr > 0 and coalesce(bi.instrument_no,'') = ''`, [it.voucher_id, utr]);
    } else if (body.status === 'failed') {
      const reason = str(body.reason, 200); if (!reason) throw new Bad('Say why it failed (as the bank gave it)');
      await db.query(`update epay_item set status = 'failed', reason = $2, settled_on = $3 where id = $1`, [it.id, reason, on]);
    } else throw new Bad('Status must be paid or failed');
    await audit(db, req, 'epay_item', it.id, 'update', { status: it.status }, { status: body.status });
    await closeIfDone(db, it.batch_id); return { ok: true };
  }));
  app.post('/api/epay/follow', h(async (req) => { mustEdit(req); return followStatement(db, companyOf(req)); }));
}
