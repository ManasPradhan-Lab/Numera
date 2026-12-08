// WA-07 Orders and payments in chat. A catalogue of item codes and prices (from the item master); ORDER messages or
// WhatsApp cart orders become chat orders that the team turns into a real sales order with one key; payment links (UPI,
// free; or Razorpay with the company's own keys) open a small public page; a paid link posts the receipt in the books.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, num, str, todayIst } from '../routes/common.ts';
import { setting } from '../routes/settings.ts';
import { moduleOn } from '../lib/console.ts';
import { openP12 as unseal } from '../lib/invoicepdf.ts';
import { providerHttp as http } from '../mkt/providers.ts';
import { isUuid } from '../mkt/common.ts';
import { waSend } from './service.ts';
import { inr, r2, sha, waSetting } from './common.ts';
import { bankLedgers, catalogueItems, itemsForCatalogue } from './erp.ts';

export const WA_PAY_OPEN = ['/api/wa-pub/pay/:token', '/api/wa-pub/pay/:token/paid'];
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));

export function registerWaCommerce(app: FastifyInstance, db: pg.Pool) {
  const base = (req: any) => process.env.APP_URL || `${req.protocol}://${req.headers.host}`;
  const inject = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body;
  };

  // ---------- catalogue ----------
  app.get('/api/wa/catalogue', h(async (req) => catalogueItems(db, companyOf(req))));
  app.get('/api/wa/items', h(async (req) => itemsForCatalogue(db, companyOf(req), str((req.query as any)?.q, 60))));
  app.post('/api/wa/catalogue', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const it = isUuid(b.item_id) ? (await db.query(`select id, code, name from item where id = $1 and company_id = $2`, [b.item_id, c])).rows[0] : null; if (!it) throw new Bad('Choose an item');
    const code = (str(b.code, 20) || it.code || '').toUpperCase(); if (!/^[A-Z0-9][A-Z0-9-]{0,19}$/.test(code)) throw new Bad('Code: up to 20 letters and digits, which customers type to order');
    const price = b.price === '' || b.price == null ? null : num(b.price); if (price != null && price < 0) throw new Bad('Price cannot be below nil');
    const clash = (await db.query(`select item_id from wa_catalog where company_id = $1 and lower(code) = lower($2)`, [c, code])).rows[0]; if (clash && clash.item_id !== it.id) throw new Bad(`Code ${code} is already used`);
    await db.query(`insert into wa_catalog (company_id, item_id, code, price, active) values ($1,$2,$3,$4,$5) on conflict (company_id, item_id) do update set code = excluded.code, price = excluded.price, active = excluded.active`, [c, it.id, code, price, b.active !== false]);
    await audit(db, req, 'wa_catalog', it.id, 'update', null, { code, price }); return { ok: true }; }));
  app.delete('/api/wa/catalogue/:item', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); if (!isUuid(req.params.item)) throw new Bad('Not found', 404);
    await db.query(`delete from wa_catalog where company_id = $1 and item_id = $2`, [c, req.params.item]); return { ok: true }; }));

  // ---------- chat orders ----------
  app.get('/api/wa/orders', h(async (req) => { const c = companyOf(req); const st = (req.query as any)?.status;
    return (await db.query(`select o.id, o.number, o.lines, o.total::float total, o.status, o.note, o.conversation_id, k.name, k.phone, l.name customer, o.ledger_id, d.number sales_order,
        to_char(o.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at from wa_order o join wa_conversation k on k.id = o.conversation_id left join ledger l on l.id = o.ledger_id left join trade_doc d on d.id = o.sales_order_id
      where o.company_id = $1 and ($2 = '' or o.status = $2) order by o.created_at desc limit 300`, [c, ['new', 'converted', 'cancelled'].includes(st) ? st : ''])).rows; }));
  const orderOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No such order', 404);
    const o = (await db.query(`select o.*, k.phone, k.name from wa_order o join wa_conversation k on k.id = o.conversation_id where o.id = $1 and o.company_id = $2`, [id, c])).rows[0]; if (!o) throw new Bad('No such order', 404); return o; };
  /** Makes the sales order (through the orders route, so prices, GST, credit limits and approvals all apply) and tells the customer. */
  app.post('/api/wa/orders/:id/convert', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const o = await orderOf(c, req.params.id); const b: any = req.body || {};
    if (o.status !== 'new') throw new Bad(`This order is already ${o.status}`, 409);
    if (!(await moduleOn(db, c, 'sales'))) throw new Bad('Sales is not switched on for this company: keep this order on WhatsApp only', 409);
    const party = isUuid(b.ledger_id) ? b.ledger_id : o.ledger_id; if (!party) throw new Bad('Choose the customer for this order');
    const so = await inject(req, 'POST', '/api/orders', { kind: 'sales_order', date: isDate(b.date) ? b.date : todayIst(), party_id: party, ref_no: o.number, narration: `WhatsApp order ${o.number}`,
      lines: o.lines.map((l: any) => ({ item_id: l.item_id, qty: l.qty, rate: l.rate })), allow_over_limit: !!b.allow_over_limit, allow_below_list: !!b.allow_below_list });
    await db.query(`update wa_order set status = 'converted', sales_order_id = $2, ledger_id = $3, by_user = $4 where id = $1`, [o.id, so.id, party, req.user.id]);
    await db.query(`update wa_conversation set ledger_id = coalesce(ledger_id, $2) where id = $1`, [o.conversation_id, party]);
    const told = b.tell !== false ? await waSend(db, { company: c, to: o.phone, name: o.name, purpose: 'order', text: `Your order ${o.number} is confirmed as sales order ${so.number}. We will let you know when it is dispatched.`,
      values: { name: o.name ?? '', number: so.number ?? o.number, amount: inr(o.total) }, ledger_id: party, ref_table: 'trade_doc', ref_id: so.id, by: req.user.id }).catch((e: any) => ({ status: 'failed', error: e.message })) : null;
    await audit(db, req, 'wa_order', o.id, 'update', { status: 'new' }, { status: 'converted', sales_order: so.number });
    return { sales_order_id: so.id, number: so.number, told }; }));
  app.post('/api/wa/orders/:id/cancel', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const o = await orderOf(c, req.params.id);
    if (o.status !== 'new') throw new Bad(`This order is already ${o.status}`, 409); const why = str(req.body?.reason, 200); if (!why) throw new Bad('Say why, so the customer can be told');
    await db.query(`update wa_order set status = 'cancelled', note = $2, by_user = $3 where id = $1`, [o.id, why, req.user.id]);
    if (req.body?.tell !== false) await waSend(db, { company: c, to: o.phone, purpose: 'order', text: `Sorry, we cannot take order ${o.number}: ${why}`, by: req.user.id }).catch(() => null);
    await audit(db, req, 'wa_order', o.id, 'cancel', { status: 'new' }, { reason: why }); return { ok: true }; }));

  // ---------- payment links ----------
  const upiOf = async (c: string, amount: number, note: string) => {
    const id = String(await setting(db, c, 'sales.upi_id') || ''); if (!id) return null;
    const name = String(await setting(db, c, 'sales.upi_name') || '') || (await db.query('select name from company where id = $1', [c])).rows[0].name;
    return { id, name, link: `upi://pay?pa=${encodeURIComponent(id)}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note.slice(0, 50))}` };
  };
  app.get('/api/wa/pay-links', h(async (req) => { const c = companyOf(req);
    return { banks: await bankLedgers(db, c), rows: (await db.query(`select p.id, p.amount::float amount, p.note, p.bill_name, p.kind, p.status, p.utr, to_char(p.paid_on,'YYYY-MM-DD') paid_on, to_char(p.expires_on,'YYYY-MM-DD') expires_on, p.gateway_ref,
        l.name customer, p.ledger_id, k.name, k.phone, p.conversation_id, v.number receipt, o.number order_no, to_char(p.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at
      from wa_pay_link p left join ledger l on l.id = p.ledger_id left join wa_conversation k on k.id = p.conversation_id left join voucher v on v.id = p.receipt_id left join wa_order o on o.id = p.order_id
      where p.company_id = $1 order by p.created_at desc limit 300`, [c])).rows }; }));
  /** A payment link for a chat (or a customer), sent on WhatsApp. */
  app.post('/api/wa/pay-links', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const conv = isUuid(b.conversation_id) ? (await db.query(`select * from wa_conversation where id = $1 and company_id = $2`, [b.conversation_id, c])).rows[0] : null;
    if (b.conversation_id && !conv) throw new Bad('No such chat', 404);
    const order = isUuid(b.order_id) ? (await db.query(`select * from wa_order where id = $1 and company_id = $2`, [b.order_id, c])).rows[0] : null;
    const ledger = isUuid(b.ledger_id) ? b.ledger_id : order?.ledger_id ?? conv?.ledger_id ?? null;
    if (ledger && !(await db.query(`select 1 from ledger where id = $1 and company_id = $2`, [ledger, c])).rows[0]) throw new Bad('Choose a customer');
    const amount = num(b.amount ?? order?.total); if (!(amount > 0)) throw new Bad('Give the amount');
    const s = await waSetting(db, c); const kind = s.pay_kind;
    if (kind === 'upi' && !(await setting(db, c, 'sales.upi_id'))) throw new Bad('Set the company UPI ID first (Settings › Sales: UPI ID), or set up Razorpay in WhatsApp Setup');
    const token = randomBytes(24).toString('base64url'); const note = str(b.note, 100) || (order ? `Order ${order.number}` : b.bill_name ? `Bill ${str(b.bill_name, 60)}` : 'Payment');
    let gateway_ref: string | null = null, gateway_url: string | null = null;
    if (kind === 'razorpay') {   // the company's own Razorpay account; nothing is charged by Numera
      const r = await http('https://api.razorpay.com/v1/payment_links', { method: 'POST', headers: { authorization: 'Basic ' + Buffer.from(`${s.razorpay_key_id}:${unseal(s.razorpay_secret!).toString('utf8')}`).toString('base64'), 'content-type': 'application/json' },
        body: JSON.stringify({ amount: Math.round(amount * 100), currency: 'INR', description: note, reference_id: token.slice(0, 40), customer: conv ? { name: conv.name ?? undefined, contact: '+' + conv.phone } : undefined, notify: { sms: false, email: false } }) });
      const j = (() => { try { return JSON.parse(r.text); } catch { return {}; } })(); if (r.status >= 300) throw new Bad(`Razorpay refused: ${j?.error?.description || r.text.slice(0, 200)}`);
      gateway_ref = j.id ?? null; gateway_url = j.short_url ?? null;
    }
    const id = (await db.query(`insert into wa_pay_link (company_id, conversation_id, ledger_id, order_id, bill_name, amount, note, kind, token_hash, gateway_ref, expires_on, by_user) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, current_date + 15, $11) returning id`,
      [c, conv?.id ?? null, ledger, order?.id ?? null, str(b.bill_name, 60) || null, amount, note, kind, sha(token), gateway_ref, req.user.id])).rows[0].id;
    const url = gateway_url || `${base(req)}/#/pay/${token}`;
    let sent: any = null;
    if (b.send !== false && conv) sent = await waSend(db, { company: c, to: conv.phone, name: conv.name, purpose: 'payment', text: `Please pay ₹${inr(amount)} for ${note}: ${url}`, values: { name: conv.name ?? '', amount: inr(amount), link: url },
      ledger_id: ledger, ref_table: 'wa_pay_link', ref_id: id, by: req.user.id });
    await audit(db, req, 'wa_pay_link', id, 'insert', null, { amount, kind }); return { id, url, sent }; }));
  const linkOf = async (c: string, id: string) => { if (!isUuid(id)) throw new Bad('No such link', 404);
    const p = (await db.query(`select * from wa_pay_link where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!p) throw new Bad('No such link', 404); return p; };
  /** Razorpay: asks whether the link is paid. */
  app.post('/api/wa/pay-links/:id/check', h(async (req) => { const c = companyOf(req); const p = await linkOf(c, req.params.id);
    if (p.kind !== 'razorpay' || !p.gateway_ref) return { status: p.status, message: 'UPI links are marked when the customer reports the payment or you check your bank.' };
    const s = await waSetting(db, c); if (!s.razorpay_key_id || !s.razorpay_secret) throw new Bad('Razorpay keys are not set');
    const r = await http(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(p.gateway_ref)}`, { method: 'GET', headers: { authorization: 'Basic ' + Buffer.from(`${s.razorpay_key_id}:${unseal(s.razorpay_secret).toString('utf8')}`).toString('base64') } });
    const j = (() => { try { return JSON.parse(r.text); } catch { return {}; } })(); if (r.status >= 300) throw new Bad(`Razorpay refused: ${j?.error?.description || r.status}`);
    if (j.status === 'paid' && p.status === 'open') { await db.query(`update wa_pay_link set status = 'reported', utr = $2, paid_on = current_date where id = $1`, [p.id, j.payments?.[0]?.payment_id ?? null]); return { status: 'reported', message: 'Paid on Razorpay. Post the receipt.' }; }
    return { status: p.status, message: `Razorpay says: ${j.status ?? 'unknown'}` }; }));
  /** Posts the receipt (through the vouchers route) and tells the customer. */
  app.post('/api/wa/pay-links/:id/post', h(async (req) => { mustEdit(req); const c = companyOf(req); const p = await linkOf(c, req.params.id); const b: any = req.body || {};
    if (!['open', 'reported'].includes(p.status)) throw new Bad(`This link is ${p.status}`, 409); if (!p.ledger_id) throw new Bad('Link the chat to a customer first, so the receipt knows who paid');
    const bank = (await bankLedgers(db, c)).find((x: any) => x.id === b.bank_ledger_id); if (!bank) throw new Bad('Choose the bank or cash account the money came into');
    const date = isDate(b.date) ? b.date : todayIst(); const utr = str(b.utr ?? p.utr, 40) || null;
    const v = await inject(req, 'POST', '/api/vouchers', { type: 'receipt', date, narration: `WhatsApp payment link: ${p.note}${utr ? ', ref ' + utr : ''}`,
      lines: [{ ledger_id: bank.id, dr: Number(p.amount) }, { ledger_id: p.ledger_id, cr: Number(p.amount), ...(p.bill_name ? { bills: [{ ref_type: 'against', bill_name: p.bill_name, amount: Number(p.amount) }] } : {}) }] });
    await db.query(`update wa_pay_link set status = 'paid', receipt_id = $2, utr = $3, paid_on = coalesce(paid_on, $4) where id = $1`, [p.id, v.id, utr, date]);
    const conv = p.conversation_id ? (await db.query(`select * from wa_conversation where id = $1`, [p.conversation_id])).rows[0] : null;
    if (conv && b.tell !== false) await waSend(db, { company: c, to: conv.phone, name: conv.name, purpose: 'receipt', text: `Thank you. We have received ₹${inr(Number(p.amount))} (receipt ${v.number}).`,
      values: { name: conv.name ?? '', amount: inr(Number(p.amount)), number: v.number ?? '', date: date.split('-').reverse().join('-') }, ledger_id: p.ledger_id, ref_table: 'voucher', ref_id: v.id, by: req.user.id }).catch(() => null);
    await audit(db, req, 'wa_pay_link', p.id, 'post', { status: p.status }, { receipt: v.number }); return { receipt_id: v.id, number: v.number }; }));
  app.post('/api/wa/pay-links/:id/cancel', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const p = await linkOf(c, req.params.id);
    if (p.status === 'paid') throw new Bad('Already paid; cancel the receipt in the books instead', 409);
    await db.query(`update wa_pay_link set status = 'cancelled' where id = $1`, [p.id]); await audit(db, req, 'wa_pay_link', p.id, 'cancel', { status: p.status }, null); return { ok: true }; }));

  // ---------- public payment page (WPY1 #/pay/<token>) ----------
  const byToken = async (token: string) => {
    if (!/^[A-Za-z0-9_-]{30,40}$/.test(token || '')) throw new Bad('This payment link is not valid', 404);
    const p = (await db.query(`select p.*, to_char(p.expires_on,'YYYY-MM-DD') exp, c.name company from wa_pay_link p join company c on c.id = p.company_id where p.token_hash = $1`, [sha(token)])).rows[0];
    if (!p || !(await moduleOn(db, p.company_id, 'whatsapp'))) throw new Bad('This payment link is not valid', 404); return p;
  };
  app.get('/api/wa-pub/pay/:token', h(async (req) => { const p = await byToken(req.params.token);
    const live = p.status === 'open' && p.exp >= todayIst();
    return { company: p.company, amount: Number(p.amount), note: p.note, status: p.exp < todayIst() && p.status === 'open' ? 'expired' : p.status, expires_on: p.exp, upi: live ? await upiOf(p.company_id, r2(Number(p.amount)), p.note || 'Payment') : null }; }));
  app.post('/api/wa-pub/pay/:token/paid', h(async (req) => { const p = await byToken(req.params.token); const b: any = req.body || {};
    if (p.status !== 'open') throw new Bad(p.status === 'reported' ? 'We already have your payment details. Thank you.' : `This link is ${p.status}`, 409);
    const utr = str(b.utr, 30).toUpperCase().replace(/\s/g, ''); if (!/^[A-Z0-9]{6,22}$/.test(utr)) throw new Bad('Enter the UPI transaction reference (UTR, 12 digits)');
    await db.query(`update wa_pay_link set status = 'reported', utr = $2, paid_on = $3 where id = $1`, [p.id, utr, todayIst()]);
    if (p.conversation_id) await db.query(`insert into wa_message (company_id, conversation_id, dir, kind, body, status, purpose) values ($1,$2,'note','system',$3,'received','payment')`, [p.company_id, p.conversation_id, `Customer reported payment of ₹${inr(Number(p.amount))}, UTR ${utr}`]);
    return { message: 'Thank you. We will check and confirm the payment.' }; }));
}
