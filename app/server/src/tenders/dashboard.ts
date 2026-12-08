// GEM-10 tender dashboard (GTD1), reports (GTR1) and the alerts added to the common Alerts list.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, todayIst } from '../routes/common.ts';
import { OPEN, r2 } from './core.ts';

export function registerTenderDashboard(app: FastifyInstance, db: pg.Pool) {
  const get = async (req: any, url: string) => { const r = await app.inject({ method: 'GET', url, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } }); return r.statusCode === 200 ? JSON.parse(r.body) : null; };
  const summary = async (req: any) => { const c = companyOf(req); const on = todayIst();
    const [st, due, fresh, docs, sec, pay] = await Promise.all([
      db.query(`select status, count(*)::int n, coalesce(sum(coalesce(quoted, value_est)),0)::float v from gt_tender where company_id = $1 group by status`, [c]),
      db.query(`select id, number, ref_no, title, buyer_org, status, to_char(due_at at time zone 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') due_at, (due_at at time zone 'Asia/Kolkata')::date - $2::date days_left,
          (select count(*)::int from gt_check k where k.tender_id = t.id and k.required and not k.done) checks_left
        from gt_tender t where company_id = $1 and status = any($3::text[]) and status not in ('submitted','tech_open','fin_open','ra') and due_at is not null and due_at < now() + interval '7 days' order by due_at`, [c, on, OPEN]),
      db.query(`select id, number, title, buyer_org, watch_score, watch_hits from gt_tender where company_id = $1 and status = 'new' and watch_score >= 50 order by watch_score desc, created_at desc limit 10`, [c]),
      db.query(`select id, title, kind, to_char(valid_to,'YYYY-MM-DD') valid_to, valid_to - $2::date days_left from gt_doc where company_id = $1 and valid_to is not null and valid_to < $2::date + 30 order by valid_to`, [c, on]),
      get(req, '/api/tenders/security'), get(req, '/api/tenders/payments')]);
    const by: Record<string, { n: number; v: number }> = {}; for (const r of st.rows) by[r.status] = { n: r.n, v: r.v };
    const won = by.won?.n ?? 0, lost = by.lost?.n ?? 0;
    return { on, by_status: by, open: OPEN.reduce((a, s) => a + (by[s]?.n ?? 0), 0), pipeline: r2(['submitted', 'tech_open', 'fin_open', 'ra'].reduce((a, s) => a + (by[s]?.v ?? 0), 0)),
      win_rate: won + lost ? Math.round(won / (won + lost) * 100) : null, due: due.rows, overdue_bids: due.rows.filter((x: any) => x.days_left < 0).length, fresh: fresh.rows, docs: docs.rows,
      emd: sec?.totals ?? null, emd_refund_due: (sec?.rows ?? []).filter((r: any) => r.refund_due), payments: pay?.totals ?? null, crac_late: (pay?.rows ?? []).filter((r: any) => r.stage === 'crac_overdue'), pay_late: (pay?.rows ?? []).filter((r: any) => r.stage === 'pay_overdue') };
  };
  app.get('/api/tenders/dashboard', h(async (req) => summary(req)));

  app.get('/api/tenders/reports', h(async (req) => { const c = companyOf(req);
    const q = (group: string) => db.query(`select ${group} k, count(*) filter (where status = 'won')::int won, count(*) filter (where status = 'lost')::int lost, count(*) filter (where status in ('submitted','tech_open','fin_open','ra'))::int open,
        coalesce(sum(quoted) filter (where status = 'won'),0)::float won_value, coalesce(sum(quoted) filter (where status in ('won','lost','submitted','tech_open','fin_open','ra')),0)::float bid_value
      from gt_tender where company_id = $1 and status not in ('new','evaluating','no_go','preparing') group by 1 order by 2 desc, 1`, [c]);
    const [dept, cat, band, src, loss, month] = await Promise.all([q(`coalesce(buyer_org,'(not given)')`), q(`coalesce(category,'(not given)')`),
      q(`case when coalesce(quoted, value_est, 0) < 500000 then '1. Under 5 lakh' when coalesce(quoted, value_est) < 2500000 then '2. 5 to 25 lakh' when coalesce(quoted, value_est) < 10000000 then '3. 25 lakh to 1 crore' else '4. Over 1 crore' end`),
      q(`source`), db.query(`select coalesce(loss_reason,'not given') k, count(*)::int n from gt_tender where company_id = $1 and status = 'lost' group by 1 order by 2 desc`, [c]),
      db.query(`select to_char(coalesce(result_on, updated_at::date),'YYYY-MM') m, count(*) filter (where status = 'won')::int won, count(*) filter (where status = 'lost')::int lost, coalesce(sum(quoted) filter (where status = 'won'),0)::float won_value
        from gt_tender where company_id = $1 and status in ('won','lost') group by 1 order by 1 desc limit 12`, [c])]);
    const rate = (rows: any[]) => rows.map(r => ({ ...r, win_rate: r.won + r.lost ? Math.round(r.won / (r.won + r.lost) * 100) : null }));
    return { by_buyer: rate(dept.rows), by_category: rate(cat.rows), by_band: rate(band.rows), by_source: rate(src.rows), loss: loss.rows, months: month.rows }; }));

  app.get('/api/tenders/alerts', h(async (req) => { const s = await summary(req); const out: any[] = []; const d = (x: string) => x.slice(0, 10).split('-').reverse().join('-');
    const soon = s.due.filter((x: any) => x.days_left >= 0 && x.days_left <= 3);
    out.push({ code: 'tender_due', level: 'warn', title: `${soon.length} tender${soon.length > 1 ? 's' : ''} to bid within 3 days`, detail: soon.slice(0, 3).map((x: any) => `${x.number} by ${d(x.due_at)}`).join(', '), count: soon.length, go: 'GTB1' });
    out.push({ code: 'tender_crac_late', level: 'error', title: `${s.crac_late.length} ${s.crac_late.length > 1 ? 'deliveries' : 'delivery'} without CRAC past the due date`, detail: s.crac_late.slice(0, 3).map((x: any) => `${x.invoice_no} (${x.buyer_org})`).join(', '), count: s.crac_late.length, go: 'GTC1' });
    out.push({ code: 'tender_pay_late', level: 'error', title: `${s.pay_late.length} government payment${s.pay_late.length > 1 ? 's' : ''} overdue after CRAC`, detail: s.pay_late.slice(0, 3).map((x: any) => `${x.invoice_no} ₹${Math.round(x.amount).toLocaleString('en-IN')}`).join(', '), count: s.pay_late.length, go: 'GTC1' });
    out.push({ code: 'tender_emd_refund', level: 'warn', title: `${s.emd_refund_due.length} EMD${s.emd_refund_due.length > 1 ? 's' : ''} to get back (bid lost or cancelled)`, detail: s.emd_refund_due.slice(0, 3).map((x: any) => `${x.tender_number} ₹${Math.round(x.amount).toLocaleString('en-IN')}`).join(', '), count: s.emd_refund_due.length, go: 'GTE1' });
    const exp = s.docs.filter((x: any) => x.days_left < 15);
    out.push({ code: 'tender_docs', level: 'warn', title: `${exp.length} bid document${exp.length > 1 ? 's' : ''} expiring within 15 days`, detail: exp.slice(0, 3).map((x: any) => `${x.title} ${d(x.valid_to)}`).join(', '), count: exp.length, go: 'GTL1' });
    out.push({ code: 'tender_new', level: 'info', title: `${s.fresh.length} new tender${s.fresh.length > 1 ? 's' : ''} match your watch-lists`, detail: s.fresh.slice(0, 3).map((x: any) => x.title.slice(0, 40)).join(', '), count: s.fresh.length, go: 'GTF1' });
    return out.filter(a => a.count > 0); }));
}
