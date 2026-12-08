// eCommerce rules that need no database: GST inside a marketplace price, TCS (CGST s.52) and TDS (Income-tax Act 2025 s.393(1),
// earlier 194-O) on an operator's sales, stock available to sell on a channel, settlement line kinds, the fee check against the
// rate card, payout reconciliation of an order, reading channel reports (CSV) into orders and settlement lines. Tested in tests/ecom.test.ts.

export const r2 = (n: number) => Math.round(n * 100) / 100;
export const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
export const monthOf = (d: string) => d.slice(0, 7) + '-01';

export const KINDS: Record<string, { name: string; marketplace: boolean; api: string }> = {
  amazon: { name: 'Amazon Seller Central', marketplace: true, api: 'Selling Partner API (SP-API): orders, FBA stock, returns, settlement reports' },
  flipkart: { name: 'Flipkart Seller Hub', marketplace: true, api: 'Flipkart Marketplace Seller API v3: orders, listings stock, returns; payments report upload' },
  meesho: { name: 'Meesho Supplier Panel', marketplace: true, api: 'Supplier panel reports (orders, returns, payments) by upload' },
  shopify: { name: 'Shopify', marketplace: false, api: 'Shopify Admin API: orders, inventory levels, refunds, payouts (Shopify Payments / gateway)' },
  woocommerce: { name: 'WooCommerce', marketplace: false, api: 'WooCommerce REST API v3: orders, product stock, refunds' },
  other: { name: 'Other channel', marketplace: true, api: 'Report upload (CSV) with the standard columns' },
};

/** GST inside an amount that includes it: 1,180 at 18% -> taxable 1,000, tax 180. */
export function splitInclusive(amount: number, rate: number) {
  const taxable = r2(amount * 100 / (100 + rate));
  return { taxable, tax: r2(amount - taxable) };
}

/** GST TCS by an e-commerce operator (CGST s.52): 0.5% of the net value of taxable supplies through it (supplies less returns),
 *  from 10 July 2024 (1% before). Intra-state 0.25% CGST + 0.25% SGST, inter-state 0.5% IGST: the total is the same. */
export const TCS_RATE = (on: string) => on >= '2024-07-10' ? 0.5 : 1;
export const tcsOn = (netTaxable: number, on: string) => r2(Math.max(0, netTaxable) * TCS_RATE(on) / 100);
/** Income-tax TDS by an operator on the gross amount of sales (s.393(1) of the 2025 Act; s.194-O before): 0.1% from 1 October 2024
 *  (1% before), 5% without PAN. GST shown separately on the invoice is left out (CBDT Circular 17/2020). */
export const TDS_RATE = (on: string, pan = true) => !pan ? 5 : on >= '2024-10-01' ? 0.1 : 1;
export const tdsOn = (gross: number, on: string, pan = true) => r2(Math.max(0, gross) * TDS_RATE(on, pan) / 100);

/** Units a channel may sell: stock not already promised to open orders, less the safety buffer (a % and a fixed number),
 *  in whole packs of the listing. Never negative. */
export function availableToSell(stock: number, reserved: number, bufferPct: number, bufferQty: number, packQty = 1) {
  const free = Math.max(0, stock - reserved);
  const after = free * (1 - (bufferPct || 0) / 100) - (bufferQty || 0);
  return Math.max(0, Math.floor((after + 1e-9) / (packQty > 0 ? packQty : 1)));
}

export const LINE_KINDS: Record<string, string> = { sale: 'Sale', refund: 'Refund', commission: 'Commission', fixed_fee: 'Fixed / Closing Fee', shipping: 'Shipping Fee',
  other_fee: 'Other Fees', tcs: 'TCS (GST s.52)', tds: 'TDS (s.393(1))', reimbursement: 'Reimbursement / Claim', adjustment: 'Adjustment' };
export const FEE_KINDS = ['commission', 'fixed_fee', 'shipping', 'other_fee'];
/** The kind of a settlement line from the words the channel uses in its payout report. */
export function lineKind(text: string): string {
  const t = text.toLowerCase();
  if (/\btcs\b|tax collected/.test(t)) return 'tcs';
  if (/\btds\b|194-?o|393/.test(t)) return 'tds';
  if (/reimburs|safe-?t|claim|compensation|protect/.test(t)) return 'reimbursement';
  if (/refund|return|reversal|cancel/.test(t) && !/fee|commission/.test(t)) return 'refund';
  if (/commission|referral/.test(t)) return 'commission';
  if (/closing|fixed|collection fee|payment fee|gateway/.test(t)) return 'fixed_fee';
  if (/ship|weight|pick ?(and|&) ?pack|fulfil|fba|logistic|forward|reverse/.test(t)) return 'shipping';
  if (/fee|storage|ads?\b|advert|subscription/.test(t)) return 'other_fee';
  if (/sale|principal|order|product|item price|selling price/.test(t)) return 'sale';
  return 'adjustment';
}

/** Fee check against the channel's rate card: commission % of the sale plus a fixed fee per order, GST on fees at 18% (shipping is by weight and left out).
 *  Returns the expected fee and how much more was charged (positive = overcharged beyond ₹1 and 2%). */
export function feeCheck(sale: number, charged: number, pct: number | null, fixed: number | null) {
  if (pct == null && fixed == null) return null;
  const expected = r2(((sale * (pct ?? 0) / 100) + (fixed ?? 0)) * 1.18);
  const over = r2(charged - expected);
  return { expected, charged: r2(charged), over, flag: over > Math.max(1, expected * 0.02) };
}

/** An order's payout status from its settlement lines (signed amounts: + to us). */
export function orderPayout(o: { total: number; status: string; order_date: string }, lines: { kind: string; amount: number }[], today: string, settleDays: number) {
  const sum = (k: string[]) => r2(lines.filter(l => k.includes(l.kind)).reduce((s, l) => s + l.amount, 0));
  const sale = sum(['sale']), refund = sum(['refund']), fees = sum(FEE_KINDS), tcs = sum(['tcs']), tds = sum(['tds']), reimb = sum(['reimbursement', 'adjustment']);
  const net = r2(sale + refund + fees + tcs + tds + reimb);
  const age = daysBetween(o.order_date, today);
  let status: 'settled' | 'short' | 'unsettled' | 'overdue' | 'refunded' | 'cancelled';
  if (o.status === 'cancelled') status = 'cancelled';
  else if (!lines.length) status = age > settleDays ? 'overdue' : 'unsettled';
  else if (['returned', 'rto'].includes(o.status) && Math.abs(sale + refund) < 1) status = 'refunded';
  else if (sale < o.total - 1 && !['returned', 'rto'].includes(o.status)) status = 'short';
  else status = 'settled';
  return { sale, refund, fees, commission: sum(['commission', 'fixed_fee']), tcs, tds, reimb, net, age, status, short: status === 'short' ? r2(o.total - sale) : 0 };
}

// ---------- reading channel reports ----------
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',' || ch === '\t') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const all = rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean)); if (all.length < 2) return [];
  const head = all[0].map(h => h.toLowerCase().replace(/^﻿/, ''));
  return all.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
const pick = (r: Record<string, string>, names: string[]) => { for (const n of names) { const k = Object.keys(r).find(x => x === n); if (k && r[k] !== '') return r[k]; }
  for (const n of names) { const k = Object.keys(r).find(x => x.includes(n)); if (k && r[k] !== '') return r[k]; } return ''; };
export const toNum = (s: string) => { const n = parseFloat(String(s ?? '').replace(/[,₹\s]|INR|Rs\.?/gi, '')); return Number.isFinite(n) ? n : 0; };
export function toIso(s: string) {
  let m; s = String(s ?? '').trim();
  if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s))) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  if ((m = /^(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s-,]+(\d{4})/.exec(s)) && MON.includes(m[2].toLowerCase())) return `${m[3]}-${String(MON.indexOf(m[2].toLowerCase()) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}

const STATUS: [RegExp, string][] = [[/cancel/, 'cancelled'], [/rto|return to origin|undeliver/, 'rto'], [/return/, 'returned'], [/deliver/, 'delivered'], [/ship|dispatch|transit|fulfil|ready|manifest|complete/, 'shipped'], [/.*/, 'new']];
export type OrderIn = { order_no: string; order_date: string; status: string; buyer?: string; ship_state?: string; ship_city?: string; ship_pin?: string; fulfilment?: string;
  lines: { sku: string; qty: number; amount: number }[] };
/** Order report rows (Amazon "All Orders", Flipkart "Orders", Meesho "Orders", Shopify/Woo order export, or the plain template)
 *  -> orders with lines. One row per order line; rows with the same order number are put together. */
export function ordersFromCsv(rows: Record<string, string>[]): { orders: OrderIn[]; skipped: string[] } {
  const by = new Map<string, OrderIn>(); const skipped: string[] = [];
  rows.forEach((r, i) => {
    const no = pick(r, ['order_no', 'amazon-order-id', 'order id', 'order-id', 'sub order no', 'suborder', 'order item id', 'name', 'order number']);
    const date = toIso(pick(r, ['order_date', 'purchase-date', 'order date', 'created at', 'order_created', 'date']));
    const sku = pick(r, ['sku', 'seller sku', 'lineitem sku', 'product sku', 'item sku']);
    const qty = toNum(pick(r, ['qty', 'quantity-purchased', 'quantity', 'lineitem quantity'])) || 1;
    const amount = toNum(pick(r, ['amount', 'item-price', 'invoice amount', 'selling price', 'final price', 'lineitem price', 'total', 'line total']));
    if (!no || !date || !sku) { skipped.push(`Row ${i + 2}: needs order number, date and SKU`); return; }
    let o = by.get(no);
    if (!o) {
      const st = pick(r, ['status', 'order-status', 'order status', 'order item status', 'fulfillment status', 'financial status']).toLowerCase();
      o = { order_no: no, order_date: date, status: (STATUS.find(([re]) => re.test(st)) ?? [, 'new'])[1] as string, buyer: pick(r, ['buyer', 'buyer-name', 'customer', 'billing name', 'shipping name']) || undefined,
        ship_state: pick(r, ['ship_state', 'ship-state', 'shipping province', 'state', 'customer state', 'shipping state']) || undefined, ship_city: pick(r, ['ship_city', 'ship-city', 'shipping city', 'city']) || undefined,
        ship_pin: pick(r, ['ship_pin', 'ship-postal-code', 'pincode', 'shipping zip', 'pin code', 'postcode']) || undefined,
        fulfilment: /amazon|afn|fba|smart|channel/i.test(pick(r, ['fulfilment', 'fulfillment-channel', 'fulfilment type'])) ? 'channel' : 'seller', lines: [] };
      by.set(no, o);
    }
    o.lines.push({ sku, qty, amount: r2(amount) });
  });
  return { orders: [...by.values()], skipped };
}

export type SettleIn = { ref: string; date: string; period_from?: string; period_to?: string; lines: { order_no: string | null; kind: string; amount: number; gst: number; note: string }[] };
/** Payout report rows (Amazon settlement V2 flat file, Flipkart payments, Meesho payments, or the plain template)
 *  -> settlements with signed lines. Rows with an explicit "kind" column are taken as they are. */
export function settlementsFromCsv(rows: Record<string, string>[], fallbackRef: string): { settlements: SettleIn[]; skipped: string[] } {
  const by = new Map<string, SettleIn>(); const skipped: string[] = [];
  rows.forEach((r, i) => {
    const ref = pick(r, ['settlement_ref', 'settlement-id', 'settlement id', 'payment id', 'neft id', 'utr', 'payout id']) || fallbackRef;
    const date = toIso(pick(r, ['date', 'deposit-date', 'payment date', 'settlement date', 'posted-date', 'payout date']));
    const amount = toNum(pick(r, ['amount', 'amount_inr', 'settlement value', 'net amount', 'value']));
    const text = pick(r, ['kind', 'amount-description', 'transaction type', 'description', 'type', 'fee name', 'amount-type']);
    if (!date || !amount) { if (amount || text) skipped.push(`Row ${i + 2}: needs a date and an amount`); return; }
    const kind = LINE_KINDS[text.toLowerCase()] ? text.toLowerCase() : lineKind(text);
    let s = by.get(ref); if (!s) { s = { ref, date, lines: [] }; by.set(ref, s); }
    if (date > s.date) s.date = date;
    s.period_from = !s.period_from || date < s.period_from ? date : s.period_from; s.period_to = !s.period_to || date > s.period_to ? date : s.period_to;
    s.lines.push({ order_no: pick(r, ['order_no', 'order-id', 'order id', 'sub order no', 'order item id', 'order number']) || null, kind, amount: r2(amount), gst: r2(toNum(pick(r, ['gst', 'gst on fee', 'tax on fees', 'igst']))), note: text.slice(0, 120) });
  });
  return { settlements: [...by.values()], skipped };
}

/** Operator credits from the GST portal "TCS and TDS credit received" download / GSTR-2A part C, or Form 26AS part I. */
export function creditsFromCsv(rows: Record<string, string>[]) {
  const out: { operator: string; month: string; taxable: number; amount: number }[] = []; const skipped: string[] = [];
  rows.forEach((r, i) => {
    const op = pick(r, ['gstin of e-commerce operator', 'gstin of ecom', 'operator', 'gstin', 'tan of deductor', 'tan']).toUpperCase().replace(/\s/g, '');
    let mo = pick(r, ['month', 'tax period', 'return period', 'transaction date', 'date']);
    const m = /^(\d{2})(\d{4})$/.exec(mo); mo = m ? `${m[2]}-${m[1]}-01` : toIso(mo.length === 7 ? mo + '-01' : mo);
    const amount = toNum(pick(r, ['amount', 'tcs amount', 'total tax', 'tax deducted', 'tds deposited', 'tds amount'])) || r2(toNum(pick(r, ['igst'])) + toNum(pick(r, ['cgst'])) + toNum(pick(r, ['sgst'])));
    const taxable = toNum(pick(r, ['net value', 'net amount liable', 'taxable', 'amount paid', 'amount credited', 'gross value']));
    if (!op || !mo || !amount) { skipped.push(`Row ${i + 2}: needs the operator's GSTIN or TAN, the month and the amount`); return; }
    out.push({ operator: op, month: monthOf(mo), taxable: r2(taxable), amount: r2(amount) });
  });
  return { credits: out, skipped };
}

// ---------- test-mode adapter ----------
/** A small repeatable random number source, so test syncs give the same orders for the same channel and day. */
export function seeded(seed: string) {
  let h = 1779033703 ^ seed.length; for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
const PREFIX: Record<string, (rnd: () => number, n: number) => string> = {
  amazon: rnd => `40${Math.floor(rnd() * 9) + 1}-${String(Math.floor(rnd() * 1e7)).padStart(7, '0')}-${String(Math.floor(rnd() * 1e7)).padStart(7, '0')}`,
  flipkart: rnd => `OD${String(Math.floor(rnd() * 1e15)).padStart(15, '0')}`,
  meesho: rnd => `${String(Math.floor(rnd() * 1e9)).padStart(9, '0')}_1`,
  shopify: (_r, n) => `#${1000 + n}`, woocommerce: (_r, n) => `WC-${5000 + n}`, other: (_r, n) => `ORD-${n}`,
};
const CITIES: [string, string, string][] = [['27', 'Pune', '411001'], ['27', 'Mumbai', '400050'], ['29', 'Bengaluru', '560034'], ['07', 'New Delhi', '110017'], ['33', 'Chennai', '600040'],
  ['24', 'Ahmedabad', '380015'], ['09', 'Lucknow', '226010'], ['19', 'Kolkata', '700019'], ['36', 'Hyderabad', '500081'], ['08', 'Jaipur', '302017']];
const NAMES = ['Aarav S.', 'Priya K.', 'Rohit M.', 'Sneha P.', 'Vikram R.', 'Anjali D.', 'Karan T.', 'Neha G.', 'Arjun V.', 'Meera J.'];
/** Orders a channel would send for one day in test mode, from the channel's mapped listings. */
export function testOrders(kind: string, channelId: string, day: string, listings: { sku: string; price: number | null }[], startNo: number) {
  if (!listings.length) return [];
  const rnd = seeded(channelId + day); const n = 2 + Math.floor(rnd() * 4); const out: OrderIn[] = [];
  for (let k = 0; k < n; k++) {
    const [st, city, pin] = CITIES[Math.floor(rnd() * CITIES.length)];
    const lines: OrderIn['lines'] = [];
    const howMany = rnd() < 0.8 ? 1 : 2;
    for (let j = 0; j < howMany; j++) { const l = listings[Math.floor(rnd() * listings.length)]; const qty = rnd() < 0.85 ? 1 : 2;
      if (!lines.some(x => x.sku === l.sku)) lines.push({ sku: l.sku, qty, amount: r2((l.price ?? 499) * qty) }); }
    const roll = rnd();
    out.push({ order_no: PREFIX[kind] ? PREFIX[kind](rnd, startNo + k) : `ORD-${startNo + k}`, order_date: day, status: roll < 0.06 ? 'cancelled' : roll < 0.75 ? 'shipped' : 'new',
      buyer: NAMES[Math.floor(rnd() * NAMES.length)], ship_state: st, ship_city: city, ship_pin: pin, fulfilment: kind === 'amazon' && rnd() < 0.3 ? 'channel' : 'seller', lines });
  }
  return out;
}
/** A payout a channel would send in test mode for orders shipped long enough ago: sale, commission, fixed fee, shipping, TCS, TDS. */
export function testSettlement(kind: string, orders: { order_no: string; order_date: string; total: number; taxable: number; status: string }[], c: { commission_pct: number | null; fixed_fee: number | null }, day: string) {
  const mk = KINDS[kind]?.marketplace ?? true; const lines: SettleIn['lines'] = [];
  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    const back = ['returned', 'rto'].includes(o.status);
    lines.push({ order_no: o.order_no, kind: 'sale', amount: r2(o.total), gst: 0, note: 'Product sale' });
    if (back) lines.push({ order_no: o.order_no, kind: 'refund', amount: -r2(o.total), gst: 0, note: 'Customer refund' });
    const pct = c.commission_pct ?? (mk ? 12 : 2), fixed = c.fixed_fee ?? (mk ? 20 : 3);
    const comm = r2(o.total * pct / 100 * 1.18), fx = r2(fixed * 1.18);
    lines.push({ order_no: o.order_no, kind: 'commission', amount: -comm, gst: r2(comm - comm / 1.18), note: mk ? 'Commission fee' : 'Payment gateway fee' });
    lines.push({ order_no: o.order_no, kind: 'fixed_fee', amount: -fx, gst: r2(fx - fx / 1.18), note: mk ? 'Fixed closing fee' : 'Gateway fixed fee' });
    if (mk) { const ship = r2(55 * 1.18); lines.push({ order_no: o.order_no, kind: 'shipping', amount: -ship, gst: r2(ship - ship / 1.18), note: 'Shipping fee' });
      const net = back ? 0 : o.taxable; if (net > 0) { lines.push({ order_no: o.order_no, kind: 'tcs', amount: -tcsOn(net, o.order_date), gst: 0, note: 'TCS under GST' });
        lines.push({ order_no: o.order_no, kind: 'tds', amount: -tdsOn(net, o.order_date), gst: 0, note: 'TDS u/s 393(1)' }); } }
  }
  return lines;
}
