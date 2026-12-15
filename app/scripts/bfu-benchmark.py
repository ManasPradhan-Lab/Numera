# Bank feeds and UPI benchmark grid: Numera vs Indian products (python3 scripts/bfu-benchmark.py out.xlsx).
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
P = ['TallyPrime (Connected Banking)', 'Zoho Books India', 'RazorpayX', 'Busy', 'myBillBook']
# area, feature, why it matters, TP, ZB, RX, BU, MB, numera before, numera plan id
R = [
('Feeds','Statement import from any bank CSV / Excel with column auto-detect','Every bank, incl. co-operative banks','Y','Y','N','Y','P','P (one generic CSV)','BFU-01'),
('Feeds','Ready formats of 20+ Indian banks (SBI, HDFC, ICICI, Axis, Kotak, PSU banks, co-op)','No column mapping','Y','P','N','P','N','N','BFU-01'),
('Feeds','MT940 and CAMT.053 corporate statements','Corporate banking downloads','P','Y','N','N','N','N','BFU-01'),
('Feeds','Direct bank connection (API) for current accounts','No downloads','Y (4 banks)','Y (Yodlee / few direct)','Y (RBL, ICICI ...)','N','N','P (push by API key; a bank API needs a paid provider, not signed)','-'),
('Feeds','Account Aggregator consents and FI data (RBI AA framework)','Any bank in AA, with consent','N','N','N','N','N','N','BFU-02'),
('Feeds','Push lines by API key from a bank or AA provider','Automation','N','P','Y','N','N','P (generic API)','BFU-01'),
('Feeds','Duplicates skipped across file and feed (UTR / txn id)','No double entries','Y','Y','Y','P','P','P','BFU-01'),
('Checks','Running balance check: missing lines flagged','Statements cut or pages missing','P','N','N','N','N','N','BFU-07'),
('Checks','Bank balance vs books on the same day, per bank','Cash truth','Y','Y','Y','P','P','P','BFU-07'),
('Checks','Low balance and large debit alerts','Fraud and cash control','P','N','Y','N','N','N','BFU-07'),
('Narration','Mode, UTR / RRN, UPI ID and name read from narration','Matching and audit','P','P','Y','N','N','N','BFU-03'),
('Rules','Bank rules: words, UPI ID, mode, amount, in/out -> ledger','Repeat lines post themselves','P','Y','P','N','N','N','BFU-03'),
('Rules','Rule tried on open lines before saving; rule from a line','Safe automation','N','P','N','N','N','N','BFU-03'),
('Rules','Post on import or on one click; priorities','Control','P','Y','N','N','N','N','BFU-03'),
('Matching','Auto-match to book entries by amount, number and date','BRS in minutes','Y','Y','P','Y','P','Y','BFU-06'),
('Matching','Post a line to a ledger and invoice in one step','Fast data entry','Y','Y','P','P','P','Y','BFU-06'),
('UPI','Company UPI IDs by bank, payment link and QR for any amount / invoice','Collect anywhere','Y','Y','Y','P','Y','P (invoice only)','BFU-04'),
('UPI','UPI credits fitted to open invoices (number, payer UPI ID, amount, name)','UPI is most receipts','P','P','P','N','P','N','BFU-04'),
('UPI','Payer UPI IDs learned per customer','Next time is automatic','N','N','P','N','N','N','BFU-04'),
('UPI','UPI collections report by day with waiting items','Daily cash-up','P','P','Y','N','Y','N','BFU-04'),
('Gateways','Gateway / PSP settlement file (Razorpay, PhonePe, Paytm, Cashfree, PayU)','Online sales','N','P','Y (own only)','N','N','N','BFU-05'),
('Gateways','MDR fee and GST on fee posted; refunds netted; payout tied to bank line','Correct books, ITC','N','P','P','N','N','N','BFU-05'),
('Gateways','Receipts for invoices named in the settlement','No manual receipts','N','P','N','N','N','N','BFU-05'),
('Gateways','MDR % by gateway report','Negotiate charges','N','N','P','N','N','N','BFU-05'),
('Reports','Dashboard: cash across banks, lines to post, % done without typing','Owner view','P','P','Y','N','P','N','BFU-08'),
('Reports','Import log with balance check, export to Excel','Audit trail','P','P','Y','N','N','N','BFU-08'),
('Platform','Payments from software (bulk NEFT / UPI payouts)','One place to pay','Y','Y','Y','N','N','Y (e-Payments EP01)','-'),
('Platform','Keyboard-first screens','Accountants on keyboard','Y','N','N','Y','N','Y','-'),
('Platform','Hindi menus','Smaller towns','N','P','N','P','Y','Y','-'),
('Platform','Sold alone or in full ERP (module on/off)','Commercial flexibility','N','N','Y','N','N','Y','BFU-08'),
]
def score(v):
    v = str(v); return 1 if v.startswith('Y') else 0.5 if v.startswith('P') else 0
wb = Workbook(); ws = wb.active; ws.title = 'Feature grid'
ws.append(['Sr.', 'Area', 'Feature', 'Why it matters'] + P + ['Numera before', 'Numera after build', 'Numera feature'])
fill = {'Y': 'C6EFCE', 'P': 'FFEB9C', 'N': 'FFC7CE'}
for i, r in enumerate(R, 1): ws.append([i, r[0], r[1], r[2], *r[3:8], r[8], 'Y' if r[9] != '-' else r[8], r[9]])
thin = Side(style='thin', color='BBBBBB')
for c in ws[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='1F3A5F'); c.alignment = Alignment(wrap_text=True, vertical='center')
for row in ws.iter_rows(min_row=2):
    for c in row:
        c.border = Border(top=thin, bottom=thin, left=thin, right=thin); c.alignment = Alignment(wrap_text=True, vertical='top')
        if 5 <= c.column <= 11 and c.value and str(c.value)[0] in fill: c.fill = PatternFill('solid', fgColor=fill[str(c.value)[0]])
for i, w in enumerate([5, 11, 50, 26, 14, 14, 13, 10, 12, 16, 12, 11], 1): ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = 'E2'
s = wb.create_sheet('Summary'); s.append(['Product', 'Score %']); [setattr(c, 'font', Font(bold=True)) for c in s[1]]
def pct(rows, k): return round(sum(score(r[k]) for r in rows) / len(rows) * 100, 1)
for i, p in enumerate(P): s.append([p, pct(R, 3 + i)])
s.append(['Numera before', pct(R, 8)])
after = [tuple(list(r[:8]) + ['Y' if r[9] != '-' else r[8]] + [r[9]]) for r in R]
s.append(['Numera after build', pct(after, 8)])
s.append([]); s.append(['Y = built in; P = partial, few banks, paid add-on or higher plan; N = not available.'])
s.append(['Sources: tallysolutions.com connected banking pages and help (Axis, SBI, ICICI, Kotak; TallyPrime 6.0+ banking, 7.0+ payments), zoho.com/in/books banking and add-on pages (Yodlee feeds, ICICI / Kotak / HSBC / Yes direct), razorpay.com/x, busy.in, mybillbook.in; checked 15 Dec 2026. Feature-level detail is not always public: P where a product shows it only generically.'])
s.column_dimensions['A'].width = 34; s.column_dimensions['B'].width = 12
p = wb.create_sheet('Build plan'); p.append(['ID', 'Feature', 'What Numera will do']); [setattr(c, 'font', Font(bold=True)) for c in p[1]]
for x in [
 ('BFU-01', 'Bank connections and statement imports', 'One feed per bank ledger (file, Account Aggregator, API push, e-mailed statement); 24 Indian bank formats found from the file, any CSV with the usual columns, MT940, CAMT.053; preview with balance check; duplicates skipped by UTR / txn id / narration across sources; pause and resume'),
 ('BFU-02', 'Account Aggregator', 'Consents per bank with AA (OneMoney, Finvu, CAMS, Anumati, NADL, Saafe ...), period, frequency, expiry and handle; status pending / active / paused / revoked / expired; AA FI JSON (ReBIT) brought in by file or pushed by the provider'),
 ('BFU-03', 'Narrations and bank rules', 'Mode, UTR / RRN, UPI ID and name read from each narration; rules by words, pattern, UPI ID, mode, amount and side to a ledger with a narration template; try on open lines; make from a line; post on import or on Run'),
 ('BFU-04', 'UPI', 'Own UPI IDs by bank; parties\' UPI IDs typed or learned; UPI link and QR for any amount and invoice; UPI / IMPS credits fitted to open invoices and posted when one fits; collections by day'),
 ('BFU-05', 'Gateway settlements', 'Settlement reports of Razorpay, PhonePe, Paytm, Cashfree, PayU, Pine Labs ...; receipts for invoices named; payout journal (bank net, MDR charges, GST on charges, clearing) tied to the bank credit; MDR % by gateway'),
 ('BFU-06', 'Feed lines', 'Every line with what was read and how it reached the books (matched, rule, UPI, settlement, by hand); post to a ledger and bill in one step; run rules and UPI again'),
 ('BFU-07', 'Balance checks and alerts', 'Bank balance vs books per bank; statements with missing lines; feeds not updated in 3 days; low balance; large debits; AA consents expiring; in the main alerts'),
 ('BFU-08', 'Dashboard and module', 'Cash across banks, lines to post, % done without typing, UPI this month, settlements to post; import log; module "bankfeeds" (needs Banking)'),
]: p.append(list(x))
for i, w in enumerate([10, 30, 120], 1): p.column_dimensions[get_column_letter(i)].width = w
wb.save(sys.argv[1]); print('saved')
for i, pn in enumerate(P): print(pn, pct(R, 3 + i))
print('Numera before', pct(R, 8), 'after', pct(after, 8))
