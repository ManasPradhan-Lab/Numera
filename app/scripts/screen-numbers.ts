// Screen numbers: every screen, tab and box (side form, dialog, section) has a number to quote while testing.
//   Screen  = its menu code (JV01, EM01 ...), shown at the left of the status bar.
//   Tab     = CODE-T1, CODE-T2 ... (data-sn="T1" on a tab button inside .tabs), shown in the status bar too.
//   Box     = CODE-1, CODE-2 ... (data-sn="1" on the box's <h2>), shown before the box title.
// The screen code part comes from the route at run time (main sets --sn), so a box in a screen that serves
// several codes (Voucher: JV01, PV01 ...) reads PV01-2 on the Payment Voucher.
//
//   npx tsx scripts/screen-numbers.ts          give every <h2> without a number the next free one, write docs
//   npx tsx scripts/screen-numbers.ts --check  only check (used by tests/screennumbers.test.ts)
// Numbers never change once given: a new box gets the lowest number free on every screen it shows on.
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULES, CODES } from '../web/src/lib/menu.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCREENS = path.join(ROOT, 'web/src/screens');
const MAIN = path.join(ROOT, 'web/src/main.tsx');
// Screens outside the shell, with their own fixed code.
export const EXTRA: Record<string, { title: string; module: string; group: string; how: string }> = {
  APP2: { title: 'Switch App (Alt+A)', module: 'Home', group: 'Launch Pad', how: 'Press Alt+A on any screen' },
  LGN1: { title: 'Sign In and First-time Setup', module: 'Outside the menus', group: 'Sign in', how: 'Open Numera when signed out' },
  CPT1: { title: 'Customer Portal (customer\'s page)', module: 'Outside the menus', group: 'Portals', how: 'Open a portal link from PRT1' },
  CPT2: { title: 'Customer Portal (signed-in customer)', module: 'Outside the menus', group: 'Portals', how: 'Open #/customer and sign in (invite from CPU1)' },
  CIV1: { title: 'Customer Portal invite (set password)', module: 'Outside the menus', group: 'Portals', how: 'Open an invite link made in CPU1' },
  SPT1: { title: 'Supplier Portal (supplier\'s page)', module: 'Outside the menus', group: 'Portals', how: 'Open a vendor\'s own page link from VE01' },
  SQT1: { title: 'Supplier\'s Quote Page (RFQ link)', module: 'Outside the menus', group: 'Portals', how: 'Open a supplier quote link from RFQ1' },
  DPT1: { title: 'Dealer Portal (dealer\'s page)', module: 'Outside the menus', group: 'Portals', how: 'Open a dealer\'s own page link from DLR1' },
  VSP1: { title: 'Vendor Portal (supplier\'s sign-in and pages)', module: 'Outside the menus', group: 'Portals', how: 'Open #/vendor, or Open Vendor Sign-in in VPL1' },
  DAA1: { title: 'Dealer Application (applicant\'s page)', module: 'Outside the menus', group: 'Portals', how: 'Open the application link made in DAP1' },
  VIN1: { title: 'Vendor Portal invitation (set password)', module: 'Outside the menus', group: 'Portals', how: 'Open the link made by Invite Supplier in VPL1' },
  ENQ1: { title: 'Campaign enquiry form', module: 'Outside the menus', group: 'Portals', how: 'Open the link made by Form Link in CPN1' },
  SRG1: { title: 'Supplier Registration (supplier\'s page)', module: 'Outside the menus', group: 'Portals', how: 'Open the registration or invite link made in VRL1' },
  ABP1: { title: 'Appointment Booking Page (customer\'s page)', module: 'Outside the menus', group: 'Portals', how: 'Open the booking page link from ADB1 or ASE1: #/book/<key>' },
  AMB1: { title: 'My Booking (customer\'s link)', module: 'Outside the menus', group: 'Portals', how: 'Open the customer link on a booking (ABK1): #/my-booking/<token>' },
  RBP1: { title: 'Equipment Hire Request Page (customer\'s page)', module: 'Outside the menus', group: 'Portals', how: 'Open the public booking page link from RRQ1: #/rent-book/<key>' },
  SSP1: { title: 'Subscription Sign-up Page (customer\'s page)', module: 'Outside the menus', group: 'Portals', how: 'Open a sign-up page link from SSG1' },
  SRS1: { title: 'Supplier Application Status (supplier\'s page)', module: 'Outside the menus', group: 'Portals', how: 'Open the status link shown after registering' },
  CNS1: { title: 'Console: Overview', module: 'Outside the menus', group: 'Console (Numera staff)', how: 'Open #/console/CNS1 (staff sign-in), or Console at the top right' },
  CNS2: { title: 'Console: Customers', module: 'Outside the menus', group: 'Console (Numera staff)', how: 'Open #/console/CNS2 (staff sign-in), or Console at the top right' },
  CNS3: { title: 'Console: Companies', module: 'Outside the menus', group: 'Console (Numera staff)', how: 'Open #/console/CNS3 (staff sign-in), or Console at the top right' },
  CNS4: { title: 'Console: Module Activation', module: 'Outside the menus', group: 'Console (Numera staff)', how: 'Open #/console/CNS4 (staff sign-in), or Console at the top right' },
  CNS5: { title: 'Console: Plans and Subscriptions', module: 'Outside the menus', group: 'Console (Numera staff)', how: 'Open #/console/CNS5 (staff sign-in), or Console at the top right' },
  CNS6: { title: 'Console: Trials', module: 'Outside the menus', group: 'Console (Numera staff)', how: 'Open #/console/CNS6 (staff sign-in), or Console at the top right' },
  CNS7: { title: 'Console: Demos', module: 'Outside the menus', group: 'Console (Numera staff)', how: 'Open #/console/CNS7 (staff sign-in), or Console at the top right' },
  CNS8: { title: 'Console: Console Log', module: 'Outside the menus', group: 'Console (Numera staff)', how: 'Open #/console/CNS8 (staff sign-in), or Console at the top right' },
  MSV1: { title: 'Survey (marketing)', module: 'Outside the menus', group: 'Public pages', how: 'Survey link from a campaign email, QR code or shared link: #/survey/<token>' },
  MSF1: { title: 'Sign-up form (marketing)', module: 'Outside the menus', group: 'Public pages', how: 'Sign-up form link, QR code or website embed: #/signup/<token>' },
  MSC1: { title: 'Confirm email (marketing double opt-in)', module: 'Outside the menus', group: 'Public pages', how: 'Link in the confirmation email after a sign-up: #/confirm/<token>' },
  WPY1: { title: 'Pay by link (WhatsApp payment page)', module: 'Outside the menus', group: 'Public pages', how: 'Payment link sent on WhatsApp from WAP1: #/pay/<token>' },
  UNS1: { title: 'Unsubscribe (marketing)', module: 'Outside the menus', group: 'Public pages', how: 'Unsubscribe link at the foot of a marketing email: #/unsubscribe/<token>' },
  HLR1: { title: 'Rate Your Ticket (customer\'s rating page)', module: 'Outside the menus', group: 'Portals', how: 'Resolve a ticket, then Rating Link on it (also e-mailed when e-mail replies are on)' },
  HLP1: { title: 'Help Centre (customers\' page)', module: 'Outside the menus', group: 'Portals', how: 'Open the help centre link made in HDP1' },
  HLM1: { title: 'My Tickets (customer contact\'s page)', module: 'Outside the menus', group: 'Portals', how: 'Open a customer link made in HDP1 or Portal Link on a ticket' },
};
const ROOTS_EXTRA: Record<string, string> = { Launcher: 'APP1', AppSwitcher: 'APP2', Login: 'LGN1', SubscribePage: 'SSP1', PortalSubscriptions: 'CPT1', RentBookPage: 'RBP1', BookPage: 'ABP1', MyBooking: 'AMB1', PayBox: 'ABP1', PortalRentals: 'CPT1', FirstRun: 'LGN1', CustomerPortal: 'CPT1', CustomerApp: 'CPT2', CustomerLogin: 'CPT2', CHome: 'CPT2', CInvoices: 'CPT2', CPay: 'CPT2', CStatement: 'CPT2', CQuotes: 'CPT2', CDocs: 'CPT2', CDisputes: 'CPT2', CSupport: 'CPT2', CMe: 'CPT2', CustomerInvite: 'CIV1', SupplierPortal: 'SPT1', RfqQuote: 'SQT1', DealerPortal: 'DPT1', VendorApp: 'VSP1', VendorInvite: 'VIN1', DealerApply: 'DAA1', EnquiryForm: 'ENQ1', SupplierRegister: 'SRG1', SupplierApplication: 'SRS1', Console: 'CNS1', CnsOverview: 'CNS1', CnsCustomers: 'CNS2', CnsNewCustomer: 'CNS2', CnsCustomer: 'CNS2', CnsCompanies: 'CNS3', CnsModuleGrid: 'CNS4', CnsPlans: 'CNS5', CnsTrials: 'CNS6', CnsDemos: 'CNS7', CnsLog: 'CNS8', HelpCentre: 'HLP1', HelpMe: 'HLM1', RateTicket: 'HLR1', Unsubscribe: 'UNS1', SurveyPage: 'MSV1', SignupPage: 'MSF1', ConfirmEmail: 'MSC1', WaPayPage: 'WPY1' };
const SKIP_FILES = new Set(['mobile.tsx']); // the phone app numbers its own tabs and forms (M-codes, see SHELL_AND_PHONE)
// Fixed numbers outside screens/ (top bar pop-ups, phone app). Kept here so the list is complete.
export const SHELL_AND_PHONE: [string, string, string][] = [
  ['TOP1-1', 'Top bar', 'Search results (Ctrl K)'], ['TOP1-2', 'Top bar', 'Keyboard Shortcuts (F1)'], ['TOP1-3', 'Top bar', 'Alerts (bell)'], ['TOP1-4', 'Side panel', 'Select Company (switch company)'], ['TOP1-5', 'Top bar', 'Ask Numera panel (Alt Q)'],
  ['MHM1', 'Phone app', 'Home tab'], ['MAP1', 'Phone app', 'Approve tab'], ['MAD1', 'Phone app', 'Add tab'], ['MAD1-T1', 'Phone app', 'Add: Sale'], ['MAD1-T2', 'Phone app', 'Add: Money In'],
  ['MAD1-T3', 'Phone app', 'Add: Money Out'], ['MAD1-T4', 'Phone app', 'Add: Bill Photo'], ['MLD1', 'Phone app', 'Leads tab'], ['MST1', 'Phone app', 'Stock tab'], ['MGT1', 'Phone app', 'Gate tab'], ['MHR1', 'Phone app', 'Hire tab (rental yard and drivers)'], ['MHR1-1', 'Phone app', 'Deliver or Take Back'], ['MHR1-2', 'Phone app', 'Pickups Asked'], ['MHR1-3', 'Phone app', 'To Deliver'], ['MHR1-4', 'Phone app', 'On Site'],
  ['MAK1', 'Phone app', 'Ask tab'], ['MME1', 'Phone app', 'Me tab'], ['MME1-1', 'Phone app', 'Apply for Leave'], ['MME1-2', 'Phone app', 'Payslip'], ['MME1-3', 'Phone app', 'New Expense Claim'], ['MME1-4', 'Phone app', 'New Trip'], ['MME1-5', 'Phone app', 'Claim for Trip'], ['MME1-6', 'Phone app', 'Correct Attendance'], ['MME1-7', 'Phone app', 'Letter'], ['MME1-8', 'Phone app', 'Resign'], ['MME1-9', 'Phone app', 'My Resignation'], ['MDV1', 'Phone app', 'Drive tab (drivers)'], ['MDV1-1', 'Phone app', 'Daily Vehicle Check'], ['MDV1-2', 'Phone app', 'Start Trip'], ['MDV1-3', 'Phone app', 'Trip Expense'], ['MDV1-4', 'Phone app', 'End Trip'], ['MDV1-5', 'Phone app', 'Fuel Fill'], ['MDV1-6', 'Phone app', 'Report a Problem'],
  ['MCO1', 'Phone app', 'Choose Company'],
];

type Box = { file: string; line: number; pos: number; comp: string; codes: string[]; sn?: string; title: string; when: string; repeat: boolean };
type TabSite = { file: string; line: number; comp: string; codes: string[]; sn: string; labels: string[] };
const CODE_RE = /===\s*'([A-Z][A-Z0-9]{3})'/g;

function screenKeys(): Map<string, string> { // component name -> screen key
  const src = fs.readFileSync(MAIN, 'utf8'); const m = new Map<string, string>();
  for (const x of src.matchAll(/(\w+): c => <(\w+)/g)) m.set(x[2] + '|' + x[1], x[1]);
  return m;
}
const textOf = (n: ts.Node, sf: ts.SourceFile): string => {
  if (ts.isJsxText(n)) return n.text.replace(/\s+/g, ' ');
  if (ts.isPropertyAccessExpression(n)) return '‹' + n.name.text.replace(/_/g, ' ') + '›';
  if (ts.isIdentifier(n)) return '‹' + n.text + '›';
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  if (ts.isTemplateExpression(n)) return n.head.text + n.templateSpans.map(s => '…' + s.literal.text).join('');
  if (ts.isJsxExpression(n)) return n.expression ? textOf(n.expression, sf) : '';
  if (ts.isConditionalExpression(n)) { const a = textOf(n.whenTrue, sf), b = textOf(n.whenFalse, sf); return [a, b].filter(x => x && x !== '…').join(' / ') || '…'; }
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return '';
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) return textOf(n.left, sf) + textOf(n.right, sf);
  if (ts.isParenthesizedExpression(n)) return textOf(n.expression, sf);
  if (ts.isJsxElement(n)) { const tag = n.openingElement.tagName.getText(sf); if (/^(span|button|small|em|kbd|select|input|label|a|code)$/.test(tag) || /^[A-Z]/.test(tag)) return ''; return n.children.map(c => textOf(c, sf)).join(''); }
  if (ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) return '';
  return '…';
};
const clean = (s: string) => s.replace(/(…\s*)+/g, '… ').replace(/\s+/g, ' ').replace(/\s([·:,)])/g, '$1').trim() || '(title from the record)';

export function scan() {
  const keys = screenKeys();
  const files = fs.readdirSync(SCREENS).filter(f => f.endsWith('.tsx') && !SKIP_FILES.has(f)).sort();
  // components: name@file -> { codes, edges }
  type Comp = { file: string; name: string; codes: Set<string>; node: ts.Node };
  const comps = new Map<string, Comp>(); const edges: { from: string; to: string; restrict: string[] }[] = [];
  const parsed: { f: string; sf: ts.SourceFile; src: string }[] = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(SCREENS, f), 'utf8');
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); parsed.push({ f, sf, src });
    for (const st of sf.statements) {
      const add = (name: string, node: ts.Node) => { if (/^[A-Z]/.test(name)) comps.set(name + '@' + f, { file: f, name, codes: new Set(), node }); };
      if (ts.isFunctionDeclaration(st) && st.name) add(st.name.text, st);
      if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) add(d.name.text, d.initializer);
    }
  }
  const imports = new Map<string, Map<string, string>>(); // file -> local name -> file
  for (const { f, sf } of parsed) {
    const m = new Map<string, string>(); imports.set(f, m);
    for (const st of sf.statements) if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) && st.moduleSpecifier.text.startsWith('./') && st.importClause?.namedBindings && ts.isNamedImports(st.importClause.namedBindings))
      for (const el of st.importClause.namedBindings.elements) m.set(el.name.text, st.moduleSpecifier.text.slice(2) + '.tsx');
  }
  const resolve = (f: string, name: string) => comps.has(name + '@' + f) ? name + '@' + f : imports.get(f)?.has(name) ? name + '@' + imports.get(f)!.get(name) : null;
  // Codes a node is limited to by conditions like t === 'EM01' between it and its component.
  const limits = (n: ts.Node, stop: ts.Node, sf: ts.SourceFile) => {
    const out: string[] = [];
    for (let p = n.parent; p && p !== stop; p = p.parent) {
      let cond: ts.Node | undefined;
      if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && n.pos >= p.right.pos) cond = p.left;
      if (ts.isConditionalExpression(p)) cond = n.pos >= p.whenTrue.pos && n.end <= p.whenTrue.end ? p.condition : undefined;
      if (cond) { const t = cond.getText(sf); if (!/!==|!\s*\(/.test(t)) { const c = [...t.matchAll(CODE_RE)].map(x => x[1]).filter(x => CODES[x] || EXTRA[x]); if (c.length) { out.push(...c); break; } } }
    }
    return out;
  };
  // '' = always shown; 'form' = opens on a click (has Close, Cancel or fields); 'box' = shown only sometimes
  const conditional = (n: ts.Node, stop: ts.Node) => { for (let p = n.parent; p && p !== stop; p = p.parent) {
    const body = ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ? p.right : ts.isConditionalExpression(p) ? (n.pos >= p.whenTrue.pos && n.end <= p.whenTrue.end ? p.whenTrue : p.whenFalse) : null;
    if (body) return /\bClose\b|Cancel|<input|<select|<textarea|DateInput/.test(body.getText()) ? 'form' : 'box'; } return ''; };
  const inMap = (n: ts.Node, stop: ts.Node) => { for (let p = n.parent; p && p !== stop; p = p.parent) if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && p.expression.name.text === 'map') return true; return false; };
  const boxes: Box[] = []; const tabs: TabSite[] = [];
  for (const { f, sf } of parsed) {
    for (const c of [...comps.values()].filter(c => c.file === f)) {
      const key = c.name + '@' + f;
      const visit = (n: ts.Node) => {
        if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n))) {
          const tag = n.tagName.getText(sf);
          if (/^[A-Z]/.test(tag)) { const to = resolve(f, tag); if (to && to !== key) edges.push({ from: key, to, restrict: limits(n.parent && ts.isJsxOpeningElement(n) ? n.parent : n, c.node, sf) }); }
          const sn = n.attributes.properties.find(a => ts.isJsxAttribute(a) && a.name.getText(sf) === 'data-sn') as ts.JsxAttribute | undefined;
          if (tag === 'h2' && ts.isJsxOpeningElement(n)) {
            const el = n.parent as ts.JsxElement;
            boxes.push({ file: f, line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, pos: n.tagName.end, comp: key, codes: limits(el, c.node, sf),
              sn: sn?.initializer && ts.isStringLiteral(sn.initializer) ? sn.initializer.text : undefined, title: clean(el.children.map(x => textOf(x, sf)).join('')),
              when: conditional(el, c.node), repeat: inMap(el, c.node) });
          } else if (sn && tag === 'button') {
            const init = sn.initializer!; const lit = ts.isStringLiteral(init) ? init.text : '';
            // label: literal text of the button, or the list it is mapped from
            let labels: string[] = [];
            if (lit) labels = [clean((n.parent as ts.JsxElement).children.map(x => textOf(x, sf)).join(''))];
            else { for (let p = n.parent; p && p !== c.node; p = p.parent) if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && p.expression.name.text === 'map') {
              const arr = p.expression.expression; let a: ts.Expression = arr; while (ts.isAsExpression(a) || ts.isParenthesizedExpression(a)) a = a.expression;
              if (ts.isIdentifier(a)) { const id = a.text; for (const st of sf.statements) if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === id && d.initializer) { a = d.initializer; while (ts.isAsExpression(a) || ts.isParenthesizedExpression(a)) a = a.expression; } }
              if (ts.isArrayLiteralExpression(a)) labels = a.elements.map(e => ts.isArrayLiteralExpression(e) ? clean(textOf(e.elements[1], sf)) : clean(textOf(e, sf)));
              else labels = ['(one tab for each ' + arr.getText(sf).replace(/^\w+\./, '').slice(0, 30) + ')'];
              break; } }
            tabs.push({ file: f, line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, comp: key, codes: limits(n.parent, c.node, sf), sn: lit || init.getText(sf), labels });
          }
        }
        ts.forEachChild(n, visit);
      };
      visit(c.node);
    }
  }
  // Roots: screen components from main.tsx; then pass codes down the JSX tree.
  for (const c of comps.values()) {
    for (const [k, key] of keys) if (k.startsWith(c.name + '|')) for (const it of Object.values(CODES)) if (it.screen === key) c.codes.add(it.code);
    if (ROOTS_EXTRA[c.name]) c.codes.add(ROOTS_EXTRA[c.name]);
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const e of edges) {
      const from = comps.get(e.from)!, to = comps.get(e.to); if (!to) continue;
      const pass = e.restrict.length ? e.restrict.filter(x => from.codes.has(x) || !from.codes.size) : [...from.codes];
      for (const x of pass) if (!to.codes.has(x)) { to.codes.add(x); changed = true; }
    }
  }
  for (const b of boxes) { const cc = [...comps.get(b.comp)!.codes]; b.codes = b.codes.length ? b.codes.filter(x => cc.includes(x)) : cc; if (!b.codes.length) b.codes = cc.length ? cc : []; }
  for (const t of tabs) { const cc = [...comps.get(t.comp)!.codes]; t.codes = t.codes.length ? t.codes.filter(x => cc.includes(x)) : cc; }
  return { boxes, tabs, parsed };
}

export function problems(boxes: Box[], tabs: TabSite[]) {
  const out: string[] = []; const seen = new Map<string, string>();
  for (const b of boxes) {
    const at = `${b.file}:${b.line}`;
    if (!b.sn) { out.push(`${at} box "${b.title}" has no screen number: run npx tsx scripts/screen-numbers.ts`); continue; }
    if (!/^[1-9]\d*$/.test(b.sn)) out.push(`${at} box number "${b.sn}" should be a plain number`);
    if (!b.codes.length) out.push(`${at} box "${b.title}" is not reached from any screen in main.tsx (a page outside the menus: add it to EXTRA and ROOTS_EXTRA in scripts/screen-numbers.ts)`);
    for (const c of b.codes) { const k = c + '-' + b.sn, was = seen.get(k); if (was && was !== at) out.push(`${at} ${k} is also used at ${was}`); else seen.set(k, at); }
  }
  for (const t of tabs) if (/^T\d+$/.test(t.sn)) for (const c of t.codes) { const k = c + '-' + t.sn, was = seen.get(k); if (was) out.push(`${t.file}:${t.line} ${k} is also used at ${was}`); else seen.set(k, `${t.file}:${t.line}`); }
  return out;
}

function assign(boxes: Box[], parsed: { f: string; src: string }[]) {
  const used = new Map<string, Set<number>>(); const u = (c: string) => used.get(c) || used.set(c, new Set()).get(c)!;
  for (const b of boxes) if (b.sn) for (const c of b.codes.length ? b.codes : [b.file]) u(c).add(+b.sn);
  const edits = new Map<string, { pos: number; text: string }[]>();
  for (const b of boxes) if (!b.sn) {
    const cs = b.codes.length ? b.codes : [b.file]; let n = 1; while (cs.some(c => u(c).has(n))) n++;
    cs.forEach(c => u(c).add(n)); b.sn = String(n);
    (edits.get(b.file) || edits.set(b.file, []).get(b.file)!).push({ pos: b.pos, text: ` data-sn="${n}"` });
  }
  for (const [f, es] of edits) {
    let src = parsed.find(p => p.f === f)!.src;
    for (const e of es.sort((a, b) => b.pos - a.pos)) src = src.slice(0, e.pos) + e.text + src.slice(e.pos);
    fs.writeFileSync(path.join(SCREENS, f), src);
  }
  return [...edits.values()].reduce((s, e) => s + e.length, 0);
}

type Row = { no: string; kind: string; module: string; group: string; screen: string; title: string; when: string; source: string };
export function rows(boxes: Box[], tabs: TabSite[]): Row[] {
  const out: Row[] = []; const order: string[] = [];
  const info = (c: string) => { const it = CODES[c] as any; if (it) { const g = MODULES.find(m => m.name === it.module)?.groups.find(g => g.items.some(i => i.code === c)); return { module: it.module, group: g?.name || '', title: it.title }; } const e = EXTRA[c]; return e ? { module: e.module, group: e.group, title: e.title } : { module: '?', group: '', title: c }; };
  for (const m of MODULES) for (const g of m.groups) for (const it of g.items) if (!order.includes(it.code)) order.push(it.code);
  order.unshift('HOME'); order.push(...Object.keys(EXTRA));
  for (const c of order) {
    const i = info(c); const built = !!(CODES[c]?.screen) || !!EXTRA[c];
    out.push({ no: c, kind: 'Screen', module: i.module, group: i.group, screen: c, title: i.title, when: built ? (EXTRA[c]?.how || 'menu or Ctrl K') : 'not built yet', source: '' });
    for (const t of tabs.filter(t => t.codes.includes(c))) {
      if (/^T\d+$/.test(t.sn)) out.push({ no: `${c}-${t.sn}`, kind: 'Tab', module: i.module, group: i.group, screen: c, title: t.labels[0] || '', when: '', source: `${t.file}:${t.line}` });
      else { const off = +(t.sn.match(/\+\s*(\d+)\)/)?.[1] || 1); t.labels.forEach((l, k) => out.push({ no: `${c}-T${k + off}`, kind: 'Tab', module: i.module, group: i.group, screen: c, title: l, when: '', source: `${t.file}:${t.line}` })); }
    }
    for (const b of boxes.filter(b => b.codes.includes(c)).sort((a, b) => +a.sn! - +b.sn!))
      out.push({ no: `${c}-${b.sn}`, kind: b.when === 'form' ? 'Form or pop-up' : 'Box', module: i.module, group: i.group, screen: c, title: b.title + (b.repeat ? ' (one box for each: .1, .2 ...)' : ''), when: b.when === 'form' ? 'when opened' : b.when === 'box' ? 'only sometimes' : 'always', source: `${b.file}:${b.line}` });
  }
  for (const [no, where, title] of SHELL_AND_PHONE) out.push({ no, kind: no.includes('-') && !/-T\d/.test(no) ? 'Form or pop-up' : no.includes('-T') ? 'Tab' : 'Screen', module: where === 'Phone app' ? 'Phone app (#/m)' : 'Every screen', group: where, screen: no.split('-')[0], title, when: '', source: where === 'Phone app' ? 'mobile.tsx' : 'shell/Shell.tsx' });
  return out;
}

function writeDocs(r: Row[]) {
  const md = ['# Numera screen numbers', '',
    'Every screen, tab and box in the web app has a number to quote when testing or reporting a problem.', '',
    '- **Screen**: its code, e.g. `EM01`. Shown at the left of the status bar at the bottom of every screen.',
    '- **Tab** inside a screen: `EM01-T2`. The status bar shows the open tab\'s number instead of the screen\'s.',
    '- **Box** (a panel, side form, pop-up or detail view): `EM01-3`. Shown in grey just before the box title.',
    '- A box drawn more than once on a screen (one per table, bank or month) gets .1, .2 ... after its number, in the order shown: `G901-1.3`.',
    '- A box used by several screens takes the code of the screen you are on (the Voucher form reads `PV01-2` on Payment Voucher, `JV01-2` on Journal).', '',
    'This list is made by `npx tsx scripts/screen-numbers.ts` from the screens themselves; numbers never change once given.', '',
    `${r.filter(x => x.kind === 'Screen').length} screens, ${r.filter(x => x.kind === 'Tab').length} tabs, ${r.filter(x => x.kind !== 'Screen' && x.kind !== 'Tab').length} boxes, forms and pop-ups.`, ''];
  let mod = '';
  for (const x of r) {
    if (x.module !== mod) { mod = x.module; md.push('', `## ${mod}`, '', '| No. | Kind | Name | Shows | Source |', '|---|---|---|---|---|'); }
    md.push(`| \`${x.no}\` | ${x.kind} | ${x.kind === 'Screen' ? `**${x.title}**${x.group ? ` (${x.group})` : ''}` : x.title.replace(/\|/g, '/')} | ${x.when} | ${x.source} |`);
  }
  fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'docs/screen-numbers.md'), md.join('\n') + '\n');
  const csv = [['No.', 'Kind', 'Module', 'Group', 'Screen', 'Name', 'Shows', 'Source'], ...r.map(x => [x.no, x.kind, x.module, x.group, x.screen, x.title, x.when, x.source])]
    .map(l => l.map(v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v).join(',')).join('\n');
  fs.writeFileSync(path.join(ROOT, 'docs/screen-numbers.csv'), csv + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const check = process.argv.includes('--check');
  let s = scan();
  if (!check) { const n = assign(s.boxes, s.parsed); if (n) { console.log(`Numbered ${n} new boxes.`); s = scan(); } }
  const p = problems(s.boxes, s.tabs);
  if (p.length) { console.error(p.join('\n')); process.exit(1); }
  if (!check) { const r = rows(s.boxes, s.tabs); writeDocs(r); console.log(`docs/screen-numbers.md: ${r.length} numbers.`); }
  else console.log('Screen numbers OK.');
}
