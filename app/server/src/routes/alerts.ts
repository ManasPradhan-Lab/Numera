// PLT-17 Alerts: one list of what needs attention today, gathered from the other screens with the user's own access:
// filings overdue or due this week, TDS not paid, customers overdue, MSME suppliers past 45 days, promises broken,
// stock to reorder or expiring, post-dated cheques this week, recurring invoices that failed. A user can put one off for a day.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, str } from './common.ts';
import { today } from './compliance.ts';

type Alert = { code: string; level: 'error' | 'warn' | 'info'; area: string; title: string; detail: string; count: number; go: string };
const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
const plus = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

export function registerAlerts(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/alerts', h(async (req) => {
    const c = companyOf(req); const on = today();
    // Each source is read through its own route, so a user only sees what their role may see; a source that fails is skipped.
    const get = async (url: string) => { const r = await app.inject({ method: 'GET', url, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } }); return r.statusCode === 200 ? JSON.parse(r.body) : null; };
    const [cal, recv, pay, tds, tcs, reorder, expiry, pdc, rec, prom, radar] = await Promise.all([
      get(`/api/compliance/calendar?from=${plus(on, -90)}&to=${plus(on, 7)}`), get(`/api/reports/outstanding?side=receivable&basis=due`), get(`/api/reports/outstanding?side=payable&basis=due`),
      get('/api/tds/deposits?kind=tds'), get('/api/tds/deposits?kind=tcs'), get('/api/stock/reorder'), get('/api/stock/expiry?days=30'), get('/api/bank/pdc'), get('/api/recurring'), get(`/api/collections/promises?to=${on}`), get('/api/radar')]);
    const out: Alert[] = [];
    const add = (a: Alert) => { if (a.count > 0) out.push(a); };
    if (cal) {
      const od = cal.items.filter((x: any) => x.status === 'overdue'), soon = cal.items.filter((x: any) => x.status === 'due_soon');
      add({ code: 'filing_overdue', level: 'error', area: 'Compliance', title: `${od.length} filing${od.length > 1 ? 's' : ''} overdue`, detail: od.slice(0, 3).map((x: any) => `${x.title} due ${x.date.split('-').reverse().join('-')}`).join(', ') + (od.length > 3 ? '…' : ''), count: od.length, go: 'CAL1' });
      add({ code: 'filing_due', level: 'warn', area: 'Compliance', title: `${soon.length} due within 7 days`, detail: soon.slice(0, 3).map((x: any) => `${x.title} by ${x.date.split('-').reverse().join('-')}`).join(', ') + (soon.length > 3 ? '…' : ''), count: soon.length, go: 'CAL1' });
    }
    for (const [k, d] of [['TDS', tds], ['TCS', tcs]] as const) if (d) {
      const late = d.pending.filter((m: any) => m.overdue); const sum = late.reduce((s: number, m: any) => s + m.tax, 0);
      add({ code: k.toLowerCase() + '_unpaid', level: 'error', area: 'TDS', title: `${k} of ${late.length} month${late.length > 1 ? 's' : ''} not paid`, detail: `${inr(sum)} past the due date; interest runs every month`, count: late.length, go: 'TD01' });
    }
    if (recv) { const n = recv.parties.filter((p: any) => p.overdue > 0).length;
      add({ code: 'recv_overdue', level: 'warn', area: 'Receivables', title: `${inr(recv.totals.overdue)} overdue from customers`, detail: `${n} customer${n > 1 ? 's' : ''} past their due dates`, count: n, go: 'AR01' }); }
    if (pay) { const n = pay.parties.filter((p: any) => p.msmeOver > 0).length;
      add({ code: 'msme_45', level: 'error', area: 'Payables', title: `${inr(pay.totals.msmeOver)} due to micro and small suppliers beyond 45 days`, detail: `${n} supplier${n > 1 ? 's' : ''}: interest is payable and the expense is not allowed until paid (MSMED Act section 15)`, count: n, go: 'AP01' }); }
    if (prom) { const b = prom.filter((p: any) => p.state === 'broken');
      add({ code: 'promise_broken', level: 'warn', area: 'Receivables', title: `${b.length} payment promise${b.length > 1 ? 's' : ''} broken`, detail: b.slice(0, 3).map((p: any) => p.party).join(', '), count: b.length, go: 'CD01' }); }
    if (reorder) add({ code: 'reorder', level: 'warn', area: 'Stock', title: `${reorder.length} item${reorder.length > 1 ? 's' : ''} below reorder level`, detail: reorder.slice(0, 3).map((r: any) => r.name).join(', '), count: reorder.length, go: 'RO01' });
    if (expiry) {
      add({ code: 'expired', level: 'error', area: 'Stock', title: `${expiry.expired} batch${expiry.expired > 1 ? 'es' : ''} expired in stock`, detail: 'Take them out of saleable stock', count: expiry.expired, go: 'EX02' });
      const soon = expiry.rows.length - expiry.expired; add({ code: 'expiring', level: 'warn', area: 'Stock', title: `${soon} batch${soon > 1 ? 'es' : ''} expire within 30 days`, detail: `Stock value ${inr(expiry.value)}`, count: soon, go: 'EX02' });
    }
    if (pdc) { const wk = pdc.rows.filter((r: any) => r.days <= 7);
      add({ code: 'pdc_week', level: 'info', area: 'Banking', title: `${wk.length} post-dated cheque${wk.length > 1 ? 's' : ''} this week`, detail: `Issued ${inr(pdc.totals.dueWeekIssued)}, received ${inr(pdc.totals.dueWeekReceived)}`, count: wk.length, go: 'PD01' }); }
    if (rec) { const f = rec.filter((r: any) => r.status === 'active' && r.runs?.[0]?.error);
      add({ code: 'recurring_failed', level: 'warn', area: 'Sales', title: `${f.length} recurring invoice${f.length > 1 ? 's' : ''} could not be raised`, detail: f.slice(0, 2).map((r: any) => `${r.name}: ${r.runs[0].error}`).join('; '), count: f.length, go: 'RI01' }); }

    // AI-12: limits about to be crossed (MSME bills already past 45 days are the msme_45 alert above).
    if (radar) for (const g of radar.signals) if (g.level !== 'ok' && !(g.code === 'msme_due' && !g.rows.length))
      add({ code: 'radar_' + g.code, level: g.level, area: g.area, title: g.title, detail: g.detail, count: 1, go: 'RD01' });

    // CRM-01: lead follow-ups due today or missed.
    const fu = (await db.query(`select count(*) filter (where next_follow_up < $2)::int late, count(*) filter (where next_follow_up = $2)::int today from lead where company_id = $1 and stage not in ('won','lost') and next_follow_up <= $2`, [c, on])).rows[0];
    if (fu.late) add({ code: 'crm_followup_late', level: 'warn', area: 'Sales', title: `${fu.late} lead follow-up${fu.late > 1 ? 's' : ''} missed`, detail: 'Call or visit them, or set a new date', count: fu.late, go: 'LE01' });
    if (fu.today) add({ code: 'crm_followup_today', level: 'info', area: 'Sales', title: `${fu.today} lead follow-up${fu.today > 1 ? 's' : ''} today`, detail: 'See Leads', count: fu.today, go: 'LE01' });

    // PUR-21: MSME bills falling due within 7 days (past-due ones are msme_45 above).
    const ms = await get('/api/msme/tracker');
    if (ms) { const soon = ms.bills.filter((b: any) => b.status === 'soon');
      add({ code: 'msme_due_soon', level: 'warn', area: 'Payables', title: `${inr(ms.totals.soon)} due to micro and small suppliers within 7 days`, detail: soon.slice(0, 3).map((b: any) => `${b.supplier} ${b.bill} by ${b.due.split('-').reverse().join('-')}`).join(', ') + (soon.length > 3 ? '…' : '') + '. Pay in time to keep the expense allowed.', count: soon.length, go: 'MSM1' }); }
    // PLT-03: entries waiting for this user's approval.
    const ap = await get('/api/approvals/mine');
    if (ap?.length) add({ code: 'approvals_waiting', level: 'warn', area: 'Approvals', title: `${ap.length} entr${ap.length > 1 ? 'ies' : 'y'} waiting for your approval`, detail: ap.slice(0, 3).map((x: any) => x.number).join(', '), count: ap.length, go: 'AQ01' });

    // DSK-01: visitors still inside past the set hours.
    const os = await get('/api/visitors/overstay');
    if (os?.length) add({ code: 'visitor_overstay', level: 'warn', area: 'Gate', title: `${os.length} visitor${os.length > 1 ? 's' : ''} still inside after the usual hours`, detail: os.slice(0, 3).map((x: any) => `${x.name} (${x.pass_no})`).join(', '), count: os.length, go: 'VR01' });

    // SAL-13: payments customers reported on the portal, waiting to be checked.
    const pn = await get('/api/portal/notices?status=new');
    if (pn?.length) add({ code: 'portal_payments', level: 'info', area: 'Sales', title: `${pn.length} payment${pn.length > 1 ? 's' : ''} reported by customers on the portal`, detail: pn.slice(0, 3).map((x: any) => `${x.party} ₹${x.amount}`).join(', '), count: pn.length, go: 'PRT2' });

    // DOC-01/02: documents expired or inside their reminder window; documents waiting for this user's sign-off.
    const ds = await get('/api/documents/summary/all');
    if (ds) {
      add({ code: 'doc_expired', level: 'error', area: 'Documents', title: `${ds.expired} document${ds.expired > 1 ? 's' : ''} expired`, detail: ds.soon.filter((d: any) => d.days_left < 0).slice(0, 3).map((d: any) => d.title).join(', '), count: ds.expired, go: 'DOC1' });
      add({ code: 'doc_expiring', level: 'warn', area: 'Documents', title: `${ds.expiring} document${ds.expiring > 1 ? 's' : ''} to renew soon`, detail: ds.soon.filter((d: any) => d.days_left >= 0).slice(0, 3).map((d: any) => `${d.title} by ${d.expires_on.split('-').reverse().join('-')}`).join(', '), count: ds.expiring, go: 'DOC1' });
      add({ code: 'doc_signoff', level: 'warn', area: 'Documents', title: `${ds.my_turn} document${ds.my_turn > 1 ? 's' : ''} waiting for your sign-off`, detail: 'See Document Approvals', count: ds.my_turn, go: 'DOC2' });
    }

    // FLT-10: fleet documents expired or due, services overdue, vehicles reported unsafe, fuel fills to check, challans unpaid (skipped when Fleet is off).
    const fl = await get('/api/fleet/alerts');
    if (fl) for (const a of fl) add({ ...a, area: 'Fleet' });
    // PLM-08: change orders waiting for this user, past due or approved and not applied; new change requests (skipped when PLM is off).
    const plm = await get('/api/plm/alerts');
    if (plm) for (const a of plm) add({ ...a, area: 'PLM' });

    // ECM-09: channel SKUs not mapped, shipped orders not invoiced, payouts not in the books, late returns, sync errors (skipped when eCommerce is off).
    const ec = await get('/api/ecom/alerts');
    if (ec) for (const a of ec) add({ ...a, area: 'eCommerce' });
    // GEM-10: bids due within 3 days, CRAC and government payments overdue, EMDs to get back, bid documents expiring (skipped when Tenders is off).
    const gt = await get('/api/tenders/alerts');
    if (gt) for (const a of gt) add({ ...a, area: 'Tenders' });

    // LIC-02: licences expired or expiring, renewals to start, licence returns overdue, replies to authorities overdue (skipped when Licences is off).
    // BFU-07: bank balance against the books, statements with missing lines, stale feeds, low balance, large debits, AA consents (skipped when Bank Feeds is off).
    // TRD-06: TReDS dues to the platform, units waiting for acceptance, MSME 45 days, buyer mandate (skipped when TReDS is off).
    // LNS-07: subsidy conditions, guarantee fees, PMEGP lock-ins, queries (skipped when Loans and Subsidies is off).
    const lns = await get('/api/lns/alerts');
    if (lns) for (const a of lns) add({ ...a, area: 'Loans and Subsidies' });
    const trd = await get('/api/trd/alerts');
    if (trd) for (const a of trd) add({ ...a, area: 'TReDS' });
    const bfu = await get('/api/bfu/alerts');
    if (bfu) for (const a of bfu) add({ ...a, area: 'Banking' });
    const lic = await get('/api/lic/alerts');
    if (lic) for (const a of lic) add({ ...a, area: 'Licences' });

    const snoozed = new Map((await db.query(`select code, to_char(until,'YYYY-MM-DD') u from alert_snooze where user_id = $1 and company_id = $2 and until >= $3`, [req.user.id, c, on])).rows.map((x: any) => [x.code, x.u]));
    const order = { error: 0, warn: 1, info: 2 };
    const alerts = out.map(a => ({ ...a, snoozed_until: snoozed.get(a.code) || null })).sort((a, b) => order[a.level] - order[b.level]);
    return { on, alerts, count: alerts.filter(a => !a.snoozed_until && a.level !== 'info').length };
  }));
  app.post('/api/alerts/snooze', h(async (req) => {
    const c = companyOf(req); const code = str(req.body?.code, 40); if (!/^[a-z0-9_]+$/.test(code)) throw new Bad('Unknown alert');
    const days = Math.max(0, Math.min(30, Math.round(Number(req.body?.days ?? 1))));
    if (!days) { await db.query(`delete from alert_snooze where user_id = $1 and company_id = $2 and code = $3`, [req.user.id, c, code]); return { ok: true }; }
    const until = plus(today(), days - 1);
    await db.query(`insert into alert_snooze (user_id, company_id, code, until) values ($1,$2,$3,$4) on conflict (user_id, company_id, code) do update set until = excluded.until`, [req.user.id, c, code, until]);
    return { ok: true, until };
  }));
}
