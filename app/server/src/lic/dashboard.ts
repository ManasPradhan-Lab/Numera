// LIC-02 reminders and alerts, LIC-08 dashboard and reports. Owners are reminded by e-mail (the company's own mail server)
// at the chosen days before expiry and the type's lead days; after expiry the back-up owner and the escalation person are
// added, every 30 days. Without a mail server the reminder is logged so the dashboard still shows it.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, todayIst } from '../routes/common.ts';
import { books, edit, type Db } from './common.ts';
import { licenceList } from './licences.ts';
import { returnsDue } from './returns.ts';
import { CATEGORIES } from './types.ts';
import { addDays, isDate, isOk, reminderStep, score, STATE_NAMES, r2 } from './core.ts';

export function registerLicDashboard(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  const B = books(app, db);
  const dashboard = async (c: string) => {
    const on = todayIst(); const ls = await licenceList(db, c);
    const states: Record<string, number> = {}; for (const l of ls) states[l.state] = (states[l.state] ?? 0) + 1;
    const rets = await returnsDue(db, c, addDays(on, -365), on);
    const sites = new Map<string, { site: string; licences: number; ok: number; expired: number; states: any[]; rets: any[] }>();
    for (const l of ls) { const k = l.site || l.branch || 'No site'; const s = sites.get(k) ?? { site: k, licences: 0, ok: 0, expired: 0, states: [] as any[], rets: [] as any[] }; s.licences++; if (isOk(l.state)) s.ok++; if (l.state === 'expired') s.expired++; s.states.push(l.state); sites.set(k, s); }
    for (const r of rets) { const k = r.site || 'No site'; const s = sites.get(k); if (s) s.rets.push(r.status === 'done' ? 'on_time' : r.status === 'done_late' ? 'late' : 'missed'); }
    const byCat: Record<string, number> = {}; for (const l of ls) byCat[CATEGORIES[l.category] ?? 'Other'] = (byCat[CATEGORIES[l.category] ?? 'Other'] ?? 0) + 1;
    const byAuth: Record<string, number> = {}; for (const l of ls) { const a = l.authority || 'Not given'; byAuth[a] = (byAuth[a] ?? 0) + 1; }
    const win = (d: number) => ls.filter(l => l.days != null && l.days >= 0 && l.days <= d && !['applied', 'deemed'].includes(l.state)).length;
    const open = (await db.query(`select count(*) filter (where status = 'open')::int open, count(*) filter (where status = 'applied')::int applied from lic_renewal where company_id = $1`, [c])).rows[0];
    const ins = (await db.query(`select count(*) filter (where status = 'open')::int open, count(*) filter (where status = 'open' and reply_due < $2)::int overdue from lic_inspection where company_id = $1`, [c, on])).rows[0];
    const fy = on.slice(5) >= '04-01' ? +on.slice(0, 4) : +on.slice(0, 4) - 1;
    const fees = (await db.query(`select coalesce(sum(r.fee + r.late_fee) filter (where r.paid_on >= $2),0)::float this_year, coalesce(sum(r.late_fee) filter (where r.paid_on >= $2),0)::float late_this_year,
        coalesce(sum(r.fee + r.late_fee) filter (where r.paid_on >= $3 and r.paid_on < $2),0)::float last_year from lic_renewal r where r.company_id = $1 and r.status <> 'cancelled'`, [c, `${fy}-04-01`, `${fy - 1}-04-01`])).rows[0];
    const pen = (await db.query(`select coalesce(sum(penalty) filter (where date >= $2),0)::float this_year from lic_inspection where company_id = $1`, [c, `${fy}-04-01`])).rows[0];
    return { on, total: ls.length, states, state_names: STATE_NAMES, expiring: { d30: win(30), d60: win(60), d90: win(90) },
      attention: ls.filter(l => ['expired', 'expiring', 'renew_now', 'deemed', 'pending'].includes(l.state)).slice(0, 30),
      returns: { overdue: rets.filter(r => r.status === 'overdue').length, next: (await returnsDue(db, c, on, addDays(on, 60))).filter(r => !r.done_on).slice(0, 10) },
      sites: [...sites.values()].map(s => ({ site: s.site, licences: s.licences, ok: s.ok, expired: s.expired, score: score(s.states, s.rets) })).sort((a, b) => (a.score ?? 101) - (b.score ?? 101)),
      by_category: byCat, by_authority: Object.entries(byAuth).sort((a, b) => b[1] - a[1]).slice(0, 10), renewals: open, inspections: ins, fees: { ...fees, penalties_this_year: pen.this_year, fy: `${fy}-${String(fy + 1).slice(2)}` } };
  };
  app.get('/api/lic/dashboard', h(async (req) => dashboard(companyOf(req))));

  /** Fees, late fees and penalties paid between two dates, by licence. */
  app.get('/api/lic/fees', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const on = todayIst(); const fy = on.slice(5) >= '04-01' ? +on.slice(0, 4) : +on.slice(0, 4) - 1;
    const from = isDate(q.from) ? q.from : `${fy}-04-01`, to = isDate(q.to) ? q.to : on; if (to < from) throw new Bad('The end date is before the start');
    const rows = (await db.query(`select 'renewal' src, r.id, r.number, l.title, l.site, l.type_code, to_char(r.paid_on,'YYYY-MM-DD') date, r.fee::float fee, r.late_fee::float late_fee, 0::float penalty, r.prepaid, v.number voucher, v.status voucher_status
        from lic_renewal r join lic_licence l on l.id = r.licence_id left join voucher v on v.id = r.voucher_id where r.company_id = $1 and r.status <> 'cancelled' and r.paid_on between $2 and $3 and (r.fee + r.late_fee) > 0
      union all select 'inspection', i.id, i.number, coalesce(l.title, i.subject), l.site, l.type_code, to_char(coalesce(v.date, i.date),'YYYY-MM-DD'), 0, 0, i.penalty::float, false, v.number, v.status
        from lic_inspection i left join lic_licence l on l.id = i.licence_id left join voucher v on v.id = i.voucher_id where i.company_id = $1 and i.penalty > 0 and coalesce(v.date, i.date) between $2 and $3
      order by 7, 4`, [c, from, to])).rows;
    const t = rows.reduce((s: any, x: any) => ({ fee: r2(s.fee + x.fee), late_fee: r2(s.late_fee + x.late_fee), penalty: r2(s.penalty + x.penalty) }), { fee: 0, late_fee: 0, penalty: 0 });
    const bySite: Record<string, number> = {}; for (const x of rows) bySite[x.site || 'No site'] = r2((bySite[x.site || 'No site'] ?? 0) + x.fee + x.late_fee + x.penalty);
    return { from, to, rows, totals: t, by_site: bySite, not_posted: rows.filter((x: any) => !x.voucher || x.voucher_status === 'cancelled').length }; }));

  app.get('/api/lic/alerts', h(async (req) => { const c = companyOf(req); const d = await dashboard(c); const out: any[] = [];
    const add = (code: string, level: string, n: number, title: string, detail: string, go: string) => { if (n > 0) out.push({ code, level, title, detail, count: n, go }); };
    const ex = d.attention.filter(l => l.state === 'expired'), soon = d.attention.filter(l => l.state === 'expiring'), now = d.attention.filter(l => l.state === 'renew_now' && !l.renewal_id);
    add('lic_expired', 'error', ex.length, `${ex.length} licence${ex.length > 1 ? 's' : ''} expired`, ex.slice(0, 3).map(l => l.title).join(', ') + '. Working without them can mean penalties or closure', 'LIR1');
    add('lic_expiring', 'warn', soon.length, `${soon.length} licence${soon.length > 1 ? 's' : ''} expire within 30 days`, soon.slice(0, 3).map(l => `${l.title} ${l.valid_to.split('-').reverse().join('-')}`).join(', '), 'LRN1');
    add('lic_renew_now', 'info', now.length, `${now.length} licence${now.length > 1 ? 's' : ''} to start renewing`, now.slice(0, 3).map(l => l.title).join(', '), 'LRN1');
    add('lic_returns_overdue', 'warn', d.returns.overdue, `${d.returns.overdue} licence return${d.returns.overdue > 1 ? 's' : ''} or condition${d.returns.overdue > 1 ? 's' : ''} overdue`, 'See Conditions and Returns', 'LIO1');
    add('lic_reply_overdue', 'error', d.inspections.overdue, `${d.inspections.overdue} reply${d.inspections.overdue > 1 ? 'ies' : ''} to authorities overdue`, 'See Inspections and Notices', 'LIS1');
    return out; }));

  // ---------- reminders ----------
  const run = async (c: string, user: string | null) => {
    const s = (await db.query(`select auto_remind, steps, escalate_to from lic_setting where company_id = $1`, [c])).rows[0] ?? { auto_remind: true, steps: [60, 30, 15, 7, 0], escalate_to: null };
    const esc = s.escalate_to ? (await db.query(`select email from app_user where id = $1`, [s.escalate_to])).rows[0]?.email : null;
    const co = (await db.query(`select name from company where id = $1`, [c])).rows[0]?.name ?? '';
    const done: any[] = [];
    for (const l of await licenceList(db, c)) {
      if (!l.valid_to || ['applied', 'deemed', 'closed', 'pending'].includes(l.state)) continue;
      const step = reminderStep(l.days, s.steps, l.lead_days); if (step == null) continue;
      if ((await db.query(`select 1 from lic_reminder where licence_id = $1 and valid_to = $2 and step = $3`, [l.id, l.valid_to, step])).rowCount) continue;
      const to = [l.owner_email, ...(step < 0 ? [l.backup_email, esc] : [])].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i) as string[];
      const subject = step < 0 ? `EXPIRED: ${l.title} (${co})` : `Renew ${l.title} by ${l.valid_to.split('-').reverse().join('-')} (${co})`;
      const body = `${l.type_name}${l.number ? ' no. ' + l.number : ''}${l.site ? ', ' + l.site : ''}\nAuthority: ${l.authority || '-'}\nValid to: ${l.valid_to.split('-').reverse().join('-')} (${l.days! < 0 ? -l.days! + ' days ago' : l.days + ' days left'})\n` +
        (l.renewal_id ? `Renewal ${l.renewal_no} is open but not yet applied.\n` : 'No renewal started yet: open Compliance > Licences and Renewals > Renewals.\n') + '\nNumera';
      let channel = 'logged', error: string | null = null;
      for (const t of to) { const r = await B.sendMail(c, { to: t, subject, body }); if (r) { channel = 'email'; if (!r.ok) error = r.error ?? 'Could not send'; } }
      if (!to.length) error = 'No owner with an e-mail address';
      await db.query(`insert into lic_reminder (company_id, licence_id, valid_to, step, channel, sent_to, error) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing`, [c, l.id, l.valid_to, step, channel, to.join(', ') || null, error]);
      done.push({ licence: l.title, step, channel, sent_to: to.join(', '), error });
    }
    return done;
  };
  app.post('/api/lic/reminders/run', h(async (req) => { edit(req); return { sent: await run(companyOf(req), req.user?.id ?? null) }; }));
  app.get('/api/lic/reminders', h(async (req) => (await db.query(`select r.step, r.channel, r.sent_to, r.error, to_char(r.valid_to,'YYYY-MM-DD') valid_to, l.title, to_char(r.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at
    from lic_reminder r join lic_licence l on l.id = r.licence_id where r.company_id = $1 order by r.at desc limit 200`, [companyOf(req)])).rows));
  if (opts.scheduler) {
    const tick = async () => { for (const { id } of (await db.query(`select distinct l.company_id id from lic_licence l left join lic_setting s on s.company_id = l.company_id where coalesce(s.auto_remind, true) and l.valid_to is not null`)).rows) {
      if (!(await B.moduleOn(id, 'licences'))) continue; await run(id, null).catch(e => app.log.error(e)); } };
    setTimeout(() => tick().catch(e => app.log.error(e)), 30000).unref(); setInterval(() => tick().catch(e => app.log.error(e)), 6 * 3600_000).unref();
  }
}
