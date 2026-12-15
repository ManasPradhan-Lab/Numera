// Numera web app entry. Global styles load once here: theme.css (fonts, colours, sizes) first.
import './styles/theme.css';
import './styles/app.css';
import './styles/screens.css';
import './styles/mobile.css';
import { MobileApp } from './screens/mobile';
import { offlineMe } from './lib/phone';
import { AuditTrail, ChangePassword } from './screens/audittrail';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Shell, type Ctx, type Me } from './shell/Shell';
import { Login } from './screens/login';
import { appFromPath } from '../../shared/apps';
import { MODULES as MENU, hashFor } from './lib/menu';
import { Home } from './screens/home';
import { Progress } from './screens/progress';
import { Settings } from './screens/settings';
import { Ledgers } from './screens/ledgers';
import { Groups } from './screens/groups';
import { CostCentres } from './screens/costcentres';
import { Voucher } from './screens/voucher';
import { VoucherPrint } from './screens/voucherprint';
import { DayBook } from './screens/daybook';
import { LedgerReport } from './screens/ledgerreport';
import { TrialBalance } from './screens/trialbalance';
import { ProfitLoss, BalanceSheet, CashFlow, FundsFlow, Ratios } from './screens/statements';
import { LockPeriod, YearEnd } from './screens/period';
import { Currencies } from './screens/currency';
import { Reminders } from './screens/reminders';
import { Statement } from './screens/statement';
import { Items, Godowns } from './screens/items';
import { InvoiceEntry, InvoicePrint, StockSummary, Returns } from './screens/invoice';
import { DocEntry, DocView } from './screens/orders';
import { StockTransfer } from './screens/transfer';
import { PhysicalStock, Reorder, Expiry, StockAgeing, StockMovement } from './screens/stockcount';
import { Serials, BarcodeLabels } from './screens/serials';
import { StockJournal } from './screens/stockjournal';
import { Boms, ProductionOrders } from './screens/manufacturing';
import { Gstr1 } from './screens/gstr1';
import { Gstr3b } from './screens/gstr3b';
import { Gstr2b } from './screens/gstr2b';
import { ItcRegister } from './screens/itc';
import { GstChecks } from './screens/gstchecks';
import { Cmp08 } from './screens/cmp08';
import { Qrmp } from './screens/qrmp';
import { Ims } from './screens/ims';
import { Notices } from './screens/notices';
import { Tds } from './screens/tds';
import { Compliance } from './screens/compliance';
import { LabourScreens } from './screens/labour';
import { Radar } from './screens/radar';
import { MarginGuard } from './screens/marginguard';
import { PreFiling } from './screens/prefiling';
import { SupplierScores } from './screens/supplierscore';
import { Interest } from './screens/interest';
import { Budgets } from './screens/budgets';
import { RecurJournals } from './screens/recurjournals';
import { CostReport } from './screens/costreport';
import { JobCosting } from './screens/jobcosting';
import { Salesmen } from './screens/salesmen';
import { BillOfEntry } from './screens/billofentry';
import { Kits } from './screens/kits';
import { Leads } from './screens/leads';
import { Pipeline } from './screens/pipeline';
import { Projects } from './screens/projects';
import { Timesheets } from './screens/timesheets';
import { MfgPlan } from './screens/mfgplan';
import { Quality } from './screens/quality';
import { JobWork } from './screens/jobwork';
import { Pos } from './screens/pos';
import { Approvals } from './screens/approvals';
import { CustomFieldsScreen } from './screens/customfields';
import { InvMode } from './screens/invmode';
import { PayInsights } from './screens/payinsights';
import { Insights } from './screens/insights';
import { FestReorder } from './screens/festreorder';
import { Epay } from './screens/epay';
import { Visitors } from './screens/visitors';
import { HrScreens } from './screens/hr';
import { HrmsScreens } from './screens/hrms';
import { TreasuryScreens } from './screens/treasury';
import { EximScreens } from './screens/exim';
import { MaintenanceScreens } from './screens/maintenance';
import { CostingScreens } from './screens/costing';
import { SourcingScreens, RfqQuote } from './screens/sourcing';
import { DealerScreens, DealerPortal } from './screens/dealers';
import { DealerMoreScreens, DealerApply } from './screens/dealerplus';
import { CrmMoreScreens, EnquiryForm } from './screens/crmplus';
import { HrmsMoreScreens } from './screens/hrmsplus';
import { VendorPortalScreens, VendorApp, VendorInvite } from './screens/vendorportal';
import { VmsScreens, SupplierRegister, SupplierApplication } from './screens/vms';
import { MarketingScreens, Unsubscribe, SurveyPage, SignupPage, ConfirmEmail } from './screens/marketing';
import { WhatsAppScreens, WaPayPage } from './screens/whatsapp';
import { RentalScreens } from './screens/rental';
import { SubsScreens } from './screens/subs';
import { HelpdeskScreens } from './screens/helpdesk';
import { HelpCentre, HelpMe, RateTicket } from './screens/helpcentre';
import { TimeGridScreens } from './screens/timegrid';
import { InternalAuditScreens } from './screens/internalaudit';
import { ServiceScreens } from './screens/service';
import { SecretarialScreens } from './screens/secretarial';
import { DocumentScreens } from './screens/documents';
import { ShopfloorScreens } from './screens/shopfloor';
import { CapexScreens } from './screens/capex';
import { LogisticsScreens } from './screens/logistics';
import { FleetScreens } from './screens/fleet';
import { EcomScreens } from './screens/ecom';
import { PlmScreens } from './screens/plm';
import { AptScreens } from './screens/appointments';
import { PlnScreens } from './screens/staffplan';
import { BookPage, MyBooking } from './screens/booking';
import { EsgScreens } from './screens/esg';
import { TenderScreens } from './screens/tenders';
import { LicenceScreens } from './screens/licences';
import { BankFeedScreens } from './screens/bankfeeds';
import { TredsScreens } from './screens/treds';
import { LoanSubsidyScreens } from './screens/loansubsidy';
import { WarehouseScreens } from './screens/warehouse';
import { PayrollScreens } from './screens/payroll';
import { Claims } from './screens/claims';
import { AssetScreens } from './screens/assets';
import { ReportBuilder } from './screens/reportbuilder';
import { Consolidation } from './screens/consolidation';
import { MyClients, CompanyUsers } from './screens/practice';
import { Addons } from './screens/addons';
import { SupplierPortal, VendorScreens } from './screens/vendors';
import { NoticeAssistant } from './screens/noticeai';
import { CloseMonth } from './screens/closemonth';
import { LoanPack } from './screens/loanpack';
import { Benchmarks } from './screens/benchmarks';
import { CaReview } from './screens/careview';
import { Integrations } from './screens/integrations';
import { SplitCompany } from './screens/split';
import { NewCompany } from './screens/newcompany';
import { CustomerPortal, PortalAdmin } from './screens/portal';
import { SubscribePage } from './screens/subsportal';
import { CportalScreens } from './screens/cportal';
import { CustomerApp, CustomerInvite } from './screens/customerapp';
import { RentBookPage } from './screens/rentpublic';
import { DigitalSignature } from './screens/dsc';
import { AiTools } from './screens/ai';
import { DesktopScreens } from './screens/desktop';
import { ImportData } from './screens/imports';
import { Migrate } from './screens/migrate';
import { MsmeScreens } from './screens/msme';
import { TravelScreens } from './screens/travel';
import { VanSalesScreens } from './screens/vansales';
import { AuditReportScreens } from './screens/auditreport';
import { AccessScreens } from './screens/access';
import { Backups } from './screens/backups';
import { ExportData } from './screens/exports';
import { Einvoice } from './screens/einvoice';
import { Ewaybill } from './screens/ewaybill';
import { Gstr9 } from './screens/gstr9';
import { LandedCost } from './screens/landed';
import { Recurring } from './screens/recurring';
import { Collections } from './screens/collections';
import { PriceLists, Schemes } from './screens/prices';
import { BankReco, ImportStatement, Cheques, PostDated, ChequePrint } from './screens/banking';
import { Ageing } from './screens/ageing';
import { Exceptions } from './screens/exceptions';
import { NumberSeries, Branches, CompanyProfile } from './screens/setup';
import { MailScreens } from './screens/mail';
import { PrintTemplates } from './screens/printtemplates';
import { snapshot, startLive } from './lib/api';
import { Console } from './screens/console';

const screens: Record<string, (c: Ctx) => React.ReactNode> = {
  home: c => <Home {...c} />, apps: () => null, progress: c => <Progress {...c} />, settings: c => <Settings {...c} />,
  ledgers: c => <Ledgers {...c} />, groups: c => <Groups {...c} />, costcentres: c => <CostCentres {...c} />, voucher: c => <Voucher {...c} />, voucherprint: c => <VoucherPrint {...c} />,
  daybook: c => <DayBook {...c} />, ledgerreport: c => <LedgerReport {...c} />, trialbalance: c => <TrialBalance {...c} />, profitloss: c => <ProfitLoss {...c} />, balancesheet: c => <BalanceSheet {...c} />, cashflow: c => <CashFlow {...c} />, fundsflow: c => <FundsFlow {...c} />, ratios: c => <Ratios {...c} />, lockperiod: c => <LockPeriod {...c} />, yearend: c => <YearEnd {...c} />, bankreco: c => <BankReco {...c} />, bankimport: c => <ImportStatement {...c} />, cheques: c => <Cheques {...c} />, postdated: c => <PostDated {...c} />, currencies: c => <Currencies {...c} />, reminders: c => <Reminders {...c} />, statement: c => <Statement {...c} />, items: c => <Items {...c} />, godowns: c => <Godowns {...c} />, salesinvoice: c => <InvoiceEntry {...c} kind="sales" />, purchasebill: c => <InvoiceEntry {...c} kind="purchase" />, invoiceprint: c => <InvoicePrint {...c} />, quotation: c => <DocEntry {...c} kind="quotation" />, salesorder: c => <DocEntry {...c} kind="sales_order" />, challan: c => <DocEntry {...c} kind="delivery_challan" />, purchaseorder: c => <DocEntry {...c} kind="purchase_order" />, goodsreceipt: c => <DocEntry {...c} kind="goods_receipt" />, rejectionin: c => <DocEntry {...c} kind="rejection_in" />, rejectionout: c => <DocEntry {...c} kind="rejection_out" />, docview: c => <DocView {...c} />, stocktransfer: c => <StockTransfer {...c} />, stockjournal: c => <StockJournal {...c} />, boms: c => <Boms {...c} />, gstr1: c => <Gstr1 {...c} />, gstr3b: c => <Gstr3b {...c} />, gstr2b: c => <Gstr2b {...c} />, itcregister: c => <ItcRegister {...c} />, gstchecks: c => <GstChecks {...c} />, cmp08: c => <Cmp08 {...c} />, qrmp: c => <Qrmp {...c} />, ims: c => <Ims {...c} />, einvoice: c => <Einvoice {...c} />, ewaybill: c => <Ewaybill {...c} />, gstr9: c => <Gstr9 {...c} />, notices: c => <Notices {...c} />, tds: c => <Tds {...c} />, compliance: c => <Compliance {...c} />, radar: c => <Radar {...c} />, marginguard: c => <MarginGuard {...c} />, prefiling: c => <PreFiling {...c} />, supplierscores: c => <SupplierScores {...c} />, interest: c => <Interest {...c} />, budgets: c => <Budgets {...c} />, recurjournals: c => <RecurJournals {...c} />, costreport: c => <CostReport {...c} />, jobcosting: c => <JobCosting {...c} />, salesmen: c => <Salesmen {...c} />, billofentry: c => <BillOfEntry {...c} />, kits: c => <Kits {...c} />, leads: c => <Leads {...c} />, pipeline: c => <Pipeline {...c} />, projects: c => <Projects {...c} />, timesheets: c => <Timesheets {...c} />, mfgplan: c => <MfgPlan {...c} />, quality: c => <Quality {...c} />, jobwork: c => <JobWork {...c} />, pos: c => <Pos {...c} />, approvals: c => <Approvals {...c} />, customfields: c => <CustomFieldsScreen {...c} />, invmode: c => <InvMode {...c} />, payinsights: c => <PayInsights {...c} />, insights: c => <Insights {...c} />, festreorder: c => <FestReorder {...c} />, epay: c => <Epay {...c} />, visitors: c => <Visitors {...c} />, hr: c => <HrScreens {...c} />, hrms: c => <HrmsScreens {...c} />, treasury: c => <TreasuryScreens {...c} />, exim: c => <EximScreens {...c} />, maintenance: c => <MaintenanceScreens {...c} />, costing: c => <CostingScreens {...c} />, sourcing: c => <SourcingScreens {...c} />, internalaudit: c => <InternalAuditScreens {...c} />, service: c => <ServiceScreens {...c} />, secretarial: c => <SecretarialScreens {...c} />, documents: c => <DocumentScreens {...c} />, shopfloor: c => <ShopfloorScreens {...c} />, capex: c => <CapexScreens {...c} />, dealers: c => <DealerScreens {...c} />, dealermore: c => <DealerMoreScreens {...c} />, crmmore: c => <CrmMoreScreens {...c} />, hrmsmore: c => <HrmsMoreScreens {...c} />, vendorportal: c => <VendorPortalScreens {...c} />, vms: c => <VmsScreens {...c} />, marketing: c => <MarketingScreens {...c} />, whatsapp: c => <WhatsAppScreens {...c} />, rental: c => <RentalScreens {...c} />, subs: c => <SubsScreens {...c} />, logistics: c => <LogisticsScreens {...c} />, fleet: c => <FleetScreens {...c} />, ecom: c => <EcomScreens {...c} />, plm: c => <PlmScreens {...c} />, apt: c => <AptScreens {...c} />, pln: c => <PlnScreens {...c} />, esg: c => <EsgScreens {...c} />, labour: c => <LabourScreens {...c} />, licences: c => <LicenceScreens {...c} />, loansubsidy: c => <LoanSubsidyScreens {...c} />, treds: c => <TredsScreens {...c} />, bankfeeds: c => <BankFeedScreens {...c} />, tenders: c => <TenderScreens {...c} />, warehouse: c => <WarehouseScreens {...c} />, payroll: c => <PayrollScreens {...c} />, claims: c => <Claims {...c} />, assets: c => <AssetScreens {...c} />, reportbuilder: c => <ReportBuilder {...c} />, integrations: c => <Integrations {...c} />, splitcompany: c => <SplitCompany {...c} />, portaladmin: c => <PortalAdmin {...c} />, cportal: c => <CportalScreens {...c} />, dsc: c => <DigitalSignature {...c} />, aitools: c => <AiTools {...c} />, desktop: c => <DesktopScreens {...c} />, importdata: c => <ImportData {...c} />, backups: c => <Backups {...c} />, exportdata: c => <ExportData {...c} />, productionorders: c => <ProductionOrders {...c} />, landedcost: c => <LandedCost {...c} />, recurring: c => <Recurring {...c} />, collections: c => <Collections {...c} />, physicalstock: c => <PhysicalStock {...c} />, reorder: c => <Reorder {...c} />, expiry: c => <Expiry {...c} />, stockageing: c => <StockAgeing {...c} />, stockmovement: c => <StockMovement {...c} />, serials: c => <Serials {...c} />, barcodelabels: c => <BarcodeLabels {...c} />, pricelists: c => <PriceLists {...c} />, schemes: c => <Schemes {...c} />, salesreturn: c => <Returns {...c} kind="sales" />, purchasereturn: c => <Returns {...c} kind="purchase" />, stocksummary: c => <StockSummary {...c} />, chequeprint: c => <ChequePrint {...c} />, exceptions: c => <Exceptions {...c} />, numberseries: c => <NumberSeries {...c} />, branches: c => <Branches {...c} />, companyprofile: c => <CompanyProfile {...c} />, newcompany: c => <NewCompany {...c} />, receivables: c => <Ageing {...c} side="receivable" />, payables: c => <Ageing {...c} side="payable" />,
  consolidation: c => <Consolidation {...c} />,
  myclients: c => <MyClients {...c} />,
  companyusers: c => <CompanyUsers {...c} />,
  addons: c => <Addons {...c} />,
  vendors: c => <VendorScreens {...c} />,
  noticeai: c => <NoticeAssistant {...c} />,
  closemonth: c => <CloseMonth {...c} />,
  loanpack: c => <LoanPack {...c} />,
  benchmarks: c => <Benchmarks {...c} />,
  audittrail: c => <AuditTrail {...c} />,
  changepassword: c => <ChangePassword {...c} />,
  migrate: c => <Migrate {...c} />,
  msme: c => <MsmeScreens {...c} />,
  travel: c => <TravelScreens {...c} />,
  vansales: c => <VanSalesScreens {...c} />,
  helpdesk: c => <HelpdeskScreens {...c} />, tsx: c => <TimeGridScreens {...c} />,
  auditreport: c => <AuditReportScreens {...c} />,
  access: c => <AccessScreens {...c} />,
  careview: c => <CaReview {...c} />,
  mail: c => <MailScreens {...c} />,
  printtemplates: c => <PrintTemplates {...c} />,
};
// APP-01: /app/<key>/ is one app (shared/apps.ts). With no screen in the address it opens where that app starts
// (a module app's own start, e.g. PLM inside Production, else the first screen of its module).
const APP = typeof location !== 'undefined' ? appFromPath(location.pathname) : undefined;
if (APP && (!location.hash || location.hash === '#' || location.hash === '#/')) {
  const first = APP.module ? MENU.find(m => m.name === APP.module)?.groups[0]?.items.find(it => it.screen) : undefined;
  history.replaceState(null, '', location.pathname + location.search + (APP.kind === 'phone' ? '#/m' : APP.module && APP.start ? APP.start : first ? hashFor(first) : APP.start || '#/home'));
}
const parse = () => { const [, screen = 'apps', tab] = (location.hash || (snapshot() ? '#/progress' : '#/apps')).split('/'); return { screen, tab }; };

// A session that ends (30 minutes idle, signed out elsewhere, server restarted) makes every /api call answer 401:
// go back to the sign-in page instead of leaving each screen showing "401".
if (typeof window !== 'undefined' && !(window as any).__nm401) { (window as any).__nm401 = true; const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => { const r = await real(input, init);
    if (r.status === 401) { const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href);
      if (u.origin === location.origin && u.pathname.startsWith('/api/') && !/^\/api\/(auth|portal|vp|cp|first-run|health)/.test(u.pathname)) dispatchEvent(new Event('nm-signed-out')); }
    return r; }; }

function App() {
  const [route, setRoute] = useState(parse);
  // The published copy has no server: it shows embedded data without sign-in.
  const [me, setMe] = useState<Me | undefined>(snapshot() ? null : undefined);
  const check = () => fetch('/api/auth/me').then(r => r.ok ? r.json() : null).then(j => setMe(j ? { ...j.user, access: j.access } : false as any)).catch(() => setMe((offlineMe() || false) as any));   // EDN-03: no signal = open the phone app as the last person
  const [expired, setExpired] = useState(false);
  useEffect(() => { const f = () => setRoute(parse()); addEventListener('hashchange', f); startLive(); if (!snapshot()) check();
    const out = () => { setExpired(true); setMe(false as any); }; addEventListener('nm-signed-out', out); addEventListener('nm-password-changed', check);
    return () => { removeEventListener('hashchange', f); removeEventListener('nm-signed-out', out); }; }, []);
  if (route.screen === 'portal' && route.tab) return <CustomerPortal token={route.tab} />;
  if (route.screen === 'subscribe' && route.tab) return <SubscribePage pageKey={route.tab} />;
  if (route.screen === 'rent-book' && route.tab) return <RentBookPage pageKey={route.tab} />;
  if (route.screen === 'book' && route.tab) return <BookPage pageKey={route.tab} />;
  if (route.screen === 'my-booking' && route.tab) return <MyBooking token={route.tab} />;
  if (route.screen === 'supplier' && route.tab) return <SupplierPortal token={route.tab} />;
  if (route.screen === 'rfq' && route.tab) return <RfqQuote token={route.tab} />;
  if (route.screen === 'dealer' && route.tab) return <DealerPortal token={route.tab} />;
  if (route.screen === 'dealer-apply' && route.tab) return <DealerApply token={route.tab} />;
  if (route.screen === 'enquiry' && route.tab) return <EnquiryForm token={route.tab} />;
  if (route.screen === 'vendor') return <VendorApp />;
  if (route.screen === 'customer' || APP?.key === 'customer') return <CustomerApp />;   // CPT-01: the customer's own sign-in
  if (route.screen === 'customer-invite' && route.tab) return <CustomerInvite token={route.tab} />;
  if (route.screen === 'vendor-invite' && route.tab) return <VendorInvite token={route.tab} />;
  if (route.screen === 'pay' && route.tab) return <WaPayPage token={route.tab} />;
  if (route.screen === 'unsubscribe' && route.tab) return <Unsubscribe token={route.tab} />;
  if (route.screen === 'survey' && route.tab) return <SurveyPage token={route.tab} />;
  if (route.screen === 'signup' && route.tab) return <SignupPage token={route.tab} />;
  if (route.screen === 'confirm' && route.tab) return <ConfirmEmail token={route.tab} />;
  if (route.screen === 'supplier-register' && route.tab) return <SupplierRegister token={route.tab} />;
  if (route.screen === 'supplier-application' && route.tab) return <SupplierApplication token={route.tab} />;
  if (route.screen === 'help' && route.tab) return <HelpCentre token={route.tab} />;
  if (route.screen === 'help-me' && route.tab) return <HelpMe token={route.tab} />;
  if (route.screen === 'rate' && route.tab) return <RateTicket token={route.tab} />;
  if (me === undefined) return null;
  if ((me as any) === false) return <Login expired={expired} onDone={() => { setExpired(false); check(); }} />;
  const signOut = () => fetch('/api/auth/logout', { method: 'POST' }).then(() => setMe(false as any));
  // CON-01: the Numera Console (staff only; the screen itself checks) at #/console/<code>.
  if (route.screen === 'console' && me) return <Console me={me} tab={route.tab} onSignOut={signOut} />;
  // The phone app: at #/m, for staff and guard logins always, and on a phone's first screen.
  const phone = me && (route.screen === 'm' || (APP?.kind === 'phone' && route.screen !== 'console') || ['employee', 'guard'].includes(me.role || '') || (['home', 'apps'].includes(route.screen) && !location.hash && matchMedia('(max-width: 640px)').matches));
  if (phone && me) return <MobileApp me={me} tab={route.tab} onSignOut={signOut} app={APP?.kind === 'phone' ? APP : undefined} />;
  return <Shell key={me ? me.email : 'view'} route={route} screens={screens} me={me} onSignOut={signOut} />;
}
// Phone app: install as a home-screen app (needs https or localhost).
if (!snapshot() && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('/sw.js').catch(() => {});
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
