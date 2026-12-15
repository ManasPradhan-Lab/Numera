// LNC-01 App launcher: the home page after sign-in is a grid of app tiles (like a phone's home screen),
// so a user sees only the apps they have, and each app opens with only its own menu.
// A tile is a top menu (web/src/lib/menu.ts) or a few of its groups. Which tiles a user sees:
//  - the company has the module switched on (Console, shared/modules.ts -> groups_off from /api/auth/me), and
//  - the user's permission profile gives View on at least one screen in it (shared/access.ts).
// Every menu group belongs to exactly one tile (tests/launcher.test.ts checks this).
import { MODULES, CODES, type Module } from './menu.ts';

export type Tile = {
  key: string; name: string; about: string; cat: string;   // cat = section key (SECTIONS)
  menu: string;                 // top menu in menu.ts
  groups?: string[];            // only these groups of it (none = the whole menu)
  icon: string;                 // 24x24 line icon path (stroke = currentColor)
  start?: string;               // screen code it opens on (default: first built screen)
  href?: string;                // opens a page outside the shell instead (Console)
};

/** Sections of the launch pad (wireframe option A). wide = runs the full width; the others pair up two to a row.
 *  Section tints are theme.css tokens --sec-<key>-bg / --sec-<key>-fg. */
export const SECTIONS: { key: string; name: string; wide?: boolean }[] = [
  { key: 'fin', name: 'Finance', wide: true }, { key: 'sales', name: 'Sales', wide: true },
  { key: 'buy', name: 'Purchase and Vendors' }, { key: 'mkt', name: 'Marketing and Channels' },
  { key: 'ops', name: 'Inventory and Production', wide: true },
  { key: 'people', name: 'People' }, { key: 'svc', name: 'Services and Assets' },
  { key: 'comp', name: 'Compliance' }, { key: 'plat', name: 'Platform' }, { key: 'more', name: 'More Apps' },
];
export const CATS = SECTIONS.map(x => x.key);

const I = {
  pct: 'M5 19L19 5M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 8h6M9 11h6M11 8c3 0 3 6 0 6l4 3',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  pen: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  gate: 'M4 21V5h16v16M8 21V9h8v12',
  wh: 'M3 21V9l9-5 9 5v12M7 21v-8h10v8M7 17h10',
  check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  server: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7M8 11h7',
  tax: 'M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21zM9.5 14.5l5-5M10 10h.01M14 14h.01',
  bank: 'M3 9l9-5 9 5M5 9v9M10 9v9M14 9v9M19 9v9M3 20h18',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  cart: 'M3 4h2l2.4 11h11L21 7H6.2M9 20h.01M18 20h.01',
  people2: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M18 14a6 6 0 0 1 4 7',
  store: 'M4 9l1.5-5h13L20 9M4 9h16v11H4zM4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M10 20v-5h4v5',
  repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  wrench: 'M14.7 6.3a4 4 0 0 0 5 5L22 14l-8 8-2.3-2.3a4 4 0 0 0-5-5L2 10l8-8z',
  portal: 'M3 4h18v12H3zM8 20h8M12 16v4M7 9h4M7 12h7',
  headset: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4zM17 14h3v5h-3zM20 19a3 3 0 0 1-3 3h-4',
  clip: 'M9 3h6v3H9zM7 5H5v16h14V5h-2M8 12l2.5 2.5L16 9',
  truck: 'M2 6h11v10H2zM13 9h4l4 4v3h-8M6 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01',
  box: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10',
  handshake: 'M2 12l4-4 4 2 4-3 4 3 4-1M6 8v8l4 3 4-2 4 2 2-3M10 14l2 2M13 13l2 2',
  basket: 'M5 10h14l-1.5 10h-11zM9 10l3-6 3 6M9 14v3M15 14v3',
  car: 'M5 16l1.5-6h11L19 16M3 16h18v3H3zM7 19v2M17 19v2M7 13h.01M17 13h.01',
  key: 'M14 10a4 4 0 1 0-3 3.9L13 16h2v2h2v2h3v-3l-6.1-6.1A4 4 0 0 0 14 10z',
  factory: 'M3 21V10l5 3V10l5 3V10l5 3V4h3v17zM7 17h2M12 17h2M17 17h2',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
  person: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  wallet: 'M3 7h16v13H3zM3 7l12-4v4M16 13h.01',
  megaphone: 'M3 10v4h4l7 5V5L7 10zM17 9a3 3 0 0 1 0 6M7 14l1.5 6h2.5',
  chat: 'M21 12a8 8 0 0 1-11.8 7L3 21l2-5.4A8 8 0 1 1 21 12zM9 10h.01M12 10h.01M15 10h.01',
  leaf: 'M4 20c0-9 6-15 16-16-1 10-7 16-16 16zM4 20l9-9',
  report: 'M6 3h9l4 4v14H6zM9 17v-3M12 17v-6M15 17v-4',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .2-1.3-1.3L17 5l-3-1-1 2h-2L10 4 7 5l.3 2L6 8.3 4 8 3 11l2 1-2 1 1 3 2-.2 1.3 1.3L7 19l3 1 1-2h2l1 2 3-1-.3-2 1.3-1.3 2 .3 1-3z',
  dash: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  cal: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h3v3H8z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
};

export const TILES: Tile[] = [
  { key: 'accounting', name: 'Accounting', cat: 'fin', menu: 'Accounting', groups: ['Vouchers', 'From Paper', 'Masters', 'Planning', 'Fixed Assets', 'Period'], icon: I.book, about: 'Vouchers, ledgers, budgets, fixed assets, period close' },
  { key: 'banking', name: 'Banking', cat: 'fin', menu: 'Accounting', groups: ['Banking'], icon: I.bank, about: 'Bank reconciliation, statements, cheques, e-payments' },
  { key: 'bankfeeds', name: 'Bank Feeds and UPI', cat: 'fin', menu: 'Accounting', groups: ['Bank Feeds and UPI'], icon: I.bank, about: 'Bank feeds, Account Aggregator, rules, UPI collections, gateway payouts' },
  { key: 'gst', name: 'GST', cat: 'fin', menu: 'Accounting', groups: ['GST Returns', 'GST Documents'], icon: I.pct, about: 'GSTR-1, 3B, 2B match, IMS, GSTR-9, e-invoice, e-way bill' },
  { key: 'tds', name: 'TDS and TCS', cat: 'fin', menu: 'Accounting', groups: ['TDS and TCS'], icon: I.tax, about: 'Deductions, challans, returns, certificates' },
  { key: 'loansubsidy', name: 'Loans and Subsidies', cat: 'fin', menu: 'Finance', groups: ['Loans and Subsidies'], icon: I.coin, about: 'Subsidy claims, interest subvention, PMEGP, CGTMSE fees, loan applications' },
  { key: 'treds', name: 'TReDS', cat: 'fin', menu: 'Finance', groups: ['TReDS'], icon: I.coin, about: 'Invoice discounting: units, bids, financing, supplier dues' },
  { key: 'treasury', name: 'Treasury', cat: 'fin', menu: 'Finance', groups: ['Treasury'], icon: I.coin, about: 'Loans and limits, drawing power, LCs, FDs' },
  { key: 'costing', name: 'Costing and MIS', cat: 'fin', menu: 'Finance', groups: ['Costing and MIS'], icon: I.chart, about: 'Standard costing, plant and product profit, board MIS' },
  { key: 'capex', name: 'Capex', cat: 'fin', menu: 'Finance', groups: ['Capex'], icon: I.factory, about: 'Capex projects, budgets, capitalisation' },
  { key: 'audit', name: 'Internal Audit', cat: 'fin', menu: 'Finance', groups: ['Internal Audit'], icon: I.search, about: 'Risks and controls, CARO 2020, audit queries' },
  { key: 'secretarial', name: 'Secretarial', cat: 'fin', menu: 'Finance', groups: ['Secretarial'], icon: I.doc, about: 'Meetings and minutes, registers, MCA filings' },
  { key: 'documents', name: 'Documents', cat: 'fin', menu: 'Finance', groups: ['Documents'], icon: I.pen, about: 'Document vault, expiry reminders, approvals' },
  { key: 'crm', name: 'CRM', cat: 'sales', menu: 'Sales', groups: ['CRM'], icon: I.people2, about: 'Leads, pipeline, customer 360, tasks, forecast' },
  { key: 'sales', name: 'Sales', cat: 'sales', menu: 'Sales', groups: ['Documents', 'Masters', 'Checks'], icon: I.cart, about: 'Quotations, orders, challans, invoices, returns, price lists' },
  { key: 'pos', name: 'Point of Sale', cat: 'sales', menu: 'Sales', groups: ['POS'], icon: I.store, about: 'Counter billing, shifts and day-end' },
  { key: 'dealers', name: 'Dealers', cat: 'sales', menu: 'Sales', groups: ['Dealers', 'Field Sales'], icon: I.handshake, about: 'Dealers, orders, schemes, claims, field and van sales' },
  { key: 'appointments', name: 'Appointments', cat: 'sales', menu: 'Sales', groups: ['Appointments'], icon: I.cal, about: 'Online booking page, calendar, reminders, payments' },
  { key: 'service', name: 'Service and Warranty', cat: 'sales', menu: 'Sales', groups: ['Service'], icon: I.wrench, about: 'AMC, warranty, service tickets, complaints' },
  { key: 'exports', name: 'Exports', cat: 'sales', menu: 'Sales', groups: ['Exports'], icon: I.globe, about: 'Shipping bills, LUT, incentives, foreign payments' },
  { key: 'subscriptions', name: 'Subscriptions', cat: 'sales', menu: 'Sales', groups: ['Subscriptions'], icon: I.repeat, about: 'Plans, renewals, billing runs, mandates' },
  { key: 'customerportal', name: 'Customer Portal', cat: 'sales', menu: 'Sales', groups: ['Customer Portal'], icon: I.portal, about: 'Customer sign-ins, online payments, disputes, Form 16A' },
  { key: 'ecommerce', name: 'eCommerce', cat: 'sales', menu: 'eCommerce', icon: I.basket, about: 'Marketplace orders, stock, returns, payouts, TCS' },
  { key: 'tenders', name: 'Government Tenders', cat: 'sales', menu: 'Tenders', icon: I.doc, about: 'GeM and portal tenders, bids, EMD, GeM orders, CRAC and payments' },
  { key: 'purchase', name: 'Purchase', cat: 'buy', menu: 'Purchase', groups: ['Documents', 'Checks'], icon: I.cart, about: 'Purchase orders, goods receipt, bills, landed cost' },
  { key: 'sourcing', name: 'Sourcing', cat: 'buy', menu: 'Purchase', groups: ['Sourcing'], icon: I.search, about: 'RFQs, quote comparison, rate and vendor contracts' },
  { key: 'vendors', name: 'Vendors', cat: 'buy', menu: 'Vendors', groups: ['Supplier Onboarding', 'Compliance and Risk', 'Invoices', 'Tenders and Auctions', 'Payables', 'Performance', 'Vendor Master'], icon: I.handshake, about: 'Onboarding, compliance, 3-way match, tenders, pay runs' },
  { key: 'supplierportal', name: 'Supplier Portal', cat: 'buy', menu: 'Vendors', groups: ['Vendor Portal'], icon: I.portal, about: 'Supplier logins, order acceptance, dispatch notices, queries' },
  { key: 'marketing', name: 'Marketing', cat: 'mkt', menu: 'Marketing', icon: I.megaphone, about: 'Campaigns, journeys, audiences, surveys' },
  { key: 'whatsapp', name: 'WhatsApp', cat: 'mkt', menu: 'WhatsApp', icon: I.chat, about: 'Team inbox, broadcasts, chat orders, payment links, bot' },
  { key: 'inventory', name: 'Inventory', cat: 'ops', menu: 'Inventory', groups: ['Stock'], icon: I.box, about: 'Items, godowns, stock, transfers, counts, reorder' },
  { key: 'gate', name: 'Gate', cat: 'ops', menu: 'Inventory', groups: ['Gate'], icon: I.gate, about: 'Visitor register and gate kiosk' },
  { key: 'warehouse', name: 'Warehouse', cat: 'ops', menu: 'Inventory', groups: ['Warehouse'], icon: I.wh, about: 'Put-away, pick lists, pack and dispatch' },
  { key: 'logistics', name: 'Logistics', cat: 'ops', menu: 'Inventory', groups: ['Logistics'], icon: I.truck, about: 'Transporters, freight bills, dispatch planning, proof of delivery' },
  { key: 'manufacturing', name: 'Manufacturing', cat: 'ops', menu: 'Production', groups: ['Manufacturing'], icon: I.factory, about: 'BOMs, production orders, material planning, WIP, job work' },
  { key: 'quality', name: 'Quality', cat: 'ops', menu: 'Production', groups: ['Quality'], icon: I.check, about: 'Inspections, inspection plans, rejection analysis' },
  { key: 'maintenance', name: 'Maintenance', cat: 'ops', menu: 'Production', groups: ['Maintenance'], icon: I.wrench, about: 'Machines, preventive maintenance, breakdowns, spares' },
  { key: 'shopfloor', name: 'Shop Floor', cat: 'ops', menu: 'Production', groups: ['Shop Floor'], icon: I.grid, about: 'Floor entry and machine efficiency (OEE)' },
  { key: 'plm', name: 'PLM', cat: 'ops', menu: 'Production', groups: ['Product Lifecycle', 'Engineering Changes'], icon: I.layers, about: 'Parts, BOM revisions, drawings, engineering changes' },
  { key: 'hrms', name: 'HRMS', cat: 'people', menu: 'HRMS', groups: ['People', 'Hiring', 'Time and Leave', 'Performance'], icon: I.person, about: 'Employees, hiring, attendance, leave, shifts, appraisals' },
  { key: 'staffplan', name: 'Staff Planning', cat: 'people', menu: 'HRMS', groups: ['Staff Planning'], icon: I.clock, about: 'Shift plans across projects, helpdesk, service and rental crews' },
  { key: 'payroll', name: 'Payroll', cat: 'people', menu: 'HRMS', groups: ['Payroll', 'Statutory', 'Claims'], icon: I.coin, about: 'Payroll runs, payslips, PF, ESI, PT, claims and travel' },
  { key: 'helpdesk', name: 'Helpdesk', cat: 'svc', menu: 'Helpdesk', groups: ['Tickets', 'Knowledge Base', 'Billing', 'Reports', 'SLA and Automation'], icon: I.headset, about: 'Tickets, help centre, SLAs, support billing' },
  { key: 'timesheets', name: 'Timesheets', cat: 'svc', menu: 'Helpdesk', groups: ['Timesheets'], icon: I.clock, about: 'Weekly timesheets, approvals, utilisation' },
  { key: 'projects', name: 'Projects', cat: 'svc', menu: 'Sales', groups: ['Projects'], icon: I.clip, about: 'Projects, tasks and billing from time' },
  { key: 'fleet', name: 'Fleet', cat: 'svc', menu: 'Fleet', icon: I.car, about: 'Vehicles, drivers, papers, fuel, trips, service' },
  { key: 'rental', name: 'Rental', cat: 'svc', menu: 'Rental', icon: I.key, about: 'Equipment on hire: bookings, moves, deposits, rent bills' },
  { key: 'esg', name: 'ESG and BRSR', cat: 'comp', menu: 'ESG', icon: I.leaf, about: 'Emissions, energy, water, people, BRSR' },
  { key: 'licences', name: 'Licences and Renewals', cat: 'comp', menu: 'Compliance', groups: ['Licences and Renewals'], icon: I.doc, about: 'Factory, pollution, FSSAI, fire, trade licences: renewals, returns, notices' },
  { key: 'labour', name: 'Labour Laws', cat: 'comp', menu: 'Compliance', groups: ['Labour Laws', 'Labour Registers'], icon: I.shield, about: 'Labour codes: registers, minimum wages, contract labour, bonus, maternity, returns' },
  { key: 'compliance', name: 'Compliance Calendar', cat: 'comp', menu: 'Accounting', groups: ['Tax Compliance'], icon: I.shield, about: 'Compliance calendar, radar, MSME payments, GST notices' },
  { key: 'dashboard', name: 'Dashboard', cat: 'plat', menu: 'Home', icon: I.dash, about: "Today's figures, dues and what needs attention", start: 'HOME' },
  { key: 'reports', name: 'Reports', cat: 'plat', menu: 'Reports', icon: I.report, about: 'Books, financial statements, outstanding, report builder, CA review' },
  { key: 'settings', name: 'Settings', cat: 'plat', menu: 'Settings', groups: ['Setup', 'Practice'], icon: I.gear, about: 'Company, email, templates, my clients' },
  { key: 'users', name: 'Users and Access', cat: 'plat', menu: 'Settings', groups: ['Users and Access'], icon: I.lock, about: 'Users, permission profiles, external users, sessions' },
  { key: 'console', name: 'Console', cat: 'plat', menu: '', icon: I.server, about: 'Numera staff: customers, modules, trials and demos', href: '#/console' },
];
export const TILE_BY_KEY: Record<string, Tile> = Object.fromEntries(TILES.map(t => [t.key, t]));
export const tileByKey = (k: string) => TILE_BY_KEY[k] || autoTiles().find(t => t.key === k);

/** A menu group no tile claims yet (a module added by another build) still gets its own tile, under More Apps. */
export function autoTiles(menus: Module[] = MODULES): Tile[] {
  const out: Tile[] = [];
  for (const m of menus) if (m.name !== 'Home') for (const g of m.groups) if (!TILES.some(t => t.menu === m.name && (!t.groups || t.groups.includes(g.name))))
    out.push({ key: 'auto-' + (m.name + '-' + g.name).toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: g.name, cat: 'more', menu: m.name, groups: [g.name], icon: I.grid, about: m.name + ' › ' + g.name });
  return out;
}
/** The tile a menu group belongs to. */
export function tileOfGroup(menu: string, group: string): Tile | undefined {
  return TILES.find(t => t.menu === menu && (!t.groups || t.groups.includes(group))) || autoTiles().find(t => t.menu === menu && t.groups!.includes(group));
}
/** The tile a screen code belongs to (HOME and BP01 are the Dashboard). */
export function tileOfCode(code: string): Tile | undefined {
  const c = CODES[code]; if (!c) return undefined;
  if (c.module === 'Home') return TILE_BY_KEY.dashboard;
  return tileOfGroup(c.module, c.group || '');
}
/** The menu a tile opens with: its top menu cut down to the tile's groups, named after the tile. */
export function tileMenu(t: Tile, menus: Module[] = MODULES): Module | undefined {
  const m = menus.find(x => x.name === t.menu); if (!m) return undefined;
  return { name: m.name, groups: t.groups ? m.groups.filter(g => t.groups!.includes(g.name)) : m.groups };
}

export type TileState = { tile: Tile; codes: string[]; start?: string };
/** The tiles this user sees, given the menus left after switched-off modules and the user's View right per code. */
export function visibleTiles(menus: Module[], canSeeCode: (code: string) => boolean, built: (code: string) => boolean, opts: { console?: boolean } = {}): TileState[] {
  const out: TileState[] = [];
  for (const t of [...TILES, ...autoTiles(menus)]) {
    if (t.href) { if (t.key === 'console' && opts.console) out.push({ tile: t, codes: [] }); continue; }
    if (t.menu === 'Home') { out.push({ tile: t, codes: ['HOME'], start: 'HOME' }); continue; }
    const m = tileMenu(t, menus); if (!m) continue;
    const codes = m.groups.flatMap(g => g.items.map(i => i.code)).filter(canSeeCode);
    if (!codes.length) continue;
    const start = t.start && codes.includes(t.start) ? t.start : codes.find(built);
    out.push({ tile: t, codes, start });
  }
  return out;
}

/** Pinned and recently used tiles, kept in this browser (per user). */
const k = (email: string, what: string) => `nm-tiles-${what}:${email}`;
const read = (key: string): string[] => { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; } };
const write = (key: string, v: string[]) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } };
export const pinned = (email: string) => read(k(email, 'pinned'));
export const setPinned = (email: string, keys: string[]) => write(k(email, 'pinned'), keys.slice(0, 8));
export const recentTiles = (email: string) => read(k(email, 'recent'));
export const touchTile = (email: string, key: string) => write(k(email, 'recent'), [key, ...recentTiles(email).filter(x => x !== key)].slice(0, 6));
/** Screens opened lately (codes), newest first: the launch pad's Recent row. */
export const recentScreens = (email: string) => read(k(email, 'screens'));
export const touchScreen = (email: string, code: string) => write(k(email, 'screens'), [code, ...recentScreens(email).filter(x => x !== code)].slice(0, 6));

/** The open app (tile) of this tab: the shell shows only its menu. Cleared by the Apps button. */
export const openTileKey = () => { try { return sessionStorage.getItem('nm-tile') || ''; } catch { return ''; } };
export const setOpenTile = (key: string) => { try { key ? sessionStorage.setItem('nm-tile', key) : sessionStorage.removeItem('nm-tile'); } catch { /* ignore */ } };
