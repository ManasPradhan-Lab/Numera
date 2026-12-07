// PLT-32 Approvals, more: what an entry holds (so it can be decided from the phone without opening the books), who decides
// for an approver who is away (delegation for a date range), and escalation of entries left waiting longer than the
// company's limit (the owner is told on the phone; the entry is marked Escalated).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, audit, str } from './common.ts';
import { DOC_TYPES } from './approvals.ts';
import { pushTo } from './phone.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Marks entries waiting longer than the limit as escalated and tells the owners (once per entry). */
export async function escalate(db: pg.Pool, only?: string) {
  const rows = (await db.query(`select q.id, q.company_id, q.number, q.doc_type, q.amount::float amount, u.name by_name,
        floor(extract(epoch from now() - q.requested_at) / 3600)::int hours
      from approval_request q left join app_user u on u.id = q.requested_by
      left join company_setting s on s.company_id = q.company_id and s.key = 'appr.escalate_hours'
      join setting_default d on d.key = 'appr.escalate_hours'
    where q.status = 'pending' and q.escalated_at is null and ($1::uuid is null or q.company_id = $1)
      and (coalesce(s.value, d.value) #>> '{}')::numeric > 0 and q.requested_at < now() - make_interval(hours => (coalesce(s.value, d.value) #>> '{}')::int)`, [only ?? null])).rows;
  for (const q of rows) {
    await db.query('update approval_request set escalated_at = now() where id = $1', [q.id]);
    await db.query(`insert into audit_log (company_id, entity, entity_id, action, after) values ($1,'approval_request',$2,'update',$3)`, [q.company_id, q.id, JSON.stringify({ escalated: true, hours: q.hours })]);
    const owners = (await db.query(`select uc.user_id from user_company uc join role r on r.id = uc.role_id where uc.company_id = $1 and r.code = 'owner'`, [q.company_id])).rows.map((r: any) => r.user_id);
    await pushTo(db, owners, q.company_id, { title: 'Approval waiting too long', body: `${q.number}: ${DOC_TYPES[q.doc_type] || q.doc_type} of ₹${q.amount.toLocaleString('en-IN')} by ${q.by_name || 'someone'}, waiting ${q.hours} h`, url: '/#/m/approve', tag: 'appr-' + q.id }).catch(() => {});
  }
  return rows.map((r: any) => ({ id: r.id, number: r.number, hours: r.hours }));
}

export function registerApprovalsMore(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  /** One request with what it holds: lines, narration, bills attached, the history of decisions. */
  app.get('/api/approvals/:id', h(async (req) => {
    const c = companyOf(req);
    // through the lists, so a person sees only what their role may: staff only what they can decide
    const get = async (url: string) => { const r = await app.inject({ method: 'GET', url, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } }); return r.statusCode === 200 ? JSON.parse(r.body || '[]') as any[] : []; };
    const q = (await get('/api/approvals/mine')).find(x => x.id === req.params.id) ?? (req.user.role === 'employee' ? null : (await get('/api/approvals')).find(x => x.id === req.params.id));
    if (!q) throw new Bad('No such request', 404);
    let lines: any[] = [], narration: string | null = null, files: any[] = [];
    if (q.doc_table === 'voucher') {
      const v = (await db.query(`select narration, ref_no from voucher where id = $1 and company_id = $2`, [q.doc_id, c])).rows[0]; narration = v?.narration ?? null;
      lines = (await db.query(`select l.name what, vl.dr::float dr, vl.cr::float cr from voucher_line vl join ledger l on l.id = vl.ledger_id where vl.voucher_id = $1 order by vl.line_no`, [q.doc_id])).rows
        .map((x: any) => ({ what: x.what, amount: x.dr || x.cr, side: x.dr ? 'Dr' : 'Cr' }));
    } else if (q.doc_table === 'trade_doc') {
      const d = (await db.query(`select narration from trade_doc where id = $1 and company_id = $2`, [q.doc_id, c]).catch(() => ({ rows: [] as any[] }))).rows[0]; narration = d?.narration ?? null;
      lines = (await db.query(`select i.name what, l.qty::float qty, l.rate::float rate, (l.taxable + l.tax)::float amount from trade_doc_line l join item i on i.id = l.item_id where l.doc_id = $1 order by l.line_no`, [q.doc_id]).catch(() => ({ rows: [] as any[] }))).rows;
    } else {
      const x = (await db.query(`select title from expense_claim where id = $1 and company_id = $2`, [q.doc_id, c])).rows[0]; narration = x?.title ?? null;
      lines = (await db.query(`select to_char(l.date,'YYYY-MM-DD') date, g.name what, l.amount::float amount, l.note from expense_claim_line l join ledger g on g.id = l.ledger_id where l.claim_id = $1 order by l.line_no`, [q.doc_id])).rows;
      files = (await db.query(`select id, line_no, name, mime from expense_receipt where claim_id = $1 order by created_at`, [q.doc_id])).rows.map((f: any) => ({ ...f, url: `/api/claims/${q.doc_id}/receipts/${f.id}` }));
    }
    return { ...q, narration, lines, files, total: r2(lines.reduce((a, l) => a + (l.side === 'Cr' ? 0 : Number(l.amount) || 0), 0)) };
  }));

  // Delegation: an approver away (leave, travel) names who decides for them between two dates. Anyone may delegate their
  // own approvals; the owner may set it for anyone.
  app.get('/api/approval-delegates', h(async (req) => (await db.query(`select d.id, d.from_user, f.name from_name, d.to_user, t.name to_name, to_char(d.from_date,'YYYY-MM-DD') from_date, to_char(d.to_date,'YYYY-MM-DD') to_date, d.note,
      (now() at time zone 'Asia/Kolkata')::date between d.from_date and d.to_date active
    from approval_delegate d join app_user f on f.id = d.from_user join app_user t on t.id = d.to_user where d.company_id = $1 and d.to_date >= (now() at time zone 'Asia/Kolkata')::date - 30 order by d.from_date desc`, [companyOf(req)])).rows));
  app.post('/api/approval-delegates', h(async (req) => {
    const c = companyOf(req); const b: any = req.body || {};
    const from = b.from_user || req.user.id; if (from !== req.user.id && req.user.role !== 'owner') throw new Bad('Only the owner can delegate for someone else', 403);
    if (!b.to_user || b.to_user === from) throw new Bad('Choose who decides meanwhile (someone else)');
    const ok = (await db.query(`select count(*)::int n from user_company where company_id = $1 and user_id in ($2, $3)`, [c, from, b.to_user])).rows[0].n === 2; if (!ok) throw new Bad('Choose users of this company');
    if (!isDate(b.from_date) || !isDate(b.to_date)) throw new Bad('Give the dates'); if (b.to_date < b.from_date) throw new Bad('The last date is before the first');
    if ((await db.query(`select 1 from approval_delegate where company_id = $1 and from_user = $2 and daterange(from_date, to_date, '[]') && daterange($3::date, $4::date, '[]')`, [c, from, b.from_date, b.to_date])).rowCount) throw new Bad('These dates overlap another delegation of the same approver', 409);
    const r = (await db.query(`insert into approval_delegate (company_id, from_user, to_user, from_date, to_date, note, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, from, b.to_user, b.from_date, b.to_date, str(b.note, 200) || null, req.user.id])).rows[0];
    await audit(db, req, 'approval_delegate', r.id, 'insert', null, { from_user: from, to_user: b.to_user, from_date: b.from_date, to_date: b.to_date });
    return { id: r.id };
  }));
  app.delete('/api/approval-delegates/:id', h(async (req) => {
    const c = companyOf(req); const d = (await db.query('select * from approval_delegate where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!d) throw new Bad('No such delegation', 404);
    if (d.from_user !== req.user.id && req.user.role !== 'owner') throw new Bad('Only the approver or the owner can end it', 403);
    await db.query('delete from approval_delegate where id = $1', [d.id]); await audit(db, req, 'approval_delegate', d.id, 'delete', { to_user: d.to_user }, null); return { ok: true };
  }));
  app.get('/api/approval-users', h(async (req) => (await db.query(`select u.id, u.name, r.code role from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id where uc.company_id = $1 order by u.name`, [companyOf(req)])).rows));

  /** Escalate now (the scheduler does it every hour); owner or accountant. */
  app.post('/api/approvals/escalate', h(async (req) => { if (!['owner', 'accountant'].includes(req.user.role)) throw new Bad('Only the owner or accountant', 403); return { escalated: await escalate(db, companyOf(req)) }; }));

  if (opts.scheduler) { const tick = () => escalate(db).catch(e => app.log.error(e)); setTimeout(tick, 15000).unref(); setInterval(tick, 3600_000).unref(); }
}
