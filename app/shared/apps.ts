// APP-01 One link per app. Each app opens at /app/<key>/ and installs on a phone or computer as its own app
// (own name, icon and colour), while all of them run the same Numera code and share one sign-in per device.
//  - phone apps open the phone app (#/m) with only that app's tabs;
//  - module apps open the full screens with only that module in the top menu;
//  - erp opens everything; console, supplier and customer open their own sign-in pages.
// Used by the API (page and manifest at /app/<key>/), the screens (what to show) and scripts/apps-xlsx.ts (the list).
export type AppKind = 'phone' | 'module' | 'web' | 'portal';
export type AppDef = {
  key: string; name: string; short: string; kind: AppKind;
  color: string;            // icon background and theme colour
  who: string;              // who uses it
  what: string;             // what it is for (manifest description)
  tabs?: string[];          // phone apps: the tabs shown (from the phone app's tabs)
  main?: string;            // phone apps: the tab the app is about (a note is shown when the login does not have it)
  module?: string;          // module apps: the top menu module (web/src/lib/menu.ts)
  start?: string;           // web apps: where it opens
  login: string;            // demo sign-in to try it (see DEMO_USERS)
};

export const APPS: AppDef[] = [
  // Phone apps (the #/m phone app, one per job)
  { key: 'owner', name: 'Numera Owner', short: 'Owner', kind: 'phone', color: '#0B1220', who: 'Owner, directors', what: "The day's figures, approvals, quick entries and Ask on the phone.", login: 'owner@numera.ai' },
  { key: 'accountant', name: 'Numera Accounts', short: 'Accounts', kind: 'phone', color: '#1F63E0', who: 'Accountants', what: 'Approve entries, add sales, money in and out, bill photos, Ask.', tabs: ['home', 'approve', 'add', 'ask', 'me'], main: 'add', login: 'accounts@numera.ai' },
  { key: 'salesman', name: 'Numera Sales', short: 'Sales', kind: 'phone', color: '#0E7C66', who: 'Salesmen, van sales', what: 'Day beat, van sales, quick sales, leads and approvals.', tabs: ['home', 'beat', 'leads', 'approve', 'me'], main: 'beat', login: 'sales@numera.ai' },
  { key: 'store', name: 'Numera Store', short: 'Store', kind: 'phone', color: '#B4561B', who: 'Store keepers, rental yard', what: 'Stock look-up, goods on hire out and back, approvals.', tabs: ['home', 'stock', 'hire', 'approve', 'me'], main: 'stock', login: 'store@numera.ai' },
  { key: 'employee', name: 'Numera Me', short: 'Numera Me', kind: 'phone', color: '#6D3FC0', who: 'Every employee', what: 'Payslips, leave, attendance, expense and travel claims; team approvals for managers.', tabs: ['home', 'approve', 'me'], main: 'me', login: 'employee@numera.ai' },
  { key: 'gate', name: 'Numera Gate', short: 'Gate', kind: 'phone', color: '#9A2A2A', who: 'Security guards, front desk', what: 'Visitor register, gate passes, vehicles in and out.', tabs: ['home', 'gate', 'me'], main: 'gate', login: 'gate@numera.ai' },
  { key: 'driver', name: 'Numera Driver', short: 'Driver', kind: 'phone', color: '#2E6B2E', who: 'Drivers', what: 'Trips, fuel, expenses, vehicle checks and defects from the road.', tabs: ['home', 'drive', 'me'], main: 'drive', login: 'driver@numera.ai' },
  // Full web app and one app per module (sellable alone or in bundles)
  { key: 'erp', name: 'Numera ERP', short: 'Numera', kind: 'web', color: '#0B1220', who: 'Office staff (all modules)', what: 'All of Numera: accounting, GST, sales, purchase, stock, HRMS and every module.', start: '#/home', login: 'owner@numera.ai' },
  { key: 'accounting', name: 'Numera Accounting', short: 'Accounting', kind: 'module', module: 'Accounting', color: '#1F63E0', who: 'Accountants', what: 'Vouchers, ledgers, banking, GST returns, e-invoice, TDS and period close.', login: 'accounts@numera.ai' },
  { key: 'finance', name: 'Numera Finance', short: 'Finance', kind: 'module', module: 'Finance', color: '#164A9E', who: 'Finance team, CFO', what: 'Treasury and borrowings, costing and MIS, capex, internal audit, secretarial.', login: 'accounts@numera.ai' },
  { key: 'sales', name: 'Numera Sales Office', short: 'Sales Office', kind: 'module', module: 'Sales', color: '#0E7C66', who: 'Sales office, CRM', what: 'Quotations, orders, invoices, POS, CRM, dealers, service, subscriptions, exports.', login: 'sales@numera.ai' },
  { key: 'purchase', name: 'Numera Purchase', short: 'Purchase', kind: 'module', module: 'Purchase', color: '#7A5A12', who: 'Purchase team', what: 'Indents, sourcing, purchase orders, bills and imports.', login: 'purchase@numera.ai' },
  { key: 'vendors', name: 'Numera Vendors', short: 'Vendors', kind: 'module', module: 'Vendors', color: '#5B4B8A', who: 'Purchase and accounts', what: 'Vendor management: onboarding, compliance, invoices, matching, tenders, auctions, pay runs.', login: 'purchase@numera.ai' },
  { key: 'helpdesk', name: 'Numera Helpdesk', short: 'Helpdesk', kind: 'module', module: 'Helpdesk', color: '#0F7A8A', who: 'Support team', what: 'Tickets, help centre, SLAs, timesheets.', login: 'helpdesk@numera.ai' },
  { key: 'marketing', name: 'Numera Marketing', short: 'Marketing', kind: 'module', module: 'Marketing', color: '#B0306A', who: 'Marketing team', what: 'Campaigns, journeys, audiences and surveys.', login: 'marketing@numera.ai' },
  { key: 'rental', name: 'Numera Rental', short: 'Rental', kind: 'module', module: 'Rental', color: '#B4561B', who: 'Rental desk', what: 'Equipment on hire: bookings, moves, deposits, billing.', login: 'store@numera.ai' },
  { key: 'inventory', name: 'Numera Inventory', short: 'Inventory', kind: 'module', module: 'Inventory', color: '#8A5A00', who: 'Store, warehouse, gate office', what: 'Items, stock, warehouse, gate, logistics.', login: 'store@numera.ai' },
  { key: 'ecommerce', name: 'Numera eCommerce', short: 'eCommerce', kind: 'module', module: 'eCommerce', color: '#C2410C', who: 'Online sales team, accounts', what: 'Amazon, Flipkart, Meesho, Shopify and WooCommerce orders, stock, returns, payouts and TCS into the books.', login: 'ecommerce@numera.ai' },
  { key: 'fleet', name: 'Numera Fleet', short: 'Fleet', kind: 'module', module: 'Fleet', color: '#2E6B2E', who: 'Fleet manager', what: 'Vehicles, drivers, documents, fuel, trips, service and fleet costs.', login: 'fleet@numera.ai' },
  { key: 'plm', name: 'Numera PLM', short: 'PLM', kind: 'module', module: 'Production', color: '#2F5D8A', who: 'Design and engineering', what: 'Parts, BOM revisions, drawings, change requests and engineering change orders with approvals and impact, beside production.', start: '#/plm/PLD1', login: 'store@numera.ai' },
  { key: 'esg', name: 'Numera ESG', short: 'ESG', kind: 'module', module: 'ESG', color: '#1E7A4C', who: 'Sustainability and compliance team, CFO', what: 'Emissions, energy, water, waste, people and safety, governance; SEBI BRSR and BRSR Core; MSME ESG scorecard.', login: 'esg@numera.ai' },
  { key: 'appointments', name: 'Numera Appointments', short: 'Appointments', kind: 'module', module: 'Sales', color: '#0F766E', who: 'Front desk, clinics, salons, service centres, consultants', what: 'Online booking page, calendar by staff, rooms and resources, WhatsApp and e-mail reminders, pay while booking, GST invoice after the visit.', start: '#/apt/ADB1', login: 'sales@numera.ai' },
  { key: 'staffplan', name: 'Numera Staff Planning', short: 'Planning', kind: 'module', module: 'HRMS', color: '#7C3AED', who: 'Operations and HR managers, staff', what: 'Weekly shift plans across projects, helpdesk, service and rental crews; leave and weekly-off aware; open shifts, swaps, publish on WhatsApp.', start: '#/pln/SPB1', login: 'hrms@numera.ai' },
  { key: 'tenders', name: 'Numera Tenders', short: 'Tenders', kind: 'module', module: 'Tenders', color: '#8A3B12', who: 'Tender and government sales team', what: 'GeM, CPPP and state tenders: finder, bids, EMD and performance security, GeM orders, CRAC and government payments.', login: 'tenders@numera.ai' },
  { key: 'compliance', name: 'Numera Compliance', short: 'Compliance', kind: 'module', module: 'Compliance', color: '#8A2D3B', who: 'Compliance, admin, HR and plant heads', what: 'Licences and renewals (factory, pollution, FSSAI, fire, trade and more by site: expiry alerts, renewals, documents, fees to the books, returns and inspections) and labour law compliance.', start: '#/licences/LID1', login: 'compliance@numera.ai' },
  { key: 'production', name: 'Numera Production', short: 'Production', kind: 'module', module: 'Production', color: '#5A5A5A', who: 'Production, quality, maintenance', what: 'BOMs, production, shop floor, quality and plant maintenance.', login: 'store@numera.ai' },
  { key: 'hrms', name: 'Numera HRMS', short: 'HRMS', kind: 'module', module: 'HRMS', color: '#6D3FC0', who: 'HR and payroll team', what: 'Employees, attendance, shifts, leave, payroll, F&F, hiring and appraisals.', login: 'hrms@numera.ai' },
  { key: 'reports', name: 'Numera Reports', short: 'Reports', kind: 'module', module: 'Reports', color: '#334155', who: 'Management, auditors', what: 'Reports, analytics, report builder and the CA review checklist.', login: 'auditor@numera.ai' },
  // Separate sign-ins
  { key: 'console', name: 'Numera Console', short: 'Console', kind: 'web', color: '#111827', who: 'Numera staff', what: 'Customers, companies, module activation, trials and demos.', start: '#/console', login: 'owner@numera.ai' },
  { key: 'supplier', name: 'Numera Supplier Portal', short: 'Suppliers', kind: 'portal', color: '#5B4B8A', who: "Suppliers' staff", what: 'Purchase orders to accept, dispatch notices, bills, payments and balance confirmations.', start: '#/vendor', login: 'supplier@numera.ai' },
  { key: 'customer', name: 'Numera Customer Portal', short: 'Customers', kind: 'portal', color: '#0E7C66', who: "Customers' staff", what: 'Invoices, statement and ageing, pay online, quotations and orders, Form 16A, disputes, support tickets, subscriptions and hires.', start: '#/customer', login: 'customer@numera.ai' },
];
export const appByKey = (k?: string | null) => APPS.find(a => a.key === k);
/** The app a page address belongs to: /app/<key>/... */
export const appFromPath = (path: string) => appByKey(/^\/app\/([a-z-]+)/.exec(path)?.[1]);

/** Demo sign-ins (Manas, 8 Dec 2026): one per job and module, only the ones needed. Added by db:migrate to the demo company.
 *  role = system role; profile = permission profile narrowing it to one module; link = what the login is linked to. */
export type DemoUser = { email: string; name: string; role: string; profile?: { name: string; perms: Record<string, string> }; link?: 'employee' | 'driver' | 'salesman' | 'vendor' | 'customer'; console?: boolean; apps: string };
export const DEMO_USERS: DemoUser[] = [
  { email: 'owner@numera.ai', name: 'Rajesh Sharma', role: 'owner', console: true, apps: 'Owner phone app, ERP, every module, Console' },
  { email: 'accounts@numera.ai', name: 'Anita Desai', role: 'accountant', apps: 'Accounts phone app, Accounting, Finance' },
  { email: 'hrms@numera.ai', name: 'Priya Nair', role: 'accountant', profile: { name: 'Demo: HRMS only', perms: { HRMS: 'vcedax', Reports: 'vx' } }, apps: 'HRMS, Staff Planning' },
  { email: 'sales@numera.ai', name: 'Vikram Singh', role: 'sales', link: 'salesman', apps: 'Sales phone app, Sales Office, Appointments' },
  { email: 'purchase@numera.ai', name: 'Suresh Patil', role: 'purchase', apps: 'Purchase, Vendors' },
  { email: 'store@numera.ai', name: 'Mohan Das', role: 'store', apps: 'Store phone app, Inventory, Rental, Production, PLM' },
  { email: 'helpdesk@numera.ai', name: 'Neha Gupta', role: 'sales', profile: { name: 'Demo: Helpdesk only', perms: { Helpdesk: 'vcedx', Reports: 'v' } }, apps: 'Helpdesk' },
  { email: 'marketing@numera.ai', name: 'Kavya Iyer', role: 'accountant', profile: { name: 'Demo: Marketing only', perms: { Marketing: 'vcedax', Reports: 'vx' } }, apps: 'Marketing' },
  { email: 'fleet@numera.ai', name: 'Arjun Mehta', role: 'accountant', profile: { name: 'Demo: Fleet only', perms: { Fleet: 'vcedax', Reports: 'vx' } }, apps: 'Fleet' },
  { email: 'ecommerce@numera.ai', name: 'Pooja Menon', role: 'accountant', profile: { name: 'Demo: eCommerce only', perms: { eCommerce: 'vcedax', Reports: 'vx' } }, apps: 'eCommerce' },
  { email: 'esg@numera.ai', name: 'Meera Kulkarni', role: 'accountant', profile: { name: 'Demo: ESG only', perms: { ESG: 'vcedax', Reports: 'vx' } }, apps: 'ESG' },
  { email: 'tenders@numera.ai', name: 'Kavita Menon', role: 'sales', profile: { name: 'Demo: Tenders only', perms: { Tenders: 'vcedax', Reports: 'vx' } }, apps: 'Tenders' },
  { email: 'compliance@numera.ai', name: 'Sunil Rao', role: 'accountant', profile: { name: 'Demo: Compliance only', perms: { Compliance: 'vcedax', HRMS: 'v', Reports: 'vx' } }, apps: 'Compliance' },
  { email: 'auditor@numera.ai', name: 'CA Rohit Jain', role: 'ca_reviewer', apps: 'Reports, read-only everything' },
  { email: 'employee@numera.ai', name: 'Amit Verma', role: 'employee', link: 'employee', apps: 'Numera Me phone app, My Schedule (SPY1)' },
  { email: 'gate@numera.ai', name: 'Ramesh Yadav', role: 'guard', apps: 'Gate phone app' },
  { email: 'driver@numera.ai', name: 'Sanjay Pawar', role: 'employee', link: 'driver', apps: 'Driver phone app' },
  { email: 'supplier@numera.ai', name: 'Kiran Joshi', role: 'vendor', link: 'vendor', apps: 'Supplier Portal (its own sign-in)' },
  { email: 'customer@numera.ai', name: 'Anil Kulkarni', role: 'customer', link: 'customer', apps: 'Customer Portal (its own sign-in)' },
];
/** Default password of the demo sign-ins (Manas asked for it); DEMO_USERS_PASSWORD on the host overrides it. */
export const DEMO_USERS_PASSWORD = 'myP@ssw0rd';
