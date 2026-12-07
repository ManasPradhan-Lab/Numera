// PUR-21 MSME 45-day tracker. Micro and small suppliers (registered on Udyam for manufacturing or services; traders are
// outside the rule) must be paid within the agreed days, at most 45 (15 when nothing is agreed): MSMED Act section 15.
// Until paid, the expense is not allowed for income tax (section 37 of the Income-tax Act 2025, earlier section 43B(h));
// it is allowed in the year it is paid. Interest at three times the RBI bank rate runs from the day after (section 16)
// and is never an allowed expense (section 23).
// - Tracker: every open bill with its due date and days left; reminders on the phone 7, 3 and 1 days before, and when late.
// - Disallowance for a year: bills of the year still unpaid on 31 March after their due date, and those due after
//   31 March that were not (or are not yet) paid by the due date; with the tax it costs.
// - MSME Form I (companies, half-yearly to MCA): amounts due beyond 45 days on 30 September / 31 March, with reasons.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, str, todayIst, audit } from './common.ts';
import { outstanding } from './outstanding.ts';
import { setting } from './settings.ts';
import { pushTo } from './phone.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const plus = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const dmy = (d: string) => d.split('-').reverse().join('-');
const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

/** Open bills of micro and small suppliers as on a date, each with its due date (by bill date and agreed days). */
export async function msmeBills(db: Db, c: string, asOn: string) {
  const o = await outstanding(db, c, { side: 'payable', basis: 'bill', to: asOn });
  const rows: any[] = [];
  for (const p of o.parties as any[]) {
    if (p.msmeLimit == null) continue;
    for (const it of p.items) {
      if (String(it.bill).startsWith('INT/')) continue;
      const due = plus(it.date, p.msmeLimit);
      rows.push({ ledger_id: p.id, supplier: p.name, msme: p.msme, udyam: p.udyam, limit: p.msmeLimit, bill: it.bill, date: it.date, due, amount: it.amount, left: days(asOn, due) });
    }
  }
  return rows.sort((a, b) => a.due.localeCompare(b.due) || a.supplier.localeCompare(b.supplier));
}

/** Reminders on the phone for bills reaching the reminder days or past due; each stage once per bill. */
export async function msmeRemind(db: pg.Pool, only?: string) {
  const cos = (await db.query(`select id from company where $1::uuid is null or id = $1`, [only ?? null])).rows;
  const sent: any[] = [];
  for (const { id: c } of cos) {
    if (!(await db.query(`select 1 from ledger where company_id = $1 and msme_type in ('micro','small') limit 1`, [c])).rowCount) continue;
    const at = String(await setting(db, c, 'msme.alert_days') ?? '7,3,1').split(',').map(x => parseInt(x)).filter(n => n > 0);
    const rows = await msmeBills(db, c, todayIst());
    const to = (await db.query(`select uc.user_id from user_company uc join role r on r.id = uc.role_id where uc.company_id = $1 and r.code in ('owner','accountant')`, [c])).rows.map((r: any) => r.user_id);
    for (const b of rows) {
      const stage = b.left < 0 ? 'over' : at.includes(b.left) ? 'd' + b.left : null; if (!stage) continue;
      const ins = await db.query(`insert into msme_reminder (company_id, ledger_id, bill, stage) values ($1,$2,$3,$4) on conflict do nothing`, [c, b.ledger_id, b.bill, stage]);
      if (!ins.rowCount) continue;
      sent.push({ company: c, supplier: b.supplier, bill: b.bill, stage });
      await pushTo(db, to, c, { title: stage === 'over' ? 'MSME bill past 45 days' : `MSME bill due in ${b.left} day${b.left === 1 ? '' : 's'}`,
        body: `${b.supplier} · ${b.bill} · ${inr(b.amount)} · due ${dmy(b.due)}. Pay by then to keep the expense allowed for tax.`, url: '/#/msme/MSM1', tag: `msme-${b.ledger_id}-${b.bill}` }).catch(() => {});
    }
  }
  return sent;
}

export function registerMsme(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  app.get('/api/msme/tracker', h(async (req) => {
    const c = companyOf(req); const asOn = isDate(req.query?.to) ? req.query.to : todayIst();
    const bills = await msmeBills(db, c, asOn);
    const bank = Number(await setting(db, c, 'acc.rbi_bank_rate')) || 0; const rate = 3 * bank;
    for (const b of bills) { const d = -b.left; b.status = b.left < 0 ? 'over' : b.left <= 7 ? 'soon' : 'ok'; b.interest = d > 0 && rate > 0 ? r2(b.amount * (Math.pow(1 + rate / 1200, d * 12 / 365) - 1)) : 0; }
    const sum = (f: (b: any) => boolean) => r2(bills.filter(f).reduce((a, b) => a + b.amount, 0));
    const sup = (await db.query(`with recursive g(id) as (select id from account_group where company_id = $1 and code = 'sc' union all select a.id from account_group a join g on a.parent_id = g.id)
      select l.id, l.name, l.msme_type, l.msme_activity, l.udyam_no, to_char(l.msme_checked_on,'YYYY-MM-DD') checked_on from ledger l where l.company_id = $1 and l.is_active and l.group_id in (select id from g) order by l.name`, [c])).rows;
    const checks = {
      unknown: sup.filter((s: any) => !s.msme_type && !s.checked_on).map((s: any) => ({ id: s.id, name: s.name })),
      noUdyam: sup.filter((s: any) => ['micro', 'small'].includes(s.msme_type) && s.msme_activity !== 'trading' && !s.udyam_no).map((s: any) => ({ id: s.id, name: s.name })),
      traders: sup.filter((s: any) => s.msme_activity === 'trading').map((s: any) => ({ id: s.id, name: s.name })),
    };
    return { asOn, rate, bills, totals: { open: sum(() => true), over: sum(b => b.left < 0), soon: sum(b => b.left >= 0 && b.left <= 7), interest: r2(bills.reduce((a, b) => a + b.interest, 0)) }, checks };
  }));

  /** The year's disallowance (section 37 of the Income-tax Act 2025, earlier 43B(h)) and the tax it costs at the given rate. */
  app.get('/api/msme/disallowance', h(async (req) => {
    const c = companyOf(req); const q: any = req.query || {};
    const fy = (await db.query(`select label, to_char(starts_on,'YYYY-MM-DD') f, to_char(ends_on,'YYYY-MM-DD') t from fiscal_year where company_id = $1 and ($2 = '' or label = $2) order by (current_date between starts_on and ends_on) desc, starts_on desc limit 1`, [c, str(q.fy, 12)])).rows[0];
    if (!fy) throw new Bad('No such financial year', 404);
    const today = todayIst(); const yearEnd = fy.t < today ? fy.t : today;
    const open = (await msmeBills(db, c, yearEnd)).filter(b => b.date >= fy.f && b.date <= fy.t);
    const cache = new Map<string, Map<string, number>>();
    const pendingOn = async (d: string) => { if (!cache.has(d)) cache.set(d, new Map((await msmeBills(db, c, d)).map(b => [b.ledger_id + '|' + b.bill, b.amount]))); return cache.get(d)!; };
    const rows: any[] = [];
    for (const b of open) {
      let status: string, amount: number;
      if (b.due <= yearEnd) { status = 'disallowed'; amount = b.amount; }                      // unpaid at year end (or today) and already late
      else if (b.due <= fy.t) { status = 'at_risk'; amount = b.amount; }                       // the year is still running: time to pay
      else {
        const check = b.due <= today ? b.due : today; const left = (await pendingOn(check)).get(b.ledger_id + '|' + b.bill) ?? 0;
        if (left <= 0.004) { status = 'paid_in_time'; amount = b.amount; }
        else if (b.due <= today) { status = 'disallowed'; amount = r2(left); }              // due after year end, not paid by then
        else { status = 'at_risk'; amount = r2(left); }                                       // still time to pay
      }
      rows.push({ ...b, status, amount_at_year_end: b.amount, amount });
    }
    const taxRate = Number(q.tax_rate) > 0 && Number(q.tax_rate) < 60 ? Number(q.tax_rate) : 25.17;
    const tot = (s: string) => r2(rows.filter(r => r.status === s).reduce((a, r) => a + r.amount, 0));
    const disallowed = tot('disallowed');
    return { fy: fy.label, from: fy.f, to: fy.t, rows, taxRate, totals: { disallowed, atRisk: tot('at_risk'), paidInTime: tot('paid_in_time'), tax: r2(disallowed * taxRate / 100) },
      note: 'Disallowed amounts are allowed in the year they are paid. Interest under section 16 of the MSMED Act is never allowed.' };
  }));

  /** MSME Form I (half-yearly, companies): amounts due to micro and small suppliers for more than 45 days on 30 Sept / 31 March. */
  app.get('/api/msme/form1', h(async (req) => {
    const c = companyOf(req); const q: any = req.query || {};
    const t = todayIst(); const y = Number(t.slice(0, 4));
    const ends = [`${y - 1}-09-30`, `${y}-03-31`, `${y}-09-30`].filter(d => d <= t); const period = isDate(q.period) && /-(09-30|03-31)$/.test(q.period) ? q.period : ends[ends.length - 1];
    const bills = (await msmeBills(db, c, period)).filter(b => days(b.date, period) > 45);
    const reasons = new Map((await db.query(`select ledger_id, reason from msme_form1_reason where company_id = $1 and period = $2`, [c, period])).rows.map((r: any) => [r.ledger_id, r.reason]));
    const by = new Map<string, any>();
    for (const b of bills) { const x = by.get(b.ledger_id) || { ledger_id: b.ledger_id, supplier: b.supplier, udyam: b.udyam, msme: b.msme, amount: 0, since: b.due, bills: 0, reason: reasons.get(b.ledger_id) || '' };
      x.amount = r2(x.amount + b.amount); x.bills++; if (b.due < x.since) x.since = b.due; by.set(b.ledger_id, x); }
    const company = (await db.query(`select constitution from company where id = $1`, [c])).rows[0];
    return { period, half: period.endsWith('09-30') ? 'April to September' : 'October to March', due: period.endsWith('09-30') ? `${period.slice(0, 4)}-10-31` : `${period.slice(0, 4)}-04-30`,
      applies: ['pvt_ltd', 'public_ltd', 'opc'].includes(company?.constitution), rows: [...by.values()].sort((a, b) => b.amount - a.amount) };
  }));
  app.put('/api/msme/form1/reason', h(async (req) => {
    const c = companyOf(req); const b: any = req.body || {};
    if (!['owner', 'accountant'].includes(req.user.role)) throw new Bad('Only the owner or accountant', 403);
    if (!isDate(b.period)) throw new Bad('Which half-year?'); const reason = str(b.reason, 300); if (!reason) throw new Bad('Give the reason for the delay');
    if (!(await db.query(`select 1 from ledger where id = $1 and company_id = $2`, [b.ledger_id, c])).rowCount) throw new Bad('Choose a supplier');
    await db.query(`insert into msme_form1_reason (company_id, period, ledger_id, reason) values ($1,$2,$3,$4) on conflict (company_id, period, ledger_id) do update set reason = $4, updated_at = now()`, [c, b.period, b.ledger_id, reason]);
    return { ok: true };
  }));

  /** Mark a supplier's Udyam details as checked today (on the Udyam portal), with what was found. */
  app.post('/api/msme/suppliers/:id/checked', h(async (req) => {
    const c = companyOf(req); const b: any = req.body || {};
    if (!['owner', 'accountant', 'purchase'].includes(req.user.role)) throw new Bad('Not allowed', 403);
    const t = b.msme_type === 'none' ? null : ['micro', 'small', 'medium'].includes(b.msme_type) ? b.msme_type : undefined; if (t === undefined) throw new Bad('Choose micro, small, medium or not MSME');
    const act = t && ['manufacturing', 'services', 'trading'].includes(b.msme_activity) ? b.msme_activity : null;
    const u = str(b.udyam_no, 19).toUpperCase() || null; if (u && !/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(u)) throw new Bad('Udyam number looks like UDYAM-MH-26-0012345');
    const old = (await db.query(`select msme_type, msme_activity, udyam_no from ledger where id = $1 and company_id = $2`, [req.params.id, c])).rows[0]; if (!old) throw new Bad('No such supplier', 404);
    await db.query(`update ledger set msme_type = $2, msme_activity = $3, udyam_no = $4, msme_checked_on = $5, updated_at = now() where id = $1`, [req.params.id, t, act, t ? u : null, todayIst()]);
    await audit(db, req, 'ledger', req.params.id, 'update', old, { msme_type: t, msme_activity: act, udyam_no: u, checked: true });
    return { ok: true };
  }));

  app.post('/api/msme/remind', h(async (req) => { if (!['owner', 'accountant'].includes(req.user.role)) throw new Bad('Only the owner or accountant', 403); return { sent: await msmeRemind(db, companyOf(req)) }; }));
  if (opts.scheduler) { const tick = () => msmeRemind(db).catch(e => app.log.error(e)); setTimeout(tick, 20000).unref(); setInterval(tick, 6 * 3600_000).unref(); }
}
