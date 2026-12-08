# Helpdesk and timesheets benchmark grid: Numera vs leading products.
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
P = ['Freshdesk', 'Zoho Desk', 'Zendesk', 'Odoo Helpdesk + Timesheets', 'Harvest / Zoho Projects (time)']
# area, feature, why it matters, FD, ZD, ZE, OD, TIME, numera before, numera plan id
R = [
('Tickets','Ticket inbox with status, priority, type, tags','Core of every desk','Y','Y','Y','Y','-','P (field service tickets only)','HDK-01'),
('Tickets','Teams/groups and agent assignment','Route to the right people','Y','Y','Y','Y','-','N','HDK-01'),
('Tickets','Public replies and private internal notes','Agents discuss without the customer seeing','Y','Y','Y','Y','-','N','HDK-01'),
('Tickets','Merge duplicate tickets','Same issue reported twice','Y','Y','Y','Y','-','N','HDK-01'),
('Tickets','Link ticket to customer ledger, contact, item and serial','Support sees dues, warranty and history','P','P','P','Y','-','P','HDK-01'),
('Tickets','Warranty / AMC cover detected from serial number','Free or chargeable decided automatically','N','P','N','P','-','P (service tickets)','HDK-01'),
('Tickets','Escalate to field service visit (engineer, spares)','Desk to on-site service in one click','P','P','N','Y','-','N','HDK-01'),
('Tickets','Customer 360: open tickets, invoices, dues on the ticket','Credit-hold and payment context','P','P','P','Y','-','N','HDK-01'),
('Channels','Manual / phone logging','Most Indian SMEs take calls','Y','Y','Y','Y','-','Y','HDK-01'),
('Channels','E-mail to ticket (inbound) and e-mail replies','Standard channel','Y','Y','Y','Y','-','N','HDK-04'),
('Channels','WhatsApp to ticket','Main customer channel in India','P (paid)','P (paid)','P (paid)','P','-','N','HDK-04'),
('Channels','Web form / customer portal ticket','Self-service','Y','Y','Y','Y','-','N','HDK-04'),
('SLA','SLA policies by priority (first response, resolution)','Promise and measure response','Y','Y','Y','Y','-','P (due time only)','HDK-02'),
('SLA','Business hours and holiday calendar','SLA clock runs only in working hours','Y','Y','Y','Y','-','N','HDK-02'),
('SLA','SLA paused while waiting on customer','Fair measurement','Y','Y','Y','P','-','N','HDK-02'),
('SLA','Escalation levels on breach (notify lead, owner)','Nothing slips','Y','Y','Y','P','-','N','HDK-02'),
('SLA','SLA by customer contract (AMC response hours)','Premium customers get faster SLA','P','Y','P','Y','-','P','HDK-02'),
('Automation','Auto-assignment round-robin / load-balanced','Fair distribution','Y','Y','P','Y','-','N','HDK-03'),
('Automation','Rules: when created/updated, if conditions, then actions','No manual triage','Y','Y','Y','P','-','N','HDK-03'),
('Automation','Canned replies with placeholders','Faster consistent replies','Y','Y','Y','Y','-','N','HDK-03'),
('Automation','Auto-close resolved tickets after N days','Clean backlog','Y','Y','Y','Y','-','N','HDK-03'),
('Automation','Keyword-based category and priority suggestion','Triage hint','P (AI paid)','P (Zia)','P (AI paid)','N','-','N','HDK-03'),
('Portal','Customer portal: raise, view, reply to tickets','Fewer calls','Y','Y','Y','Y','-','N','HDK-04'),
('Portal','Portal shows invoices, dues and AMC in the same login','Only possible inside an ERP','N','N','N','Y','-','P (separate link)','HDK-04'),
('Knowledge base','Articles with categories, draft/publish','Self-service answers','Y','Y','Y','Y','-','N','HDK-05'),
('Knowledge base','Public and internal-only articles','Agent playbooks','Y','Y','Y','P','-','N','HDK-05'),
('Knowledge base','Search and article suggestions on ticket / portal','Deflect tickets','Y','Y','Y','P','-','N','HDK-05'),
('Knowledge base','Helpful votes and views','Know which articles work','Y','Y','Y','N','-','N','HDK-05'),
('Feedback','CSAT survey after resolution (1-5 + comment)','Measure service','Y','Y','Y','Y','-','P (rating on service ticket)','HDK-06'),
('Reports','Dashboard: open, overdue, unassigned, due today','Daily control','Y','Y','Y','Y','-','N','HDK-06'),
('Reports','SLA compliance %, first response and resolution time','Service quality','Y','Y','Y','Y','-','N','HDK-06'),
('Reports','Agent and team performance','Manage people','Y','Y','Y','Y','-','N','HDK-06'),
('Reports','Backlog ageing and category trend','Find root causes','Y','Y','Y','P','-','N','HDK-06'),
('Billing','Entitlements: AMC hours / ticket quota used','Charge beyond contract','P','Y','N','P','-','N','HDK-07'),
('Billing','Bill ticket time to customer as GST invoice','Revenue from support','N','P (via Books)','N','Y','-','N','HDK-07'),
('Timesheets','Log time against project and task','Basic timesheet','-','P','-','Y','Y','Y','TSH-01'),
('Timesheets','Log time against helpdesk ticket','Cost of support','P (time log)','Y','P (app)','Y','-','N','TSH-01'),
('Timesheets','Internal / non-project activity types (training, admin, leave)','Full day accounted','-','P','-','Y','Y','N','TSH-01'),
('Timesheets','Weekly grid entry','Fast keyboard entry','-','Y','-','Y','Y','N','TSH-01'),
('Timesheets','Start / stop timer','Accurate time','Y','Y','P','Y','Y','N','TSH-01'),
('Timesheets','Submit week, manager approve / reject, lock','Control before billing and payroll','-','Y','-','P','Y','N','TSH-02'),
('Timesheets','Missing timesheet reminders','Complete data','-','P','-','P','Y','N','TSH-02'),
('Timesheets','Cost rate per person, project profit','Profitability','-','P','-','Y','Y','Y','TSH-03'),
('Timesheets','Utilisation: billable % and capacity per person','Productivity','-','P','-','P','Y','N','TSH-03'),
('Timesheets','Bill approved time on GST invoice','Revenue','-','P (Books)','-','Y','P (invoice, no GST)','Y (projects)','TSH-03'),
('Platform','Indian GST invoice, Tally-style books in the same system','No double entry','N','N (needs Zoho Books)','N','P (needs localisation)','N','Y','-'),
('Platform','Keyboard-first operation','Executives on keyboard','P','P','P','P','P','Y','-'),
('Platform','Sold alone, in a bundle, or as full ERP (module on/off)','Commercial flexibility','Y','Y','Y','Y','Y','P (console being built)','-'),
('Platform','Hindi and regional language screens','Indian staff','P','P','P','P','N','Y','-'),
]
def score(v):
    v = str(v)
    return 1 if v.startswith('Y') else 0.5 if v.startswith('P') else 0
wb = Workbook(); ws = wb.active; ws.title = 'Feature grid'
hdr = ['Sr.', 'Area', 'Feature', 'Why it matters'] + P + ['Numera before', 'Numera after build', 'Numera feature']
ws.append(hdr)
fill = {'Y': 'C6EFCE', 'P': 'FFEB9C', 'N': 'FFC7CE'}
for i, r in enumerate(R, 1):
    after = 'Y' if r[9] != '-' else r[8]
    ws.append([i, r[0], r[1], r[2], *r[3:8], r[8], after, r[9]])
thin = Side(style='thin', color='BBBBBB')
for c in ws[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='1F3A5F'); c.alignment = Alignment(wrap_text=True, vertical='center')
for row in ws.iter_rows(min_row=2):
    for c in row:
        c.border = Border(top=thin, bottom=thin, left=thin, right=thin); c.alignment = Alignment(wrap_text=True, vertical='top')
        if 5 <= c.column <= 11 and c.value and str(c.value)[0] in fill: c.fill = PatternFill('solid', fgColor=fill[str(c.value)[0]])
for i, w in enumerate([5, 14, 44, 34, 12, 12, 12, 14, 14, 18, 12, 11], 1): ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = 'E2'
s = wb.create_sheet('Summary')
s.append(['Product', 'Helpdesk score %', 'Timesheet score %', 'Overall %']); [setattr(c, 'font', Font(bold=True)) for c in s[1]]
hd = [r for r in R if r[0] not in ('Timesheets',)]; ts = [r for r in R if r[0] == 'Timesheets']
def pct(rows, k):
    rows = [r for r in rows if r[k] != '-']; return round(sum(score(r[k]) for r in rows) / len(rows) * 100, 1) if rows else None
cols = {**{p: 3 + i for i, p in enumerate(P)}, 'Numera before': 8}
for name, k in cols.items(): s.append([name, pct(hd, k), pct(ts, k), pct(R, k)])
after = [list(r) for r in R]
for r in after:
    if r[9] != '-': r[8] = 'Y'
s.append(['Numera after build', pct(after, 8) if False else pct([tuple(x) for x in after if x[0] != 'Timesheets'], 8), pct([tuple(x) for x in after if x[0] == 'Timesheets'], 8), pct([tuple(x) for x in after], 8)])
s.append([]); s.append(['Y = built in; P = partial, paid add-on or higher plan; N = not available; - = not the product\'s scope.'])
s.append(['Sources: vendor feature and pricing pages (freshworks.com/freshdesk, zoho.com/desk, zendesk.com, odoo.com/page/helpdesk, getharvest.com), checked 8 Dec 2026. Plan-level detail varies; treat as a guide.'])
for i, w in enumerate([30, 18, 18, 14], 1): s.column_dimensions[get_column_letter(i)].width = w
p = wb.create_sheet('Build plan')
p.append(['ID', 'Feature', 'What Numera will do']); [setattr(c, 'font', Font(bold=True)) for c in p[1]]
for x in [
 ('HDK-01', 'Tickets and inbox', 'Tickets with number, channel, team, agent, type, priority, tags; replies and internal notes; merge; customer ledger, contact, item, serial; warranty/AMC cover from serial; escalate to field service ticket; customer dues on the ticket'),
 ('HDK-02', 'SLA and business hours', 'Business hours and holidays; SLA policies by priority and by customer/AMC; clock paused on waiting for customer; breach flags; escalation levels'),
 ('HDK-03', 'Assignment and automation', 'Round-robin and least-loaded assignment per team; rules (conditions to actions) on create and update; canned replies with placeholders; auto-close after N days; keyword suggestions'),
 ('HDK-04', 'Customer portal and channels', 'Customer contact login link: raise, view, reply, rate; e-mail and WhatsApp messages turned into tickets (inbound endpoint); e-mail replies through company SMTP'),
 ('HDK-05', 'Knowledge base', 'Categories, articles draft/published, public/internal, search, views, helpful votes, suggestions on ticket and portal'),
 ('HDK-06', 'CSAT and helpdesk reports', 'Survey on resolve; dashboard: open, overdue, unassigned; SLA compliance, first response and resolution times, agent/team, backlog ageing, CSAT'),
 ('HDK-07', 'Entitlements and billing', 'AMC hours/ticket quota, usage; billable ticket time invoiced as a GST sales invoice'),
 ('TSH-01', 'Timesheet grid and timers', 'Weekly grid against project/task, ticket or internal activity; start/stop timer; keyboard entry'),
 ('TSH-02', 'Approvals and reminders', 'Submit week, approve/reject by manager, approved weeks locked; missing timesheet list and reminders'),
 ('TSH-03', 'Utilisation and costing', 'Billable %, capacity, cost by person, project, ticket and customer; export'),
]: p.append(list(x))
for i, w in enumerate([10, 30, 110], 1): p.column_dimensions[get_column_letter(i)].width = w
wb.save(sys.argv[1]); print('saved')
for name, k in cols.items(): print(name, pct(R, k))
