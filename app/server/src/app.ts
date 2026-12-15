// Numera API server. Serves the screens in web/ and the JSON API under /api.
import 'dotenv/config';
import Fastify from 'fastify';
import fstatic from '@fastify/static';
import cookie from '@fastify/cookie';
import { registerAuth } from './auth.ts';
import { registerMasters } from './routes/masters.ts';
import { registerVouchers } from './routes/vouchers.ts';
import { registerReports } from './routes/reports.ts';
import { registerPeriod } from './routes/period.ts';
import { registerBank } from './routes/bank.ts';
import { registerOutstanding } from './routes/outstanding.ts';
import { registerExceptions } from './routes/exceptions.ts';
import { registerSetup } from './routes/setup.ts';
import { registerFx } from './routes/fx.ts';
import { registerReminders } from './routes/reminders.ts';
import { registerItems } from './routes/items.ts';
import { registerStock } from './routes/stock.ts';
import { registerInvoices } from './routes/invoices.ts';
import { registerReturns } from './routes/returns.ts';
import { registerOrders } from './routes/orders.ts';
import { registerLanded } from './routes/landed.ts';
import { registerRecurring } from './routes/recurring.ts';
import { registerSettings } from './routes/settings.ts';
import { registerCollections } from './routes/collections.ts';
import { registerManufacturing } from './routes/manufacturing.ts';
import { registerGst } from './routes/gst.ts';
import { registerGstExport } from './routes/gstexport.ts';
import { registerGstChecks } from './routes/gstchecks.ts';
import { registerComposition } from './routes/composition.ts';
import { registerQrmp } from './routes/qrmp.ts';
import { registerIms } from './routes/ims.ts';
import { registerEinvoice } from './routes/einvoice.ts';
import { registerEwaybill } from './routes/ewaybill.ts';
import { registerGstr9 } from './routes/gstr9.ts';
import { registerNotices } from './routes/notices.ts';
import { registerTds } from './routes/tds.ts';
import { registerTdsReturn } from './routes/tdsreturn.ts';
import { registerCompliance } from './routes/compliance.ts';
import { registerAlerts } from './routes/alerts.ts';
import { registerSearch } from './routes/search.ts';
import { registerViews } from './routes/views.ts';
import { registerDashboard } from './routes/dashboard.ts';
import { registerImports } from './routes/imports.ts';
import { registerMigrate } from './routes/migrate.ts';
import { registerApprovalsMore } from './routes/approvalsplus.ts';
import { registerMsme } from './routes/msme.ts';
import { registerTravel } from './routes/travel.ts';
import { registerVanSales } from './routes/vansales.ts';
import { registerAuditReport } from './routes/auditreport.ts';
import { registerBackups } from './routes/backups.ts';
import { registerExports } from './routes/exports.ts';
import { registerHsn } from './routes/hsn.ts';
import { registerBlocked } from './routes/blocked.ts';
import { registerRadar } from './routes/radar.ts';
import { registerMargin } from './routes/margin.ts';
import { registerBankSuggest } from './routes/banksuggest.ts';
import { registerPreFiling } from './routes/prefiling.ts';
import { registerSupplierScore } from './routes/supplierscore.ts';
import { registerInterest } from './routes/interest.ts';
import { registerBudgets } from './routes/budgets.ts';
import { registerRecurJournals } from './routes/recurjournal.ts';
import { registerVoucherTemplates } from './routes/vtemplates.ts';
import { registerJobCosting } from './routes/jobcosting.ts';
import { registerSalesmen } from './routes/salesmen.ts';
import { registerBillOfEntry } from './routes/billofentry.ts';
import { registerFlow } from './routes/flow.ts';
import { registerStatements } from './routes/statements.ts';
import { registerKits } from './routes/kits.ts';
import { registerCrm } from './routes/crm.ts';
import { registerProjects } from './routes/projects.ts';
import { registerMfgPlan } from './routes/mfgplan.ts';
import { registerWip } from './routes/wip.ts';
import { registerQuality } from './routes/quality.ts';
import { registerJobWork } from './routes/jobwork.ts';
import { registerPos } from './routes/pos.ts';
import { registerApprovals } from './routes/approvals.ts';
import { registerCustomFields } from './routes/customfields.ts';
import { registerInvMode } from './routes/invmode.ts';
import { registerPayInsights } from './routes/payinsights.ts';
import { registerCashForecast } from './routes/cashforecast.ts';
import { registerGuard } from './routes/guard.ts';
import { registerFestivalReorder } from './routes/festreorder.ts';
import { registerEpay } from './routes/epay.ts';
import { registerVisitors } from './routes/visitors.ts';
import { registerSplit } from './routes/split.ts';
import { registerPortal } from './routes/portal.ts';
import { registerDsc } from './routes/dsc.ts';
import { registerAi } from './routes/ai.ts';
import { registerSync } from './routes/sync.ts';
import { registerDesktop, type DesktopCtx } from './routes/desktop.ts';
import { registerHr } from './routes/hr.ts';
import { registerPayroll } from './routes/payroll.ts';
import { registerStatutory } from './routes/statutory.ts';
import { registerBenefits } from './routes/benefits.ts';
import { registerSalaryTax } from './routes/salarytax.ts';
import { registerClaims } from './routes/claims.ts';
import { registerAssets } from './routes/assets.ts';
import { registerReportBuilder } from './routes/reportbuilder.ts';
import { registerPractice } from './routes/practice.ts';
import { registerAccess } from './routes/access.ts';
import { registerAddons } from './routes/addons.ts';
import { registerVendors } from './routes/vendors.ts';
import { registerNoticeAi } from './routes/noticeai.ts';
import { registerCloseMonth } from './routes/closemonth.ts';
import { registerLoanPack } from './routes/loanpack.ts';
import { registerBenchmarks } from './routes/benchmarks.ts';
import { registerCaReview } from './routes/careview.ts';
import { registerAuditTrail } from './routes/audittrail.ts';
import { registerHrms } from './routes/hrms.ts';
import { registerTreasury } from './routes/treasury.ts';
import { registerExim } from './routes/exim.ts';
import { registerMaintenance } from './routes/maintenance.ts';
import { registerCosting } from './routes/costing.ts';
import { registerSourcing } from './routes/sourcing.ts';
import { registerInternalAudit } from './routes/internalaudit.ts';
import { registerWarehouse } from './routes/warehouse.ts';
import { registerSecretarial } from './routes/secretarial.ts';
import { registerDocuments } from './routes/documents.ts';
import { registerShopfloor } from './routes/shopfloor.ts';
import { registerCapex } from './routes/capex.ts';
import { registerDealers } from './routes/dealers.ts';
import { registerVendorPortal } from './routes/vendorportal.ts';
import { registerDealerMore } from './routes/dealerplus.ts';
import { registerVmsOnboarding } from './vms/onboarding.ts';
import { registerCrmMore } from './routes/crmplus.ts';
import { registerHrmsMore } from './routes/hrmsplus.ts';
import { registerVmsCompliance } from './vms/compliance.ts';
import { registerVmsInvoices } from './vms/invoices.ts';
import { registerVmsMatch } from './vms/match.ts';
import { registerVmsTenders } from './vms/tenders.ts';
import { registerVmsAuctions } from './vms/auctions.ts';
import { registerVmsPayRuns } from './vms/payruns.ts';
import { registerVmsEarlyPay } from './vms/earlypay.ts';
import { registerVmsPerformance } from './vms/performance.ts';
import { registerVmsDashboard } from './vms/dashboard.ts';
import { registerMarketing } from './mkt/index.ts';
import { registerWhatsApp } from './wa/index.ts';
import { registerRentItems } from './rent/items.ts';
import { registerRentBookings } from './rent/bookings.ts';
import { registerRentMoves } from './rent/moves.ts';
import { registerRentDeposits } from './rent/deposits.ts';
import { registerRentBilling } from './rent/billing.ts';
import { registerRentReports } from './rent/reports.ts';
import { registerRentPortal } from './rent/portal.ts';
import { registerSubscriptions } from './subs/index.ts';
import { registerHelpdesk } from './helpdesk/desk.ts';
import { registerCustomerPortal } from './cportal/index.ts';
import { registerHelpdeskPortal } from './helpdesk/portal.ts';
import { registerTimesheets } from './timesheets/week.ts';
import { registerLogistics } from './routes/logistics.ts';
import { registerFleet } from './fleet/index.ts';
import { registerEcommerce } from './ecom/index.ts';
import { registerPlm } from './plm/index.ts';
import { registerEsg } from './esg/index.ts';
import { registerAppointments } from './apt/index.ts';
import { registerStaffPlanning } from './pln/index.ts';
import { registerTenders } from './tenders/index.ts';
import { registerLicencesModule } from './lic/index.ts';
import { registerBankFeeds } from './bfu/index.ts';
import { registerTreds } from './trd/index.ts';
import { registerLoansSubsidies } from './lns/index.ts';
import { registerLabour } from './labour/index.ts';
import { registerService } from './routes/service.ts';
import { registerVoucherPrint } from './routes/voucherprint.ts';
import { registerPrintTemplates } from './routes/printtemplates.ts';
import { registerMail } from './routes/mail.ts';
import { registerSelfService } from './routes/selfservice.ts';
import { registerPhone } from './routes/phone.ts';
import { registerIntegrations } from './routes/integrations.ts';
import { registerPrices } from './routes/prices.ts';
import { registerConsole } from './routes/console.ts';
import pg from 'pg';
import { join } from 'node:path';
import { buildProgress, ROOT } from './progress.ts';
import { registerApps } from './routes/apps.ts';

export function buildApp(opts: { logger?: boolean | object; scheduler?: boolean; desktop?: DesktopCtx } = {}) {
  const app = Fastify({ logger: opts.logger ?? false });
  const db = process.env.DATABASE_URL ? new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 }) : null;
  const routes: string[] = [];
  app.addHook('onRoute', r => {
    if (!r.url.startsWith('/api')) return;
    for (const m of [r.method].flat()) if (m !== 'HEAD') routes.push(`${m} ${r.url}`);
  });
  app.addHook('onClose', async () => { await db?.end(); });
  app.register(cookie);
  if (db) registerAuth(app, db);
  if (db) registerConsole(app, db);   // CON-01..08: Console, and the gate for modules, on-hold accounts and ended trials
  if (db) { registerAccess(app, db); registerSelfService(app, db); registerPhone(app, db); registerMasters(app, db); registerVouchers(app, db); registerReports(app, db); registerPeriod(app, db); registerBank(app, db); registerOutstanding(app, db); registerExceptions(app, db); registerSetup(app, db); registerFx(app, db); registerReminders(app, db); registerItems(app, db); registerStock(app, db); registerInvoices(app, db); registerReturns(app, db); registerOrders(app, db); registerPrices(app, db); registerLanded(app, db); registerRecurring(app, db, { scheduler: opts.scheduler }); registerSettings(app, db); registerCollections(app, db); registerManufacturing(app, db); registerGst(app, db); registerGstExport(app, db); registerGstChecks(app, db); registerComposition(app, db); registerQrmp(app, db); registerIms(app, db); registerEinvoice(app, db); registerEwaybill(app, db); registerGstr9(app, db); registerNotices(app, db); registerTds(app, db); registerTdsReturn(app, db); registerCompliance(app, db); registerAlerts(app, db); registerSearch(app, db); registerViews(app, db); registerDashboard(app, db); registerImports(app, db); registerBackups(app, db, { scheduler: opts.scheduler }); registerExports(app, db); registerHsn(app, db); registerBlocked(app, db); registerRadar(app, db); registerMargin(app, db); registerBankSuggest(app, db); registerPreFiling(app, db); registerSupplierScore(app, db); registerInterest(app, db); registerBudgets(app, db); registerRecurJournals(app, db, { scheduler: opts.scheduler }); registerVoucherTemplates(app, db); registerJobCosting(app, db); registerSalesmen(app, db); registerBillOfEntry(app, db); registerFlow(app, db); registerStatements(app, db); registerKits(app, db); registerCrm(app, db); registerProjects(app, db); registerMfgPlan(app, db); registerWip(app, db); registerQuality(app, db); registerJobWork(app, db); registerPos(app, db); registerApprovals(app, db); registerCustomFields(app, db); registerInvMode(app, db); registerPayInsights(app, db); registerCashForecast(app, db); registerGuard(app, db); registerFestivalReorder(app, db); registerEpay(app, db); registerVisitors(app, db); registerSplit(app, db); registerPortal(app, db); registerDsc(app, db); registerAi(app, db); registerSync(app, db); registerHr(app, db); registerPayroll(app, db); registerStatutory(app, db); registerBenefits(app, db); registerSalaryTax(app, db); registerClaims(app, db); registerAssets(app, db); registerReportBuilder(app, db); registerPractice(app, db); registerAddons(app, db); registerVendors(app, db); registerNoticeAi(app, db); registerCloseMonth(app, db); registerLoanPack(app, db); registerBenchmarks(app, db, { scheduler: opts.scheduler }); registerAuditTrail(app, db); registerPrintTemplates(app, db); registerVoucherPrint(app, db); registerMail(app, db, { scheduler: opts.scheduler }); registerHrms(app, db); registerIntegrations(app, db, { scheduler: opts.scheduler }); if (opts.desktop) registerDesktop(app, db, opts.desktop); else app.get('/api/desktop', async () => ({ desktop: false })); }
  if (db) registerCaReview(app, db);
  if (db) registerTreasury(app, db);
  if (db) registerExim(app, db);
  if (db) registerMaintenance(app, db);
  if (db) registerCosting(app, db);
  if (db) registerSourcing(app, db);
  if (db) registerInternalAudit(app, db);
  if (db) registerService(app, db);
  if (db) registerLogistics(app, db);
  if (db) registerFleet(app, db);   // FLT-01..10 fleet management
  if (db) registerEcommerce(app, db, { scheduler: opts.scheduler });   // ECM-01..10 eCommerce sync
  if (db) registerPlm(app, db);     // PLM-01..08 product lifecycle management
  if (db) registerAppointments(app, db, { scheduler: opts.scheduler });   // APT-01..06 appointments and booking pages
  if (db) registerStaffPlanning(app, db);   // STP-01..05 staff planning
  if (db) registerEsg(app, db);     // ESG-01..10 ESG and BRSR reporting
  if (db) registerTenders(app, db); // GEM-01..10 government tenders (GeM, CPPP, state portals)
  if (db) registerLicencesModule(app, db, { scheduler: opts.scheduler });   // LIC-01..08 licences and renewals (Compliance menu)
  if (db) registerLoansSubsidies(app, db);   // LNS-01..07 subsidy claims, interest subvention, PMEGP, credit guarantees, loan applications
  if (db) registerTreds(app, db);   // TRD-01..07 TReDS invoice discounting: units, bids, financing, buyer dues
  if (db) registerBankFeeds(app, db);   // BFU-01..08 bank feeds, Account Aggregator, UPI collections, gateway settlements
  if (db) registerLabour(app, db);  // LBR-01..10 labour law compliance (Compliance menu)
  if (db) registerWarehouse(app, db);
  if (db) registerSecretarial(app, db);
  if (db) registerDocuments(app, db);
  if (db) registerShopfloor(app, db);
  if (db) registerCapex(app, db);
  if (db) registerDealers(app, db);
  if (db) registerVendorPortal(app, db);
  if (db) registerDealerMore(app, db);
  if (db) registerVmsOnboarding(app, db);
  if (db) registerCrmMore(app, db);
  if (db) registerHrmsMore(app, db);
  if (db) registerVmsCompliance(app, db);
  if (db) registerVmsInvoices(app, db);
  if (db) registerVmsMatch(app, db);
  if (db) registerVmsTenders(app, db);
  if (db) registerVmsAuctions(app, db);
  if (db) registerVmsPayRuns(app, db);
  if (db) registerVmsEarlyPay(app, db);
  if (db) registerVmsPerformance(app, db);
  if (db) registerVmsDashboard(app, db);
  if (db) registerMarketing(app, db, { scheduler: opts.scheduler });
  if (db) registerWhatsApp(app, db);   // WA-01..10 WhatsApp Business: one service for every module
  if (db) { registerRentItems(app, db); registerRentBookings(app, db); registerRentMoves(app, db); registerRentDeposits(app, db); registerRentBilling(app, db); registerRentReports(app, db); registerRentPortal(app, db); }
  if (db) registerSubscriptions(app, db, { scheduler: opts.scheduler });
  if (db) registerHelpdesk(app, db, { scheduler: opts.scheduler });
  if (db) registerHelpdeskPortal(app, db);
  if (db) registerCustomerPortal(app, db);   // CPT-01..08
  if (db) registerTimesheets(app, db);   // TSH-01..03
  if (db) registerMigrate(app, db);
  if (db) registerApprovalsMore(app, db, { scheduler: opts.scheduler });
  if (db) registerMsme(app, db, { scheduler: opts.scheduler });
  if (db) registerTravel(app, db);
  if (db) registerVanSales(app, db);
  if (db) registerAuditReport(app, db, { scheduler: opts.scheduler });

  registerApps(app, ROOT);   // APP-01 one link per app: /app/<key>/
  // Built screens (npm run build). In development use `npm run dev` (Vite on :5310 with live reload).
  app.register(fstatic, { root: join(ROOT, 'web/dist'), index: 'index.html' });

  app.get('/api/health', async () => {
    const t = Date.now();
    // time = UTC ISO with Z; ist = India time as text with +05:30 (BUG-10)
    const r = db ? await db.query(`select now() as t, to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS"+05:30"') as ist`) : null;
    return { ok: true, db: !!r, dbMs: Date.now() - t, time: r?.rows[0].t, ist: r?.rows[0].ist };
  });

  app.get('/api/progress', async () => buildProgress(db, routes));

  app.get('/api/reference', async () => {
    if (!db) throw new Error('no database');
    const q = async (sql: string) => (await db.query(sql)).rows;
    return {
      states: await q('select code, name, short, is_ut from state where is_active order by code'),
      units: await q('select code, name, kind from uqc order by code'),
      gstRates: await q('select rate::float, valid_from, valid_to, label, note from gst_rate order by rate, valid_from'),
      roles: await q('select code, name, description from role where tenant_id is null order by name'),
    };
  });

  app.get('/api/companies', async (req) => {
    if (!db) throw new Error('no database');
    return (await db.query(`select c.id, c.name, c.constitution, c.state_code, s.name state, c.books_from,
        (select label from fiscal_year f where f.company_id=c.id order by starts_on desc limit 1) fy, c.id = $2 as current
      from company c left join state s on s.code=c.state_code
      where c.id in (select company_id from user_company where user_id = $1) order by c.id = $2 desc, c.created_at`, [req.user!.id, req.user!.company_id])).rows;
  });

  // UX-19 New Company (NC01): an owner adds another company to the same account, e.g. a CA keeping books for many clients.
  app.post<{ Body: any }>('/api/companies', async (req, reply) => {
    const u = req.user!; const b: any = req.body || {};
    if (u.role !== 'owner') return reply.code(403).send({ error: 'Only an owner can create a company' });
    const name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    if (name.length < 2) return reply.code(400).send({ error: 'Enter the company name' });
    const cons = ['proprietor', 'partnership', 'llp', 'pvt_ltd', 'public_ltd', 'opc', 'huf', 'trust', 'society', 'aop'].includes(b.constitution) ? b.constitution : null;
    if (!cons) return reply.code(400).send({ error: 'Choose the type of business' });
    const state = /^\d{2}$/.test(String(b.state)) ? String(b.state) : '';
    if (!state || !(await db!.query('select 1 from state where code = $1', [state])).rowCount) return reply.code(400).send({ error: 'Choose the state' });
    const from = String(b.books_from || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || isNaN(Date.parse(from))) return reply.code(400).send({ error: 'Enter the date the books start from' });
    const industry = ['trade', 'mfg', 'svc', 'retail'].includes(b.industry) ? b.industry : 'trade';
    if ((await db!.query(`select 1 from company c join user_company uc on uc.company_id = c.id where uc.user_id = $1 and lower(c.name) = lower($2)`, [u.id, name])).rowCount)
      return reply.code(409).send({ error: 'You already have a company with that name' });
    const cl = await db!.connect();
    try {
      await cl.query('begin');
      const c = (await cl.query(`select create_company($1,$2,$3,$4,$5,$6) id`, [u.tenant_id, name, cons, state, from, industry])).rows[0].id;
      await cl.query(`insert into user_company (user_id, company_id, role_id) select $1, $2, id from role where tenant_id is null and code = 'owner'`, [u.id, c]);
      await cl.query(`insert into audit_log (tenant_id, company_id, user_id, entity, entity_id, action, after) values ($1,$2,$3,'company',$4,'insert',$5)`, [u.tenant_id, c, u.id, String(c), JSON.stringify({ name, constitution: cons, state, books_from: from, industry })]);
      await cl.query('commit');
      return { company_id: c, name };
    } catch (e: any) { await cl.query('rollback').catch(() => {}); return reply.code(400).send({ error: e.message }); } finally { cl.release(); }
  });

  // Switch the company this sign-in works on (Tally's Select Company). The next sign-in opens the last one used.
  app.post<{ Body: { company_id?: string } }>('/api/session/company', async (req, reply) => {
    const id = String(req.body?.company_id || '');
    if (!/^[0-9a-f-]{36}$/.test(id) || !(await db!.query('select 1 from user_company where user_id = $1 and company_id = $2', [req.user!.id, id])).rowCount)
      return reply.code(403).send({ error: 'You do not have access to that company' });
    await db!.query('update app_session set company_id = $2 where id = $1', [req.user!.session_id, id]);
    return { ok: true };
  });

  const mine = async (userId: string, companyId: string) =>
    !!(await db!.query('select 1 from user_company where user_id = $1 and company_id = $2', [userId, companyId])).rowCount;

  app.get<{ Params: { id: string } }>('/api/companies/:id/settings', async (req, reply) => {
    if (!db) throw new Error('no database');
    if (!(await mine(req.user!.id, req.params.id))) return reply.code(404).send({ error: 'No such company' });
    return (await db.query(`select d.section, d.key, d.label, d.help, d.options, d.editable, d.value default_value, coalesce(s.value, d.value) value
      from setting_default d left join company_setting s on s.key=d.key and s.company_id=$1
      order by d.section, d.key`, [req.params.id])).rows;
  });

  app.get<{ Params: { id: string } }>('/api/companies/:id/groups', async (req, reply) => {
    if (!db) throw new Error('no database');
    if (!(await mine(req.user!.id, req.params.id))) return reply.code(404).send({ error: 'No such company' });
    return (await db.query(`select g.id, g.code, g.name, p.name parent, g.nature, g.affects_gross, g.schedule3
      from account_group g left join account_group p on p.id=g.parent_id where g.company_id=$1 order by g.sort`, [req.params.id])).rows;
  });

  return { app, routes, db };
}
