# EDN-02 Mobile app (view and quick actions)

## What it does
One phone app for every role. It lives inside the web app at `#/m` and can be added to the phone's home screen. The manifest, icons and an offline shell mean it opens like an app. The API is never cached, so figures are always live. On a phone, the first screen opens the app by itself. Staff logins (role `employee`) and guard logins always get the app. The full screens are one tap away under Me.

Tabs by role (at most five):
- **Home** (everyone): what is waiting for this person, which is entries to approve, team leave, expense claims and visitors inside. Owner and accountant also see this month's sales and purchases (against last month to the same day), cash and bank, receivable and payable with the overdue part, and the year's profit.
- **Approve** (office, sales, purchase): entries held for approval (approve, or reject with a reason), leave requests of the people who report to them, and expense claims.
- **Add**:
  - Sale: a quick invoice. Choose the customer and items, and the rate fills from the item. Work Out Total shows the total with GST before saving.
  - Money In and Money Out: a receipt or payment between a party and cash or bank. A bill-wise party gets "on account".
  - Bill Photo: take a photo of a purchase bill. AI reads it into a draft, then it is posted from the phone or checked later in AIB1.
  - Sales staff see only Sale.
- **Leads** (sales): open leads with the follow-up date, red when due. Call the lead, log what happened and set the next follow-up, or add a new lead.
- **Stock** (store, purchase): stock in hand with search, and items below the reorder level.
- **Gate** (guard): check in a visitor, vehicle or material. The list shows who is inside, with Check Out, and today's expected visitors, with Arrived.
- **Ask** (office): a question about the books, answered by Ask Numera (ASK1).
- **Me** (everyone):
  - Leave balance by type, with Apply (half day possible) and Cancel on a request still waiting.
  - Payslips by month, with the full payslip: earnings, deductions, net pay and the bank account shown as its last four digits.
  - Expense claims, with New Claim: lines with an expense head, receipt photos, then Save Draft or Send for Approval.
  - Sign Out.

## Privacy rules added with it
- Pay and staff records are now for the owner, accountant and CA reviewer only: `/api/payroll*`, `/api/hr/employees*`, attendance, leave openings and leave balances. Other roles get 403. Everyone sees their own records through `/api/me`. The full leave list `GET /api/hr/leaves` is also office only.
- New role **employee** (staff who use only the phone app). It can reach itself, its claims, applying for and acting on leave, leave types, holidays, choosing a company and signing in. Nothing else.
- The **guard** role reaches the gate register (`/api/visitors*`) and its own things only. It can now add and check out visitors, which before needed the inventory role.
- Claim expense heads for staff come from `/api/me/expense-heads`, which gives names only. The ledger list carries balances, so it is closed to staff.

## API
- `GET /api/me/employee`: own record and leave balance.
- `GET /api/me/payslips` and `/api/me/payslips/:id`: posted runs, own only.
- `GET /api/me/leaves`: `{mine, team}`.
- `GET /api/me/home`: company, user, employee and waiting counts.
- `GET /api/me/expense-heads`.

## Files
- web/src/mobile/MobileApp.tsx
- web/src/styles/mobile.css (tokens only)
- web/public/manifest.webmanifest, sw.js, icons
- server/src/routes/selfservice.ts

## Tests
tests/selfservice.test.ts (4):
- Path rules.
- Pay privacy for sales, guard and employee. The CA reviewer still reads.
- Own payslip only (net 11,800 = 12,000 less PT 200), and someone else's payslip gives 404.
- Leave applied by the employee and approved by their manager, with the home summary counts.
- Claim heads by name only, ledgers closed to staff, and a claim sent shows as waiting for the manager.
- The guard checks a visitor in and out and cannot read invoices.
