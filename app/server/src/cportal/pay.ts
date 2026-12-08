// CPT-03 Pay online. The customer picks bills (whole or part, plus an advance if they like) and pays through the company's
// gateway. The gateway's signed webhook marks the payment paid; Numera then posts the receipt against those bills on its own:
// money into the gateway's bank account (Payment Gateway Account unless set), the gateway's charges to an expense. An event or
// payment seen twice is ignored, so nothing is posted twice. Staff see every online payment (CPO1) and can retry a posting
// that failed (for example a closed period).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, mustEdit, str, todayIst, audit } from '../routes/common.ts';
import { openP12 as unseal } from '../lib/invoicepdf.ts';
import { cpOf, cpLog, cpSettings, isUuid, nextNo, r2, type Settings } from './core.ts';
import { cpBooks } from './books.ts';
import { type Gateway, testGateway, razorpayGateway, testEvent } from './gateway.ts';

export function gatewayOf(s: Settings): Gateway {
  if (s.gateway === 'razorpay') {
    if (!s.key_id || !s.key_secret) throw new Bad('Online payment is not set up yet', 409);
    return razorpayGateway(s.key_id, unseal(s.key_secret).toString('utf8'), s.webhook_secret ? unseal(s.webhook_secret).toString('utf8') : null);
  }
  return testGateway(s.hook_key);
}

export function registerCpPay(app: FastifyInstance, db: pg.Pool) {
  const B = cpBooks(app, db);
  const ST: Record<string, string> = { created: 'Started', paid: 'Paid', failed: 'Failed', posted: 'Paid', refunded: 'Refunded' };

  app.get('/api/cp/pay/options', h(async (req) => { const v = await cpOf(req); const s = await cpSettings(db, v.company_id);
    const held = new Set((await db.query(`select bill_name from cp_dispute where company_id = $1 and ledger_id = $2 and status in ('open','answered')`, [v.company_id, v.ledger_id])).rows.map((r: any) => r.bill_name));
    const bills = (await B.pending(v.ledger_id)).filter(b => b.pending > 0.004).map(b => ({ bill: b.bill_name, date: b.bill_date, due_date: b.due_date, amount: r2(b.pending), overdue: !!b.due_date && b.due_date < todayIst(), disputed: held.has(b.bill_name) }));
    return { on: s.pay_on, gateway: s.gateway, test: s.gateway === 'test', min_pay: s.min_pay, bills }; }));

  app.post('/api/cp/pay', h(async (req) => { const v = await cpOf(req); const c = v.company_id; const s = await cpSettings(db, c); const b: any = req.body || {};
    if (!s.pay_on) throw new Bad('Online payment is switched off; please pay by bank transfer', 409);
    const open = new Map((await B.pending(v.ledger_id)).filter(x => x.pending > 0.004).map(x => [x.bill_name, r2(x.pending)]));
    const seen = new Set<string>(); const bills: { bill: string; amount: number }[] = [];
    for (const x of Array.isArray(b.bills) ? b.bills : []) { const name = str(x?.bill, 60); const amt = r2(Number(x?.amount)); if (!name || !(amt > 0)) continue;
      if (seen.has(name)) throw new Bad(`${name} is picked twice`); seen.add(name);
      const left = open.get(name); if (left == null) throw new Bad(`${name} has nothing due`); if (amt > left + 0.004) throw new Bad(`${name}: only ₹${left.toFixed(2)} is due`); bills.push({ bill: name, amount: amt }); }
    const advance = r2(Number(b.on_account || 0)); if (advance < 0) throw new Bad('The advance cannot be negative');
    const amount = r2(bills.reduce((a, x) => a + x.amount, 0) + advance); if (amount < s.min_pay) throw new Bad(`Pay at least ₹${s.min_pay.toFixed(2)}`); if (amount > 5000000) throw new Bad('Online payments are up to ₹50 lakh at a time; please use RTGS');
    if ((await db.query(`select count(*)::int n from cp_payment where login_id = $1 and created_at > now() - interval '1 hour'`, [v.login_id])).rows[0].n >= 20) throw new Bad('Too many payments started; try again in a while', 429);
    const gw = gatewayOf(s);
    for (let k = 0; k < 5; k++) { const number = await nextNo(db, c, 'cp_payment', 'OPY');
      let o; try { o = await gw.createOrder({ amount, receipt: number, notes: { customer: v.customer.slice(0, 60), number }, company: v.company }); } catch (e: any) { throw new Bad(e.message || 'The gateway did not answer', 502); }
      try { const r = (await db.query(`insert into cp_payment (company_id, ledger_id, login_id, number, gateway, order_id, amount, bills) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
          [c, v.ledger_id, v.login_id, number, gw.name, o.order_id, amount, JSON.stringify(advance > 0 ? [...bills, { bill: null, amount: advance }] : bills)])).rows[0];
        await cpLog(v, 'pay_start', `${number} ₹${amount.toFixed(2)}`); return { id: r.id, number, amount, checkout: o.checkout }; }
      catch (e: any) { if (e.code !== '23505') throw e; } }
    throw new Bad('Could not number the payment', 409); }));

  // Test gateway only: the customer's "Pay (test)" button sends the gateway's own signed event to the webhook.
  app.post('/api/cp/pay/:id/test', h(async (req) => { const v = await cpOf(req); const s = await cpSettings(db, v.company_id);
    const p = isUuid(req.params.id) ? (await db.query(`select * from cp_payment where id = $1 and company_id = $2 and ledger_id = $3`, [req.params.id, v.company_id, v.ledger_id])).rows[0] : null;
    if (!p) throw new Bad('No such payment', 404); if (p.gateway !== 'test' || s.gateway !== 'test') throw new Bad('This is not a test payment', 409); if (p.status !== 'created') throw new Bad('This payment is already finished', 409);
    const result = req.body?.result === 'failed' ? 'failed' : 'success'; const method = ['upi', 'card', 'netbanking'].includes(req.body?.method) ? req.body.method : 'upi';
    const ev = testEvent(s.hook_key, { order_id: p.order_id, amount: +p.amount, fee_pct: s.fee_pct }, result, method);
    const x = await app.inject({ method: 'POST', url: `/api/cp/gateway/${s.hook_key}`, payload: ev.raw, headers: { 'content-type': 'application/json', 'x-razorpay-signature': ev.signature } });
    if (x.statusCode !== 200) throw new Bad(JSON.parse(x.body || '{}').error || 'The test gateway failed', 502);
    return mine(v, p.id); }));

  const mine = async (v: any, id?: string) => { const rows = (await db.query(`select p.id, p.number, p.amount::float amount, p.bills, p.status, p.method, p.error, p.gateway, to_char(p.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') started,
      to_char(p.paid_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') paid_at, vv.number receipt from cp_payment p left join voucher vv on vv.id = p.voucher_id
    where p.company_id = $1 and p.ledger_id = $2 and ($3::uuid is null or p.id = $3) order by p.created_at desc limit 100`, [v.company_id, v.ledger_id, id ?? null])).rows.map((r: any) => ({ ...r, state: ST[r.status] ?? r.status }));
    return id ? rows[0] : rows; };
  app.get('/api/cp/payments', h(async (req) => mine(await cpOf(req))));
  app.get('/api/cp/payments/:id', h(async (req) => { const v = await cpOf(req); if (!isUuid(req.params.id)) throw new Bad('No such payment', 404); const r = await mine(v, req.params.id); if (!r) throw new Bad('No such payment', 404); return r; }));

  /** Post the receipt of a paid payment (once). Bills still due get their share; the rest goes on account. */
  const post = async (id: string) => {
    const p = (await db.query(`select p.*, l.name customer from cp_payment p join ledger l on l.id = p.ledger_id where p.id = $1`, [id])).rows[0];
    if (!p || p.status !== 'paid' || p.voucher_id) return null;
    const s = await cpSettings(db, p.company_id); const c = p.company_id;
    try {
      const open = new Map((await B.pending(p.ledger_id)).map(x => [x.bill_name, r2(x.pending)]));
      let rest = r2(+p.amount); const bills: { bill: string; amount: number }[] = [];
      for (const x of p.bills as any[]) { if (!x.bill) continue; const amt = r2(Math.min(+x.amount, open.get(x.bill) ?? 0, rest)); if (amt > 0) { bills.push({ bill: x.bill, amount: amt }); rest = r2(rest - amt); } }
      const into = s.clearing_ledger ?? await B.ledgerFor(c, 'pg_account', `Payment Gateway Account (${p.gateway === 'test' ? 'Test' : 'Razorpay'})`, 'bank');
      const fee = r2(+p.fee); const feeL = fee > 0 ? s.fee_ledger ?? await B.ledgerFor(c, 'pg_charges', 'Payment Gateway Charges', 'ie') : null;
      const date = new Date(p.paid_at || Date.now()).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const v = await B.asUser(c, as => B.receipt(as, { date, into, fee_ledger: feeL, fee, party: p.ledger_id, mode: p.method === 'upi' ? 'upi' : p.method === 'card' ? 'card' : 'other', ref: String(p.payment_id || p.order_id).slice(0, 30),
        bills, on_account: rest, bank: true, narration: `Paid online on the customer portal (${p.number}, ${p.gateway === 'test' ? 'TEST gateway' : p.gateway} ${p.payment_id ?? ''})` }));
      await db.query(`update cp_payment set status = 'posted', voucher_id = $2, error = null where id = $1`, [p.id, v.id]);
      await db.query(`insert into cp_event (company_id, ledger_id, login_id, what, ref) values ($1,$2,$3,'receipt_posted',$4)`, [c, p.ledger_id, p.login_id, `${p.number} → ${v.number}`]);
      return v;
    } catch (e: any) { await db.query(`update cp_payment set error = $2 where id = $1`, [p.id, 'Receipt not posted: ' + String(e.message).slice(0, 200)]); return null; }
  };

  // The gateway's webhook (raw body for the signature)
  app.register(async (sub) => {
    sub.addContentTypeParser('application/json', { parseAs: 'string' }, (req: any, body: string, done) => { req.rawBody = body; try { done(null, body ? JSON.parse(body) : {}); } catch (e: any) { e.statusCode = 400; done(e, undefined); } });
    sub.post('/api/cp/gateway/:hook', h(async (req) => {
      const hook = String(req.params.hook || ''); if (!/^[A-Za-z0-9_-]{20,40}$/.test(hook)) throw new Bad('Unknown', 404);
      const row = (await db.query(`select company_id from cp_setting where hook_key = $1`, [hook])).rows[0]; if (!row) throw new Bad('Unknown', 404);
      const c = row.company_id; const s = await cpSettings(db, c); const gw = gatewayOf(s);
      if (!gw.verify(req.rawBody || '', req.headers['x-razorpay-signature'] as string | undefined)) { await db.query(`insert into cp_webhook (company_id, event_id, ok, note) values ($1, null, false, 'bad signature')`, [c]); throw new Bad('Bad signature', 401); }
      const ev = gw.parse(req.body); if (!ev) return { ok: true, ignored: true };
      const first = await db.query(`insert into cp_webhook (company_id, event_id, ok, note) values ($1,$2,true,$3) on conflict (company_id, event_id) do nothing`, [c, ev.event_id, `${ev.status} ${ev.order_id}`]);
      if (!first.rowCount) return { ok: true, repeat: true };
      const p = (await db.query(`select * from cp_payment where company_id = $1 and gateway = $2 and order_id = $3`, [c, gw.name, ev.order_id])).rows[0]; if (!p) return { ok: true, ignored: true };
      if (ev.status === 'paid') {
        if (Math.abs(ev.amount - +p.amount) > 0.004) { await db.query(`update cp_payment set error = $2 where id = $1`, [p.id, `Gateway amount ₹${ev.amount} is not ₹${p.amount}: check with the gateway`]); return { ok: true, mismatch: true }; }
        const u = await db.query(`update cp_payment set status = 'paid', payment_id = $2, fee = $3, method = $4, paid_at = now(), error = null where id = $1 and status in ('created','failed') returning id`, [p.id, ev.payment_id, ev.fee, ev.method]);
        if (u.rowCount) { await db.query(`insert into cp_event (company_id, ledger_id, login_id, what, ref) values ($1,$2,$3,'paid',$4)`, [c, p.ledger_id, p.login_id, `${p.number} ₹${(+p.amount).toFixed(2)}`]); await post(p.id); }
      } else await db.query(`update cp_payment set status = 'failed', payment_id = coalesce($2, payment_id), error = $3 where id = $1 and status = 'created'`, [p.id, ev.payment_id, ev.error || 'Payment failed']);
      return { ok: true };
    }));
  });

  // ---------- staff: online payments (CPO1) ----------
  app.get('/api/cportal/payments', h(async (req) => { const c = companyOf(req); const st = ['created', 'paid', 'failed', 'posted'].includes(req.query?.status) ? req.query.status : null;
    return (await db.query(`select p.id, p.number, l.name customer, p.amount::float amount, p.fee::float fee, p.bills, p.status, p.method, p.gateway, p.payment_id, p.error, vv.number receipt, p.voucher_id,
        to_char(p.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') started, to_char(p.paid_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') paid_at
      from cp_payment p join ledger l on l.id = p.ledger_id left join voucher vv on vv.id = p.voucher_id where p.company_id = $1 and ($2::text is null or p.status = $2) order by p.created_at desc limit 300`, [c, st])).rows; }));
  app.post('/api/cportal/payments/:id/post', h(async (req) => { mustEdit(req); const c = companyOf(req);
    const p = isUuid(req.params.id) ? (await db.query(`select id, status, voucher_id from cp_payment where id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null; if (!p) throw new Bad('No such payment', 404);
    if (p.status !== 'paid' || p.voucher_id) throw new Bad('Only a paid payment without its receipt can be posted', 409);
    const v = await post(p.id); if (!v) throw new Bad((await db.query(`select error from cp_payment where id = $1`, [p.id])).rows[0].error || 'Could not post', 409);
    await audit(db, req, 'cp_payment', p.id, 'post', null, { receipt: v.number }); return { receipt: v.number }; }));
}
