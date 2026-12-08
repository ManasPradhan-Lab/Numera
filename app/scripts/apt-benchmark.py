# Appointments and staff planning benchmark grid: Numera vs leading products. Usage: python3 apt-benchmark.py OUT.xlsx
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
P = ['Odoo Appointments + Planning', 'Zoho Bookings', 'Calendly', 'Deputy']
# area, feature, why it matters, Odoo, Zoho, Calendly, Deputy, numera before, numera plan id
R = [
('Booking setup','Appointment types: duration, buffers before/after, description, colour','Every service books differently','Y','Y','Y','-','N','APT-01'),
('Booking setup','Price and GST rate per type (billed as a service with SAC)','Indian tax invoice for paid sessions','P (no GST)','P (no GST)','P (no GST)','-','N','APT-01'),
('Booking setup','Minimum notice and how far ahead customers can book','No surprise same-hour bookings','Y','Y','Y','-','N','APT-01'),
('Booking setup','Group sessions / classes (seats per slot)','Trainings, demos, workshops','Y','Y','Y (paid)','-','N','APT-01'),
('Booking setup','Custom questions on the booking form','Collect needs before the visit','Y','Y','Y','-','N','APT-01'),
('Booking setup','Location: at office, online meeting link, at customer site','Field visits and video calls','Y','Y','Y','-','N','APT-01'),
('Staff and resources','Several staff per type; customer picks or system assigns','Shared front desk','Y','Y','Y (paid)','-','N','APT-02'),
('Staff and resources','Round-robin / least-busy assignment','Fair load','Y','Y','Y (paid)','-','N','APT-02'),
('Staff and resources','Rooms and equipment booked with the appointment','Consultation room, demo machine','Y','Y','N','-','N','APT-02'),
('Availability','Weekly working hours per staff','Basic availability','Y','Y','Y','Y','N','APT-02'),
('Availability','Time off / blocked times per staff and resource','Holidays, meetings','Y','Y','Y','Y','N','APT-02'),
('Availability','Uses HR leave, holidays, weekly off and shifts from payroll HR','No double data entry','P (Odoo HR)','N','N','Y','N','APT-02'),
('Availability','Planned shifts elsewhere block appointment slots','Crew on a site cannot take a booking','Y','N','N','P','N','APT-02'),
('Booking page','Public booking page with live free slots','Customers book themselves 24x7','Y','Y','Y','-','N','APT-03'),
('Booking page','Customer reschedules or cancels by link (cut-off hours)','Fewer calls','Y','Y','Y','-','N','APT-03'),
('Booking page','Booking linked to the customer ledger (dues, history)','Front desk sees who is coming','P','P (Zoho CRM)','N','-','N','APT-03'),
('Booking page','Embed / share link and QR code','WhatsApp status, visiting card','Y','Y','Y','-','N','APT-03'),
('Notifications','Confirmation and reminders by e-mail','Fewer no-shows','Y','Y','Y','Y','N','APT-04'),
('Notifications','Reminders on WhatsApp','Indian customers read WhatsApp','P (WhatsApp app)','P (paid connector)','P (paid workflow)','N','N','APT-04'),
('Notifications','Several reminder times (e.g. 24 h and 2 h before)','Higher turn-up','Y','Y','Y (paid)','-','N','APT-04'),
('Notifications','Staff told of new, moved and cancelled bookings','Desk knows changes','Y','Y','Y','-','N','APT-04'),
('Payments','Collect payment while booking (UPI, card) through a gateway','Paid consultations, no-show protection','Y','Y (Razorpay)','Y (Stripe/PayPal)','-','N','APT-05'),
('Payments','Payment posted as a receipt in the books automatically','No re-typing by accounts','P','N (needs Zoho Books)','N','-','N','APT-05'),
('Payments','GST invoice from a completed appointment','Revenue booked properly','P','N','N','-','N','APT-05'),
('Front desk','Day / week calendar by staff and resource','Desk view','Y','Y','P','Y','N','APT-06'),
('Front desk','Book, move and cancel from the desk (phone and walk-in)','Most bookings still come by phone','Y','Y','Y','-','N','APT-06'),
('Front desk','Check-in, done, no-show statuses','Track attendance','Y','P','P (no-show only)','-','N','APT-06'),
('Reports','Bookings, no-show rate, revenue and staff utilisation','Manage the desk','Y','Y','P','-','N','APT-06'),
('Staff planning','Planning roles (technician, rental crew, support agent)','Plan by skill','Y','-','-','Y','N','STP-01'),
('Staff planning','Cost rate per person for planned cost','Know cost before the week','Y','-','-','Y','P (payroll only)','STP-01'),
('Staff planning','Planning board: week grid by person with shifts','The core screen','Y','-','-','Y','P (HRMS roster: shift code per day)','STP-02'),
('Staff planning','Shifts linked to work: project, helpdesk team, service ticket, rental booking, appointments','Plan the work, not just hours','Y (projects, field service)','-','-','P (areas)','N','STP-02'),
('Staff planning','Conflict warnings: overlap, leave, holiday, weekly off, over max hours','Valid plans only','Y','-','-','Y','P (roster only)','STP-02'),
('Staff planning','Open shifts (no one assigned yet)','Gaps visible','Y','-','-','Y','N','STP-02'),
('Staff planning','Copy last week / recurring shift templates','Fast weekly planning','Y','-','-','Y','N','STP-03'),
('Staff planning','Auto-plan: fill open shifts with free people of the right role','Minutes not hours','Y','-','-','Y (paid)','N','STP-03'),
('Staff planning','Publish and tell staff (WhatsApp, e-mail)','Staff know their week','Y (email)','-','-','Y (app push)','N','STP-03'),
('Staff planning','Staff self-service: my schedule, take open shift, swap, drop','Less manager effort','Y','-','-','Y','N','STP-04'),
('Staff planning','Manager approves swaps and takes','Control','Y','-','-','Y','N','STP-04'),
('Staff planning','Planned hours vs capacity, cost by work and role','Utilisation and cost','Y','-','-','Y','N','STP-05'),
('Staff planning','Planned vs actual (attendance) per person','Who did not turn up','P','-','-','Y','N','STP-05'),
('Staff planning','Push the plan to the HR roster for attendance and payroll','One source for payroll','P','-','-','Y (payroll export)','N','STP-05'),
('Staff planning','48-hour week and daily limits (Indian labour codes)','Compliance','N','-','-','P (US/AU rules)','N','STP-02'),
('Platform','Indian GST books, payroll and HR in the same system','No double entry','P (needs localisation)','N','N','N','Y','-'),
('Platform','Keyboard-first operation','Executives on keyboard','P','P','P','P','Y','-'),
('Platform','Sold alone, in a bundle, or as full ERP (module on/off)','Commercial flexibility','Y','Y','Y','Y','Y','-'),
('Platform','Hindi screens','Indian staff','P','P','N','N','Y','-'),
]
def score(v):
    v = str(v); return 1 if v.startswith('Y') else 0.5 if v.startswith('P') else 0
wb = Workbook(); ws = wb.active; ws.title = 'Feature grid'
ws.append(['Sr.', 'Area', 'Feature', 'Why it matters'] + P + ['Numera before', 'Numera after build', 'Numera feature'])
fill = {'Y': 'C6EFCE', 'P': 'FFEB9C', 'N': 'FFC7CE'}
for i, r in enumerate(R, 1): ws.append([i, r[0], r[1], r[2], *r[3:7], r[7], 'Y' if r[8] != '-' else r[7], r[8]])
thin = Side(style='thin', color='BBBBBB')
for c in ws[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='1F3A5F'); c.alignment = Alignment(wrap_text=True, vertical='center')
for row in ws.iter_rows(min_row=2):
    for c in row:
        c.border = Border(top=thin, bottom=thin, left=thin, right=thin); c.alignment = Alignment(wrap_text=True, vertical='top')
        if 5 <= c.column <= 10 and c.value and str(c.value)[0] in fill: c.fill = PatternFill('solid', fgColor=fill[str(c.value)[0]])
for i, w in enumerate([5, 16, 46, 32, 16, 14, 14, 14, 18, 12, 11], 1): ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = 'E2'
def pct(rows, k):
    rows = [r for r in rows if r[k] != '-']; return round(sum(score(r[k]) for r in rows) / len(rows) * 100, 1) if rows else None
ap = [r for r in R if r[0] != 'Staff planning']; sp = [r for r in R if r[0] in ('Staff planning', 'Platform')]
after = [tuple(list(r[:7]) + ['Y' if r[8] != '-' else r[7], r[8]]) for r in R]
s = wb.create_sheet('Summary'); s.append(['Product', 'Appointments %', 'Staff planning %', 'Overall %']); [setattr(c, 'font', Font(bold=True)) for c in s[1]]
for name, k in {**{p: 3 + i for i, p in enumerate(P)}, 'Numera before': 7}.items(): s.append([name, pct(ap, k), pct(sp, k), pct(R, k)])
s.append(['Numera after build', pct([a for a in after if a[0] != 'Staff planning'], 7), pct([a for a in after if a[0] in ('Staff planning', 'Platform')], 7), pct(after, 7)])
s.append([]); s.append(['Y = built in; P = partial, paid add-on or higher plan; N = not available; - = not the product\'s scope (scores skip it).'])
s.append(['Sources: vendor feature pages (odoo.com/app/appointments, odoo.com/app/planning, zoho.com/bookings, calendly.com, deputy.com/features), checked 8 Dec 2026. Plan-level detail varies; treat as a guide.'])
for i, w in enumerate([30, 18, 18, 14], 1): s.column_dimensions[get_column_letter(i)].width = w
p = wb.create_sheet('Build plan'); p.append(['ID', 'Feature', 'What Numera does']); [setattr(c, 'font', Font(bold=True)) for c in p[1]]
for x in [
 ('APT-01', 'Appointment types', 'Duration, buffers, price with GST and service item, pay mode (none, optional, advance), location, seats per slot, notice and booking window, questions, colour'),
 ('APT-02', 'Staff, resources and availability', 'Staff per type with customer pick, round-robin or least-busy; rooms and equipment; weekly hours per person (or HR shift), time off; HR leave, holidays, weekly off and planned shifts block slots'),
 ('APT-03', 'Public booking page', '#/book/<key>: live free slots, staff choice, questions; manage link to move or cancel within the cut-off; customer matched to the ledger by mobile or e-mail'),
 ('APT-04', 'Confirmations and reminders', 'WhatsApp (shared WhatsApp service) and e-mail (company mail server): confirmation, reminders at chosen hours before, moved and cancelled; staff told; log'),
 ('APT-05', 'Payments and billing', 'Pay while booking through the customer portal gateway (test or Razorpay), signed webhook, receipt posted on account; GST invoice from a done appointment'),
 ('APT-06', 'Desk calendar and reports', 'Day and week calendar by staff and resource, desk booking, move, check-in, done, no-show; dashboard and reports'),
 ('STP-01', 'Roles and staff', 'Planning roles, people per role, cost per hour, maximum hours per week'),
 ('STP-02', 'Planning board', 'Week grid by person; shifts linked to project, helpdesk team, service ticket, rental booking or appointments; open shifts; conflicts with leave, holidays, weekly off, overlaps, 48-hour week'),
 ('STP-03', 'Templates, copy week, auto-plan, publish', 'Recurring needs make open shifts; copy last week; auto-plan fills open shifts with free people of the role, fewest hours first; publish sends WhatsApp or e-mail'),
 ('STP-04', 'Self-service', 'My Schedule; take an open shift, ask to swap or drop; manager approves'),
 ('STP-05', 'Analysis and HR roster', 'Planned hours vs capacity, cost by work and role, planned vs attendance; push the plan to the HRMS roster'),
]: p.append(list(x))
for i, w in enumerate([10, 30, 110], 1): p.column_dimensions[get_column_letter(i)].width = w
wb.save(sys.argv[1]); print('saved')
for row in s.iter_rows(min_row=2, max_row=7, values_only=True): print(row)
