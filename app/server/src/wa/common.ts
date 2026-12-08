// WhatsApp module (WA-xx) shared rules: the 24-hour service window, business hours, message categories and their cost at
// Meta's India rates, purposes. No Fastify here, so the rules can be tested alone and reused by a standalone edition.
import type pg from 'pg';
import { createHash } from 'node:crypto';

export type Db = pg.Pool | pg.PoolClient;
export type Category = 'marketing' | 'utility' | 'authentication' | 'service';
export const PURPOSES: Record<string, { label: string; category: Category; sample: string; vars: string[] }> = {
  invoice: { label: 'Invoice sent', category: 'utility', vars: ['name', 'number', 'date', 'amount', 'link'],
    sample: 'Dear {{name}}, your invoice {{number}} dated {{date}} for ₹{{amount}} is ready. View or download it here: {{link}} . Thank you for your business.' },
  receipt: { label: 'Payment received', category: 'utility', vars: ['name', 'amount', 'number', 'date'],
    sample: 'Dear {{name}}, we have received ₹{{amount}} (receipt {{number}} dated {{date}}). Thank you.' },
  reminder: { label: 'Payment reminder', category: 'utility', vars: ['name', 'amount', 'bills', 'link'],
    sample: 'Dear {{name}}, ₹{{amount}} is overdue against {{bills}} bill(s). Please pay at the earliest using {{link}} . Ignore this if already paid.' },
  approval: { label: 'Approval request', category: 'utility', vars: ['name', 'what', 'amount', 'code'],
    sample: 'Hello {{name}}, {{what}} for ₹{{amount}} is waiting for your approval. Reply APPROVE {{code}} or REJECT {{code}} with the reason.' },
  payslip: { label: 'Payslip', category: 'utility', vars: ['name', 'month', 'net'],
    sample: 'Dear {{name}}, your salary for {{month}} is ₹{{net}}. Open the employee app to see the full payslip.' },
  otp: { label: 'One-time code', category: 'authentication', vars: ['code'], sample: 'Your verification code is {{code}}. It is valid for 10 minutes. Do not share it.' },
  order: { label: 'Order received', category: 'utility', vars: ['name', 'number', 'amount'], sample: 'Dear {{name}}, we have received your order {{number}} for ₹{{amount}}. We will confirm dispatch soon.' },
  payment: { label: 'Payment link', category: 'utility', vars: ['name', 'amount', 'link'], sample: 'Dear {{name}}, please pay ₹{{amount}} using this link: {{link}} . Thank you.' },
  ticket: { label: 'Support ticket update', category: 'utility', vars: ['name', 'number', 'text'], sample: 'Dear {{name}}, update on your ticket {{number}}: {{text}} . Reply here if you need anything else.' },
  appointment: { label: 'Appointment booked, reminder or change', category: 'utility', vars: ['name', 'what', 'when', 'number', 'link'],
    sample: 'Dear {{name}}, your {{what}} is on {{when}} (booking {{number}}). To move or cancel: {{link}} .' },
  shift: { label: 'Work schedule published', category: 'utility', vars: ['name', 'week', 'shifts'], sample: 'Hello {{name}}, your work schedule for the week of {{week}}: {{shifts}} .' },
  optin: { label: 'Welcome after opt-in', category: 'marketing', vars: ['name'], sample: 'Thank you {{name}}! You will now get our offers and updates on WhatsApp. Reply STOP any time to stop them.' },
};
export const DEFAULT_RATES: Record<Category, number> = { marketing: 0.8631, utility: 0.115, authentication: 0.115, service: 0.115 };
export const START_WORDS = ['START', 'SUBSCRIBE', 'YES', 'हाँ', 'JOIN'];
export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const inr = (n: number) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const dmy = (d?: string | null) => d ? String(d).slice(0, 10).split('-').reverse().join('-') : '';

/** Is the customer service window (24 hours from the customer's last message) open? */
export const windowOpen = (lastIn: Date | string | null | undefined, now = new Date()) => !!lastIn && now.getTime() - new Date(lastIn).getTime() < 24 * 3600e3;
/** Hours left in the window, for the inbox. */
export const windowLeft = (lastIn: Date | string | null | undefined, now = new Date()) => !lastIn ? 0 : Math.max(0, Math.round((24 * 3600e3 - (now.getTime() - new Date(lastIn).getTime())) / 360e3) / 10);

/** India date, weekday key and HH:MM of an instant. */
export function istParts(d = new Date()) {
  const ist = new Date(d.getTime() + 330 * 60000);
  return { date: ist.toISOString().slice(0, 10), day: DAYS[ist.getUTCDay()], hhmm: ist.toISOString().slice(11, 16) };
}
/** Is the office open at this instant? hours = {mon: ["09:30","18:30"], sun: null}; holidays = ['2026-10-20', ...]. */
export function officeOpen(hours: Record<string, [string, string] | null>, holidays: string[], d = new Date()) {
  const p = istParts(d); if (holidays.includes(p.date)) return false;
  const h = hours?.[p.day]; if (!h || !h[0] || !h[1]) return false;
  return h[0] <= h[1] ? p.hhmm >= h[0] && p.hhmm < h[1] : p.hhmm >= h[0] || p.hhmm < h[1];
}
export function cleanHours(v: any): Record<string, [string, string] | null> {
  const HM = /^([01]\d|2[0-3]):[0-5]\d$/; const out: Record<string, [string, string] | null> = {};
  for (const d of DAYS) { const x = v?.[d]; out[d] = Array.isArray(x) && HM.test(x[0]) && HM.test(x[1]) ? [x[0], x[1]] : null; }
  return out;
}

/** Splits "ORDER A12 5, B7 2" or "A12 x 5" into [{code, qty}]. */
export function parseOrder(text: string): { code: string; qty: number }[] {
  const t = text.trim().replace(/^(order|ऑर्डर)\s*[:\-]?\s*/i, ''); const out: { code: string; qty: number }[] = [];
  for (const part of t.split(/[,;\n]+/)) {
    const m = part.trim().match(/^([A-Za-z0-9][\w-]{0,19})\s*(?:x|\*|qty|-)?\s*(\d+(?:\.\d+)?)$/i); if (!m) continue;
    const qty = Number(m[2]); if (qty > 0 && qty <= 100000) out.push({ code: m[1].toUpperCase(), qty });
  }
  return out;
}

/** Does this text match a rule's keywords? */
export function ruleHit(text: string, keywords: string, match: 'exact' | 'contains') {
  const t = text.trim().toLowerCase(); if (!t) return false;
  return keywords.split(',').map(k => k.trim().toLowerCase()).filter(Boolean).some(k => match === 'exact' ? t === k : t.includes(k));
}
export const isStart = (text: string) => START_WORDS.includes(text.trim().toUpperCase());

export const DEFAULT_RULES: [string, string, string, string | null][] = [
  ['Menu', 'menu, hi, hello, hii, namaste, help', 'menu', null],
  ['My balance', 'balance, outstanding, bal', 'balance', null],
  ['Statement', 'statement, ledger, account', 'statement', null],
  ['Last invoice', 'invoice, bill, last bill, last invoice', 'last_invoice', null],
  ['Order status', 'orders, order status, my orders', 'order_status', null],
  ['Price list', 'price, price list, catalogue, catalog, rates', 'catalogue', null],
  ['Talk to a person', 'agent, human, person, talk, call me', 'human', null],
];
export type WaSetting = { hours: any; holidays: string[]; welcome_on: boolean; welcome_text: string; away_on: boolean; away_text: string; menu_on: boolean; route_unknown: 'inbox' | 'lead' | 'ticket';
  ticket_words: string; assign_mode: 'none' | 'round_robin'; assign_users: string[]; last_assigned: string | null; portal_link_days: number; rates: Record<Category, number>; free_service: number;
  monthly_limit: number; alert_pct: number; pay_kind: 'upi' | 'razorpay'; razorpay_key_id: string | null; razorpay_secret: Buffer | null };
export async function waSetting(db: Db, c: string): Promise<WaSetting> {
  let r = (await db.query(`select *, to_json(holidays) hol from wa_setting where company_id = $1`, [c])).rows[0];
  if (!r) {
    r = (await db.query(`insert into wa_setting (company_id) values ($1) on conflict (company_id) do update set company_id = excluded.company_id returning *, to_json(holidays) hol, (xmax = 0) fresh`, [c])).rows[0];
    if (r.fresh) for (const [i, x] of DEFAULT_RULES.entries())   // ready-made self-service keywords, which the company can change
      await db.query(`insert into wa_auto_rule (company_id, name, keywords, match, action, reply, sort) values ($1,$2,$3,'exact',$4,$5,$6)`, [c, x[0], x[1], x[2], x[3], (i + 1) * 10]);
  }
  return { ...r, holidays: (r.hol ?? []).map((d: string) => String(d).slice(0, 10)), rates: { ...DEFAULT_RATES, ...(r.rates || {}) }, monthly_limit: Number(r.monthly_limit) };
}

/** What one more message of this category costs on this number this month, and whether it is in the free allowance. */
export async function costOf(db: Db, c: string, providerId: string | null, cat: Category, s: WaSetting) {
  if (cat !== 'service') return { cost: s.rates[cat] ?? 0, free: false };
  const used = (await db.query(`select count(*)::int n from wa_message where company_id = $1 and dir = 'out' and category = 'service' and status not in ('failed','skipped')
    and provider_id is not distinct from $2 and created_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'`, [c, providerId])).rows[0].n;
  return used < s.free_service ? { cost: 0, free: true } : { cost: s.rates.service ?? 0, free: false };
}
/** Spend this month (India calendar month) on WhatsApp: module messages and campaign messages. */
export async function monthSpend(db: Db, c: string) {
  return (await db.query(`select (coalesce((select sum(cost_inr) from wa_message where company_id = $1 and dir = 'out' and status not in ('failed','skipped') and created_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'), 0)
    + coalesce((select sum(cost_inr) from mkt_message where company_id = $1 and channel = 'whatsapp' and not is_test and created_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'), 0))::float v`, [c])).rows[0].v as number;
}
