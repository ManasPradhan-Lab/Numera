// USR-02 Permission profiles: which menu area an API belongs to, which action a request is, and whether a profile
// allows it. Shared by the API (enforcement) and the screens (menus, profile editor). Pure: no database.
export const ACTIONS = [['v', 'View'], ['c', 'Create'], ['e', 'Edit'], ['d', 'Delete / Cancel'], ['a', 'Approve'], ['x', 'Export / Print']] as const;
export type Act = 'v' | 'c' | 'e' | 'd' | 'a' | 'x';
export type Perms = Record<string, string>;   // "Module" or "Module/Group" -> letters
export const MODULE_NAMES = ['Accounting', 'Finance', 'Sales', 'Purchase', 'Vendors', 'Helpdesk', 'Marketing', 'WhatsApp', 'Rental', 'eCommerce', 'Inventory', 'Fleet', 'ESG', 'Production', 'HRMS', 'Reports', 'Settings'] as const;
/** Modules added on 8 Dec 2026: their APIs check the system role's reach even for people without a permission profile (BUG-99). */
export const ROLE_GUARDED = new Set(['Helpdesk', 'Sales/Subscriptions', 'Marketing', 'WhatsApp', 'Rental', 'eCommerce', 'Fleet', 'ESG', 'Production/Product Lifecycle', 'Sales/Customer Portal']);
export const BASE_ROLES = ['accountant', 'ca_reviewer', 'sales', 'purchase', 'store', 'viewer', 'guard', 'employee'] as const;

const ALL = 'vcedax';
/** What each system role can reach, by module (a profile on that role can only narrow it). */
export const ROLE_DEFAULTS: Record<string, Perms> = {
  owner: Object.fromEntries(MODULE_NAMES.map(m => [m, ALL])),
  accountant: { Accounting: ALL, Finance: ALL, Sales: ALL, Purchase: ALL, Vendors: ALL, Helpdesk: ALL, Marketing: ALL, WhatsApp: ALL, Rental: ALL, eCommerce: ALL, Inventory: ALL, Fleet: ALL, ESG: ALL, Production: ALL, HRMS: ALL, Reports: 'vx', Settings: 'vcex' },
  ca_reviewer: Object.fromEntries(MODULE_NAMES.map(m => [m, 'vx'])),
  sales: { Sales: 'vcedx', Helpdesk: 'vcedx', Marketing: 'vcedx', WhatsApp: 'vcedx', Rental: 'vcedx', eCommerce: 'vcedx', Inventory: 'v', Reports: 'vx' },
  purchase: { Purchase: 'vcedx', Vendors: 'vcedx', Inventory: 'v', Reports: 'vx' },
  store: { Inventory: 'vcedx', Rental: 'vce', eCommerce: 'v', Fleet: 'vce', Production: 'vce', Purchase: 'v', Reports: 'v' },
  viewer: { Reports: 'vx' },
  guard: { 'Inventory/Gate': 'vce' },
  employee: {},
};

/** /api/<first part> -> menu area. Keys missing here are not limited by profiles (the system role still applies). */
const AREA: Record<string, string> = {};
const put = (area: string, ...prefixes: string[]) => prefixes.forEach(p => { AREA[p] = area; });
put('Accounting/Vouchers', 'vouchers', 'voucher-templates');
put('Accounting/Masters', 'ledgers', 'groups', 'cost-centres', 'cost-categories', 'fx');
put('Accounting/Planning', 'budgets', 'recurring-journals', 'jobs');
put('Accounting/Fixed Assets', 'assets');
put('Accounting/Period', 'period', 'close', 'company-split');
put('Accounting/Banking', 'bank', 'epay');
put('Accounting/GST Returns', 'gst', 'itc', 'itc04', 'returns');
put('Accounting/GST Documents', 'einvoice', 'ewaybill');
put('Accounting/Tax Compliance', 'msme', 'compliance', 'radar');
put('Accounting/TDS and TCS', 'tds');
put('Finance/Treasury', 'treasury');
put('Finance/Costing and MIS', 'costing');
put('Finance/Capex', 'capex');
put('Finance/Internal Audit', 'audit');
put('Finance/Secretarial', 'cs');
put('Finance/Documents', 'documents');
put('Sales/Documents', 'invoices', 'orders', 'recurring');
put('Sales/Masters', 'price-lists', 'schemes', 'print-templates', 'salesmen', 'beats');
put('Sales/POS', 'pos');
put('Sales/CRM', 'crm', 'leads');
put('Sales/Projects', 'projects', 'timesheets');
put('Sales/Dealers', 'dealers', 'dms', 'field', 'dealer-orders', 'dealer-claims', 'dealer-schemes', 'dealer-returns', 'dealer-payments', 'dealer-applications', 'dealer-apply-link', 'dealers-summary', 'dealer-secondary');
put('Sales/Field Sales', 'van');
put('Sales/Service', 'service');
put('Sales/Subscriptions', 'subs');
put('Sales/Customer Portal', 'cportal');
put('Marketing', 'mkt');
put('WhatsApp', 'wa');
put('Rental', 'rent');
put('eCommerce', 'ecom');
put('Fleet', 'fleet');
put('ESG', 'esg');
put('Production/Product Lifecycle', 'plm');
put('Sales/Exports', 'exim');
put('Sales/Checks', 'margin');
put('Purchase/Documents', 'landed-costs', 'bills-of-entry');
put('Purchase/Sourcing', 'sourcing');
put('Purchase/Checks', 'suppliers');
put('Vendors', 'vms', 'vendors', 'vendor-logins', 'vendor-changes', 'vendor-queries', 'vendor-confirmations', 'vendor-asns', 'vendor-acks', 'vendor-portal');
put('Helpdesk', 'hd', 'tsx');
put('Inventory/Stock', 'stock', 'items', 'item-groups', 'godowns', 'kits', 'serials', 'reorder', 'season-events', 'inventory');
put('Inventory/Gate', 'visitors');
put('Inventory/Warehouse', 'warehouse');
put('Inventory/Logistics', 'logistics');
put('Production/Manufacturing', 'mfg', 'boms', 'production-orders', 'jobwork');
put('Production/Quality', 'qc');
put('Production/Maintenance', 'maintenance');
put('Production/Shop Floor', 'shopfloor');
put('HRMS', 'hr', 'hrms', 'people');
put('HRMS/Payroll', 'payroll');
put('HRMS/Claims', 'claims', 'travel', 'trips');
put('Reports/Books', 'reports', 'insights');
put('Reports/Financial', 'benchmarks', 'consolidation', 'loan-pack', 'cost-report');
put('Reports/Review', 'ca-review', 'audit-trail');
put('Reports/Outstanding', 'collections', 'reminders', 'interest', 'statements');
put('Settings', 'integrations', 'backups', 'import', 'migrate', 'export', 'number-series', 'custom-fields', 'custom', 'addons', 'mail', 'dsc', 'approval-rules', 'approval-delegates', 'branches', 'gst-registrations', 'settings', 'company');

/** Lists that many screens need to fill their drop-downs: readable with any profile. */
const SHARED_READ = new Set(['ledgers', 'groups', 'cost-centres', 'cost-categories', 'fx', 'items', 'item-groups', 'godowns', 'price-lists', 'salesmen', 'beats', 'print-templates',
  'number-series', 'custom-fields', 'custom', 'branches', 'gst-registrations', 'settings', 'company', 'vendors', 'projects', 'reports', 'people']);

export const areaOfPath = (path: string): string | null => { const m = /^\/api\/([a-z0-9-]+)/.exec(path); return m ? AREA[m[1]] ?? null : null; };

export function actionOf(method: string, path: string): Act {
  if (/\/(approve|reject|decide|sign-?off)(\/|$)/.test(path)) return 'a';
  if (method === 'DELETE' || /\/(cancel|void|reverse|revoke)(\/|$)/.test(path)) return 'd';
  if (/^\/api\/export(\/|$)/.test(path) || /\/(export|xlsx|csv|pdf|print)(\/|$)/.test(path)) return 'x';
  if (method === 'GET' || method === 'HEAD') return 'v';
  if (method === 'POST' && !/\/:[a-z_]+/i.test(path)) return 'c';
  return 'e';
}

/** Letters a profile gives on an area: the group's own entry, else its module's. */
export function lettersFor(perms: Perms, area: string): string {
  if (area in perms) return perms[area] || '';
  const mod = area.split('/')[0];
  return perms[mod] || '';
}
export const can = (perms: Perms, area: string, act: Act) => lettersFor(perms, area).includes(act);

/** null when the profile allows the request; else the reason. Paths not in the map are not limited here. */
/** For people without a profile: the system role's reach, checked only on the modules in ROLE_GUARDED. */
export function checkRole(role: string, method: string, path: string): string | null {
  const area = areaOfPath(path); if (!area || !(ROLE_GUARDED.has(area) || ROLE_GUARDED.has(area.split('/')[0]))) return null;
  const ceil = ROLE_DEFAULTS[role]; if (!ceil) return null;
  // reach only: the module's own rules (named approvers, own-entry checks) decide the finer actions
  if (lettersFor(ceil, area) || role === 'viewer') return null;   // viewer: the module's own rules (read-only unless a team member)
  return `Your role (${role}) does not reach ${area.replace('/', ' › ')}`;
}
export function checkRequest(perms: Perms, method: string, path: string): string | null {
  const area = areaOfPath(path); if (!area) return null;
  const act = actionOf(method, path);
  if (act === 'v' && SHARED_READ.has(/^\/api\/([a-z0-9-]+)/.exec(path)![1])) return null;
  if (can(perms, area, act)) return null;
  const word = ACTIONS.find(a => a[0] === act)![1].toLowerCase();
  return `Your permission profile does not allow ${word} in ${area.replace('/', ' › ')}`;
}

/** Keep only letters the base role allows (a profile narrows, never widens). */
export function clampToRole(perms: Perms, base: string): Perms {
  const ceil = ROLE_DEFAULTS[base] || {};
  const out: Perms = {};
  for (const [k, v] of Object.entries(perms)) {
    const top = lettersFor(ceil, k) || (Object.keys(ceil).some(c => c.startsWith(k + '/')) ? lettersFor(ceil, Object.keys(ceil).find(c => c.startsWith(k + '/'))!) : '');
    out[k] = ALL.split('').filter(l => String(v).includes(l) && top.includes(l)).join('');
  }
  return out;
}
