#!/usr/bin/env python3
"""Numera WhatsApp Business API benchmark: feature grid vs leading products. Usage: wa-benchmark.py OUT.xlsx [built_ids_comma]"""
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

PRODUCTS = ['Interakt', 'WATI', 'AiSensy', 'Gupshup', 'Zoho (CRM/Desk/SalesIQ)']
# Y = built in, P = partial / add-on / higher plan, N = not offered
# (area, feature, why it matters, products..., numera_before, plan_id)
F = [
 ('Set-up', 'Connect a number on Meta Cloud API directly (no partner markup)', 'Lowest cost: pay Meta rates only', 'NNNNP', 'P', 'WA-01'),
 ('Set-up', 'Or connect through a partner (Gupshup, Interakt, WATI)', 'Use an account the company already has', 'NNNNP', 'P', 'WA-01'),
 ('Set-up', 'Several WhatsApp numbers per company (sales, support, accounts)', 'Different teams, different numbers', 'PYYYP', 'P', 'WA-01'),
 ('Set-up', 'Webhook link with Meta verify token, shown on screen', 'Replies and statuses flow back without IT help', 'YYYYY', 'Y', 'WA-01'),
 ('Set-up', 'Quality rating, messaging limit tier and display name status', 'Avoid blocks; know daily limit', 'PYYYN', 'N', 'WA-01'),
 ('Set-up', 'Business hours and holiday calendar', 'Away replies and SLA', 'YYYYY', 'N', 'WA-01'),
 ('Set-up', 'Test mode: logged, nothing sent, no cost', 'Try every flow safely', 'NNNPN', 'Y', 'WA-01'),
 ('Templates', 'Template register: name, language, category, variables, header, footer, buttons', 'Meta allows only approved templates outside 24 hours', 'YYYYY', 'Y', 'WA-02'),
 ('Templates', 'Submit template to Meta for approval from the app', 'No switching to Meta Business Manager', 'YYYYP', 'N', 'WA-02'),
 ('Templates', 'Approval status sync (approved, rejected with reason, paused)', 'Know which templates can be used', 'YYYYP', 'N', 'WA-02'),
 ('Templates', 'Ready templates for invoice, payment reminder, receipt, payslip, OTP, approval, order', 'ERP messages ready on day one', 'PPPPP', 'N', 'WA-02'),
 ('Templates', 'Hindi and regional language templates', 'Customers read their own language', 'YYYYY', 'Y', 'WA-02'),
 ('Templates', 'Document header (invoice PDF, payslip PDF)', 'Send the actual document, not just text', 'YYYYY', 'N', 'WA-04'),
 ('Consent', 'Opt-in per contact with source and time (DPDP Act 2023)', 'Meta and Indian law need proof of opt-in', 'PPPPP', 'Y', 'WA-03'),
 ('Consent', 'Opt-in link and QR code (wa.me with keyword)', 'Shop counter and website sign-ups', 'YYYYP', 'N', 'WA-03'),
 ('Consent', 'STOP / START replies change consent automatically', 'People must be able to leave on the same channel', 'YYYYP', 'P', 'WA-03'),
 ('Consent', 'Block marketing to those not opted in; service messages still allowed', 'Avoid Meta quality drop and complaints', 'PPPPP', 'Y', 'WA-03'),
 ('Sending', 'One shared WhatsApp service used by every module', 'One set-up, one log, one cost report', 'NNNPP', 'N', 'WA-04'),
 ('Sending', 'Invoice and receipt sent on WhatsApp from the voucher', 'Faster collection; customers keep the PDF', 'PPPNP', 'P', 'WA-04'),
 ('Sending', 'Payment reminders from the real outstanding in the books', 'Collections without manual lists', 'PPPNP', 'P', 'WA-04'),
 ('Sending', 'Approvals by WhatsApp (approve / reject buttons)', 'Owners approve from the phone', 'NNNPP', 'N', 'WA-04'),
 ('Sending', 'Payslips to employees on WhatsApp', 'No email needed for shop-floor staff', 'NNNNP', 'N', 'WA-04'),
 ('Sending', 'OTP / authentication messages', 'Logins and portal checks', 'YYYYP', 'N', 'WA-04'),
 ('Sending', 'Broadcast to lists and segments with schedule', 'Offers and announcements', 'YYYYY', 'P', 'WA-04'),
 ('Sending', 'Retry and failure reasons in plain words', 'Fix numbers and templates fast', 'PPPYP', 'P', 'WA-04'),
 ('Inbox', 'Two-way shared team inbox', 'Answer customers in one place', 'YYYYY', 'N', 'WA-05'),
 ('Inbox', '24-hour service window shown; free text only inside it, template outside', 'Meta rule: avoids failed sends', 'YYYYP', 'N', 'WA-05'),
 ('Inbox', 'Assign chat to a person, unread counts, open / resolved', 'Nobody is left waiting', 'YYYYY', 'N', 'WA-05'),
 ('Inbox', 'Labels, internal notes and quick replies', 'Faster, consistent answers', 'YYYYY', 'N', 'WA-05'),
 ('Inbox', 'Images, documents, location and buttons received and shown', 'Customers send photos and PDFs', 'YYYYY', 'N', 'WA-05'),
 ('Inbox', 'Customer 360 beside the chat: ledger balance, last invoices, open orders', 'Answer without opening another screen', 'PPPNP', 'N', 'WA-06'),
 ('Inbox', 'Keyboard-first inbox (arrows, Enter, Ctrl+Enter)', 'Numera rule for executives', 'NNNNN', 'N', 'WA-05'),
 ('Routing', 'Create a helpdesk ticket from a chat; replies go back on WhatsApp', 'Support with SLA and history', 'PPPPY', 'P', 'WA-06'),
 ('Routing', 'Unknown number becomes a CRM lead', 'No enquiry is lost', 'YYYPY', 'N', 'WA-06'),
 ('Routing', 'Round-robin assignment to the team', 'Share the load', 'YYYYY', 'N', 'WA-06'),
 ('Commerce', 'Product catalogue from the item master with price', 'One price list everywhere', 'YPYYP', 'N', 'WA-07'),
 ('Commerce', 'Order taking on WhatsApp becomes a sales order', 'Dealers and retailers order by chat', 'PPPPN', 'N', 'WA-07'),
 ('Commerce', 'Payment link (UPI or gateway) in the chat, marked paid', 'Collect money in the same chat', 'YPYYP', 'N', 'WA-07'),
 ('Commerce', 'Payment posts a receipt in the books', 'No double entry for accounts', 'NNNNN', 'N', 'WA-07'),
 ('Commerce', 'Order status and stock check by chat', 'Fewer calls to the office', 'PPPPN', 'N', 'WA-09'),
 ('Automation', 'Keyword auto-replies', 'Instant answers to common questions', 'YYYYY', 'N', 'WA-09'),
 ('Automation', 'Welcome and away (out of hours) messages', 'Customers know when you will answer', 'YYYYY', 'N', 'WA-09'),
 ('Automation', 'Button / list menu chatbot', 'Self-service without typing', 'YYYYP', 'N', 'WA-09'),
 ('Automation', 'Self-service from the books: my balance, my last invoice, statement', 'Only an ERP knows this', 'NNNNN', 'N', 'WA-09'),
 ('Automation', 'Hand over from bot to a person', 'Bots must not trap customers', 'YYYYY', 'N', 'WA-09'),
 ('Costs', 'Delivered and read status per message', 'Know what arrived', 'YYYYY', 'Y', 'WA-08'),
 ('Costs', 'Cost per message by category (marketing, utility, authentication, service) at Meta India rates', 'Budget the WhatsApp bill', 'PPPYN', 'P', 'WA-08'),
 ('Costs', 'Cost by module and purpose (invoices, reminders, payslips, campaigns)', 'See what each use costs', 'NNNPN', 'N', 'WA-08'),
 ('Costs', 'Free service message allowance tracked (1,000 per number a month)', 'Plan within the free tier', 'PPPPN', 'N', 'WA-08'),
 ('Costs', 'Wallet balance / spend limit alert', 'No surprise bills', 'YYYYN', 'N', 'WA-08'),
 ('Reports', 'Dashboard: messages, delivery and read rates, response time, opt-ins, cost', 'One view of WhatsApp', 'YYYYP', 'N', 'WA-10'),
 ('Reports', 'Agent performance (chats handled, first response time)', 'Manage the team', 'PYPYY', 'N', 'WA-10'),
 ('Reports', 'Export of every report to Excel', 'Share with owners', 'YYYYY', 'Y', 'WA-10'),
 ('Platform', 'Sold alone, in a bundle, or inside the full ERP (per-company module switch)', "Manas's ask: every module sellable on its own", 'YYYYP', 'N', 'WA-01'),
 ('Platform', 'Roles: who can chat, send, change templates and settings', 'Control who talks to customers', 'YYYYY', 'P', 'WA-01'),
 ('Platform', 'Audit trail of every send and change', 'Traceability', 'PPPPY', 'Y', 'WA-04'),
 ('Platform', 'Data in an India-hosted database with the books', 'Data residency; one system', 'YYYPP', 'Y', 'WA-01'),
 ('Platform', 'Click-to-WhatsApp ads tracking', 'Measure ad leads', 'YYYYN', 'N', 'later'),
 ('Platform', 'WhatsApp Flows (forms inside WhatsApp)', 'Richer bookings and forms', 'PPYYN', 'N', 'later'),
]
BUILT = set((sys.argv[2] if len(sys.argv) > 2 else '').split(',')) - {''}

wb = Workbook()
ink = PatternFill('solid', fgColor='0B1220'); soft = PatternFill('solid', fgColor='EEF3FC')
fills = {'Y': PatternFill('solid', fgColor='D8F0DF'), 'P': PatternFill('solid', fgColor='FFF1CC'), 'N': PatternFill('solid', fgColor='F6DADA')}
thin = Side(style='thin', color='D0D5DD'); box = Border(top=thin, bottom=thin, left=thin, right=thin)
hdr = Font(bold=True, color='FFFFFF', name='Calibri')
def num_after(before, pid): return 'Y' if pid in BUILT else before

ws = wb.active; ws.title = 'Feature grid'
ws.append(['Sr.', 'Area', 'Feature', 'Why it matters'] + PRODUCTS + ['Numera before', 'Numera plan', 'Numera now'])
for i, (area, feat, why, marks, before, pid) in enumerate(F, 1):
    assert len(marks) == len(PRODUCTS), feat
    ws.append([i, area, feat, why] + list(marks) + [before, pid, num_after(before, pid)])
for c in ws[1]: c.fill = ink; c.font = hdr; c.alignment = Alignment(wrap_text=True, vertical='center'); c.border = box
for row in ws.iter_rows(min_row=2):
    for c in row:
        c.border = box; c.alignment = Alignment(wrap_text=True, vertical='top')
        if isinstance(c.value, str) and c.value in fills and c.column > 4: c.fill = fills[c.value]; c.alignment = Alignment(horizontal='center', vertical='top')
for i, w in enumerate([5, 12, 52, 38] + [12] * len(PRODUCTS) + [10, 10, 10], 1): ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = 'E2'; ws.auto_filter.ref = ws.dimensions

score = lambda m: sum(1 if x == 'Y' else 0.5 if x == 'P' else 0 for x in m) / len(m) * 100
s = wb.create_sheet('Summary', 0)
s.append(['Numera WhatsApp Business API benchmark (shared service, templates, inbox, orders, payments, costs)']); s['A1'].font = Font(bold=True, size=14)
s.append([f'Made 8 Dec 2026 from public product pages, comparison pages and help docs. Y = built in (1), P = partial, add-on or higher plan (0.5), N = not offered (0). {len(F)} features.'])
s.append([])
s.append(['Product', f'Coverage of the {len(F)} features', 'Strength', 'Gap for an Indian MSME'])
notes = {
 'Interakt': ('WhatsApp inbox, catalogue, payments, Shopify, auto-replies; passes Meta fees through', 'WhatsApp only; no link to the books, invoices or payroll'),
 'WATI': ('Shared inbox, chatbot builder, broadcasts, many integrations', 'USD pricing with Meta markup; no books'),
 'AiSensy': ('High-volume broadcasts, flows, click-to-WhatsApp ads, payments', 'Marketing-first; ERP messages need middleware'),
 'Gupshup': ('Enterprise CPaaS, bot studio, conversational commerce, best APIs', 'Developer tool: an ERP must be built around it'),
 'Zoho (CRM/Desk/SalesIQ)': ('WhatsApp inside CRM, Desk tickets and SalesIQ chat', 'Spread over several Zoho apps; no direct Cloud API; costs and books separate'),
}
data = [(p, score([f[3][i] for f in F])) for i, p in enumerate(PRODUCTS)]
data += [('Numera before this module', score([f[4] for f in F])), ('Numera now', score([num_after(f[4], f[5]) for f in F]))]
for p, v in data:
    st, gap = notes.get(p, ('WhatsApp in the same database as the books, sales, HR and helpdesk', 'See Numera plan column' if p.endswith('now') else 'Marketing campaigns and helpdesk intake only; invoices and reminders as wa.me share links'))
    s.append([p, round(v, 1), st, gap])
for c in s[4]: c.fill = ink; c.font = hdr
for r in s.iter_rows(min_row=5, max_row=s.max_row):
    for c in r: c.border = box; c.alignment = Alignment(wrap_text=True, vertical='top')
    if str(r[0].value).startswith('Numera'): [setattr(c, 'fill', soft) for c in r]
for col, w in zip('ABCD', [28, 14, 60, 50]): s.column_dimensions[col].width = w
s.append([])
s.append(['Where Numera is different']); s.cell(s.max_row, 1).font = Font(bold=True)
for t in ['One WhatsApp service for every module: invoices, receipts, reminders, approvals, payslips, helpdesk, campaigns and OTP share one set-up, log and cost report.',
          'Customers can ask the bot for their balance, last invoice or statement, straight from the books.',
          'Orders taken in chat become sales orders; a paid UPI or gateway link can post the receipt.',
          'Meta Cloud API direct (no markup) or the partner the company already has; test mode costs nothing.',
          'Sold alone, with Marketing and Helpdesk as a bundle, or inside the full ERP.']:
    s.append(['', '', t])
s.append([])
s.append(['Meta India rates used for cost estimates (per message, from 1 Oct 2026; check before budgeting)']); s.cell(s.max_row, 1).font = Font(bold=True)
for r in [('Marketing', 0.8631), ('Utility', 0.115), ('Authentication', 0.115), ('Service (after 1,000 free per number per month)', 0.115)]: s.append([r[0], r[1]])

p = wb.create_sheet('Build plan')
p.append(['ID', 'Feature', 'What it covers', 'Status'])
plan = [
 ('WA-01', 'Numbers and set-up', 'Meta Cloud API or partner per number (reuses Marketing providers), webhook, quality and tier, business hours, test mode, module switch'),
 ('WA-02', 'Templates and approval', 'Template register (reuses Marketing templates), submit to Meta, status sync, ready ERP templates, purposes'),
 ('WA-03', 'Opt-in and opt-out', 'Consent (reuses Marketing consent), opt-in link and QR, START/STOP, consent log'),
 ('WA-04', 'Shared send service', 'One service for invoices, receipts, reminders, approvals, payslips, OTP, helpdesk; documents; broadcasts; retries'),
 ('WA-05', 'Inbox', 'Two-way team inbox, 24-hour window, assign, labels, notes, quick replies, media, keyboard-first'),
 ('WA-06', 'Routing and customer 360', 'Helpdesk tickets (reuses Helpdesk intake), CRM leads, round-robin, balance and invoices beside chat'),
 ('WA-07', 'Orders and payment links', 'Catalogue from items, chat orders to sales orders, UPI / gateway links, receipt in books'),
 ('WA-08', 'Status and costs', 'Delivered / read, cost per category at Meta rates, cost by module, free allowance, spend alert'),
 ('WA-09', 'Auto-replies and bot', 'Keywords, welcome, away, button menu, balance / invoice / order status self-service, hand-over'),
 ('WA-10', 'WhatsApp dashboard', 'Volumes, delivery and read rates, response times, agents, opt-ins, cost'),
]
for r in plan: p.append(list(r) + ['Built' if r[0] in BUILT else 'Planned'])
for c in p[1]: c.fill = ink; c.font = hdr
for col, w in zip('ABCD', [9, 30, 110, 12]): p.column_dimensions[col].width = w
wb.save(sys.argv[1])
print('saved', sys.argv[1], [(n, round(v, 1)) for n, v in data])
