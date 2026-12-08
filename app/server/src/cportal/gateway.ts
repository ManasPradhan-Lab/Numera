// CPT-03 Payment gateway adapter. One shape for every gateway: make an order, check the webhook signature, read the event.
// 'test' is built in: no money moves; its checkout is a panel in the portal and its webhook is signed with a key made from the
// server secret, so the whole path (signature, no double posting, receipt) is the real one. 'razorpay' uses the Orders API
// and the X-Razorpay-Signature webhook (HMAC-SHA256 of the raw body with the webhook secret). Cashfree or PayU fit the same shape.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export type GwEvent = { event_id: string; order_id: string; payment_id: string | null; status: 'paid' | 'failed'; amount: number; fee: number; method: string | null; error: string | null };
export type GwOrder = { order_id: string; checkout: Record<string, unknown> };
export interface Gateway {
  name: string;
  createOrder(o: { amount: number; receipt: string; notes: Record<string, string>; company: string }): Promise<GwOrder>;
  verify(raw: string, signature: string | undefined): boolean;
  parse(body: any): GwEvent | null;
}

const hmac = (secret: string, raw: string) => createHmac('sha256', secret).update(raw).digest('hex');
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** Razorpay-style webhook event (both gateways use this shape): payment.captured / payment.failed, amounts in paise. */
export function parseRazorpayEvent(body: any): GwEvent | null {
  const p = body?.payload?.payment?.entity; if (!p || !p.order_id) return null;
  const ev = String(body.event || ''); if (!['payment.captured', 'payment.failed', 'order.paid'].includes(ev)) return null;
  return { event_id: String(body.id || `${ev}:${p.id}`), order_id: String(p.order_id), payment_id: p.id ? String(p.id) : null, status: ev === 'payment.failed' ? 'failed' : 'paid',
    amount: Math.round(Number(p.amount || 0)) / 100, fee: Math.round(Number(p.fee || 0)) / 100, method: p.method ? String(p.method) : null, error: p.error_description ? String(p.error_description) : null };
}

/** Secret of the test gateway for a company (never stored, made from the server secret). */
export const testSecret = (hookKey: string) => hmac(String(process.env.SESSION_SECRET || 'numera-local') + '|cp-test', hookKey);

export function testGateway(hookKey: string): Gateway {
  const secret = testSecret(hookKey);
  return {
    name: 'test',
    async createOrder(o) { const order_id = 'order_test_' + randomBytes(9).toString('base64url'); return { order_id, checkout: { provider: 'test', order_id, amount: o.amount, company: o.company } }; },
    verify: (raw, sig) => !!sig && same(hmac(secret, raw), sig),
    parse: parseRazorpayEvent,
  };
}
/** What the test checkout sends to the webhook, signed as a gateway would. */
export function testEvent(hookKey: string, order: { order_id: string; amount: number; fee_pct: number }, result: 'success' | 'failed', method = 'upi') {
  const pay = 'pay_test_' + randomBytes(9).toString('base64url'); const paise = Math.round(order.amount * 100);
  const body = { id: 'evt_test_' + randomBytes(9).toString('base64url'), event: result === 'success' ? 'payment.captured' : 'payment.failed',
    payload: { payment: { entity: { id: pay, order_id: order.order_id, amount: paise, fee: result === 'success' ? Math.round(paise * order.fee_pct / 100) : 0, method, status: result === 'success' ? 'captured' : 'failed',
      error_description: result === 'success' ? null : 'Payment declined by the bank (test)' } } } };
  const raw = JSON.stringify(body); return { raw, signature: hmac(testSecret(hookKey), raw) };
}

export function razorpayGateway(keyId: string, keySecret: string, webhookSecret: string | null, fetcher: typeof fetch = fetch): Gateway {
  return {
    name: 'razorpay',
    async createOrder(o) {
      const r = await fetcher('https://api.razorpay.com/v1/orders', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64') },
        body: JSON.stringify({ amount: Math.round(o.amount * 100), currency: 'INR', receipt: o.receipt.slice(0, 40), notes: o.notes }) });
      const j: any = await r.json().catch(() => ({})); if (!r.ok || !j.id) throw new Error(j?.error?.description || `Razorpay did not make the order (${r.status})`);
      return { order_id: String(j.id), checkout: { provider: 'razorpay', key: keyId, order_id: j.id, amount: o.amount, company: o.company } };
    },
    verify: (raw, sig) => !!webhookSecret && !!sig && same(hmac(webhookSecret, raw), sig),
    parse: parseRazorpayEvent,
  };
}
