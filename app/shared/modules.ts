// CON-03 Module activation: the parts of Numera a company can have switched on or off from the Console.
// Shared by the API (blocks the owned /api paths of a switched-off module), the screens (menus, search, the phone app)
// and the Console grid. A module is a set of menu groups ("Top/Group" as in web/src/lib/menu.ts); "core" is always on.
// A missing company_module row means ON, so companies made before this existed keep everything.
export type ModuleDef = {
  key: string; name: string; area: string; about: string;
  groups: string[];              // menu groups ("Top/Group") that belong to this module
  api?: string[];                // /api path prefixes only this module's screens use (blocked when it is off)
  needs?: string[];              // modules that must be on for this one to work
  core?: boolean;                // always on, cannot be switched off
};

export const MODULE_DEFS: ModuleDef[] = [
  { key: 'core', name: 'Accounting Core', area: 'Accounting', core: true, about: 'Vouchers, ledgers, period close, books and financial reports, outstanding, settings',
    groups: ['Accounting/Vouchers', 'Accounting/From Paper', 'Accounting/Masters', 'Accounting/Period', 'Reports/Ask', 'Reports/Books', 'Reports/Financial', 'Reports/Custom', 'Reports/Review', 'Reports/Outstanding', 'Settings/Setup', 'Settings/Practice', 'Settings/Users and Access'] },
  { key: 'banking', name: 'Banking', area: 'Accounting', about: 'Bank reconciliation, statements, cheques, post-dated cheques, e-payments',
    groups: ['Accounting/Banking'], api: ['/api/bank/reco', '/api/bank/statement', '/api/bank/cheque', '/api/bank/cheques', '/api/bank/pdc', '/api/epay'] },
  { key: 'bankfeeds', name: 'Bank Feeds and UPI', area: 'Accounting', about: 'Bank feeds from statement files of 24 Indian banks, MT940, CAMT.053, Account Aggregator consents and data, pushes by API; balance checks; bank rules; UPI IDs, UPI collections fitted to invoices, UPI links and QR; payment gateway settlements with MDR and GST',
    groups: ['Accounting/Bank Feeds and UPI'], api: ['/api/bfu'], needs: ['banking'] },
  { key: 'gst', name: 'GST Returns and e-Invoice', area: 'Accounting', about: 'GSTR-1, 3B, 2B match, IMS, ITC register, GSTR-9, e-invoice, e-way bill',
    groups: ['Accounting/GST Returns', 'Accounting/GST Documents'], api: ['/api/gst/gstr1', '/api/gst/gstr3b', '/api/gst/gstr2b', '/api/gst/gstr9', '/api/gst/ims', '/api/gst/itc-register', '/api/gst/checks', '/api/gst/cmp08', '/api/gst/qrmp', '/api/gst/audit', '/api/einvoice', '/api/ewaybill', '/api/itc04'] },
  { key: 'compliance', name: 'Tax Compliance', area: 'Accounting', about: 'MSME payments and 43B(h), compliance calendar and radar, GST notices',
    groups: ['Accounting/Tax Compliance'], api: ['/api/msme', '/api/compliance', '/api/radar', '/api/gst/notices', '/api/gst/notice-ai'] },
  { key: 'licences', name: 'Licences and Renewals', area: 'Compliance', about: 'Factory licence, pollution consents, FSSAI, fire NOC, trade, shops, IEC, BIS, drug, legal metrology, CLRA and more: register by site, expiry alerts and reminders, document vault, renewal workflow, fees and penalties to the books, licence returns and conditions, inspections and notices, compliance score',
    groups: ['Compliance/Licences and Renewals'], api: ['/api/lic'] },
  { key: 'labour', name: 'Labour Law Compliance', area: 'Compliance', about: 'Labour codes checks, establishments and registrations, minimum wages, statutory registers, contract labour, bonus, gratuity, maternity, accidents, inspections, labour returns',
    groups: ['Compliance/Labour Laws', 'Compliance/Labour Registers'], api: ['/api/labour'], needs: ['hrms'] },
  { key: 'tds', name: 'TDS and TCS', area: 'Accounting', about: 'Deduction register, challans, returns and certificates',
    groups: ['Accounting/TDS and TCS'], api: ['/api/tds/register', '/api/tds/deposits', '/api/tds/challans', '/api/tds/statement', '/api/tds/certificates', '/api/tds/certs', '/api/tds/limits'] },
  { key: 'planning', name: 'Budgets and Planning', area: 'Accounting', about: 'Budgets, recurring and deferred entries, job costing',
    groups: ['Accounting/Planning'], api: ['/api/budgets', '/api/recurring-journals', '/api/jobs'] },
  { key: 'assets', name: 'Fixed Assets', area: 'Accounting', about: 'Asset register, depreciation (books and income tax), schedule',
    groups: ['Accounting/Fixed Assets'], api: ['/api/assets/depreciation', '/api/assets/itblock', '/api/assets/schedule'] },

  { key: 'sales', name: 'Sales and Billing', area: 'Sales', about: 'Quotations, orders, challans, invoices, returns, price lists, schemes, templates',
    groups: ['Sales/Documents', 'Sales/Masters', 'Sales/Checks'], api: ['/api/recurring', '/api/price-lists', '/api/schemes', '/api/margin'] },
  { key: 'pos', name: 'POS Counter', area: 'Sales', about: 'Counter billing, shifts and day-end', groups: ['Sales/POS'], api: ['/api/pos'], needs: ['sales', 'inventory'] },
  { key: 'crm', name: 'CRM', area: 'Sales', about: 'Leads, pipeline, customer 360, tasks, campaigns, forecast', groups: ['Sales/CRM'], api: ['/api/crm', '/api/leads'] },
  { key: 'projects', name: 'Projects and Timesheets', area: 'Sales', about: 'Projects, tasks, timesheets, billing from time', groups: ['Sales/Projects'], api: ['/api/projects', '/api/timesheets'] },   // /api/people is shared (Helpdesk teams use it)
  { key: 'dealers', name: 'Dealer Management', area: 'Sales', about: 'Dealers, orders, secondary sales, schemes, claims, territories, dealer portal',
    groups: ['Sales/Dealers'], api: ['/api/dealers', '/api/dealers-summary', '/api/dealer-orders', '/api/dealer-claims', '/api/dealer-schemes', '/api/dealer-secondary', '/api/dealer-applications', '/api/dealer-apply-link', '/api/dealer-payments', '/api/dealer-returns', '/api/dms', '/api/field'], needs: ['sales'] },
  { key: 'fieldsales', name: 'Field and Van Sales', area: 'Sales', about: 'Salesmen with vans, van load and day-end, beat calls', groups: ['Sales/Field Sales'], api: ['/api/van'], needs: ['sales', 'inventory'] },
  { key: 'subscriptions', name: 'Subscriptions and Recurring Billing', area: 'Sales', about: 'Plans, add-ons, coupons, subscriptions with trials and renewals, billing runs', groups: ['Sales/Subscriptions'], api: ['/api/subs'], needs: ['sales'] },
  { key: 'customerportal', name: 'Customer Portal', area: 'Sales', about: 'Customer sign-ins; invoices, statement and ageing; pay online through a gateway; accept quotations; Form 16A, balance confirmations and disputes; subscriptions, rentals and tickets in one place',
    groups: ['Sales/Customer Portal'], api: ['/api/cportal'], needs: ['sales'] },
  { key: 'appointments', name: 'Appointments', area: 'Sales', about: 'Appointment types with price and GST, staff and rooms, weekly hours and time off, public booking page, move or cancel by link, WhatsApp and e-mail confirmations and reminders, pay while booking, desk calendar, check-in, GST invoice, reports',
    groups: ['Sales/Appointments'], api: ['/api/apt'] },
  { key: 'service', name: 'Service and Warranty', area: 'Sales', about: 'AMC contracts, warranty, service tickets, complaints and CAPA', groups: ['Sales/Service'], api: ['/api/service'] },
  { key: 'exim', name: 'Exports and Imports', area: 'Sales', about: 'Shipping bills, LUT, export incentives, foreign payments, licences', groups: ['Sales/Exports'], api: ['/api/exim'] },

  { key: 'helpdesk', name: 'Helpdesk', area: 'Helpdesk', about: 'Ticket inbox, help centre and customer ticket links, e-mail and WhatsApp intake, knowledge base, satisfaction ratings and reports, support plans and billing of ticket time, SLA policies on working hours, rules, canned replies, teams',
    groups: ['Helpdesk/Tickets', 'Helpdesk/Knowledge Base', 'Helpdesk/Billing', 'Helpdesk/Reports', 'Helpdesk/SLA and Automation'], api: ['/api/hd', '/api/hd-portal'] },
  { key: 'timesheets', name: 'Timesheets', area: 'Helpdesk', about: 'Weekly timesheet across projects, tickets and activities, timers, submit and approve weeks, utilisation', groups: ['Helpdesk/Timesheets'], api: ['/api/tsx'] },

  { key: 'rental', name: 'Equipment Rental', area: 'Rental', about: 'Rental items and units, rates, quotes and bookings with availability, deliveries and returns, deposits, rent billing with GST, utilisation',
    groups: ['Rental/Bookings', 'Rental/Operations', 'Rental/Billing', 'Rental/Assets', 'Rental/Reports'], api: ['/api/rent'] },

  { key: 'marketing', name: 'Marketing', area: 'Marketing', about: 'Contacts, lists and segments, consent, templates, email/SMS/WhatsApp campaigns, journeys, surveys and forms',
    groups: ['Marketing/Audience', 'Marketing/Campaigns', 'Marketing/Automation', 'Marketing/Surveys and Forms', 'Marketing/Reports', 'Marketing/Setup'], api: ['/api/mkt'] },

  { key: 'whatsapp', name: 'WhatsApp Business', area: 'WhatsApp', about: 'One WhatsApp service for every module: team inbox, invoices, reminders, payslips, approvals and codes on WhatsApp, templates with Meta approval, opt-ins, chat orders and payment links, auto-replies and self-service bot, delivery and cost reports',
    groups: ['WhatsApp/Inbox', 'WhatsApp/Commerce', 'WhatsApp/Audience', 'WhatsApp/Automation', 'WhatsApp/Reports', 'WhatsApp/Setup'], api: ['/api/wa'] },

  { key: 'purchase', name: 'Purchase', area: 'Purchase', about: 'Purchase orders, goods receipt, bills, returns, landed cost, bill of entry, supplier scores',
    groups: ['Purchase/Documents', 'Purchase/Checks'], api: ['/api/landed-costs', '/api/bills-of-entry', '/api/suppliers/scores'] },
  { key: 'sourcing', name: 'Sourcing', area: 'Purchase', about: 'RFQs, quote comparison, rate and vendor contracts', groups: ['Purchase/Sourcing'], api: ['/api/sourcing'], needs: ['purchase'] },
  { key: 'vendors', name: 'Vendor Management', area: 'Vendors', about: 'Supplier onboarding, compliance, invoices, 3-way match, tenders, auctions, payment runs, vendor portal',
    groups: ['Vendors/Supplier Onboarding', 'Vendors/Compliance and Risk', 'Vendors/Invoices', 'Vendors/Tenders and Auctions', 'Vendors/Payables', 'Vendors/Performance', 'Vendors/Vendor Master', 'Vendors/Vendor Portal'],
    api: ['/api/vms', '/api/vendors', '/api/vendor-acks', '/api/vendor-asns', '/api/vendor-changes', '/api/vendor-confirmations', '/api/vendor-logins', '/api/vendor-portal', '/api/vendor-queries'], needs: ['purchase'] },

  { key: 'inventory', name: 'Inventory', area: 'Inventory', about: 'Items and godowns screens, stock summary, transfers, journals, counts, reorder, expiry, serials, kits',
    groups: ['Inventory/Stock'], api: ['/api/kits', '/api/reorder', '/api/season-events', '/api/inventory', '/api/stock/ageing', '/api/stock/count-sheet', '/api/stock/counts', '/api/stock/expiry', '/api/stock/movement', '/api/stock/reorder', '/api/stock/transfers', '/api/stock/journals'] },
  { key: 'gate', name: 'Gate and Visitors', area: 'Inventory', about: 'Visitor register and gate kiosk', groups: ['Inventory/Gate'], api: ['/api/visitors'] },
  { key: 'warehouse', name: 'Warehouse', area: 'Inventory', about: 'Bins, put-away, pick lists, pack and dispatch', groups: ['Inventory/Warehouse'], api: ['/api/warehouse'], needs: ['inventory'] },
  { key: 'logistics', name: 'Logistics', area: 'Inventory', about: 'Transporters, freight bills, dispatch planning, proof of delivery', groups: ['Inventory/Logistics'], api: ['/api/logistics'] },

  { key: 'fleet', name: 'Fleet', area: 'Fleet', about: 'Vehicles, drivers, renewals, challans and claims, fuel and mileage, trips and tolls, service, tyres, cost per km, driver phone',
    groups: ['Fleet/Overview', 'Fleet/Vehicles', 'Fleet/Renewals', 'Fleet/Trips and Fuel', 'Fleet/Service and Tyres', 'Fleet/Costs'], api: ['/api/fleet'] },

  { key: 'ecommerce', name: 'eCommerce Sync', area: 'eCommerce', about: 'Amazon, Flipkart, Meesho, Shopify and WooCommerce orders, stock, returns, payouts, GST TCS and TDS reconciliation into the books',
    groups: ['eCommerce/Overview', 'eCommerce/Channels', 'eCommerce/Orders', 'eCommerce/Payments', 'eCommerce/Tax'], api: ['/api/ecom'] },
  { key: 'esg', name: 'ESG and BRSR', area: 'ESG', about: 'Emissions (Scope 1, 2, 3), energy, water, waste, workforce and safety, governance register, value chain, SEBI BRSR and BRSR Core, MSME ESG scorecard, targets',
    groups: ['ESG/Overview', 'ESG/Environment', 'ESG/Social and Governance', 'ESG/Reports', 'ESG/Setup'], api: ['/api/esg'] },
  { key: 'tenders', name: 'Government Tenders (GeM)', area: 'Tenders', about: 'GeM, CPPP and state e-procurement tenders: finder and watch-lists, bids with go/no-go, checklist, price build-up and results, EMD and performance security, GeM orders and consignees, CRAC and government payments, bid document library',
    groups: ['Tenders/Overview', 'Tenders/Bidding', 'Tenders/Bank Security', 'Tenders/Orders and Payments', 'Tenders/Setup'], api: ['/api/tenders'] },

  { key: 'manufacturing', name: 'Manufacturing', area: 'Production', about: 'Bills of material, production orders, material planning, WIP, job work, scrap',
    groups: ['Production/Manufacturing'], api: ['/api/production-orders', '/api/mfg', '/api/jobwork'], needs: ['inventory'] },
  { key: 'plm', name: 'Product Lifecycle (PLM)', area: 'Production', about: 'Parts with lifecycle and revisions, BOM revisions, drawings and documents with check-out, change requests, engineering change orders with approvals, change impact on production, stock and cost',
    groups: ['Production/Product Lifecycle', 'Production/Engineering Changes'], api: ['/api/plm'] },
  { key: 'quality', name: 'Quality', area: 'Production', about: 'Inspections, inspection plans, rejection analysis', groups: ['Production/Quality'], api: ['/api/qc'], needs: ['inventory'] },
  { key: 'maintenance', name: 'Plant Maintenance', area: 'Production', about: 'Machines, preventive maintenance, breakdowns, spares and downtime', groups: ['Production/Maintenance'], api: ['/api/maintenance'] },
  { key: 'shopfloor', name: 'Shop Floor', area: 'Production', about: 'Floor entry and machine efficiency (OEE)', groups: ['Production/Shop Floor'], api: ['/api/shopfloor'] },

  { key: 'treasury', name: 'Treasury', area: 'Finance', about: 'Loans and limits, drawing power, LCs and guarantees, FDs and investments', groups: ['Finance/Treasury'], api: ['/api/treasury'] },
  { key: 'loansubsidy', name: 'Loans and Subsidies', area: 'Finance', about: 'Government subsidies and incentives from eligible to received (capital subsidy, interest subvention, SGST reimbursement, power and stamp duty, PMEGP margin money, PLI) with their accounting, conditions and lock-ins; CGTMSE and other credit guarantees with annual fees; loan applications under Mudra, Stand-Up India and PMEGP booked into Treasury',
    groups: ['Finance/Loans and Subsidies'], api: ['/api/lns'], needs: ['treasury'] },
  { key: 'treds', name: 'TReDS', area: 'Finance', about: 'TReDS invoice discounting on RXIL, M1xchange, Invoicemart, C2treds and DTX: factoring units from open invoices, financier bids ranked by cost, financing posted without recourse, supplier units accepted and paid on the due date, MSME 45-day and buyer mandate checks',
    groups: ['Finance/TReDS'], api: ['/api/trd'] },
  { key: 'costing', name: 'Costing and MIS', area: 'Finance', about: 'Standard costing, plant and product profit, board MIS pack', groups: ['Finance/Costing and MIS'], api: ['/api/costing'] },
  { key: 'capex', name: 'Capex', area: 'Finance', about: 'Capex projects, budgets and capitalisation', groups: ['Finance/Capex'], api: ['/api/capex'], needs: ['assets'] },
  { key: 'audit', name: 'Internal Audit', area: 'Finance', about: 'Risks and controls, CARO 2020, duties check, audit queries', groups: ['Finance/Internal Audit'], api: ['/api/audit/caro', '/api/audit/controls', '/api/audit/duties', '/api/audit/queries', '/api/audit/summary'] },
  { key: 'secretarial', name: 'Company Secretarial', area: 'Finance', about: 'Meetings and minutes, statutory registers, MCA filings', groups: ['Finance/Secretarial'], api: ['/api/cs'] },
  { key: 'documents', name: 'Documents', area: 'Finance', about: 'Document vault with expiry reminders and approvals', groups: ['Finance/Documents'], api: ['/api/documents'] },

  { key: 'hrms', name: 'HRMS', area: 'HRMS', about: 'Employees, organisation, hiring, onboarding, attendance, leave, shifts, appraisals, training',
    groups: ['HRMS/People', 'HRMS/Hiring', 'HRMS/Time and Leave', 'HRMS/Performance'],
    api: ['/api/hrms', '/api/hr/attendance', '/api/hr/holidays', '/api/hr/leave-balance', '/api/hr/leave-types', '/api/hr/leaves', '/api/me/assets', '/api/me/att-requests', '/api/me/exit', '/api/me/letters', '/api/me/resign', '/api/me/trainings', '/api/me/leaves'] },
  { key: 'payroll', name: 'Payroll', area: 'HRMS', about: 'Payroll runs, salary structures, payslips, loans, PF, ESI, PT, salary TDS', groups: ['HRMS/Payroll', 'HRMS/Statutory'], api: ['/api/payroll', '/api/me/payslips'], needs: ['hrms'] },
  { key: 'staffplan', name: 'Staff Planning', area: 'HRMS', about: 'Planning board of shifts by person across projects, helpdesk teams, service tickets, rental bookings and the appointment desk; open shifts, templates, copy week, auto-plan, conflicts with leave, holidays, weekly off and the 48-hour week; publish on WhatsApp; my schedule, take, swap and drop; hours, cost and HR roster',
    groups: ['HRMS/Staff Planning'], api: ['/api/pln', '/api/me/schedule', '/api/me/shift-requests'] },
  { key: 'claims', name: 'Expense Claims and Travel', area: 'HRMS', about: 'Expense claims, trips and travel policy', groups: ['HRMS/Claims'], api: ['/api/claims', '/api/trips', '/api/travel', '/api/me/travel', '/api/me/expense-heads'], needs: ['hrms'] },
];

export const MODULE_BY_KEY: Record<string, ModuleDef> = Object.fromEntries(MODULE_DEFS.map(m => [m.key, m]));
export const TOGGLEABLE = MODULE_DEFS.filter(m => !m.core).map(m => m.key);

/** Which module a menu group ("Top/Group") belongs to; groups not listed are core. */
const GROUP_OWNER: Record<string, string> = {};
for (const m of MODULE_DEFS) for (const g of m.groups) GROUP_OWNER[g] = m.key;
export const moduleOfGroup = (top: string, group: string) => GROUP_OWNER[top + '/' + group] || 'core';

/** Modules that need `key` (directly or through another), so switching `key` off switches them off too. */
export function dependents(key: string): string[] {
  const out = new Set<string>(); let grew = true;
  while (grew) { grew = false; for (const m of MODULE_DEFS) if (!out.has(m.key) && (m.needs || []).some(n => n === key || out.has(n))) { out.add(m.key); grew = true; } }
  return [...out];
}
/** Modules `key` needs (directly or through another), so switching `key` on switches them on too. */
export function requirements(key: string): string[] {
  const out = new Set<string>(); const walk = (k: string) => { for (const n of MODULE_BY_KEY[k]?.needs || []) if (!out.has(n)) { out.add(n); walk(n); } }; walk(key); return [...out];
}
/** The effective set of switched-off modules: what was switched off plus anything that needs one of them. Core never. */
export function effectiveOff(off: Iterable<string>): string[] {
  const s = new Set<string>(); for (const k of off) if (MODULE_BY_KEY[k] && !MODULE_BY_KEY[k].core) { s.add(k); for (const d of dependents(k)) s.add(d); }
  return TOGGLEABLE.filter(k => s.has(k));
}
/** The menu groups ("Top/Group") hidden for a set of switched-off modules. */
export const groupsOff = (off: string[]) => off.flatMap(k => MODULE_BY_KEY[k]?.groups || []);

/** The switched-off module that owns an /api path, if any (longest matching prefix wins). */
const API_OWNERS = MODULE_DEFS.flatMap(m => (m.api || []).map(p => [p, m.key] as const)).sort((a, b) => b[0].length - a[0].length);
export function moduleOfApi(path: string): string | null {
  for (const [p, k] of API_OWNERS) if (path === p || path.startsWith(p + '/')) return k;
  return null;
}

/** Ready-made sets for new customers and the "apply set" button of the grid. */
export const PRESETS: { key: string; name: string; modules: string[] }[] = [
  { key: 'accounting', name: 'Accounting only', modules: ['banking', 'gst', 'compliance', 'tds', 'planning', 'assets', 'sales', 'purchase', 'inventory'] },
  { key: 'accounting_hrms', name: 'Accounting and HRMS', modules: ['banking', 'gst', 'compliance', 'tds', 'planning', 'assets', 'sales', 'purchase', 'inventory', 'hrms', 'payroll', 'claims', 'labour'] },
  { key: 'trading', name: 'Trading and distribution', modules: ['banking', 'gst', 'compliance', 'tds', 'planning', 'assets', 'sales', 'customerportal', 'pos', 'crm', 'dealers', 'fieldsales', 'whatsapp', 'tenders', 'purchase', 'sourcing', 'vendors', 'inventory', 'gate', 'warehouse', 'logistics', 'hrms', 'payroll', 'claims', 'labour', 'licences'] },
  { key: 'manufacturing', name: 'Manufacturing', modules: TOGGLEABLE.filter(k => !['pos', 'fieldsales', 'projects'].includes(k)) },
  { key: 'services', name: 'Services', modules: ['banking', 'gst', 'compliance', 'tds', 'planning', 'assets', 'sales', 'customerportal', 'crm', 'projects', 'service', 'tenders', 'helpdesk', 'timesheets', 'whatsapp', 'appointments', 'staffplan', 'purchase', 'hrms', 'payroll', 'claims', 'labour', 'documents'] },
  { key: 'rental', name: 'Equipment rental business', modules: ['banking', 'gst', 'compliance', 'tds', 'assets', 'sales', 'customerportal', 'rental', 'staffplan', 'inventory', 'hrms', 'payroll', 'claims', 'labour'] },
  { key: 'hrms_only', name: 'HRMS and payroll only', modules: ['hrms', 'payroll', 'claims', 'labour', 'staffplan'] },
  { key: 'appointments_only', name: 'Appointments and staff planning only', modules: ['appointments', 'staffplan', 'whatsapp', 'customerportal', 'sales'] },
  { key: 'everything', name: 'Everything', modules: [...TOGGLEABLE] },
];
