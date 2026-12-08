// npm run apps:xlsx   writes progress/out/Numera apps and links.xlsx: every app with its own link (demo site and this
// computer), who uses it, the demo sign-in to try it, and the portals each customer, dealer or supplier gets a link to.
// APPS_XLSX_OUT=/some/folder/Numera apps and links.xlsx writes a second copy. DEMO_URL / LOCAL_URL change the two bases.
import { mkdirSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import ExcelJS from 'exceljs';
import { APPS, DEMO_USERS, DEMO_USERS_PASSWORD } from '../shared/apps.ts';
import { ROOT } from '../server/src/progress.ts';

const DEMO = (process.env.DEMO_URL || 'https://numera-demo-fq89r.ondigitalocean.app').replace(/\/$/, '');
const LOCAL = (process.env.LOCAL_URL || 'http://localhost:4310').replace(/\/$/, '');
const PW = process.env.DEMO_USERS_PASSWORD || DEMO_USERS_PASSWORD;
const KIND: Record<string, string> = { phone: 'Phone app', module: 'Module app (computer)', web: 'Web app (computer)', portal: 'Portal (own sign-in)' };

// Portals opened by a personal link that Numera makes for each customer, dealer or supplier (no fixed link).
const PORTALS: [string, string, string, string][] = [
  ['Customer Portal (private link)', '/#/portal/<link>', 'Customers without a sign-in: invoices, statement, UPI, subscriptions, hires', 'Sales › Masters › Customer Links (PRT1): make a link for the customer'],
  ['Customer Portal (sign-in)', '/app/customer/  or  /#/customer', 'Customers\' staff: invoices, statement, pay online, quotations, Form 16A, disputes, tickets', 'Sales › Customer Portal › Portal Sign-ins (CPU1): invite the customer'],
  ['Supplier quick link', '/#/supplier/<link>', 'A supplier without a login: send invoices, see unpaid bills', 'Purchase › Vendors (VE01): open the vendor, Make Link'],
  ['Supplier registration', '/#/supplier-register/<link>', 'New suppliers applying to be registered', 'Vendors › Registration Links and Settings (VRL1)'],
  ['Supplier Portal invitation', '/#/vendor-invite/<link>', "Supplier staff setting their password", 'Vendors › Portal Logins (VPL1): invite a login'],
  ['Request for Quotation', '/#/rfq/<link>', 'Suppliers quoting on an RFQ', 'Purchase › Requests for Quotation (RFQ1)'],
  ['Dealer Portal', '/#/dealer/<link>', 'Dealers and distributors: orders, schemes, payments, returns', 'Sales › Dealers (DLR1): open the dealer, portal link'],
  ['Dealer application', '/#/dealer-apply/<link>', 'New dealers applying', 'Sales › Dealer Applications (DAP1)'],
  ['Enquiry form', '/#/enquiry/<link>', 'Website visitors and campaign leads', 'Sales › Campaigns (CPN1): the enquiry form link'],
  ['Help Centre', '/#/help/<link>', 'Customers raising and following support tickets', 'Helpdesk › Portal and Channels (HDP1)'],
  ['Subscription sign-up page', '/#/subscribe/<link>', 'Customers buying a plan', 'Sales › Sign-up Pages (SSG1)'],
  ['Rental booking page', '/#/rent-book/<link>', 'Customers asking to hire equipment', 'Rental › Hire Requests (RRQ1): the booking page link'],
];

const wb = new ExcelJS.Workbook(); wb.creator = 'Numera'; wb.created = new Date();
const head = (ws: ExcelJS.Worksheet) => { const r = ws.getRow(1); r.font = { bold: true, color: { argb: 'FFFFFFFF' } }; r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1220' } }; r.alignment = { vertical: 'middle', wrapText: true }; r.height = 22; ws.views = [{ state: 'frozen', ySplit: 1 }]; ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } }; };
const link = (cell: ExcelJS.Cell, url: string) => { cell.value = { text: url, hyperlink: url }; cell.font = { color: { argb: 'FF1F63E0' }, underline: true }; };
const wrap = (ws: ExcelJS.Worksheet) => ws.eachRow((r, i) => { if (i > 1) r.alignment = { vertical: 'top', wrapText: true }; });

// 1. Apps
const a = wb.addWorksheet('Apps');
a.columns = [{ header: 'Sr.', width: 5 }, { header: 'App', width: 22 }, { header: 'Type', width: 18 }, { header: 'Who uses it', width: 26 }, { header: 'What it does', width: 50 },
  { header: 'Demo site link', width: 52 }, { header: 'Mac link (Numera running on the Mac)', width: 36 }, { header: 'Demo sign-in', width: 22 }, { header: 'Password', width: 13 }, { header: 'Install', width: 44 }];
APPS.forEach((x, i) => {
  const r = a.addRow([i + 1, x.name, KIND[x.kind], x.who, x.what, '', '', x.login, PW,
    x.kind === 'phone' ? 'Phone: open the link, then Add to Home Screen (iPhone: Share › Add to Home Screen)' : 'Computer: open in Chrome or Edge, then Install app (icon in the address bar)']);
  link(r.getCell(6), `${DEMO}/app/${x.key}/`); link(r.getCell(7), `${LOCAL}/app/${x.key}/`);
  r.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + x.color.slice(1) } }; r.getCell(2).font = { bold: true, color: { argb: 'FFFFFFFF' } };
});
head(a); wrap(a);

// 2. Demo sign-ins
const u = wb.addWorksheet('Demo sign-ins');
u.columns = [{ header: 'Sr.', width: 5 }, { header: 'Sign-in (e-mail)', width: 24 }, { header: 'Password', width: 13 }, { header: 'Name', width: 18 }, { header: 'Role', width: 16 }, { header: 'Limited to', width: 22 }, { header: 'Opens these apps', width: 44 }, { header: 'Demo site link', width: 48 }];
DEMO_USERS.forEach((d, i) => {
  const first = APPS.find(x => x.login === d.email);
  const r = u.addRow([i + 1, d.email, PW, d.name, d.role === 'vendor' ? 'Supplier (portal)' : d.role === 'ca_reviewer' ? 'CA / Auditor' : d.role[0].toUpperCase() + d.role.slice(1), d.profile ? d.profile.name.replace('Demo: ', '') : d.role === 'owner' ? 'Everything' : 'Its role', d.apps, '']);
  if (first) link(r.getCell(8), `${DEMO}/app/${first.key}/`);
});
u.addRow([]); u.addRow(['', 'To change a password, sign in on the computer and open Change Password (code PW01). A changed password is kept when the demo site updates.']);
head(u); wrap(u);

// 3. Portals by personal link
const p = wb.addWorksheet('Portal links');
p.columns = [{ header: 'Sr.', width: 5 }, { header: 'Portal', width: 26 }, { header: 'Link looks like', width: 54 }, { header: 'Who uses it', width: 44 }, { header: 'Where you make the link', width: 52 }];
PORTALS.forEach(([n, path, who, where], i) => p.addRow([i + 1, n, DEMO + path, who, where]));
p.addRow([]); p.addRow(['', 'These need no sign-in: each customer, dealer or supplier gets their own link from the screen named, and it works only for them.']);
head(p); wrap(p);

// 4. How it works
const h = wb.addWorksheet('Notes');
h.columns = [{ header: 'Notes', width: 120 }];
[
  `Demo site: ${DEMO}   Mac: ${LOCAL} (start Numera on the Mac first).`,
  'Every app is the same Numera with its own link, name, colour and icon, so each one can be installed separately on a phone or computer.',
  'Phone apps show only the tabs for that job. Module apps show only that module in the top menu (for selling a module on its own). Numera ERP shows everything.',
  'A person whose sign-in does not have an app\'s main screen sees a note in that app to ask the office for access.',
  'Employees and guards always get the phone app, whichever link they open.',
  'Demo sign-ins are added to the demo company only (Sharma Traders) when the database is set up or updated. The supplier sign-in is for the Supplier Portal only.',
  `Made ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} by npm run apps:xlsx.`,
].forEach(t => h.addRow([t]));
head(h); wrap(h);

const out = join(ROOT, 'progress/out/Numera apps and links.xlsx'); mkdirSync(dirname(out), { recursive: true });
await wb.xlsx.writeFile(out); console.log('wrote ' + out);
if (process.env.APPS_XLSX_OUT) { mkdirSync(dirname(process.env.APPS_XLSX_OUT), { recursive: true }); copyFileSync(out, process.env.APPS_XLSX_OUT); console.log('and ' + process.env.APPS_XLSX_OUT); }
