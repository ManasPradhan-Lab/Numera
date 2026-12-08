// Government tender rules with no database: watch-list match score, go/no-go score, price build-up, EMD exemption,
// MSE purchase preference, Make in India preference, ranking, liquidated damages, CRAC and payment stages, MSMED interest.
// Sources: GFR 2017 rules 170 (bid security; exemption for Udyam MSEs and DPIIT startups; bid security declaration),
// 171 (performance security), Public Procurement Policy for MSEs Order 2012 (L1 + 15% band, match L1, share of the order),
// PPP-Make in India Order 2017 (Class-I local supplier, purchase preference margin), GeM terms (CRAC within 10 days of
// delivery, payment within 10 days of CRAC), MSMED Act 2006 ss.15-16 (45 days, compound interest at 3 x RBI bank rate).
export const SOURCES = ['gem', 'cppp', 'state', 'psu', 'defence', 'railways', 'private', 'other'] as const;
export const STATUSES = ['new', 'evaluating', 'no_go', 'preparing', 'submitted', 'tech_open', 'fin_open', 'ra', 'won', 'lost', 'cancelled'] as const;
export type Status = typeof STATUSES[number];
export const OPEN: Status[] = ['new', 'evaluating', 'preparing', 'submitted', 'tech_open', 'fin_open', 'ra'];
export const DOC_KINDS = ['gst', 'pan', 'udyam', 'startup', 'iso', 'turnover_ca', 'itr', 'balance_sheet', 'experience', 'oem_auth', 'bis', 'mii_cert', 'bank_solvency', 'power_of_attorney', 'other'] as const;
export const LOSS = ['price', 'technical', 'eligibility', 'late', 'cancelled_by_buyer', 'other'] as const;

export const r2 = (n: number) => Math.round(n * 100) / 100;
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const plusDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/** Which moves of a bid are allowed by hand (results and orders move it too). */
const NEXT: Record<Status, Status[]> = {
  new: ['evaluating', 'no_go', 'preparing', 'cancelled'], evaluating: ['no_go', 'preparing', 'cancelled'], no_go: ['evaluating'],
  preparing: ['submitted', 'no_go', 'cancelled'], submitted: ['tech_open', 'fin_open', 'ra', 'won', 'lost', 'cancelled'], tech_open: ['fin_open', 'ra', 'won', 'lost', 'cancelled'],
  fin_open: ['ra', 'won', 'lost', 'cancelled'], ra: ['won', 'lost', 'cancelled'], won: [], lost: [], cancelled: ['evaluating'] };
export function canMove(from: Status, to: Status): string | null {
  if (!STATUSES.includes(to)) return 'Choose the stage';
  if (from === to) return 'It is already at that stage';
  return NEXT[from]?.includes(to) ? null : `A bid cannot go from ${from.replace('_', ' ')} to ${to.replace('_', ' ')}`;
}

export type Watch = { name: string; keywords: string[]; states: string[]; sources: string[]; min_value: number | null; max_value: number | null };
export type TenderLike = { title: string; category?: string | null; description?: string | null; buyer_org?: string | null; state?: string | null; source: string; value_est?: number | null };
/** Score 0..100 of a tender against one watch-list: keywords carry 60, state 15, portal 10, value band 15. No keyword hit = 0. */
export function watchScore(t: TenderLike, w: Watch): number {
  const text = [t.title, t.category, t.description, t.buyer_org].filter(Boolean).join(' ').toLowerCase();
  const kw = w.keywords.map(k => k.trim().toLowerCase()).filter(Boolean);
  const hits = kw.filter(k => text.includes(k)).length;
  if (kw.length && !hits) return 0;
  let s = kw.length ? 30 + 30 * hits / kw.length : 60;
  s += !w.states.length ? 15 : t.state && w.states.includes(t.state) ? 15 : 0;
  s += !w.sources.length ? 10 : w.sources.includes(t.source) ? 10 : 0;
  const v = t.value_est ?? null;
  s += v == null ? 7 : (w.min_value == null || v >= w.min_value) && (w.max_value == null || v <= w.max_value) ? 15 : 0;
  return Math.round(s);
}
/** Best score over the active watch-lists, with the lists that matched (score 50 and over). */
export function bestWatch(t: TenderLike, ws: Watch[]): { score: number; hits: string[] } {
  let score = 0; const hits: string[] = [];
  for (const w of ws) { const s = watchScore(t, w); if (s > score) score = s; if (s >= 50) hits.push(w.name); }
  return { score, hits };
}

export const GO_CRITERIA = [['Fits our products and capacity', 3], ['Eligibility (turnover, experience, certificates)', 3], ['Price competitiveness / margin', 3], ['Buyer pays on time', 2], ['Delivery location and period', 2], ['Competition expected', 1]] as const;
export type Mark = { name: string; weight: number; mark: number };
/** Go/no-go: weighted marks out of 5 as a percentage; 60% and over suggests go. */
export function goScore(ms: Mark[]): { pct: number; go: boolean } {
  const w = ms.reduce((a, m) => a + Math.max(0, m.weight), 0); if (!w) return { pct: 0, go: false };
  const pct = Math.round(ms.reduce((a, m) => a + Math.max(0, m.weight) * Math.min(5, Math.max(0, m.mark)), 0) / (w * 5) * 100);
  return { pct, go: pct >= 60 };
}

export type PriceIn = { lines: { text?: string; qty: number; unit_cost: number }[]; margin_pct: number; freight?: number; other?: number; gst_rate?: number };
/** Price build-up: cost of lines + freight + other, margin on cost, GST on the bid value. Break-even = cost (margin 0). */
export function priceBuild(p: PriceIn) {
  const cost = r2(p.lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.unit_cost) || 0), 0) + (Number(p.freight) || 0) + (Number(p.other) || 0));
  const margin = r2(cost * (Number(p.margin_pct) || 0) / 100); const basic = r2(cost + margin);
  const gst = r2(basic * (p.gst_rate ?? 18) / 100);
  return { cost, margin, basic, gst, total: r2(basic + gst), breakeven: cost, margin_pct: Number(p.margin_pct) || 0 };
}
/** Margin left if we quote `price` (before GST) on `cost`. */
export const marginAt = (price: number, cost: number) => cost > 0 ? r2((price - cost) / cost * 100) : 0;

export type Profile = { mse?: string; udyam_no?: string; owner_class?: string; startup_no?: string; startup_to?: string; mii?: string; local_pct?: number; turnover?: Record<string, number>; experience_years?: number };
export const isMse = (p: Profile) => !!p.udyam_no && (p.mse === 'micro' || p.mse === 'small');
export const isStartup = (p: Profile, on: string) => !!p.startup_no && (!p.startup_to || p.startup_to >= on);
/** EMD for this tender: exempt for Udyam micro/small enterprises and DPIIT startups where the tender allows it (GFR 170). */
export function emdRule(p: Profile, t: { emd_amount: number; emd_exempt_ok: boolean }, on: string): { due: number; exempt: boolean; reason: string } {
  if (!(t.emd_amount > 0)) return { due: 0, exempt: false, reason: 'No EMD asked' };
  if (t.emd_exempt_ok && isMse(p)) return { due: 0, exempt: true, reason: `Exempt: ${p.mse === 'micro' ? 'micro' : 'small'} enterprise, Udyam ${p.udyam_no}` };
  if (t.emd_exempt_ok && isStartup(p, on)) return { due: 0, exempt: true, reason: `Exempt: DPIIT startup ${p.startup_no}` };
  return { due: t.emd_amount, exempt: false, reason: t.emd_exempt_ok ? 'Pay EMD (not MSE or startup)' : 'Pay EMD (this tender gives no exemption)' };
}
/** Average of the last `n` financial years' turnover in the profile (missing years count as 0 only if fewer than n are given). */
export function avgTurnover(p: Profile, n = 3): number {
  const ys = Object.entries(p.turnover || {}).filter(([, v]) => Number(v) > 0).sort(([a], [b]) => b.localeCompare(a)).slice(0, n);
  return ys.length ? r2(ys.reduce((a, [, v]) => a + Number(v), 0) / ys.length) : 0;
}
export type EligIn = { min_turnover?: number | null; min_experience?: number | null; startup_relax?: boolean; mii_applies?: boolean; due_on: string };
/** Eligibility checks for a bid: turnover, experience (relaxed for startups when the tender says so), Make in India class, documents valid on the due date. */
export function eligibility(p: Profile, t: EligIn, docs: { title: string; valid_to: string | null; required: boolean; have: boolean }[]) {
  const out: { check: string; ok: boolean; note: string }[] = []; const relax = !!t.startup_relax && isStartup(p, t.due_on);
  if (t.min_turnover) { const a = avgTurnover(p); out.push({ check: 'Average turnover', ok: relax || a >= t.min_turnover, note: relax ? 'Relaxed for startups' : `Ours ₹${a.toLocaleString('en-IN')} against ₹${Number(t.min_turnover).toLocaleString('en-IN')} asked` }); }
  if (t.min_experience) { const y = Number(p.experience_years) || 0; out.push({ check: 'Past experience', ok: relax || y >= t.min_experience, note: relax ? 'Relaxed for startups' : `${y} years against ${t.min_experience} asked` }); }
  if (t.mii_applies) out.push({ check: 'Make in India', ok: p.mii === 'class1' || p.mii === 'class2', note: p.mii === 'class1' ? `Class-I local supplier (${p.local_pct ?? '50+'}% local content)` : p.mii === 'class2' ? `Class-II local supplier (${p.local_pct ?? '20-50'}% local content)` : 'Non-local supplier: may be barred or gets no preference' });
  for (const d of docs) if (d.required) out.push({ check: d.title, ok: d.have && (!d.valid_to || d.valid_to >= t.due_on), note: !d.have ? 'Not attached from the library' : d.valid_to && d.valid_to < t.due_on ? `Expires ${d.valid_to.split('-').reverse().join('-')}, before the due date` : 'Ready' });
  return { checks: out, ok: out.every(x => x.ok) };
}

/** MSE purchase preference (PPP-MSE Order 2012): an MSE quoting within L1 + 15% may match L1 and get part of the order (up to 25%) when L1 is not an MSE. */
export function msePreference(our: number, l1: number, weMse: boolean, l1Mse: boolean, band = 15): { status: 'l1' | 'match' | 'outside' | 'na'; note: string } {
  if (!(our > 0 && l1 > 0)) return { status: 'na', note: 'Give both prices' };
  if (our <= l1) return { status: 'l1', note: 'We are L1' };
  if (!weMse) return { status: 'na', note: 'Not an MSE: no purchase preference' };
  if (l1Mse) return { status: 'outside', note: 'L1 is an MSE too: no preference over it' };
  const lim = r2(l1 * (1 + band / 100));
  return our <= lim ? { status: 'match', note: `Within L1 + ${band}% (₹${lim.toLocaleString('en-IN')}): may match L1 and get up to 25% of the order` } : { status: 'outside', note: `Above L1 + ${band}% (₹${lim.toLocaleString('en-IN')})` };
}
/** Make in India purchase preference (PPP-MII Order 2017): a Class-I local supplier within L1 + margin (20%) may match L1 when L1 is not Class-I. */
export function miiPreference(our: number, l1: number, weClass: string | undefined, l1Class1: boolean, margin = 20): { status: 'l1' | 'match' | 'outside' | 'na'; note: string } {
  if (!(our > 0 && l1 > 0)) return { status: 'na', note: 'Give both prices' };
  if (our <= l1) return { status: 'l1', note: 'We are L1' };
  if (weClass !== 'class1') return { status: 'na', note: 'Only Class-I local suppliers get the preference' };
  if (l1Class1) return { status: 'outside', note: 'L1 is Class-I too' };
  const lim = r2(l1 * (1 + margin / 100));
  return our <= lim ? { status: 'match', note: `Within L1 + ${margin}%: may match L1` } : { status: 'outside', note: `Above L1 + ${margin}%` };
}
/** Rank bids: technically qualified first, lowest price is L1; equal prices share a rank. */
export function rankBids<T extends { quoted: number | null; tech_ok: boolean }>(bs: T[]): (T & { rank: number | null })[] {
  const ok = bs.filter(b => b.tech_ok && b.quoted != null && b.quoted > 0).sort((a, b) => a.quoted! - b.quoted!);
  const rank = new Map<T, number>(); let r = 0, last = -1;
  ok.forEach((b, i) => { if (b.quoted !== last) { r = i + 1; last = b.quoted!; } rank.set(b, r); });
  return bs.map(b => ({ ...b, rank: rank.get(b) ?? null }));
}

/** Liquidated damages: pct per week (or part) of delay on the delayed value, capped at cap% of it. */
export function ldAmount(value: number, due: string | null, done: string | null, pctWeek = 0.5, capPct = 10): { days: number; weeks: number; ld: number } {
  if (!due || !done || done <= due || !(value > 0)) return { days: 0, weeks: 0, ld: 0 };
  const d = days(due, done); const w = Math.ceil(d / 7);
  return { days: d, weeks: w, ld: r2(Math.min(value * pctWeek * w / 100, value * capPct / 100)) };
}

export type Stage = 'to_deliver' | 'crac_pending' | 'crac_overdue' | 'pay_pending' | 'pay_overdue' | 'paid';
/** Where a consignee invoice stands: CRAC due `cracDays` after delivery, payment due `payDays` after CRAC. */
export function deliveryStage(d: { delivered_on: string | null; crac_on: string | null; paid_on: string | null }, on: string, cracDays = 10, payDays = 10) {
  if (d.paid_on) return { stage: 'paid' as Stage, crac_due: d.delivered_on ? plusDays(d.delivered_on, cracDays) : null, pay_due: d.crac_on ? plusDays(d.crac_on, payDays) : null, late: d.crac_on ? Math.max(0, days(plusDays(d.crac_on, payDays), d.paid_on)) : 0 };
  if (!d.delivered_on) return { stage: 'to_deliver' as Stage, crac_due: null, pay_due: null, late: 0 };
  const cd = plusDays(d.delivered_on, cracDays);
  if (!d.crac_on) return { stage: (on > cd ? 'crac_overdue' : 'crac_pending') as Stage, crac_due: cd, pay_due: null, late: Math.max(0, days(cd, on)) };
  const pd = plusDays(d.crac_on, payDays);
  return { stage: (on > pd ? 'pay_overdue' : 'pay_pending') as Stage, crac_due: cd, pay_due: pd, late: Math.max(0, days(pd, on)) };
}
/** MSMED Act interest on a micro/small supplier's dues paid after 45 days of acceptance: compound monthly at 3 x bank rate. */
export function msmedInterest(amount: number, accepted: string | null, paidOrToday: string, bankRate: number): { days: number; interest: number } {
  if (!accepted || !(amount > 0)) return { days: 0, interest: 0 };
  const due = plusDays(accepted, 45); const d = days(due, paidOrToday); if (d <= 0) return { days: 0, interest: 0 };
  const monthly = 3 * bankRate / 1200; return { days: d, interest: r2(amount * (Math.pow(1 + monthly, d / 30) - 1)) };
}
/** Net received on a government payment = invoice - GST TDS - income-tax TDS - LD - other deductions. */
export const netDue = (d: { amount: number; gst_tds?: number; it_tds?: number; ld?: number; other_ded?: number }) => r2(d.amount - (d.gst_tds || 0) - (d.it_tds || 0) - (d.ld || 0) - (d.other_ded || 0));
/** GST TDS by a government buyer (s.51 CGST): 2% of taxable value (1% + 1% or 2% IGST) when the contract is over ₹2.5 lakh. */
export const gstTds = (taxable: number, contractValue: number) => contractValue > 250000 ? r2(taxable * 0.02) : 0;
