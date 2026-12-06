// AI-06 Late-payer insights and AI-16 Collection coach. Learned from each customer's own history in the books:
// how many days after the due date they really pay (weighted by amount), how often they are late, the trend, the weekday
// and part of the month they usually pay, and how (cash, cheque, UPI...). Open bills get an expected payment date;
// the coach picks the day to remind, the channel, and a reminder in the customer's language (contact.language).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, mustEdit } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PART = (d: number) => d <= 10 ? 'early' : d <= 20 ? 'middle' : 'end';
const PART_TEXT: Record<string, string> = { early: '1st–10th', middle: '11th–20th', end: '21st–month end' };

/** Every customer bill (from `from`), what was received against it and when, and how. */
async function history(db: Db, c: string, from: string, to: string) {
  const bills = (await db.query(`
    with recursive g(id) as (select id from account_group where company_id = $1 and code = 'sd' union all select a.id from account_group a join g on a.parent_id = g.id)
    select vl.ledger_id, l.name, l.contact, coalesce(l.credit_days, 0) credit_days, b.bill_name, to_char(v.date,'YYYY-MM-DD') date, to_char(coalesce(b.due_date, v.date + coalesce(l.credit_days, 0)),'YYYY-MM-DD') due, b.amount::float amount
    from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id join voucher v on v.id = vl.voucher_id join ledger l on l.id = vl.ledger_id
    where v.company_id = $1 and l.group_id in (select id from g) and b.ref_type = 'new' and vl.dr > 0 and v.status = 'posted' and not v.is_optional and v.date between $2 and $3
      and l.system_code is distinct from 'pos_walkin'`, [c, from, to])).rows;
  if (!bills.length) return [];
  const ids = [...new Set(bills.map((b: any) => b.ledger_id))];
  const settle = (await db.query(`
    select vl.ledger_id, b.bill_name, to_char(v.date,'YYYY-MM-DD') date, b.amount::float amount, vt.base_type,
      (select case when ag.code = 'cash' then 'cash' else coalesce(bi.mode, 'bank') end from voucher_line o join ledger ol on ol.id = o.ledger_id join account_group ag on ag.id = ol.group_id
         left join bank_instrument bi on bi.voucher_line_id = o.id where o.voucher_id = v.id and o.dr > 0 and ag.code in ('cash','bank','bod') order by o.dr desc limit 1) mode
    from bill_ref b join voucher_line vl on vl.id = b.voucher_line_id join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and vl.ledger_id = any($2::uuid[]) and b.ref_type = 'against' and vl.cr > 0 and v.status = 'posted' and not v.is_optional and v.date <= $3`, [c, ids, to])).rows;
  const key = (l: string, b: string) => l + '|' + b; const S = new Map<string, any[]>();
  for (const s of settle) { const k = key(s.ledger_id, s.bill_name); (S.get(k) ?? S.set(k, []).get(k)!).push(s); }
  return bills.map((b: any) => {
    const ss = (S.get(key(b.ledger_id, b.bill_name)) || []).sort((x: any, y: any) => x.date.localeCompare(y.date));
    const paid = ss.filter((s: any) => s.base_type === 'receipt'); const other = ss.filter((s: any) => s.base_type !== 'receipt');
    const net = r2(b.amount - other.reduce((a: number, s: any) => a + s.amount, 0));   // credit notes, TDS and set-offs reduce what is to be paid
    const got = r2(paid.reduce((a: number, s: any) => a + s.amount, 0));
    const left = r2(Math.max(0, net - got));
    const late = got ? paid.reduce((a: number, s: any) => a + s.amount * days(b.due, s.date), 0) / got : null;   // amount-weighted days after due
    return { ...b, net, got, left, closed: left <= 0.5, late, receipts: paid };
  });
}

/** Per customer: behaviour, score and class, expected dates for open bills, best day and channel. */
export async function payInsights(db: Db, c: string, on: string, months = 12) {
  const from = addDays(on, -Math.round(months * 30.4) - 365);   // older open bills still matter
  const H = await history(db, c, from, on); const since = addDays(on, -Math.round(months * 30.4));
  const by = new Map<string, any[]>(); for (const b of H) (by.get(b.ledger_id) ?? by.set(b.ledger_id, []).get(b.ledger_id)!).push(b);
  const out = [];
  for (const [id, bs] of by) {
    const recent = bs.filter((b: any) => b.date >= since);
    const settled = recent.filter((b: any) => b.closed && b.late != null);
    const amt = settled.reduce((a: number, b: any) => a + b.got, 0);
    const avgLate = amt ? settled.reduce((a: number, b: any) => a + b.late * b.got, 0) / amt : null;
    const lateShare = settled.length ? settled.filter((b: any) => b.late > 3).length / settled.length : null;
    const veryLate = settled.length ? settled.filter((b: any) => b.late > 30).length / settled.length : null;
    const mid = addDays(on, -90); const last = settled.filter((b: any) => b.date >= mid), before = settled.filter((b: any) => b.date < mid);
    const avg = (xs: any[]) => { const a = xs.reduce((s, b) => s + b.got, 0); return a ? xs.reduce((s, b) => s + b.late * b.got, 0) / a : null; };
    const aL = avg(last), aB = avg(before); const trend = aL == null || aB == null ? null : aL > aB + 5 ? 'worse' : aL < aB - 5 ? 'better' : 'steady';
    const rec = bs.flatMap((b: any) => b.receipts); const tally = (f: (r: any) => string) => { const m = new Map<string, number>(); for (const r of rec) m.set(f(r), (m.get(f(r)) || 0) + r.amount); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
    const weekday = tally(r => String(new Date(r.date + 'T00:00:00Z').getUTCDay())); const part = tally(r => PART(+r.date.slice(8, 10))); const mode = tally(r => r.mode || 'bank');
    const score = settled.length < 2 ? null : Math.max(0, Math.min(100, Math.round(100 - Math.max(0, avgLate!) * 1.2 - lateShare! * 30 - veryLate! * 20)));
    const cls = score == null ? 'new' : score >= 80 ? 'prompt' : score >= 60 ? 'slow' : score >= 35 ? 'late' : 'very_late';
    const open = bs.filter((b: any) => b.left > 0.5).map((b: any) => {
      const exp = addDays(b.due, Math.max(0, Math.round(avgLate ?? 0)));
      return { bill: b.bill_name, date: b.date, due: b.due, amount: b.left, overdue: Math.max(0, days(b.due, on)), expected: exp < on ? on : exp, slipping: exp < on };
    }).sort((a: any, b: any) => a.due.localeCompare(b.due));
    const p = bs[0];
    out.push({ ledger_id: id, name: p.name, phone: p.contact?.phone || null, email: p.contact?.email || null, language: p.contact?.language || 'en', credit_days: p.credit_days,
      bills: recent.length, settled: settled.length, avg_late: avgLate == null ? null : r1(avgLate), late_share: lateShare == null ? null : Math.round(lateShare * 100), very_late_share: veryLate == null ? null : Math.round(veryLate * 100),
      trend, score, class: cls, best_weekday: weekday == null ? null : WEEKDAYS[+weekday], best_part: part, best_part_text: part ? PART_TEXT[part] : null, mode,
      open, open_amount: r2(open.reduce((a: number, b: any) => a + b.amount, 0)), overdue_amount: r2(open.filter((b: any) => b.overdue > 0).reduce((a: number, b: any) => a + b.amount, 0)) });
  }
  return out.sort((a, b) => (a.score ?? 101) - (b.score ?? 101) || b.open_amount - a.open_amount);
}

// Reminder wording by language: friendly / firm. {name} {amount} {bills} {company} {date}. Checked by a native speaker before use is advised.
const TEXT: Record<string, { label: string; soft: string; firm: string }> = {
  en: { label: 'English', soft: 'Dear {name}, a gentle reminder that ₹{amount} is due to {company} for bill(s) {bills}. Kindly arrange payment by {date}. Thank you.',
    firm: 'Dear {name}, ₹{amount} for bill(s) {bills} is overdue to {company}. Please pay by {date} to avoid any hold on further supplies.' },
  hi: { label: 'हिन्दी', soft: 'प्रिय {name}, {company} की बिल {bills} की ₹{amount} राशि बकाया है। कृपया {date} तक भुगतान कर दें। धन्यवाद।',
    firm: 'प्रिय {name}, बिल {bills} की ₹{amount} राशि की देय तिथि निकल चुकी है। कृपया {date} तक भुगतान करें, ताकि आगे की आपूर्ति में रुकावट न हो। — {company}' },
  mr: { label: 'मराठी', soft: 'प्रिय {name}, {company} चे बिल {bills} चे ₹{amount} बाकी आहेत. कृपया {date} पर्यंत भरणा करावा. धन्यवाद.',
    firm: 'प्रिय {name}, बिल {bills} चे ₹{amount} ची देय तारीख उलटून गेली आहे. पुढील पुरवठा थांबू नये म्हणून कृपया {date} पर्यंत भरणा करावा. — {company}' },
  gu: { label: 'ગુજરાતી', soft: 'પ્રિય {name}, {company} ના બિલ {bills} ના ₹{amount} બાકી છે. કૃપા કરીને {date} સુધીમાં ચુકવણી કરશો. આભાર.',
    firm: 'પ્રિય {name}, બિલ {bills} ના ₹{amount} ની મુદત વીતી ગઈ છે. આગળનો માલ અટકે નહીં તે માટે કૃપા કરીને {date} સુધીમાં ચુકવણી કરો. — {company}' },
  ta: { label: 'தமிழ்', soft: 'அன்புள்ள {name}, {company} நிறுவனத்தின் பில் {bills} க்கான ₹{amount} நிலுவையில் உள்ளது. தயவுசெய்து {date} க்குள் செலுத்தவும். நன்றி.',
    firm: 'அன்புள்ள {name}, பில் {bills} க்கான ₹{amount} செலுத்த வேண்டிய தேதி கடந்துவிட்டது. மேலும் விநியோகம் தடைபடாமல் இருக்க {date} க்குள் செலுத்தவும். — {company}' },
  bn: { label: 'বাংলা', soft: 'প্রিয় {name}, {company}-এর বিল {bills}-এর ₹{amount} বকেয়া আছে। অনুগ্রহ করে {date}-এর মধ্যে পরিশোধ করুন। ধন্যবাদ।',
    firm: 'প্রিয় {name}, বিল {bills}-এর ₹{amount} পরিশোধের তারিখ পেরিয়ে গেছে। পরবর্তী সরবরাহ বন্ধ না হওয়ার জন্য অনুগ্রহ করে {date}-এর মধ্যে পরিশোধ করুন। — {company}' },
  te: { label: 'తెలుగు', soft: 'ప్రియమైన {name}, {company} బిల్లు {bills} కు ₹{amount} బకాయి ఉంది. దయచేసి {date} లోపు చెల్లించండి. ధన్యవాదాలు.',
    firm: 'ప్రియమైన {name}, బిల్లు {bills} కు ₹{amount} గడువు దాటిపోయింది. తదుపరి సరఫరా ఆగకుండా ఉండేందుకు దయచేసి {date} లోపు చెల్లించండి. — {company}' },
  kn: { label: 'ಕನ್ನಡ', soft: 'ಪ್ರಿಯ {name}, {company} ಅವರ ಬಿಲ್ {bills} ಗೆ ₹{amount} ಬಾಕಿ ಇದೆ. ದಯವಿಟ್ಟು {date} ರೊಳಗೆ ಪಾವತಿಸಿ. ಧನ್ಯವಾದಗಳು.',
    firm: 'ಪ್ರಿಯ {name}, ಬಿಲ್ {bills} ಗೆ ₹{amount} ಪಾವತಿಯ ದಿನಾಂಕ ಮೀರಿದೆ. ಮುಂದಿನ ಸರಬರಾಜು ನಿಲ್ಲದಂತೆ ದಯವಿಟ್ಟು {date} ರೊಳಗೆ ಪಾವತಿಸಿ. — {company}' },
};
export const LANGUAGES = Object.fromEntries(Object.entries(TEXT).map(([k, v]) => [k, v.label]));
const inr = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = (d: string) => d.split('-').reverse().join('-');

/** The coach's plan for one customer: when to remind (before their usual late payment, on their usual weekday), how, and the words. */
export function coachPlan(x: any, company: string, on: string) {
  if (!x.open.length) return null;
  const firstDue = x.open[0];
  // Remind 3 days before they would usually pay late; never before the due date for good payers; at least today.
  let when = x.class === 'prompt' || x.class === 'new' ? firstDue.due : addDays(firstDue.expected, -3);
  if (when < on) when = on;
  // For slow payers, land the reminder the day before the weekday they usually pay on.
  if (x.best_weekday && x.class !== 'prompt' && x.class !== 'new') { const target = (WEEKDAYS.indexOf(x.best_weekday) + 6) % 7;
    for (let i = 0; i < 7; i++) { const d = addDays(when, i); if (new Date(d + 'T00:00:00Z').getUTCDay() === target) { when = d; break; } } }
  const channel = x.phone ? 'whatsapp' : x.email ? 'email' : 'call';
  const tone = x.open.some((b: any) => b.overdue > 15) || x.class === 'very_late' ? 'firm' : 'soft';
  const lang = TEXT[x.language] ? x.language : 'en';
  const bills = x.open.filter((b: any) => b.overdue > 0 || b.due <= addDays(on, 7)); const amount = r2((bills.length ? bills : x.open).reduce((a: number, b: any) => a + b.amount, 0));
  const payBy = addDays(when, tone === 'firm' ? 3 : 7);
  const fill = (t: string) => t.replace('{name}', x.name).replace('{amount}', inr(amount)).replace('{bills}', (bills.length ? bills : x.open).map((b: any) => b.bill).join(', ')).replace('{company}', company).replace('{date}', dmy(payBy));
  return { remind_on: when, channel, tone, language: lang, language_label: TEXT[lang].label, amount, pay_by: payBy, message: fill(TEXT[lang][tone]),
    english: lang === 'en' ? null : fill(TEXT.en[tone]),
    why: x.class === 'new' ? 'Few paid bills so far: remind on the due date' : x.avg_late > 0 ? `Usually pays ${Math.round(x.avg_late)} days after due${x.best_weekday ? `, mostly on ${x.best_weekday}s` : ''}: remind a little before` : 'Pays on time: a courtesy reminder on the due date' };
}

export function registerPayInsights(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/insights/payers', h(async (req) => {
    const c = companyOf(req); const on = isDate(req.query?.on) ? req.query.on : today(); const m = Math.min(36, Math.max(3, Number(req.query?.months) || 12));
    const rows = await payInsights(db, c, on, m);
    const n = (k: string) => rows.filter(r => r.class === k).length;
    return { on, months: m, rows, counts: { prompt: n('prompt'), slow: n('slow'), late: n('late'), very_late: n('very_late'), new: n('new') },
      at_risk: r2(rows.filter(r => r.class === 'late' || r.class === 'very_late').reduce((a, r) => a + r.open_amount, 0)) };
  }));
  app.get('/api/insights/coach', h(async (req) => {
    const c = companyOf(req); const on = isDate(req.query?.on) ? req.query.on : today();
    const co = (await db.query('select name from company where id = $1', [c])).rows[0].name;
    const rows = (await payInsights(db, c, on)).map(x => ({ ...x, plan: coachPlan(x, co, on) })).filter(x => x.plan);
    rows.sort((a, b) => a.plan!.remind_on.localeCompare(b.plan!.remind_on) || b.overdue_amount - a.overdue_amount);
    return { on, languages: LANGUAGES, rows, today: rows.filter(r => r.plan!.remind_on <= on).length };
  }));
  app.put('/api/insights/language/:ledger', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const lang = String(req.body?.language || ''); if (!TEXT[lang]) throw new Bad('Choose a language');
    const r = (await db.query(`update ledger set contact = coalesce(contact, '{}'::jsonb) || jsonb_build_object('language', $3::text) where id = $1 and company_id = $2 returning id`, [req.params.ledger, c, lang])).rows[0];
    if (!r) throw new Bad('No such ledger', 404); return { ok: true };
  }));
}
