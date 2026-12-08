// APT-05 Payment while booking. Uses the customer portal's gateway settings (Sales > Customer Portal > Settings: test or
// Razorpay), so a business sets up one gateway. The gateway's signed webhook (/api/apt-pub/gateway/<hook key>) marks the
// booking paid and posts the receipt on account of the customer (a ledger is made under Sundry Debtors when the customer is
// new). An event seen twice is ignored. A GST invoice is made from the booking when it is done (book.ts) and settles it.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, h } from '../routes/common.ts';
import { cpSettings } from '../cportal/core.ts';
import { cpBooks } from '../cportal/books.ts';
import { gatewayOf } from '../cportal/pay.ts';
import { testEvent } from '../cportal/gateway.ts';
import { moduleOn } from '../lib/console.ts';
import { notify, tellStaff } from './notify.ts';

export const APT_GATEWAY_OPEN = ['/api/apt-pub/gateway/:hook'];

export function aptPay(app: FastifyInstance, db: pg.Pool) {
  const B = cpBooks(app, db);
  /** The customer's ledger: the booking's, else one with the same mobile or e-mail, else a new one under Sundry Debtors. */
  async function ledgerFor(c: string, b: any, as: any) {
    if (b.ledger_id) return b.ledger_id as string;
    const ten = String(b.phone ?? '').replace(/\D/g, '').slice(-10);
    const found = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'sd' and (
        ($2 <> '' and right(regexp_replace(coalesce(l.contact->>'phone',''), '\\D', '', 'g'), 10) = $2) or ($3 <> '' and lower(l.contact->>'email') = lower($3))) order by l.name limit 1`, [c, ten, b.email ?? ''])).rows[0]?.id;
    let id = found;
    if (!id) {
      const g = (await db.query(`select id from account_group where company_id = $1 and code = 'sd'`, [c])).rows[0].id;
      let name = String(b.name).slice(0, 90); if ((await db.query(`select 1 from ledger where company_id = $1 and lower(name) = lower($2)`, [c, name])).rowCount) name = `${name} (${ten || b.number})`;
      id = (await B.call(as, 'POST', '/api/ledgers', { name, group_id: g, accept_gstin: true, contact: { phone: b.phone || undefined, email: b.email || undefined } })).id;
    }
    await db.query(`update apt_booking set ledger_id = $2 where id = $1`, [b.id, id]); return id as string;
  }
  /** Posts the receipt of a paid booking (once). */
  async function postReceipt(id: string) {
    const b = (await db.query(`select * from apt_booking where id = $1`, [id])).rows[0]; if (!b || b.pay_status !== 'paid' || b.receipt_id) return null;
    const c = b.company_id; const s = await cpSettings(db, c);
    try {
      const v = await B.asUser(c, async as => {
        const party = await ledgerFor(c, b, as);
        const into = s.clearing_ledger ?? await B.ledgerFor(c, 'pg_account', `Payment Gateway Account (${b.pay_gateway === 'test' ? 'Test' : 'Razorpay'})`, 'bank');
        const fee = Math.round(+b.pay_fee * 100) / 100; const feeL = fee > 0 ? s.fee_ledger ?? await B.ledgerFor(c, 'pg_charges', 'Payment Gateway Charges', 'ie') : null;
        const date = new Date(b.paid_at || Date.now()).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        return B.receipt(as, { date, into, fee_ledger: feeL, fee, party, mode: 'upi', ref: String(b.payment_id || b.pay_order_id).slice(0, 30), bills: [], on_account: +b.price, bank: true,
          narration: `Paid online for appointment ${b.number} (${b.pay_gateway === 'test' ? 'TEST gateway' : b.pay_gateway} ${b.payment_id ?? ''})` });
      });
      await db.query(`update apt_booking set pay_status = 'posted', receipt_id = $2, pay_error = null where id = $1`, [id, v.id]); return v;
    } catch (e: any) { await db.query(`update apt_booking set pay_error = $2 where id = $1`, [id, 'Receipt not posted: ' + String(e.message).slice(0, 200)]); return null; }
  }
  /** Starts a gateway order for a booking that has something to pay. */
  async function startOrder(b: any) {
    const c = b.company_id; const s = await cpSettings(db, c); const gw = gatewayOf(s);
    const company = (await db.query(`select name from company where id = $1`, [c])).rows[0].name;
    let o; try { o = await gw.createOrder({ amount: +b.price, receipt: b.number, notes: { booking: b.number, customer: String(b.name).slice(0, 60) }, company }); } catch (e: any) { throw new Bad(e.message || 'The gateway did not answer', 502); }
    await db.query(`update apt_booking set pay_status = 'due', pay_gateway = $2, pay_order_id = $3, pay_error = null where id = $1`, [b.id, gw.name, o.order_id]);
    return { ...o.checkout, test: gw.name === 'test', amount: +b.price };
  }
  /** Test gateway only: the customer's "Pay (test)" button sends the gateway's own signed event to the webhook. */
  async function testPay(b: any, result: 'success' | 'failed') {
    const s = await cpSettings(db, b.company_id);
    if (b.pay_gateway !== 'test' || s.gateway !== 'test') throw new Bad('This is not a test payment', 409);
    const ev = testEvent(s.hook_key, { order_id: b.pay_order_id, amount: +b.price, fee_pct: s.fee_pct }, result);
    const x = await app.inject({ method: 'POST', url: `/api/apt-pub/gateway/${s.hook_key}`, payload: ev.raw, headers: { 'content-type': 'application/json', 'x-razorpay-signature': ev.signature } });
    if (x.statusCode !== 200) throw new Bad(JSON.parse(x.body || '{}').error || 'The test gateway failed', 502);
  }

  app.register(async (sub) => {
    sub.addContentTypeParser('application/json', { parseAs: 'string' }, (req: any, body: string, done) => { req.rawBody = body; try { done(null, body ? JSON.parse(body) : {}); } catch (e: any) { e.statusCode = 400; done(e, undefined); } });
    sub.post('/api/apt-pub/gateway/:hook', h(async (req) => {
      const hook = String(req.params.hook || ''); if (!/^[A-Za-z0-9_-]{20,40}$/.test(hook)) throw new Bad('Unknown', 404);
      const row = (await db.query(`select company_id from cp_setting where hook_key = $1`, [hook])).rows[0]; if (!row) throw new Bad('Unknown', 404);
      const c = row.company_id; if (!(await moduleOn(db, c, 'appointments'))) throw new Bad('Unknown', 404);
      const gw = gatewayOf(await cpSettings(db, c));
      if (!gw.verify(req.rawBody || '', req.headers['x-razorpay-signature'] as string | undefined)) throw new Bad('Bad signature', 401);
      const ev = gw.parse(req.body); if (!ev) return { ok: true, ignored: true };
      const b = (await db.query(`select * from apt_booking where company_id = $1 and pay_gateway = $2 and pay_order_id = $3`, [c, gw.name, ev.order_id])).rows[0]; if (!b) return { ok: true, ignored: true };
      const first = await db.query(`insert into apt_webhook (company_id, event_id) values ($1,$2) on conflict do nothing`, [c, ev.event_id]); if (!first.rowCount) return { ok: true, repeat: true };
      if (ev.status === 'paid') {
        if (Math.abs(ev.amount - +b.price) > 0.004) { await db.query(`update apt_booking set pay_error = $2 where id = $1`, [b.id, `Gateway amount ₹${ev.amount} is not ₹${b.price}: check with the gateway`]); return { ok: true, mismatch: true }; }
        const u = await db.query(`update apt_booking set pay_status = 'paid', payment_id = $2, pay_fee = $3, paid_at = now(), pay_error = null where id = $1 and pay_status in ('due','failed') returning id`, [b.id, ev.payment_id, ev.fee]);
        if (u.rowCount) {
          await postReceipt(b.id);
          // a booking that had to be paid is confirmed to the customer once paid
          if (b.status === 'booked' && !(await db.query(`select 1 from apt_notice where booking_id = $1 and kind = 'confirm'`, [b.id])).rowCount) { await notify(db, b.id, 'confirm').catch(() => null); await tellStaff(db, b.id, 'confirm').catch(() => null); }
        }
      } else await db.query(`update apt_booking set pay_status = 'failed', pay_error = $2 where id = $1 and pay_status = 'due'`, [b.id, ev.error || 'Payment failed']);
      return { ok: true };
    }));
  });
  return { startOrder, testPay, postReceipt, ledgerFor };
}
export type AptPay = ReturnType<typeof aptPay>;
