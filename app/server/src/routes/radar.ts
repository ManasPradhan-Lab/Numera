// AI-12 Compliance radar: warns before a limit is crossed, not after. It watches the turnover limits that switch on
// e-invoicing, the 30-day IRP rule, TDS on goods, tax audit and the composition ceiling; each party's TDS limit for the
// year; micro and small suppliers nearing 45 days; invoices nearing the 30-day IRP cut-off; and e-way bills about to expire.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h } from './common.ts';
import { setting } from './settings.ts';
import { today } from './compliance.ts';
import { partyLimits } from './tds.ts';
import { outstanding } from './outstanding.ts';
import { ELIGIBLE } from './einvoice.ts';

type Db = pg.Pool | pg.PoolClient;
export type Level = 'error' | 'warn' | 'ok';
export type Signal = { code: string; level: Level; area: string; title: string; detail: string; law: string; now: number | null; limit: number | null;
  unit: 'inr' | 'days' | 'hours' | 'count'; go: string | null; rows: { name: string; note: string; value?: number; go?: string; id?: string }[] };

const CR = 1e7, LAKH = 1e5;
const r2 = (n: number) => Math.round(n * 100) / 100;
const inr = (n: number) => '₹' + (n >= CR ? r2(n / CR).toLocaleString('en-IN') + ' crore' : n >= LAKH ? r2(n / LAKH).toLocaleString('en-IN') + ' lakh' : Math.round(n).toLocaleString('en-IN'));
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const dmy = (d: string) => d.split('-').reverse().join('-');
/** Warn from this share of a limit. */
export const NEAR = 0.8;
// Composition ceiling is ₹75 lakh in these states (Notification 14/2019-CT): Arunachal, Manipur, Meghalaya, Mizoram, Nagaland, Sikkim, Tripura.
const SMALL_STATES = new Set(['12', '14', '17', '15', '13', '11', '16']);

/** Revenue (net of credit notes) between two dates, from the books. */
async function revenue(db: Db, c: string, from: string, to: string) {
  return r2(+(await db.query(`select coalesce(sum(b.cr - b.dr), 0)::float v from book_line b join ledger l on l.id = b.ledger_id join account_group g on g.id = l.group_id
    where b.company_id = $1 and g.schedule3 = 'pl.revenue' and b.date between $2 and $3`, [c, from, to])).rows[0].v);
}
/** Cash receipts and payments in the year (cash-in-hand ledgers only, contra left out), for the ₹10 crore tax audit limit. */
async function cashShare(db: Db, c: string, from: string, to: string) {
  const r = (await db.query(`select coalesce(sum(b.dr + b.cr) filter (where g.code = 'cash'), 0)::float cash, coalesce(sum(b.dr + b.cr), 0)::float allm
    from book_line b join ledger l on l.id = b.ledger_id join account_group g on g.id = l.group_id
    where b.company_id = $1 and g.schedule3 = 'ca.cash' and b.base_type <> 'contra' and b.date between $2 and $3`, [c, from, to])).rows[0];
  return r.allm ? r.cash / r.allm : 0;
}

/** A turnover limit: crossed, near (on the year so far, or on pace for the year), or clear. */
function limitLevel(now: number, pace: number, limit: number): Level { return now > limit ? 'error' : now >= limit * NEAR || pace > limit ? 'warn' : 'ok'; }

export async function radar(db: Db, c: string, q: any = {}): Promise<{ on: string; fy: any; turnover: any; signals: Signal[]; counts: Record<Level, number> }> {
  const on = typeof q.on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(q.on) ? q.on : today();
  const fy = (await db.query(`select to_char(starts_on,'YYYY-MM-DD') f, to_char(ends_on,'YYYY-MM-DD') t, label from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, on])).rows[0]
    ?? (await db.query(`select to_char(starts_on,'YYYY-MM-DD') f, to_char(ends_on,'YYYY-MM-DD') t, label from fiscal_year where company_id = $1 order by starts_on desc limit 1`, [c])).rows[0];
  const upto = on < fy.t ? on : fy.t;
  const prevFrom = String(+fy.f.slice(0, 4) - 1) + fy.f.slice(4), prevTo = String(+fy.t.slice(0, 4) - 1) + fy.t.slice(4);
  const books = (await db.query(`select to_char(books_from,'YYYY-MM-DD') d from company where id = $1`, [c])).rows[0].d;
  const ytd = await revenue(db, c, fy.f, upto);
  const elapsed = Math.max(1, days(fy.f, upto) + 1), yearDays = days(fy.f, fy.t) + 1;
  // On pace: the year so far scaled to the whole year (only once a month has passed, so a few early bills do not shout).
  const pace = elapsed >= 30 ? r2(ytd * yearDays / elapsed) : ytd;
  const prevBooks = books <= prevFrom ? await revenue(db, c, prevFrom, prevTo) : 0;
  const prev = Math.max(prevBooks, Number(await setting(db, c, 'gst.aato_prev')) || 0);
  const peak = Math.max(prev, Number(await setting(db, c, 'gst.aato_peak')) || 0);
  const flag = async (k: string) => { const v = await setting(db, c, k); return v === true || v === 'true'; };
  const signals: Signal[] = [];
  const add = (s: Omit<Signal, 'rows'> & { rows?: Signal['rows'] }) => signals.push({ rows: [], ...s });
  const regs = (await db.query(`select gstin, state_code, reg_type, einvoice_on from gst_registration where company_id = $1 and valid_from <= $2 and (valid_to is null or valid_to >= $2)`, [c, on])).rows;
  const regular = regs.some((r: any) => r.reg_type !== 'composition');

  // 1. e-invoicing: once aggregate turnover of any year from 2017-18 crosses ₹5 crore, B2B invoices need an IRN.
  if (regular) {
    const einv = regs.filter((r: any) => r.reg_type !== 'composition').every((r: any) => r.einvoice_on); const top = Math.max(peak, ytd);
    const lvl: Level = top > 5 * CR ? (einv ? 'ok' : 'error') : limitLevel(ytd, pace, 5 * CR);
    add({ code: 'einvoice_turnover', level: lvl, area: 'GST', law: 'Rule 48(4), Notification 10/2023-CT', now: top, limit: 5 * CR, unit: 'inr', go: top > 5 * CR && !einv ? 'GS01' : 'EI01',
      title: top > 5 * CR ? (einv ? 'e-invoicing applies and is on' : 'e-invoicing applies: turn it on') : 'e-invoicing limit ₹5 crore',
      detail: top > 5 * CR ? `Turnover ${inr(top)} crossed ₹5 crore${einv ? '' : '; B2B invoices without an IRN are not valid invoices. Switch on e-invoicing for each GSTIN on GS01'}.`
        : `This year so far ${inr(ytd)}${pace > ytd ? `, on pace for ${inr(pace)}` : ''}. From the year after turnover crosses ₹5 crore, B2B invoices need an IRN.` });
  }
  // 2. The 30-day IRP rule for turnover of ₹10 crore or more, and invoices close to the cut-off.
  if (regular) {
    const on30 = await flag('gst.einv_30day'); const top = Math.max(prev, ytd);
    const lvl: Level = prev >= 10 * CR && !on30 ? 'warn' : top >= 10 * CR ? 'ok' : limitLevel(ytd, pace, 10 * CR);
    add({ code: 'irp_30day_limit', level: lvl === 'error' ? 'warn' : lvl, area: 'GST', law: 'GSTN advisory, from 1 April 2025', now: top, limit: 10 * CR, unit: 'inr', go: null,
      title: prev >= 10 * CR ? (on30 ? '30-day IRP rule applies and is on' : '30-day IRP rule applies: turn it on') : '30-day IRP rule from ₹10 crore',
      detail: prev >= 10 * CR ? 'The IRP refuses invoices and notes more than 30 days old.' : `Last year ${inr(prev)}; this year so far ${inr(ytd)}. At ₹10 crore the IRP refuses invoices more than 30 days old.` });
    if (regs.some((r: any) => r.einvoice_on)) {
      const late = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.doc->'party'->>'name' party from voucher v join voucher_type vt on vt.id = v.voucher_type_id
        where v.company_id = $1 and v.status = 'posted' and v.date between $2::date - 45 and $2::date and ${ELIGIBLE}
          and not exists (select 1 from einvoice e where e.voucher_id = v.id and e.status = 'active') order by v.date`, [c, on])).rows
        .map((v: any) => ({ ...v, age: days(v.date, on) })).filter((v: any) => v.age >= 20);
      const past = late.filter((v: any) => v.age > 30);
      add({ code: 'irn_pending', level: !late.length ? 'ok' : past.length && on30 ? 'error' : 'warn', area: 'GST', law: 'Rule 48(4)', now: late.length, limit: null, unit: 'count', go: 'EI01',
        title: late.length ? `${late.length} invoice${late.length > 1 ? 's' : ''} without IRN for 20 days or more` : 'Every invoice has its IRN',
        detail: late.length ? (on30 ? `Report them now: after 30 days the IRP refuses them${past.length ? `; ${past.length} already past 30 days` : ''}.` : 'Generate the IRN before the invoice goes to the buyer.') : 'No B2B invoice is waiting for an IRN.',
        rows: late.slice(0, 20).map((v: any) => ({ name: `${v.number} · ${v.party || ''}`, note: `${dmy(v.date)}, ${v.age} days`, value: v.age, id: v.id })) });
    }
  }
  // 3. TDS on purchase of goods: buyers whose turnover last year was above ₹10 crore.
  {
    const on194 = await flag('tds.goods_purchase');
    const lvl: Level = prev > 10 * CR ? (on194 ? 'ok' : 'error') : on194 ? 'ok' : limitLevel(ytd, pace, 10 * CR) === 'ok' ? 'ok' : 'warn';
    add({ code: 'tds_goods', level: lvl, area: 'TDS', law: 'Income-tax Act 2025 s.393 (old 194Q)', now: Math.max(prev, ytd), limit: 10 * CR, unit: 'inr', go: null,
      title: prev > 10 * CR ? (on194 ? 'TDS on goods purchases applies and is on' : 'TDS on goods purchases applies: turn it on') : 'TDS on goods from ₹10 crore',
      detail: prev > 10 * CR ? 'Last year\'s turnover was above ₹10 crore: deduct 0.1% on purchases above ₹50 lakh a year from a seller.'
        : `Last year ${inr(prev)}; this year so far ${inr(ytd)}${pace > ytd ? `, on pace for ${inr(pace)}` : ''}. If this year ends above ₹10 crore, TDS on goods applies from next year.` });
  }
  // 4. Tax audit: ₹1 crore, or ₹10 crore when cash receipts and payments are each within 5%.
  {
    const share = await cashShare(db, c, fy.f, upto); const lim = share <= 0.05 ? 10 * CR : 1 * CR; const audit = await flag('it.tax_audit');
    const lvl = limitLevel(ytd, pace, lim);
    add({ code: 'tax_audit', level: lvl === 'error' && audit ? 'ok' : lvl, area: 'Income tax', law: 'Income-tax Act 2025 s.63 (old 44AB)', now: ytd, limit: lim, unit: 'inr', go: null,
      title: lvl === 'error' ? (audit ? 'Tax audit applies and is set' : 'Tax audit applies this year') : `Tax audit limit ${inr(lim)}`,
      detail: `Turnover this year ${inr(ytd)}${pace > ytd ? `, on pace for ${inr(pace)}` : ''}. Cash is ${Math.round(share * 100)}% of money in and out, so the limit is ${inr(lim)}${share <= 0.05 ? ' (cash within 5%)' : ''}.`
        + (lvl === 'error' && !audit ? ' Turn on "Tax audit applies" in Settings so the calendar shows 30 September and 31 October.' : '') });
  }
  // 5. Composition ceiling.
  for (const r of regs.filter((x: any) => x.reg_type === 'composition')) {
    const cat = String(await setting(db, c, 'gst.composition_category') || 'trader').replace(/"/g, '');
    const lim = cat === 'services' ? 50 * LAKH : SMALL_STATES.has(r.state_code) ? 75 * LAKH : 150 * LAKH; const top = Math.max(prev, ytd);
    add({ code: 'composition_limit', level: limitLevel(top, pace, lim), area: 'GST', law: cat === 'services' ? 'Notification 2/2019-CT(Rate)' : 'Section 10, Notification 14/2019-CT', now: top, limit: lim, unit: 'inr', go: 'CMP1',
      title: top > lim ? `Composition limit crossed (${r.gstin})` : `Composition limit ${inr(lim)}`,
      detail: top > lim ? 'Turnover crossed the limit: file CMP-04 within 7 days and move to regular GST, charging tax from that day.' : `Turnover this year ${inr(ytd)}${pace > ytd ? `, on pace for ${inr(pace)}` : ''}.` });
  }
  // 6. TDS limits per party: the next bill may cross the yearly limit, so tax is due on the earlier bills too.
  {
    const lim = await partyLimits(db, c, { on }).catch(() => ({ rows: [] as any[] }));
    const near = lim.rows.filter((r: any) => r.kind === 'tds' && r.limit && !r.crossed && r.paid >= r.limit * NEAR);
    add({ code: 'tds_party_limit', level: near.length ? 'warn' : 'ok', area: 'TDS', law: 'Income-tax Act 2025 s.393', now: near.length, limit: null, unit: 'count', go: 'TD01',
      title: near.length ? `${near.length} supplier${near.length > 1 ? 's' : ''} close to the TDS limit for the year` : 'No supplier close to a TDS limit',
      detail: near.length ? 'Once the yearly limit is crossed, TDS is due on the whole year, earlier bills included: keep money back on the next payment.' : 'Suppliers with a TDS nature are all well below their yearly limits or already deducted.',
      rows: near.map((r: any) => ({ name: `${r.party} · ${r.section} ${r.name}`, note: `${inr(r.paid)} of ${inr(r.limit)}; ${inr(r.left)} left`, value: r.paid, id: r.party_id })) });
  }
  // 7. Micro and small suppliers: bills reaching 45 days (or the agreed days) within a week.
  {
    const pay = await outstanding(db, c, { side: 'payable', basis: 'due', to: on });
    const rows: Signal['rows'] = []; let over = 0;
    for (const p of pay.parties as any[]) if (p.msmeLimit != null) for (const it of p.items) {
      const age = days(it.date, on); if (age > p.msmeLimit) over += it.amount;
      else if (age >= p.msmeLimit - 7) rows.push({ name: `${p.name} · ${it.bill || 'bill'}`, note: `${inr(it.amount)}; day ${p.msmeLimit} on ${dmy(new Date(Date.parse(it.date + 'T00:00:00Z') + p.msmeLimit * 864e5).toISOString().slice(0, 10))}`, value: it.amount, id: p.id });
    }
    add({ code: 'msme_due', level: over ? 'error' : rows.length ? 'warn' : 'ok', area: 'Payables', law: 'MSMED Act s.15-16; income-tax 45-day rule (old s.43B(h))', now: rows.length, limit: null, unit: 'count', go: 'AP01',
      title: rows.length ? `${rows.length} MSME bill${rows.length > 1 ? 's' : ''} reach the payment limit within 7 days` : over ? 'MSME bills already past the limit' : 'No MSME bill near the payment limit',
      detail: (rows.length ? 'Pay them before the limit: after it, interest at three times the bank rate is due and the expense is not allowed until paid.' : 'Micro and small suppliers are being paid in time.')
        + (over ? ` ${inr(over)} is already past the limit.` : ''), rows });
  }
  // 8. e-way bills expiring within 24 hours (they can be extended from 8 hours before to 8 hours after expiry).
  {
    const ewb = (await db.query(`select w.ewb_no, w.vehicle_no, w.valid_until, coalesce(v.number, d.number) doc from ewaybill w left join voucher v on v.id = w.voucher_id left join trade_doc d on d.id = w.trade_doc_id
      where w.company_id = $1 and w.status = 'active' and w.valid_until between now() - interval '8 hours' and now() + interval '24 hours' order by w.valid_until`, [c])).rows;
    add({ code: 'eway_expiry', level: ewb.length ? 'warn' : 'ok', area: 'GST', law: 'Rule 138(10)', now: ewb.length, limit: null, unit: 'count', go: 'EW01',
      title: ewb.length ? `${ewb.length} e-way bill${ewb.length > 1 ? 's' : ''} expire within 24 hours` : 'No e-way bill about to expire',
      detail: ewb.length ? 'If the goods have not reached, extend the e-way bill (from 8 hours before to 8 hours after expiry).' : 'Active e-way bills have more than a day left.',
      rows: ewb.map((w: any) => ({ name: `${w.ewb_no} · ${w.doc || ''}`, note: `${w.vehicle_no || 'no vehicle'}; valid until ${new Date(w.valid_until).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` })) });
  }
  const order = { error: 0, warn: 1, ok: 2 };
  signals.sort((a, b) => order[a.level] - order[b.level]);
  const counts = { error: 0, warn: 0, ok: 0 } as Record<Level, number>; for (const s of signals) counts[s.level]++;
  return { on, fy: { from: fy.f, to: fy.t, label: fy.label }, turnover: { ytd, pace, prev, peak }, signals, counts };
}

export function registerRadar(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/radar', h(async (req) => radar(db, companyOf(req), req.query || {})));
}
