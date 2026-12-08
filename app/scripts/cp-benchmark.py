# Customer portal benchmark grid: Numera vs leading products (python3 scripts/cp-benchmark.py out.xlsx).
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
P = ['Zoho Books customer portal', 'Odoo portal', 'Chargebee self-serve portal', 'Dynamics 365 BC + Power Pages', 'TallyPrime']
# area, feature, why it matters, ZB, OD, CB, BC, TP, numera before, numera plan id
R = [
('Sign-in','Customer sign-in with e-mail and password','A real portal, not a one-off link','Y','Y','Y','Y','N','N (private link only)','CPT-01'),
('Sign-in','Invite by e-mail, customer sets own password','No passwords sent by staff','Y','Y','Y','Y','N','N','CPT-01'),
('Sign-in','Several people per customer, customer admin adds colleagues','Accounts and purchase teams both log in','P','Y','N','Y','N','N','CPT-01'),
('Sign-in','One login across several companies of the seller','Groups with many GSTINs','N','Y','N','P','N','N','CPT-01'),
('Sign-in','Lockout after wrong tries, idle sign-out','Security','Y','Y','Y','Y','N','N','CPT-01'),
('Sign-in','Private link without sign-in (WhatsApp)','Indian SMEs share by WhatsApp','P','Y','Y','N','N','Y','-'),
('Account','Home: balance, overdue, next due, recent activity','One glance','Y','Y','Y','P','N','P','CPT-02'),
('Account','Invoices list with status, search, period filter','Find a bill','Y','Y','Y','Y','N','P','CPT-02'),
('Account','Invoice view and PDF download','Pass to accounts','Y','Y','Y','Y','N','P (print only)','CPT-02'),
('Account','Credit and debit notes','Full picture','Y','Y','Y','Y','N','Y','CPT-02'),
('Account','Statement of account for any period','Reconcile','Y','P','N','Y','N','Y','CPT-02'),
('Account','Statement download (PDF / CSV)','Send to auditor','Y','P','N','Y','N','N','CPT-02'),
('Account','Outstanding with ageing buckets (0-30, 31-60, 61-90, 90+)','Customer sees what is late','P','N','N','P','N','N','CPT-02'),
('Account','Payment history with receipts','Proof of payment','Y','Y','Y','Y','N','P','CPT-02'),
('Payments','Pay one invoice online','Faster collection','Y','Y','Y','P','N','P (UPI intent)','CPT-03'),
('Payments','Pay several invoices together, part payment','Real-life payments','Y','P','N','P','N','N','CPT-03'),
('Payments','Indian gateway (Razorpay / Cashfree / PayU), UPI, netbanking, cards','Indian customers','Y','Y','Y','P','N','N','CPT-03'),
('Payments','Gateway test mode','Try without real money','Y','Y','Y','P','N','N','CPT-03'),
('Payments','Paid online = receipt posted against the bills automatically','No manual entry','Y','Y','Y','P','N','N','CPT-03'),
('Payments','Gateway charges booked to an expense ledger','Correct books','Y','P','P','N','N','N','CPT-03'),
('Payments','Webhook signature check, no double posting','Safety','Y','Y','Y','P','N','N','CPT-03'),
('Payments','Report a bank transfer (UTR) for checking','NEFT/RTGS still common','N','N','N','N','N','Y','-'),
('Quotes & orders','View quotations','Sales cycle online','Y','Y','P','Y','N','N','CPT-04'),
('Quotes & orders','Accept quote with typed name signature and PO number','Fast approval, proof','Y','Y','P','P','N','N','CPT-04'),
('Quotes & orders','Decline or ask changes with reason','Feedback to sales','Y','Y','N','P','N','N','CPT-04'),
('Quotes & orders','Accepted quote becomes sales order (staff one click or auto)','No re-typing','P','Y','N','P','N','N','CPT-04'),
('Quotes & orders','Order status: ordered, delivered, pending quantity','Fewer calls','P','Y','N','Y','N','N','CPT-04'),
('Quotes & orders','Reorder: ask a new quote from an earlier order','Repeat buying','N','Y','N','P','N','N','CPT-04'),
('Documents','Download TDS certificates or upload Form 16A for TDS deducted','Indian TDS on receipts','N','N','N','N','N','N','CPT-05'),
('Documents','Uploaded Form 16A checked and booked to TDS Receivable against bills','Closes the bill short by TDS','N','N','N','N','N','N','CPT-05'),
('Documents','Balance confirmation: confirm or dispute year-end balance','Audit requirement','N','N','N','N','N','N','CPT-05'),
('Documents','Shared documents (price list, agreement)','One place for papers','P','Y','N','Y','N','N','CPT-05'),
('Documents','Customer uploads documents (PO, GST certificate)','KYC and orders','Y','Y','N','P','N','N','CPT-05'),
('Disputes','Raise a dispute on an invoice (short supply, rate, damage)','Structured complaint','N','P (via ticket)','N','P','N','N','CPT-06'),
('Disputes','Conversation on the dispute, status visible','Transparency','N','P','N','P','N','N','CPT-06'),
('Disputes','Disputed bill excluded from reminders while open','No angry reminders','N','N','N','N','N','N','CPT-06'),
('Disputes','Resolve with credit note link','Closes the loop','N','N','N','P','N','N','CPT-06'),
('One place','Subscriptions: view, change, pause, cancel','Recurring customers','P (Zoho Billing)','Y','Y','N','N','Y','CPT-07'),
('One place','Helpdesk tickets in the same login','Service and money together','P (Zoho Desk)','Y','N','P','N','P (separate link)','CPT-07'),
('One place','Rental hires and booking requests','Rental customers','N','Y','N','N','N','Y','CPT-07'),
('One place','Projects / timesheets visible','Service firms','Y','Y','N','P','N','N','-'),
('Seller side','Staff list of portal sign-ins, invite, disable','Control','Y','Y','Y','Y','N','N','CPT-08'),
('Seller side','Portal activity log (who saw, paid, accepted)','Audit trail','Y','P','Y','P','N','P','CPT-08'),
('Seller side','Inbox: quote responses, disputes, Form 16A, payments','Nothing missed','P','P','P','P','N','P','CPT-08'),
('Seller side','Settings: what customers see, gateway, charges ledger','Control','Y','Y','Y','P','N','N','CPT-08'),
('Platform','GST tax invoice format, HSN, IRN/QR on invoice','Indian invoices','Y','P','P','P','Y','Y','-'),
('Platform','Phone-friendly portal pages','Customers use phones','Y','Y','Y','Y','N','Y','-'),
('Platform','Keyboard-first staff screens','Executives on keyboard','P','P','P','P','Y','Y','-'),
('Platform','Sold alone, in a bundle or as full ERP (module on/off)','Commercial flexibility','P','Y','N','N','N','Y','CPT-08'),
('Platform','Hindi screens','Indian staff','P','P','N','N','Y','Y','-'),
]
def score(v):
    v = str(v); return 1 if v.startswith('Y') else 0.5 if v.startswith('P') else 0
wb = Workbook(); ws = wb.active; ws.title = 'Feature grid'
ws.append(['Sr.', 'Area', 'Feature', 'Why it matters'] + P + ['Numera before', 'Numera after build', 'Numera feature'])
fill = {'Y': 'C6EFCE', 'P': 'FFEB9C', 'N': 'FFC7CE'}
for i, r in enumerate(R, 1):
    ws.append([i, r[0], r[1], r[2], *r[3:8], r[8], 'Y' if r[9] != '-' else r[8], r[9]])
thin = Side(style='thin', color='BBBBBB')
for c in ws[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='1F3A5F'); c.alignment = Alignment(wrap_text=True, vertical='center')
for row in ws.iter_rows(min_row=2):
    for c in row:
        c.border = Border(top=thin, bottom=thin, left=thin, right=thin); c.alignment = Alignment(wrap_text=True, vertical='top')
        if 5 <= c.column <= 11 and c.value and str(c.value)[0] in fill: c.fill = PatternFill('solid', fgColor=fill[str(c.value)[0]])
for i, w in enumerate([5, 14, 46, 30, 14, 12, 14, 16, 12, 18, 12, 11], 1): ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = 'E2'
s = wb.create_sheet('Summary')
s.append(['Product', 'Score %']); [setattr(c, 'font', Font(bold=True)) for c in s[1]]
def pct(rows, k): rows = [r for r in rows if r[k] != '-']; return round(sum(score(r[k]) for r in rows) / len(rows) * 100, 1)
for i, p in enumerate(P): s.append([p, pct(R, 3 + i)])
s.append(['Numera before', pct(R, 8)])
after = [tuple(list(r[:8]) + ['Y' if r[9] != '-' else r[8]] + [r[9]]) for r in R]
s.append(['Numera after build', pct(after, 8)])
s.append([]); s.append(["Y = built in; P = partial, paid add-on or higher plan; N = not available."])
s.append(['Sources: zoho.com/books/customer-portal and help docs, odoo.com portal/sales/subscriptions pages, chargebee.com self-serve portal docs, Microsoft Learn (Business Central + Power Pages), tallysolutions.com; checked 8 Dec 2026. Plan-level detail varies; treat as a guide.'])
s.column_dimensions['A'].width = 34; s.column_dimensions['B'].width = 12
p = wb.create_sheet('Build plan')
p.append(['ID', 'Feature', 'What Numera will do']); [setattr(c, 'font', Font(bold=True)) for c in p[1]]
for x in [
 ('CPT-01', 'Customer sign-ins', 'Staff invite customer contacts by e-mail (one-time link, own password); several people per customer, customer admin adds colleagues; one login across companies; lockout, 12 h session, 60 min idle; private WhatsApp link stays'),
 ('CPT-02', 'Account and statement', 'Home with balance, overdue, ageing buckets; invoices and notes with search and PDF; statement for any period with CSV download; receipts'),
 ('CPT-03', 'Pay online', 'Gateway adapter (test mode built in; Razorpay/Cashfree style); pick bills, part pay; signed webhook; receipt posted against bills automatically, gateway charges to expense; no double posting'),
 ('CPT-04', 'Quotes and orders', 'View quotations, accept with typed name and PO number, decline with reason; staff turn accepted quote into sales order; order status with delivered and pending; ask for a reorder quote'),
 ('CPT-05', 'Documents, TDS and confirmations', 'Customer uploads Form 16A per quarter; staff verify and book TDS Receivable against the bills; balance confirmation confirm/dispute; shared and uploaded documents'),
 ('CPT-06', 'Disputes', 'Raise a dispute on an invoice with reason and amount; conversation; disputed bills held from reminders; resolve with credit note link'),
 ('CPT-07', 'One place for other modules', 'Subscriptions, helpdesk tickets (raise, reply) and rental hires shown in the same sign-in when those modules are on'),
 ('CPT-08', 'Seller side', 'Sales › Customer Portal screens: sign-ins, inbox (quotes, disputes, Form 16A, confirmations, online payments), activity log, settings; module customerportal for sale alone or in bundles'),
]: p.append(list(x))
for i, w in enumerate([10, 30, 120], 1): p.column_dimensions[get_column_letter(i)].width = w
wb.save(sys.argv[1]); print('saved')
for i, pn in enumerate(P): print(pn, pct(R, 3 + i))
print('Numera before', pct(R, 8), 'after', pct(after, 8))
