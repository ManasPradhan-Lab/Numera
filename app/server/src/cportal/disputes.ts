// CPT-06 Disputes on invoices. The customer raises a dispute on a bill (short supply, rate, damage, quality, tax, duplicate,
// not ordered) with the amount in question; both sides write on it; staff resolve it (with the credit note that settles it,
// if any) or reject it with the reason. While a dispute is open, that bill is left out of payment reminders (SAL-10 / RM01).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';
import { cpOf, cpLog, cpSettings, isUuid, nextNo, r2 } from './core.ts';

export const REASONS: Record<string, string> = { short_supply: 'Short supply', rate: 'Rate or discount', damaged: 'Damaged goods', quality: 'Quality', tax: 'GST or tax', duplicate: 'Billed twice', not_ordered: 'Not ordered', other: 'Other' };
const OPEN = ['open', 'answered'];

/** Bills a customer has an open dispute on, as "ledger|bill" (for reminders). */
export async function disputedBills(db: pg.Pool | pg.PoolClient, c: string): Promise<Set<string>> {
  const r = await db.query(`select ledger_id, bill_name from cp_dispute where company_id = $1 and status in ('open','answered')`, [c]).catch(() => ({ rows: [] as any[] }));
  return new Set(r.rows.map((x: any) => `${x.ledger_id}|${x.bill_name}`));
}

export function registerCpDisputes(app: FastifyInstance, db: pg.Pool) {
  const rows = async (c: string, ledger: string | null, status: string | null, id?: string) => (await db.query(`select d.id, d.number, d.ledger_id, l.name customer, d.bill_name, d.voucher_id, d.reason, d.amount::float amount, d.status, d.outcome, d.messages, cv.number credit_no, d.credit_id,
      to_char(d.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') raised_on, to_char(d.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') updated, p.name person
    from cp_dispute d join ledger l on l.id = d.ledger_id left join voucher cv on cv.id = d.credit_id left join cp_login p on p.id = d.login_id
    where d.company_id = $1 and ($2::uuid is null or d.ledger_id = $2) and ($3::text is null or d.status = $3 or ($3 = 'live' and d.status in ('open','answered'))) and ($4::uuid is null or d.id = $4)
    order by (d.status in ('open','answered')) desc, d.updated_at desc limit 300`, [c, ledger, status, id ?? null])).rows.map((r: any) => ({ ...r, reason_name: REASONS[r.reason] }));
  const say = (m: any[], by: 'customer' | 'staff', name: string, text: string) => JSON.stringify([...m, { by, name, text, at: new Date().toISOString() }]);

  app.get('/api/cp/disputes', h(async (req) => { const v = await cpOf(req); return rows(v.company_id, v.ledger_id, null); }));
  app.post('/api/cp/disputes', h(async (req) => { const v = await cpOf(req); const s = await cpSettings(db, v.company_id); if (!s.allow_disputes) throw new Bad('Please call or e-mail us about this bill', 404);
    const b: any = req.body || {}; const reason = REASONS[b.reason] ? b.reason : null; if (!reason) throw new Bad('Choose what is wrong');
    const text = str(b.text, 2000); if (text.length < 5) throw new Bad('Tell us what is wrong');
    const inv = isUuid(b.invoice_id) ? (await db.query(`select v.id, v.number, coalesce((v.doc #>> '{totals,total}')::float, 0) total from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.id = $1 and v.company_id = $2 and v.party_ledger_id = $3 and vt.base_type = 'sales' and v.status = 'posted'`, [b.invoice_id, v.company_id, v.ledger_id])).rows[0] : null;
    if (!inv) throw new Bad('Choose the invoice');
    const amount = r2(Number(b.amount)); if (!(amount > 0)) throw new Bad('Enter the amount in question'); if (inv.total && amount > inv.total + 0.004) throw new Bad(`The invoice is ₹${inv.total.toFixed(2)}: the amount in question cannot be more`);
    if ((await db.query(`select 1 from cp_dispute where company_id = $1 and voucher_id = $2 and status in ('open','answered')`, [v.company_id, inv.id])).rowCount) throw new Bad(`${inv.number} already has an open dispute: write on it`, 409);
    const bill = (await db.query(`select coalesce((select b.bill_name from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id where vl.voucher_id = $1 and vl.ledger_id = $2 and b.ref_type = 'new' limit 1), $3) n`, [inv.id, v.ledger_id, inv.number])).rows[0].n;
    for (let k = 0; k < 5; k++) { const number = await nextNo(db, v.company_id, 'cp_dispute', 'DSP');
      try { const r = (await db.query(`insert into cp_dispute (company_id, ledger_id, login_id, number, voucher_id, bill_name, reason, amount, messages) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
        [v.company_id, v.ledger_id, v.login_id, number, inv.id, bill, reason, amount, say([], 'customer', v.name, text)])).rows[0];
        await cpLog(v, 'dispute', `${number} on ${inv.number}`); return { id: r.id, number, message: `Dispute ${number} is with us. We will not remind you about ${inv.number} while it is open.` }; }
      catch (e: any) { if (e.code !== '23505') throw e; } }
    throw new Bad('Could not number it', 409); }));
  const mineOf = async (v: any, id: unknown) => { const d = isUuid(id) ? (await db.query(`select * from cp_dispute where id = $1 and company_id = $2 and ledger_id = $3`, [id, v.company_id, v.ledger_id])).rows[0] : null; if (!d) throw new Bad('No such dispute', 404); return d; };
  app.post('/api/cp/disputes/:id/reply', h(async (req) => { const v = await cpOf(req); const d = await mineOf(v, req.params.id); if (!OPEN.includes(d.status)) throw new Bad('This dispute is closed', 409);
    const text = str(req.body?.text, 2000); if (!text) throw new Bad('Write your message');
    await db.query(`update cp_dispute set messages = $2, status = 'open', updated_at = now() where id = $1`, [d.id, say(d.messages, 'customer', v.name, text)]); await cpLog(v, 'dispute_reply', d.number); return { ok: true }; }));
  app.post('/api/cp/disputes/:id/withdraw', h(async (req) => { const v = await cpOf(req); const d = await mineOf(v, req.params.id); if (!OPEN.includes(d.status)) throw new Bad('This dispute is closed', 409);
    await db.query(`update cp_dispute set status = 'withdrawn', messages = $2, updated_at = now(), closed_at = now() where id = $1`, [d.id, say(d.messages, 'customer', v.name, 'Withdrawn by the customer')]); await cpLog(v, 'dispute_withdraw', d.number); return { ok: true }; }));

  // ---------- staff (CPD1) ----------
  app.get('/api/cportal/disputes', h(async (req) => rows(companyOf(req), isUuid(req.query?.ledger) ? req.query.ledger : null, ['open', 'answered', 'resolved', 'rejected', 'withdrawn', 'live'].includes(req.query?.status) ? req.query.status : null)));
  const staffOf = async (req: any) => { const c = companyOf(req); const d = isUuid(req.params.id) ? (await db.query(`select * from cp_dispute where id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null; if (!d) throw new Bad('No such dispute', 404); return d; };
  app.get('/api/cportal/disputes/:id/credit-notes', h(async (req) => { const d = await staffOf(req);
    return (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, coalesce((v.doc #>> '{totals,total}')::float, 0) total from voucher v join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'creditnote' and v.status = 'posted' and v.date >= $3::date - 30 order by v.date desc limit 50`, [d.company_id, d.ledger_id, d.created_at])).rows; }));
  app.post('/api/cportal/disputes/:id/:act', h(async (req) => { mustEdit(req, 'sales'); const d = await staffOf(req); const act = req.params.act; const b: any = req.body || {};
    if (!OPEN.includes(d.status)) throw new Bad('This dispute is closed', 409);
    const who = req.user?.name || 'Us';
    if (act === 'reply') { const text = str(b.text, 2000); if (!text) throw new Bad('Write the reply');
      await db.query(`update cp_dispute set messages = $2, status = 'answered', updated_at = now() where id = $1`, [d.id, say(d.messages, 'staff', who, text)]); return { ok: true }; }
    if (act === 'resolve' || act === 'reject') { const outcome = str(b.outcome, 500); if (!outcome) throw new Bad(act === 'resolve' ? 'Say how it was settled' : 'Say why the bill stands');
      let credit: string | null = null;
      if (act === 'resolve' && b.credit_id) { const cn = isUuid(b.credit_id) ? (await db.query(`select v.id from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.id = $1 and v.company_id = $2 and v.party_ledger_id = $3 and vt.base_type = 'creditnote' and v.status = 'posted'`, [b.credit_id, d.company_id, d.ledger_id])).rows[0] : null;
        if (!cn) throw new Bad('Choose a credit note of this customer'); credit = cn.id; }
      await db.query(`update cp_dispute set status = $2, outcome = $3, credit_id = $4, messages = $5, updated_at = now(), closed_at = now() where id = $1`, [d.id, act === 'resolve' ? 'resolved' : 'rejected', outcome, credit, say(d.messages, 'staff', who, outcome)]);
      await audit(db, req, 'cp_dispute', d.id, 'update', { status: d.status }, { status: act === 'resolve' ? 'resolved' : 'rejected', credit }); return { ok: true }; }
    throw new Bad('Unknown action', 404); }));
}
