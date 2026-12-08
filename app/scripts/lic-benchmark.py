# Licence and renewal tracker benchmark grid: Numera vs leading products (python3 scripts/lic-benchmark.py out.xlsx).
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
P = ['Komrisk (Lexplosion)', 'TeamLease RegTech RegTrack', 'Legasis Compliance', 'Zoho Creator licence app', 'TallyPrime']
# area, feature, why it matters, KR, TL, LG, ZC, TP, numera before, numera plan id
R = [
('Register','Ready list of Indian licence types (factory, CTE/CTO, FSSAI, fire NOC, trade, S&E, IEC, BIS, drug, legal metrology, CLRA, boiler, PESO, CGWA)','No setup from scratch','Y','Y','Y','N','N','N','LIC-01'),
('Register','Each type with authority, law, usual validity and renewal lead time','Right reminders by default','Y','Y','P','N','N','N','LIC-01'),
('Register','Licences per site / plant / branch with number, authority, issue and expiry','One register for all locations','Y','Y','Y','Y','N','P (document vault)','LIC-01'),
('Register','Owner and back-up owner per licence','Someone answers for it','Y','Y','Y','P','N','P','LIC-01'),
('Register','Lifetime licences (IEC, Udyam) without expiry','Not every licence expires','Y','Y','Y','Y','N','Y','LIC-01'),
('Register','Licensed capacity / limits (workers, HP, products, quantity)','Breach = penalty','P','P','P','P','N','N','LIC-01'),
('Register','Import licences from Excel','Fast start','Y','Y','Y','Y','N','N','LIC-01'),
('Alerts','Expiry status: valid, renew now, expiring, expired','At a glance','Y','Y','Y','Y','N','P','LIC-02'),
('Alerts','Reminders before due and escalation to manager after','Nothing lapses','Y','Y','Y','P','N','P','LIC-02'),
('Alerts','Renewal dues in the main compliance calendar with tax filings','One calendar','P','P','P','N','N','N','LIC-02'),
('Alerts','Daily alert digest by e-mail / WhatsApp','Busy owners','Y','Y','P','P','N','P','LIC-02'),
('Documents','Licence copy, application, challan, certificates attached','Proof in one place','Y','Y','Y','Y','N','P','LIC-03'),
('Documents','Versions kept for each renewal (history)','Old licence still needed for audit','Y','Y','P','P','N','P','LIC-03'),
('Documents','Checklist of documents needed for each renewal','Fewer trips to authority','P','P','P','N','N','N','LIC-03'),
('Renewal','Renewal workflow with steps (prepare, apply, fee, inspection, received)','Track progress','Y','Y','Y','P','N','N','LIC-04'),
('Renewal','Application / acknowledgement number and portal (Nivesh Mitra, FoSCoS, OCMMS)','Follow-up with authority','P','Y','P','P','N','N','LIC-04'),
('Renewal','Applied in time = deemed valid while pending','Correct status','P','P','N','N','N','N','LIC-04'),
('Renewal','New validity on approval, previous closed into history','Clean register','Y','Y','Y','P','N','N','LIC-04'),
('Renewal','Amendments, surrender and cancellation','Real life changes','Y','Y','P','N','N','N','LIC-04'),
('Fees','Fees and late fees recorded per renewal','Know the cost','P','P','P','P','N','N','LIC-05'),
('Fees','Fee posted to books as payment voucher (expense ledger, bank)','No double entry','N','N','N','N','P','N','LIC-05'),
('Fees','Multi-year fee spread as prepaid expense','Correct profit','N','N','N','N','N','N','LIC-05'),
('Fees','Fees by licence / site / year report and budget','Spend control','P','P','P','P','N','N','LIC-05'),
('Conditions','Conditions of consent / licence as obligations with due dates','CTO / FSSAI conditions','Y','Y','Y','N','N','N','LIC-06'),
('Conditions','Periodic returns from licences (Environment Statement Form V, FSSAI D1, factory annual return, hazardous waste Form 4)','Returns are often missed','Y','Y','Y','N','N','N','LIC-06'),
('Conditions','Mark done with evidence and date','Audit trail','Y','Y','Y','P','N','P','LIC-06'),
('Inspections','Inspections, notices and directions from authorities','Track replies','Y','Y','Y','P','N','N','LIC-07'),
('Inspections','Reply due dates, action taken, closure','No missed reply','Y','Y','Y','P','N','N','LIC-07'),
('Inspections','Penalties paid posted to books','Know the cost','N','N','N','N','N','N','LIC-07'),
('Reports','Dashboard: by status, site, authority; expiring in 30/60/90 days','Management view','Y','Y','Y','P','N','N','LIC-08'),
('Reports','Compliance score per site','Board reporting','Y','Y','Y','N','N','N','LIC-08'),
('Reports','Export to Excel / PDF','Share with auditor','Y','Y','Y','Y','N','Y','LIC-08'),
('Platform','Linked to accounting, HR (CLRA, S&E) and fleet on one database','No silo','N','P','N','N','P','P','LIC-08'),
('Platform','Legal update library (law changes)','Know new rules','Y','Y','Y','N','N','N','-'),
('Platform','Managed service (consultants obtain licences)','Hands-off','P','Y','P','N','N','N','-'),
('Platform','Phone access','Plant heads on phones','Y','Y','Y','Y','N','Y','-'),
('Platform','Keyboard-first screens','Executives on keyboard','P','P','P','P','Y','Y','-'),
('Platform','Sold alone, in a bundle or as full ERP (module on/off)','Commercial flexibility','Y','Y','Y','Y','N','Y','LIC-08'),
('Platform','Price for SMEs (low per-user / per-company)','Affordability','P','P','P','Y','Y','Y','-'),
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
for i, w in enumerate([5, 12, 50, 26, 13, 14, 13, 13, 11, 16, 12, 11], 1): ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = 'E2'
s = wb.create_sheet('Summary')
s.append(['Product', 'Score %']); [setattr(c, 'font', Font(bold=True)) for c in s[1]]
def pct(rows, k): return round(sum(score(r[k]) for r in rows) / len(rows) * 100, 1)
for i, p in enumerate(P): s.append([p, pct(R, 3 + i)])
s.append(['Numera before', pct(R, 8)])
after = [tuple(list(r[:8]) + ['Y' if r[9] != '-' else r[8]] + [r[9]]) for r in R]
s.append(['Numera after build', pct(after, 8)])
s.append([]); s.append(['Y = built in; P = partial, paid add-on, generic or higher plan; N = not available.'])
s.append(['Sources: product pages and listings of Komrisk (komrisk.com, Capterra/G2), TeamLease RegTech (teamleaseregtech.com RegTrack, licence management module, industrial licensing service), Legasis (legasis.in), Zoho Creator marketplace licence/permit tracker apps, tallysolutions.com; checked 8 Dec 2026. Feature-level detail is not always public: P where a product shows it only generically.'])
s.append(['Note: ComplyCube is a KYC / identity product, not a licence tracker, so it is not compared.'])
s.column_dimensions['A'].width = 34; s.column_dimensions['B'].width = 12
p = wb.create_sheet('Build plan')
p.append(['ID', 'Feature', 'What Numera will do']); [setattr(c, 'font', Font(bold=True)) for c in p[1]]
for x in [
 ('LIC-01', 'Licence register and types', '30+ Indian licence types ready (authority, law, validity, lead days, documents needed); licences per site with number, authority, dates, owner and back-up, licensed capacity; lifetime licences; CSV import'),
 ('LIC-02', 'Expiry status, alerts and calendar', 'Valid / renew now / expiring / expired / renewal applied; alerts to owner, escalation after expiry; renewals and licence returns shown in Compliance Calendar CAL1'),
 ('LIC-03', 'Document vault', 'Licence copy, application, challan, certificate files kept per licence and per renewal; history of every version; documents-needed checklist from the type'),
 ('LIC-04', 'Renewal workflow', 'Start renewal, steps (documents ready, applied, fee paid, inspection, approved), portal and acknowledgement number, deemed valid while applied in time, approval sets new validity and closes the old into history; amend, surrender'),
 ('LIC-05', 'Fees to books', 'Fee and late fee per renewal posted as a payment voucher (Licence and Registration Fees ledger, chosen bank or cash); prepaid spread for multi-year fees; fees by licence, site and year'),
 ('LIC-06', 'Conditions and licence returns', 'Conditions of consent and periodic returns per licence (monthly/quarterly/half-yearly/annual) with next due; mark done with date and reference; shown in CAL1'),
 ('LIC-07', 'Inspections and notices', 'Inspection visits, notices, directions with reply due, action taken, closure; penalty posted to books'),
 ('LIC-08', 'Dashboard, reports and module', 'Dashboard by status, site and authority, 30/60/90 day expiry, compliance score per site, fees report, CSV export; module "licences" for sale alone, bundled or in full ERP; app link /app/licences/ and demo sign-in licences@numera.ai'),
]: p.append(list(x))
for i, w in enumerate([10, 30, 120], 1): p.column_dimensions[get_column_letter(i)].width = w
wb.save(sys.argv[1]); print('saved')
for i, pn in enumerate(P): print(pn, pct(R, 3 + i))
print('Numera before', pct(R, 8), 'after', pct(after, 8))
