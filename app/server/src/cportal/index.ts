// CPT-01..08 Full customer portal: registers every part, and the staff inbox summary (CPI1).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h } from '../routes/common.ts';
import { registerCpCore } from './core.ts';
import { registerCpAccount } from './account.ts';
import { registerCpPay } from './pay.ts';
import { registerCpQuotes } from './quotes.ts';
import { registerCpDocs } from './docs.ts';
import { registerCpDisputes } from './disputes.ts';
import { registerCpHub } from './hub.ts';
export { CP_PREFIX } from './core.ts';

export function registerCustomerPortal(app: FastifyInstance, db: pg.Pool) {
  registerCpCore(app, db); registerCpAccount(app, db); registerCpPay(app, db); registerCpQuotes(app, db); registerCpDocs(app, db); registerCpDisputes(app, db); registerCpHub(app, db);
  // What waits for staff across the portal
  app.get('/api/cportal/inbox', h(async (req) => { const c = companyOf(req);
    const n = async (sql: string) => (await db.query(sql, [c])).rows[0].n as number;
    return {
      quotes: await n(`select count(*)::int n from cp_quote_reply where company_id = $1 and ((status = 'accepted' and order_id is null) or (status <> 'accepted' and seen_at is null))`),
      reorders: await n(`select count(*)::int n from cp_reorder where company_id = $1 and status = 'new'`),
      disputes: await n(`select count(*)::int n from cp_dispute where company_id = $1 and status = 'open'`),
      tds: await n(`select count(*)::int n from cp_tds where company_id = $1 and status = 'new'`),
      confirmations: await n(`select count(*)::int n from cp_confirm where company_id = $1 and status = 'disputed' and answered_at > now() - interval '90 days'`),
      payments_unposted: await n(`select count(*)::int n from cp_payment where company_id = $1 and status = 'paid' and voucher_id is null`),
      payments_30d: await n(`select count(*)::int n from cp_payment where company_id = $1 and status = 'posted' and paid_at > now() - interval '30 days'`),
      uploads: await n(`select count(*)::int n from cp_doc where company_id = $1 and direction = 'from_customer' and not seen`),
      logins: await n(`select count(*)::int n from cp_login where company_id = $1 and status = 'active'`),
      active_30d: await n(`select count(distinct ledger_id)::int n from cp_event where company_id = $1 and what = 'sign_in' and at > now() - interval '30 days'`),
    }; }));
}
