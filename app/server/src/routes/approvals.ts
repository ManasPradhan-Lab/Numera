// PLT-03 Approval workflows. A rule names a kind of document (purchase or sales order, purchase bill, payment, sales
// invoice with a discount), from what amount or discount it needs approval, who approves (a role or a person) and how
// many different approvers. A held voucher is saved as optional (outside the books) until approved; a held order waits
// with approval = 'pending' and cannot be received or billed. Nobody approves their own entry.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, audit } from './common.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
export const DOC_TYPES: Record<string, string> = { purchase_order: 'Purchase order', sales_order: 'Sales order', purchase: 'Purchase bill', payment: 'Payment', sales_discount: 'Sales invoice with discount' };
const ROLES = ['owner', 'accountant', 'sales', 'purchase', 'store'];

/** The rule a document falls under, if any: the one with the highest threshold it reaches. */
export async function approvalRule(db: Db, c: string, docType: string, amount: number, discountPct = 0) {
  return (await db.query(`select * from approval_rule where company_id = $1 and doc_type = $2 and is_active and $3 >= min_amount
      and ($2 <> 'sales_discount' or $4 >= coalesce(min_discount_pct, 0)) order by min_amount desc, coalesce(min_discount_pct, 0) desc limit 1`, [c, docType, amount, discountPct])).rows[0] ?? null;
}

export async function requestApproval(db: Db, req: any, c: string, x: { doc_type: string; doc_table: 'voucher' | 'trade_doc'; doc_id: string; number: string; amount: number; rule: any; reason: string }) {
  const r = (await db.query(`insert into approval_request (company_id, doc_type, doc_table, doc_id, number, amount, rule_id, levels, reason, requested_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
    [c, x.doc_type, x.doc_table, x.doc_id, x.number, r2(x.amount), x.rule.id, x.rule.levels, x.reason, req.user.id])).rows[0];
  await audit(db, req, 'approval_request', r.id, 'insert', null, { doc: x.number, amount: x.amount, reason: x.reason });
  return r.id as string;
}

const ruleText = (r: any) => `${DOC_TYPES[r.doc_type]}${r.doc_type === 'sales_discount' ? ` with discount of ${Number(r.min_discount_pct || 0)}% or more` : ''}${Number(r.min_amount) > 0 ? ` from ₹${Number(r.min_amount).toLocaleString('en-IN')}` : ''}`;

/** Can this user decide this request? The rule's role or person; the owner always; never the person who made it. */
async function canDecide(db: Db, req: any, q: any) {
  if (q.status !== 'pending') return false;
  if (q.requested_by === req.user.id) return false;
  if (q.steps.some((s: any) => s.user_id === req.user.id)) return false;
  if (req.user.role === 'owner') return true;
  const r = q.rule_id ? (await db.query('select approver_role, approver_user_id from approval_rule where id = $1', [q.rule_id])).rows[0] : null;
  if (!r) return false;
  return (r.approver_user_id && r.approver_user_id === req.user.id) || (!!r.approver_role && r.approver_role === req.user.role);
}

export function registerApprovals(app: FastifyInstance, db: pg.Pool) {
  const inject = async (req: any, url: string, payload: any) => {
    const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body;
  };
  const ownerOnly = (req: any) => { if (req.user?.role !== 'owner') throw new Bad('Only the owner can change approval rules', 403); };

  app.get('/api/approval-rules', h(async (req) => (await db.query(`select r.*, r.min_amount::float min_amount, r.min_discount_pct::float min_discount_pct, u.name approver_user
    from approval_rule r left join app_user u on u.id = r.approver_user_id where r.company_id = $1 order by r.doc_type, r.min_amount`, [companyOf(req)])).rows.map((r: any) => ({ ...r, text: ruleText(r) }))));
  const saveRule = async (req: any, id: string | null) => {
    ownerOnly(req); const c = companyOf(req); const b = req.body || {};
    if (!DOC_TYPES[b.doc_type]) throw new Bad('Choose what needs approval');
    const min = Number(b.min_amount || 0); if (!(min >= 0)) throw new Bad('Amount cannot be below nil');
    const disc = b.doc_type === 'sales_discount' ? Number(b.min_discount_pct) : null;
    if (b.doc_type === 'sales_discount' && !(disc! > 0 && disc! <= 100)) throw new Bad('Give the discount % from which approval is needed');
    let role = b.approver_role || null, user = b.approver_user_id || null;
    if (role && !ROLES.includes(role)) throw new Bad('Choose a role');
    if (user && !(await db.query('select 1 from user_company where user_id = $1 and company_id = $2', [user, c])).rowCount) throw new Bad('Choose a user of this company');
    if (!role && !user) role = 'owner';
    const levels = Math.round(Number(b.levels || 1)); if (!(levels >= 1 && levels <= 3)) throw new Bad('Approvers needed must be 1, 2 or 3');
    const vals = [c, b.doc_type, min, disc, role, user, levels, b.is_active !== false, String(b.notes || '').slice(0, 200) || null];
    const r = id ? (await db.query(`update approval_rule set doc_type=$2, min_amount=$3, min_discount_pct=$4, approver_role=$5, approver_user_id=$6, levels=$7, is_active=$8, notes=$9 where id=$10 and company_id=$1 returning id`, [...vals, id])).rows[0]
      : (await db.query(`insert into approval_rule (company_id, doc_type, min_amount, min_discount_pct, approver_role, approver_user_id, levels, is_active, notes) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, vals)).rows[0];
    if (!r) throw new Bad('No such rule', 404);
    await audit(db, req, 'approval_rule', r.id, id ? 'update' : 'insert', null, { doc_type: b.doc_type, min_amount: min, levels });
    return { id: r.id };
  };
  app.post('/api/approval-rules', h(async (req) => saveRule(req, null)));
  app.put('/api/approval-rules/:id', h(async (req) => saveRule(req, req.params.id)));
  app.delete('/api/approval-rules/:id', h(async (req) => {
    ownerOnly(req); const r = (await db.query('delete from approval_rule where id = $1 and company_id = $2 returning id', [req.params.id, companyOf(req)])).rows[0];
    if (!r) throw new Bad('No such rule', 404); await audit(db, req, 'approval_rule', r.id, 'delete', null, null); return { ok: true };
  }));

  /** Requests, newest first; pending ones say whether this user can decide. Withdrawn = the document was cancelled meanwhile. */
  const list = async (req: any, status: string | null) => {
    const c = companyOf(req);
    const rows = (await db.query(`select q.*, q.amount::float amount, u.name requested_by_name, coalesce(v.status, d.status) doc_status, coalesce(pl.name, pd.name) party, to_char(coalesce(v.date, d.date),'YYYY-MM-DD') doc_date
      from approval_request q left join app_user u on u.id = q.requested_by left join voucher v on q.doc_table = 'voucher' and v.id = q.doc_id left join ledger pl on pl.id = v.party_ledger_id
        left join trade_doc d on q.doc_table = 'trade_doc' and d.id = q.doc_id left join ledger pd on pd.id = d.party_ledger_id
      where q.company_id = $1 and ($2::text is null or q.status = $2) order by q.requested_at desc limit 300`, [c, status])).rows;
    for (const q of rows) { q.withdrawn = q.status === 'pending' && q.doc_status === 'cancelled'; q.can_decide = !q.withdrawn && await canDecide(db, req, q); q.type_name = DOC_TYPES[q.doc_type]; }
    return rows;
  };
  app.get('/api/approvals', h(async (req) => list(req, ['pending', 'approved', 'rejected'].includes(req.query?.status) ? req.query.status : null)));
  app.get('/api/approvals/mine', h(async (req) => (await list(req, 'pending')).filter((q: any) => q.can_decide)));

  app.post('/api/approvals/:id/decide', h(async (req) => {
    const c = companyOf(req); const b = req.body || {};
    const q = (await db.query('select * from approval_request where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!q) throw new Bad('No such request', 404);
    if (q.status !== 'pending') throw new Bad(`Already ${q.status}`, 409);
    if (q.requested_by === req.user.id) throw new Bad('You cannot approve your own entry', 403);
    if (!(await canDecide(db, req, q))) throw new Bad('You are not an approver for this', 403);
    const decision = b.decision === 'reject' ? 'reject' : 'approve'; const note = String(b.note || '').trim().slice(0, 300);
    if (decision === 'reject' && !note) throw new Bad('Give the reason for rejecting');
    const me = (await db.query('select name from app_user where id = $1', [req.user.id])).rows[0]?.name;
    const steps = [...q.steps, { user_id: req.user.id, name: me, decision, note: note || null, at: new Date().toISOString() }];
    const approvals = steps.filter((s: any) => s.decision === 'approve').length;
    let status = 'pending';
    if (decision === 'reject') {
      status = 'rejected';
      if (q.doc_table === 'voucher') await inject(req, `/api/vouchers/${q.doc_id}/cancel`, { reason: `Rejected: ${note}` });
      else await inject(req, `/api/orders/${q.doc_id}/cancel`, { reason: `Rejected: ${note}` });
    } else if (approvals >= q.levels) {
      status = 'approved';
      if (q.doc_table === 'voucher') await db.query('update voucher set is_optional = false, updated_at = now() where id = $1 and company_id = $2', [q.doc_id, c]);
      else {
        // PUR-08: a vendor blocked after the order was raised cannot have it approved.
        const blk = (await db.query(`select p.blocked_reason from trade_doc d join vendor_profile p on p.company_id = d.company_id and p.ledger_id = d.party_ledger_id
          where d.id = $1 and d.kind = 'purchase_order' and p.status = 'blocked'`, [q.doc_id])).rows[0];
        if (blk) throw new Bad(`This vendor is blocked (${blk.blocked_reason}). Unblock it in Vendors (VE01) or reject the order.`);
        await db.query(`update trade_doc set approval = 'approved', approved_by = $2, approved_at = now() where id = $1`, [q.doc_id, req.user.id]);
      }
    }
    await db.query(`update approval_request set steps = $2, status = $3, decided_at = case when $3 = 'pending' then null else now() end where id = $1`, [q.id, JSON.stringify(steps), status]);
    await audit(db, req, 'approval_request', q.id, 'update', { status: 'pending' }, { status, decision });
    return { id: q.id, status, approvals, needed: q.levels };
  }));
}
