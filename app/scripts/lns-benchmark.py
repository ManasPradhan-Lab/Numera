# Loans and subsidies benchmark grid: Numera vs Indian products (python3 scripts/lns-benchmark.py out.xlsx).
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
P = ['TallyPrime', 'Zoho Books India', 'Busy', 'Vyapar / myBillBook', 'Consultant trackers (Excel)']
R = [
('Claims','Register of subsidies and incentives by scheme and authority','Money MSMEs leave unclaimed','N','N','N','N','Y','N','LNS-01'),
('Claims','Status from eligible to received, with queries and days waiting','Follow-up with DIC / KVIC','N','N','N','N','P','N','LNS-01'),
('Claims','Scheme limit checked against sanction','No over-booking','N','N','N','N','P','N','LNS-01'),
('Books','Sanction posted as receivable; receipt by voucher','Books match the sanction','P (manual journal)','P (manual journal)','P (manual journal)','N','N','P (manual journal)','LNS-02'),
('Books','Capital grant as deferred income released over asset life (Ind AS 20 / AS 12)','Correct P&L every year','N','N','N','N','P','N','LNS-02'),
('Books','Grant taken off asset cost or credited to the expense it pays','Choice of treatment','P','P','P','N','N','P','LNS-02'),
('Books','Clawback posted against unreleased grant','Closing within lock-in','N','N','N','N','N','N','LNS-02'),
('Subvention','Interest subvention worked out from the loan daily outstanding','Claim the right amount','N','N','N','N','P','N','LNS-03'),
('PMEGP','Margin money as 3-year TDR, lock-in from first disbursement, set off against the loan','Correct loan balance','N','N','N','N','P','N','LNS-04'),
('Guarantees','CGTMSE / CGFMU / CGSSI guarantees on loans with cover','Know what is guaranteed','N','N','N','N','P','N','LNS-05'),
('Guarantees','Annual fee from slabs, on outstanding, with GST; years unpaid','Guarantee kept alive','N','N','N','N','P','N','LNS-05'),
('Loans','EMI schedule, disbursement, repayment, CC interest (Treasury)','Loan books','P','P','P','N','N','Y (Treasury)','-'),
('Applications','Loan applications with lender, scheme and status','Track the bank','N','N','N','N','P','N','LNS-06'),
('Applications','Mudra category and Stand-Up / PMEGP limits checked','Right scheme','N','N','N','N','N','N','LNS-06'),
('Applications','Document checklist per loan and scheme','Faster sanction','N','N','N','N','P','P (loan-ready pack)','LNS-06'),
('Applications','Sanctioned loan booked into the loan register','No retyping','N','N','N','N','N','N','LNS-06'),
('Conditions','Utilisation / CA certificates and returns with repeating dates','Avoid clawback','N','N','N','N','P','N','LNS-07'),
('Conditions','Compliance calendar and alerts for conditions, lock-ins, fees','Nothing missed','N','N','N','N','N','P (calendar)','LNS-07'),
('Reports','Dashboard: eligible, waiting, to come, received, to release','Owner view','N','N','N','N','P','N','LNS-07'),
('Reports','Export of claims to Excel','Banker and auditor','N','N','N','N','Y','N','LNS-01'),
('Platform','Keyboard-first screens','Accountants on keyboard','Y','N','Y','N','N','Y','-'),
('Platform','Hindi menus','Smaller towns','N','P','P','Y','N','Y','-'),
('Platform','Sold alone or in full ERP (module on/off)','Commercial flexibility','N','N','N','N','N','Y','LNS-07'),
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
s.append(['Sources: tallysolutions.com, zoho.com/in/books, busy.in, vyaparapp.in, mybillbook.in feature pages; cgtmse.in (fee circular of March 2025), sbi.co.in PMEGP page (TDR for 3 years), mudra.org.in (Tarun Plus), standupmitra.in; checked 15 Dec 2026. Accounting products handle subsidies only by manual journals: P.'])
s.column_dimensions['A'].width = 34; s.column_dimensions['B'].width = 12
p = wb.create_sheet('Build plan'); p.append(['ID', 'Feature', 'What Numera will do']); [setattr(c, 'font', Font(bold=True)) for c in p[1]]
for x in [('LNS-01', 'Claims', 'Subsidy and incentive register with status, limits, waiting days'), ('LNS-02', 'Accounting', 'Receivable on sanction, receipt, deferred release, asset cost or expense, clawback'), ('LNS-03', 'Interest subvention', "From the linked loan's daily outstanding"), ('LNS-04', 'PMEGP', 'TDR, 3-year lock-in, set off against the loan'), ('LNS-05', 'Credit guarantees', 'CGTMSE and others, fee slabs, fee years, payment with GST'), ('LNS-06', 'Loan applications', 'Scheme limits, Mudra category, documents, booked into Treasury'), ('LNS-07', 'Conditions and dashboard', "Repeating conditions, calendar, alerts, dashboard; module 'loansubsidy'")]: p.append(list(x))
for i, w in enumerate([10, 30, 120], 1): p.column_dimensions[get_column_letter(i)].width = w
wb.save(sys.argv[1]); print('saved')
for i, pn in enumerate(P): print(pn, pct(R, 3 + i))
print('Numera before', pct(R, 8), 'after', pct(after, 8))
