# TReDS invoice discounting benchmark grid: Numera vs Indian platforms and accounting products (python3 scripts/trd-benchmark.py out.xlsx).
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
P = ['RXIL / M1xchange / Invoicemart portals', 'TallyPrime', 'Zoho Books India', 'Vayana / KredX (supply-chain finance)', 'Busy']
# area, feature, why it matters, PF, TP, ZB, VK, BU, numera before, numera plan id
R = [
('Setup','Registrations on all five TReDS platforms in one place (RXIL, M1xchange, Invoicemart, C2treds, DTX)','MSMEs register on two or three','P (one each)','N','N','P','N','N','TRD-01'),
('Setup','Platform charges, annual fee and renewal tracked','Renewal missed = units blocked','Y','N','N','N','N','N','TRD-01'),
('Setup','Customers and suppliers on each platform with limits and longest days','Units within limits','Y','N','N','P','N','N','TRD-01'),
('Units','Factoring units made from open invoices in the books (no retyping)','Saves typing, no mismatches','N','N','N','P','N','N','TRD-02'),
('Units','An invoice cannot be in two live units; part invoices','No double financing','Y','N','N','Y','N','N','TRD-02'),
('Units','Unit status: uploaded, accepted, rejected, expired, cancelled','Know where money is stuck','Y','N','N','Y','N','N','TRD-02'),
('Bids','Bids ranked by real cost (discount + fee) to the due date','Pick the cheapest','Y','N','N','Y','N','N','TRD-03'),
('Bids','Net money after platform charges and GST; effective rate a year','True cost','P','N','N','P','N','N','TRD-03'),
('Bids','Compared with the cash credit rate for the same days','Discount or draw the CC?','N','N','N','N','N','N','TRD-03'),
('Books','Financing journal posted against the customer\'s invoices, without recourse','Books right first time','N','N','N','N','N','N','TRD-04'),
('Books','Discount as finance cost; GST on charges kept for ITC check','Correct P&L and GST','N','N','N','N','N','N','TRD-04'),
('Buyer','Supplier units accepted with MSME 45-day count (43B(h))','Tax disallowance avoided','P','P (MSME ageing)','P (MSME report)','P','P','P (MSME ageing)','TRD-05'),
('Buyer','Supplier bills moved to TReDS dues when financed; paid on due date','Payables right, no default','N','N','N','N','N','N','TRD-05'),
('Buyer','Buyer mandate check (turnover above Rs 250 crore)','Legal requirement','N','N','N','N','N','N','TRD-06'),
('Dues','TReDS dues, MSME acceptance and renewals in the compliance calendar','Nothing missed','P (e-mails)','N','N','N','N','N','TRD-06'),
('Dues','Alerts: dues overdue or within 3 days, MSME units past 45 days','A missed due is a reported default','P','N','N','N','N','N','TRD-06'),
('Reports','Dashboard: awaiting acceptance, open for bids, discounted, cost, effective rate','Owner view','P','N','N','P','N','N','TRD-07'),
('Reports','Open invoices worth discounting with estimated cost','Cash planning','N','N','N','P','N','N','TRD-07'),
('Reports','Export of units to Excel','Bank and auditor','Y','N','N','Y','N','N','TRD-02'),
('Platform','Platform API connection (upload units, fetch bids)','No double entry','-','N','N','P','N','N','-'),
('Platform','Keyboard-first screens','Accountants on keyboard','N','Y','N','N','Y','Y','-'),
('Platform','Hindi menus','Smaller towns','P','N','P','N','P','Y','-'),
('Platform','Sold alone or in full ERP (module on/off)','Commercial flexibility','-','N','N','N','N','Y','TRD-07'),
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
s.append(['Sources: rxil.in, m1xchange.com, invoicemart.com, c2treds.com and dtxtreds.in features pages; RBI TReDS Directions (June 2026: five platforms, without recourse); MCA notification of November 2024 (buyers above Rs 250 crore turnover); tallysolutions.com, zoho.com/in/books, vayana.com, kredx.com, busy.in; checked 15 Dec 2026. A dash means it does not apply. Feature-level detail is not always public: P where a product shows it only generically.'])
s.column_dimensions['A'].width = 34; s.column_dimensions['B'].width = 12
p = wb.create_sheet('Build plan'); p.append(['ID', 'Feature', 'What Numera will do']); [setattr(c, 'font', Font(bold=True)) for c in p[1]]
for x in [('TRD-01', 'Platforms and parties', 'Registrations on five platforms with charges, fee and renewal; customers and suppliers on each with code, limit and longest days; own ledgers'), ('TRD-02', 'Factoring units', 'Units from open invoices (whole or part), no invoice twice, limit and days checked; draft, uploaded, accepted, rejected, expired, cancelled'), ('TRD-03', 'Bids', 'Bids with rate, fee and validity; cheapest by cost to due date; net after charges and GST; effective rate; against the cash credit'), ('TRD-04', 'Financing posted', 'Journal: bank net, discount, charges, GST on charges, customer Cr against invoices (without recourse); settled when the buyer pays'), ('TRD-05', 'Supplier units', 'Accept within 45 days for MSMEs; financed bills to TReDS Dues Payable; payment from the designated bank on the due date'), ('TRD-06', 'Dues, calendar, alerts', 'Calendar dues, MSME acceptance, renewals; alerts for dues, MSME, waiting units, buyer mandate'), ('TRD-07', 'Dashboard', "Awaiting acceptance, open for bids, discounted, cost, effective rate, saving vs CC; invoices worth discounting; module 'treds'")]: p.append(list(x))
for i, w in enumerate([10, 30, 120], 1): p.column_dimensions[get_column_letter(i)].width = w
wb.save(sys.argv[1]); print('saved')
for i, pn in enumerate(P): print(pn, pct(R, 3 + i))
print('Numera before', pct(R, 8), 'after', pct(after, 8))
