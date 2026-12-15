# Numera — User stories

One story per feature, with how we will know it is done, filed under the same numbered feature tree as the functional specification. Story IDs are the feature IDs and never change. Acceptance points are the rules in each feature's spec.

Status: **Done** = built and signed off by a CA · **Built** = spec, tables, API, screen and passing tests all proven by the app, waiting for CA review · **In progress (n%)** = some steps proven (what is missing is named) · **Not started**. Status is worked out from the code each time these documents are made, never typed by hand (the same rules as the Build Progress screen BP01).

Last made: 15-Dec-2026, from `main` at 5b4691b (2026-12-15). 13 of 433 stories built.

## Story tree

- [1 Accounting](#s-1): 1.1 Accounting US-ACC-01 to 06 · 1.2 GST compliance US-GST-01 to 20 · 1.3 TDS/TCS US-TDS-01 to 06 · 1.4 Fixed assets US-FA-01 to 02 · 1.5 Bank feeds and UPI US-BFU-01 to 08
- [2 Compliance](#s-2): 2.1 Licences and renewals US-LIC-01 to 08 · 2.2 Labour law compliance US-LBR-01 to 10
- [3 Finance](#s-3): 3.1 Treasury US-TRY-01 to 04 · 3.2 Costing and MIS US-CST-01 to 03 · 3.3 Internal audit US-IA-01 to 03 · 3.4 Company secretarial US-CS-01 to 02 · 3.5 Documents US-DOC-01 to 02 · 3.6 Capex projects US-CPX-01 · 3.7 TReDS US-TRD-01 to 07 · 3.8 Loans and subsidies US-LNS-01 to 07
- [4 Sales](#s-4): 4.1 Sales and billing US-SAL-01 to 09 · 4.2 POS US-POS-01 to 04 · 4.3 CRM US-CRM-01 to 07 · 4.4 Projects and services US-PRJ-01 to 04 · 4.5 Exports and imports US-EXM-01 to 04 · 4.6 Dealer management US-DMS-01 to 08 · 4.7 Service and warranty US-SVC-01 to 04 · 4.8 Subscriptions US-SUB-01 to 10 · 4.9 Customer portal US-CPT-01 to 08 · 4.10 Appointments US-APT-01 to 06
- [5 Tenders](#s-5): 5.1 Government tenders US-GEM-01 to 10
- [6 Purchase](#s-6): 6.1 Purchase US-PUR-01 to 21 · 6.2 Sourcing US-SRC-01 to 03
- [7 Vendors](#s-7): 7.1 Vendor portal US-VPT-01 to 04 · 7.2 Vendor management US-VMS-01 to 10
- [8 Helpdesk](#s-8): 8.1 Helpdesk US-HDK-01 to 07 · 8.2 Timesheets US-TSH-01 to 03
- [9 Marketing](#s-9): 9.1 Marketing US-MKT-01 to 10
- [10 WhatsApp](#s-10): 10.1 WhatsApp US-WA-01 to 10
- [11 Rental](#s-11): 11.1 Equipment rental US-RNT-01 to 08
- [12 eCommerce](#s-12): 12.1 eCommerce sync US-ECM-01 to 10
- [13 Inventory](#s-13): 13.1 Inventory and warehouse US-INV-01 to 15 · 13.2 Front desk US-DSK-01 · 13.3 Logistics US-LOG-01 to 03 · 13.4 Warehouse operations US-WMS-01 to 02
- [14 Fleet](#s-14): 14.1 Fleet management US-FLT-01 to 10
- [15 ESG](#s-15): 15.1 ESG and BRSR US-ESG-01 to 10 · 15.2 Print formats US-PRN-01 to 15
- [16 Production](#s-16): 16.1 Manufacturing US-MFG-01 to 08 · 16.2 Plant maintenance US-PM-01 to 03 · 16.3 Shop floor US-SFC-01 to 02 · 16.4 Product lifecycle US-PLM-01 to 08
- [17 HRMS](#s-17): 17.1 Payroll and HR US-HR-01 to 31 · 17.2 Staff planning US-STP-01 to 05
- [18 Across the app](#s-18): 18.1 Platform services US-PLT-01 to 08 · 18.2 Editions US-EDN-01 to 05 · 18.3 AI and smart features US-AI-01 to 23

<a id="s-1"></a>

# 1 Accounting

## 1.1 Accounting

<a id="s-acc-01"></a>

### US-ACC-01 · Indian chart of accounts and groups — In progress (75%)

As the accountant, I want indian chart of accounts and groups: ready Indian ledger groups for proprietor, partnership, LLP and company.

Done when:

- Users add sub-groups under any group; a sub-group inherits nature and Schedule III head from its parent.
- Default ledgers created with each company: Profit & Loss A/c, Cash, Sales, Purchase, Output and Input CGST/SGST/IGST, rounding. Their names and places are fixed.
- Ledger names are unique in a company (case ignored). GSTIN, PAN and state are checked against each other.
- Opening balances: total debit must equal total credit (shown as a difference until it does).

<a id="s-acc-02"></a>

### US-ACC-02 · All voucher types — In progress (75%)

As the accountant, I want all voucher types: payment, receipt, contra, journal, sales, purchase, debit and credit notes.

Done when:

- Each line is debit or credit, never both, never negative. At least two lines; debit = credit to post. The database also refuses an unbalanced posted voucher.
- Contra: only cash and bank ledgers. Payment must credit cash/bank; receipt must debit cash/bank.
- Sales must credit a ledger under Sales Accounts; purchase must debit Purchase Accounts or Fixed Assets.
- Credit note credits a party; debit note debits a party. A journal cannot be all cash/bank (use contra).
- Bill-wise and cost centre splits must add up to the line. Cheque/transfer details only on a bank line.
- Date must fall in an open financial year and after the lock date.
- Posted vouchers are never deleted: they are cancelled with a reason and drop out of the books. Drafts may be deleted. Every change is in the audit log.

<a id="s-acc-03"></a>

### US-ACC-03 · Keyboard-first fast entry — In progress (75%)

As the accountant, I want keyboard-first fast entry: tally-style keyboard entry and quick navigation, no mouse needed.

Done when:

- Acceptance points to be written in the spec.

<a id="s-acc-04"></a>

### US-ACC-04 · Multi-branch and multi-GSTIN — In progress (75%)

As the accountant, I want multi-branch and multi-GSTIN: several branches and GST registrations in one company.

Done when:

- A company can hold several GST registrations; all must share the company's PAN. A GSTIN cannot be changed once saved.
- A branch belongs to one GSTIN and takes its state; the state must match the GSTIN's first two digits.
- A voucher can carry a branch; it then uses that branch's number series, else the GSTIN's, else the default.
- Only the owner can change GSTINs, branches and series.

<a id="s-acc-05"></a>

### US-ACC-05 · Cost centres and dimensions — In progress (75%)

As the accountant, I want cost centres and dimensions: tag entries by branch, project, department for reports.

Done when:

- Cost centres can be grouped in categories. A ledger can be set to ask for cost centres.
- On a voucher line the cost centre amounts must add up to the line amount.

<a id="s-acc-06"></a>

### US-ACC-06 · Bank feeds and auto-reconciliation — In progress (75%)

As the accountant, I want bank feeds and auto-reconciliation: import bank statements or feeds and match them to entries.

Done when:

- Import a bank statement (CSV from any bank: date, description, ref, withdrawal, deposit, balance). Re-importing skips lines already in.
- Auto-match: same amount and side; the cheque/UTR number or the closest date (within 10 days) wins.
- Unmatched statement lines stay listed for manual matching or entry.

<a id="s-acc-07"></a>

### US-ACC-07 · Receivables and payables ageing — In progress (75%)

As the accountant, I want receivables and payables ageing: outstanding by party and age bucket, with reminders.

Done when:

- Outstanding by party and bill, as on a date, by bill date or due date, in buckets: not due, 0-30, 31-60, 61-90, 91-180, over 180 days.
- Bill-wise parties: on-account amounts are applied to the oldest bills first. Other parties: first-in first-out.
- MSME (MSMED Act s.15 and Income-tax s.43B(h)): for micro and small suppliers the limit is the agreed credit days, at most 45 (15 if none agreed); amounts beyond it are flagged.

<a id="s-acc-08"></a>

### US-ACC-08 · Cheque printing and post-dated cheques — In progress (75%)

As the accountant, I want cheque printing and post-dated cheques: print cheques and track PDCs.

Done when:

- A payment or receipt dated after today, or marked post-dated, is listed as a PDC. It stays out of the books and bank balance until its date.
- Totals of PDCs issued and received, and those due within 7 days.

<a id="s-acc-09"></a>

### US-ACC-09 · Interest on overdue amounts — In progress (75%)

As the accountant, I want interest on overdue amounts: calculate interest on late payments by party.

Done when:

- New screen **Interest on Overdue (IN01)** under Reports, Outstanding, with two tabs.
- **From customers:** simple interest on each bill still open after its due date, at the customer's own yearly rate (new fields on Ledgers: "Interest on overdue % a year" and "Interest grace days") or the company rate (Company Settings, Accounting, "Interest on overdue bills % a year"; 0 means none). Days are counted from the day after the due date plus grace days, up to the date chosen, on a 365-day year.
- **To MSME suppliers:** for micro and small suppliers paid after the agreed days (at most 45; 15 if nothing is agreed), interest at **three times the RBI bank rate, compounded monthly**, from the day after that limit (MSMED Act section 16). The bank rate is a setting (6.25% from 5 December 2026). The screen notes that this interest is not an allowed expense for income tax (section 23).
- **Post Interest:** one click makes a journal for the party up to the chosen date. For a customer: Dr customer (a new bill "INT/date") and Cr "Interest on Late Payment Received" (Indirect Incomes). For an MSME supplier: Dr "Interest on Delayed MSME Payments" (Indirect Expenses) and Cr supplier. Missing ledgers are created. The same date cannot be posted twice for a party, and interest bills earn no further interest.
- Bill by bill detail, and export to Excel, CSV, JSON or PDF.

<a id="s-acc-10"></a>

### US-ACC-10 · Budgets — In progress (75%)

As the accountant, I want budgets: budgets by ledger, cost centre and period, with variance.

Done when:

- New screen **Budgets (BU01)** under Accounting, Planning. A budget has a name and covers one financial year; a company can keep several (for example "Plan" and "Stretch").
- **Amounts:** a grid of every income and expense ledger and group, with a column for each month of the year and the year total. A group's amount covers all its ledgers (all levels below); give either the group or its ledgers. Balance-sheet ledgers and months outside the year are refused.
- **Fill from Last Year:** last year's actual income and expense of each ledger, month by month, raised or lowered by a percentage, as a starting point to change.
- **Budget vs Actual** for the months chosen: budget, actual from the books, difference and percentage for each head, with status. For expenses: Within or **Over Budget**; for income: **Below Target** or Target Met. Totals of income, expenses and profit against budget.
- Export to Excel, CSV, JSON or PDF.

<a id="s-acc-11"></a>

### US-ACC-11 · Multi-currency — Built

As the accountant, I want multi-currency: foreign currency invoices, rates and exchange gain or loss.

Done when:

- A ledger can be kept in a foreign currency (export customer, import supplier, foreign bank account). Its currency cannot change once it has entries.
- Rates are rupees for one unit, by date. A voucher line takes the latest rate on or before its date; the user can change it.
- Rupee amount = currency amount x rate, always worked out by the server.
- Bills of a foreign party are tracked in that currency: receiving the full currency amount settles the bill, even at a different rate. Receiving more than is pending is refused.
- Exchange difference (AS 11 / Ind AS 21): Post Exchange Difference restates every foreign-currency balance at the rate of the chosen date. A settled bill leaves its realised gain or loss; an open balance its unrealised one. The journal goes to Exchange Gain or Loss (Indirect Expenses). Posting again on the same date finds nothing to post.
- Ledger report shows currency amount, rate and running currency balance.

<a id="s-acc-12"></a>

### US-ACC-12 · Recurring journals and deferred revenue/expense — In progress (75%)

As the accountant, I want recurring journals and deferred revenue/expense: automatic recurring entries and spreading of income or cost.

Done when:

- New screen **Recurring and Deferred Entries (RE01)** under Accounting, Planning.
- **Recurring journal:** a balanced entry (journal, payment or receipt) posted on a day of the month (1 to 28) every month, quarter, half-year or year, from a start date, until an end date, a number of times, or until stopped. Typical uses: depreciation, rent or salary provisions, standing instructions.
- **Prepaid or advance spread:** an amount paid or received in advance, spread evenly over 2 to 120 months; the last month takes the rounding so the total is exact.
- Entries are made on their own every hour (and on demand with **Post Due Now**) as the person who set the schedule up, through the normal voucher rules: balanced, lock date, financial year, user rights. The schedule is checked against the same rules when it is saved. A failed entry is shown with its reason and tried again on the next run.
- Each schedule shows its entry, next date, how many are done, status (Active, Paused, Ended) and its last entries, which open with a click. Schedules can be paused, resumed or ended.

<a id="s-acc-13"></a>

### US-ACC-13 · Year-end closing and lock dates — In progress (75%)

As the accountant, I want year-end closing and lock dates: close the year, carry balances forward, lock filed periods.

Done when:

- No voucher on or before the lock date can be added, changed or cancelled (enforced in the database).
- Only the owner can move the lock date back.

<a id="s-acc-14"></a>

### US-ACC-14 · Schedule III financial statements — In progress (75%)

As the accountant, I want schedule III financial statements: balance sheet and P&L; in Schedule III and LLP/proprietor formats.

Done when:

- Heads come from each group's Schedule III code (see ACC-01).
- Comparatives: the balance sheet shows the previous year-end beside the date chosen; the P&L shows the same period one year earlier. Shown only when the books cover that period. Ledgers with a balance only last year still appear, with nil this year.
- Closing stock is entered by date (setting acc.closing_stock) until inventory valuation is built in Stage 2.
- P&L profit equals the profit in the balance sheet; the balance sheet must balance (both tested, also after year-end close).

<a id="s-acc-15"></a>

### US-ACC-15 · Bill-wise details and pending bills — In progress (75%)

As the accountant, I want bill-wise details and pending bills: track each bill against payments, sort pending bills by due date.

Done when:

- Party ledgers can be bill-wise. Each line on such a party carries references: New bill, Against bill, Advance, On account.
- A bill-wise party line with no details gets a default reference (new bill for sales and purchases, on account for receipts and payments).
- Against: the bill must be pending, on the opposite side, and the amount cannot exceed what is pending.
- Pending bills list per party (used by the voucher form and ageing).

<a id="s-acc-16"></a>

### US-ACC-16 · Optional, memo, reversing and post-dated vouchers — In progress (75%)

As the accountant, I want optional, memo, reversing and post-dated vouchers: draft entries that do not hit books until confirmed, auto-reversing and future-dated entries.

Done when:

- Optional vouchers stay out of the books until made regular.
- Memorandum vouchers never affect the books.
- A reversing journal needs a reversing date after its own date; it counts in reports up to the day before that date.
- Post-dated vouchers stay out of the books until their date (see ACC-08).

<a id="s-acc-17"></a>

### US-ACC-17 · Voucher templates (voucher classes) — In progress (75%)

As the accountant, I want voucher templates (voucher classes): predefined ledger splits and defaults per voucher type.

Done when:

- a fixed amount (rent ₹25,000),
- a percentage of the amount you enter (office salary 60%), or
- the balance (at most one such line on each side).

<a id="s-acc-18"></a>

### US-ACC-18 · Separate voucher number series — In progress (75%)

As the accountant, I want separate voucher number series: numbering per GST registration, branch or device, kept on insert and delete.

Done when:

- Each voucher type has one or more series (by branch or GSTIN). Numbers restart every financial year; {FY} in a prefix prints the year (SI/26-27/0001).
- GST invoice numbers: at most 16 characters, letters, digits, / and - only.
- The next number can only move forward. The format cannot change during a year once numbers are used.
- A number is unique per voucher type within a financial year (checked in the database). Drafts get a number only when posted.

<a id="s-acc-19"></a>

### US-ACC-19 · Cost categories and job costing — In progress (75%)

As the accountant, I want cost categories and job costing: allocate income and cost to jobs and categories.

Done when:

- **Categories** say what may be allocated: income and expense lines (on by default), and asset and liability lines such as work in progress or advances (off by default).
- A line can be split over centres of several categories. **Within each category** the split must add up to the line amount. The same centre cannot be given twice on a line.
- A centre can be a **job**, with a customer, start date, contract value (before GST) and cost budget.
- **Closing a job** fixes a closing date. Nothing can be booked to the job after that date until it is reopened. A job cannot be closed from a date earlier than an entry already booked to it.
- A cost centre used in entries, or with centres under it, cannot be deleted. A category with centres cannot be deleted. A centre cannot be put under itself.

<a id="s-acc-20"></a>

### US-ACC-20 · Bank reconciliation statement and cheque register — In progress (75%)

As the accountant, I want bank reconciliation statement and cheque register: manual and auto BRS, cheque register, deposit slips.

Done when:

- Mark the bank date on each entry; unreconciled entries give the balance as per bank: books balance, plus cheques issued not presented, less cheques deposited not credited.
- If a statement balance is given, the difference from the expected balance is shown.

<a id="s-acc-21"></a>

### US-ACC-21 · e-Payments from books — In progress (75%)

As the accountant, I want e-Payments from books: send payments to the bank from the voucher and track status.

Done when:

- Lists payment vouchers (posted, not held for approval) whose bank line is NEFT, RTGS or IMPS, not yet seen in the bank statement and not already in a batch.
- Checks each: party on the payment, beneficiary account number (6 to 20 letters or digits) and IFSC (4 letters, 0, 6 letters or digits) from the party's ledger bank details; RTGS only from ₹2 lakh; IMPS up to ₹5 lakh.
- A batch (EP/0001...) is for one bank account. Its bulk-upload file has: payment type, debit account, beneficiary name, account, IFSC, amount, value date, reference (voucher number), remarks. Comma (.csv) or pipe (.txt) separated.
- Batch life: file made → marked sent to the bank → each payment paid (UTR, 10 to 22 letters or digits; written on the voucher's instrument number if blank) or failed (reason). A batch is finished when no payment is left with the bank. A batch not yet sent can be cancelled.
- Follow Statement: payments reconciled in bank reconciliation become paid, with the UTR from the statement; a deposit of the same amount after the batch date whose text says return, reject, reversal or failure marks the payment failed. A failed payment can be put in a new batch.
- API: GET /api/epay/pending, GET/POST /api/epay/batches, GET /api/epay/batches/:id, GET /api/epay/batches/:id/file, POST /api/epay/batches/:id/sent, /cancel, POST /api/epay/items/:id/status, POST /api/epay/follow.

<a id="s-acc-22"></a>

### US-ACC-22 · Ratio analysis, cash flow and funds flow — In progress (75%)

As the accountant, I want ratio analysis, cash flow and funds flow: key ratios, cash flow and funds flow statements.

Done when:

- Acceptance points to be written in the spec.

<a id="s-acc-23"></a>

### US-ACC-23 · Scenario and what-if reports — In progress (75%)

As the accountant, I want scenario and what-if reports: see reports with or without optional and provisional entries.

Done when:

- lists them under a "not included" card; and
- shows a switch, "What if the N held entries were posted". Turn it on to see the same report as if they were posted. The report is marked

<a id="s-acc-24"></a>

### US-ACC-24 · Exception reports and data verification — In progress (75%)

As the accountant, I want exception reports and data verification: negative stock or cash, missing details, analyse and verify books.

Done when:

- Acceptance points to be written in the spec.

<a id="s-acc-25"></a>

### US-ACC-25 · Books and trial balance — In progress (75%)

As the accountant, I want books and trial balance: day book, ledger account with running balance, trial balance with drill-down to vouchers.

Done when:

- Day book (DB01): all vouchers for a period by date.
- Ledger (LR01): opening, entries with running balance, closing; foreign ledgers also in their currency.
- Trial balance (TB01): opening, debit, credit, closing per ledger, grouped; total debit equals total credit (tested).

<a id="s-flw-06"></a>

### US-FLW-06 · Settle oldest bills first — In progress (55%)

As the accountant, I want settle oldest bills first: on a receipt or payment, one amount against a bill-wise party is split over its pending bills from the oldest (credit settles receivables, debit payables); anything left stays on account.

Done when:

- On a bill-wise party line of a receipt or payment, the bill type "Oldest bills first" takes one amount and, when saved, splits it over the party's pending bills from the oldest bill date: a credit (money received from a customer) settles receivable bills, a debit (money paid to a supplier) settles payable bills. Each bill gets an "Against" reference for the part it takes; whatever is left over is kept "On account".
- The line shows beforehand which bills will be settled and what stays on account.
- Only for a single rupee amount on the line (not for foreign-currency lines or lines already split by hand).
- API: a bill `{ ref_type: 'fifo', amount }` on POST/PUT /api/vouchers is expanded by the server (`oldestFirst` in routes/vouchers.ts).
- Why: one cheque or NEFT often pays several invoices; Zoho applies a payment across invoices and Tally offers bill-wise auto allocation. Before this, the user needed one voucher line per bill.

## 1.2 GST compliance

<a id="s-gst-01"></a>

### US-GST-01 · GSTR-1 and GSTR-1A — In progress (75%)

As the accountant, I want gSTR-1 and GSTR-1A: prepare, check and file outward returns.

Done when:

- G101 GSTR-1 builds the return for one GSTIN and one month from the sales invoices, credit notes and delivery challans as issued (each document keeps the GSTIN it was issued from). Cancelled and optional documents are left out, but cancelled invoices are counted in table 13.
- Table 4A (with 6B and 6C): invoices to buyers with a GSTIN, rate-wise, with place of supply. SEZ buyers are marked SEWP (with tax) or SEWOP (under LUT); deemed exports DE.
- Table 5 (B2C large): inter-state invoices to buyers without a GSTIN above ₹1,00,000 (Company Settings, from 1 Aug 2024).
- Table 6A: exports, WPAY or WOPAY. Supplies under LUT keep the rate that would apply, with nil tax, as the return asks.
- Table 7 (B2C others): the rest of the sales to buyers without a GSTIN, by place of supply and rate, less credit notes on such sales.
- Table 8: nil-rated lines (0% items), split inter/intra-state and registered/unregistered buyers. They are not repeated in table 4A.
- Table 9B: credit notes to registered buyers (CDNR), and to unregistered buyers where the original was a B2C large invoice or an export (CDNUR), with the original invoice number and date.
- Freight, packing and similar charges on an invoice are reported with the main goods: same rate and HSN.
- Table 12 HSN summary, split into a B2B tab (registered buyers) and a B2C tab (everyone else, exports included), by HSN, unit and rate; credit notes reduce it. Services (SAC 99…) are reported with unit NA and no quantity.
- Table 13: invoice, credit note and delivery challan series used in the month, with from and to numbers, total, cancelled and net issued.

<a id="s-gst-02"></a>

### US-GST-02 · GSTR-3B — In progress (75%)

As the accountant, I want gSTR-3B: prepare 3B from books, locked to GSTR-1 and 2B.

Done when:

- G3B1 GSTR-3B for one GSTIN and month. Outward supplies are taken from the month's GSTR-1, so the two returns always agree.
- 3.1(a) taxable outward supplies: B2B (other than SEZ), B2C large and B2C others, less credit notes on them. 3.1(b) zero rated: exports and SEZ supplies, less their credit notes. 3.1(c): nil-rated supplies. 3.1(d) reverse charge and 3.1(e) non-GST show nil until those features are built.
- 3.2: inter-state supplies to unregistered buyers (B2C large and B2C others, less B2C large credit notes) and to composition dealers, by place of supply.
- 4(A): input tax from the month's purchase bills less debit notes issued to this GSTIN: from overseas suppliers as import of goods or services, the rest as all other ITC. 4(C) net ITC. Input tax in the books for the month is shown beside it.
- 5: purchases from composition dealers and nil-rated purchases, inter and intra-state. Bills from composition and unregistered suppliers now carry no GST.
- 6.1 Payment: tax payable per head; credit brought forward (the input tax ledgers' balance before the month); credit used in the Rule 88A order (IGST credit first: IGST, then CGST and SGST where their own credit falls short; then CGST credit for CGST then IGST; SGST credit for SGST then IGST; cess only for cess); cash payable; credit carried forward.
- Post Set-off Journal: dated the last day of the month, debits the output tax ledgers by the tax payable, credits the input tax ledgers by the credit used and GST Payable by the cash due. Allowed only when GSTR-1 ties to the output tax in the books and the purchase bills tie to the input tax in the books, and only once a month (cancel the journal to post again). Set-off journals are left out of the next month's figures.
- The return exports to Excel (CSV).

<a id="s-gst-03"></a>

### US-GST-03 · IMS actions — In progress (75%)

As the accountant, I want iMS actions: accept, reject or keep pending supplier invoices.

Done when:

- IM01 lists every bill, credit note and debit note that suppliers reported for the month, taken from the GSTR-2B (or IMS download) JSON uploaded on G2B1.
- Each document is matched to your purchase bills by supplier GSTIN and bill number (G2B1 rules), and Numera suggests an action:
- For each document you choose Accept, Reject or Pending, or leave it with no action. The portal treats no action as accepted when it generates GSTR-2B.
- A reason is required to reject. Actions are kept per GSTIN and document, carry over to later months, can be cleared, and are recorded in the audit log.
- Credit totals: accepted (including no action), pending, and rejected. Credit notes reduce the total.
- GQ01 GST Checks lists bills still in your books that you rejected in IMS ("Fix before filing"): either cancel the bill or change the action.
- Exports to Excel (CSV) for keying the same actions on the portal.

<a id="s-gst-04"></a>

### US-GST-04 · GSTR-2B reconciliation — In progress (75%)

As the accountant, I want gSTR-2B reconciliation: match purchase bills with 2B before claiming ITC.

Done when:

- G2B1 GSTR-2B Match: the user downloads the month's GSTR-2B (JSON) from the GST portal and uploads it. Numera checks the file is for this GSTIN and the month chosen, and keeps it (a new upload for the same month replaces it).
- Bills (B2B) and supplier credit and debit notes (CDNR) are read with their taxable value, IGST, CGST, SGST, cess, ITC availability and reverse-charge flag.
- Each 2B bill is matched to a purchase bill by supplier GSTIN and bill number. Numbers are compared ignoring separators and leading zeros (KD/2026/0012 matches KD-2026-12). A supplier's credit note is matched to our debit note to that supplier with the same tax.
- Status: Matched; Mismatch (taxable value or tax differs by more than ₹1, the bill date differs, 2B says ITC not available, or reverse charge); In 2B only (no bill in the books); In books only (a bill with GST from a registered supplier that the supplier has not reported).
- Bills entered in earlier months (from the start of the previous financial year) that have not appeared in any 2B are listed too; a bill reported in another month's 2B is not listed as missing.
- Totals: input tax available as per 2B (net of supplier credit notes, excluding ITC not available and reverse charge), matched with bills, and in bills entered this month.
- The list exports to Excel (CSV).

<a id="s-gst-05"></a>

### US-GST-05 · ITC tracking and blocked credit — In progress (75%)

As the accountant, I want iTC tracking and blocked credit: track eligible, blocked and reversed input tax credit.

Done when:

- Every item has an input tax credit type (IT01 Items): inputs, capital goods, input services, or blocked under section 17(5) (for example food and gifts, motor vehicles, works contracts for immovable property).
- On a purchase bill, the GST on a blocked item is not taken as credit: the purchase ledger and the item's stock value carry the tax as cost; only eligible tax goes to the input tax ledgers. A purchase return of such an item takes the same cost back out.
- Bills from composition dealers and unregistered suppliers carry no GST.
- GSTR-3B: table 4(A) shows all tax on purchase bills (blocked included), 4(B)(1) reverses the blocked part, 4(C) is the net. Set-off and the tie to the books use the net.
- ITC1 ITC Register, for any period: each purchase bill and debit note with eligible and blocked tax, whether the supplier has reported the bill in an uploaded GSTR-2B, and the payment position for bill-wise suppliers.
- Rule 37: a bill still unpaid more than 180 days after its date is flagged; the credit on the unpaid part is totalled as "to reverse" (credit can be re-availed when paid).
- Totals by credit type (inputs, capital goods, input services, blocked, to reverse) and filters for bills not in 2B, unpaid over 180 days and blocked. Exports to Excel (CSV).

<a id="s-gst-06"></a>

### US-GST-06 · Reverse charge — In progress (75%)

As the accountant, I want reverse charge: rCM on purchases with self-invoice.

Done when:

- An item can be marked "reverse charge on purchases" (IT01 Items) for goods and services notified under section 9(3) of the CGST Act and 5(3) of the IGST Act: for example goods transport agency, legal services by an advocate, security services, sponsorship, services of directors.
- On a purchase bill, tax on such a line is worked out at the item's rate even when the supplier is unregistered or a composition dealer, but it is not part of the supplier's bill: the supplier is owed the value only.
- Books: input tax ledgers are debited (or the cost, if the item's credit is blocked) and new ledgers CGST/SGST/IGST/Cess Payable (RCM) under Duties & Taxes are credited.
- GSTR-3B: 3.1(d) shows the value and tax; 4(A)(3) shows the credit. Reverse-charge tax is paid in cash only (section 49(4)): it is added to the cash column and is not set off against credit. The set-off journal debits the RCM payable ledgers and credits GST Payable.
- The set-off is refused if the RCM payable in the books differs from the bills.
- A purchase return of a reverse-charge line reverses the RCM payable and the credit; the supplier is debited only with the value.
- GSTR-2B match: a 2B bill marked reverse charge matches a reverse-charge bill without being flagged; a difference either way is shown.

<a id="s-gst-07"></a>

### US-GST-07 · Composition scheme — In progress (75%)

As the accountant, I want composition scheme: bill of supply and CMP-08 for composition dealers.

Done when:

- A GSTIN is under composition when its registration type on GS01 is Composition. Everything below follows from that, per GSTIN.
- **Sales** are bills of supply: no tax is charged on any line, the item's GST rate is kept for reporting only (shown as "—" on the print), and the print carries "Composition taxable person, not eligible to collect tax on supplies".
- **Inter-state sales are refused** (section 10(2)(c)): the place of supply must be the dealer's own state.
- **Sales returns** of a bill of supply carry no tax either.
- **Purchases**: the supplier's GST is charged as on the bill, but no credit is taken. The tax goes into the purchase cost and the stock value (the same treatment as blocked credit), including tax on freight and other charges on the bill.
- **Reverse charge**: on items marked reverse charge, the dealer owes the tax at the normal rate. It is credited to "X Payable (RCM)" and, with no credit, also goes into cost.
- **CMP-08 (CMP1)**, for each quarter (April to June, July to September, October to December, January to March):
- GSTR-1 and GSTR-3B are refused for a composition GSTIN, with a pointer to CMP-08.

<a id="s-gst-08"></a>

### US-GST-08 · GSTR-9 annual return data — In progress (75%)

As the accountant, I want gSTR-9 annual return data: year summary for the annual return.

Done when:

- **Table 4** (tax payable):
- **Table 5** (no tax payable):
- **Turnover** = 4N less reverse-charge inward supplies, plus 5N.
- **Table 6** (credit availed): 6A as availed in GSTR-3B (table 4A), and 6B split into inputs, capital goods and input services by each item's credit type. Blocked credit is shown as availed, under inputs, and reversed in Table 7, the same as in GSTR-3B. Reverse charge comes next, then 6O total and 6J, the difference from 6A.
- **Table 7** (reversed):
- **Table 8**: credit in the uploaded GSTR-2B files of the year (bills less supplier credit notes, credit available and not reverse charge), against 6B, and the difference. The screen shows how many months of 2B are uploaded.
- **Table 9**: tax payable by head (4N), how much of it the posted set-off journals settled, and the credit of each head used. Cash paid comes through GST Payable and the electronic cash ledger.
- **Table 17**: HSN summary of outward supplies (B2B and B2C together).
- **Table 18**: HSN summary of inward supplies (bills less debit notes).

<a id="s-gst-09"></a>

### US-GST-09 · GSTIN validation and status check — In progress (75%)

As the accountant, I want gSTIN validation and status check: check a party's GSTIN and filing status.

Done when:

- Every GSTIN typed into Numera (party ledgers on LD01, the company's own registrations on GS01) is checked offline:
- A format or state-code error stops the save. A wrong check character does not stop it (old masters and sample data have such GSTINs) but the save returns a warning, the form shows it as you type, and GQ01 GST Checks lists every such GSTIN until it is corrected.
- For the company's own GSTIN the warning adds that a GSTIN cannot be changed once added, so it should be checked against the registration certificate first.
- Special GSTINs with other layouts (UN bodies, non-resident online service providers, TDS/TCS registrations) pass the length and state test and are left to the portal.

<a id="s-gst-10"></a>

### US-GST-10 · GST notice tracking — In progress (75%)

As the accountant, I want gST notice tracking: log notices, due dates and replies.

Done when:

- NT01 GST Notices keeps every notice or letter from the department for the company's GSTINs: form, reference number, notice date, date received, section, tax period, what it is about, tax, interest and penalty proposed, and who is handling it (staff or CA).
- The same form and reference number cannot be logged twice for a GSTIN.
- The reply due date is worked out from the form, counted from the date of the notice. It can be changed to the date printed on the notice.
- What happened since is recorded as steps, each with a date, reference and details:
- Dates of steps cannot be before the notice or in the future (notes excepted).
- A notice is closed with a line saying how it ended. A closed notice takes no more steps until it is reopened.
- Summary at the top: open notices, overdue, due within 7 days, and demand not yet paid (proposed or confirmed, less payments).
- GQ01 GST Checks shows open notices, and orders awaiting appeal or payment, that are due within 7 days or overdue, as "Fix before filing".
- Every change is recorded in the audit log. The list exports to Excel (CSV).

<a id="s-gst-11"></a>

### US-GST-11 · QRMP and IFF support — In progress (75%)

As the accountant, I want qRMP and IFF support: quarterly returns with monthly payment and invoice furnishing.

Done when:

- A GSTIN that has opted into the Quarterly Return Monthly Payment scheme is marked Quarterly on GS01. QR01 works quarter by quarter (April to June, July to September, October to December, January to March).
- **Months 1 and 2**, for each:
- **The quarter**:
- **Monthly GSTR-3B set-off is refused** for a QRMP GSTIN, and a quarter is refused for a monthly GSTIN.

<a id="s-gst-12"></a>

### US-GST-12 · Return JSON and Excel export — In progress (75%)

As the accountant, I want return JSON and Excel export: export returns for offline tool or CA filing.

Done when:

- G101 GSTR-1: "Portal JSON" makes the file the GST portal accepts for upload (Returns › GSTR-1 › Prepare offline › Upload), named GSTR1_<GSTIN>_<MMYYYY>.json. Sections: b2b (by buyer GSTIN, with invoice type R, SEWP, SEWOP, DE), b2cl (by place of supply), b2cs, exp (WPAY / WOPAY), nil, cdnr, cdnur, hsn (B2B and B2C tabs) and doc_issue. Dates are dd-mm-yyyy. Intra-state rows carry CGST and SGST; inter-state and SEZ rows carry IGST.
- "Excel (Offline Tool)": a workbook with the sheets of the GST offline tool's template (b2b, b2cl, b2cs, cdnr, cdnur, exp, exemp, hsn(b2b), hsn(b2c), docs) and its column headings, so it can be pasted into the tool or checked by the CA. Place of supply is written as "27-Maharashtra".
- G3B1 GSTR-3B: "Portal JSON" with 3.1 (osup_det, osup_zero, osup_nil_exmp, isup_rev, osup_nongst), 3.2 (unregistered and composition by place of supply), ITC (available by type, reversed, net, ineligible) and table 5.
- The figures in each file are exactly those on the screen; the same checks apply.
- The summary tables also export to CSV.

<a id="s-gst-13"></a>

### US-GST-13 · GST data-quality check — In progress (75%)

As the accountant, I want gST data-quality check: find uncertain transactions (wrong GSTIN, state, HSN) and fix before filing.

Done when:

- **Company GSTIN fails the check-character test** (fix): see GST-09.
- **Party GSTIN fails the check-character test** (fix): shows how many invoices this period carry it.
- **GST registration type does not fit the GSTIN** (review): a party with a GSTIN marked unregistered, consumer or overseas; or a party marked regular, composition, SEZ or deemed export with no GSTIN (its invoices fall into B2C).
- **Party without a state** (review): place of supply, and so CGST+SGST or IGST, depends on it. Parties with a GSTIN or a foreign currency are left out.
- **Items without HSN/SAC or with too few digits** (fix): fewer digits than the CO01 setting (4 up to ₹5 crore turnover, 6 above); services always need a 6-digit SAC.
- **Items without a GST rate** (review): such items are billed at nil tax.

<a id="s-gst-14"></a>

### US-GST-14 · IRN and signed QR through GSP — Not started

As the accountant, I want iRN and signed QR through GSP: generate e-invoice from the invoice in one click.

Done when:

- Acceptance points to be written in the spec.

<a id="s-gst-15"></a>

### US-GST-15 · Bulk e-invoice — In progress (75%)

As the accountant, I want bulk e-invoice: generate many e-invoices at once.

Done when:

- On EI01, pending documents can be ticked, or all pending selected at once, and their IRNs issued together. This works in practice mode today.
- Each document goes through the same checks as a single one (see GST-20): e-invoicing on for the GSTIN, the 30-day rule, addresses, PIN, HSN, document number, and no earlier IRN. Each succeeds or fails on its own, so one bad invoice does not hold back the rest.
- The result lists how many IRNs were issued and, for each one refused, the reason. Up to 500 documents per run.

<a id="s-gst-16"></a>

### US-GST-16 · e-invoice cancellation — In progress (75%)

As the accountant, I want e-invoice cancellation: cancel within 24 hours with reason.

Done when:

- An IRN is cancelled from EI01 within 24 hours of its acknowledgement time. After 24 hours Numera refuses and says to issue a credit note instead.
- The reason is one of the IRP codes: 1 Duplicate, 2 Data entry mistake, 3 Order cancelled, 4 Others. A remark (up to 100 characters) is required.
- While an IRN is active, the invoice cannot be changed or cancelled in the books. Once the IRN is cancelled, the invoice can be cancelled with a reason.
- The IRP does not accept the same invoice number again after its IRN is cancelled, so Numera refuses a new IRN on that number and asks for a new invoice.
- The cancellation, reason and remark are kept on the e-invoice record and in the audit log. EI01 shows the invoice as "IRN cancelled" or "Invoice cancelled".
- Practice mode: the IRN is computed the way the IRP does, but nothing is sent to the IRP.

<a id="s-gst-17"></a>

### US-GST-17 · e-way bill Part A and B — In progress (75%)

As the accountant, I want e-way bill Part A and B: generate from invoice or challan.

Done when:

- **Which documents.** EW01 lists sales invoices (tax invoices, export invoices, bills of supply) and delivery challans in the period. A document needs an e-way bill when it carries goods (not only services) and its value with tax is above the limit. The limit is set on CO01 and defaults to ₹50,000.
- **Part A**, in the portal's layout:
- **Part B** is the vehicle number for road. Rail, air and ship need the transport document number. Without a vehicle, a transporter ID (GSTIN or TRANSIN) can be given, so the transporter fills Part B.
- **Checks before issue**:
- **Practice mode** gives a 12-digit e-way bill number.
- **Validity** runs from when Part B is first given: one day per 200 km, or 20 km for over-dimensional cargo. It ends at midnight IST of the last day, and the first day ends at the midnight after the day of start. For example, 840 km from 10:00 on 6 December is valid until 23:59 on 10 December.
- **While an e-way bill is active**, the invoice cannot be changed or cancelled in the books, and the challan cannot be cancelled.
- **Cancelling** is allowed within 24 hours of generation, with a reason (duplicate, order cancelled, data entry mistake, others) and a remark.

<a id="s-gst-18"></a>

### US-GST-18 · Vehicle update and validity extension — In progress (75%)

As the accountant, I want vehicle update and validity extension: change vehicle, extend e-way bill validity.

Done when:

- **Adding the vehicle (Part B) for the first time** starts the validity from that moment.
- **Changing the vehicle later** keeps the same validity. It needs:
- The vehicle cannot be changed after the e-way bill has expired; it has to be extended first.
- **Extension** is allowed from 8 hours before expiry to 8 hours after. Earlier, Numera says how many hours remain until the window opens. Later, it says a new e-way bill is needed. An extension needs:
- The new validity is counted from the moment of extension for the remaining distance (200 km a day, 20 for over-dimensional cargo), to midnight IST.
- **Each update and extension is kept as history** (time, vehicle or distance, place, reason, remark) and shown on EW01. The list shows each e-way bill as Active, Part B pending or Expired.

<a id="s-gst-19"></a>

### US-GST-19 · 30-day IRP reporting alert — In progress (75%)

As the accountant, I want 30-day IRP reporting alert: warn before invoices cross the 30-day limit.

Done when:

- From 1 April 2025, taxpayers with aggregate turnover of ₹10 crore or more cannot report an invoice or credit note to the IRP more than 30 days after its date.
- Setting "e-invoice within 30 days" on CO01 (off by default) turns the rule on for the company.
- When on, EI01 counts the days since each pending document's date:
- A banner and a "30-day alert" tab list them.
- Generating an IRN for a document more than 30 days old is refused, with the advice to issue a new invoice.

<a id="s-gst-20"></a>

### US-GST-20 · e-invoice practice mode — In progress (75%)

As the accountant, I want e-invoice practice mode: sandbox to practise e-invoicing without touching live data.

Done when:

- **What gets an e-invoice.** e-Invoicing is switched on per GSTIN on GS01. When it is on, EI01 lists every tax invoice, export invoice and credit note to a registered buyer, SEZ unit, deemed-export buyer or overseas buyer in the period, with its status:
- **The IRP request (schema 1.1)** is built from the saved invoice:
- **Checks before issue**, as the IRP does them:
- **Practice mode** issues the IRN the way the IRP computes it: SHA-256 of seller GSTIN, financial year, document type and number. It also gives a 15-digit acknowledgement number and time, and a QR code with the IRP's fields. The QR is unsigned and marked PRACTICE. The invoice print shows the IRN, the acknowledgement and the QR under a "PRACTICE: not a valid e-invoice" label. The request JSON can be downloaded.
- **While an IRN is active**, the invoice cannot be changed or cancelled in the books.
- **Cancelling an IRN** is allowed only within 24 hours of the acknowledgement, with the IRP reason code (duplicate, data entry mistake, order cancelled, others) and a remark. After that, a credit note is the way. A cancelled IRN's document number cannot be used again, so the invoice is cancelled and a new one issued.
- **Live mode** is refused with a clear message until a GST Suvidha Provider is connected.

## 1.3 TDS/TCS

<a id="s-tds-01"></a>

### US-TDS-01 · TDS on bills and payments (Income Tax Act 2025) — In progress (75%)

As the accountant, I want tDS on bills and payments (Income Tax Act 2025): deduct TDS under new sections 392 to 394.

Done when:

- The TDS nature of payment is set on the supplier's ledger (LD01). On each purchase bill from that party, PI01 works out TDS and shows it under the totals; it can be changed for one bill (another nature, or none).
- TDS is worked out on the value before GST (GST shown separately on the bill), and rounded to the rupee.
- Posting: purchase or expense Dr with the full value, input GST Dr, supplier Cr with the bill total less TDS, **TDS Payable** Cr with the TDS. The supplier's pending bill is the net amount.
- Natures and rates (tax year 2026-27):
- Individual or HUF is read from the 4th character of the PAN (P or H).
- A changed bill is worked out again, leaving itself out of the year's totals. A cancelled bill drops out of the register and the totals.
- Settings: "Deduct TDS on bills" (on by default) and "TDS on purchase of goods" (on only if last year's turnover was above ₹10 crore).
- Register on TD01: by period, totals by nature, every entry with the reason (normal, below limit, limit crossed, no PAN, lower certificate). Exports to Excel (CSV) with "PANNOTAVBL" where there is no PAN.

<a id="s-tds-02"></a>

### US-TDS-02 · TCS — In progress (75%)

As the accountant, I want tCS: collect TCS where it applies.

Done when:

- The TCS nature is set on the customer's ledger (LD01), or chosen on the sales invoice (SI01). TCS is worked out on the invoice value including GST and rounded to the rupee.
- Posting: customer Dr with the invoice total plus TCS, sales and output GST Cr as usual, **TCS Payable** Cr with the TCS. The customer's pending bill is the total receivable.
- The printed invoice shows "TCS u/s 394(1) @ rate" and the total receivable below the invoice total. GST returns and e-invoices use the invoice value without TCS.
- Natures (tax year 2026-27): scrap (code 1073), timber or forest produce (1070), coal, lignite or iron ore (1074), tendu leaves (1069), alcoholic liquor (1068), all at 2%; motor vehicle above ₹10 lakh (1075) at 1%, per vehicle.
- Without a valid PAN: twice the rate or 5%, whichever is higher.
- TCS on sale of goods (old 206C(1H)) is not there: it was removed from 1 April 2025 and is not in section 394.

<a id="s-tds-03"></a>

### US-TDS-03 · Form 140 and 131 data, FVU file — In progress (75%)

As the accountant, I want form 140 and 131 data, FVU file: quarterly return data and certificates.

Done when:

- Months with TDS (or TCS) not yet paid are listed with the amount, the due date and the interest if paid today. Due date: the 7th of the next month; tax of March by 30 April.
- Recording a payment needs the bank, the date, the 7-digit BSR code and the 5-digit challan serial from the receipt. Numera links every unpaid entry of that month to the challan and posts a payment voucher: TDS (or TCS) Payable Dr, Interest and Fee on TDS/TCS Dr, bank Cr.
- Late payment: interest of 1.5% a month or part for TDS (1% for TCS), from the date of deduction or collection to the date of payment, counted by calendar month. Numera fills it in and refuses less.
- The same challan (BSR code, date and serial) cannot be entered twice.
- Once its tax is paid, the TDS on a bill cannot change: changing the bill so that TDS changes is refused.
- Cancelling the payment voucher puts the month back to unpaid.

<a id="s-tds-04"></a>

### US-TDS-04 · Lower-deduction certificates — In progress (75%)

As the accountant, I want lower-deduction certificates: apply lower or nil rates per party.

Done when:

- Certificates are entered on TD01 (Lower Deduction Certificates): party, nature, certificate number, rate (0 for nil), valid from and to, and the amount it covers.
- The party must have a valid PAN, and the rate must be below the normal rate for that party. The same certificate number cannot be entered twice.
- On a bill dated within the validity, the certificate rate applies to the bill's TDS base up to what is left of the amount covered; any balance goes at the normal rate. The entry shows the certificate number and how much was at each rate.
- What is used is counted from posted bills only: changing or cancelling a bill gives the room back.
- A certificate already used on a bill cannot be removed.

<a id="s-tds-05"></a>

### US-TDS-05 · Per-party threshold tracking — In progress (75%)

As the accountant, I want per-party threshold tracking: track thresholds like purchase of goods per party.

Done when:

- For each party and nature, Numera adds up the bills of the financial year (posted only; the bill being changed is left out).
- Limit a bill (contract ₹30,000, rent ₹50,000 a month, motor vehicle ₹10 lakh): TDS or TCS on that bill when it is above the limit.
- Limit a year (contract ₹1 lakh, professional ₹50,000 and others): nothing while the year's total is within it. On the bill that takes the year over the limit, TDS is worked out on that bill plus the earlier bills of the year on which nothing was deducted (catch-up), and the entry says so.
- Purchase of goods: TDS only on the part of the year's purchases from the seller above ₹50 lakh. This counts every purchase bill from the seller in the year, including bills entered before the setting was switched on.
- TD01 Party Limits: each party with a TDS or TCS nature, the year so far, the limit, what is left or "Crossed", the rate that applies (or "Higher" without PAN) and the tax so far.

<a id="s-tds-06"></a>

### US-TDS-06 · PAN checks and higher rate without PAN — In progress (75%)

As the accountant, I want pAN checks and higher rate without PAN: validate PAN, apply higher TDS or TCS rate where PAN is missing.

Done when:

- PAN is entered on the ledger (LD01), checked for format (AAAAA9999A) and against the GSTIN; with a GSTIN it is filled from it.
- Without a valid PAN, TDS is at 20% or the normal rate if higher, and 5% for purchase of goods (section 397). TCS is at twice the rate or 5%, whichever is higher.
- LD01 warns when a TDS nature is set on a party with no PAN. The register marks such entries "No PAN: higher rate", counts them, and exports PANNOTAVBL in the PAN column.
- Lower deduction certificates need a valid PAN.

## 1.4 Fixed assets

<a id="s-fa-01"></a>

### US-FA-01 · Asset register — In progress (75%)

As the accountant, I want asset register: assets by location, purchase and disposal.

Done when:

- Asset classes with Schedule II useful lives (Companies Act 2013, Part C) and a 5% residual value, method straight line or written-down value, and the Income-tax block rate. Defaults: land (not depreciated), buildings 60 yrs / 10%, factory buildings 30 / 10%, plant and machinery 15 / 15%, furniture 10 / 10%, electrical installations 10 / 10%, office equipment 5 / 15%, computers 3 / 40%, servers and networks 6 / 40%, motor cars 8 / 15%, two-wheelers 10 / 15%, software 3 / 40%. Each can be changed.
- Each class gets its own cost ledger and "Accumulated Depreciation" ledger under Fixed Assets, made on first use.
- An asset: name, class, dates bought and put to use, cost (without GST taken as credit), residual (blank = class %), life override, location, employee holding it, serial number, supplier, cost centre.
- How it was bought: paid from bank or cash (payment voucher), on credit from a supplier (journal), already entered (linked to the purchase bill or voucher by its number), or owned before the books started (opening, with depreciation till then).
- Moves between locations and people, kept as history.
- Sale or scrapping: depreciation for the part period up to the day before the sale, then one entry: money received, accumulated depreciation and cost leave the books, difference to Profit on Sale of Assets or Loss on Sale of Assets. A sale on or before the last depreciation run is refused (cancel the run first).

<a id="s-fa-02"></a>

### US-FA-02 · Depreciation (Companies Act and Income Tax) — In progress (75%)

As the accountant, I want depreciation (Companies Act and Income Tax): both rate sets with separate reports.

Done when:

- By the day from the date put to use: straight line = (cost − residual) ÷ life × days ÷ 365; written-down value rate = 1 − (residual ÷ cost)^(1 ÷ life), applied to the book value. Never below the residual value; land is not depreciated.
- A run works out depreciation from the day after the last run to the chosen date, for every asset in use, and posts one journal: Dr Depreciation, Cr the accumulated depreciation ledger of each class. Only the latest run can be cancelled (it cancels its journal), and not when an asset was sold after it.
- Fixed Asset Schedule for the notes (Schedule III): by class, gross block (opening, additions, deletions, closing), depreciation (opening, for the period, on deletions, closing), and net block.

## 1.5 Bank feeds and UPI

<a id="s-bfu-01"></a>

### US-BFU-01 · Bank connections and statement imports — In progress (75%)

As the accountant, I want bank connections and statement imports: one feed per bank ledger (statement file, Account Aggregator, API push, e-mailed statement); 24 Indian bank formats found from the file plus any CSV with the usual columns, MT940, CAMT.053; preview with totals and running-balance check; duplicates skipped by UTR, transaction id or narration across file and feed; matched to book entries on import; pause, resume; import log.

Done when:

- One feed per bank ledger (statement file, Account Aggregator, API push, e-mailed statement); 24 Indian bank formats found from the file plus any CSV with the usual columns, MT940, CAMT.053; preview with totals and running-balance check; duplicates skipped by UTR, transaction id or narration across file and feed; matched to book entries on import; pause, resume; import log
- Connect a bank ledger to a feed: statement file, Account Aggregator, push by API key (Settings › API and Webhooks), or e-mailed statement.
- Read the file the bank gave: CSV or Excel copied as text from SBI, HDFC, ICICI, Axis, Kotak, Yes, IDFC First, IndusInd, BoB, PNB, Canara, Union, BoI, Indian, IOB, Central, Federal, RBL, AU, Standard Chartered, HSBC, DBS, IDBI and co-operative banks (the bank is found from its name or IFSC in the first lines); any file with Date, Narration, Withdrawal / Deposit (or Amount with Dr/Cr) and Balance; SWIFT MT940; ISO 20022 CAMT.053; Account Aggregator JSON.
- Dates in every Indian style (05/04/26, 05-Apr-2026, 2026-04-05); amounts with lakh commas, Cr/Dr suffix or brackets; newest-first files put back in date order.
- Preview before saving: lines, period, deposits, withdrawals, opening and closing, and whether the balance carries line to line.
- A line already in from a file or a feed (same date, amount and side and the same UTR, transaction id or narration) is skipped.
- After import: matched to book entries (BR01 rules), then rules that post on import, then UPI credits that fit one invoice.
- Lines are kept in the same statement store as Bank Reconciliation (BR01) and Import Statement (BS01).

<a id="s-bfu-02"></a>

### US-BFU-02 · Account Aggregator consents and data — In progress (75%)

As the accountant, I want account Aggregator consents and data: consents per bank feed with the AA (OneMoney, Finvu, CAMS Finserv, Anumati, NADL, Saafe, PhonePe AA, Protean, Yodlee AA), data period, fetch frequency, expiry and consent handle; status pending, active, paused, revoked, rejected and expired by date; ReBIT FI data (deposit account transactions with txnId, mode, balance) brought in from a file or pushed by the provider; repeat data skipped by transaction id.

Done when:

- Consents per bank feed with the AA (OneMoney, Finvu, CAMS Finserv, Anumati, NADL, Saafe, PhonePe AA, Protean, Yodlee AA), data period, fetch frequency, expiry and consent handle; status pending, active, paused, revoked, rejected and expired by date; ReBIT FI data (deposit account transactions with txnId, mode, balance) brought in from a file or pushed by the provider; repeat data skipped by transaction id
- Record a consent the account holder approved in the AA app: AA, data from / to (blank = ongoing), how often (once, hourly, daily, weekly, monthly), valid to, handle.
- Status: waiting for approval, active, paused, revoked, rejected; active or pending past its date shows as expired. Revoked and rejected cannot change: raise a new one.
- FI data in ReBIT JSON (account › Transactions › Transaction with type CREDIT / DEBIT, mode, amount, currentBalance, valueDate, narration, txnId) is read like a statement; a transaction id already in is skipped.

<a id="s-bfu-03"></a>

### US-BFU-03 · Narrations and bank rules — In progress (75%)

As the accountant, I want narrations and bank rules: mode (UPI, IMPS, NEFT, RTGS, ACH, cheque, cash, card, charges, interest), UTR or RRN, UPI ID and name read from each narration (or the reference column); rules by words, starts with, exact, pattern or UPI ID, plus mode, amount range, money in or out and bank, to a ledger with a narration template; priority; try on open lines; rule made from a line; post on import or on Run; hits counted.

Done when:

- Mode (UPI, IMPS, NEFT, RTGS, ACH, cheque, cash, card, charges, interest), UTR or RRN, UPI ID and name read from each narration (or the reference column); rules by words, starts with, exact, pattern or UPI ID, plus mode, amount range, money in or out and bank, to a ledger with a narration template; priority; try on open lines; rule made from a line; post on import or on Run; hits counted
- Reads the usual Indian narrations: UPI/RRN/NAME/vpa@bank/note, UPI-NAME-vpa-IFSC-RRN-note, NEFT-UTR-NAME, IMPS/P2A/RRN/NAME, RTGS, ACH / NACH, charges, interest, cash and cheques.
- A rule fits when every condition given fits; punctuation and spacing do not matter. Lowest priority number first; the first rule that fits posts.
- Narration template: {name} {vpa} {utr} {mode} {desc}.
- Try It shows which open lines a rule would post and which an earlier rule would take first.

<a id="s-bfu-04"></a>

### US-BFU-04 · UPI IDs, collections, link and QR — In progress (75%)

As the accountant, I want uPI IDs, collections, link and QR: company UPI IDs by bank and parties' UPI IDs (typed or learned when a UPI line is posted); UPI link and QR for any amount, invoice and note (NPCI upi://pay); UPI and IMPS credits fitted to open invoices by invoice number in the note, known payer UPI ID, amount and payer name; one sure fit is posted as a receipt against the invoice on import; known payer with no invoice of that amount goes on account; collections by day.

Done when:

- Company UPI IDs by bank and parties' UPI IDs (typed or learned when a UPI line is posted); UPI link and QR for any amount, invoice and note (NPCI upi://pay); UPI and IMPS credits fitted to open invoices by invoice number in the note, known payer UPI ID, amount and payer name; one sure fit is posted as a receipt against the invoice on import; known payer with no invoice of that amount goes on account; collections by day
- Fit points: invoice number in the narration 60, known UPI ID of the party with the same amount 40, same amount as pending 30, payer name words up to 20. A fit is sure at 70 or more when no other is within 10.
- Two equally good fits are left for a person; the list shows why each could be.
- A party's UPI ID is learned the first time a line from it is posted to that party (setting: learn UPI IDs).

<a id="s-bfu-05"></a>

### US-BFU-05 · Payment gateway settlements — In progress (75%)

As the accountant, I want payment gateway settlements: settlement reports of Razorpay, PhonePe, Paytm, Cashfree, PayU, Pine Labs, CCAvenue, BharatPe, Juspay read row by row (payments, refunds, MDR fee, GST on fee, net); totals checked; receipts into the gateway clearing account for invoices named in a payment; payout journal: bank for the net, Payment Gateway Charges, GST on Gateway Charges (ITC to check), clearing for gross less refunds; tied to the bank credit by UTR or amount and date; MDR % by gateway.

Done when:

- Settlement reports of Razorpay, PhonePe, Paytm, Cashfree, PayU, Pine Labs, CCAvenue, BharatPe, Juspay read row by row (payments, refunds, MDR fee, GST on fee, net); totals checked; receipts into the gateway clearing account for invoices named in a payment; payout journal: bank for the net, Payment Gateway Charges, GST on Gateway Charges (ITC to check), clearing for gross less refunds; tied to the bank credit by UTR or amount and date; MDR % by gateway
- Net = payments less refunds less charges less GST on charges; a settlement with nothing net is refused; the same settlement id of a gateway comes in once.
- Clearing ledger: Payment Gateway Clearing (the same one the customer portal pays into), or the one chosen in settings.
- GST on charges goes to its own ledger to be checked against the gateway's invoice before claiming ITC.

<a id="s-bfu-06"></a>

### US-BFU-06 · Feed lines and posting — In progress (75%)

As the accountant, I want feed lines and posting: every fed line with mode, UTR, UPI ID and name, and how it reached the books (matched, rule, UPI fit, settlement, by hand); possible invoices for UPI credits; post to a ledger and a bill in one step (receipt, payment or contra) and tie it to the line; run rules and UPI fitting again for a bank or all; export.

Done when:

- Every fed line with mode, UTR, UPI ID and name, and how it reached the books (matched, rule, UPI fit, settlement, by hand); possible invoices for UPI credits; post to a ledger and a bill in one step (receipt, payment or contra) and tie it to the line; run rules and UPI fitting again for a bank or all; export
- Posting uses the Banking route (receipt for money in, payment for money out, contra to cash or another bank) so every voucher rule applies.

<a id="s-bfu-07"></a>

### US-BFU-07 · Balance checks and alerts — In progress (55%)

As the accountant, I want balance checks and alerts: bank balance from the feed against the books on the same date per bank; statements whose running balance jumps (lines missing); feeds not updated for 3 days; balance below the set minimum; debits at or above the set limit; AA consents expiring in 15 days; lines not in the books; all in the main alerts under Banking.

Done when:

- Bank balance from the feed against the books on the same date per bank; statements whose running balance jumps (lines missing); feeds not updated for 3 days; balance below the set minimum; debits at or above the set limit; AA consents expiring in 15 days; lines not in the books; all in the main alerts under Banking
- Difference = bank balance less book balance on the feed's last date; it should be nil once every line is posted.

<a id="s-bfu-08"></a>

### US-BFU-08 · Bank feeds dashboard and module — In progress (55%)

As the accountant, I want bank feeds dashboard and module: cash across banks from feeds and in the books, lines to post, share done without typing in 30 days (matched, rules, UPI, settlements), UPI this month, settlements to post, large debits, statements with gaps; module "bankfeeds" (Accounting › Bank Feeds and UPI, needs Banking) for sale alone, bundled or in full ERP.

Done when:

- Cash across banks from feeds and in the books, lines to post, share done without typing in 30 days (matched, rules, UPI, settlements), UPI this month, settlements to post, large debits, statements with gaps; module "bankfeeds" (Accounting › Bank Feeds and UPI, needs Banking) for sale alone, bundled or in full ERP
- Switched off from the Console, its menus, routes and alerts go away; statement lines stay in Banking.

<a id="s-2"></a>

# 2 Compliance

## 2.1 Licences and renewals

<a id="s-lic-01"></a>

### US-LIC-01 · Licence register and ready Indian licence kinds — In progress (75%)

As the compliance officer, I want licence register and ready Indian licence kinds: 35 ready kinds (factory licence, CTE/CTO, hazardous and bio-medical waste, plastic EPR, EC, CGWA, FSSAI registration/state/central, fire NOC, occupancy, stability, trade, signboard, shops and establishment, CLRA, IEC, RCMC, BIS and CRS, drug retail/wholesale/manufacturing, legal metrology, boiler, PESO, lift, electrical, trade mark, ISO, Udyam) with authority, law, usual validity, lead days, documents and returns; own kinds; licences by site with number, authority, validity (blank = usual months), owner and back-up, capacity, conditions, portal; applied-for licences; import from Excel all-or-nothing.

Done when:

- 35 ready kinds (factory licence, CTE/CTO, hazardous and bio-medical waste, plastic EPR, EC, CGWA, FSSAI registration/state/central, fire NOC, occupancy, stability, trade, signboard, shops and establishment, CLRA, IEC, RCMC, BIS and CRS, drug retail/wholesale/manufacturing, legal metrology, boiler, PESO, lift, electrical, trade mark, ISO, Udyam) with authority, law, usual validity, lead days, documents and returns.
- Own kinds.
- Licences by site with number, authority, validity (blank = usual months), owner and back-up, capacity, conditions, portal.
- Applied-for licences.
- Import from Excel all-or-nothing.

<a id="s-lic-02"></a>

### US-LIC-02 · Expiry status, reminders, escalation, calendar and alerts — In progress (75%)

As the compliance officer, I want expiry status, reminders, escalation, calendar and alerts: status valid / renew now / expiring / expired / renewal applied / applied in time (deemed) / no expiry / pending / closed; e-mail reminders at chosen days and the lead days, escalation to back-up and a named person every 30 days after expiry, logged when no mail server; daily scheduler; renewals, expiries, returns and replies in the Compliance Calendar CAL1; alerts in the alert list.

Done when:

- Status valid / renew now / expiring / expired / renewal applied / applied in time (deemed) / no expiry / pending / closed.
- E-mail reminders at chosen days and the lead days, escalation to back-up and a named person every 30 days after expiry, logged when no mail server.
- Daily scheduler.
- Renewals, expiries, returns and replies in the Compliance Calendar CAL1.
- Alerts in the alert list.

<a id="s-lic-03"></a>

### US-LIC-03 · Document vault per licence and renewal — In progress (75%)

As the compliance officer, I want document vault per licence and renewal: licence copy, application, challan, certificate, inspection report and returns filed kept per licence, linked to a renewal or inspection; PDF, pictures, Word, Excel up to 5 MB; download; remove.

Done when:

- Licence copy, application, challan, certificate, inspection report and returns filed kept per licence, linked to a renewal or inspection.
- PDF, pictures, Word, Excel up to 5 MB.
- Download.
- Remove.

<a id="s-lic-04"></a>

### US-LIC-04 · Renewal workflow with history — In progress (75%)

As the compliance officer, I want renewal workflow with history: renewal, amendment or first application; one open per licence; documents checklist from the kind; applied date and acknowledgement number; inspection date; approval with new number and validity (default day after expiry for the usual months), old period kept in history; reject; cancel.

Done when:

- Renewal, amendment or first application.
- One open per licence.
- Documents checklist from the kind.
- Applied date and acknowledgement number.
- Inspection date.
- Approval with new number and validity (default day after expiry for the usual months), old period kept in history.
- Reject.
- Cancel.

<a id="s-lic-05"></a>

### US-LIC-05 · Fees and late fees to the books, prepaid spread — In progress (55%)

As the compliance officer, I want fees and late fees to the books, prepaid spread: fee and late fee posted once as a payment voucher from cash or bank (Licence and Registration Fees, Penalties and Compounding Fees); fee locked once posted (unless the voucher is cancelled); multi-year fee to Prepaid Licence Fees and moved to expense by journal up to a date by days of validity.

Done when:

- Fee and late fee posted once as a payment voucher from cash or bank (Licence and Registration Fees, Penalties and Compounding Fees).
- Fee locked once posted (unless the voucher is cancelled).
- Multi-year fee to Prepaid Licence Fees and moved to expense by journal up to a date by days of validity.

<a id="s-lic-06"></a>

### US-LIC-06 · Conditions and licence returns — In progress (75%)

As the compliance officer, I want conditions and licence returns: returns and conditions per licence (once, monthly, quarterly, half-yearly, yearly) with due rules; ready returns added with the licence (Form V, Form 4, D-1, factory annual and half-yearly, IEC update, EC compliance); mark done with date and reference, undo; shown in CAL1.

Done when:

- Returns and conditions per licence (once, monthly, quarterly, half-yearly, yearly) with due rules.
- Ready returns added with the licence (Form V, Form 4, D-1, factory annual and half-yearly, IEC update, EC compliance).
- Mark done with date and reference, undo.
- Shown in CAL1.

<a id="s-lic-07"></a>

### US-LIC-07 · Inspections, notices and penalties — In progress (75%)

As the compliance officer, I want inspections, notices and penalties: inspections, notices, directions, show-cause and closure orders with authority, reference, reply due (overdue flagged), action, replied/closed; penalty posted once to the books.

Done when:

- Inspections, notices, directions, show-cause and closure orders with authority, reference, reply due (overdue flagged), action, replied/closed.
- Penalty posted once to the books.

<a id="s-lic-08"></a>

### US-LIC-08 · Dashboard, fees report and module — In progress (55%)

As the compliance officer, I want dashboard, fees report and module: dashboard by status, 30/60/90-day expiries, needs attention, returns due, compliance score by site, by kind and authority, fees this year; fees, late fees and penalties report by licence and site; module 'licences' in the Compliance menu, sold alone, bundled or full ERP; app link and demo sign-in.

Done when:

- Dashboard by status, 30/60/90-day expiries, needs attention, returns due, compliance score by site, by kind and authority, fees this year.
- Fees, late fees and penalties report by licence and site.
- Module 'licences' in the Compliance menu, sold alone, bundled or full ERP.
- App link and demo sign-in.

## 2.2 Labour law compliance

<a id="s-lbr-01"></a>

### US-LBR-01 · Establishments, settings and applicability — In progress (75%)

As the compliance officer, I want establishments, settings and applicability: establishments. Each place of work (factory, shop, office, warehouse, site) with its state and minimum wage zone, Shops and Establishments registration and validity, OSH Code registration, factory licence and validity, LIN, and whether it is an industrial establishment. Made from branches in one click; people of a branch (and those with no branch, to the head office) are placed in it. Applicability. From headcount today, counting contract workers: Code on Wages (all), bonus (20+), PF (20+), ESI (10+), gratuity and maternity (10+), creche (50+), grievance committee (20+ workers), works committe.

Done when:

- **Establishments.** Each place of work (factory, shop, office, warehouse, site) with its state and minimum wage zone, Shops and Establishments registration and validity, OSH Code registration, factory licence and validity, LIN, and whether it is an industrial establishment. Made from branches in one click; people of a branch (and those with no branch, to the head office) are placed in it.
- **Applicability.** From headcount today, counting contract workers: Code on Wages (all), bonus (20+), PF (20+), ESI (10+), gratuity and maternity (10+), creche (50+), grievance committee (20+ workers), works committee (100+) and standing orders (300+) for industrial establishments, OSH registration (10+ or a factory), canteen (100+), safety committee (500+ in a factory), principal employer duties (any contract labour), contractor licence (a contractor with 50+), women on night shifts, OSH annual return.
- **Settings.** Bonus % (8.33 to 20), overtime cap a quarter (default 125, as states differ), maternity medical bonus (₹3,500), creche allowance (₹500 a month a child), and whether the creche, canteen and committees are in place.

<a id="s-lbr-02"></a>

### US-LBR-02 · Employee labour details — In progress (75%)

As the compliance officer, I want employee labour details: what the registers need beyond HR: establishment, category (worker, clerical employee, supervisor, manager), skill (unskilled to highly skilled, for minimum wages), father's or spouse's name, address, appointment letter date (or taken from appointment / offer letters in HR Letters), written night-shift consent for women (refused for men), surviving children (maternity weeks) and gratuity nominee.

Done when:

- What the registers need beyond HR: establishment, category (worker, clerical employee, supervisor, manager), skill (unskilled to highly skilled, for minimum wages), father's or spouse's name, address, appointment letter date (or taken from appointment / offer letters in HR Letters), written night-shift consent for women (refused for men), surviving children (maternity weeks) and gratuity nominee.

<a id="s-lbr-03"></a>

### US-LBR-03 · State minimum wages and the pay check — In progress (75%)

As the compliance officer, I want state minimum wages and the pay check: rates by state, zone and skill (basic + VDA a month) with the date each revision applies from, typed or pasted from Excel (all rows checked before any is saved). Numera does not ship rates: enter them from the state notification. Pay check for any month: each employee's full-month earnings on the posted payslip against the rate of their establishment's state and zone and their skill on the last day of the month: OK, below (with the shortfall), no rate, or no payslip.

Done when:

- Rates by state, zone and skill (basic + VDA a month) with the date each revision applies from, typed or pasted from Excel (all rows checked before any is saved). Numera does not ship rates: enter them from the state notification.
- Pay check for any month: each employee's full-month earnings on the posted payslip against the rate of their establishment's state and zone and their skill on the last day of the month: OK, below (with the shortfall), no rate, or no payslip.

<a id="s-lbr-04"></a>

### US-LBR-04 · Statutory registers from HR and payroll — In progress (55%)

As the compliance officer, I want statutory registers from HR and payroll: employees (Code on Wages Form I / OSH Form XIII); wages (Form IV / XV) with every earning head, days paid, loss of pay, overtime, gross, deductions, net and paid date; attendance register cum muster roll (Form IX / XIV) day by day; overtime with hours this quarter against the cap; advances, fines and deductions; leave with wages (one day per 20 days worked once 180 days are worked in the calendar year); bonus; gratuity; maternity; accidents; contract workers. Each register can be limited to one establishment, printed, or saved for Excel.

Done when:

- Employees (Code on Wages Form I / OSH Form XIII); wages (Form IV / XV) with every earning head, days paid, loss of pay, overtime, gross, deductions, net and paid date; attendance register cum muster roll (Form IX / XIV) day by day; overtime with hours this quarter against the cap; advances, fines and deductions; leave with wages (one day per 20 days worked once 180 days are worked in the calendar year); bonus; gratuity; maternity; accidents; contract workers.
- Each register can be limited to one establishment, printed, or saved for Excel.

<a id="s-lbr-05"></a>

### US-LBR-05 · Contract labour (principal employer duties) — In progress (75%)

As the compliance officer, I want contract labour (principal employer duties): contractors with PAN, nature of work, establishment, maximum workers, licence number and validity, PF and ESIC codes, contract dates. Contract workers register (father / spouse, gender, skill, UAN, ESIC, wage a month, dates). Each month: workers, man-days, wages due (suggested from the register), wages paid and date, PF and ESI challan numbers, amount paid by us. Flags: licence needed at 50 workers and missing, licence expired or ending within 90 days (renew 90 to 30 days before), more workers than the licence, wages unpaid after the 7th (the principal employer must pay and recover), wages pai.

Done when:

- Contractors with PAN, nature of work, establishment, maximum workers, licence number and validity, PF and ESIC codes, contract dates. Contract workers register (father / spouse, gender, skill, UAN, ESIC, wage a month, dates).
- Each month: workers, man-days, wages due (suggested from the register), wages paid and date, PF and ESI challan numbers, amount paid by us. Flags: licence needed at 50 workers and missing, licence expired or ending within 90 days (renew 90 to 30 days before), more workers than the licence, wages unpaid after the 7th (the principal employer must pay and recover), wages paid late, PF or ESI challan not seen after the 15th.

<a id="s-lbr-06"></a>

### US-LBR-06 · Bonus — In progress (75%)

As the compliance officer, I want bonus: worked out for a financial year from posted payroll: months with full wages (basic + DA with the 50% rule) up to ₹21,000 count; wages counted up to ₹7,000 or the minimum wage, whichever is higher, for the share of the month paid; eligible after 30 days. 8.33% to 20%. Saved once a year; approve, mark paid (due 30 November, 8 months after the year end) or cancel.

Done when:

- Worked out for a financial year from posted payroll: months with full wages (basic + DA with the 50% rule) up to ₹21,000 count; wages counted up to ₹7,000 or the minimum wage, whichever is higher, for the share of the month paid; eligible after 30 days. 8.33% to 20%. Saved once a year; approve, mark paid (due 30 November, 8 months after the year end) or cancel.

<a id="s-lbr-07"></a>

### US-LBR-07 · Gratuity register and liability — In progress (55%)

As the compliance officer, I want gratuity register and liability: for everyone in service: years (more than 6 months counts as a year), last wages, gratuity today (15/26 × wages × years, up to ₹20 lakh), eligible after 5 years or 1 year on a fixed term, nominee. Total liability. Exits with gratuity in full and final, with the 30-day pay-by date and late flag.

Done when:

- For everyone in service: years (more than 6 months counts as a year), last wages, gratuity today (15/26 × wages × years, up to ₹20 lakh), eligible after 5 years or 1 year on a fixed term, nominee. Total liability. Exits with gratuity in full and final, with the 30-day pay-by date and late flag.

<a id="s-lbr-08"></a>

### US-LBR-08 · Maternity benefit — In progress (75%)

As the compliance officer, I want maternity benefit: cases for delivery (26 weeks, 12 from the third child, up to 8 weeks before), adoption of a child under 3 months and commissioning mother (12 weeks), miscarriage (6 weeks), tubectomy (2 weeks). Days worked in the 12 months before (80 needed) and the average daily wage of the last three months come from payroll; benefit for the leave days; medical bonus for delivery and miscarriage. Mark paid, close or cancel.

Done when:

- Cases for delivery (26 weeks, 12 from the third child, up to 8 weeks before), adoption of a child under 3 months and commissioning mother (12 weeks), miscarriage (6 weeks), tubectomy (2 weeks). Days worked in the 12 months before (80 needed) and the average daily wage of the last three months come from payroll; benefit for the leave days; medical bonus for delivery and miscarriage. Mark paid, close or cancel.

<a id="s-lbr-09"></a>

### US-LBR-09 · Accidents, inspections and labour returns — In progress (75%)

As the compliance officer, I want accidents, inspections and labour returns: accident and dangerous occurrence register (who, when, where, what, days lost, reported to the authority). Inspections, notices, show cause notices, claims and prosecutions with reply due, reply date, penalty and status. Dues: wages by the 7th, PF and ESI by the 15th (only for months whose payroll deducted them), each contractor's wages by the 7th, OSH annual return (Form XVII) by the end of February, bonus by 30 November, S&E, factory licence and contractor licence renewals, replies to notices. Items known from the books mark themselves done; others are marked with the date and acknowledgemen.

Done when:

- Accident and dangerous occurrence register (who, when, where, what, days lost, reported to the authority). Inspections, notices, show cause notices, claims and prosecutions with reply due, reply date, penalty and status.
- Dues: wages by the 7th, PF and ESI by the 15th (only for months whose payroll deducted them), each contractor's wages by the 7th, OSH annual return (Form XVII) by the end of February, bonus by 30 November, S&E, factory licence and contractor licence renewals, replies to notices. Items known from the books mark themselves done; others are marked with the date and acknowledgement.

<a id="s-lbr-10"></a>

### US-LBR-10 · Labour code checks and dashboard — In progress (55%)

As the compliance officer, I want labour code checks and dashboard: checks: pay below minimum wage; no rate for an employee; basic + DA below 50% of pay (amount added back to wages); wages not paid by the 7th (last 6 months); full and final not paid within 2 working days; overtime above the quarterly cap; weeks over 48 hours; women on night shifts without consent; appointment letters missing; labour details missing; duties that apply but are not in place; registrations missing or expired; contractor issues; bonus not paid by the due date; gratuity not paid within 30 days; replies to notices overdue. Score out of 100 weighted by level (high 3, medium 2, low 1).

Done when:

- Checks: pay below minimum wage; no rate for an employee; basic + DA below 50% of pay (amount added back to wages); wages not paid by the 7th (last 6 months); full and final not paid within 2 working days; overtime above the quarterly cap; weeks over 48 hours; women on night shifts without consent; appointment letters missing; labour details missing; duties that apply but are not in place; registrations missing or expired; contractor issues; bonus not paid by the due date; gratuity not paid within 30 days; replies to notices overdue.
- Score out of 100 weighted by level (high 3, medium 2, low 1). Dashboard: score, open issues, overdue and due soon, people, contract workers, establishments, maternity cases, accidents, notices, duties that apply.

<a id="s-3"></a>

# 3 Finance

## 3.1 Treasury

<a id="s-try-01"></a>

### US-TRY-01 · Loans and credit limits — In progress (75%)

As the finance manager, I want loans and credit limits: term loans, cash credit and overdraft limits with sanction terms, interest, repayment schedule and covenants.

Done when:

- A borrowing is a term loan, cash credit, overdraft, working capital demand loan, vehicle loan or other. It has the lender, loan account number, sanctioned amount or limit, rate (fixed or floating), sanction date, security, renewal date and covenants.
- Its ledger is chosen or made: term loans under Secured Loans, cash credit and overdraft under Bank OD A/c, other borrowings under Unsecured Loans. One active borrowing per ledger.
- Term loans: tenure, moratorium (interest only) and repayment by EMI, equal principal plus interest, or bullet. The schedule is worked out monthly from the start date; the last instalment clears the balance.
- Disbursement: receipt voucher Dr bank / Cr loan, refused above the sanction.
- Instalment: payment voucher Dr loan (principal), Dr Interest on Borrowings (interest), Cr bank. Principal and interest default to the schedule row for that month; either can be typed. Principal above the outstanding is refused.
- Cash credit and overdraft: interest for a month = sum of daily debit balances x rate / 365, booked as a journal on the month end (Dr Interest on Borrowings / Cr the CC account). A month is booked once; that entry is left out when it is worked out again.
- List: outstanding from the books, unused limit, next instalment, interest this financial year, renewal due.
- Covenants: current ratio, quick ratio, debt-equity and interest coverage, "at least" or "at most", checked against Ratio Analysis (RA01) on the date: met, breached or no data.
- Summary: total borrowed, unused limits, LCs and guarantees open, investments, and what falls due in 30 days (EMIs, renewals within 60 days, LC/BG expiry, deposit maturity).

<a id="s-try-02"></a>

### US-TRY-02 · Drawing power and stock statement — In progress (75%)

As the finance manager, I want drawing power and stock statement: monthly stock and debtors statement for the bank and the drawing power it gives.

Done when:

- For a cash credit, overdraft or working capital limit, on any date:
- Margins and debtor age limit come from the borrowing (defaults 25% stock, 40% debtors, 90 days).
- A statement is saved for a date (draft, can be saved again) and marked submitted to the bank; a submitted one cannot change. Export to Excel.

<a id="s-try-03"></a>

### US-TRY-03 · Letters of credit and bank guarantees — In progress (75%)

As the finance manager, I want letters of credit and bank guarantees: lCs and BGs with margin money, expiry, charges and claims.

Done when:

- Kind (LC or bank guarantee), bank, number (unique per kind), beneficiary, party in the books, purpose, amount and currency, issue date, expiry, claim period end, margin % and bank commission.
- On issue: payment voucher Dr Margin Money with Banks (Deposits, asset), Dr Bank Charges, Cr bank.
- Closing: expired, utilised (LC paid) or returned: receipt voucher Dr bank / Cr Margin Money (the margin comes back).
- Invoked: journal Dr Guarantees Invoked (expense) for the amount paid, Cr Margin Money up to the margin, Cr bank for the rest; any margin left over goes back to the bank.
- The list shows days left and flags those expiring within 30 days; they also show on the treasury summary.

<a id="s-try-04"></a>

### US-TRY-04 · Deposits and investments — In progress (75%)

As the finance manager, I want deposits and investments: fixed deposits, mutual funds and other investments with interest accrual and maturity alerts.

Done when:

- Kinds: fixed deposit, mutual fund, bond, shares, other. Each gets its own ledger (FDs under Deposits (Asset), the rest under Investments). Paid from a bank (payment voucher) or already in the books.
- Deposits: rate, maturity, interest added (cumulative, compounded monthly, quarterly, half-yearly or yearly, or simple) or paid out (monthly, quarterly, yearly: simple interest). Value today and at maturity are shown.
- Accrue interest up to a date (month or year end): journal Dr Interest Accrued on Deposits / Cr Interest on Deposits for the interest since the last accrual; once per period.
- Unit-based investments: units and NAV; value = units x NAV; NAV can be updated.
- Maturity, break or sale: receipt voucher Dr bank (received), Dr TDS Receivable (TDS cut), Cr the investment ledger (its book balance), Cr Interest Accrued (all accrued), and the rest to Interest on Deposits (deposits) or Profit / Loss on Sale of Investments.
- Lien marked against a loan or guarantee is noted.

## 3.2 Costing and MIS

<a id="s-cst-01"></a>

### US-CST-01 · Standard costing and variances — In progress (75%)

As the finance manager, I want standard costing and variances: standard cost per product; material, labour and overhead variances against actual.

Done when:

- Standard cost per product from a date: materials for one unit (item, quantity, standard rate), labour a unit, overhead a unit. A later date's standard takes over from then.
- Materials can be taken from the product's bill of materials: input quantity / output quantity x (1 + wastage %), at the BOM line rate, else the item purchase rate, else stock value on the date. A product cannot be its own material. A nil standard is refused.
- Every posted production or conversion stock journal in the period whose product has a standard is compared with the standard for the quantity produced:
- Summary by product with actual and standard cost a unit; products produced without a standard are listed.

<a id="s-cst-02"></a>

### US-CST-02 · Plant and product profitability — In progress (75%)

As the finance manager, I want plant and product profitability: profit by plant, product, customer and channel after allocations.

Done when:

- For a period, by product, customer, plant (branch on the invoice, else Head office) or channel (the customer's account group).
- Revenue = taxable value of posted sales invoices less credit notes (memo/optional entries left out).
- Cost of goods = base quantity x the item's cost on the sale date (its valuation method; purchase rate where there is no stock history). Services carry nil cost.
- Gross = revenue - cost of goods. Direct expenses (group Direct Expenses and its sub-groups) and indirect expenses (Indirect Expenses) booked in the period are spread by share of revenue, rounding left on the largest row; or not spread (gross only).
- Net and net % for each row; totals.

<a id="s-cst-03"></a>

### US-CST-03 · Board MIS pack — In progress (75%)

As the finance manager, I want board MIS pack: monthly management pack: results against budget, cash, working capital, KPIs and commentary.

Done when:

- For a month: revenue, other income, gross profit and profit before tax for the month and year to date, with the same period last year where the books cover it (from the Profit and Loss report).
- Against budget: the active budget of the year (or the one chosen): income, expenses and profit for the month and year to date, and heads over or short.
- Position at month end from the Balance Sheet: cash and bank, receivables, inventories, payables, working capital, borrowings, net worth. Key ratios year to date from Ratio Analysis: margins, current ratio, debt-equity, debtor, creditor and inventory days.
- Six-month trend of revenue and profit (within the year) and top five customers of the month.
- Management commentary: typed, or drafted by AI from the figures only (to be checked and edited).
- Save Pack keeps the figures as they were (Refresh Figures rebuilds them); Make Final needs a commentary and freezes the pack: a final pack cannot be changed. Print on A4.

## 3.3 Internal audit

<a id="s-ia-01"></a>

### US-IA-01 · Risks and controls (IFC) — In progress (75%)

As the internal auditor, I want risks and controls (IFC): risk and control matrix with owners, tests and results for internal financial controls.

Done when:

- Risk and control matrix for internal financial controls. On first open each company gets a starting library of 17 controls across Record to report, Procure to pay, Order to cash, Inventory, Treasury, Payroll, Fixed assets and Statutory compliance.
- Each control: code, process, risk, control, preventive or detective, manual / automated / IT dependent, how often, owner, key control flag, how to test, in use.
- Checks Numera runs on the books for some controls: books locked within 45 days; changes to posted entries logged; purchase orders approved by their maker (90 days); supplier bill number booked twice; physical stock count within 100 days; negative stock allowed in Settings.
- Record a test: period, date, tester, sample size, exceptions, result (effective, deficient, significant deficiency, material weakness). Exceptions cannot exceed the sample; effective with exceptions needs a note; any other result needs the remediation agreed.
- State of each control: last test result if tested, else the check on the books (passes or flags), else Not tested. Summary per process: controls working out of total.
- Only owner, accountant and CA reviewer can change controls or record tests.

<a id="s-ia-02"></a>

### US-IA-02 · CARO 2020 checklist — In progress (75%)

As the internal auditor, I want cARO 2020 checklist: clause-by-clause CARO reporting checklist with evidence from the books.

Done when:

- All 21 clauses of paragraph 3 of CARO 2020, 3(i) to 3(xxi), per financial year, with what the auditor reports on.
- Evidence from the books: 3(i) fixed asset register and depreciation run up to; 3(ii) physical stock counts in the year, working capital limits (above or not above ₹5 crore) and drawing power statements submitted; 3(iii) loans and advances outstanding; 3(vi) production entries (cost records question); 3(vii) duties and taxes payable, and how much was already payable six months earlier; 3(ix) borrowings outstanding against schedule (from Treasury); 3(xiv) control tests and audit queries in the year; 3(xvii) cash loss = profit before tax plus depreciation, with previous year.
- Each clause is marked Open, Nothing to report, To report (qualified) or Not applicable. To report and Not applicable need a remark. Who marked it and when is kept.
- Export to CSV and print.

<a id="s-ia-03"></a>

### US-IA-03 · Duties check and audit queries — In progress (75%)

As the internal auditor, I want duties check and audit queries: segregation-of-duties conflicts by user role; audit queries raised, answered and closed.

Done when:

- Duties check: each active user of the company, their role and the conflicting powers the role gives (add a supplier and pay it; raise a purchase order and approve it; post journals and move the period lock; run payroll and pay it).
- What happened in a period (default last 90 days): purchase orders approved by their maker; payments to a party the same user created; users changing their own entries after saving (from the Edit Log).
- Audit queries: AQ/0001 onwards; area, about (entry, bill or party), query, priority, with whom, reply-by date. Accounts answers; the auditor closes it, or sends it back with a further question (added to the query). An unanswered query can be closed only with a note. Past reply date is counted as overdue.
- Raising, closing and sending back: owner, accountant, CA reviewer. Answering: anyone who can edit accounts.

## 3.4 Company secretarial

<a id="s-cs-01"></a>

### US-CS-01 · Meetings and minutes — In progress (75%)

As the company secretary, I want meetings and minutes: board, committee and general meetings: notices, attendance, resolutions and minutes.

Done when:

- Directors and key managerial personnel: name, role (director, MD, WTD, independent, nominee, CS, CFO, CEO, manager), DIN (8 digits, needed for directors, one DIN once among current directors), PAN, appointment and cessation dates, last DIR-3 KYC year.
- Meetings: board, audit / NRC / CSR / stakeholders committees, AGM and EGM. Numbered BM/2026-27/1, CM/…, AGM/…, EGM/…. Date, time, venue, mode (in person, video, hybrid), notice date, shorter notice agreed, agenda items (board, ordinary, special resolution, for noting; whether MGT-14 is to be filed; whether the item appoints the auditor).
- Mark held: attendance of directors in office on the day (board and committees) or members present (general meetings), chairperson, result of each item (passed, deferred, withdrawn, not passed). Refused when the quorum is not present or the date is still ahead.
- Minutes: draft saved, then signed with a date. Signed minutes cannot change. Signed more than 30 days after the meeting is flagged.
- Cancel a planned meeting with a reason.
- Year checks: board meetings held, gaps over 120 days, days since the last meeting, AGM held by 30 September, and every meeting's flags.

<a id="s-cs-02"></a>

### US-CS-02 · Statutory registers and MCA filings — In progress (75%)

As the company secretary, I want statutory registers and MCA filings: registers of members, directors, charges and contracts; AOC-4, MGT-7, DIR-3 KYC due dates.

Done when:

- Members (MGT-1): folio, member, class, shares, nominal value, PAN, address; transfer date ends an entry. Totals: members and shares.
- Charges (CHG-7): charge holder, kind, MCA charge ID, assets, amount; satisfaction date ends it. Totals: charges open and amount secured.
- Contracts with related parties (MBP-4): party, relation, nature, value, board approval date, arm's length.
- Loans, guarantees, security and investments (MBP-2): party, kind, amount, rate, purpose, resolution.

## 3.5 Documents

<a id="s-doc-01"></a>

### US-DOC-01 · Document vault with expiry — In progress (75%)

As the finance manager, I want document vault with expiry: contracts, licences and certificates stored with expiry reminders.

Done when:

- Store contracts, agreements, licences, certificates, registrations, insurance policies, company policies and statutory records, numbered DOC/0001.
- Each has title, category, party or issuer, reference no., issue and expiry dates, days before expiry to remind (default 30), renewal owner, tags, note, and a confidential flag.
- Files: PDF, JPG, PNG, WEBP, Word (.docx) or Excel (.xlsx), up to 10 MB, type checked from the file's own bytes. Every version is kept with who uploaded it, when, and its SHA-256 fingerprint. Uploading the same file again is refused.
- New version (renewal) can bring new issue and expiry dates. Any approval still running on the old file is stopped.
- State: Expired, Renew Soon (inside the reminder window), Valid, No expiry, Archived. Search by title, party, reference or tag; filter by category and state; export.
- Alerts show documents expired and to renew soon.
- Archive with a reason (not while an approval is running); restore.
- Confidential documents are seen only by owners, accountants and the person who added them. Viewers, employees, guards and CA reviewers cannot add or change documents.

<a id="s-doc-02"></a>

### US-DOC-02 · Document approvals — In progress (75%)

As the finance manager, I want document approvals: approval workflow and sign-off on documents.

Done when:

- Send a document's current version for approval to named users of the company, in order, with a purpose. Numbered DA/0001.
- One approval at a time per document. The sender cannot be on the route; a person can be on it once. Confidential documents go only to owners and accountants.
- Each approver, in turn, approves or rejects (a reason is needed to reject), with a note. The time of each decision is recorded. Only the person whose turn it is can decide.
- The approval records the file's SHA-256 fingerprint: it is proof of exactly what was approved. A new version stops the approval (Superseded) and needs a fresh one.
- The sender, an owner or an accountant can recall a running approval.
- Waiting for me / all approvals; the count waiting for the user shows on Alerts.

## 3.6 Capex projects

<a id="s-cpx-01"></a>

### US-CPX-01 · Capex projects — In progress (75%)

As the finance manager, I want capex projects: budget against spend for new projects, capital work in progress and capitalisation to assets.

Done when:

- A project (CPX/0001) has a name, purpose, approved budget, optional budget by head (heads must add up to the budget), start and target dates, and the board approval reference.
- Each project gets its own ledger "CWIP: <project>" in a Capital Work-in-Progress group under Fixed Assets. The balance sheet shows it as its own Schedule III line, Capital work-in-progress, under non-current assets.
- Spend = every posted entry booked to that ledger (contractor bills, machine purchases, payments, journals). Each spend line can be tagged to a head; budget, spent and left are shown by head and in total, with over-budget and past-target-date flags.
- Capitalise when ready for use: assets by class, cost, put-to-use date and location. One journal moves the cost from CWIP to the asset class ledgers, and the assets are added to the fixed asset register on that journal, so depreciation runs from the put-to-use date. Partial capitalisation is allowed; more than the CWIP balance is refused. When CWIP reaches nil the project shows Capitalised.
- Close with a note once nothing is left in CWIP (a project with no spend closes as Cancelled).

## 3.7 TReDS

<a id="s-trd-01"></a>

### US-TRD-01 · Platforms and parties — In progress (75%)

As the finance manager, I want platforms and parties: tReDS registrations on RXIL, M1xchange, Invoicemart, C2treds and DTX as seller, buyer or both, with registration number, designated bank, charges per unit (% with a minimum), annual fee and renewal; customers and suppliers on each platform with their code, limit and longest credit days.

Done when:

- TReDS registrations on RXIL, M1xchange, Invoicemart, C2treds and DTX as seller, buyer or both, with registration number, designated bank, charges per unit (% with a minimum), annual fee and renewal; customers and suppliers on each platform with their code, limit and longest credit days
- A registration per platform: seller (MSME), buyer or both; a customer can only be added on a platform where the company sells, a supplier where it buys.
- Charges per unit as a % of the amount with a minimum, plus GST (18% unless changed); annual fee and renewal date go to the Compliance Calendar.
- Each party: code on the platform, limit (live units cannot go over it) and longest credit days (a unit's due date cannot be later).
- Ledgers for discount, charges, GST on charges and TReDS dues can be chosen; left blank Numera makes its own.

<a id="s-trd-02"></a>

### US-TRD-02 · Factoring units from open invoices — In progress (75%)

As the finance manager, I want factoring units from open invoices: factoring units made from a customer's open bill-wise invoices (whole or part), checked against open amounts, other live units, the party's limit and longest days; numbered FU/0001; draft, uploaded with the platform's unit id, accepted, rejected with a reason, expired or cancelled; drafts can be deleted.

Done when:

- Factoring units made from a customer's open bill-wise invoices (whole or part), checked against open amounts, other live units, the party's limit and longest days; numbered FU/0001; draft, uploaded with the platform's unit id, accepted, rejected with a reason, expired or cancelled; drafts can be deleted
- Only open bills of the customer that are not already in a draft, uploaded or accepted unit can be chosen; part of a bill can go in.
- The due date is the latest due date of the bills unless given, and cannot be more than the party's longest days after the invoice.
- Moves allowed: draft to uploaded (the platform's unit id is needed) or cancelled; uploaded to accepted, rejected (reason needed) or cancelled; accepted to financed, expired or cancelled; financed to settled.
- Rejecting, expiring or cancelling lapses open bids.

<a id="s-trd-03"></a>

### US-TRD-03 · Financier bids and the best one — In progress (75%)

As the finance manager, I want financier bids and the best one: bids on accepted units with financier, rate, fee and validity; each bid's discount (actual days / 365) and cost; the cheapest live bid with net money after platform charges and GST, effective rate a year, and the saving or extra cost against drawing the cash credit for the same days.

Done when:

- Bids on accepted units with financier, rate, fee and validity; each bid's discount (actual days / 365) and cost; the cheapest live bid with net money after platform charges and GST, effective rate a year, and the saving or extra cost against drawing the cash credit for the same days
- Discount = amount × rate × days to due ÷ 365; cost = discount + financier fee.
- Bids past their validity or withdrawn are left out; the lowest cost wins (lower rate on a tie).
- Net = amount − cost − platform charges − GST on charges; effective rate = cost ÷ net × 365 ÷ days.
- Against cash credit: interest at the Treasury cash credit / overdraft rate for the same amount and days, less the TReDS cost.

<a id="s-trd-04"></a>

### US-TRD-04 · Financing posted without recourse — In progress (55%)

As the finance manager, I want financing posted without recourse: accepting a bid posts one journal: designated bank Dr net, Discount on TReDS Dr, TReDS Platform Charges Dr, GST on charges Dr, customer Cr against each invoice in the unit; other bids lapse; the buyer's payment to the financier on the due date marks the unit settled with nothing more to post.

Done when:

- Accepting a bid posts one journal: designated bank Dr net, Discount on TReDS Dr, TReDS Platform Charges Dr, GST on charges Dr, customer Cr against each invoice in the unit; other bids lapse; the buyer's payment to the financier on the due date marks the unit settled with nothing more to post
- TReDS is without recourse to the MSME seller, so the customer's invoices are closed when the financier pays; there is no contingent liability.
- Discount is a finance cost; GST on platform charges goes to a separate ledger to check for input credit.
- Only an accepted unit can be financed, not after its due date.

<a id="s-trd-05"></a>

### US-TRD-05 · Supplier units: accept and pay — In progress (35%)

As the finance manager, I want supplier units: accept and pay: units our suppliers raised on us (FB/0001) from their open bills; acceptance tracked against the MSME 45-day limit; when financed, the supplier's bills move to TReDS Dues Payable by journal; on the due date a payment from the designated bank clears the dues with any platform charges and GST, late days shown.

Done when:

- Units our suppliers raised on us (FB/0001) from their open bills; acceptance tracked against the MSME 45-day limit; when financed, the supplier's bills move to TReDS Dues Payable by journal; on the due date a payment from the designated bank clears the dues with any platform charges and GST, late days shown
- A micro or small supplier must be paid within 45 days of acceptance of goods (MSMED Act section 15; income-tax 43B(h)); days left or days past are shown until we accept.
- Financed: journal supplier Dr against each bill, TReDS Dues Payable Cr.
- Paid: payment TReDS Dues Payable Dr (and charges, GST) from the designated bank; a missed TReDS due is reported as a default, so it is flagged.

<a id="s-trd-06"></a>

### US-TRD-06 · Dues, calendar and alerts — In progress (55%)

As the finance manager, I want dues, calendar and alerts: buyer dues to the platforms, MSME units to accept by day 45 and registration renewals in the Compliance Calendar; alerts for dues overdue or within 3 days, MSME units past 45 days, units waiting for acceptance, and a company over the buyer-mandate turnover not registered as a buyer.

Done when:

- Buyer dues to the platforms, MSME units to accept by day 45 and registration renewals in the Compliance Calendar; alerts for dues overdue or within 3 days, MSME units past 45 days, units waiting for acceptance, and a company over the buyer-mandate turnover not registered as a buyer
- Calendar items: Pay TReDS (due date, done when paid), Accept supplier unit (invoice + 45 days), Renew registration.
- Buyer mandate: last financial year's sales above the limit (₹250 crore by default, can be changed) and no active buyer registration.

<a id="s-trd-07"></a>

### US-TRD-07 · TReDS dashboard and invoices worth discounting — In progress (55%)

As the finance manager, I want tReDS dashboard and invoices worth discounting: money awaiting acceptance and open for bids, discounted this year, cost, effective rate and saving against the cash credit; dues to platforms and supplier units waiting; open invoices of customers on TReDS with 15 days or more to run, with estimated cost and the cash credit comparison.

Done when:

- Money awaiting acceptance and open for bids, discounted this year, cost, effective rate and saving against the cash credit; dues to platforms and supplier units waiting; open invoices of customers on TReDS with 15 days or more to run, with estimated cost and the cash credit comparison
- Suggestions: invoices of customers registered on an active platform, not already in a unit, 15 days or more to due, largest amount × days first.
- Estimated at the company's average TReDS rate this year (9% until a unit is financed) plus platform charges and GST.

## 3.8 Loans and subsidies

<a id="s-lns-01"></a>

### US-LNS-01 · Subsidy and incentive claims — In progress (75%)

As the finance manager, I want subsidy and incentive claims: register of government subsidies and incentives (capital investment subsidy, interest subvention, SGST reimbursement, power tariff and electricity duty, stamp duty refund, PMEGP margin money, PLI, export interest equalisation, training) by scheme and authority, from eligible to applied, query, sanctioned, received, rejected, lapsed or clawed back, with the scheme limit and days waiting.

Done when:

- Register of government subsidies and incentives (capital investment subsidy, interest subvention, SGST reimbursement, power tariff and electricity duty, stamp duty refund, PMEGP margin money, PLI, export interest equalisation, training) by scheme and authority, from eligible to applied, query, sanctioned, received, rejected, lapsed or clawed back, with the scheme limit and days waiting
- Moves: eligible to applied (amount claimed needed) or lapsed; applied to query, sanctioned or rejected; query back to applied, or sanctioned, rejected, lapsed; sanctioned to received or clawed back.
- The sanctioned amount cannot be above the scheme limit; rejecting or lapsing needs a reason.
- Once anything is posted only the paperwork (authority, reference, lock-in, life, note) can change.

<a id="s-lns-02"></a>

### US-LNS-02 · Subsidy accounting — In progress (75%)

As the finance manager, I want subsidy accounting: sanction posts Government Subsidy Receivable against other income, deferred government grants, the asset's cost or the expense it pays for; money received by receipt; a deferred capital grant released to income straight-line over the asset life; clawbacks paid back from the bank against deferred grants or a refund expense.

Done when:

- Sanction posts Government Subsidy Receivable against other income, deferred government grants, the asset's cost or the expense it pays for; money received by receipt; a deferred capital grant released to income straight-line over the asset life; clawbacks paid back from the bank against deferred grants or a refund expense
- Treatments (Ind AS 20 / AS 12): other income on sanction; deferred income released over the asset life; reduce the asset cost; reduce the expense (interest subvention credits Interest on Borrowings).
- Receipts can come in parts; the claim is Received when the sanctioned amount is in.
- Release due = sanctioned ÷ life years × years since sanction, less what is already released.
- Clawback: the unreleased part comes out of deferred grants, the rest goes to Subsidy Refunded.

<a id="s-lns-03"></a>

### US-LNS-03 · Interest subvention from the loan — In progress (55%)

As the finance manager, I want interest subvention from the loan: interest subvention worked out from the linked Treasury loan's daily outstanding for the claim period at the subvention rate (never above the loan's own rate), capped at the scheme limit, with the loan interest for comparison.

Done when:

- Interest subvention worked out from the linked Treasury loan's daily outstanding for the claim period at the subvention rate (never above the loan's own rate), capped at the scheme limit, with the loan interest for comparison
- Subvention = sum of each day's outstanding × rate ÷ 36,500; rate = the lower of the subvention rate and the loan rate.
- A claim period of up to 5 years at a time; a claim to make shows in the calendar 30 days after the period ends.

<a id="s-lns-04"></a>

### US-LNS-04 · PMEGP margin money — In progress (55%)

As the finance manager, I want pMEGP margin money: pMEGP margin money received into a 3-year TDR held by the bank (PMEGP Margin Money TDR against deferred grants), lock-in counted from the loan's first disbursement, set off against the loan after the lock-in, refused before it; clawback if the unit closes.

Done when:

- PMEGP margin money received into a 3-year TDR held by the bank (PMEGP Margin Money TDR against deferred grants), lock-in counted from the loan's first disbursement, set off against the loan after the lock-in, refused before it; clawback if the unit closes
- The bank keeps margin money as a TDR for 3 years with no interest either way on that part of the loan.
- After the lock-in: loan Dr, PMEGP Margin Money TDR Cr; the deferred grant is released over the asset life like other capital grants.

<a id="s-lns-05"></a>

### US-LNS-05 · Credit guarantees and fees — In progress (75%)

As the finance manager, I want credit guarantees and fees: credit guarantees on Treasury loans (CGTMSE, CGFMU, CGSSI, CGSSD, ECLGS, other NCGTC) with cover and amount; the CGTMSE annual fee rate filled from its slabs up to ₹1 crore; fee years due from the start date; fee on the outstanding at the year's start (the guaranteed amount in year one) with GST, paid from the loan or a bank account.

Done when:

- Credit guarantees on Treasury loans (CGTMSE, CGFMU, CGSSI, CGSSD, ECLGS, other NCGTC) with cover and amount; the CGTMSE annual fee rate filled from its slabs up to ₹1 crore; fee years due from the start date; fee on the outstanding at the year's start (the guaranteed amount in year one) with GST, paid from the loan or a bank account
- CGTMSE slabs used (guarantees from 1 April 2025): up to ₹10 lakh 0.37%, to ₹50 lakh 0.55%, to ₹1 crore 0.60%; above that the bank's rate is typed.
- Every unpaid year is listed; fees post to Credit Guarantee Fee and GST on Guarantee Fee (ITC to check).
- An unpaid fee ends the guarantee, so a fee due in 15 days raises an alert.

<a id="s-lns-06"></a>

### US-LNS-06 · Loan applications — In progress (75%)

As the finance manager, I want loan applications: loan applications to banks and NBFCs with product and scheme (Mudra with its Shishu, Kishore, Tarun, Tarun Plus category, Stand-Up India, PMEGP, CGTMSE, PM SVANidhi, state), scheme limits checked, a document checklist, submitted, query, sanctioned with rate and tenure, rejected or withdrawn with a reason, and a sanctioned loan booked into Treasury.

Done when:

- Loan applications to banks and NBFCs with product and scheme (Mudra with its Shishu, Kishore, Tarun, Tarun Plus category, Stand-Up India, PMEGP, CGTMSE, PM SVANidhi, state), scheme limits checked, a document checklist, submitted, query, sanctioned with rate and tenure, rejected or withdrawn with a reason, and a sanctioned loan booked into Treasury
- Limits: Mudra up to ₹20 lakh; Stand-Up India ₹10 lakh to ₹1 crore; PMEGP up to ₹50 lakh.
- Submitting with documents still open needs a deliberate 'documents to follow'.
- Booking makes the Treasury borrowing with its own ledger and repayment schedule.

<a id="s-lns-07"></a>

### US-LNS-07 · Conditions, calendar, alerts, dashboard — In progress (75%)

As the finance manager, I want conditions, calendar, alerts, dashboard: conditions on sanctions (one-off or repeating every quarter, half year or year) moved to their next date when done; conditions, lock-in ends, subvention claims and guarantee fees in the Compliance Calendar; alerts for overdue conditions, fees due, PMEGP ready to set off, queries, claims waiting over 90 days, grants to release and eligible claims not applied; dashboard of claims, money to come, received this year, lock-ins, guarantees and applications.

Done when:

- Conditions on sanctions (one-off or repeating every quarter, half year or year) moved to their next date when done; conditions, lock-in ends, subvention claims and guarantee fees in the Compliance Calendar; alerts for overdue conditions, fees due, PMEGP ready to set off, queries, claims waiting over 90 days, grants to release and eligible claims not applied; dashboard of claims, money to come, received this year, lock-ins, guarantees and applications
- A missed utilisation or CA certificate can hold back or claw back a subsidy, so overdue conditions are warnings.
- The module needs Treasury, where the loans live.

<a id="s-4"></a>

# 4 Sales

## 4.1 Sales and billing

<a id="s-sal-01"></a>

### US-SAL-01 · Quotations and sales orders — In progress (75%)

As the sales manager, I want quotations and sales orders: quote, convert to order, track pending orders.

Done when:

- Numbered QT/26-27/0001 per financial year. Has a "valid until" date (not before the quotation date).
- Rates, discount and GST worked out exactly as on the invoice (place of supply decides CGST+SGST or IGST). Nothing is posted to the books and no stock moves.

<a id="s-sal-02"></a>

### US-SAL-02 · Delivery challans — In progress (75%)

As the sales manager, I want delivery challans: challans for goods sent, converted to invoice later.

Done when:

- DC01, numbered DC/26-27/0001. Made from a sales order (lines pulled with pending quantity) or on its own.
- Stock goes out on the challan date from the chosen godown. Nothing is posted to the books until the challan is invoiced; the challan is printed as "not a tax invoice".
- Invoicing the challan (SI01 pulls its pending lines) posts sales and GST but does not move stock a second time.
- A challan cannot deliver more than is pending on the order line; a challan or order of another customer cannot be pulled.
- Cancelling a challan (only if not yet invoiced) gives the stock back.
- Goods on challans not yet invoiced count towards the customer's credit limit.

<a id="s-sal-03"></a>

### US-SAL-03 · GST invoice, bill of supply, export invoice — In progress (75%)

As the sales manager, I want gST invoice, bill of supply, export invoice: all GST invoice formats with HSN, place of supply and tax split.

Done when:

- Place of supply: the customer's state by default, can be changed. Same state as our GSTIN: CGST + SGST (half each); other state: IGST.
- Each line: quantity x rate less discount % = taxable value; GST rate is the item's rate in force on the invoice date (rate history, see INV-01). Cess if the item has it.
- Total is rounded to the nearest rupee; the difference goes to Round Off.
- Composition dealer: bill of supply, no tax. Export / SEZ customer: export invoice, with IGST or under LUT without tax.
- Posting: customer Dr total (a new bill with due date = date + credit days), Sales Cr taxable, Output CGST/SGST/IGST/Cess Cr, Round Off. Stock goes out of the chosen godown.
- Numbers come from the sales series (per branch/GSTIN, restart each year, 16-character GST limit).
- The accounting entry of an invoice cannot be edited from the voucher screen; cancelling the invoice reverses books and stock.
- Print: our GSTIN and state, buyer GSTIN/state, place of supply, HSN/SAC per line, tax per line, HSN-wise summary, amount in words, declaration and signatory.

<a id="s-sal-04"></a>

### US-SAL-04 · Credit and debit notes — Built

As the sales manager, I want credit and debit notes: returns, rate differences and corrections linked to the invoice.

Done when:

- Always against a posted invoice or bill; the note shows that invoice's number and date.
- Same rate, discount, GST rate and place of supply as the original line; the quantity cannot exceed what is still unreturned on that line.
- Not before the invoice date. A GST note must be issued by 30 November after the end of the invoice's financial year (s.34 CGST Act); later ones are refused with GST.
- Sales return: Sales and Output GST debited, customer credited against the invoice's bill (any excess stays on account); stock comes back.
- Purchase return: supplier debited against its bill, Purchase and Input GST credited; stock goes out.
- Printed as Credit Note / Debit Note with the reason.

<a id="s-sal-05"></a>

### US-SAL-05 · Recurring invoices — In progress (75%)

As the sales manager, I want recurring invoices: monthly or yearly invoices raised automatically.

Done when:

- RI01 Recurring Invoices holds a sales invoice template (customer, items or services, quantities, rates, narration) with a schedule: monthly, quarterly, half-yearly or yearly, on a day from 1 to 28, from a start date and optionally until an end date.
- The template is checked like an invoice when saved (customer, items, GST rates), so a broken schedule is caught at once.
- Each due invoice is a normal sales invoice dated on its schedule day: GST, place of supply, due date, numbering, stock and books are worked out as for any invoice. The narration says which schedule and period it is for.
- Due invoices are raised every hour by the server, as the person who set the schedule up, and can be raised at once with "Raise Due Now". Each period is raised once only; missed periods (server off) are caught up, at most 24 at a time.
- If an invoice cannot be raised (for example stock is short, books locked, customer closed), the reason is logged against the schedule and the same period is tried again on the next run.
- A schedule can be paused, resumed or ended. It ends by itself after its end date.

<a id="s-sal-06"></a>

### US-SAL-06 · Price lists and customer-wise rates — In progress (75%)

As the sales manager, I want price lists and customer-wise rates: different rates by customer, group, quantity and date.

Done when:

- PL02. Lists for sales or purchase; one list per side can be the default. A customer (or supplier) can be put on its own list.
- Rate for a party: its own list, else the default list, else the item's own sale or purchase rate. A unit with no rate of its own uses the base unit's rate times the conversion.
- Quantity breaks: a rate can start from a quantity ("50 boxes and more: 760").
- Revisions: new rates apply from a date; the rate on an earlier date stays as it was, so old invoices and orders are untouched.
- On SI01, orders and challans the rate fills in from the list (shown as "Rate from Standard") until the user types a rate.
- Setting "Selling below the price list": warn (default; saved with a warning), block (owner can allow), allow.

<a id="s-sal-07"></a>

### US-SAL-07 · Schemes, discounts and free quantity — In progress (75%)

As the sales manager, I want schemes, discounts and free quantity: trade schemes like buy 10 get 1, slab discounts.

Done when:

- SC01. A scheme runs between two dates for one item or every item of a group, optionally only for customers on one price list.
- Buy X get Y free: free quantity = whole multiples of X bought times Y (buy 20 get 1: 45 bags gives 2 free). Or an extra discount % once X is bought, added to the list discount.
- When more than one scheme fits, the one giving the most free goods, then the most discount, is offered.
- On the invoice the offer shows under the line; "Add Free Goods" adds a line at nil rate marked "Free: scheme name". Stock goes out for the free goods; no GST is charged on them, the GST being on the price the customer pays for the whole lot (CBIC circular 92/11/2019: such goods are not a free supply, so no input credit reversal).
- A free line under a running scheme is not counted as "below the price list".
- Stopping a scheme ends it at once; old invoices keep their free lines.

<a id="s-sal-08"></a>

### US-SAL-08 · Credit limit check — In progress (75%)

As the sales manager, I want credit limit check: warn or block billing above a customer's credit limit.

Done when:

- Credit limit is set on the customer ledger (LD01). Exposure = balance in the books + goods on challans not yet invoiced.
- Checked when saving a delivery challan or a sales invoice. Setting "When a customer is over the credit limit": block (default; the owner can tick "Allow over limit"), warn (saved with a warning), off.
- Invoicing a challan does not count those goods twice.

<a id="s-sal-09"></a>

### US-SAL-09 · UPI QR and payment links — In progress (75%)

As the sales manager, I want uPI QR and payment links: print UPI QR on invoice and send payment links.

Done when:

- The owner sets the company's UPI ID (and optionally the payee name) in Company Settings (CO01). The ID is checked for the name@bank form.
- A posted sales invoice shows a UPI QR with the amount still due on that bill (total less receipts set against it). Any UPI app can scan it; the note says "Invoice SI/…". When nothing is due, no QR is shown.
- The QR can be switched off in settings ("UPI QR on sales invoices").
- The same UPI payment link (upi://pay…) is what the QR holds; it is included as text when the invoice is shared.

<a id="s-sal-10"></a>

### US-SAL-10 · WhatsApp and email sharing — In progress (75%)

As the sales manager, I want whatsApp and email sharing: send invoices and statements on WhatsApp and email.

Done when:

- The owner sets the company's own mail server once (ML01): server, port, security (STARTTLS, SSL/TLS), user name and password (an "app password" for Gmail, Outlook or Zoho), the name and address mail is sent from, and a reply-to address. Quick fill for Gmail, Microsoft 365, Zoho (India) and Yahoo. The password is kept encrypted (AES-256-GCM) and never shown again. A test message checks the settings. A server name that points inside a private network (10.x, 192.168.x, localhost, the cloud metadata address 169.254.169.254) is refused when saving and again before each send (BUG-39); an office mail server on the local network is allowed only where Numera runs with NUMERA_MAIL_ALLOW_PRIVATE=1 (desktop or local install).
- On a posted sales invoice, **Email** (or Alt+M) opens a panel with the customer's address from their ledger, a copy-to field, the subject and the message; Send Email (Ctrl+Enter) sends it from Numera with the invoice PDF attached. The PDF follows the invoice's print template (SAL-11). Earlier sends of that invoice are listed in the panel. **Email App** still opens the device's own email app.
- The wording of invoice emails can be changed on ML01 with placeholders: {customer}, {number}, {date}, {total}, {due}, {due_date}, {due_line}, {upi_line}, {company}.
- Payment Reminders (RM01): **Send Email Now** emails the reminder letter at the chosen level and logs it as a reminder (channel email, follow-up date).
- Automatic sending (ML01): each new posted sales invoice is emailed once to customers with an email on their ledger (only invoices made after it is turned on); and once a day after the chosen hour (IST), overdue customers whose follow-up date has come get the reminder at the next level (friendly, second, final), at most once every N days. Automatic sends use the rights of the person who turned them on. A failed automatic send is tried again after 5 minutes, 30 minutes and 2 hours, including one that failed before it was sent (its address and wording are filled in then).
- WhatsApp: a share link (wa.me) opens WhatsApp with the message to the customer's phone; the person presses send. The share is logged. The WhatsApp Business API (paid) is not used.
- Sent Mail (ML02): every email and WhatsApp share with time, who or "Automatic", customer, invoice, address, subject and status; failed emails show the mail server's answer and can be sent again.
- API: GET/PUT/DELETE /api/mail/settings, POST /api/mail/test, GET/POST /api/mail/invoice/:id, POST /api/mail/reminder/:ledger, POST /api/mail/share, GET /api/mail/log, POST /api/mail/log/:id/retry.

<a id="s-sal-11"></a>

### US-SAL-11 · Custom invoice templates — In progress (75%)

As the sales manager, I want custom invoice templates: design print layouts, logo, signatory, amount in words.

Done when:

- A template sets how sales invoices, credit notes and debit notes print and how their PDF looks (the PDF that is downloaded, signed or emailed): paper (A4, A5, Letter), colour (six presets from the theme), font (plain or classic), text size, logo and its position (left, right, centre), a line under the company name, standard terms (used when an invoice has none), a footer line, the signatory's name and designation, a signature picture, and whether to print all three copies by default.
- Parts that can be shown or hidden: logo, our phone and email, tagline, discount column, item description, batch numbers, HSN summary, amount in words, bank details, UPI QR, terms, custom fields, the "certified" line, signature picture, footer. The parts Rule 46 needs (names, addresses and GSTINs, invoice number and date, HSN/SAC, taxable value, tax rates and amounts, place of supply, reverse charge, signatory) cannot be hidden.
- Logo and signature: PNG or JPEG, up to 300 KB, checked by their content.
- One template is the default; a template can also be given to particular customers, whose invoices then use it. On the invoice screen (IP01) any other template can be chosen for that print.
- The designer shows a live preview on the latest sales invoice (or a sample when there is none).
- API: GET/POST /api/print-templates, PUT/DELETE /api/print-templates/:id, GET/PUT/DELETE /api/print-templates/:id/logo|signature, GET /api/print-templates/for/:voucher; POST /api/invoices/:id/pdf takes an optional template.

<a id="s-sal-12"></a>

### US-SAL-12 · Salesman, beat and commission — In progress (75%)

As the sales manager, I want salesman, beat and commission: track sales by salesman and route, calculate commission.

Done when:

- A **salesman** has a commission rate (0 to 50%), paid on either:
- A **beat** is a route: a salesman, the weekdays it is visited, and its customers. A customer is on one beat at a time.
- A customer's salesman is the one set on the customer; if none is set, it is the salesman of the customer's beat. The invoice stores the salesman at the time of billing, so later changes to beats do not move old sales.
- **Day Plan** lists the beats visited on the chosen date, with each customer's balance owed, city, phone and last bill date.
- **Posting commission** makes a journal on the last day of the period:

<a id="s-sal-13"></a>

### US-SAL-13 · Customer portal — In progress (75%)

As the sales manager, I want customer portal: customers see invoices and statements and pay online.

Done when:

- The business makes a private link for a customer (works 7 to 365 days; a new link withdraws the old; links can be withdrawn). Only a SHA-256 hash of the link is stored, so the link is shown once.
- The customer opens the link without signing in and sees: balance due; bills due bill by bill with due dates and overdue marks; invoices, credit and debit notes of the last 400 days with what is still due on each; a statement from the start of the year with opening and running balance; an invoice's lines, HSN/SAC, tax and total, printable.
- Pay by UPI: each bill, each invoice and the whole balance carry a UPI link to the business's UPI ID (Company Settings), so payment goes straight to the business's bank. No payment gateway, no fee.
- "I have paid": the customer reports amount, date, mode and UTR or cheque number (at most 10 a day per link). The report waits in Payments Reported and in the alerts bell. After checking the bank, the business posts the receipt (against the bill the customer chose, else on account) or marks it not received; the customer's page shows the status.
- A customer sees only their own entries; an invoice of another party is refused.
- API (no sign-in): GET /api/portal/v/:token, GET /api/portal/v/:token/invoice/:id, POST /api/portal/v/:token/paid. Business: GET/POST /api/portal/links, POST /api/portal/links/:id/revoke, GET /api/portal/notices, POST /api/portal/notices/:id/post, /reject.

<a id="s-sal-14"></a>

### US-SAL-14 · Digital signature on invoices — In progress (75%)

As the sales manager, I want digital signature on invoices: sign PDF invoices and reports with a DSC.

Done when:

- The owner keeps the company's signing certificate: a .pfx or .p12 file with its private key. The app reads the signer's name, organisation, issuer, serial and validity; refuses a wrong password or an expired certificate; warns when 30 days or less are left.
- The file is kept encrypted (AES-256-GCM with a key from the server secret). Its password is never kept: it is asked each time someone signs.
- Every sales invoice, credit note and debit note has PDF (unsigned) and Signed PDF (posted only, needs the sales right and the password). The PDF shows supplier and buyer with GSTIN, place of supply, lines with HSN/SAC, taxable value, GST and total, amount in words, and a "Digitally signed by … Date … IST" block.
- The signature is a standard PDF signature (adbe.pkcs7.detached, SHA-256) over the whole file, so Adobe Reader and other readers can check it. A sample was checked independently with poppler's pdfsig: "Signature is Valid".
- Register of signed PDFs (number, signer, time, who, SHA-256).
- Check a PDF: is there a signature, is it intact (any change after signing is caught), and is it one this company signed.
- API: GET/POST/DELETE /api/dsc, POST /api/invoices/:id/pdf, GET /api/dsc/signed, POST /api/dsc/verify.

<a id="s-sal-15"></a>

### US-SAL-15 · Collections dashboard — In progress (75%)

As the sales manager, I want collections dashboard: receivables ageing, follow-ups and promised dates in one place.

Done when:

- CD01 Collections shows, on any date: total receivable from customers (Sundry Debtors), the overdue part and its share, days sales outstanding (receivable ÷ average daily credit sales of the last 90 days), money collected this month, in the last 30 days and the change on the 30 days before.
- Ageing by due date: not due (including bills due today), 0-30, 31-60, 61-90, 91-180 and over 180 days overdue. A bill due today is not overdue; this also changed the Receivables and Payables Ageing reports (AR01, AP01) so all three agree.
- Customers list: balance, overdue, oldest overdue days, last follow-up from Payment Reminders (RM01) with its next date, open promise, and what to do: "Follow up" when overdue and no follow-up is set for a later date, "Promise due" when a promised date is today.
- Promises to pay: amount and pay-by date noted against a customer. Kept, part kept or broken is worked out from receipts actually entered between the promise and its date (receipts, contras and journals crediting the customer), never typed. The dashboard shows what is promised for the next 7 days, open promises, promises broken in the last 30 days and the share kept.

<a id="s-sal-31"></a>

### US-SAL-31 · Field and van sales: beats, outlet calls, van stock, collections on mobile — In progress (75%)

As the sales manager, I want field and van sales: beats, outlet calls, van stock, collections on mobile: salesman login and van godown, beat visiting order, check-in with location, order, van invoice, collection against oldest bills, no-order reasons, van load and day-end cash, strike rate.

Done when:

- **Setup (VAN1)**: each salesman (from SM01) is linked to a login and, for van sales, a van godown of its own. A cash account "Cash with <salesman>" (cash-in-hand group) is made for money collected. Each beat's outlets get a visiting order.
- **The day on the phone (Beat tab, sales role)**: today's beats (by weekday) list outlets in visiting order with what each owes and the last bill date; done calls are marked. A login not linked to a salesman sees the quick sale instead.
- **Outlet call**: Check In saves the time and the phone's location. At the outlet: **Order** (a sales order SO), **Sell** (a sales invoice from the van godown, with the salesman on it for commission), **Collect** (receipt: cash or cheque into the salesman's cash account, UPI into the bank; set against the oldest open bills, the rest on account), then **Check Out**. With no order or sale, a reason is needed (enough stock, no money, owner away, price, competitor, shop closed, other).
- **Van day (VAN2)**: the store loads the van (stock transfer into the van godown, VD/0001 per salesman per day; more loads add to it). Day-end (owner or accountant): the cash handed over is checked first (not more than the salesman holds), booked as a contra into the chosen cash or bank account, then the goods left in the van go back by stock transfer. A shortage stays on the salesman's cash account.
- **Beat Calls (VAN3)**: every call with in/out time, map link, result, reason and amounts; by salesman: outlets planned (from beat days), visited, coverage, productive, strike rate, ordered, sold, collected, reasons, minutes a call. Amounts follow cancellations (cancelled orders, invoices or receipts drop out).
- Salesmen (sales role) may now raise sales invoices; purchase bills stay with accounts.

<a id="s-flw-01"></a>

### US-FLW-01 · Next document in one click — In progress (30%)

As the sales manager, I want next document in one click: buttons on a quotation, order, challan, purchase order and goods receipt open the next document (sales order, challan, invoice, GRN, supplier bill) with the party, ship-to and all pending lines filled in.

Done when:

- On an open quotation, sales order, delivery challan, purchase order or goods receipt, buttons open the next document: Quotation → Make Sales Order; Sales Order → Make Delivery Challan or Make Invoice; Delivery Challan → Make Invoice; Purchase Order → Receive Goods (GRN) or Enter Supplier Bill; Goods Receipt → Enter Supplier Bill.
- The next screen opens with the party and the ship-to address filled in and every pending line of that document pulled in (quantity still pending, rate and discount as ordered, linked to the source line), exactly as if "Add all of …" had been pressed. The user checks and saves.
- Not offered on a document awaiting approval, cancelled, short-closed or fully done.
- Why: Tally, Zoho and Odoo all convert a document into the next in one step; before this the user had to open the next screen, retype the party and press Add.

<a id="s-flw-02"></a>

### US-FLW-02 · Copy as new — In progress (30%)

As the sales manager, I want copy as new: copy an invoice, bill, quotation or order into a new one with the same party, ship-to, items and rates; new date and number.

Done when:

- "Copy as New" on a sales invoice, purchase bill, quotation, order, challan or goods receipt opens a new document of the same kind with the same party, ship-to address, items, quantities, rates and discounts. Date, number and references are new; nothing links back to the copied document.
- Foreign-currency invoices copy the rate in the invoice currency.
- Why: repeat orders and monthly bills to the same customer (Zoho "Clone", Tally "Duplicate voucher").

<a id="s-flw-04"></a>

### US-FLW-04 · Bill to / Ship to (delivery addresses) — In progress (75%)

As the sales manager, I want bill to / Ship to (delivery addresses): several delivery addresses per customer with consignee name and GSTIN; picked on quotations, orders, challans and invoices; printed as Ship to; e-invoice ShipDtls and e-way bill Bill to - Ship to.

Done when:

- A customer or supplier keeps any number of delivery addresses: short name, consignee name, address lines, city, PIN, state, consignee GSTIN (optional), phone at site; one can be the default. Checks: PIN of 6 digits not starting with 0, consignee GSTIN valid and of the same state as the address, names unique per party. Removing an address only puts it away; documents keep their own copy.
- Quotations, sales orders, delivery challans and sales invoices have a "Ship To" choice (default address preselected; "Same as billing address" for none). The chosen address is copied onto the document and printed as a "Ship to" box beside "Bill to" (Rule 46 address of delivery), and carried to the next document made from it.
- e-Invoice: ShipDtls (consignee name, address, PIN, state, GSTIN when given); BuyerDtls stays the billing party.
- e-Way bill: transaction type 2 "Bill To - Ship To"; "To" address, place, PIN and actual state are the delivery address; state of supply stays the place of supply.
- An address of another party is refused.
- Why: every competitor has Bill to / Ship to; GSTN has announced validation of the ship-to GSTIN on e-invoices and e-way bills (on hold as of Dec 2026).
- API: GET/POST /api/ledgers/:id/addresses, PUT/DELETE /api/party-addresses/:id; ship_to_id on POST /api/invoices and /api/orders.

<a id="s-flw-05"></a>

### US-FLW-05 · Receive payment / pay bill from the invoice — In progress (30%)

As the sales manager, I want receive payment / pay bill from the invoice: receive Payment on a sales invoice and Pay Bill on a purchase bill open a receipt or payment voucher with the party, pending amount and the bill reference filled in.

Done when:

- A posted sales invoice shows "Receive Payment"; a posted purchase bill shows "Pay Bill".
- It opens a Receipt (RV01) or Payment (PV01) voucher with the date today, the party line for the amount still pending on that bill marked "Against bill <number>" (the supplier's bill number for purchases), and the bank line: the bank printed on the invoice for receipts, left for the user to choose for payments. Narration "Received against …" / "Paid against bill …".
- An invoice already fully settled says so instead.
- After saving, "Save and Print" gives the receipt or payment advice (FLW-03).
- Why: Zoho's "Record Payment" on the invoice; in Numera the user had to open the receipt voucher and look up the bill.

<a id="s-flw-07"></a>

### US-FLW-07 · Place of supply from the delivery address — In progress (30%)

As the sales manager, I want place of supply from the delivery address: choosing a Ship To address suggests the place of supply (IGST s.10(1)(a) delivery state for the buyer, s.10(1)(b) buyer's state for a third person) with a Use button; never changed by itself.

Done when:

- On a sales invoice (SI01) and on quotations, orders and challans, choosing a Ship To address can show a short note under it with a "Use <state>" button. Nothing changes until the user presses it.
- Goods sent to the buyer (the address has no GSTIN, or a GSTIN with the buyer's own PAN): the suggestion is the state where the delivery ends, IGST Act s.10(1)(a).
- Goods sent to another business on the buyer's direction (the address has a GSTIN with a different PAN): the suggestion is the buyer's own state, s.10(1)(b) ("bill to, ship to").
- No note when the place of supply already matches.
- Why: Tally and Zoho leave the place of supply to the user; a Pune buyer's Goa site billed as intra-state is a common error that becomes a wrong CGST/SGST split.

<a id="s-flw-08"></a>

### US-FLW-08 · Statement of account by print, PDF, email or WhatsApp — In progress (75%)

As the sales manager, I want statement of account by print, PDF, email or WhatsApp: sOA1: a customer's or supplier's account for a period with references, running balance and open bills; PDF; emailed with the PDF through the mail server or shared on WhatsApp, logged.

Done when:

- Reports › Outstanding › Statement of Account (SOA1): choose a customer or supplier and a period.
- Shows the opening balance, every invoice, receipt, payment, credit and debit note with its number and the party's reference (order or bill number), the running balance, totals and the closing balance with "due from you", "due from us" or "in your favour".
- Below it, the bills still open with their dates, due dates and days overdue, and a line asking the party to report differences within 15 days.
- Print (company letterhead, page numbers), Download PDF, and Email or WhatsApp (Alt+M): the email goes through the company's mail server (ML01) with the statement PDF attached and is logged in the sent log (ML02); WhatsApp opens a message with the balances and is logged too.
- Ledgers that are not customers or suppliers are refused. Figures are those of the Ledger report (LR01).
- Why: Zoho Books sends statements by email; Tally prints them; Numera had neither.

<a id="s-flw-09"></a>

### US-FLW-09 · Send the receipt after saving — In progress (75%)

As the sales manager, I want send the receipt after saving: save and Send on a receipt voucher; the printed receipt goes to the customer by email with a PDF or on WhatsApp, logged.

Done when:

- Receipt Voucher (RV01) has "Save and Send": it saves, opens the printed receipt (VP01) and the send box.
- On VP01 a posted receipt shows "Email or WhatsApp" (Alt+M): the email carries the receipt as a PDF (amount in figures and words, mode and cheque number, bills it settles, "subject to realisation" for cheques) and is logged; WhatsApp opens a message with the same words (or sends through the WhatsApp module when it is on).
- Only posted receipts can be sent; payment vouchers are refused.
- Why: Zoho and Vyapar send a payment receipt as soon as the payment is recorded; customers ask for it to close their own books.

## 4.2 POS

<a id="s-pos-01"></a>

### US-POS-01 · Fast counter billing — In progress (75%)

As the sales manager, I want fast counter billing: retail billing screen with quick item search.

Done when:

- A **counter** (POS2 setup) names the godown stock leaves from, the cash ledger of its drawer, and the bank ledgers that receive UPI and card money. The first counter is made with the company's Cash ledger, first bank account, first godown and a bill-wise ledger **Counter Customer (Walk-in)** under Sundry Debtors.
- A **shift** opens with the cash counted in the drawer (one open shift per counter). It is not an entry in the books: the cash is already in the Cash ledger.

<a id="s-pos-02"></a>

### US-POS-02 · Barcode scan billing — In progress (75%)

As the sales manager, I want barcode scan billing: scan items into the bill.

Done when:

- Built together with POS-01: see [POS-01.md](POS-01.md) for the rules (barcode scan, cash drawer and day-end, offline bills).

<a id="s-pos-03"></a>

### US-POS-03 · Cash drawer and day-end closing — In progress (75%)

As the sales manager, I want cash drawer and day-end closing: cash in hand, shift and day-end report.

Done when:

- Built together with POS-01: see [POS-01.md](POS-01.md) for the rules (barcode scan, cash drawer and day-end, offline bills).

<a id="s-pos-04"></a>

### US-POS-04 · Offline POS — In progress (75%)

As the sales manager, I want offline POS: keep billing when internet is down.

Done when:

- Built together with POS-01: see [POS-01.md](POS-01.md) for the rules (barcode scan, cash drawer and day-end, offline bills).

## 4.3 CRM

<a id="s-crm-01"></a>

### US-CRM-01 · Leads and follow-ups — In progress (75%)

As the sales manager, I want leads and follow-ups: track enquiries and reminders.

Done when:

- New screen **Leads (LE01)** under Sales, CRM.
- A lead records:
- Every call, visit, meeting, WhatsApp message, email or note is kept on the lead with the date and who made it, and can set the next follow-up date.
- The first call or visit moves a new lead to Contacted.
- A second open lead with the same phone number is refused.
- **Alerts** (the bell): follow-ups missed (warning) and due today (information), linking to LE01.
- A lead can be made a **customer** (a ledger under Sundry Debtors, bill-wise, with phone, email, city and salesman) or linked to an existing one.

<a id="s-crm-02"></a>

### US-CRM-02 · Sales pipeline — In progress (75%)

As the sales manager, I want sales pipeline: stages from lead to won or lost.

Done when:

- New screen **Sales Pipeline (PP01)** under Sales, CRM.
- **Stages:** New, Contacted, Qualified, Quoted, Won and Lost. Every stage change is kept on the lead's history.
- **Lost** needs a reason. Won and lost leads close, which clears the follow-up; a closed lead can be reopened.
- For leads made in the period, PP01 shows:

<a id="s-crm-03"></a>

### US-CRM-03 · Quote-to-order conversion — In progress (75%)

As the sales manager, I want quote-to-order conversion: turn a won quote into an order and invoice.

Done when:

- From a lead that is a customer, **Make Quotation** creates a normal quotation (QT01) with the lines given. The normal quotation checks apply.
- The lead moves to **Quoted**, and its value becomes the quotation's taxable value.
- The quotation is turned into a sales order (SO01) or invoice the usual way, by picking its lines.
- When any sales order, challan or invoice is made from the quotation's lines (and not cancelled), the lead is marked **Won** on that document's date, with a note in its history. The check runs whenever leads or the pipeline are opened.

<a id="s-crm-04"></a>

### US-CRM-04 · Customer 360 — In progress (50%)

As the sales manager, I want customer 360: each customer on one page: 12-month sales, top items, dues and overdue, open quotes and orders, people, tasks, leads and history; health (active, slowing, dormant).

Done when:

- The list shows every customer (a ledger under Sundry Debtors, or marked customer or both) with:
- Health comes from the days since the last invoice: active (60 days or fewer), slowing (61 to 120), dormant (over 120), or no invoice yet. The list can be filtered by health and searched by name or GSTIN.
- One page per customer shows:
- Birthdays of contacts in the next 14 days are available for greetings.

<a id="s-crm-05"></a>

### US-CRM-05 · Tasks and calendar — In progress (50%)

As the sales manager, I want tasks and calendar: calls, visits, meetings and to-dos per person on leads or customers; done with an outcome into history and the next task; week calendar.

Done when:

- A task is one of: call, visit, meeting, WhatsApp, e-mail or to-do. It has a date, an optional time and a priority. It can be about a lead or a customer, and it can be given to any person of the company (by default, the one who makes it).
- A task on a lead brings the lead's next follow-up forward to the task date.
- The screen lists my tasks (or everyone's) as overdue, today and coming up, with a click-to-call number. It also has a week calendar.
- Mark Done needs what happened. The outcome goes into the lead's activities, or the customer's history. A call or visit moves a new lead to Contacted.
- The next task can be planned in the same step. For a lead, its date becomes the next follow-up. Dropping a task keeps it, marked cancelled.

<a id="s-crm-06"></a>

### US-CRM-06 · Campaigns and lead capture — In progress (50%)

As the sales manager, I want campaigns and lead capture: campaigns with budget and cost; public enquiry form per campaign; pasted lead lists; duplicate phones noted on the open lead; ROI.

Done when:

- A campaign has a code, name, channel (exhibition, WhatsApp, SMS, e-mail, website, marketplace, ads, referral, other), dates, budget and actual cost.
- Each active campaign can have an enquiry form link (no sign-in). It asks for name, mobile, firm, city, e-mail and what is needed. Each entry becomes a lead with the campaign as its source and a follow-up today. A new link stops the old one. Closing the campaign closes the form. Up to 60 enquiries an hour are taken.
- A list can be pasted, for example exhibition visitors copied from Excel: up to 2,000 lines. Rows without a 10-digit mobile are reported and skipped.
- If a mobile number (last 10 digits) is already an open lead, a note "Enquired again through <campaign>" is added to that lead instead of making a second one.
- For each campaign the screen shows: leads, qualified or better, won, won value, open value, cost per lead, cost per win, conversion %, and ROI % ((won value − cost) ÷ cost).

<a id="s-crm-07"></a>

### US-CRM-07 · Forecast, targets and win/loss — In progress (50%)

As the sales manager, I want forecast, targets and win/loss: expected close and chance on leads; weighted forecast by month and salesman; monthly salesman targets against invoiced sales; win/loss by salesman.

Done when:

- An open lead can have an expected close date and a chance (0 to 100%). With no chance given, the stage decides it: new 10%, contacted 20%, qualified 40%, quoted 60%.
- The forecast covers the next 6 months from the chosen month. For each month it shows:
- The forecast is also split by salesman. Leads with no close date, or whose date has passed, are listed so they can be dated.
- Salesman targets are set per month. They are measured on invoiced sales before GST, less credit notes. The salesman is the invoice's, else the customer's. The screen also shows leads won that month and leads due to close.
- Win/loss for the financial year, by salesman: won, lost, win rate, value won, average days from lead to win, and the most common lost reason.

## 4.4 Projects and services

<a id="s-prj-01"></a>

### US-PRJ-01 · Projects and tasks — In progress (75%)

As the sales manager, I want projects and tasks: projects with tasks and owners.

Done when:

- New screen **Projects (PJ01)** under Sales, Projects.
- A project has a customer, a billing method (by the hour, by milestone, monthly retainer, or not billed), the service item billed (its SAC and GST rate), the rate or retainer, budget hours, start and end dates, and a status (open, on hold, closed).
- Each project gets a **job cost centre** "Project: <name>" in a "Projects" cost category (ACC-19), so its invoices and any costs booked to it count in its profit. Closing the project closes the job.
- **Tasks** have an owner, a due date, estimated hours and a status (to do, doing, done); overdue tasks show in red. A task can be a **milestone** with an amount billed when it is done.

<a id="s-prj-02"></a>

### US-PRJ-02 · Timesheets — In progress (75%)

As the sales manager, I want timesheets: log hours by project and task.

Done when:

- New screen **Timesheets (TS01)** under Sales, Projects: log hours by date, project and task, with a note and whether it is billable. It shows the week, and owners can see everyone's time.
- Rules:
- **Staff Rates** (PJ01 tab): each person's cost of an hour. It is copied onto each entry when logged, so later rate changes do not alter past costs.

<a id="s-prj-03"></a>

### US-PRJ-03 · Milestone and retainer billing — In progress (75%)

As the sales manager, I want milestone and retainer billing: bill by milestone, hours or monthly retainer.

Done when:

- **By the hour:** billable hours not yet billed, one line per task (hours × rate).
- **By milestone:** milestones marked done and not yet billed.
- **Monthly retainer:** each month from the start date (to the end date, if set) not yet billed.

<a id="s-prj-04"></a>

### US-PRJ-04 · Project profitability — In progress (75%)

As the sales manager, I want project profitability: income vs cost by project.

Done when:

- **Hours** (and % of budget hours).
- **Billed**: income booked to the project's cost centre.
- **Not billed yet**: billable hours × rate, plus milestones done but not billed.
- **Cost**:
- **Profit** = billed − cost, and margin % of billing.

## 4.5 Exports and imports

<a id="s-exm-01"></a>

### US-EXM-01 · Export documents and LUT — In progress (75%)

As the sales manager, I want export documents and LUT: shipping bill details, LUT, export packing list and certificate of origin.

Done when:

- Letter of Undertaking: one per financial year (ARN, filed on, valid 1 April to 31 March unless changed). Re-filing the same year replaces it. A note shows when the current year has none.
- Every posted export invoice (sales to an overseas or SEZ party) is listed with its currency value.
- Shipping bill: number, date (not before the invoice), 6-character port code (INNSA1), let export order date (not before the SB), FOB in foreign currency (defaults to the invoice value) and the customs exchange rate; FOB in rupees is worked out. One shipping bill per invoice and one number per port.
- Proceeds must be realised by the shipping bill date + 9 months (FEMA). The list shows what is still to come and whether it is open, due within 30 days, overdue or realised.
- Packing list (marks, description, qty, net and gross kg, size) and a certificate of origin note; the packing list prints on A4.
- Shipping bills can be tied to an Advance or EPCG licence (EXM-04).

<a id="s-exm-02"></a>

### US-EXM-02 · Export incentives — In progress (75%)

As the sales manager, I want export incentives: roDTEP and duty drawback claimed, received and used.

Done when:

- On the shipping bill choose RoDTEP, drawback, both or none, with the rate as % of FOB (RoDTEP up to 10%, drawback up to 30%). Amount = FOB in rupees x rate.
- Book Incentive: journal on the LEO date (or the SB date): Dr RoDTEP Receivable and/or Duty Drawback Receivable (current assets), Cr Export Incentives (other income). Booked once; FOB and rates cannot change after.
- Drawback received: receipt Dr bank / Cr Duty Drawback Receivable.
- RoDTEP scrip used for customs duty: journal Dr Customs Duty Payable / Cr RoDTEP Receivable.
- More than is still due is refused. Totals: earned, used/received, not yet booked.

<a id="s-exm-03"></a>

### US-EXM-03 · Foreign payment tracking — In progress (75%)

As the sales manager, I want foreign payment tracking: export proceeds (EDPMS) and import payments (IDPMS) tracked to closure within RBI time limits.

Done when:

- Export side: each shipping bill shows the amount due (the larger of invoice and FOB in foreign currency), received, still to come, realise-by date and EDPMS status.
- Enter Receipt: date, foreign currency amount, rupees credited, IRM number (required) and e-BRC number. More than is still to come is refused. When the full value is in, EDPMS closes.
- Extension: the date the AD bank extended realisation to (EDPMS status extension).
- Import side: each posted bill of entry with the supplier invoice value in foreign currency, pay-by date (BOE date + 6 months unless given) and payments with SWIFT reference. Overpaying is refused; IDPMS closes when fully paid.
- The bank receipt or payment itself is entered in Receipts or Payments as usual; this screen tracks it for the bank's reporting.

<a id="s-exm-04"></a>

### US-EXM-04 · Advance Authorisation and EPCG — In progress (75%)

As the sales manager, I want advance Authorisation and EPCG: licence import entitlements and export obligations tracked to redemption.

Done when:

- Licence: kind, number (unique), issue date, duty saved, export obligation, import period and obligation date.
- EPCG: obligation defaults to 6 x duty saved within 6 years, imports within 24 months. Advance Authorisation: obligation as on the licence, exports within 18 months, imports within 12 months.
- Duty-free imports are listed against the licence (date, BOE, item, value, duty saved); for Advance, duty saved adds up from them. Imports after the import period are refused.
- Exports count when a shipping bill is linked to the licence: FOB in rupees fills the obligation; % met, shortfall and days left are shown (due soon within 90 days, overdue after the date).
- Redeem is allowed only when the obligation is met; a licence can be marked lapsed.

## 4.6 Dealer management

<a id="s-dms-01"></a>

### US-DMS-01 · Dealer ordering — In progress (75%)

As the sales manager, I want dealer ordering: dealers place orders from a portal or phone with their prices, schemes and credit.

Done when:

- A dealer is a customer ledger (Sundry Debtors) set up as distributor, dealer or retailer, optionally under a distributor, with territory, salesman and a minimum order value. Credit limit and credit days stay on the ledger.
- The dealer gets a private link (180 days by default, can be withdrawn; only a hash of it is stored). On it they see their balance, credit left and overdue amount, order items at their own price list rates, see recent orders, report sales and claim schemes. No sign-in.
- Orders also come from salesmen on visits and from the office. Each order is priced from the dealer's price list (then default list, then item rate) and checked: over credit limit (balance + earlier orders waiting + this order), overdue bills, dealer on hold. The minimum order is enforced.
- Approving makes a sales order. An order that fails the check can only be approved by the owner with Allow; the reason is kept on the order. Reject and cancel need a reason. At most 10 link orders an hour per dealer.

<a id="s-dms-02"></a>

### US-DMS-02 · Secondary sales and dealer stock — In progress (75%)

As the sales manager, I want secondary sales and dealer stock: dealer sales to retailers and stock at dealers.

Done when:

- Secondary sales (dealer to retailer or customer) are reported by the dealer on their link or entered in the office: date, sold to, items, quantity and value. Future dates are refused.
- Dealer stock count can be entered by date. Stock at the dealer = last count + what we billed them since (sales less credit notes, in base units) - what they reported sold since. Days of cover = stock / average daily sales of the last 30 days; more than 60 days is shown as slow.
- SEC1 lists for any period, per distributor and dealer: primary (our billing, before GST), secondary, sell-through %, last sale date, stock in hand and slow items.

<a id="s-dms-03"></a>

### US-DMS-03 · Scheme claims and settlement — In progress (75%)

As the sales manager, I want scheme claims and settlement: dealer scheme, discount and incentive claims checked and settled by credit note.

Done when:

- A target scheme has a code, period, basis (value billed, or quantity of chosen items), who it is for (distributors, dealers, retailers) and slabs. The slab reached pays on the whole achievement: value x % or quantity x rate a unit. Slabs above 25% are refused.
- Achievement is our billing to the dealer in the period (GST-exclusive, less returns, posted entries only). Progress and the gap to the next slab show on SCL1 and on the dealer's link.
- A claim can be made only after the scheme ends, once per dealer and scheme, from the link or in the office (DC/0001). Approve (up to what the slab gives; more needs a note) or reject with a reason.
- Settle posts a journal (financial credit note, no GST adjustment): Dr Dealer Scheme Discounts (indirect expense) / Cr the dealer's ledger, so it reduces what the dealer owes.

<a id="s-dms-04"></a>

### US-DMS-04 · Field force visits — In progress (75%)

As the sales manager, I want field force visits: sales staff check-in at dealers, orders taken, collections and beat compliance.

Done when:

- A salesman checks in at a dealer (location taken from the phone when allowed); only one open visit per salesman. Check-out records the outcome: order taken (the order goes to Dealer Orders with its credit check), payment collected (amount needed), no order (reason needed), shop closed or complaint. Times are India time.
- The beat plan for a day lists the dealers on each salesman's beats that run that weekday (from Salesmen and Beats, SM01), with visited / not visited, plus visits outside the beat.
- The 7-day summary per salesman: planned calls, planned calls visited, compliance %, visits, productive % (order or collection), order value and collections.

<a id="s-dms-05"></a>

### US-DMS-05 · Dealer onboarding and KYC — In progress (50%)

As the sales manager, I want dealer onboarding and KYC: dealers apply through one shared link with GSTIN, PAN, bank and documents; KYC checks (GSTIN check character, PAN in GSTIN, state, duplicates, documents); approval makes the ledger and the dealer.

Done when:

- The company makes one application link (valid 90 days; a new link stops the old one, and it can be withdrawn). It is shared on WhatsApp, the website or by field staff. No sign-in is needed to apply.
- The applicant gives the firm, contact person, a 10-digit mobile, e-mail, GSTIN (if registered), PAN, address, city, PIN, tier (distributor, dealer or retailer), area, expected monthly purchase, shop details and bank account. They can attach the GST certificate, PAN card, cancelled cheque and shop photo (PDF or photo, up to 2 MB each). Up to 20 applications an hour are taken per company, and only one open application per mobile.
- KYC checks shown to the office:
- Approve: the office sets the tier, territory, credit limit and days, salesman, distributor (for a dealer who buys through one) and minimum order. Numera makes the customer ledger under Sundry Debtors, with the GSTIN, PAN, contact and bank. It then makes the dealer and places it in the territory. Failed checks block approval unless the office ticks "approve despite the checks" and writes why; the reason is kept. Missing documents do not block.
- Reject needs a reason. Every step is in the edit log.

<a id="s-dms-06"></a>

### US-DMS-06 · Territories and targets — In progress (50%)

As the sales manager, I want territories and targets: zones, regions and areas with managers; dealers placed in areas; monthly primary and secondary targets rolled up the territory tree; copy last month.

Done when:

- Territories have three levels: zone, region and area. A region sits under a zone, and an area sits under a region or a zone. Nothing can sit under itself. Each territory can have a manager (a salesman).
- A territory with dealers, or with territories under it, cannot be removed.
- Each dealer is placed in one territory, and the dealer's territory name follows it.
- Monthly targets can be set per dealer and per territory, for two things:
- Achievement for the month comes from the books (posted, not optional) and the dealer's reported sales.
- Each territory shows the totals of the dealers in it and in every territory below it. If a territory has no target of its own, it shows the sum of its dealers' targets.
- "Copy Last Month" copies all targets into an empty month, optionally with a growth %.

<a id="s-dms-07"></a>

### US-DMS-07 · Dealer returns — In progress (50%)

As the sales manager, I want dealer returns: dealers ask to return damaged, expired or excess goods on their link; approved returns become sales returns against the dealer's own invoices, newest first, within the credit-note time limit.

Done when:

- The dealer asks on their link, or the office notes it: items, quantity and reason (damaged, expired, excess, wrong item, quality). Up to 10 an hour come from a link.
- The office approves or rejects it; a rejection needs a reason, which the dealer sees.
- Make Credit Notes: Numera looks at the dealer's posted sales invoices for those items, newest first. It uses only invoice lines that still have quantity not returned. It skips invoices past the last date for a GST credit note (30 November after the end of the invoice's financial year, section 34 CGST Act). It then makes one sales return (credit note) per invoice through the normal Sales Return, at the original rate, discount and GST, with stock coming back.
- If more is asked back than was billed and is still open, nothing is made, and the office is told which items are short. The credit notes made are listed on the return and shown to the dealer.

<a id="s-dms-08"></a>

### US-DMS-08 · Dealer account and payments — In progress (50%)

As the sales manager, I want dealer account and payments: statement and open bills on the dealer's link; dealers report payments with UTR; office books them as receipts against the oldest bills.

Done when:

- The dealer's link now shows the following:
- "Tell us you have paid": the dealer gives the amount, the mode (NEFT, RTGS, IMPS, UPI, cheque or cash) and the UTR or cheque number, which is required except for cash. The same UTR cannot be reported twice for a dealer. The office or field staff can also note a payment.
- Book Receipt: the office checks the money in the bank, chooses the bank (or cash) ledger and the date, and books it. Numera makes a receipt voucher that is set against the dealer's oldest open bills first. Anything left over goes on account.
- Reject needs a reason, for example "not in the bank statement". The dealer sees the status.

## 4.7 Service and warranty

<a id="s-svc-01"></a>

### US-SVC-01 · AMC and service contracts — In progress (75%)

As the sales manager, I want aMC and service contracts: annual maintenance contracts with visits, billing and renewal.

Done when:

- Contract AMC/0001 onwards: customer, kind (comprehensive, non-comprehensive, labour only), equipment covered (item, serial, location; empty = all the customer's equipment), period, value before GST, billing (upfront, quarterly, monthly), service item used on the bills, preventive visits a year, response time in hours.
- Billing: instalments split evenly (last takes the paise), billed in advance at the start of each period. Bill Due Periods makes one sales invoice (GST from the service item) for every unbilled period started by the date; a period is not billed twice; a cancelled invoice frees the period again.
- Visit plan: visits spread evenly over the period (middle of each slice); done = preventive visit tickets resolved or closed; behind plan when fewer done than planned to date.
- State: in force, ending soon (30 days), expired, starts later, renewed, cancelled. Renew makes a new contract from the day after the end (12 months by default, new value); the old one is marked renewed and still covers calls until its end. Cancel needs a reason.

<a id="s-svc-02"></a>

### US-SVC-02 · Warranty registration and claims — In progress (75%)

As the sales manager, I want warranty registration and claims: serial-wise warranty, claims and replacements.

Done when:

- Register from Sales: every serial sold on a posted sales invoice whose item carries warranty months (Items master) is registered from the invoice date: ends on sale date + months - 1 day, customer and invoice kept. Running it again registers only new sales.
- Add by hand: item, serial, customer, date sold or installed, months (from the item by default), for sales before Numera. One warranty per item and serial.
- State: active, ending soon (30 days), expired, void (needs a reason).
- Claims: service tickets on the serial while under warranty are warranty calls (no charge); claims and parts cost show on each warranty and by product in service analysis.

<a id="s-svc-03"></a>

### US-SVC-03 · Service tickets and engineer visits — In progress (75%)

As the sales manager, I want service tickets and engineer visits: complaints logged, assigned to engineers, spares used, closed with customer sign-off.

Done when:

- Ticket ST/0001 onwards: customer, contact, site, equipment and serial, kind (breakdown, installation, preventive visit, warranty claim), problem, priority, engineer.
- Cover worked out on the date: warranty on the serial, else a contract of the customer in force covering the item or serial (AMC), else chargeable. A preventive visit needs a contract; a warranty claim needs a serial under warranty.
- Response due: logged time + the contract's response hours, else by priority (critical 4, high 8, normal 24, low 72 hours). Late when resolved (or still open) after the due time. Times are Indian time.
- Spares: on warranty or AMC calls, issued from stock by stock journal (consumption at cost), cost kept on the ticket. On chargeable calls, added to the bill at the item's sale rate (or rate given) and moved out of stock by the invoice.
- Resolve: engineer, fault found (breakdowns), action taken, visit and resolve times (not before logging). Close: customer sign-off name needed, rating 1 to 5, feedback; a chargeable call is billed in the same step (spares + visit charge on a service item). Cancel needs a reason and no spares issued.
- Analysis (90 days): by engineer (calls, resolved, average hours, within response time %, rating); by product (calls, warranty calls and cost, AMC spares cost); repeat calls on the same serial.

<a id="s-svc-04"></a>

### US-SVC-04 · Complaints and CAPA — In progress (75%)

As the sales manager, I want complaints and CAPA: customer complaints with root cause and corrective and preventive action, linked to quality.

Done when:

- Complaint CC/0001 onwards: customer, date received, item, batch or serial, service ticket if any, category (quality, delivery, billing, service, other), severity (minor, major, critical), description, containment, owner, target date (7 days for critical, else 30 by default).
- Investigation: containment, up to five whys, root cause, corrective action, preventive action, owner, target. Status moves to investigating, then action taken, as these are filled.
- Close: only with root cause, corrective and preventive action recorded, and a statement whether the action was checked and found effective (a note is needed if not). Days open are counted; past target shows overdue.

## 4.8 Subscriptions

<a id="s-sub-01"></a>

### US-SUB-01 · Plans, add-ons and coupons — In progress (75%)

As the sales manager, I want plans, add-ons and coupons: subscription price book: plans and add-ons billed monthly to every 3 years, flat, per-unit, tiered or volume pricing, setup fee, free trial, service item with SAC and GST; coupons (% or amount, number of bills, validity, uses).

Done when:

- A **plan** or **add-on** has a code, a name, a billing period (monthly, quarterly, half-yearly, yearly, 2 or 3 years) and a **service item**, which gives the SAC and GST rate on the invoice. Goods items are refused; an item without a GST rate is refused.
- **Pricing**: flat price per period; per unit (users, machines...); **tiered** (each band of units at its own price, e.g. first 10 at ₹100, next 40 at ₹80); **volume** (all units at the price of the band the quantity falls in). Only the last band can be open-ended; two bands cannot share an upper limit.
- **Setup fee**: charged once, on the first bill. **Trial days**: the subscription is free for those days and billing starts the day after.
- A plan in use cannot change its billing period. A plan no longer sold stays on running subscriptions.
- **Coupons**: % or amount off each bill, for a number of bills or all, till a date, up to a number of uses. Shown on the invoice as a discount % on the recurring lines, so GST is on the net value. Not on setup fees.

<a id="s-sub-02"></a>

### US-SUB-02 · Subscriptions and contracts — In progress (75%)

As the sales manager, I want subscriptions and contracts: customer subscriptions with plans and quantities, agreed prices, term, auto-renew, notice, price rise at renewal, trial, pause and resume, cancel now, at period end or term end, withdraw cancellation, AMC contract link, history.

Done when:

- A subscription is for one customer (a Sundry Debtors ledger) with one or more plans and add-ons of the same billing period, each with a quantity and an optional agreed price.
- **Billing**: in advance (on the first day of each period) or in arrears (the day after it ends); periods from the start date, or calendar periods (month, quarter Apr-Jun..., half-year Apr-Sep / Oct-Mar, year Apr-Mar) with the first part period charged by days.
- **Term**: a number of months (a whole number of periods), or till cancelled. At the end it renews on its own unless switched off; the agreed flat and per-unit prices rise by the **escalation %** at each renewal. **Notice days** show the last day to give notice.
- **Trial** from the plan (or none): status Trial until it ends; it can be converted early (billing from that day).
- **Pause** from a day after what is already billed; nothing is billed while paused. **Resume** restarts the periods from that day and extends the term by the days paused. The days before the pause must be billed first.
- **Cancel** now, at the end of the billed period, or at the end of the term, with a reason. If days after the end are already billed, the user must say whether to give a GST credit note for them (SUB-04). A future cancellation can be withdrawn.
- An AMC contract (Sales › Service) of the same customer can be linked.
- Every step is kept in the subscription's history (who, when, what).

<a id="s-sub-03"></a>

### US-SUB-03 · Recurring billing runs — In progress (75%)

As the sales manager, I want recurring billing runs: gST invoices for every period due: in advance or arrears, calendar (financial-year) or anniversary periods with part-period by days, setup fee, coupons, one invoice per customer, renewal with escalation, end of term, preview, hourly automatic run.

Done when:

- **Preview** first: every invoice due up to a chosen date (at most a month ahead), with its lines, renewals and totals. Nothing is posted.
- **Raise Invoices** makes a GST sales invoice per customer and date (all its subscriptions together) or one per subscription period (setting). The invoice is a normal Numera sales invoice: its own number series, place of supply, e-invoice, approval rules and lock date apply. Line text: plan, units, period, "part period" when not a full one, subscription number. One customer PO goes on the invoice when it covers one subscription.
- A period's amount = price for the period × days of the period the line runs ÷ days in the full period. Setup fees go on the first bill; coupons as a discount %.
- A term that renews is extended before its next period is billed; the next bill uses the raised price. A term that does not renew stops billing at its end and the subscription shows Expired.
- A failure (for example a locked period) stops only that customer's subscriptions in the run; it is listed and tried again next run. Nothing is billed twice: each period is recorded against its invoice.
- **Automatic**: every hour, for companies with the setting on, as the chosen user or the person who made the subscription. Past runs are listed with who ran them.

<a id="s-sub-04"></a>

### US-SUB-04 · Plan changes with proration — In progress (75%)

As the sales manager, I want plan changes with proration: upgrade, downgrade or quantity change now (part-period invoice for the extra, GST credit note against the invoice for the reduction) or from the next period or renewal; credit on cancellation.

Done when:

- A change gives the new set of plans and quantities and when it takes effect: **today**, **from the next period**, or **from the renewal**.
- Today, when the current period is already billed: for each plan that costs more, a **part-period invoice** for the extra × days left ÷ days in the period; for each plan that costs less or is dropped, a **GST credit note** (Numera's sales return against that invoice, section 34) for that share of the days left, by quantity on the original invoice line. A change cannot be back-dated into a billed period.
- From the next period or renewal: nothing is charged or credited now; the new lines start that day.
- Cancelling with credit gives a credit note for all billed days after the end. Credits already given are taken into account, so a day is never credited twice.
- Not in this version: refund of money (the credit stays on the customer's account), credits for tiered plans worked out by bands (taken in proportion).

<a id="s-sub-05"></a>

### US-SUB-05 · Usage and meter billing — In progress (75%)

As the sales manager, I want usage and meter billing: metered plans (per unit, bands, units included, minimum charge), counted or meter readings, CSV import, usage billed once per period.

Done when:

- A plan can be **charged on usage** (metered): a price per unit, or bands (graduated or volume), with **units included** free each period and a **minimum charge** per period.
- A metered plan is either **counted** (each entry is units used) or **read from a meter** (each entry is a reading; units used = this reading less the last one). The first reading only sets the start. A reading below the last one is refused, and so is a reading before a later one.
- Usage can be entered one by one or imported from a CSV (subscription number, plan code, date, units or reading). Rows with errors are listed and the rest are saved.
- Billing in advance charges the **previous** period's usage with the next invoice; billing in arrears charges the same period. A period's usage is billed once: entries in a billed period are refused, and billed usage cannot be removed.
- The invoice line shows the units and the period. GST follows the plan's service item.

<a id="s-sub-06"></a>

### US-SUB-06 · Renewal worklist, reminders and quotes — In progress (75%)

As the sales manager, I want renewal worklist, reminders and quotes: renewals due in 90 days with value and stage, renewal quotation for the next term, reminders by e-mail/WhatsApp, automatic reminders.

Done when:

- The renewal worklist shows every subscription with a term ending in the next 90 days (or already ended and not renewed), its value for a year at today's prices, the stage (due, reminded, quoted, renewing, ending) and a note.
- **Renewal quote**: makes a Numera quotation for the next term at the agreed prices (metered plans are left out). The quote is linked to the subscription.
- **Remind**: by e-mail (through the company mail server), WhatsApp (a ready link) or just logged. Each reminder is kept in the log.
- Settings: how many days before the end reminders start, and whether Numera sends them by e-mail on its own (checked every 6 hours, once per subscription per term).

<a id="s-sub-07"></a>

### US-SUB-07 · Mandates, collections and dunning — In progress (75%)

As the sales manager, I want mandates, collections and dunning: uPI Autopay / e-NACH / card / PDC mandate register, collections list and receipts, dunning steps (reminder, pause).

Done when:

- **Mandate register**: UPI Autopay, e-NACH (UMRN), card, post-dated cheques or standing instruction, with the bank, the most per debit, start and end dates and status. UPI Autopay above ₹1,00,000 a debit is refused (NPCI limit without extra authentication for most categories). A subscription can be linked to one mandate of its customer.
- **Collections** lists unpaid subscription invoices with the mandate to debit, exports them for the bank or gateway, and records what came in as receipts (one receipt per customer, adjusted bill by bill against those invoices). Needs edit rights in Accounting.
- **Dunning** steps (up to 6): days after the due date and the action, a reminder or a pause of the service. A run takes the latest step each overdue invoice has reached, once per step; a pause stops the subscription from the next day. Steps can run by e-mail or be logged with a WhatsApp link; automatic runs every 6 hours when switched on.
- Not in this version: calling a payment gateway or the bank's NACH file format directly (the export is a CSV).

<a id="s-sub-08"></a>

### US-SUB-08 · Revenue recognition (Ind AS 115) — In progress (75%)

As the sales manager, I want revenue recognition (Ind AS 115): deferred income by service days, month-end true-up journal to Income Received in Advance, waterfall and unbilled.

Done when:

- Under Ind AS 115 a subscription is a service satisfied over time: income belongs to the days of the service period, not the invoice date.
- Switched on in settings, which creates the liability ledger **Income Received in Advance** (current liabilities).
- For each month end Numera works out, line by line, the part of each subscription invoice for days after that month end (amount × days after ÷ days in the period, before GST). A month-end **true-up journal** moves the change since the last posting: Dr income / Cr Income Received in Advance (or the reverse when it falls).
- Months are posted in order; a month, or an earlier one, cannot be posted twice. Cancelling the journal frees the month.
- The screen shows the deferred balance by subscription, a waterfall of when it will be earned (next 12 months), and invoices not yet raised for periods already served (unbilled).

<a id="s-sub-09"></a>

### US-SUB-09 · Customer self-service and sign-up pages — In progress (75%)

As the sales manager, I want customer self-service and sign-up pages: subscriptions on the customer portal link; change plan, pause, resume, cancel requests applied by the team or on their own; hosted sign-up pages that make the customer and subscription.

Done when:

- **On the customer portal** (the private link from Sales › Customer Portal, PRT1) the customer also sees their subscriptions: plans and quantities, amount a period before GST, next bill date, term, recent usage, and their requests.
- The customer can ask to **change plan or quantity** (from the next period or at renewal, only plans billed on the same cycle), **pause**, **resume** or **cancel** (at the end of the period or term, with a reason). One request at a time per subscription; a pending request can be withdrawn.
- The team sees requests in SSR1 and **applies** them through the same rules as SUB1 (part-period bills and credit notes only if the team chooses "now"), or **replies no** with a reason the customer sees. Agreed prices of plans kept are carried over.
- Setting: **apply safe requests on their own** (anything that does not touch a billed period). If it cannot be applied, it stays waiting with the reason.
- Setting: **show subscriptions on the customer portal** (off hides them). The public routes answer only when the Subscriptions module is on for the company.
- **Sign-up pages** (SSG1): a public link `/#/subscribe/<key>` offering chosen plans (not add-ons) with GST rate, free trial and setup fee. The customer gives business name, GSTIN (checked, including the check character) or state, e-mail, mobile, PIN and address, and accepts the terms if any.
- Each sign-up waits for the team to **make the subscription** (finds the customer by GSTIN or name, else creates the ledger under Sundry Debtors with the contact details) or is made **straight away** when the page says so. The plan's free trial applies. A hidden bot trap and a limit of 30 sign-ups an hour per page.
- Not in this version: online card or UPI payment at sign-up (no payment gateway), customer log-in with password (the private link is used).

<a id="s-sub-10"></a>

### US-SUB-10 · MRR, ARR, churn and retention analytics — In progress (75%)

As the sales manager, I want mRR, ARR, churn and retention analytics: mRR/ARR, monthly movement (new, expansion, contraction, churn, reactivation), ARPU, logo and revenue churn, NRR/GRR, trial conversion, plan mix, cohorts, renewals due.

Done when:

- **MRR**: the recurring charge of live subscriptions at the agreed price, per month (a quarterly plan counts a third, a yearly one a twelfth), before GST and coupons. Usage (metered) charges are left out and shown apart as billed. **ARR** = MRR × 12.
- A subscription is **live** on a day when it has started, is past its free trial, is not paused (pause spans come from the pause and resume history) and has not been cancelled or expired.
- **Movement** each month, customer by customer between month ends: new (first time), expansion, contraction, churn (to nothing), reactivation (back after churn). Logo churn % = customers lost ÷ customers at the start of the month; revenue churn % = (churn + contraction) ÷ MRR at the start.
- **ARPU** = MRR ÷ paying customers. **Net revenue retention** = what customers paying 12 months ago pay now ÷ what they paid then; **gross** caps each customer at what they paid then.
- **Trial conversion**: trials that ended in the last 90 days and went on to pay. **Plan mix** today, **largest customers** and their share, **cohorts** by start month (share still live at each month end), renewals due in 30 and 90 days with value.
- Export of the monthly table to CSV.

## 4.9 Customer portal

<a id="s-cpt-01"></a>

### US-CPT-01 · Customer sign-ins — In progress (75%)

As the customer, I want customer sign-ins: customer contacts sign in with e-mail and password at #/customer: staff invite (one-time link), customer admin adds colleagues, one login across companies, lockout, 12 h session with 60 min idle end.

Done when:

- **New Invite**: customer (a ledger under Sundry Debtors), person's name, e-mail (the ledger's contact e-mail if left blank), phone, administrator or not.
- Makes a one-time link that works for 7 days. The link is shown once; send it by e-mail or WhatsApp. **New Link** makes another while the person has not signed up.
- **Disable** ends every session of that person at once. **Enable** also clears a lock.
- Up to 10 sign-ins per customer. One e-mail once per company.

<a id="s-cpt-02"></a>

### US-CPT-02 · Account, statement and ageing — In progress (75%)

As the customer, I want account, statement and ageing: home with balance, overdue and ageing buckets, invoices and notes with search and PDF, statement for any period with CSV download, payments received.

Done when:

- **Home**: balance, overdue amount, next bill due, payments made online in 30 days, what waits for the customer (overdue, quotations, our replies on disputes, balance confirmation), what is owed by age (not yet due, 1-30, 31-60, 61-90, over 90 days late, counted from the due date), recent entries.
- **Invoices**: sales invoices, credit and debit notes of the last year (dates and number search). Status: paid, part paid, due, overdue, disputed.
- **Statement**: any period (default 90 days), opening balance, entries with running balance, closing balance; **Download CSV**; **Print**.
- **Payments We Received**: receipts and adjustments of the last year with the bills they settled.
- A customer sees only their own ledger. Another customer's invoice answers "not found".

<a id="s-cpt-03"></a>

### US-CPT-03 · Pay online — In progress (75%)

As the customer, I want pay online: gateway adapter (built-in test mode, Razorpay), pick bills and part pay, signed webhook, receipt posted against the bills automatically with gateway charges, no double posting.

Done when:

- Picks bills to pay, whole or part (**All**, **Pick All Due**), and may add an advance. A bill under dispute is marked.
- Cannot pay more than is due on a bill. The smallest payment is set in CPG1 (default ₹1); at most ₹50 lakh at a time.
- **Test gateway** (default): no money moves; the customer chooses "Pay by UPI (Test)" or "Bank Declines (Test)". The test sends the same signed event a real gateway sends, so the whole path is the real one.
- **Razorpay**: the Razorpay window opens with the order made for the amount; the receipt appears when Razorpay's webhook arrives.

<a id="s-cpt-04"></a>

### US-CPT-04 · Quotations and orders — In progress (75%)

As the customer, I want quotations and orders: accept a quotation with typed-name signature and PO number, decline or ask changes; staff make the sales order in one click; order status with delivered and pending; order again.

Done when:

- The customer sees approved quotations of the last year with lines, total, terms and valid-till date.
- **Accept**: the person's full name typed as signature (at least 3 letters) and their PO number. **Decline** needs a reason; **Ask for Changes** says what to change. Only while the quotation is open and valid. After changes are asked, the customer may answer again (for example accept the revised one).
- Staff see answers in CPQ1. **Make Sales Order** makes the order from the quotation's open lines with the customer's PO number as reference (the usual credit and approval checks apply). Once only.
- **Your Orders**: sales orders with each line's ordered, done (delivered or invoiced) and still to come.
- **Order Again** from an order: the customer sets quantities; staff **Send Quotation** (same items at the last rates, valid 15 days) or **Decline** with a reason. Up to 10 open requests per customer; the customer may withdraw one.

<a id="s-cpt-05"></a>

### US-CPT-05 · Form 16A, balance confirmations, documents — In progress (75%)

As the customer, I want form 16A, balance confirmations, documents: customer uploads Form 16A, staff book TDS Receivable against the bills; balance confirmation confirm or differ; documents shared and uploaded.

Done when:

- The customer gives: financial year (2026-27), quarter, certificate number, TAN (checked), section, amount paid, TDS, and the TDS on each open bill; attaches the certificate (PDF or picture up to 5 MB, type checked from the file).
- The TDS put on bills cannot exceed the certificate or a bill's due amount. A certificate number once per customer.
- Staff (CPF1) view the file, check it against Form 26AS / AIS, then **Book**: journal Dr TDS Receivable, Cr the customer against those bills (capped at what is due then, the rest on account), or **Reject** with a reason the customer sees.

<a id="s-cpt-06"></a>

### US-CPT-06 · Disputes — In progress (75%)

As the customer, I want disputes: dispute on an invoice (reason, amount), conversation, disputed bill out of reminders, resolve with credit note or reject.

Done when:

- From an open invoice the customer chooses **Dispute**: what is wrong (short supply, rate or discount, damaged, quality, GST or tax, billed twice, not ordered, other), the amount in question (up to the invoice total) and the details. One open dispute per invoice; numbered DSP/0001.
- While a dispute is open or answered, that bill is left out of payment reminders (reminder list RM01 and the reminder e-mails of SAL-10).
- Both sides write on it. Staff **Send Reply** (status answered), **Resolve** with how it was settled and, if any, the customer's credit note, or **Reject (Bill Stands)** with the reason. The customer may **Withdraw**.

<a id="s-cpt-07"></a>

### US-CPT-07 · One place for other modules — In progress (75%)

As the customer, I want one place for other modules: subscriptions, rental hires and helpdesk tickets in the same sign-in when those modules are on.

Done when:

- **Subscriptions** (SUB-09) and **equipment hires** (RNT-08) show in the same sign-in, with the same requests as on the private link. Each session carries its own portal link; the browser never holds its token.
- **Support** (Helpdesk): the customer's tickets (raised on any channel for this customer), the replies (internal notes never shown), **Raise a Ticket**, **Send Reply**, **It Is Solved**. Up to 10 tickets an hour.
- A tab shows only while its module is on for the company.

<a id="s-cpt-08"></a>

### US-CPT-08 · Seller side and module — In progress (75%)

As the customer, I want seller side and module: portal inbox, sign-ins, online payments, quote answers, disputes, Form 16A, confirmations, documents, activity log, settings; module customerportal on/off.

Done when:

- **CPI1 Portal Inbox**: customers signed up and active in 30 days, payments in 30 days, and what waits: quotation answers, reorder requests, open disputes, Form 16A to book, differing balances, payments whose receipt did not post, new uploads. Enter opens the screen.
- **CPL1 Portal Activity**: last 500 actions with customer, person, what and reference.
- **CPG1 Portal Settings**: portal open, pay online, quotations, sales orders, disputes, Form 16A on or off; welcome note; gateway (test or Razorpay key id, key secret and webhook secret kept sealed, never shown again); the bank or gateway account money lands in; charges ledger; test charges %; smallest payment; the webhook URL to give the gateway.
- Module **Customer Portal** (customerportal, needs Sales) in the Console: when off, the menu group goes, /api/cportal answers 403 and the customer pages answer 404. In the Trading, Services and Rental sets.
- The private link page of SAL-13 (CPT1, made in PRT1 "Customer Links") stays as it was.

## 4.10 Appointments

<a id="s-apt-01"></a>

### US-APT-01 · Appointment types, staff hours and resources — In progress (50%)

As the sales manager, I want appointment types, staff hours and resources: appointment types with duration, buffers before and after, price with GST rate and SAC, linked service item, pay online (none, optional, required), place (office, online, customer site), group seats, who gives it (customer picks, round-robin, least busy), notice and how far ahead, questions to ask; staff weekly hours per day with breaks, time off; rooms and equipment with how many at once.

Done when:

- Acceptance points to be written in the spec.

<a id="s-apt-02"></a>

### US-APT-02 · Free times that respect HR leave, holidays, shifts and rooms — In progress (50%)

As the sales manager, I want free times that respect HR leave, holidays, shifts and rooms: free start times per day from staff hours (or the HRMS shift and roster when no own hours), less approved leave, holidays, weekly offs, time off, planned shifts on other work, existing bookings with buffers and resources in use; slot step; notice and booking window; group seats left.

Done when:

- Acceptance points to be written in the spec.

<a id="s-apt-03"></a>

### US-APT-03 · Public booking page and the customer's own link — In progress (50%)

As the sales manager, I want public booking page and the customer's own link: booking page #/book/<key> with no sign-in: choose the appointment, the person, a day with free times and a time; questions; mobile or e-mail; spam guard (hidden field, per-mobile and per-minute limits); confirmation link #/my-booking/<token> to see, pay, move or cancel up to the cut-off hours.

Done when:

- Acceptance points to be written in the spec.

<a id="s-apt-04"></a>

### US-APT-04 · WhatsApp and e-mail confirmations and reminders — In progress (50%)

As the sales manager, I want whatsApp and e-mail confirmations and reminders: confirmation, moved and cancelled messages by WhatsApp (shared WhatsApp service, purpose "appointment") and e-mail; reminders at set hours before (default 24 and 2), each sent once and logged; staff told of new and changed bookings; send again from the desk.

Done when:

- Acceptance points to be written in the spec.

<a id="s-apt-05"></a>

### US-APT-05 · Pay while booking, receipt and GST invoice — In progress (50%)

As the sales manager, I want pay while booking, receipt and GST invoice: online payment through the customer-portal gateway (Razorpay or test), required or optional; signed webhook with amount check and de-duplication; unpaid required bookings let go after 30 minutes; paid amount posted as a receipt on account to the customer ledger; GST invoice from the service item after the visit.

Done when:

- Acceptance points to be written in the spec.

<a id="s-apt-06"></a>

### US-APT-06 · Front desk, calendar and reports — In progress (50%)

As the sales manager, I want front desk, calendar and reports: today at the desk (check in, done, no-show, move, cancel with reason), calendar by staff and week or day, bookings list with filters and CSV, new booking at the counter for a customer or walk-in; reports by type, staff and day with no-show rate and value.

Done when:

- Acceptance points to be written in the spec.

<a id="s-5"></a>

# 5 Tenders

## 5.1 Government tenders

<a id="s-gem-01"></a>

### US-GEM-01 · Tender profile and settings — In progress (75%)

As the tender executive, I want tender profile and settings: udyam number and size (micro, small, medium), owner category (general, SC/ST, women), DPIIT startup number and validity, Make in India class (Class-I 50%+ local content, Class-II 20-50%, non-local) and local content %, GeM seller ID, years of past supply, turnover by financial year (average of the last three is used for eligibility). Days and rates: CRAC due days after delivery (10), payment due days after CRAC (10), LD % per week (0.5) and cap (10%), RBI bank rate for MSMED Act interest, default margin for price build-up.

Done when:

- Acceptance points to be written in the spec.

<a id="s-gem-02"></a>

### US-GEM-02 · Tender finder, paste import and watch-lists — In progress (75%)

As the tender executive, I want tender finder, paste import and watch-lists: tenders from GeM, CPPP (eprocure), state e-procurement, PSU, defence and railway portals are typed in or pasted from the portal search results or Excel (columns read by header name: Bid No, Title, Department, Value, EMD, Due Date, Opening Date, Link, Portal). A row already entered (same portal and bid number) is skipped; bad rows are listed by row number. Each tender is scored 0-100 against active watch-lists (keywords 60, state 15, portal 10, value band 15; no keyword hit = 0) and the lists it matches (50+) are shown; "Score again" re-ranks open tenders after a watch-list changes. New matches.

Done when:

- Acceptance points to be written in the spec.

<a id="s-gem-03"></a>

### US-GEM-03 · Bid register: stages, dates, corrigenda, tasks, go/no-go — In progress (75%)

As the tender executive, I want bid register: stages, dates, corrigenda, tasks, go/no-go: each tender moves new, evaluating, preparing, submitted, technical opened, financial opened, reverse auction, then won or lost (or no-go, cancelled); only allowed moves are offered. Pre-bid meeting, query date, due and opening times (IST); a corrigendum records what changed and moves the due date, keeping the old one. Tasks with assignee and due date. Go/no-go: weighted marks out of 5 on six standard criteria (fit, eligibility, price, buyer pays on time, location, competition), 60% and over suggests go.

Done when:

- Acceptance points to be written in the spec.

<a id="s-gem-04"></a>

### US-GEM-04 · Bid preparation: checklist, eligibility, price build-up — In progress (75%)

As the tender executive, I want bid preparation: checklist, eligibility, price build-up: standard checklist filled from the library: the latest document of each kind valid on the due date is attached and ticked (GST, PAN, Udyam, CA turnover certificate, ITRs, experience, OEM authorisation, Make in India certificate, ISO) plus technical and price bid lines. Eligibility: average turnover and years of experience against what the tender asks (relaxed for startups when the tender says so), Make in India class, every required document valid on the due date. Price build-up: lines of qty x unit cost, freight, other costs, margin %, GST; break-even, quoted price and the margin it leaves.

Done when:

- Acceptance points to be written in the spec.

<a id="s-gem-05"></a>

### US-GEM-05 · EMD and bid security — In progress (75%)

As the tender executive, I want eMD and bid security: eMD given online/NEFT, by DD, FDR or bank guarantee, exempt (Udyam micro/small or DPIIT startup, where the tender allows: GFR 2017 rule 170) or a bid security declaration. Money paid is booked by payment voucher (EMD and Security Deposits Dr, bank Cr). Close as refunded (receipt voucher back to the bank), forfeited (journal to EMD and Security Forfeited) or adjusted into the performance security of the order won. A bank guarantee is made in Treasury (LCs and Guarantees, LG01) with margin and commission when Treasury is on, and closed there. Register shows money blocked, EMDs to get back (bid l.

Done when:

- Acceptance points to be written in the spec.

<a id="s-gem-06"></a>

### US-GEM-06 · Results, reverse auction and competitors — In progress (75%)

As the tender executive, I want results, reverse auction and competitors: bid opening results: every bidder with price, technically qualified or not, MSE; ranks worked out (qualified only, equal prices share a rank), our rank and L1 saved. MSE purchase preference (within L1 + 15% when L1 is not an MSE: may match L1 and get up to 25%) and Make in India preference (Class-I within L1 + 20%) shown. Reverse auction rounds: our price only comes down. Won or lost with a reason (price, technical, eligibility, late, cancelled by buyer). Competitor register built from results: bids met, times L1, average price against ours.

Done when:

- Acceptance points to be written in the spec.

<a id="s-gem-07"></a>

### US-GEM-07 · GeM orders, LOAs and work orders — In progress (75%)

As the tender executive, I want geM orders, LOAs and work orders: orders won (GeM contract, letter of award, work order, purchase order, rate contract) with buyer, customer ledger, items, consignees with their own delivery dates, performance security % and LD terms. Recording an order from a tender marks the tender won. "Make Sales Order" creates the sales order in Sales from the order lines (every line linked to a stock item). Consignee invoices are picked from the buyer's sales invoices or typed in; late delivery and LD are worked out per invoice.

Done when:

- Acceptance points to be written in the spec.

<a id="s-gem-08"></a>

### US-GEM-08 · Performance security (PBG, ePBG) — In progress (75%)

As the tender executive, I want performance security (PBG, ePBG): performance bank guarantee, GeM ePBG or cash security deposit for each order (amount defaults to the order's % of value), validity and claim period; made in Treasury as a bank guarantee when Treasury is on; released after the warranty or invoked by the buyer (Treasury books the invocation).

Done when:

- Acceptance points to be written in the spec.

<a id="s-gem-09"></a>

### US-GEM-09 · CRAC and government payments — In progress (75%)

As the tender executive, I want cRAC and government payments: every consignee invoice moves to delivered, CRAC (consignee receipt and acceptance certificate, due 10 days after delivery; auto-CRAC can be ticked), payment due (10 days after CRAC) and paid. Payment received with GST TDS (2% of taxable value under s.51 when the contract is over 2.5 lakh, suggested), income-tax TDS, LD (suggested from the delay) and other deductions; the receipt voucher settles the invoice bill-wise (bank, GST TDS Receivable, TDS Receivable, Liquidated Damages, Deductions by Government Buyers Dr; buyer Cr). Undo cancels the receipt. Totals and an ageing by buyer for each stag.

Done when:

- Acceptance points to be written in the spec.

<a id="s-gem-10"></a>

### US-GEM-10 · Bid document library, dashboard, reports and alerts — In progress (75%)

As the tender executive, I want bid document library, dashboard, reports and alerts: library of bid papers with number, issue and expiry dates and the file (up to 5 MB). Dashboard: open bids, due in 7 days, submitted value, win rate, EMD blocked and to get back, CRAC and payments overdue, new matches, documents to renew. Reports: win rate and value by buyer, category, value band and portal; loss reasons; month by month. Alerts (in the common Alerts list): bids due within 3 days, CRAC overdue, payments overdue after CRAC, EMDs to get back, documents expiring within 15 days, new matching tenders. Switching the Tenders module off hides menus, answers 403 on its API and drops its .

Done when:

- Acceptance points to be written in the spec.

<a id="s-6"></a>

# 6 Purchase

## 6.1 Purchase

<a id="s-pur-01"></a>

### US-PUR-01 · Purchase requests and orders with approvals — In progress (75%)

As the purchase manager, I want purchase requests and orders with approvals: request, approve and raise purchase orders.

Done when:

- PO01, numbered PO/26-27/0001. Rates and GST worked out as on the bill.
- Setting "Purchase orders needing approval above" (Purchase section, 0 = off). An order above it waits as "Awaiting approval"; only the owner can approve, and goods cannot be received against it until then. Approver and time are kept in the audit trail.
- Pending quantity per line: ordered less received on GRNs less billed directly from the order. Short close with a reason; cancel only if nothing was made from it.

<a id="s-pur-02"></a>

### US-PUR-02 · Goods receipt note (GRN) — In progress (75%)

As the purchase manager, I want goods receipt note (GRN): record goods received against the order.

Done when:

- GR02, numbered GRN/26-27/0001, with the supplier's challan number. Made from an approved purchase order (cannot receive more than pending) or on its own.
- Stock comes in on the GRN date at the order rate. When the supplier's bill is entered against the GRN (PI01 pulls its lines), stock is revalued to the bill rate and does not come in twice. If that bill is cancelled, the GRN goes back to the order rate.
- Cancelling a GRN (only if not yet billed) takes the stock out again.

<a id="s-pur-03"></a>

### US-PUR-03 · Purchase invoices and bills — Built

As the purchase manager, I want purchase invoices and bills: enter supplier bills with GST and TDS.

Done when:

- Supplier bill number is required; the same bill number of the same supplier cannot be entered twice in a financial year.
- Input CGST + SGST when the supplier is in our state, IGST otherwise.
- Posting: Purchase Dr taxable, Input CGST/SGST/IGST Dr, supplier Cr total (a new bill under the supplier's bill number), Round Off. Stock comes in at the taxable value (cost).

<a id="s-pur-04"></a>

### US-PUR-04 · Landed cost — In progress (75%)

As the purchase manager, I want landed cost: spread freight, duty and charges over item cost.

Done when:

- Freight, packing, insurance and similar charges can be typed under the items on a purchase bill or sales invoice, each to its own ledger (an expense ledger on a bill; income or expense on an invoice).
- They are part of the value of supply (CGST Act section 15(2)(c)) and taxed at the rate of the main goods (highest rate on the document) unless a rate is given. They appear in the invoice print and in the HSN summary under the main goods' HSN.
- On a purchase bill a charge marked "Add" goes into the stock cost of the goods, split by value or quantity. If the bill was made from a goods receipt, the receipt's stock takes the cost.
- Returns (credit and debit notes) carry goods lines only, not the charges.

<a id="s-pur-05"></a>

### US-PUR-05 · Import bill of entry — In progress (75%)

As the purchase manager, I want import bill of entry: record imports with customs duty and IGST.

Done when:

- **Basic Customs Duty (BCD)** = assessable value × BCD rate.
- **Social Welfare Surcharge (SWS)** = 10% of BCD, unless the line is marked exempt.
- **IGST** = (assessable value + BCD + SWS) × IGST rate. Compensation cess, if any, is worked out on the same base.
- Dr **Customs Duty on Imports** (under Purchase Accounts) for BCD + SWS.
- Dr **Input IGST** (and **Input Cess**) for the tax paid.
- Cr the bank it was paid from, or **Customs Duty Payable** if not paid yet.

<a id="s-pur-06"></a>

### US-PUR-06 · MSME 45-day payment tracking — In progress (75%)

As the purchase manager, I want mSME 45-day payment tracking: udyam flag on suppliers, due dates, 43B(h) report.

Done when:

- **Supplier flag.** A supplier ledger (LD01) carries its MSME type (micro, small or medium) and Udyam number.
- **Payment limit.** A micro or small supplier must be paid within 15 days, or up to 45 days where there is a written agreement (MSMED Act s.15).
- **Payables Ageing (AR02).**
- **Compliance Radar.** Warns 7 days before an MSME bill reaches its limit, and flags bills already past it.
- **Interest on Overdue (IN01).** Works out the interest owed on delayed MSME payments: three times the RBI bank rate, compounded monthly (s.16). It can post that interest as an expense.

<a id="s-pur-07"></a>

### US-PUR-07 · Vendor portal — In progress (75%)

As the purchase manager, I want vendor portal: suppliers see orders and payments, upload invoices.

Done when:

- what the business owes it, bill by bill, with payments made on account shown separately;
- purchase orders from the last year (approved ones only), with items, quantities and delivery dates;
- the bills the business has booked (by the supplier's bill number) and the payments made to it;
- the invoices it sent and their status (received, booked, or returned with the reason);
- its onboarding documents and which ones are still needed.
- **Send an invoice**: number, date, total, optional purchase order, and the file (PDF/JPG/PNG/WEBP, at most 5 MB). A returned invoice can be
- **Send a document**: GST certificate, PAN, cancelled cheque, Udyam, agreement, ISO or other, with an optional expiry date.

<a id="s-pur-08"></a>

### US-PUR-08 · Vendor management — In progress (75%)

As the purchase manager, I want vendor management: vendor onboarding, documents and performance.

Done when:

- its onboarding status: New, Documents received, Approved or Blocked;
- its documents, with the missing ones named and expired ones counted;
- its GST filing score (AI-08 supplier score from GSTR-2B);
- its open purchase orders, and the invoices it has sent in.
- PAN, GSTIN and MSME details;
- performance over the last 12 months: bills, value, returns and their %, and late deliveries (goods receipt after the PO's delivery date);
- a profile to edit: status, category, contact person and notes;
- its documents: view, mark checked, remove or upload;
- the link to its own page (PUR-07).

<a id="s-pur-21"></a>

### US-PUR-21 · MSME 45-day tracker with alerts and 43B(h) disallowance — In progress (75%)

As the purchase manager, I want mSME 45-day tracker with alerts and 43B(h) disallowance: due dates per bill, phone reminders before due, traders excluded, year's tax disallowance, MSME Form I.

Done when:

- **Who is covered**: suppliers marked Micro or Small in the ledger, registered on Udyam for manufacturing or services. A supplier registered as a **trader** is outside the rule (Udyam for retail and wholesale trade is for priority lending only); medium enterprises are outside it too. The ledger form now asks what the Udyam registration is for.
- **Due date**: bill date plus the agreed credit days, at most 45; 15 days when nothing is agreed (MSMED Act section 15). Bill-wise suppliers are tracked by bill; others first-in-first-out.
- **MSME Payments (MSM1)**: every open bill with due date, days left, status (In time, Due soon within 7 days, Late) and interest so far at three times the RBI bank rate with monthly rests (section 16; set the bank rate in Company Settings). Supplier checks: suppliers whose MSME status is not known, micro/small without a Udyam number, and traders. "Save as Checked" records what was found on the Udyam portal and the date.
- **Reminders**: the owner and accountant get a phone notification 7, 3 and 1 days before a bill's due date and when it is late (days set in Company Settings › Payables), each only once per bill. Alerts show "due within 7 days" and "beyond 45 days".
- **Tax Disallowance (MSM2)** for a financial year: bills of the year unpaid at year end whose due date has passed are disallowed; bills due after year end are disallowed if not paid by the due date, "Paid in time" if paid by then, and "Pay by due date" while there is still time. Shows the tax it costs at the rate entered (default 25.17%). Disallowed amounts are allowed in the year paid; MSMED interest is never allowed (section 23). Export to Excel for the tax audit report (Form 3CD).
- **MSME Form I (MSM3)**: amounts due beyond 45 days on 30 September and 31 March, by supplier, with the date due since and a reason for delay typed in and kept; due with the MCA by 31 October and 30 April. For companies; others see it for follow-up.

## 6.2 Sourcing

<a id="s-src-01"></a>

### US-SRC-01 · Requests for quotation — In progress (75%)

As the purchase manager, I want requests for quotation: rFQs to several vendors from a purchase request; vendors quote online.

Done when:

- RFQ: number RFQ/0001 onwards, date, quotes wanted by (not before the date), title, items with quantity and specification, terms for suppliers, and the suppliers asked (suppliers or parties marked supplier; a blocked vendor is refused).
- Each supplier gets a private link (#/rfq/<token>, no sign-in). The page shows the items, terms and closing date; the supplier enters a rate and delivery days for each line (blank = cannot supply), freight, other charges, credit days, validity and remarks, or declines. The quote can be changed until the closing date; after it, or once the RFQ is awarded or cancelled, quotes are refused.
- Staff can enter a quote received by mail or phone (marked "entered by us"), add another supplier, or make a new link (the old one stops working). Link views are counted.
- Only the hash of each link is stored.

<a id="s-src-02"></a>

### US-SRC-02 · Quote comparison — In progress (75%)

As the purchase manager, I want quote comparison: side-by-side comparison of rate, terms and landed cost; choose and convert to order.

Done when:

- Side by side for each supplier: rate per line (lowest in bold), basic value = rate x qty, landed = basic + freight + other charges, effective = landed x (1 - credit days x 12% / 365), so longer credit counts in the supplier's favour.
- Ranked L1, L2... on effective cost among suppliers who quoted every line.
- Award to one supplier: a purchase order is made at their quoted rates (delivery date from the longest delivery days; freight and credit noted in the narration), through the normal order rules (approval limits, blocked vendors). Awarding anyone but L1 needs a reason, kept with the RFQ and in the edit log.
- Optional: fix the quoted rates as a rate contract until a date.
- An open RFQ can be cancelled.

<a id="s-src-03"></a>

### US-SRC-03 · Rate contracts and vendor contracts — In progress (75%)

As the purchase manager, I want rate contracts and vendor contracts: agreed rates for a period used on orders; contract renewals and expiry alerts.

Done when:

- Rate contract: number RC/0001 onwards, supplier, period, items with agreed rate (per base unit) and optional maximum quantity. Two active contracts with the same supplier cannot fix a rate for the same item in overlapping periods.
- Make Purchase Order from a contract: only while it is in force, at the agreed rates; refused past the maximum quantity (counting all purchase orders to that supplier for the item in the period).
- Bought above contract rate: purchase orders and purchase bills of a period from the contract supplier, for a contract item, at a rate per base unit above the rate in force; shows the extra paid.
- Contract rate lookup: GET /api/sourcing/contract-rate for a supplier, item and date.
- Vendor contract: supplier, what it is for, kind (supply, service, AMC, lease, job work, other), period, value, notice period, renews-itself flag, note. Status: in force; ending soon (within notice + 30 days); give notice now (within the notice period); expired.
- Renew: a new contract from the day after the old one ends (new end date and value), the old one marked renewed. End: marked ended.

<a id="s-7"></a>

# 7 Vendors

## 7.1 Vendor portal

<a id="s-vpt-01"></a>

### US-VPT-01 · Supplier logins — In progress (75%)

As the supplier, I want supplier logins: supplier staff sign in with their own e-mail and password (invited by a one-time link); the supplier's admin adds colleagues; lockout after wrong tries.

Done when:

- The buyer invites a person at a supplier (supplier ledger, name, e-mail). They get a one-time link (7 days) to set their password: 10 or more characters with letters and numbers. Only hashes of links, passwords and sessions are stored.
- The supplier signs in at #/vendor with e-mail and password. Someone who supplies more than one company of the same business chooses the company. 5 wrong passwords lock the login for 15 minutes. A session lasts 12 hours and ends after 60 minutes idle.
- A supplier login is not a staff login: it opens only /api/vp/*, and only for its own supplier ledger.
- The first person is the supplier's administrator and can add up to 10 colleagues (they get their own links) and remove them. The buyer can disable or re-enable any login (this ends its sessions) and make a new link.

<a id="s-vpt-02"></a>

### US-VPT-02 · Order acceptance and dispatch notices — In progress (75%)

As the supplier, I want order acceptance and dispatch notices: suppliers accept or decline purchase orders with a promised date and send dispatch notices (invoice, vehicle, LR, e-way bill, quantities) that the buyer receives into a goods receipt.

Done when:

- Approved purchase orders of the last year are shown with each line's ordered, received and in-transit quantity.
- The supplier accepts an open order with the date they promise to deliver by (today or later), or declines it with a reason. The answer can be changed until goods are on the way.
- A dispatch notice (ASN/0001) gives the dispatch date (today or the last 30 days), expected arrival, invoice number, vehicle, transporter, LR and e-way bill (12 digits), and the quantity per line. It cannot exceed what is still to come: ordered - received - on notices still in transit. A notice not yet received can be cancelled.
- On ASN1 the buyer receives a notice with the quantities actually received (and godown): a goods receipt is made against the purchase order, quantities capped at what is still pending on the order.

<a id="s-vpt-03"></a>

### US-VPT-03 · Bills, payments and balance confirmation — In progress (75%)

As the supplier, I want bills, payments and balance confirmation: suppliers send invoices and see bills booked with TDS, paid and pending with MSME due dates, payments with remittance advice, statement, and confirm or dispute balances.

Done when:

- The supplier sends an invoice (number, date, total, PDF or photo up to 5 MB); it appears in VUP1 Bills from Vendors to be booked. The same number cannot be sent twice unless rejected.
- Bills booked to the supplier (purchase invoices and journals crediting the supplier, last 400 days) show the amount, TDS deducted on that bill, paid, pending, due date and status (due, part paid, overdue, paid).
- Due date: the bill's own due date; else for a micro or small enterprise (MSMED Act s.15) the agreed credit days but never more than 45 days, or 15 days with no agreement; else the credit days.
- Payments show the amount, bank UTR and mode when paid through e-payments, and a remittance advice: the bills settled with the amount and each bill's TDS, plus any amount on account.
- Statement for any period from the supplier's side: billed, paid/adjusted and running balance (what we owe them).
- The buyer asks for a balance confirmation as on a date (all suppliers on the portal or chosen ones). The supplier confirms, or gives their figure and what makes the difference; BCF1 shows our figure, theirs and the difference.

<a id="s-vpt-04"></a>

### US-VPT-04 · Queries and change requests — In progress (75%)

As the supplier, I want queries and change requests: suppliers raise queries the buyer answers; bank, contact and MSME changes wait for the buyer's approval, a bank change with a cancelled cheque.

Done when:

- A supplier raises a query (VQ/0001) about a payment, bill, order, TDS or other, with a reference; the buyer answers on VQ01; either side can close it. At most 20 open queries per supplier.
- Bank account, contact/address and MSME (type and Udyam number) changes are requests: nothing changes in the ledger until approved on VCR1. One pending request of each kind.
- A bank change needs account number (6-18 digits), IFSC, holder and a cancelled cheque or bank letter; only the owner or accountant can approve it, after which the account is saved on the supplier ledger (used for e-payments) and the cheque marked verified. The supplier sees only the last 4 digits.
- Every approval keeps the earlier details on the request and in the edit log.

## 7.2 Vendor management

<a id="s-vms-01"></a>

### US-VMS-01 · Supplier registration and onboarding — In progress (75%)

As the purchase manager, I want supplier registration and onboarding: open registration link and personal invites; questionnaire, GSTIN/PAN/Udyam/bank checks, duplicates by PAN, GSTIN or bank account, documents, code of conduct and related-party declaration; 1-3 approval steps by different people; send back for corrections; approval makes the supplier ledger, vendor profile, documents and portal login.

Done when:

- **Links.** One open registration link per company (for the website or WhatsApp; valid 180 days; a new one stops the old one) and personal invites for a named firm (valid 30 days, used once). Links can be withdrawn. No sign-in is needed to register.
- **Form.** Firm, constitution, contact person, 10-digit mobile, e-mail (required: orders and payment advice go there), address, GSTIN, PAN (taken from the GSTIN if not given), Udyam number with micro/small/medium, categories supplied (from the company's list), products, last year's turnover, years in business, capacity, certifications, client references, bank account (holder, number, IFSC, bank, branch), documents (GST certificate, PAN, cancelled cheque, Udyam certificate, ISO, other; PDF or photo up to 2 MB; expiry date for Udyam and ISO), acceptance of the code of conduct and a related-party / conflict-of-interest declaration. Up to 30 applications an hour per company; one open application per mobile, GSTIN or PAN.
- **Status link.** The supplier gets its own link showing the steps done and waiting. If the application is sent back, the same link shows the form filled in to correct and send again.
- **Checks shown to the approvers:** GSTIN check character; PAN inside the GSTIN; state against the GSTIN; mobile format; Udyam format and type (micro/small get the 45-day note); bank account digits, IFSC format and the account holder's name against the firm's name (words in common); an existing supplier with the same GSTIN, PAN or bank account; another open application with the same mobile, GSTIN, PAN or bank account; related party declared; code of conduct accepted; documents missing (GST certificate only if registered, Udyam certificate only if MSME).
- **Approvals.** Setting: 1 step (owner or accountant), 2 steps (purchase check by purchase/accountant/owner, then finance approval by accountant/owner; the default) or 3 steps (then owner). Each step must be a different person from the earlier steps. Failed checks block a step unless "approve despite the checks" is ticked with a reason (kept in the history). A supplier already in the books with the same GSTIN, PAN or bank account cannot be approved again at all. Send back needs what to correct; reject needs a reason.
- **Last approval** makes the supplier ledger under Sundry Creditors (bill-wise, GSTIN, PAN, state, MSME type and Udyam number, contact, bank, credit days: 45 by default for micro and small, and never more than 45 for them, MSMED Act s.15), the vendor profile marked approved with its categories, copies the documents to the vendor's documents as verified, and, unless unticked, makes the supplier's portal login and invite for the e-mail given.
- **Settings:** approval steps, the categories offered and the code of conduct text.
- Every step is in the edit log and in the application history.

<a id="s-vms-02"></a>

### US-VMS-02 · Supplier compliance and risk — In progress (75%)

As the purchase manager, I want supplier compliance and risk: categories and approved vendor list; documents expired, expiring and missing; documents asked of the supplier and uploaded from its portal login; yearly re-KYC review; GSTIN status as seen on the GST portal; risk rating with reasons and override; a blocked supplier cannot be paid.

Done when:

- **Every supplier** (Sundry Creditors, or a party marked supplier) is listed with:
- **Risk points**:
- **GSTIN status.** The buyer searches the GSTIN on the GST portal and records active, suspended or cancelled, with the date. This is practice mode until a GSP is connected for live lookups.
- **Re-KYC review.** The outcome is all fine (next review in a year), issues to follow up (next in 90 days, note needed) or block. Only the owner or accountant can block. A block marks the vendor blocked with the reason, and takes it off the approved vendor list.
- **Documents asked.** The buyer asks for a document, for example a renewed Udyam or ISO certificate, with a note. The supplier sees it in the Documents tab of its portal login and uploads the file, with its valid-till date. Already-expired files are refused. The file reaches the vendor's documents as unverified, and the buyer marks it verified. Only one open request is allowed per kind, and a request can be withdrawn.
- **Categories and approved vendor list.** A supplier is given categories from the company's list, each approved or not. VAL1 lists the approved suppliers for each category, with their risk, GST score, purchases and re-KYC date. A blocked supplier cannot be put on the list.
- **Payments.** A payment voucher that pays a blocked supplier is refused until the block is lifted in VE01. E-payment batches are made from payment vouchers, so they are covered too.

<a id="s-vms-03"></a>

### US-VMS-03 · Supplier invoice integration — In progress (75%)

As the purchase manager, I want supplier invoice integration: supplier raises its invoice from an open PO on the vendor portal (PO flip) or sends its e-invoice JSON / signed QR; buyer imports e-mailed e-invoices; checks on our GSTIN, seller GSTIN, IRN, totals, tax split, PO lines and duplicates; booked into a purchase bill taking the GRN quantity first, then the PO.

Done when:

- **PO flip (supplier side).** On its portal login the supplier sees every open, approved purchase order with the quantity still left to bill on each line. It picks an order, enters the quantity it is billing on each line and its own invoice number and date. Rates, discounts, HSN and GST rates come from the PO, so the invoice matches our books. It can attach the invoice PDF or photo (up to 5 MB).
- **E-invoice (supplier side).** The supplier can also send the e-invoice it generated on the IRP: the JSON file, or the text of the signed QR code. Number, date, IRN, items and totals are read from it. It can be sent with a PO (the lines are then billed against the PO) or on its own.
- **Import (buyer side).** E-invoices that come by e-mail are pasted or chosen as a file in VIN2. The supplier is found by the seller GSTIN, or chosen by hand. **Read** shows what was read before importing.
- **Left to bill** on a PO line is the ordered quantity, less what bills already took from it (directly or through its GRNs), less what other supplier invoices still waiting hold. A supplier cannot bill more than that.
- **Numbering.** Each one gets our reference SIV/0001, SIV/0002, ...

<a id="s-vms-04"></a>

### US-VMS-04 · Three-way match and payment hold — In progress (75%)

As the purchase manager, I want three-way match and payment hold: each purchase bill line matched to its PO (rate, quantity ordered) and GRNs (quantity received) with tolerances; exceptions put the bill on payment hold; a payment against a held bill is refused; release by owner/accountant with a note; holds by hand released by another person.

Done when:

- Every posted **purchase bill** is matched line by line:
- **Exceptions**:
- **Settings** (owner or accountant), per company:
- **When it runs**:
- **Payment hold**:
- **Release**:
- Every hold and release goes to the audit trail. Both lists export to Excel (CSV).

<a id="s-vms-05"></a>

### US-VMS-05 · Tenders — In progress (75%)

As the purchase manager, I want tenders: single and two-envelope sealed tenders bid from the vendor portal; invite by name or approved category; EMD with MSE exemption; questions and corrigenda to all bidders; opening by one to three people after the opening time; technical then price evaluation; L1 with credit-adjusted cost; award to PO.

Done when:

- **Tender** (TND/0001...): title, scope, items with quantity and specification, terms, closing date and time for bids, opening time (not before closing), EMD amount, and how many people must open it (1, 2 or 3).
- **Bidders**: suppliers invited by name, and on publishing, all suppliers approved for a chosen category (Approved Vendor List, VMS-02). Blocked suppliers are left out. A draft can be changed; once published it changes only through a corrigendum. Publishing needs the closing time at least an hour away.
- **EMD (bid security)**:
- **Questions and corrigenda**:
- **Sealed bid (supplier side)**:
- **Opening**:
- **Comparison**: the same as RFQs (SRC-02).
- **Award**:
- **Supplier's view**: its own bid only, never others' prices; its result (awarded, not awarded, not qualified with the reason, cancelled).
- **Cancel**: any time before the award, with a reason the bidders see.

<a id="s-vms-06"></a>

### US-VMS-06 · Reverse e-auctions — In progress (75%)

As the purchase manager, I want reverse e-auctions: live reverse auctions from the vendor portal: ceiling, minimum decrement on own last bid, rank to bidder (lowest price only if allowed), ties by time, auto-extension against sniping, append-only bid history, start from a tender's qualified bidders, award at the winner's last rates to a PO.

Done when:

- **Auction** (AUC/0001...): items and quantities (the lot), ceiling (the highest lot total accepted), minimum decrement (% or ₹), start and end time (at least 10 minutes apart), auto-extension minutes and the most extensions, and whether bidders may see the lowest price.
- **After a tender**: an auction can follow a tender whose bids are opened. It takes the tender's lines and its qualified bidders (all bidders who bid, for a single-envelope tender). Awarding the auction also closes the tender as awarded.
- **Bidders**: at least two invited suppliers. Blocked suppliers are refused. Bidders can be added until it starts. Publishing needs a start time in the future.
- **Bidding** (supplier side, live):
- **Ranking**: each bidder's latest bid counts. Lowest total first. An equal total ranks behind the bid made earlier.
- **Auto-extension**: a bid in the last N minutes moves the end to N minutes after that bid, up to the most extensions set. This stops last-second sniping.
- **History**: every bid is kept with its time and who placed it. Bids cannot be changed or deleted, even in the database (trigger).
- **Buyer's board (VEA1)**: ranking with names, saving against the ceiling, bid history, and who has not bid. It refreshes every 3 seconds while live.
- **Award** after the end:
- **Cancel**: before the award, with a reason the bidders see. Every step goes to the audit trail.

<a id="s-vms-07"></a>

### US-VMS-07 · Payment runs — In progress (75%)

As the purchase manager, I want payment runs: proposal of supplier bills due (MSME at most 45 days and first, overdue, due), held bills and blocked suppliers out, advances set off, cash limit; maker-checker approval makes one payment per supplier and the e-payment batch; supplier sees scheduled payments in the portal.

Done when:

- **Proposal**: every bill-wise supplier ledger (Sundry Creditors, or a party marked supplier) and its pending bills, as in bill-wise outstanding.
- **Run** (PR/0001...): the proposal is saved for approval with the payment date, bank and mode (NEFT, RTGS, IMPS). Bills can be left out or put back while it is waiting. Held or blocked bills cannot be put back.
- **Approval (maker-checker)**: an owner or accountant other than the person who made the run approves it. Then:
- **Supplier's view**: in its portal login, under Payments, "Payments Scheduled" shows each bill in an approved run: the amount, advance set off, date, and status (with the bank, paid with UTR, returned).
- Every run and approval goes to the audit trail. The run exports to Excel (CSV).

<a id="s-vms-08"></a>

### US-VMS-08 · Early-payment discounts — In progress (75%)

As the purchase manager, I want early-payment discounts: dynamic discounting: supplier asks in the portal to be paid a bill early for a discount at the buyer's yearly rate for the days gained; held and blocked never offered; approval pays bill less discount, books discount income, e-payment batch; monthly budget; decline with reason.

Done when:

- **Settings** (owner or accountant):
- **Supplier side**:
- **Buyer side** (owner or accountant): VED1 lists the requests. Each one can be:
- **Summary**: requests waiting, money paid early, discount earned, average days early, budget left this month. The list exports to Excel (CSV).
- Every request and decision goes to the audit trail.

<a id="s-vms-09"></a>

### US-VMS-09 · Supplier performance — In progress (75%)

As the purchase manager, I want supplier performance: scorecard per supplier from POs, GRNs, receipt inspections, matched bills and tenders (on time, in full, quality, price, response; weights 30/20/30/10/10, grades A-D); corrective action requests answered by the supplier in its portal, sent back or closed; announcements by category with read receipts; supplier sees its own score and debit notes.

Done when:

- A measure with no data is left out, and the other weights are scaled up to 100.
- Grade: A 85 and above, B 70 and above, C 50 and above, else D.
- Clicking a supplier shows its late deliveries (GRN, PO, days late), rejections at inspection, and corrective action requests.
- Exports to Excel (CSV).

<a id="s-vms-10"></a>

### US-VMS-10 · Payables dashboard — In progress (75%)

As the purchase manager, I want payables dashboard: accounts payable at a glance: owed, overdue, ageing by due date, cash needed by week, DPO, purchases and payments by month, top suppliers and spend by category, MSME 45-day bills at risk, payment holds, goods received not billed and billed before receipt, work waiting.

Done when:

- **We owe**: total owed to suppliers (credit balances of Sundry Creditors), how many suppliers, and advances paid to suppliers shown apart.
- **Overdue** and **ageing by due date**: Not due, 0–30, 31–60, 61–90, 91–180, over 180 days, the same figures as the Payables Ageing report (AP01).
- **Cash needed**: overdue now, then the bills falling due in each of the next four weeks. A button opens Payment Runs (VMS-07).
- **DPO** (days payable outstanding) = what we owe ÷ net purchases of the last 365 days × 365. Net purchases = supplier credits on purchase bills less debit notes. Not shown when there are no purchases.
- **Purchases and payments by month**: last 6 months, from the suppliers' own ledger lines.
- **Top 10 suppliers by spend** (12 months), with share of spend, what we owe each and overdue.
- **Spend by category**: by the categories a supplier is approved in (VMS-02). A supplier in more than one category is split equally; others show as "No category".
- **MSME bills (45-day rule)**: micro and small suppliers' bills past their agreed or 45-day date, and those due in 7 days (same rules as MSME Payments, MSM1; traders are outside the rule).
- **Payment holds**: number and amount of bills on hold (VMS-04).
- **Received, not yet billed (GRNI)**: for each PO line, quantity received on GRNs less quantity billed (bills made from the PO or from its GRNs), valued at the PO rate after discount, before GST. For a month-end provision.

<a id="s-8"></a>

# 8 Helpdesk

## 8.1 Helpdesk

<a id="s-hdk-01"></a>

### US-HDK-01 · Helpdesk tickets and inbox — In progress (75%)

As the support agent, I want helpdesk tickets and inbox: tickets from phone, e-mail, portal, WhatsApp and walk-ins; customer found from mobile or e-mail; views (mine, unassigned, overdue); replies, internal notes, what the customer said; merge; tags, category, team and agent; warranty or AMC cover from the serial; send an engineer (service ticket); customer balance, tickets and invoices on the ticket.

Done when:

- Subject is required. Channel: phone, e-mail, portal, WhatsApp, web form, walk-in, other. Priority low, medium, high, urgent. Type question, incident, problem, service request, complaint.
- Customer: chosen, or found from the caller's mobile or e-mail (an earlier ticket from the same contact, else the e-mail / phone on the customer's ledger).
- Product and serial number: the service module works out the cover (under warranty, under AMC contract, or chargeable) and it is noted on the ticket.
- Numbered HD/0001 onwards (prefix can be changed in Teams and Working Hours). A ticket with an agent starts Open, else New.
- Rules (HDK-03) run first; then a team that assigns automatically picks the agent.

<a id="s-hdk-02"></a>

### US-HDK-02 · SLA policies and working hours — In progress (75%)

As the support agent, I want sLA policies and working hours: working hours by weekday and holidays (or 24x7); SLA policies by priority for one customer, for AMC customers, or default; AMC response time honoured; clock stops while waiting on the customer and due times move on; first response and resolution breaches; escalation to team lead then second level; auto-close of resolved tickets.

Done when:

- From and to time for each weekday (India time); a day with no time is closed. Default Mon to Fri 09:30-18:30, Sat 09:30-14:00. Holidays by date. Or "open all hours" (24x7).
- SLA times count only in working hours: a 2-hour target given at 17:30 on Friday is due 10:30 on Saturday.

<a id="s-hdk-03"></a>

### US-HDK-03 · Assignment, rules and canned replies — In progress (75%)

As the support agent, I want assignment, rules and canned replies: teams with round-robin or least-loaded assignment, members away skipped; rules on new ticket or customer reply (subject words, channel, priority, customer, e-mail domain) that set priority, type, category, team, agent, tags or add a note; canned replies with placeholders and use count.

Done when:

- When: a ticket comes in, or the customer replies. Run top to bottom by order; each rule whose conditions all match does its actions; a later rule sees the earlier rule's changes.
- Conditions: subject or description, subject, channel, priority, type, category, customer, e-mail domain, cover; tests "contains any of" (comma-separated words), "is", "is not".
- Actions: set priority, set type, set category, send to team, assign to, add tag, add internal note. Each run is counted and noted on the ticket.

<a id="s-hdk-04"></a>

### US-HDK-04 · Help centre, customer ticket portal and channels — In progress (75%)

As the support agent, I want help centre, customer ticket portal and channels: public help centre per company (published answers and a form to raise a ticket, bot trap, 5 an hour per contact); private links for customer contacts to follow, answer and mark solved their tickets (customer-wide or own e-mail/mobile, never internal notes); intake address for e-mail and WhatsApp providers (quoted ticket number or the contact's latest open WhatsApp ticket joins it, only from that ticket's contact); replies e-mailed through the company's mail server with a log.

Done when:

- Made in HDP1 (owner or accountant). A new link stops the old one. Can be switched off with the customer links.
- Shows published customer articles (HDK-05) with search, and a Raise a Ticket form: name, e-mail or 10-digit mobile (one needed), subject, details.
- Protection: a hidden field that bots fill is refused; at most 5 web tickets an hour from one e-mail or mobile.
- After sending, the customer gets the ticket number and their private link.

<a id="s-hdk-05"></a>

### US-HDK-05 · Knowledge base — In progress (75%)

As the support agent, I want knowledge base: categories; articles in draft or published, for customers or staff only, with tags; search by words (title, tags, text); views and helpful votes from the help centre; answers suggested on a ticket from its words and used as a reply or note.

Done when:

- Categories in order. Articles: title (unique), text, category, tags, draft or published, for customers and staff or staff only.
- Search matches words in the title (counts most), tags, then the text; common words are ignored.
- Help centre: only published customer articles; opening one counts a view; "Did this help?" Yes / No counted.
- On a ticket, published articles that fit its subject, first message and tags are suggested (staff-only ones too). Use puts the text into a reply, or into a note for a staff-only article.
- Agents (owner, accountant, sales, or helpdesk team members) write articles. Changes go to the audit trail.

<a id="s-hdk-06"></a>

### US-HDK-06 · Satisfaction ratings and helpdesk reports — In progress (75%)

As the support agent, I want satisfaction ratings and helpdesk reports: rating link when a ticket is resolved (e-mailed, or sent by WhatsApp from the ticket), 1 to 5 stars and a comment, also from the customer's own page; low ratings noted on the ticket; reports by date range: volume by day, SLA kept for first response and resolution, median and average times in working hours, by agent, team, channel, priority and category, backlog ageing, satisfaction spread and comments, CSV export.

Done when:

- Switch: Portal and Channels (HDP1) › "Ask for a rating when a ticket is resolved" (on by default).
- When a ticket becomes Resolved, a one-ticket rating link is made (`#/rate/<token>`). With e-mail replies on and a contact e-mail, it is e-mailed with the ticket number in the subject. Links in e-mails use the app address saved from the browser when the settings are changed (or APP_URL).
- From a resolved or closed ticket, "Rating Link" makes a fresh link to send by WhatsApp or SMS; the earlier link stops working.
- The customer picks 1 to 5 stars (arrow keys work) and may add a comment. They can change it later. Ratings are taken for 30 days after the ticket was resolved, and only on resolved or closed tickets.
- A contact with a private link (HLM1) can rate their resolved tickets from that page too.
- Every rating adds a note to the ticket; 1 or 2 stars is marked "unhappy: follow up".
- The rating shows on the ticket header.

<a id="s-hdk-07"></a>

### US-HDK-07 · Support plans and billing of ticket time — In progress (75%)

As the support agent, I want support plans and billing of ticket time: time logged on tickets into the shared timesheet; support plans with an allowance of hours or tickets per month, quarter, year or term, their own SLA and a rate above the allowance; new tickets join the plan; use per period; invoices for overage and for time-and-material customers at the hourly rate, marking time billed.

Done when:

- Agents log hours on a ticket: date (today by default, never in the future), hours (0.05 to 24), what was done, billable or not.
- The time goes into the same timesheet table as project time (no project, the ticket set). One person cannot log more than 24 hours on a day across projects and tickets.
- Project timesheet screens cannot change or remove ticket time. Billed time cannot be removed unless its invoice is cancelled. Only the owner or accountant can remove someone else's time.

## 8.2 Timesheets

<a id="s-tsh-01"></a>

### US-TSH-01 · Weekly timesheet and timers — In progress (75%)

As the support agent, I want weekly timesheet and timers: grid per person per week across projects and tasks, helpdesk tickets and activities; keyboard entry; 24 h a day and no future days; billed cells locked; running timer logs to the minute; shared with project and ticket billing.

Done when:

- One grid per person per week (Monday to Sunday). Each line is a project (with or without a task), a helpdesk ticket, or an activity such as a meeting, training or leave. The company sets its activities in TSA1.
- Projects are offered only when the Projects module is on, and tickets only when Helpdesk is on. Closed projects and merged tickets cannot take time.
- Cells take 0 to 24 hours in steps of 0.05 (3 minutes). A day cannot pass 24 hours, and future days cannot be filled.
- Arrow keys and Enter move between cells; Ctrl+S saves.
- Saving replaces that person's entries for a changed line and day with one entry, keeping the notes. Billed cells are locked. A line left out of the grid is cleared.
- Activities are never billable. Project and ticket time is billable unless marked otherwise.
- All time goes into the same timesheet as project billing and ticket billing (HDK-07), so it shows on the project and the ticket too.
- Timer: one running timer per person, on any line, with a note. Stop logs the time on the day it started, rounded to 3 minutes (at least 3 minutes, at most 24 hours). Starting a new timer stops and logs the old one; Discard drops it.
- The owner, accountant and the named approver can open anyone's week to read it.

<a id="s-tsh-02"></a>

### US-TSH-02 · Submit and approve timesheet weeks — In progress (75%)

As the support agent, I want submit and approve timesheet weeks: submit a week; approver approves or sends back with a note; submitted and approved weeks locked across the grid, tickets and projects; not their own; who has not submitted last week; activities, expected hours and approver settings.

Done when:

- A person submits a week from its Friday on, if it has time. With approvals switched off, it is approved at once.
- A submitted or approved week is locked everywhere: the weekly grid, time on tickets, and project timesheets all refuse changes for that person and week.
- The owner, the accountant and the named approver see every week. They approve a submitted week, or send it back with a note saying what to correct; an approved week can be reopened the same way. Nobody but the owner approves their own week.
- A week sent back opens again for changes, and the person submits it again.
- "Last Week Not Done" lists people who logged time in the last 8 weeks and either have not submitted last week or logged fewer than the expected hours.
- Settings (owner or accountant): activities, expected hours a week (default 45), whether weeks need approval, and the approver.

<a id="s-tsh-03"></a>

### US-TSH-03 · Utilisation — In progress (75%)

As the support agent, I want utilisation: available, logged, billable and non-billable hours per person, logged and utilisation %, by project, customer and activity, cost of time for owner and accountant, CSV.

Done when:

- Date range: the last 4 weeks to today by default, a year at most.
- Per person who logged time: available hours (expected hours a week × days ÷ 7), logged hours split into projects, tickets and activities, billable and non-billable hours, logged % and utilisation % (billable ÷ available). Utilisation is shown green from 70% and amber from 40%.
- Where the time went: hours and billable hours by project, by helpdesk customer and by activity, with the number of people.
- The cost of time (hours × each person's cost rate from Projects) is shown only to the owner and accountant.
- Only the owner, accountant and timesheet approver see this screen. Export CSV.

<a id="s-9"></a>

# 9 Marketing

## 9.1 Marketing

<a id="s-mkt-01"></a>

### US-MKT-01 · Marketing audience: contacts, lists and segments — In progress (75%)

As the marketing manager, I want marketing audience: contacts, lists and segments: own contact list (one per email or mobile) brought in from CRM leads, customers in the books and contact persons, or imported from CSV with merge; tags; fixed lists; segments from rules including books data (bought in last N days, not bought for N days, sales in 365 days, amount owed, lead stage); works without CRM; switchable per company.

Done when:

- One contact per email and one per mobile. Mobiles are kept with the country code: 10 digits starting 6-9 get 91; a number with + keeps its code.
- Fields: name, firm, email, mobile, city, state code, language, birthday, anniversary, tags, note.
- **Bring In**: customers from the books (Sundry Debtors, or ledgers marked customer), CRM leads (tagged `lead`, its source, and `lost-lead` when lost) and contact persons. A person already there is filled in, never overwritten. Leads and contact persons need CRM switched on; customers do not.
- **Import**: CSV with a header row (name, firm, email, mobile/phone, city, state, tags, birthday). Same merge rule. Bad rows are listed with the reason and skipped. Tags and a fixed list can be given for all rows. Consent can be set for the rows only with a note of how they agreed.
- Tick contacts to add or remove a tag, or add them to a fixed list. Export to CSV.
- The contact panel shows consent per channel, sales in the last 365 days and last purchase date (when linked to a customer), the CRM lead stage, lists and every message sent.

<a id="s-mkt-02"></a>

### US-MKT-02 · Consent and compliance — In progress (75%)

As the marketing manager, I want consent and compliance: consent per channel (email, SMS, WhatsApp) with how and proof, append-only consent record (DPDP Act 2023); do-not-contact list kept after erasure as hashes; unsubscribe page and one-click unsubscribe for mail apps; STOP replies; export and erase on request; quiet hours for promotional messages (TRAI 10:00-21:00), weekly cap per person, DLT entity ID.

Done when:

- Each contact has consent per channel: Agreed, Opted out, or Not asked.
- Setting "Agreed" needs how they agreed (form, call, shop counter) and may carry proof. Every change is written to a consent record that cannot be changed or deleted (database guard).
- Opting out puts the address on the do-not-contact list for that channel. Agreeing again lifts it.
- Who gets what (used by campaigns from MKT-05): SMS and WhatsApp only to people who agreed (Meta requires opt-in; TRAI for promotional SMS). Email also to "Not asked" unless the setting "only to people who agreed" is on; never to "Opted out".

<a id="s-mkt-03"></a>

### US-MKT-03 · Message templates — In progress (75%)

As the marketing manager, I want message templates: email from blocks (heading, text, button, image, line) with merge fields, sender address and unsubscribe footer; SMS with TRAI DLT template ID, header and part count (GSM/Unicode); WhatsApp templates as approved by Meta (name, language, category, buttons, approval state); preview with warnings; Hindi and regional languages.

Done when:

- Merge fields: {{name}}, {{first_name}}, {{firm}}, {{city}}, {{email}}, {{phone}}, {{company}}, {{sender}}, {{unsubscribe_url}}. An unknown field is refused when saving.
- **Email**: subject, preview line, blocks (heading, text, button, image, line) moved up and down. Links must be https. Every email gets a footer with the sender, postal address and unsubscribe link, and a plain-text part.
- **SMS**: kind (promotional, service implicit, service explicit, transactional), header (promotional: 6 digits; others: 6 letters), DLT template ID (15-25 digits). Characters and parts are counted: GSM 160 / 153 per part, Unicode (Hindi etc.) 70 / 67. At most 6 parts. The text must match the DLT template word for word.
- **WhatsApp**: template name as approved by Meta (lower case, digits, _), category (marketing, utility, authentication), approval state, language, up to 3 buttons (quick reply or link). Fields fill {{1}}, {{2}}… in the order they appear.
- Preview for a sample person (or a chosen contact) with warnings: no postal address, SMS without DLT ID or header, missing DLT entity ID, WhatsApp template not approved.
- Templates can be put away (hidden, kept for old campaigns).

<a id="s-mkt-04"></a>

### US-MKT-04 · Sending services — In progress (75%)

As the marketing manager, I want sending services: email through the company mail server; SMS (MSG91, Gupshup, Kaleyra, Twilio) and WhatsApp (Meta Cloud API, Interakt, WATI, Gupshup) adapters with sealed keys; test mode by default (nothing sent, no cost); set-up check without sending; test send to yourself; delivery and read reports and STOP replies by webhook; message log with cost.

Done when:

- **Test mode** is what every channel uses until a service is set up: messages are logged as sent, nothing leaves Numera, no cost.
- **Email**: the company's own mail server from Settings › Email Settings (no extra cost).
- **SMS**: MSG91, Gupshup Enterprise, Kaleyra, Twilio. **WhatsApp**: Meta Cloud API, Interakt, WATI, Gupshup. The company signs up with the provider itself and enters its keys; keys are kept locked (AES-GCM) and never shown again. Cost per message is entered for estimates.
- The first service of a channel becomes its default. A service can be switched off.
- **Check Set-up** lists what is missing without sending anything (sending costs money).
- **Send Test** (on a template) sends one message to your own email or mobile through the default service; at most 30 an hour.
- **Delivery reports and replies**: each service has its own link to give the provider as webhook. Sent → delivered → read never steps back. A STOP reply marks the person opted out on that channel.
- The provider calls follow each provider's published API; check against your account before the first live send.
- **Message Log** (MKM1): every message with channel, address, text, status, error and the service used. Export.

<a id="s-mkt-05"></a>

### US-MKT-05 · Campaigns — In progress (75%)

As the marketing manager, I want campaigns: one-off email, SMS or WhatsApp campaigns to lists and segments; schedule; batches; consent, opt-out, quiet hours and weekly cap applied per person with reasons; A/B test of subject or message; approval before large sends; cost estimate.

Done when:

- A campaign sends one template (email, SMS or WhatsApp) to one or more lists, less anyone on the "leave out" lists. Numbered MC/0001 on.
- **Estimate** before launch: how many people are on the lists, how many can get it now, and why the rest cannot (no consent, opted out, do-not-contact list, bounced, no mobile, weekly limit), the sending service and the likely cost (rate × SMS parts).
- **Launch now or at a set time** (within 180 days). A time in the past is refused. Scheduled campaigns start on their own.
- **Second-person approval**: when more people than "Approval Above" (Marketing Settings, default 500; 0 = always) would get it, launch only asks for approval. Someone other than the person who launched it approves (then it goes) or sends it back to draft with a reason.
- **Checked again at send time**: a person who opts out after launch is skipped. Promotional SMS and WhatsApp wait out quiet hours (21:00-10:00 IST by default). Each person gets it once per campaign.
- **A/B test**: pick a second template and a test group (5-50%). Half the group gets A, half B; after the test hours (1-72) the version with the better open, click or read rate (A on a tie) goes to the rest. The winner can be picked by hand earlier.
- **Pause, resume, cancel**: cancelling marks everything still queued as "campaign cancelled". Only drafts can be deleted; any campaign can be copied as a new draft.
- After launch only the results settings (other cost, CRM campaign, days counted, note) can change.
- WhatsApp templates must be approved by Meta, except in test mode. Archived templates cannot be used.
- Nothing paid is used unless the company sets up its own sending service; the default is test mode.

<a id="s-mkt-06"></a>

### US-MKT-06 · Tracking and attribution — In progress (75%)

As the marketing manager, I want tracking and attribution: email opens and clicks, delivered and read, bounces; leads created and sales invoices from recipients after the campaign; cost and return per campaign; contact timeline.

Done when:

- **Opens**: every campaign email carries a 1×1 image (`/api/mkt-pub/o/<token>`); the first load marks it opened. Mail apps that block or pre-load images under- or over-count; this is said on the screen.
- **Clicks**: every link in an email goes through `/api/mkt-pub/c/<token>/<n>`, which records the click and sends the person on (302). Only the links the message was sent with can be used (no open redirect). WhatsApp and SMS use read and delivery reports.
- **Delivery reports** from the sending service move a message to delivered, read, failed or bounced. A bounced email marks the contact "bounced" and puts the address on the do-not-contact list.
- **Results**: sent, delivered %, opened %, clicked %, click-to-open, unsubscribed within 7 days, failed and bounced, reasons for not sending, provider errors, clicks per link, A/B versions side by side.
- **Leads**: CRM leads created within the counted days after a person's message with the same email or mobile (last 10 digits), or leads tagged with the chosen CRM campaign.
- **Sales after**: posted sales vouchers to recipients who are customers in the books, dated within the counted days (default 30) after their message. Cost = message cost + other cost; return = (sales - cost) / cost.
- **Recipients** list by status (sent, opened, clicked, failed, skipped…) with CSV export.
- With the Marketing module switched off, links still take people on but nothing is recorded.

<a id="s-mkt-07"></a>

### US-MKT-07 · Automation journeys — In progress (75%)

As the marketing manager, I want automation journeys: journeys started by new lead, lead stage, new customer, tag, form or survey answer, birthday, no purchase in N days; wait, send, branch on opened/clicked, tag, CRM task; ready-made journeys.

Done when:

- **Starts when**: a new lead comes in, a lead moves to a stage, a new customer ledger is added, a contact gets a tag, the contact's birthday, no purchase for N days (7-730), by hand or from a list. (Form and survey triggers come with MKT-08/09.)
- Only leads, customers and tags from after the journey is switched on start it. Leads and customers are brought into the marketing contacts on their own.
- **Steps**: wait (days and hours), send a template, add or remove a tag, make a CRM task (call, visit… due in N days; only when CRM is on and the person is a lead or customer), move the lead to contacted, qualified or quoted (never reopens won or lost), branch on whether the last message was opened, clicked or read (forward only, so no loops), end here. At most 30 steps.
- **Ready-made**: welcome new leads, win back customers who stopped buying (90 days), birthday wishes, nurture qualified leads. They are added as drafts; choose the templates, then switch on.
- **Once or again**: without "may go through again" a person goes through once. Birthdays run once a year; lapsed customers again only after the same number of days. Tags start a person once.
- Messages from journeys follow the same consent, do-not-contact, quiet-hour and weekly-limit rules as campaigns.
- A running journey must be paused to change it; steps people are waiting on cannot be removed. A journey people have been through cannot be deleted (pause it).
- Each person's path is logged (what was done at each step); anyone can be taken off by hand.

<a id="s-mkt-08"></a>

### US-MKT-08 · Surveys and NPS — In progress (75%)

As the marketing manager, I want surveys and NPS: survey builder (text, choice, rating, NPS 0-10, yes/no), public link and send by campaign, one answer per person, results per question, NPS and CSAT, detractor follow-up task.

Done when:

- **Kinds**: NPS (0-10, "would you recommend us"), satisfaction (1-5) or your own questions. Up to 20 questions: score 0-10, rating 1-5, pick one, pick any (2-12 choices), written answer; each can be "must be answered". `{{company}}` in a question shows the company name.
- **Status**: draft (link does not open), open, closed (page says closed; no answers). Optional closing date.
- **Links**: the plain link and its QR code take anonymous answers (at most 20 an hour from one network). The personal link for a campaign email (`…/#/survey/<token>.{{contact_key}}`) ties the answer to the contact; they see their first name and their earlier answers, and answering again changes their answer.
- **On a named answer (first time)**: the contact gets the chosen tag; a low score (NPS 0-6, rating 1-2) makes a CRM call task due tomorrow for the lead or customer (CRM on); journeys started by "answers a survey" (this one or any) begin.
- **Results**: number of answers and named answers, NPS = % promoters (9-10) - % detractors (0-6), spread of scores, average and % satisfied (4-5) for ratings, counts per choice, written answers with name and time. Export all answers to CSV.
- After answers exist the wording can change but not the kind, order or choices of questions (make a new survey). A survey with answers cannot be deleted; close it.
- With Marketing switched off the public page is not found.

<a id="s-mkt-09"></a>

### US-MKT-09 · Sign-up forms — In progress (75%)

As the marketing manager, I want sign-up forms: public sign-up form with link, embed code and QR code; consent ticks per channel; double opt-in by email; spam guard.

Done when:

- **Fields**: name (always), email, mobile, firm, city, birthday, message; each can be required. An email or a mobile must be asked.
- **Consent tick boxes** for email, SMS and/or WhatsApp, with the company's name in the words; a channel needs its address field. Nothing is ticked in advance. Standard words say how to stop and that consent is recorded; they can be changed.
- **Proof**: each ticked channel is logged as consent with source "form" and proof "Form "<name>", time, network <hash>"; the entry keeps the data, channels ticked and network hash (no raw IP).
- **Double opt-in** (on by default): email consent counts only after the person presses Confirm on the page linked from a confirmation email (opening the link alone does not confirm, as mail scanners open links). The link works for 7 days. The confirmation email is a service email through the company's email service (test mode by default).
- New people are added (or the person with the same email/mobile is filled in, never overwritten) with source "form", the form's tags and its fixed list. The message field goes into the contact's note.
- Journeys started by "fills a sign-up form" (this one or any) begin.
- **Robots**: a hidden field filled means nothing is saved. At most 10 sign-ups an hour from one network per form.
- **Share**: link, QR code for the counter, and an iframe code to paste on a website.
- A closed form refuses sign-ups. A form with sign-ups cannot be deleted (the consent proof stays); close it.

<a id="s-mkt-10"></a>

### US-MKT-10 · Marketing dashboard — In progress (55%)

As the marketing manager, I want marketing dashboard: sent, reached, opened, clicked, read, leads and revenue by channel and month; list growth and opt-outs; best time to send.

Done when:

- Period: last 7, 30, 90 or 365 days.
- **Audience**: contacts and how many were added (by source), email-reachable (email ok, not opted out), SMS and WhatsApp agreed, customers and leads among them, form sign-ups (and not yet confirmed), opt-outs and bounces in the period.
- **Messages**: sent per channel (not test sends), delivered %, opened or read %, clicked %, failed, not sent (consent, limits), how many came from journeys, cost; sent per week.
- **Campaigns** launched in the period, best first by sales after them (posted sales to recipient customers within the campaign's counted days, from the books), with opens, clicks and cost (message cost + other cost). Enter opens Campaigns.
- **Journeys** switched on and people on them; **NPS** over all NPS surveys answered in the period.
- Totals: sent, spent, sales after campaigns.

<a id="s-10"></a>

# 10 WhatsApp

## 10.1 WhatsApp

<a id="s-wa-01"></a>

### US-WA-01 · WhatsApp setup and numbers — In progress (75%)

As the owner, I want whatsApp setup and numbers: meta Cloud API, Gupshup, Interakt and WATI numbers on the shared sending services (test mode by default), webhook link and verify token, quality and limit check, office hours, holidays, team assignment, module switch.

Done when:

- **Numbers** sit on Marketing's shared sending-service table (channel WhatsApp), so one number serves campaigns and the WhatsApp module. Providers: Meta Cloud API, Gupshup, Interakt, WATI, or Test (default). Secrets are sealed; test mode sends nothing out.
- **Webhook**: each number shows its link (`/api/wa-pub/hook/<token>`) and Meta verify token; Meta's GET challenge is answered only with the right token.
- **Health**: Check fetches quality rating and messaging limit (Meta); shown on WAS1 and the dashboard.
- **Settings**: office hours per day, holidays, welcome / away / menu text, what happens to an unknown number (lead, ticket or nothing), complaint words, assignment (round robin among chosen users), portal link days, rates, free service messages, monthly limit and alert %, payment link kind (UPI or Razorpay).
- Module key `whatsapp` (api `/api/wa`); switched off, every /api/wa call is refused and the webhook ignores WhatsApp traffic for the inbox.

<a id="s-wa-02"></a>

### US-WA-02 · WhatsApp templates with approval status — In progress (75%)

As the owner, I want whatsApp templates with approval status: templates on the shared template table: category, header, footer, buttons, Meta rules checked, submit to Meta and sync status (draft, with Meta, approved, rejected, paused), starter set linked to purposes.

Done when:

- Templates live on Marketing's template table with WhatsApp fields: category (marketing, utility, authentication), header (none/text/document/image), body, footer, buttons.
- Meta rules checked before submit: body may not start or end with a {{field}}, at most 1,024 characters, fields become {{1}}..{{n}} for Meta.
- Status: draft → with Meta → approved / rejected (reason shown) / paused. Submit and Sync talk to Meta; in test mode the status can be set by hand. Editing an approved template sends it back to draft.
- **Purposes** (invoice, receipt, reminder, approval, payslip, OTP, order, payment, ticket, opt-in) each point to one template. A marketing template cannot serve a business purpose; OTP needs an authentication template. Starter set makes one template per purpose.

<a id="s-wa-03"></a>

### US-WA-03 · WhatsApp opt-in and opt-out — In progress (55%)

As the owner, I want whatsApp opt-in and opt-out: sTOP and START by reply, offers only to opted-in contacts, proof needed for staff opt-in, opt-in link and QR, consent log shared with Marketing.

Done when:

- Contacts and consent are Marketing's (one list for email, SMS and WhatsApp).
- A reply of STOP (or unsubscribe words) opts the contact out and is logged; START opts back in.
- Marketing templates go only to contacts who said yes; business messages (invoice, reminder) go unless the contact said no.
- Staff can mark yes only with proof (where and when the customer agreed). Opt-in link and QR open a chat that sends START.

<a id="s-wa-04"></a>

### US-WA-04 · One WhatsApp service for every module — In progress (75%)

As the owner, I want one WhatsApp service for every module: send invoice with customer link, payment reminder (logged in RM01), payslip and month of payslips, approval with Approve/Reject buttons, OTP, broadcast to a list; buttons on invoice print, reminders, payslips and approvals.

Done when:

- All sends go through one service: it picks the number, checks consent, uses free text inside the 24-hour window and the approved template outside it, logs the message, costs it and updates the conversation.
- Invoice (with a customer portal link), receipt, payment reminder (entered in RM01 as sent by WhatsApp), payslip and a month of payslips, approval request with Approve / Reject buttons, OTP (6 digits, valid 10 minutes, 5 wrong tries, 5 codes an hour per number), any template to a number, broadcast to a list (count confirmed, at most 1,000).
- Buttons "Send on WhatsApp" show on invoice print, payment reminders, payslips and approvals only when the WhatsApp module is on.

<a id="s-wa-05"></a>

### US-WA-05 · Two-way team inbox — In progress (75%)

As the owner, I want two-way team inbox: conversations with 24-hour window, reply, template outside the window, notes, assign (round robin), labels, resolve, customer 360 from the books, quick replies, keyboard first.

Done when:

- One conversation per number; the left list shows unread, assigned to me, open, labels. Arrow keys move, Enter opens, Ctrl+Enter sends, /shortcut Tab inserts a quick reply.
- Inside 24 hours of the customer's last message: free text. Outside: only a template (the box says so).
- Notes (not sent), assign, labels, resolve, link to a ledger. Right panel shows the customer from the books: balance, open invoices, orders, tickets.

<a id="s-wa-06"></a>

### US-WA-06 · Helpdesk and CRM routing — In progress (75%)

As the owner, I want helpdesk and CRM routing: complaint words open a helpdesk ticket, agent replies go back on WhatsApp, unknown numbers become CRM leads, delivery and read status from the webhook.

Done when:

- A message with a complaint word opens a helpdesk ticket (Helpdesk on); later messages join the open ticket; an agent's reply on the ticket goes back on WhatsApp.
- An unknown number becomes a CRM lead or a ticket, as set in WAS1.
- Delivery and read status come from the webhook (Meta and the partners) and show on each message.

<a id="s-wa-07"></a>

### US-WA-07 · Chat orders and payment links — In progress (75%)

As the owner, I want chat orders and payment links: catalogue, ORDER messages to sales orders, UPI or Razorpay payment links, customer reports UTR, receipt voucher posted.

Done when:

- Catalogue: items with WhatsApp price and code; CATALOGUE sends the list.
- ORDER <code> <qty>, ... makes a chat order; staff turn it into a sales order or cancel it.
- Payment link: UPI (from sales.upi_id) or Razorpay; the customer's page shows amount and UPI QR, and they can report the UTR. Staff check and post a receipt voucher.

<a id="s-wa-08"></a>

### US-WA-08 · Cost per conversation — In progress (75%)

As the owner, I want cost per conversation: meta India rates by category, free service allowance, cost by purpose and month, monthly spend limit holds offers, alert.

Done when:

- Meta India rates by category (from 1 Oct 2026): marketing ₹0.8631, utility ₹0.115, authentication ₹0.115, service ₹0.115 after 1,000 free per number per month. Rates editable in WAS1.
- Cost by category, purpose and month; spend this month against the limit; at the limit marketing sends are held, business messages still go.

<a id="s-wa-09"></a>

### US-WA-09 · Auto-replies and bot — In progress (75%)

As the owner, I want auto-replies and bot: keyword rules: menu, balance, statement, last invoice, order status, catalogue, human hand-over; welcome and away messages; approvals by reply.

Done when:

- Keyword rules (exact, contains, starts with) with an action: reply text, menu, balance, statement, last invoice, order status, catalogue, hand over to a person.
- Balance, statement and invoices come from the books for the ledger matched by phone.
- Welcome on the first message, away message outside office hours (once in 12 hours).
- Approvers answer APPROVE / REJECT <code> or press the buttons; the decision is recorded as theirs.

<a id="s-wa-10"></a>

### US-WA-10 · WhatsApp dashboard and message log — In progress (75%)

As the owner, I want whatsApp dashboard and message log: messages in and out, delivered and read rates, orders, 14-day trend, spend alert, message log with filters and CSV.

Done when:

- Messages in and out, delivered and read rates, open chats, unread, orders and payments, 14-day trend, spend alert.
- Message log with filters (direction, status, purpose, dates) and CSV export.

<a id="s-11"></a>

# 11 Rental

## 11.1 Equipment rental

<a id="s-rnt-01"></a>

### US-RNT-01 · Rental items, units and rates — In progress (75%)

As the rental manager, I want rental items, units and rates: rental catalogue of numbered units (hour meter, depot, cost, own or hired in from another firm) and counted bulk stock (props, plates); kits; SAC and GST rate of the goods; hour/day/week/month list rates and customer contract rates; cheapest mix of rates for a hire; minimum days; deposit per unit; units board with repair and retire; settings.

Done when:

- **Rental items** (owner, accountant or sales): name, code, category, unit, and how it is tracked:
- **Rates**: by day, week and month, plus an extra-hour rate for machines with set hours a day (for example 8). At least one rate is needed.
- **Customer rates**: a customer's agreed rates replace the list rates for that customer.
- **Cheapest mix**: for a hire of N days Numera finds the cheapest mix of month (30 days), week and day rates. A week or month may cover fewer days when that is cheaper. Example: 23 days at ₹1,000 a day, ₹5,000 a week or ₹15,000 a month is charged one month (₹15,000).
- **Minimum hire** in days, **deposit per unit**, and **replacement value** (charged when one is lost, RNT-04).
- **Kits**: an item can take other items with it (a genset with a cable set). Booking the kit holds the parts too.
- **Units hired in** from another rental firm (cross-hire): supplier, monthly hire cost, and the date it goes back. After that date it is not counted as available.
- **Units Board**: every unit as available, on hire (customer, booking, site, due date), in repair or retired. A unit on hire cannot be sent to repair or retired until it comes back.
- **Settings**:

<a id="s-rnt-02"></a>

### US-RNT-02 · Quotes, bookings and availability — In progress (75%)

As the rental manager, I want quotes, bookings and availability: quote to hold to confirmed booking; stock checked day by day with buffer days and kit parts; availability calendar; holds lapse after set days; site, contact, billing cycle, deposit and transport; KYC (GSTIN/PAN) and credit limit checks with owner override and reason; extend or shorten with re-check; cancel with reason.

Done when:

- **Quote**: customer, site name, address and contact, hire dates, billing (monthly, weekly or at the end of hire), transport charge, deposit and lines (item, quantity, rate per day, week or month).
- **Hold**: keeps the stock for the set number of days (default 3). It is checked first. When it lapses it holds nothing.
- **Confirm**: keeps the stock from the start date to the end date, plus the days kept back after return.
- **Change**: quotes, holds and confirmed bookings can be changed. Holds and confirmed bookings are checked again.
- **Change end date** (extend or shorten): stock is checked for the added days. A hire cannot end before goods last moved.
- **Cancel**: a reason is needed. Not possible once goods have gone out.
- **Availability Calendar**: free quantity of each item for each day, 2 weeks to 3 months, by category. Partly booked days are amber and none free is red. The bookings holding each item are listed.
- **Print Agreement**: booking, items, rates, estimate, deposit and your terms, with signature lines.
- The list shows quotes, holds, confirmed bookings, those starting in 7 days, goods on hire and overdue returns. It exports to Excel (CSV).

<a id="s-rnt-03"></a>

### US-RNT-03 · Deliveries to site — In progress (75%)

As the rental manager, I want deliveries to site: rental delivery challan (goods sent on hire, not a sale), units picked by number or scan, partial deliveries, transport charge, vehicle and driver, e-way bill number, received-by, unit swap mid-hire.

Done when:

- **To Send** lists confirmed and running bookings with what is still to go, and marks those whose start date has come.
- **Delivery challan** (RDC/0001…), owner, accountant or sales. It can be made only:
- Each challan records the vehicle, driver, e-way bill number (12 digits), transport charge, who received the goods and a note.
- **Numbered units** are picked one by one from the free units of that item. A unit in repair, retired, already on hire, or a hired-in unit past its return date is refused. The hour meter is noted when the unit goes out, and the unit shows as on hire on the Units Board.
- **Counted stock** goes by quantity, in one go or in parts. The total out can never be more than booked.
- The first challan makes the booking **On Hire**. Rent runs from the day each lot goes out (RNT-06).
- **Print**: the challan shows our GSTIN, the hirer, the site, items with SAC, unit and serial numbers, quantities and the value of the goods (replacement value). It states that the goods remain ours and are sent on hire till the end date.

<a id="s-rnt-04"></a>

### US-RNT-04 · Returns and inspection — In progress (75%)

As the rental manager, I want returns and inspection: partial returns; condition (OK, cleaning, damaged, missing); damage and shortage charges at replacement value; late return fees; hour meter in and out with extra hours; unit to repair.

Done when:

- **On Hire** lists bookings with goods out, the due date and the days late.
- **Return note** (RRN/0001…):
- **Swap a unit**: a unit that breaks on site comes back (meter, condition, reason) and a free unit of the same item goes out the same day, as a return note and a challan marked swap. The swap day is charged once.
- Return notes print with condition, notes and charges. Lists export to Excel (CSV).

<a id="s-rnt-05"></a>

### US-RNT-05 · Security deposits — In progress (75%)

As the rental manager, I want security deposits: deposit received to Rental Security Deposits (a liability); adjusted against rent and charges; refund of the balance; advance rent.

Done when:

- A security deposit is money owed back to the hirer, not income. It is kept in the ledger **Rental Security Deposits** under Current Liabilities (made on first use).
- **Deposits** lists each booking with the deposit asked, received, set off, refunded and still held.
- For each booking:
- The amount held never goes below zero. A set-off or refund larger than the amount held is refused.
- Cancelled bookings take no deposit entries.
- A returned booking is **Closed** once its final rent bill is made and no deposit is held.
- Every entry is audited. Entries need accounts edit rights.

<a id="s-rnt-06"></a>

### US-RNT-06 · Rent billing with GST — In progress (75%)

As the rental manager, I want rent billing with GST: monthly, weekly or end-of-hire bills from the day-wise running hire (each delivery and return changes the rent from that day), pro-rata, Sundays free option, transport, damage and late charges, as a sales invoice of the hire service (SAC 9973, GST at the rate of the goods), e-invoice ready.

Done when:

- Rent runs **day by day** from the movements. Each delivery and return changes the quantity on hire from that day.
- Settings decide three things:
- **Billing cycle** per booking: monthly (calendar month), weekly, or once at the end of hire.
- Bills never overlap: the next one starts the day after the last. Rent can be billed up to today, not later.
- **Each bill is a sales invoice** in the books:
- **Preview** shows what a bill would contain before it is posted.
- **Bill run** makes every bill due up to a date, for all bookings.
- The **To bill** list shows bookings with rent waiting. **Bills** lists invoices made, with their periods.

<a id="s-rnt-07"></a>

### US-RNT-07 · Rental dashboard and reports — In progress (75%)

As the rental manager, I want rental dashboard and reports: on-rent register, overdue returns, material at each site by customer, utilisation %, revenue and ROI per unit, idle units, hired-in units due back.

Done when:

- **Units on hire**: units out of the fleet (retired units are left out), as a % today and over the last 30 days.
- **Bookings**: on hire, and confirmed or on hold.
- **Rent to bill**: what a bill run up to today would make.
- **Billed this month**: by invoice date, before GST.
- **Deposits held**.
- **Lists to act on** (Enter opens the screen that deals with each):
- **Rent billed by month**: the last 6 months.

<a id="s-rnt-08"></a>

### US-RNT-08 · Customer self-service and phone — In progress (75%)

As the rental manager, I want customer self-service and phone: customer booking request page with live availability, customer portal tab for hires and pickup requests, phone cards for drivers (deliver, return, photos).

Done when:

- Opened and closed from RRQ1. The welcome text is set there too. **New Link** makes a new key, and the old link stops working.
- Shows active rental items that have a list rate: day, week and month rates before GST, the GST rate, the minimum days and the deposit for each.
- **Live check**: for the dates asked it shows whether each item is free. This uses the same day-by-day stock check as bookings, with buffer days and kit parts. It also shows the estimate (the cheapest mix of rates) and the deposit.
- **Request**: name, mobile (10 digits), e-mail, GSTIN (with the check digit verified) or state, site and site address, note, and acceptance of the hire terms when the company has terms.

<a id="s-12"></a>

# 12 eCommerce

## 12.1 eCommerce sync

<a id="s-ecm-01"></a>

### US-ECM-01 · Channels and connectors — In progress (75%)

As the e-commerce executive, I want channels and connectors: amazon, Flipkart, Meesho, Shopify, WooCommerce or any other channel, each in test mode (built-in sample adapter), report upload or live API (keys kept on the server, never sent back); operator GSTIN and TAN; receivable ledger made per channel; bank, godown, stock buffer, rate card, payout days; connection check.

Done when:

- Amazon, Flipkart, Meesho, Shopify, WooCommerce or any other channel, each in test mode (built-in sample adapter), report upload or live API (keys kept on the server, never sent back).
- Operator GSTIN and TAN.
- Receivable ledger made per channel.
- Bank, godown, stock buffer, rate card, payout days.
- Connection check.

<a id="s-ecm-02"></a>

### US-ECM-02 · Listings and SKU mapping — In progress (75%)

As the e-commerce executive, I want listings and SKU mapping: channel SKU to item: single item, pack of n, or combo of several items; SKUs added from orders or the listing report; auto-map by item code or name; GST filled in on waiting orders once a SKU is mapped.

Done when:

- Channel SKU to item: single item, pack of n, or combo of several items.
- SKUs added from orders or the listing report.
- Auto-map by item code or name.
- GST filled in on waiting orders once a SKU is mapped.

<a id="s-ecm-03"></a>

### US-ECM-03 · Channel orders to GST invoices — In progress (75%)

As the e-commerce executive, I want channel orders to GST invoices: orders pulled in test mode or read from Amazon, Flipkart, Meesho, Shopify and WooCommerce order reports; statuses move forward only; GST split from prices that include it; one B2C sales invoice per shipped order to the channel receivable, place of supply from the ship-to state; combos split by sale rate; bulk posting; cancelled and RTO orders are not sales.

Done when:

- Orders pulled in test mode or read from Amazon, Flipkart, Meesho, Shopify and WooCommerce order reports.
- Statuses move forward only.
- GST split from prices that include it.
- One B2C sales invoice per shipped order to the channel receivable, place of supply from the ship-to state.
- Combos split by sale rate.
- Bulk posting.
- Cancelled and RTO orders are not sales.

<a id="s-ecm-04"></a>

### US-ECM-04 · Stock to channels — In progress (75%)

As the e-commerce executive, I want stock to channels: available to sell per SKU = stock on hand less units on orders not yet invoiced, less the channel buffer (% and units), in whole packs; combos limited by their scarcest item; push in test mode or a stock file in upload mode; shows where the channel differs.

Done when:

- Available to sell per SKU = stock on hand less units on orders not yet invoiced, less the channel buffer (% and units), in whole packs.
- Combos limited by their scarcest item.
- Push in test mode or a stock file in upload mode.
- Shows where the channel differs.

<a id="s-ecm-05"></a>

### US-ECM-05 · Returns and RTO — In progress (75%)

As the e-commerce executive, I want returns and RTO: customer returns and RTO against an order; on receipt a credit note against the invoice (GST reversed, stock back), damaged, wrong or missing units written off and a claim raised to the channel; RTO of an order never invoiced needs no entry; claim status and reference.

Done when:

- Customer returns and RTO against an order.
- On receipt a credit note against the invoice (GST reversed, stock back), damaged, wrong or missing units written off and a claim raised to the channel.
- RTO of an order never invoiced needs no entry.
- Claim status and reference.

<a id="s-ecm-06"></a>

### US-ECM-06 · Settlements to the books — In progress (75%)

As the e-commerce executive, I want settlements to the books: payout reports (Amazon settlement flat file, Flipkart and Meesho payments, gateway payouts) read into sale, refund, commission, fixed, shipping and other fees, TCS, TDS, reimbursement lines matched to orders; one journal: bank, fees with GST input (CGST+SGST or IGST by the operator state), TCS and TDS receivable, channel receivable, reimbursements, differences.

Done when:

- Payout reports (Amazon settlement flat file, Flipkart and Meesho payments, gateway payouts) read into sale, refund, commission, fixed, shipping and other fees, TCS, TDS, reimbursement lines matched to orders.
- One journal: bank, fees with GST input (CGST+SGST or IGST by the operator state), TCS and TDS receivable, channel receivable, reimbursements, differences.

<a id="s-ecm-07"></a>

### US-ECM-07 · Payment reconciliation — In progress (75%)

As the e-commerce executive, I want payment reconciliation: each order against its payout: settled, short paid, awaiting, overdue past the channel payout days, refunded; commission and fixed fee checked against the rate card; payout lines whose order is not in Numera.

Done when:

- Each order against its payout: settled, short paid, awaiting, overdue past the channel payout days, refunded.
- Commission and fixed fee checked against the rate card.
- Payout lines whose order is not in Numera.

<a id="s-ecm-08"></a>

### US-ECM-08 · TCS (s.52) and TDS (s.393(1)) reconciliation — In progress (75%)

As the e-commerce executive, I want tCS (s.52) and TDS (s.393(1)) reconciliation: by operator and month: net taxable sales less returns, GST TCS due at 0.5% (1% before 10-07-2024), TDS at 0.1% on value without GST, what each operator kept in payouts, what the GST portal (TCS credit received / GSTR-8) and Form 26AS show; accept and claim TCS to the electronic cash ledger; GSTR-1 Table 14 by operator GSTIN.

Done when:

- By operator and month: net taxable sales less returns, GST TCS due at 0.5% (1% before 10-07-2024), TDS at 0.1% on value without GST, what each operator kept in payouts, what the GST portal (TCS credit received / GSTR-8) and Form 26AS show.
- Accept and claim TCS to the electronic cash ledger.
- GSTR-1 Table 14 by operator GSTIN.

<a id="s-ecm-09"></a>

### US-ECM-09 · eCommerce dashboard — In progress (75%)

As the e-commerce executive, I want eCommerce dashboard: orders, GMV, cancelled, returns, fees and payouts by channel; fee % and return %; profit by SKU after cost and channel fees; orders by day; work waiting (not invoiced, SKUs to map, payouts not in books, overdue payouts, returns expected, claims open).

Done when:

- Orders, GMV, cancelled, returns, fees and payouts by channel.
- Fee % and return %.
- Profit by SKU after cost and channel fees.
- Orders by day.
- Work waiting (not invoiced, SKUs to map, payouts not in books, overdue payouts, returns expected, claims open).

<a id="s-ecm-10"></a>

### US-ECM-10 · Auto-sync, sync log and alerts — In progress (75%)

As the e-commerce executive, I want auto-sync, sync log and alerts: hourly auto-sync of test-mode channels (skipped where eCommerce is switched off), optional invoicing on each sync, sync log with errors, alerts for unmapped SKUs, orders not invoiced, payouts not in books, late returns and sync errors; module switch.

Done when:

- Hourly auto-sync of test-mode channels (skipped where eCommerce is switched off), optional invoicing on each sync, sync log with errors, alerts for unmapped SKUs, orders not invoiced, payouts not in books, late returns and sync errors.
- Module switch.

<a id="s-13"></a>

# 13 Inventory

## 13.1 Inventory and warehouse

<a id="s-inv-01"></a>

### US-INV-01 · HSN/SAC on items with rate history — In progress (75%)

As the store keeper, I want hSN/SAC on items with rate history: item tax by HSN with effective dates for rate changes.

Done when:

- HSN 4 to 8 digits for goods; SAC 6 digits starting 99 for services; codes starting 99 must be services.
- GST rate is kept with the date it applies from. An invoice uses the rate in force on its date, so changing a rate never alters old invoices.
- Only rates in force on that date are accepted (GST 2.0 from 22-09-2025: 12% withdrawn; most 28% items moved).

<a id="s-inv-02"></a>

### US-INV-02 · Units and conversions — In progress (75%)

As the store keeper, I want units and conversions: box, piece, kg, with conversion between units.

Done when:

- Each item has a main unit (GST UQC list). Other units are defined as 1 other unit = N main units (1 BOX = 4 NOS).
- Invoices can be billed in any of the item's units; stock is kept in the main unit.

<a id="s-inv-03"></a>

### US-INV-03 · Multiple godowns and bins — In progress (75%)

As the store keeper, I want multiple godowns and bins: stock by godown, rack and bin.

Done when:

- **Godowns (GD01).** Godowns are set up here. A rack or bin is a godown under a parent godown (`godown.parent_id`), so stock can be kept and reported at any level.
- **Where stock goes.** Every stock movement names its godown: purchases, sales, transfers, production and stock journals. The default godown is used when none is chosen.
- **Stock summary and transfers.** Stock summary shows stock by godown. A stock transfer (ST01) moves stock between godowns without changing its value.
- **Special godowns.** Work in progress, Rejected Stock and job-worker godowns are kept apart from the normal godown lists.
- **Godown access.** Users can be limited to their own godowns (INV-14).

<a id="s-inv-04"></a>

### US-INV-04 · Batch and expiry — In progress (75%)

As the store keeper, I want batch and expiry: batch numbers, MFG and expiry dates, FEFO.

Done when:

- Switched on per item ("Batches and expiry" on IT01). Stock of such an item is held per batch and godown.
- Goods coming in (opening stock, purchase bill, GRN, excess on a count) need a batch number; manufacturing and expiry dates are optional. A batch number keeps its dates: the same number with another expiry is refused.
- Goods going out (sale, challan, purchase return, transfer, shortage on a count) take the batch chosen, or else the earliest-expiring batches first (FEFO), split across batches if needed. An expired batch is not sold or sent on a challan; choosing one is refused.
- A batch item cannot go below nil in a batch, even when negative stock is allowed for other items.
- A sales return goes back into the batches the sale took (earliest expiry first); a purchase return goes out of the batch that came in on the bill. Transfers keep the batch.
- The invoice print shows the batch and expiry of each line. EX02 Expiry lists batches with stock that have expired or expire within N days, at cost.
- Valuation stays item-wise (weighted average, FIFO…); batches track quantity and dates.

<a id="s-inv-05"></a>

### US-INV-05 · Serial numbers — In progress (75%)

As the store keeper, I want serial numbers: track each unit by serial or IMEI.

Done when:

- Switched on per item ("Serial numbers" on IT01), with an optional warranty in months. Serial numbers are kept in capitals; spaces and commas or new lines separate them.
- Goods coming in (opening stock, purchase bill, goods receipt, sales return) need one serial per unit: 3 units need 3 serials. Quantities must be whole units. A serial already in stock is refused, so the same unit cannot be bought twice.
- Goods going out (sale, delivery challan, purchase return, transfer) need serials that are in stock in that godown. On the sales screen the serials in stock are shown as ticks; scanning a serial ticks it.
- A sales return can only bring back serials that were on the original invoice; a purchase return can only send back serials that came in on that bill.
- A cancelled bill no longer counts: its serials come back or leave stock with it.
- SN01 Serial Numbers: type part of a serial to see the item, every movement (date, document, party, godown), whether it is in stock or sold to whom, and the warranty end date.
- Warranty runs from the sale date for the item's warranty months, ending the day before (sold 10 May 2026, 24 months: warranty to 9 May 2028).

<a id="s-inv-06"></a>

### US-INV-06 · Barcode — In progress (75%)

As the store keeper, I want barcode: print and scan barcodes.

Done when:

- Each unit of an item can carry its own barcode (for example the piece and the box of 10 have different barcodes). The item code also works as a barcode.
- Scanning (a scanner types the code and presses Enter) on sales invoices, purchase bills, quotations, orders, challans and goods receipts finds, in this order: a unit barcode (the line takes that unit), an item code, then a serial number (the line takes the item and ticks that serial). Scanning the same item again adds 1 to its line. A code that matches nothing is shown as not found; nothing is added.
- BL01 Barcode Labels prints Code 128 labels, three across on A4: item name, barcode, the code in text and, if wanted, the selling price for that unit. Labels use the unit's barcode, or the item code if there is none.
- The barcode drawing is checked in tests against a standard Code 128 encoder.

<a id="s-inv-07"></a>

### US-INV-07 · Reorder levels and replenishment — In progress (75%)

As the store keeper, I want reorder levels and replenishment: minimum stock alerts and suggested purchases.

Done when:

- Each stock item can have a reorder level, a reorder quantity and a usual supplier (IT01).
- RO01 lists items at or below the reorder level, company-wide, with stock in hand and what is still pending on open purchase orders (ordered less received or billed).
- Suggested order quantity: the shortfall below the reorder level after what is on order, but at least the reorder quantity; nothing if open orders already cover it. The quantity can be changed.
- Grouped by usual supplier; "Make Purchase Order" opens PO01 with the supplier and lines filled in, at the item's purchase rate.

<a id="s-inv-08"></a>

### US-INV-08 · Stock transfer — In progress (75%)

As the store keeper, I want stock transfer: move stock between godowns and branches, with e-way bill.

Done when:

- ST02, numbered ST/26-27/0001 per financial year. From one godown to another (not the same); any unit of the item, converted to its base unit.
- Not an accounting entry. Two stock movements per line: out of the "from" godown, into the "to" godown, on the same date. The company's total quantity and value do not change; the stock summary's In and Out columns leave transfers out, a single godown's view shows them.
- Refused if the "from" godown would go below nil on that date or any later date (unless negative stock is allowed).
- Cancelled with a reason, not deleted; cancelling is refused if the goods have since been sold from the "to" godown.

<a id="s-inv-09"></a>

### US-INV-09 · Stock valuation (FIFO, weighted average) — Built

As the store keeper, I want stock valuation (FIFO, weighted average): valuation methods per item, linked to accounts.

Done when:

- Weighted average (default): cost of all receipts up to the date (opening + purchases) / their quantity.
- FIFO: the closing quantity is valued at the latest receipts.
- Last purchase rate and standard rate (the item's purchase rate) are also available.
- Issues (sales) carry no cost of their own; negative stock is shown at nil value and flagged.
- Opening stock is entered by item and godown at cost; the Stock-in-Hand opening balance follows the total.
- The P&L and balance sheet take closing stock from this valuation once items are in use; a value entered for that exact date (after a physical count) still wins.

<a id="s-inv-10"></a>

### US-INV-10 · Physical stock audit — In progress (75%)

As the store keeper, I want physical stock audit: count stock and post differences.

Done when:

- PS01, numbered PS/26-27/0001. For one godown on one date: the book quantity of every stock item is shown; enter what was counted (only the items counted are posted).
- The difference is posted as a stock adjustment on that date: a shortage goes out, an excess comes in at the item's current rate (so the valuation method is not disturbed). A reason can be given per item.
- No journal is passed. The shortage or excess reaches the Profit and Loss through closing stock, which is taken from the stock ledger.
- Counted quantity cannot be below nil. Not allowed on or before the lock date. Cancelled with a reason (the book quantities come back), refused if that would take stock below nil later.
- A blank count sheet can be downloaded for Excel.

<a id="s-inv-11"></a>

### US-INV-11 · Kits and composite items — In progress (75%)

As the store keeper, I want kits and composite items: sell a set made of several items.

Done when:

- A kit **holds no stock**. Billing a kit on a sales invoice or delivery challan takes its components out of stock. A sales return of a kit brings them back.
- Stock checks (no stock below nil, unless allowed) apply to each component.
- Kits are not bought. A purchase bill or goods receipt for a kit is refused; buy, or make, the components.
- A kit cannot contain itself or another kit, and its components must be goods, not services.
- A kit item cannot keep batches or serial numbers; its components can (they go out first-expiry-first as usual).
- An item that already has stock of its own cannot become a kit.
- A kit that has been billed stays a kit.
- **Cost of a kit** = the components' current stock rate × quantity (purchase rate where there is no stock). The Margin Guard (MG01) uses it to warn of kits sold below cost or below the minimum margin.
- KT01 shows how many kits the stock allows and which component runs out first.

<a id="s-inv-12"></a>

### US-INV-12 · Stock journal (conversion and consumption) — In progress (75%)

As the store keeper, I want stock journal (conversion and consumption): convert, consume or transfer stock with value.

Done when:

- SJ01 Stock Journal records, on one date, goods consumed (out of stock) and goods produced (into stock). Used for making, repacking, mixing and assembly. Numbered SJ/YY-YY/0001.
- With nothing produced, it records consumption alone (own use, samples, damage written off); a reason is then required.
- Goods consumed are valued at each item's cost on that date (its valuation method: weighted average, FIFO, last purchase or standard).
- Goods produced take the total cost consumed plus any extra cost (labour, power, packing) entered on the journal. With more than one product the cost is split by the cost share % given for every line (must total 100%), else by quantity × purchase rate, else by quantity.
- No accounting entry is posted. Stock value moves from the materials to the products. The extra cost is already booked as an expense; carrying it into the products raises closing stock by the same amount (cost of conversion, AS 2).
- Consumption cannot take stock below nil (unless the company allows negative stock). The lock date applies. Batch and serial items follow the same rules as on bills.
- Cancelling removes both sides; refused if the goods produced have since been sold or used.

<a id="s-inv-13"></a>

### US-INV-13 · Rejections and tracking numbers — In progress (75%)

As the store keeper, I want rejections and tracking numbers: rejection in and out, link receipts and deliveries to orders and invoices.

Done when:

- RIN1 Rejection In: goods a customer sends back from a delivery challan before the challan is invoiced. Numbered RIN/YY-YY/0001.
- ROU1 Rejection Out: goods sent back to a supplier from a goods receipt note (GRN) before the bill is entered. Numbered ROUT/YY-YY/0001.
- Every line must be picked from a line of an open challan or GRN of the same party, for the same item, and not more than is still pending on that line. A reason is required.
- Rejection in brings the goods back into stock (into the challan's godown unless another is chosen) at the item's cost. Rejection out takes them out of stock at the GRN rate, so the value received comes back out; it cannot take stock below nil.
- The challan or GRN's pending quantity goes down by the rejected quantity, so the invoice or bill can only take what was kept. When everything is invoiced or rejected the challan or GRN shows Completed.
- No accounting entry is posted: nothing was invoiced or billed for these goods. Once an invoice or bill exists, a sales or purchase return (credit or debit note) is used instead.
- A challan or GRN with a live rejection cannot be cancelled. Cancelling a rejection reverses its stock and gives the pending quantity back. Batch and serial items follow the same rules as on challans and GRNs.
- Tracking: the challan and GRN view (OV01) lists every invoice, bill and rejection made from it; each line shows its source document.
- Weighted average cost treats goods sent back to a supplier as a reduction of goods received (quantity and value). FIFO takes them off the receipts just before them.

<a id="s-inv-14"></a>

### US-INV-14 · Inventory-only mode — In progress (75%)

As the store keeper, I want inventory-only mode: run stock without accounts for godowns or branches.

Done when:

- Company setting **Stock only, without accounts** (IVM1 or Company Settings). When on, every voucher and invoice is refused with a message; stock moves through **goods receipts, delivery challans, stock transfers, stock journals, physical counts and job work**. Stock reports, reorder, expiry, ageing and valuation work as usual.
- Use: a depot, a branch or a godown business that keeps its accounts elsewhere (head office books, or a CA's software). Switching back on allows vouchers again; nothing is lost.

<a id="s-inv-15"></a>

### US-INV-15 · Stock ageing and movement analysis — In progress (75%)

As the store keeper, I want stock ageing and movement analysis: age of stock, fast and slow movers, item movement.

Done when:

- SA02 Stock Ageing: the closing quantity of each item on a date is matched to its latest receipts first (the oldest stock is taken to have gone out first), and each part is aged from its receipt date into 0-30, 31-60, 61-90, 91-180 and over 180 days. Receipts are opening stock, purchases, goods receipts, goods produced, sales returns and count excesses; transfers between godowns are not receipts. Values are at the item's closing rate, so the total equals closing stock.
- Items with most stock over 90 days come first. Over-90 and over-180 amounts are shown in red.
- MV01 Stock Movement for a period (default the last 90 days): opening, quantity out (sales, challans, consumption, returns to suppliers), closing, value, turns (quantity out ÷ average of opening and closing), days of cover at the period's rate of going out, and the last sale date.
- Class: Non-moving (nothing went out), Slow (turns below 0.5), Medium (0.5 to below 2), Fast (2 or more, or nothing held on average). Problem stock is listed first; both reports export to Excel.

## 13.2 Front desk

<a id="s-dsk-01"></a>

### US-DSK-01 · Visitor register and gate kiosk — In progress (75%)

As the front desk guard, I want visitor register and gate kiosk: visitor entry, passes and gate log.

Done when:

- One register for the gate: visitors, vehicles, goods coming in and goods going out (with the bill or challan number).
- Each entry gets a pass number by day (G261206-001...), the time in and the time out.
- Visitor details: name, mobile (10-digit Indian or + international), company, purpose, person to meet (a user of the company, or a name or department), number of people, identity document shown, vehicle number, what is carried.
- Privacy: only the last 4 characters of an identity document are kept, never the full number (in line with Aadhaar rules on storing numbers).
- Repeat visitors: typing the mobile number fills in the last visit's details.
- Expected visitors can be noted for a date; at arrival the gate marks them arrived (pass printed), or the visit is cancelled.
- Check out by pass number (gate kiosk) or from the register. Closed entries cannot be changed.
- A visitor still inside after the set hours (setting dsk.overstay_hours, default 8) shows in the register in red and in the alerts bell.
- People and vehicles inside now; export of the day's register.
- API: GET/POST /api/visitors, GET /api/visitors/:id, PUT /api/visitors/:id, POST /api/visitors/:id/in, POST /api/visitors/out, POST /api/visitors/:id/cancel, GET /api/visitors/find, /hosts, /overstay.

## 13.3 Logistics

<a id="s-log-01"></a>

### US-LOG-01 · Transporters and freight — In progress (75%)

As the store keeper, I want transporters and freight: transporter master, freight rates, freight bills checked against dispatches.

Done when:

- Transporter: name (unique), transporter id (15-character GSTIN or e-way bill enrolment number, checked for shape), account in the books (supplier ledger), contact, phone, in use.
- Freight rate: transporter, from and to place, vehicle type (blank = any vehicle), per trip or per kg with a minimum charge, valid from / to.
- Rate used for a trip: the transporter's rate to the last drop's place valid on the trip date; a rate for the exact vehicle type comes before one for any vehicle, then the latest; per kg = max(minimum, rate x load weight).
- Item weights: kg per stock unit, used for load weights.
- Freight bill check: transporter, bill number (once per transporter), date, amount before GST, trips covered (only trips of that transporter that have left and are on no other bill). Shows freight as per rates, difference, shortage claims on those trips and the amount payable after claims. Approve if within 1% (or ₹1) of the rates, or with a note; dispute needs a note. The booked purchase bill is found by the transporter's ledger and bill number.

<a id="s-log-02"></a>

### US-LOG-02 · Dispatch planning — In progress (75%)

As the store keeper, I want dispatch planning: orders grouped into vehicle loads by route and capacity.

Done when:

- Not yet sent: posted sales invoices with goods and delivery challans of the last 30 days that are on no live trip, with place (customer's city, else state), weight (quantity x factor x item kg), value and whether an e-way bill is made; totals by place.
- Plan a trip DL/0001 onwards: date, transporter, vehicle type, capacity, vehicle number, driver, documents in drop order. Refused if a document is on another trip, chosen twice, or the load is over the capacity. Freight expected from the rates. Warnings: consignment over the e-way bill limit (setting gst.eway_limit) without an e-way bill, items without weight, no freight rate.
- A planned trip can be changed. Vehicle Left needs the transporter, a valid vehicle number (like MH12AB1234) and the LR number, and refuses while e-way bills are missing unless overridden.
- Cancel needs a reason; not once any delivery is confirmed or the trip is on a freight bill.

<a id="s-log-03"></a>

### US-LOG-03 · Proof of delivery — In progress (75%)

As the store keeper, I want proof of delivery: delivery confirmation with photo or signature and shortage claims.

Done when:

- For each drop of a trip that has left: delivered in full, short or damaged, or refused; who received it (not needed when refused), when (not before the vehicle left), and a photo of the signed copy (JPEG, PNG or WebP up to 2 MB).
- Short or damaged needs what was short and the claim value (more than 0, not more than the consignment value); refused needs the reason.
- When every drop is confirmed the trip becomes delivered. Shortage claims are taken off the transporter's freight bill (LOG-01). Deliveries not confirmed 3 days after leaving are counted on the summary.

## 13.4 Warehouse operations

<a id="s-wms-01"></a>

### US-WMS-01 · Put-away and pick lists — In progress (75%)

As the store keeper, I want put-away and pick lists: bin-wise put-away after receipt and pick lists for orders.

Done when:

- Bins inside a godown: code (one at a time, or aisles x racks x levels giving A-01-1 ...), zone, kind (rack, floor, bulk, cold, quarantine), capacity in units (blank = no limit), in use. A bin holding stock cannot be taken out of use or given a capacity below what it holds.
- Bin quantities are a sub-ledger of the godown's stock (the books keep stock by godown). Per item: in godown, in bins, billed but not yet picked, picked for orders not yet billed, to put away (stock not in a bin) and binned beyond stock (went out without a pick list).
- Put away: item, bin, quantity; not more than is waiting; not beyond a bin's room. Move between bins of the same godown. Take off a bin: only what is binned beyond stock.
- Pick list PL/0001 onwards for an open approved sales order or a posted sales invoice (not one billed from an order), one live pick list per document. Bins suggested oldest put-away first; short where bins do not hold enough.
- Confirm pick: as suggested or the bins actually used; a bin cannot give more than it holds; picking more than needed is refused; a short pick needs a note. Cancel needs a reason and puts picked goods back in their bins.

<a id="s-wms-02"></a>

### US-WMS-02 · Pack and dispatch scanning — In progress (75%)

As the store keeper, I want pack and dispatch scanning: scan items into packages, packing list and dispatch confirmation.

Done when:

- Scan into the open package: a unit barcode (counts the unit's factor, e.g. a box of 10), the item code or name, or a serial number (once only). Items not on the pick list, or beyond the quantity picked, are refused. The first scan opens package 1; closing a package (weight, size) makes the next scan open a new one.
- Mark packed: everything picked is packed and no package is open.
- Packing list: packages with items, quantities, serials, weights and sizes; printable.
- Confirm dispatch: vehicle or LR given, or taken from the Logistics trip the invoice went on.

<a id="s-14"></a>

# 14 Fleet

## 14.1 Fleet management

<a id="s-flt-01"></a>

### US-FLT-01 · Vehicle register — In progress (75%)

As the fleet manager, I want vehicle register: every vehicle with registration number (checked and shown in the RTO style), kind, fuel, seats, tank, expected mileage, owned/leased/hired; links to its own cost centre, the fixed asset, the vehicle loan and the van godown; odometer readings with meter change; driver assignment history; dispatches and van days of the vehicle.

Done when:

- **Register.** Registration number (spaces and dashes removed, checked against the state code + RTO + series + number pattern, BH series allowed; shown as "MH 12 AB 1234"); one number per company. Kind (truck, LCV, bus, car, two-wheeler, tractor, forklift, other), fuel (diesel, petrol, CNG, electric, hybrid), make, model, year, seats, tank size, expected km per litre, owned / leased / hired.
- **Links.** Each vehicle gets its own cost centre (category "Vehicles") so every posted cost can be reported by vehicle. Optional links to the fixed asset (depreciation flows into cost per km), the vehicle loan in Treasury, the branch and the van godown used by van sales.
- **Odometer.** Readings from the office, fuel fills, trips, inspections and job cards; a reading lower than the last is refused unless "meter changed" is ticked (kept with the reason). The vehicle's odometer only moves forward.
- **Driver.** Giving a vehicle to a driver closes the earlier assignment and moves the driver off any other vehicle.
- **Detail.** Readings, assignment history, dispatches (Logistics) and van days (Field Sales) of the vehicle.
- Sold vehicles stay for history and refuse new entries.

<a id="s-flt-02"></a>

### US-FLT-02 · Drivers — In progress (75%)

As the fleet manager, I want drivers: driver master with licence number and expiry, medical, phone, employee and login link, advance ledger; driver score from challans, accidents and flagged fuel fills; running balance.

Done when:

- Name, phone, licence number, class (LMV, HMV, ...) and expiry, hazardous-goods endorsement, badge number, medical expiry, joining date, employee record and login (either can link the phone Drive tab).
- Each driver gets an advance ledger "Driver Advance - Name" under Loans and Advances the first time money moves.
- **Score** out of 100: less 5 per challan, 15 per accident, 3 per flagged fuel fill in the last 12 months.
- **Balance**: advances, recoveries and cash paid out add; expenses he paid and cash returned take away. Shown on the list and in his account.

<a id="s-flt-03"></a>

### US-FLT-03 · Renewals, challans and accidents — In progress (75%)

As the fleet manager, I want renewals, challans and accidents: rC, insurance, PUC, fitness, permits, road tax and FASTag papers with renewal history and file; due list with 30/15/7-day reminders including driver licences; traffic challans with payment and recovery from the driver; accidents with insurance claim tracking.

Done when:

- **Papers.** RC, insurance, PUC, fitness, national and state permits, road tax, FASTag and other, with number, issuer, valid from/to, cost, paying ledger and a PDF or photo (3 MB). Renewing a paper (Renew on the due list) enters the new one and keeps the old one in history.
- **Due list.** Papers and driver licences/medicals ending within 7, 15, 30, 60 or 90 days, and those expired. Reminder steps at 30, 15 and 7 days, then daily once expired; they appear in the app's Alerts.
- **Challans.** Date, vehicle, driver (taken from the assignment on that day), offence, place, amount, status (unpaid, paid, contested, waived). Paid with "recover from driver" puts a recovery on the driver's account.
- **Accidents.** FA/ numbers, place, damage, third-party injury, FIR, insurance claim number, claimed, approved and received amounts, repair cost and status.

<a id="s-flt-04"></a>

### US-FLT-04 · Fuel log and mileage checks — In progress (75%)

As the fleet manager, I want fuel log and mileage checks: fuel fills with bill photo and paying mode; mileage by the full-tank method against the expected figure; checks for overfill beyond the tank, rate out of band, odometer going back and low mileage; pump or fuel-card statement import that matches and adds fills.

Done when:

- **Fill.** Date, vehicle, driver, odometer, litres (kg for CNG), rate or amount (one is worked out from the other; they must agree within 1%), full tank or not, station, bill number, bill photo, paid by cash, bank, fuel card, pump credit, FASTag or the driver.
- **Mileage** by the full-tank method: from one full fill to the next, km run ÷ litres put in since. Shown against the vehicle's expected figure.
- **Checks** marked on the fill: litres more than 5% over the tank size, rate outside the usual pump band for the fuel (diesel ₹70-120, petrol ₹80-130, CNG ₹60-110), odometer lower than or the same as the last fill, mileage more than 15% below expected, a second fill on the same day.
- **Import.** A pump or fuel-card statement (CSV) is matched to fills by vehicle, date and litres; unmatched lines are added as fills from the import.

<a id="s-flt-05"></a>

### US-FLT-05 · Trip sheets, tolls and driver advances — In progress (75%)

As the fleet manager, I want trip sheets, tolls and driver advances: trips started from a dispatch, a van day or freely; advance, expenses by head (toll, parking, loading, bhatta, police/RTO, repair, food); FASTag statement import placed on the open trip; closing settles the driver's account; driver advance ledger with recoveries and cash returned.

Done when:

- **Trip.** FT/ numbers. Start from a dispatch (Logistics), a van day (Field Sales) or freely; own use or hired out (with freight). Start odometer, from, to, purpose, advance (cash or bank chosen).
- **Expenses** by head: toll, parking, loading/unloading, driver allowance (bhatta), police/RTO, road repair, food and stay, other; paid by the driver, the company or FASTag.
- **FASTag.** Statement import by transaction id (each once); a toll is placed on the trip the vehicle was on at that time.
- **Close** with end odometer: km run, cost per km of the trip; what the driver spent goes on his account against the advance.
- **Driver account.** Advances, expenses, cash returned, recoveries and payouts with a running balance.

<a id="s-flt-06"></a>

### US-FLT-06 · Service plans, job cards and defects — In progress (75%)

As the fleet manager, I want service plans, job cards and defects: service plans by km or days whichever first, with standard sets for heavy and light vehicles; due list; workshop job cards with labour, outside work and parts issued from stock, GST, closing resets the plans; defects from drivers and daily inspections, unsafe puts the vehicle in the shop.

Done when:

- **Plans.** Each task every N km and/or N days, whichever comes first. Standard sets for heavy (engine oil 20,000 km/180 days, greasing 5,000 km/30 days, ...) and light vehicles.
- **Due list.** Overdue, due soon (within 10% of the km interval, at least 500 km, or within 15 days), and the next due km or date.
- **Job cards.** FJ/ numbers; service, repair, breakdown, accident or tyre work; complaint, work done, labour, outside work, parts (issued from stock through a stock journal, or bought), GST and whether credit can be claimed. Closing a job card sets the plans it covers as done at that odometer and date, and takes the vehicle out of the shop.
- **Defects** from drivers, inspections or the office, with photo and severity; "unsafe" puts the vehicle in the shop at once. A defect can be linked to a job card or dismissed with a reason.
- **Daily inspection** checklist of 10 items; anything not OK becomes a defect.

<a id="s-flt-07"></a>

### US-FLT-07 · Tyres — In progress (75%)

As the fleet manager, I want tyres: tyre register by serial with position on a vehicle; fit, rotate, remove, retread and scrap with km run on each fitting; cost per km of each tyre; one tyre per position.

Done when:

- Tyre register by serial with make, size, cost and date bought; status in stock, fitted, retreaded or scrapped.
- Moves: fit to a position on a vehicle (one tyre per position), rotate, remove, retread (cost), scrap. Odometer at each move gives km run per fitting and in total; cost per km of the tyre.
- History of each tyre.

<a id="s-flt-08"></a>

### US-FLT-08 · Cost per km and posting to books — In progress (75%)

As the fleet manager, I want cost per km and posting to books: cost per km by vehicle and head (fuel, service, tyres, papers spread over their period, fines, tolls and trip costs, depreciation from the fixed asset); posting of unposted costs as one voucher per paying account with each vehicle's cost centre; GST s.17(5) blocked credit for passenger vehicles of 13 seats or less.

Done when:

- **Cost per km** for a period by vehicle and by head: fuel, service and repairs, tyres, insurance/tax/permits (spread over the days the paper covers), fines, tolls and trip expenses, depreciation (from the linked fixed asset's book depreciation). Trend over six months.
- **Post to books.** Fuel, papers, challans, trip expenses, job cards and driver transactions not yet in the books are listed. One voucher per paying account: cash or bank as a payment; a supplier or the driver's advance account as a journal. Each line goes to its expense ledger (made on first use under Indirect Expenses, cost centres on) with the vehicle's cost centre. An item's own paying ledger wins over the one chosen on the screen.
- **GST.** Credit on motor vehicles of 13 seats or less (and their repairs, insurance and fuel) is blocked under s.17(5) of the CGST Act; the GST is added to the cost. A job card with claimable GST is refused here: book it as a purchase bill (PI01) and mark it booked.

<a id="s-flt-09"></a>

### US-FLT-09 · Driver phone tab — In progress (75%)

As the fleet manager, I want driver phone tab: drive tab in the phone app for any login linked to a driver: own vehicle and papers, daily checklist (problems become defects), start and end trip, trip expenses, fuel with bill photo, report a problem with photo, advance balance; works offline through the phone queue.

Done when:

- Shown to any login linked to a driver (directly or through the employee record), whatever its role, when Fleet is switched on.
- Own vehicle, odometer, today's check, advance balance; papers of the vehicle and his licence with days left.
- Daily check (10 items, problems become defects), start trip, add trip expense, end trip, fuel fill with bill photo, report a problem with photo.
- Entries made without signal wait on the phone and are sent later, once.
- The driver can only act on the vehicle given to him.

<a id="s-flt-10"></a>

### US-FLT-10 · Fleet dashboard and alerts — In progress (75%)

As the fleet manager, I want fleet dashboard and alerts: dashboard of vehicles in use, workshop, papers expired and due, service due, open job cards, unsafe reports, fuel fills to check, challans, claims, open trips, idle vehicles, driver balances and costs not in books; month cost by head and six-month trend; fleet alerts in the app's Alerts.

Done when:

- Tiles (each opens its screen): vehicles in use, in workshop, papers expired, to renew in 30 days, service overdue and due soon, open job cards, unsafe reports, fuel fills to check, unpaid challans, insurance claims pending, open trips (and over 3 days), idle 7+ days, drivers' net balance, costs not yet in the books.
- This month by head with cost per km and utilisation; highest cost per km vehicles; six-month trend.
- Alerts (papers, licences, service, unsafe defects, long trips) appear in the app's Alerts under "Fleet".
- **Module switch.** Fleet can be switched off per company in the Console: its menu, routes and the Drive tab go away.

<a id="s-15"></a>

# 15 ESG

## 15.1 ESG and BRSR

<a id="s-esg-01"></a>

### US-ESG-01 · Setup: sites, settings and emission factors — Built

As the ESG officer, I want setup: sites, settings and emission factors: factors. On first use each company gets Indian starting factors: CEA CO2 baseline grid factor (0.727 kg/kWh, v20 for 2023-24), IPCC 2006 fuel factors with net calorific values (diesel, petrol, LPG, PNG, coal, furnace oil, biomass), vehicle fuels, AR5 refrigerant GWPs (R-22, R-410A, R-32, R-134a), rooftop solar and green power at zero, and rough spend-based Scope 3 factors per rupee. Every factor shows its source and year and can be changed; "work out again" recalculates entries of years not locked. Settings. PPP rate (IMF, rupees per international dollar) for BRSR Core PPP intensity, output un.

Done when:

- **Factors.** On first use each company gets Indian starting factors: CEA CO2 baseline grid factor (0.727 kg/kWh, v20 for 2023-24), IPCC 2006 fuel factors with net calorific values (diesel, petrol, LPG, PNG, coal, furnace oil, biomass), vehicle fuels, AR5 refrigerant GWPs (R-22, R-410A, R-32, R-134a), rooftop solar and green power at zero, and rough spend-based Scope 3 factors per rupee. Every factor shows its source and year and can be changed; "work out again" recalculates entries of years not locked.
- **Settings.** PPP rate (IMF, rupees per international dollar) for BRSR Core PPP intensity, output unit and output per year, revenue per year when the books are not complete, person-hours per year, commuting distance and working days, departments counted as workers, and Section A facts (listed, exchanges, paid-up, contact, boundary, assurance provider, NIC codes).
- **Sites.** Plants, offices, warehouses; made from the branches in one click or added by hand.
- **Maps.** Bought items that are fuel or power (with units per item unit, e.g. 1 barrel = 200 litres) so purchase bills fill activity data; expense, purchase and fixed-asset ledgers mapped to GHG Protocol Scope 3 categories. "Suggest" maps unmapped ledgers by group and name (freight 4, travel 6, waste 5, fixed assets 2, purchases and other expenses 1; salaries, taxes, interest, power and fuel left out).
- **Year lock.** Approve and lock a year once final: no entry in its months can change; only the owner can unlock.

<a id="s-esg-02"></a>

### US-ESG-02 · Energy and emissions data (Scope 1 and 2) — Built

As the ESG officer, I want energy and emissions data (Scope 1 and 2): entries. Month, site, what was used (factor) and quantity; kg CO2e and GJ are worked out with the factor at save time. Optional amount, note and evidence (bill, meter photo or PDF up to 3 MB). Pull from bills. Purchase bills of mapped fuel and power items become entries (quantity × units per item), one per bill and factor, never twice; the site follows the bill's branch. Pull fleet fuel. Each diesel, petrol or CNG fill in the Fleet fuel log becomes a mobile combustion entry; electric vehicles are skipped. Import. Rows pasted from Excel (month, site, code, quantity, amount, note); every row is .

Done when:

- **Entries.** Month, site, what was used (factor) and quantity; kg CO2e and GJ are worked out with the factor at save time. Optional amount, note and evidence (bill, meter photo or PDF up to 3 MB).
- **Pull from bills.** Purchase bills of mapped fuel and power items become entries (quantity × units per item), one per bill and factor, never twice; the site follows the bill's branch.
- **Pull fleet fuel.** Each diesel, petrol or CNG fill in the Fleet fuel log becomes a mobile combustion entry; electric vehicles are skipped.
- **Import.** Rows pasted from Excel (month, site, code, quantity, amount, note); every row is checked first and nothing is saved if one is wrong.
- **Approve and lock.** Entries start as draft; a reviewer approves them; a changed entry goes back to draft. Locked years refuse changes.

<a id="s-esg-03"></a>

### US-ESG-03 · Scope 3 and GHG inventory — In progress (70%)

As the ESG officer, I want scope 3 and GHG inventory: scope 3 from spend. Debits to mapped ledgers in the year × the category factor per rupee; plus Scope 3 activity entries (air km, tonne-km); plus employee commuting estimated as average headcount × km each way × 2 × working days. Inventory. Scope 1, 2 and 3 by source, site and month, energy in GJ with renewable share, intensity per ₹ crore, per US$ million PPP and per unit of output, against the previous year; draft entries counted.

Done when:

- **Scope 3 from spend.** Debits to mapped ledgers in the year × the category factor per rupee; plus Scope 3 activity entries (air km, tonne-km); plus employee commuting estimated as average headcount × km each way × 2 × working days.
- **Inventory.** Scope 1, 2 and 3 by source, site and month, energy in GJ with renewable share, intensity per ₹ crore, per US$ million PPP and per unit of output, against the previous year; draft entries counted.

<a id="s-esg-04"></a>

### US-ESG-04 · Water and waste — Built

As the ESG officer, I want water and waste: water. Withdrawal by source (surface, ground, third party, seawater, rain, other), discharge by destination and treatment level, recycled water, by month and site, with a flag for water-stressed areas. Consumption = withdrawal − discharge. Waste. BRSR categories (plastic, e-waste, bio-medical, C&D, battery, radioactive, other hazardous, other non-hazardous) and what was done (recycled, re-used, other recovery, incinerated, landfilled, other disposal, stored). Hazardous, e-waste, bio-medical, battery and radioactive waste need the authorised handler.

Done when:

- **Water.** Withdrawal by source (surface, ground, third party, seawater, rain, other), discharge by destination and treatment level, recycled water, by month and site, with a flag for water-stressed areas. Consumption = withdrawal − discharge.
- **Waste.** BRSR categories (plastic, e-waste, bio-medical, C&D, battery, radioactive, other hazardous, other non-hazardous) and what was done (recycled, re-used, other recovery, incinerated, landfilled, other disposal, stored). Hazardous, e-waste, bio-medical, battery and radioactive waste need the authorised handler.

<a id="s-esg-05"></a>

### US-ESG-05 · Workforce and safety — Built

As the ESG officer, I want workforce and safety: from HRMS. Employees and workers (by department list in settings) at year end by gender, permanent and other (fixed-term), leavers and turnover rate on the average of opening and closing headcount, PF and ESI cover, training hours attended per person. From payroll. Gross wages of posted runs, share paid to women (BRSR Core 6), median yearly pay by gender. Safety register. Lost-time injuries (need days lost), recordable, high-consequence, fatalities, near misses, first aid; numbered SI/0001. LTIFR = (LTI + high-consequence + fatalities) × 10^6 ÷ person-hours (typed, or estimated as average head.

Done when:

- **From HRMS.** Employees and workers (by department list in settings) at year end by gender, permanent and other (fixed-term), leavers and turnover rate on the average of opening and closing headcount, PF and ESI cover, training hours attended per person.
- **From payroll.** Gross wages of posted runs, share paid to women (BRSR Core 6), median yearly pay by gender.
- **Safety register.** Lost-time injuries (need days lost), recordable, high-consequence, fatalities, near misses, first aid; numbered SI/0001. LTIFR = (LTI + high-consequence + fatalities) × 10^6 ÷ person-hours (typed, or estimated as average headcount × 8 h × working days).

<a id="s-esg-06"></a>

### US-ESG-06 · Governance register and policies — Built

As the ESG officer, I want governance register and policies: policies. One row per NGRBC principle: policy, board approved, web link, extends to value chain (BRSR Section B). Register. Complaints by stakeholder group (filed, pending at year end, including older ones still pending), fines and penalties with amount, bribery and conflict-of-interest cases, cyber incidents, data breaches, product recalls, green credits. From the books. Days of accounts payable (creditors at year end ÷ purchases and expenses × 365), purchases from MSMEs and from within India, top-10 supplier and customer concentration, related-party purchases (supplier onboarding flag); cust.

Done when:

- **Policies.** One row per NGRBC principle: policy, board approved, web link, extends to value chain (BRSR Section B).
- **Register.** Complaints by stakeholder group (filed, pending at year end, including older ones still pending), fines and penalties with amount, bribery and conflict-of-interest cases, cyber incidents, data breaches, product recalls, green credits.
- **From the books.** Days of accounts payable (creditors at year end ÷ purchases and expenses × 365), purchases from MSMEs and from within India, top-10 supplier and customer concentration, related-party purchases (supplier onboarding flag); customer complaints from Helpdesk tickets.

<a id="s-esg-07"></a>

### US-ESG-07 · Value chain partners — Built

As the ESG officer, I want value chain partners: who. Suppliers and customers each with 2% or more of the year's purchases or sales, biggest first until 75% is covered (SEBI March 2025 value chain rule), straight from posted bills and invoices. Questionnaire. Ten yes / partly / no questions per supplier (GHG measured, target, renewable, PCB consents, hazardous waste, PF/ESI, child labour, safety, code of conduct, certification), weighted score out of 100 kept per year.

Done when:

- **Who.** Suppliers and customers each with 2% or more of the year's purchases or sales, biggest first until 75% is covered (SEBI March 2025 value chain rule), straight from posted bills and invoices.
- **Questionnaire.** Ten yes / partly / no questions per supplier (GHG measured, target, renewable, PCB consents, hazardous waste, PF/ESI, child labour, safety, code of conduct, certification), weighted score out of 100 kept per year.

<a id="s-esg-08"></a>

### US-ESG-08 · BRSR report and BRSR Core — Built

As the ESG officer, I want bRSR report and BRSR Core: bRSR. Section A, Section B and the nine principles of Section C in the SEBI numbering; each question answered from Numera data (tables for current and previous year) or typed (text, number, yes/no), with "only unanswered", export and print. Typed answers save when leaving the box; a locked year refuses changes. BRSR Core. The nine attributes with KPIs for reasonable assurance: GHG, water, energy, waste, wellbeing and safety, gender (wages to women, POSH), inclusive development (MSME and India sourcing, smaller towns), fairness (data breaches, payable days), openness (concentration, related par.

Done when:

- **BRSR.** Section A, Section B and the nine principles of Section C in the SEBI numbering; each question answered from Numera data (tables for current and previous year) or typed (text, number, yes/no), with "only unanswered", export and print. Typed answers save when leaving the box; a locked year refuses changes.
- **BRSR Core.** The nine attributes with KPIs for reasonable assurance: GHG, water, energy, waste, wellbeing and safety, gender (wages to women, POSH), inclusive development (MSME and India sourcing, smaller towns), fairness (data breaches, payable days), openness (concentration, related parties). Intensities per ₹ crore of turnover, per US$ million PPP and per unit of output; each number names its source; warnings for drafts, missing months, missing PPP rate or output.

<a id="s-esg-09"></a>

### US-ESG-09 · MSME ESG scorecard — In progress (70%)

As the ESG officer, I want mSME ESG scorecard: questions. 24 questions banks, buyers and rating agencies ask small companies, in Environment (40), Social (30) and Governance (30). Numera answers what its data shows (months measured, renewable use, targets, water, waste recovered, PF cover, women share, safety, training, policies, days payable, fines, breaches); a typed answer wins. Score. Weighted score per pillar, overall out of 100, grade A (80+), B (60+), C (40+), D; gaps sorted by the points each would add, with a tip; previous year shown.

Done when:

- **Questions.** 24 questions banks, buyers and rating agencies ask small companies, in Environment (40), Social (30) and Governance (30). Numera answers what its data shows (months measured, renewable use, targets, water, waste recovered, PF cover, women share, safety, training, policies, days payable, fines, breaches); a typed answer wins.
- **Score.** Weighted score per pillar, overall out of 100, grade A (80+), B (60+), C (40+), D; gaps sorted by the points each would add, with a tip; previous year shown.

<a id="s-esg-10"></a>

### US-ESG-10 · Targets and ESG dashboard — Built

As the ESG officer, I want targets and ESG dashboard: targets. Scope 1, 2, 1+2, 3, energy, water, waste, LTIFR as a % cut from a base year; renewable share, waste recovered, women share, training hours as a level to reach. Progress = how far along the way, with met / on track (50%+) / behind. Dashboard. Scope 1+2 with change on last year, Scope 3, intensity, energy, renewable share, water, waste, people, LTIFR, fines, pending complaints, BRSR answered, scorecard and quickest gains, drafts to approve and months with no data.

Done when:

- **Targets.** Scope 1, 2, 1+2, 3, energy, water, waste, LTIFR as a % cut from a base year; renewable share, waste recovered, women share, training hours as a level to reach. Progress = how far along the way, with met / on track (50%+) / behind.
- **Dashboard.** Scope 1+2 with change on last year, Scope 3, intensity, energy, renewable share, water, waste, people, LTIFR, fines, pending complaints, BRSR answered, scorecard and quickest gains, drafts to approve and months with no data.

## 15.2 Print formats

<a id="s-prn-01"></a>

### US-PRN-01 · Quotations, orders and challans in the print template — In progress (30%)

As the ESG officer, I want quotations, orders and challans in the print template: oV01 prints quotations, sales orders, delivery challans (three copies, Rule 55), purchase orders, goods receipts and rejections in the party's PT01 template: logo, colour, signatory, signature, footer, per-document terms; our company is always the issuer; CGST/SGST or IGST columns.

Done when:

- Quotation, sales order, delivery challan, purchase order, goods receipt, rejection in/out print in the party's template (PT01): logo, colour, font, size, signatory, signature picture, footer.
- Our company is always the issuer on top; the party is in the box (Quotation to, Order from, Consignee, Order placed on, Received from, Returned to). Before, a purchase order showed the supplier on top and our name nowhere.
- Tax columns as on invoices: CGST and SGST within the state, IGST otherwise.
- Standard terms per document type in the template (Terms on a quotation / sales order / delivery challan / purchase order), used when the document has none.
- Delivery challan: Original for Consignee, Duplicate for Transporter, Triplicate for Consigner (Rule 55), with a receiver's signature line. A quotation shows our bank account; a PO shows Deliver to and asks the supplier to quote the PO number.

<a id="s-prn-02"></a>

### US-PRN-02 · Invoice print corrections — In progress (30%)

As the ESG officer, I want invoice print corrections: debit note for goods returned carries our name as issuer; export buyer shown as outside India; due date hidden on notes; Rule 46 gaps (our address, buyer address, HSN, words) shown above the sheet.

Done when:

- A debit note for goods sent back to a supplier is issued by us: our name on top, the supplier in To (supplier). Before, the supplier's name was on top.
- Export buyer without GSTIN shows Outside India (export) instead of Unregistered.
- Credit and debit notes no longer show the original bill's due date.
- Above the sheet (not printed): what Rule 46 needs but the masters lack (our address, the buyer's address for B2B or 50,000 and above, HSN/SAC, amount in words).

<a id="s-prn-03"></a>

### US-PRN-03 · Export and SEZ place of supply — In progress (30%)

As the ESG officer, I want export and SEZ place of supply: an export to an overseas buyer defaults to place of supply 96 and takes IGST; a supply to an SEZ unit is inter-State (IGST Act s.7(5)) even within our state.

Done when:

- Sale to an overseas buyer with no state: place of supply 96 Foreign Country (it was our own state, which put CGST and SGST on an export with payment of tax).
- Sale to an SEZ unit (or an export) is an inter-State supply under IGST Act s.7(5): IGST, even when the SEZ is in our state. Under LUT no tax, as before.

<a id="s-prn-04"></a>

### US-PRN-04 · Invoice PDF matches the printed invoice — In progress (30%)

As the ESG officer, I want invoice PDF matches the printed invoice: pDF (email and signed): same title as print incl. export LUT/IGST declaration, copy marking, state names and codes, place of supply, reverse charge, tax per line, HSN summary, e-invoice IRN with signed QR code, UPI QR, credit/debit note reference and reason, certified line.

Done when:

- Same title as the print: Tax Invoice, Bill of Supply (with the composition declaration), Credit Note, Debit Note, Export Invoice (supply under LUT without payment of IGST / with payment of IGST).
- Original for Recipient marking, our state, the buyer's address, state name and code, place of supply with name, reverse charge Yes/No, order reference.
- Lines show GST rate and tax amount (Rule 46) and the amount; other charges listed; HSN summary beside the totals; TCS and foreign currency value.
- e-Invoice: IRN, Ack No. and date and the signed QR code drawn as a QR; practice IRNs say so. UPI QR code for the amount due.
- Credit/debit note: Against <invoice> dated ..., reason. Amount in words; certified line.

<a id="s-prn-06"></a>

### US-PRN-06 · Voucher print (receipt, payment, journal, contra) — In progress (55%)

As the ESG officer, I want voucher print (receipt, payment, journal, contra): vP01 prints any voucher: our letterhead, the party who paid or was paid, bank and cheque/UPI details, lines with bill references, amount in figures and words, narration, Prepared/Checked/Approved or Receiver's signature and authorised signatory.

Done when:

- Print button on an opened voucher (Receipt, Payment, Journal, Contra) and menu Accounting > Vouchers > Voucher Print.
- Our letterhead (default print template's colour, logo, signatory and signature), voucher title, number, date, reference.
- Receipt: Received with thanks from (name, address, GSTIN) and Received in (bank or cash, cheque/UPI number and date, 'subject to realisation' for cheques). Payment: Paid to and Paid from.
- Every line with its bill references, totals, amount in figures and words, narration.
- Signature boxes: Prepared by (the user who entered it), Checked by, Approved by (Receiver's signature on a payment), For <company> Authorised Signatory.
- API: GET /api/vouchers/:id/print.

<a id="s-prn-08"></a>

### US-PRN-08 · Reminder letter and payslip prints — In progress (55%)

As the ESG officer, I want reminder letter and payslip prints: payment reminder prints alone on a letterhead with the customer's address; payslip shows net pay in words; Form 130 no longer shows a minus zero.

Done when:

- Payment reminder: printing shows only the letter, on our letterhead (name, address, phone, email, GSTIN), with the date and the customer's name and address.
- Payslip: net pay in words under the net pay.
- Form 130 Part B: 'Less tax deducted by this employer' shows 0 instead of -0 when nothing was deducted.

<a id="s-prn-09"></a>

### US-PRN-09 · Gate pass, visitor pass and barcode labels — In progress (35%)

As the ESG officer, I want gate pass, visitor pass and barcode labels: visitor and gate pass print alone on A5 with company name, purpose, ID and signature lines; barcode label price includes GST as the buyer pays it.

Done when:

- Visitor and gate pass print alone on A5 with company name, purpose, ID and signature lines; barcode label price includes GST as the buyer pays it.

<a id="s-prn-10"></a>

### US-PRN-10 · Pick list and packing list prints — In progress (35%)

As the ESG officer, I want pick list and packing list prints: warehouse pick list and packing list print alone on A4 portrait with the company name and checked-by lines, without the screen around them.

Done when:

- Warehouse pick list and packing list print alone on A4 portrait with the company name and checked-by lines, without the screen around them.

<a id="s-prn-11"></a>

### US-PRN-11 · Export packing list with exporter IEC — In progress (55%)

As the ESG officer, I want export packing list with exporter IEC: company profile keeps the Importer-Exporter Code; the export packing list shows exporter (name, address, GSTIN, IEC) and consignee (address, country).

Done when:

- Company profile keeps the Importer-Exporter Code; the export packing list shows exporter (name, address, GSTIN, IEC) and consignee (address, country).

<a id="s-prn-12"></a>

### US-PRN-12 · HR letter print — In progress (55%)

As the ESG officer, I want hR letter print: hR letters print alone on A4 under the company letterhead (name, address, phone, email, CIN).

Done when:

- HR letters print alone on A4 under the company letterhead (name, address, phone, email, CIN).

<a id="s-prn-13"></a>

### US-PRN-13 · Board meeting notice and minutes — In progress (55%)

As the ESG officer, I want board meeting notice and minutes: print gives the notice of meeting (agenda, date, place, by order of the Board) or the minutes (present, leave of absence, chair, business and result, minutes text, chairperson with date and place); minutes no longer cut at 200 characters.

Done when:

- Print gives the notice of meeting (agenda, date, place, by order of the Board) or the minutes (present, leave of absence, chair, business and result, minutes text, chairperson with date and place); minutes no longer cut at 200 characters.

<a id="s-prn-14"></a>

### US-PRN-14 · Customer portal statement print — In progress (55%)

As the ESG officer, I want customer portal statement print: the statement of account in the customer portal prints alone on A4 with our name, the customer and the period.

Done when:

- The statement of account in the customer portal prints alone on A4 with our name, the customer and the period.

<a id="s-prn-15"></a>

### US-PRN-15 · Report prints — In progress (35%)

As the ESG officer, I want report prints: tab strips and empty answer boxes no longer print; typed answers print as text (BRSR, ESG scorecard); Board MIS pack prints whole on A4 portrait.

Done when:

- Tab strips and empty answer boxes no longer print; typed answers print as text (BRSR, ESG scorecard); Board MIS pack prints whole on A4 portrait.

<a id="s-16"></a>

# 16 Production

## 16.1 Manufacturing

<a id="s-mfg-01"></a>

### US-MFG-01 · Bill of materials — In progress (75%)

As the production manager, I want bill of materials: raw materials and quantities per finished item.

Done when:

- BOM1 Bill of Materials: the recipe for one product. It says how much one batch makes (for example 1,000 blocks) and lists, per batch, the inputs, any by-products and any scrap. Quantities are in each item's main unit.
- Each input can carry a normal wastage %, added to what is issued: 25 bags with 4% wastage issues 26 bags.
- By-products and scrap carry a set rate. When produced they come into stock at that rate, and their value is taken off the cost of the main product (the usual "net realisable value" treatment of by-products and scrap in AS 2).
- A product cannot be its own input; an item cannot be listed twice on the same side; at least one input is required. Names are unique per company.
- A product can have several recipes; one can be marked default. Recipes can be made inactive; they are never deleted, since production entries point to them.
- The recipe shows its cost per unit now: inputs (with wastage) at today's stock rate, less by-products and scrap at their set rates, divided by the batch quantity.
- An input that has its own recipe is marked, so a sub-assembly can be made first.
- Production entries (SJ01) and production orders (PRD1) are filled from the recipe for any quantity; the quantities can then be changed to what was actually used.

<a id="s-mfg-02"></a>

### US-MFG-02 · Production entry and orders — In progress (75%)

As the production manager, I want production entry and orders: record production, consume materials, add finished goods.

Done when:

- PRD1 Production Orders: a plan to make a quantity of a product from a recipe, with an optional due date. Numbered PRD/YY-YY/0001.
- On saving, it shows the materials needed (with wastage), stock in hand and any shortage, and the estimated cost per unit.
- Production is entered on SJ01 Stock Journal ("Record Production" opens it filled from the order's pending quantity). A production entry issues the materials (valued at their stock rate on that date), brings in the product, and brings in by-products and scrap at their set rates. The product takes the cost of materials plus any extra cost (labour, power) less by-products and scrap. No accounting entry is posted: stock value moves between items, and the extra cost was already booked as an expense.
- A production entry against an order must produce the order's item, cannot be dated before the order, and is refused once the order is closed or cancelled. By-products and scrap cannot be valued above the cost consumed.
- The order shows made, pending, the actual cost per unit so far, materials planned, issued and still to issue, and its entries. State: Open, Part done, Completed, Closed, Cancelled.
- An order with production entries can only be closed (with a reason). One with none can be cancelled. Cancelling a production entry (on SJ01) gives back the pending quantity.

<a id="s-mfg-03"></a>

### US-MFG-03 · Work in progress — In progress (75%)

As the production manager, I want work in progress: track materials and cost in production.

Done when:

- Each company gets one **Work in Progress** godown (made the first time it is needed). It never becomes the default godown for purchases, sales, opening stock or stock journals.
- On a production order (PRD1), **Issue to WIP** moves the materials still to issue (BOM quantity for the pending output, with wastage, less what is already in WIP) from the store to the WIP godown. It is a stock transfer tagged with the order.
- **Make from WIP** records production: a stock journal against the order that uses from WIP the BOM quantity for the quantity made (capped at what is in WIP), or **everything left in WIP** when the order is completed. Scrap and by-products come in at their set rate as in MFG-02. Labour and overheads can be added.
- **Return to Store** moves unused material back (all, or chosen lines; never more than is in WIP for that order).
- **WIP register (WIP1)**: per order, the materials in WIP on a date, valued at the stock rate, with the age of the order. Orders closed or cancelled with material still in WIP are flagged "return to store"; orders open over 30 days are flagged. The total ties to the stock value of the WIP godown; any difference is shown as stock moved there by a plain transfer.

<a id="s-mfg-04"></a>

### US-MFG-04 · Job work in and out (ITC-04) — In progress (75%)

As the production manager, I want job work in and out (ITC-04): send and receive material for job work, ITC-04 data.

Done when:

- **Delivery challan** (JWO/yy-yy/nnnn) to a job worker: items, quantity, type (inputs or capital goods), nature of job work. Goods move by stock transfer to a godown kept for that job worker ("At job worker: name"). They stay our stock at cost; no tax is charged.
- **Receipt back** (JWR/…) against a challan, with the job worker's challan number and date:
- Each challan line shows the balance still with the job worker and the due date: **1 year for inputs, 3 years for capital goods** (Section 143(1)(a),(b)). After that the line is flagged **overdue: deemed supply** on the day sent.
- Cancelling a receipt cancels its stock entries; a challan can be cancelled only after its receipts are cancelled.

<a id="s-mfg-05"></a>

### US-MFG-05 · Scrap and by-products — In progress (75%)

As the production manager, I want scrap and by-products: record scrap and by-product output.

Done when:

- Bills of materials (MFG-01) list scrap and by-products with a quantity and a set rate. Production entries (MFG-02) take them into stock at that rate, and the rest of the cost goes to the main product.
- New report **Scrap and By-products (SCR1)** under Inventory, Manufacturing. For the period it shows:
- Scrap is sold on a normal sales invoice at its own HSN and GST rate (e.g. metal scrap, with RCM where it applies).

<a id="s-mfg-06"></a>

### US-MFG-06 · Material planning (MRP) — In progress (75%)

As the production manager, I want material planning (MRP): plan purchases and production from orders.

Done when:

- New report **Material Planning (MRP1)** under Inventory, Manufacturing, as on today.
- **Make**: for each product on open sales orders, quantity still to deliver − stock − quantity still to make on open production orders = **to make**. This uses the product's default (or first active) bill of materials. Products with no bill of materials are shown as **to buy**.
- **Buy**: materials needed for open production orders (their pending quantity) and for the quantities to make, exploded through the bill of materials with wastage. Then needed − stock − pending on open purchase orders = **to buy**, with its value at stock rates.
- Buttons take the user to Production Orders and Purchase Order to act on the plan.

<a id="s-mfg-07"></a>

### US-MFG-07 · Quality checks — In progress (75%)

As the production manager, I want quality checks: inspect incoming and finished goods.

Done when:

- **Inspection plan (QCP1)** per stock item: when it is inspected (on receipt from suppliers, after production, or both), the sample size (% of the lot, at least 1; blank = whole lot) and the parameters. A parameter is either a measured value with a lower and/or upper limit and a unit, or a pass / fail check.
- **Waiting for inspection (QC01)**: every purchase bill or goods receipt line (on receipt) and every production entry's main output (after production) of a planned item, not yet inspected, with the supplier and quantity. By-products and scrap at a set rate are not inspected.
- **Inspection**: results for each parameter are judged against the limits (verdict pass / fail). The inspector enters the quantity rejected; it moves by stock transfer from the receiving godown to the **Rejected Stock** godown (made the first time; never a default godown), ready for a purchase return, rework or scrap. Outcome: accepted, part rejected, or rejected.
- A failed result with nothing rejected needs a reason: it is recorded as **accepted on deviation**.
- Cancelling an inspection cancels its rejection transfer and puts the lot back in the queue.
- **Rejection Analysis (QCR1)**: by supplier and by item for the period: lots, quantity received, rejected, rejection %, failed lots and lots accepted on deviation; lots waiting and lots waiting over 7 days.

<a id="s-mfg-08"></a>

### US-MFG-08 · Product costing — In progress (75%)

As the production manager, I want product costing: cost per unit from materials, labour and overheads.

Done when:

- New report **Product Costing (CS01)** under Inventory, Manufacturing. For each product made in the period it shows:
- Where one entry makes several main products, costs are shared as the entry shared them (by cost share % or value).
- **Standard cost** is the product's default bill of materials at today's stock rates, less scrap credit. **Variance %** = (actual − standard) ÷ standard. Over +5% shows red, under −5% green.

## 16.2 Plant maintenance

<a id="s-pm-01"></a>

### US-PM-01 · Machine register — In progress (75%)

As the production manager, I want machine register: machines and equipment with specs, location, warranty and history.

Done when:

- Machine: code (M0001 onwards, or typed; unique), name, category, make, model, serial number, location or line, installed on, warranty until, criticality (A stops production, B slows it, C standby), working hours a day (for availability), specifications (name and value pairs), optional link to the fixed asset it is booked as, status active, idle or scrapped.
- Hour meter readings by date; a reading lower than an earlier one (or higher than a later one) is refused. The latest reading is the machine's meter.
- List: open jobs ("Under repair"), breakdowns and maintenance cost in the last 12 months, warranty ending within 60 days or expired.
- Machine page: specifications, preventive plans with next due, and the full history of jobs with downtime and cost.

<a id="s-pm-02"></a>

### US-PM-02 · Preventive maintenance — In progress (75%)

As the production manager, I want preventive maintenance: schedules by days or running hours, checklists and due alerts.

Done when:

- Plan per machine: the work, every so many days and/or every so many running hours (whichever comes first), checklist (one point a line), last done date and hours, active or paused.
- Next due: last done date + days (first time: from installation), and last done hours + interval against the hour meter. Overdue when either is passed; Due when within 7 days or within 10% of the hour interval (at least 8 hours).
- Start Job opens a preventive job with the checklist copied in; one open job per plan.
- Closing the job needs every checklist point ticked Done or Not OK (with a note); it sets the plan's last done date and hours, so the next due moves on.
- Summary on every maintenance screen: overdue, due soon, machines down, open jobs.

<a id="s-pm-03"></a>

### US-PM-03 · Breakdowns, spares and downtime — In progress (75%)

As the production manager, I want breakdowns, spares and downtime: breakdown tickets, spares issued from stock, repair cost and downtime analysis.

Done when:

- Report Breakdown: machine, time it stopped (India time), what went wrong, technician. Job numbers MJ/0001 onwards.
- Spares issued from stock: a stock journal (consumption) is made through Inventory with the narration naming the job and machine; its stock value is added to the job's spares cost. A job with spares cannot be cancelled until those journals are cancelled.
- Close Job: work started and finished (not before the report), cause found and action taken (required for breakdowns), technician, labour cost, outside repair cost, hour meter. Downtime of a breakdown runs from the report to the finish; of a preventive job from start to finish.
- Analysis for a period (default last 90 days), per machine not scrapped: breakdowns, hours lost, MTBF = (planned hours - hours lost) / breakdowns, MTTR = hours lost / breakdowns, availability = (planned - lost) / planned, where planned = days x working hours a day; preventive jobs done; spares, labour and outside cost. Worst machines first. Causes summed (same cause in any letter case counts together) and spares used by item.

## 16.3 Shop floor

<a id="s-sfc-01"></a>

### US-SFC-01 · Floor production entry — In progress (75%)

As the production manager, I want floor production entry: production, rejection and machine time entered on tablets at the machine.

Done when:

- One entry per machine, shift, item and day (FE/0001): operator, planned minutes (shift length less break; a night shift running past midnight is counted right; with no shift, the machine's hours a day), good and rejected quantity, rejection reasons (must add up to the rejected quantity), and stoppages with reason and minutes (cannot be more than the planned time).
- Ideal output per hour is set for each machine and item (Ideal Rates) and copied onto the entry, so later rate changes do not rewrite history.
- With a production order: a production entry (stock journal) is booked on the same date: materials for everything made (good + rejected) by the bill of materials, good pieces into stock, by-products and scrap at their set rates. The order's produced quantity goes up.
- Without an order: time and output only, nothing booked.
- Cancel with a reason: the production entry is cancelled too.
- Big, simple fields so it can be filled on a tablet at the machine.

<a id="s-sfc-02"></a>

### US-SFC-02 · Machine efficiency (OEE) — In progress (75%)

As the production manager, I want machine efficiency (OEE): availability, performance and quality by machine and shift.

Done when:

- Availability = running time / planned time (running = planned less stoppages).
- Performance = ideal time for all pieces made (good + rejected, at the ideal rate) / running time, capped at 100%.
- Quality = good / (good + rejected).
- OEE = availability x performance x quality. Groups add up minutes and pieces before dividing, so long shifts weigh more.
- Colours: 85% and above green, 60 to 85% amber, below 60% red.

## 16.4 Product lifecycle

<a id="s-plm-01"></a>

### US-PLM-01 · Parts and products — In progress (75%)

As the production manager, I want parts and products: engineering part master: part number (own or PRT series), name, category, unit, make or buy, lifecycle (concept, design, prototype, released, obsolete) with revision letter, link to the stock item, owner, lead time, unit cost for parts not in stock, approved makers with maker part numbers, supplier and preferred maker, compliance tags (RoHS, REACH, BIS...); moves before release without a change order; take parts and BOMs from existing manufacturing BOMs.

Done when:

- Acceptance points to be written in the spec.

<a id="s-plm-02"></a>

### US-PLM-02 · BOM revisions, compare and where-used — In progress (75%)

As the production manager, I want bOM revisions, compare and where-used: engineering BOM per part kept as revisions (draft, in review, released, superseded; one released at a time); lines with quantity, wastage and position; loop and obsolete-part checks; first release direct, later revisions only by change order; release makes the default manufacturing BOM when the part has a stock item; compare two revisions with cost; indented multi-level view; where-used up to the top products.

Done when:

- Acceptance points to be written in the spec.

<a id="s-plm-03"></a>

### US-PLM-03 · Drawings and documents — In progress (75%)

As the production manager, I want drawings and documents: numbered drawings, specifications, CAD models, datasheets, test reports and work instructions on a part, with a revision letter; every uploaded file kept as a version (up to 10 MB) and downloadable; check-out and check-in so two people do not work on the same file; release freezes a revision; a released document of a released part is revised or retired only by a change order.

Done when:

- Acceptance points to be written in the spec.

<a id="s-plm-04"></a>

### US-PLM-04 · Change requests — In progress (75%)

As the production manager, I want change requests: anyone in the company raises a change request on a part (defect or field failure, cost reduction, improvement, customer, supplier, compliance) with priority and the complaint or CAPA it came from; engineering accepts, rejects with a reason or reopens; one click turns it into a change order.

Done when:

- Acceptance points to be written in the spec.

<a id="s-plm-05"></a>

### US-PLM-05 · Engineering change orders — In progress (75%)

As the production manager, I want engineering change orders: change orders of four kinds: BOM change (new revision copied from the released one and edited inside the order), document revision or retirement, lifecycle move, make obsolete; title, reason, priority, owner, due date, effective date, old stock disposition; apply supersedes the old revision, makes the new manufacturing BOM the default, moves open production orders not yet started, updates the standard cost from the rolled-up cost, retires documents and manufacturing BOMs of an obsolete part.

Done when:

- Acceptance points to be written in the spec.

<a id="s-plm-06"></a>

### US-PLM-06 · Change impact — In progress (75%)

As the production manager, I want change impact: before applying: cost per unit now and after (rolled up through every level from stock rates or unit costs), change per year on a given or last-12-months quantity, parts added, removed and changed, stock and value of removed parts and whether they are used elsewhere, open purchase orders for them, open production orders on the present BOM, assemblies above and drawings to check; warnings.

Done when:

- Acceptance points to be written in the spec.

<a id="s-plm-07"></a>

### US-PLM-07 · Change stages and approvers — In progress (75%)

As the production manager, I want change stages and approvers: stages for each kind of change order (draft first), each with no approval, any one approver or every approver, and named approvers (none named = anyone who may edit); approve or reject with comments, reject sends the order back to draft; waiting-for-me list; a stage cannot be removed while an order sits on it.

Done when:

- Acceptance points to be written in the spec.

<a id="s-plm-08"></a>

### US-PLM-08 · PLM dashboard, product history and alerts — In progress (75%)

As the production manager, I want pLM dashboard, product history and alerts: dashboard of parts by lifecycle, open change orders by stage, waiting for my approval, past due, approved to apply, new change requests, average days to apply, documents checked out and releases this month; full history of a part (revisions, BOMs, documents, requests, orders, where-used); PLM alerts in the app Alerts; module can be switched off without breaking manufacturing.

Done when:

- Acceptance points to be written in the spec.

<a id="s-17"></a>

# 17 HRMS

## 17.1 Payroll and HR

<a id="s-hr-01"></a>

### US-HR-01 · Employees, attendance and leave — In progress (75%)

As the HR manager, I want employees, attendance and leave: employee master, attendance, leave.

Done when:

- Employee master: code (E0001... if left blank), name, joining and leaving dates, department, designation, manager, gender, date of birth, mobile, email.
- Statutory details: PAN (format checked), UAN (12 digits), ESIC number (10 to 17 digits), PF and ESI on or off, professional-tax state code. Only the last 4 digits of Aadhaar are kept; a full number is refused, not cut.
- Salary bank account and IFSC (format checked). Weekly off days per person (up to 2, default Sunday).
- Holidays for the company by date.
- Attendance by day: Present, Absent, Half day, On leave, Weekly off, Holiday, with in/out time and overtime hours. Days not marked are worked out: weekly off, holiday or approved leave; otherwise "not marked".
- Month sheet per employee: present, paid leave, unpaid leave, absent, loss of pay (absent + unpaid leave, half days count half), paid days (days in service less loss of pay) and overtime hours. This is what payroll will use.
- "Mark Today Present" marks everyone not yet marked for today. Marking outside the service period is refused.
- Leave types: Casual 12, Sick 7, Earned 15 a year (carry up to 45), Leave Without Pay (unpaid). Editable per company.
- Leave year April to March. Entitlement accrues for months in service in that year (rounded to half days), plus any opening (carried) balance.
- Leave request: days counted skip weekly offs and holidays; half day allowed for one day; overlapping requests refused; requests across 31 March must be split; paid leave beyond the balance (counting requests waiting) is refused with a pointer to Leave Without Pay.

<a id="s-hr-02"></a>

### US-HR-02 · Salary structures and payslips — In progress (75%)

As the HR manager, I want salary structures and payslips: earnings, deductions, payslips.

Done when:

- Pay heads: Basic, DA, HRA (% of Basic + DA), Conveyance, Special Allowance, Overtime, Salary Advance Recovery, plus any the company adds. Each head says: earning or deduction; fixed, % of Basic + DA, % of fixed earnings, or overtime; cut for loss of pay or not; PF wage; ESI wage; taxable.
- PF, ESI, PT, TDS and LWF cannot be made as pay heads: they are worked out by the statutory rules (HR-03, HR-04).
- Salary structure per employee from a date (a raise is a new structure; earlier months keep the old one). Basic is required. A structure cannot start in a month whose salary is already posted.
- Monthly run: for each employee in service with a structure, full-month amounts are cut by paid days / days in month (paid days and loss of pay come from attendance, HR-01). Overtime = monthly fixed earnings / days in month / 8 hours × multiple × overtime hours (Factories Act s.59 pays twice the ordinary rate, so 2 is usual).
- One-off lines for the month per employee (bonus, arrears, incentive, advance recovery, fines). Net pay cannot go below nil. Working the month out again keeps these lines.
- Post: checks nothing changed since it was worked out, warns if attendance has unmarked days (they count as paid), then posts one journal on the last day of the month: Dr Salaries and Wages (gross), Cr each deduction's ledger ("<head> Payable" unless the head names a ledger), Cr Salary Payable (net).
- Pay: one payment voucher from the chosen bank or cash account clearing Salary Payable (approvals for payments apply).
- Cancel: cancels the payment and journal with a reason; the month can then be worked out again.
- Payslip: company, employee, PAN, UAN, ESIC number, days, earnings (full month and this month), deductions, net pay, year-to-date gross and net from April; bank account shown with only the last 4 digits. Printable / save as PDF.
- Salary register export.

<a id="s-hr-03"></a>

### US-HR-03 · PF, ESI, professional tax, LWF — In progress (75%)

As the HR manager, I want pF, ESI, professional tax, LWF: statutory deductions and challans.

Done when:

- PF wages: pay heads marked "PF wage" (Basic, DA, Special Allowance by default). Under the Code on Wages, if the excluded heads (HRA, conveyance, overtime, bonus...) are more than half of the month's pay, the excess is added to PF wages.
- PF: employee 12% of PF wages up to the ceiling (or on full wages if the company sets hr.pf_full_wages). Employer 12% split: EPS 8.33% on wages up to the ceiling (nil when the member is 58 or older; the whole 12% then goes to EPF) and EPF the rest. EDLI 0.5% and admin 0.5% (minimum Rs 500 a month, topped up when the challan is paid). Ceiling Rs 15,000; Rs 25,000 for months ending on or after 17 Sep 2026. Employees with PF switched off are left out.
- ESI: employee 0.75%, employer 3.25% of ESI wages (heads marked "ESI wage"; overtime counts for contribution but not for coverage). Covered when the full-month wages are Rs 21,000 or less at the start of the contribution period (April to September, October to March); once covered, stays covered to the end of the period. No employee share when the average daily wage is Rs 176 or less. Rounded up to the next rupee.
- Professional tax by the employee's state (else the company's state): Maharashtra (men: up to 7,500 nil, 7,501-10,000 Rs 175, above Rs 200 with Rs 300 in February; women: nil up to 25,000), Karnataka (nil below 25,000, Rs 200, Rs 300 in February), Gujarat (nil below 12,000, then Rs 200), West Bengal (110/130/150/200 slabs), Telangana and Andhra Pradesh (150/200). Other states: the company sets its slabs (hr.pt_slabs).
- Labour welfare fund by state and month from the setting hr.lwf (default Maharashtra June and December 25 + 75; Karnataka December 50 + 100).
- Salary journal now also has: Dr Employer PF and EDLI / Employer ESI / Employer LWF; Cr PF Payable, ESI Payable, Professional Tax Payable, LWF Payable (employee and employer shares together).
- STA1: dues per month with due dates (PF and ESI 15th of the next month, LWF 15th, PT end of the next month), PF ECR text file (UAN#~#Name#~#Gross#~#EPF wages#~#EPS wages#~#EDLI wages#~#EE share#~#EPS#~#ER share#~#NCP days#~#Refund), ESI list, PT and LWF lists, warnings for missing UAN / IP numbers, and payment of each challan from the bank (late payments are marked in the narration).
- Payslip shows employer contributions separately (not taken from pay).

<a id="s-hr-04"></a>

### US-HR-04 · Salary TDS and Form 130 — In progress (75%)

As the HR manager, I want salary TDS and Form 130: tDS on salary and annual certificate.

Done when:

- Each employee has a tax regime (new by default) and a yearly declaration: rent a month (landlord PAN needed above Rs 1 lakh a year), metro city, 80C, 80D, 80CCD(1B), home-loan interest, other income, and salary, TDS and professional tax from an earlier employer this year.
- New regime: nil to Rs 4 lakh; 5% to 8 lakh; 10% to 12 lakh; 15% to 16 lakh; 20% to 20 lakh; 25% to 24 lakh; 30% above. Standard deduction Rs 75,000. Rebate up to Rs 60,000 when total income is Rs 12 lakh or less, with marginal relief just above (tax not more than the income above Rs 12 lakh).
- Old regime: nil to Rs 2.5 lakh (Rs 3 lakh at 60, Rs 5 lakh at 80); 5% to 5 lakh; 20% to 10 lakh; 30% above. Standard deduction Rs 50,000, professional tax (up to 5,000), HRA exemption (least of HRA received, rent less 10% of basic + DA, 50% or 40% of basic + DA), home-loan interest up to Rs 2 lakh, 80C up to 1.5 lakh including the employee's PF, 80D up to Rs 1 lakh, 80CCD(1B) up to Rs 50,000. Rebate Rs 12,500 up to Rs 5 lakh.
- Surcharge 10% above Rs 50 lakh, 15% above Rs 1 crore, 25% above Rs 2 crore (37% above Rs 5 crore in the old regime). Cess 4%. Total income rounded to Rs 10.
- Monthly TDS on the payslip = (tax on the year's estimated salary − TDS already deducted this year, including by an earlier employer) ÷ months left including this one. Estimated salary = posted payslips this year + this month + the regular monthly pay for the rest of the year. Overtime and one-off lines count only when paid.
- TAX1 shows each person's estimated salary, tax under both regimes and TDS so far.
- TDS goes to TDS Payable in the salary journal; STA1 shows it as due by the 7th of the next month (30 April for March) and pays the challan.
- Form 130 (replaces Form 16): Part A salary paid, tax deducted and challans by quarter; Part B the computation from the year's posted salary. Warns when the employee PAN or company TAN is missing. Print / save as PDF.
- Form 138 (replaces Form 24Q): the quarter's rows per employee and month (PAN, paid on, amount, TDS), deposits, and due date (31 Jul, 31 Oct, 31 Jan, 31 May). Rows without PAN are flagged (higher rate applies).

<a id="s-hr-05"></a>

### US-HR-05 · Gratuity, NPS, loans and advances — In progress (75%)

As the HR manager, I want gratuity, NPS, loans and advances: employee loans, advances, gratuity and NPS.

Done when:

- Loans and salary advances: amount, monthly recovery, date given, month recovery starts. Paid out from the bank (Dr Loans and Advances to Employees, Cr bank). Each payroll deducts the instalment (never more than the balance or the pay left after other deductions) and credits the loan account. A month can be skipped; a direct repayment by the employee is taken as a receipt; a cleared loan is closed.
- NPS: PRAN (12 digits), employer contribution up to 14% of basic + DA (80CCD(2) limit for the new regime), employee contribution. Employee share is deducted from pay; employer share is an expense; both go to NPS Payable.
- Gratuity: 15 days' wages for each completed year at 26 working days a month; a part year over 6 months counts as a year; wages = basic + DA from the latest posted payslip with the Code on Wages 50% add-back; limit Rs 20 lakh. Due after 5 years of service, 1 year for fixed-term employees (Code on Social Security); earlier only for death or disablement.
- Gratuity liability against the provision in the books; one click posts the journal for the difference (Dr Gratuity, Cr Provision for Gratuity). Paying gratuity on leaving takes it from the provision; it can be paid once per employee.

<a id="s-hr-06"></a>

### US-HR-06 · Expense claims — In progress (75%)

As the HR manager, I want expense claims: employees submit claims; approved claims post to the books.

Done when:

- A claim (EC/0001...) has a title, lines (date, expense head, amount, bill number, note) and bills attached per line (JPG, PNG, WebP or PDF up to 2 MB).
- An employee linked to a user can claim for themselves; the office can claim for anyone.
- Checks: date not in the future or before joining; the head must be an expense ledger; a line above the set amount (setting hr.claim_receipt_above, default Rs 500) needs a bill before it can be submitted.
- Approval by the employee's manager or the office; nobody approves their own claim; a rejection needs a reason and the claim can be corrected and sent again.
- Booking (accounts): journal Dr each expense head, Cr Employee Reimbursements Payable.
- Repay from the bank (payment voucher) or with the next salary: a "Reimbursement" line on the payslip that is not taxed and not PF/ESI wages, and debits the reimbursements payable instead of salary expense. Cancelling that payroll puts the claim back to booked.
- Cancel: a booked claim's journal is cancelled; a paid claim cannot be cancelled here.

<a id="s-hr-07"></a>

### US-HR-07 · Biometric attendance import — In progress (75%)

As the HR manager, I want biometric attendance import: load punch files from attendance machines; marks present, half day, late and overtime.

Done when:

- Loads the punch file exported from a biometric, face or card machine. Three standard layouts are read without set-up:
- Dates in yyyy-mm-dd, dd-mm-yyyy, dd/mm/yy and 3-Nov-2026 forms; 24-hour or AM/PM times. Excel dates are read as dates.
- Employees are matched by the device number set on Shifts, or else by the employee code. Leading zeros are ignored. Unknown numbers are listed so they can be set.
- A preview shows the format, the period, punches matched and not matched before anything is saved.
- Each day is worked out from the first and last punch in that person's shift (roster first, then their usual shift, then the first active shift, else 9:00 to 18:00 with 1 hour break):
- Night shifts (end before start): punches up to 4 hours after the shift end count for the day the shift began.
- Days marked by hand are kept unless "Replace them with the device" is ticked; full-day approved leave is always kept. Loading the same file again adds no duplicate punches.
- The overtime and paid days flow into payroll through the attendance sheet (AT01).
- Day Register: in, out, hours worked, late minutes and overtime for everyone on a chosen day; export to CSV.

<a id="s-hr-08"></a>

### US-HR-08 · Shifts and roster — In progress (75%)

As the HR manager, I want shifts and roster: shifts with grace and overtime rules, device numbers, weekly roster.

Done when:

- Shifts: code, name, start and end time (overnight when the end is before the start), break minutes, grace for late coming, hours for a full and a half day, overtime after (minutes over a full day), in use or not.
- Each employee gets a usual shift and their device number on the same screen. A device number can belong to only one employee.
- Roster by week: each cell is Usual (their shift and weekly offs), Off (a different day off) or a shift. "Put everyone on" fills the week for working days. Up to 31 days can be saved at once.
- Device attendance uses the roster day first, then the usual shift.

<a id="s-hr-09"></a>

### US-HR-09 · Full and final settlement — In progress (75%)

As the HR manager, I want full and final settlement: last salary, leave encashment, gratuity, notice and loan recovery, posted and paid.

Done when:

- Inputs: employee, resignation date, last working day, reason, notice period and days served, waive notice, encash leave, other amounts to pay or recover.
- Worked out:
- Saved as a draft; Post re-works it and refuses if attendance, pay or loans changed. Post makes one journal on the last day:
- Post also sets the leaving date, closes the loans and marks claims on the slip paid. The employee is left out of later payroll runs for that month.
- Pay: payment voucher from a bank or cash account, on or after the last day. Cancel (with a reason once posted) cancels the vouchers and clears the leaving date.

<a id="s-hr-10"></a>

### US-HR-10 · Recruitment and onboarding — In progress (75%)

As the HR manager, I want recruitment and onboarding: openings, candidates through stages, join as employee, onboarding checklist.

Done when:

- Openings: title, department, number of posts, description, open / on hold / closed, with counts of candidates and joined.
- Candidates: name, mobile, e-mail, source, expected CTC, linked to an opening. The same mobile cannot be added twice to one opening while live.
- Stages: applied, screening, interview, offer, joined, rejected, withdrawn. Each change or note is kept with who made it and when, with an optional 1-5 rating. Offered CTC and joining date are kept.
- Join makes the employee record (next code, department and designation from the opening), starts the 12-item onboarding list and closes the opening once all posts are filled.
- Onboarding list: offer letter, PAN, Aadhaar (last 4 only), bank, address proof, certificates, relieving letter, UAN, photo, salary structure, login, induction; tick off with the date. It can be started for any existing employee.

<a id="s-hr-11"></a>

### US-HR-11 · Appraisals — In progress (75%)

As the HR manager, I want appraisals: weighted goals, self and manager scores, rating and increment to salary.

Done when:

- A review cycle (for example "Annual review 2026-27", 1 Apr to 31 Mar) makes a review for everyone in service in the period.
- Each review moves goals -> self review -> manager review -> closed. Goals (up to 15) carry weights that must add up to 100; the employee scores each from 1 to 5 (halves allowed), then the manager.
- Rating = weighted average of the manager's scores (two decimals). Notes from both sides are kept.
- Increment % and the date it starts are set in the review; after closing, Apply Increment makes a new salary structure from that date with fixed amounts raised by the % (percentage heads follow Basic). It can be applied once.
- Closing the cycle stops further changes.

<a id="s-hr-12"></a>

### US-HR-12 · Organisation: departments, grades, positions, org chart — In progress (50%)

As the HR manager, I want organisation: departments, grades, positions, org chart: departments with heads and cost centres, grades with pay band and notice, designations, sanctioned posts against people in place, org chart.

Done when:

- Departments have a code, name, the department above, a head and a cost centre. A department with people or sub-departments cannot be removed. Renaming a department or designation renames it on every employee.
- Grades carry a level, a pay band (CTC from and to) and a notice period (0 to 180 days, default 30). The notice period is used when someone resigns.
- Designations sit under a grade; a change can put everyone with that designation into the grade.
- Sanctioned posts per department and designation, against people in place (not yet left): vacant and over-strength, with job openings already raised in Hiring.
- People whose department or designation is not in the organisation are listed so they can be fixed.
- The org chart follows each employee's reporting manager; a manager loop is flagged.

<a id="s-hr-13"></a>

### US-HR-13 · Attendance corrections (regularisation) — In progress (50%)

As the HR manager, I want attendance corrections (regularisation): employee asks for a missed punch, on-duty or work-from-home day; manager or HR approves and the day is marked present.

Done when:

- An employee asks for a day: missed punch (with in and/or out time), on duty outside work, or work from home, with a reason.
- Only the last 30 days, not before joining, not a future day, and not a month whose payroll is posted. One request per day.
- The reporting manager approves or rejects from the phone app (not their own); HR can raise and decide any request. Rejecting needs a reason.
- On approval the day is marked present (source manual) with the times and the reason as the note.

<a id="s-hr-14"></a>

### US-HR-14 · Training and skills matrix — In progress (50%)

As the HR manager, I want training and skills matrix: training with seats, scores and feedback; skills raised by passing; mandatory training compliance with validity; skills matrix.

Done when:

- Trainings (TR/0001) have a kind, trainer, date, hours, cost, invited people, and optionally a skill and level, a validity in months and a mandatory flag for chosen departments.
- Marking done records attendance, score (0-100) and feedback (1-5). People who attended and scored at least the pass score (default 50) get the skill raised to the training's level, certified till the validity.
- Cost per head and average feedback per training.
- Mandatory training compliance: everyone in the departments covered must have attended the latest such training within its validity; who is due is listed and can be exported.
- Skills matrix: levels 1 learning, 2 can do, 3 expert, 4 can teach, set by hand or by training; a lapsed certificate shows in red. The employee sees own trainings and skills in the phone app.

<a id="s-hr-15"></a>

### US-HR-15 · HR letters and assets with people — In progress (50%)

As the HR manager, I want hR letters and assets with people: hR letters from templates with merge fields, numbered and printable; company items given to people, returned or recovered.

Done when:

- Seven ready templates (offer, appointment, confirmation, increment, warning, experience, relieving); templates can be changed or added.
- Fields fill in by themselves: name, code, designation, department, grade, joining and leaving dates, notice days, company, date. Others are typed as field = value. A letter with any field left empty is refused.
- Letters are numbered HL/0001, printable, and visible to the employee in the phone app.
- Items given to people (laptop, phone, SIM, ID card, vehicle, tools, uniform) with serial number, date and value. On return: good, damaged or lost; for damaged or lost the amount to recover (default full value).

<a id="s-hr-16"></a>

### US-HR-16 · Exit and clearance — In progress (50%)

As the HR manager, I want exit and clearance: resignation from the phone or the office, notice from grade with buy-out, clearance by area and assets, exit interview, leaving date.

Done when:

- An exit is raised by the employee (resignation) or by the office (resignation, termination, retirement, contract end, absconding). Only one open exit per person.
- Notice comes from the grade (else 30 days); last day = resignation date + notice - days bought out, or a date given on acceptance. The employee can withdraw until it is accepted.
- On acceptance, clearance items are made for manager, IT, admin, accounts and HR, plus one for every item still with the person. An item linked to an asset clears only when the asset is taken back; any item can be waived with a reason.
- The exit page shows items out, amount to recover, loan balances and open claims. The exit interview is recorded and clears its item.
- When nothing is pending, Mark Cleared sets the leaving date; then full and final (FNF1) and the relieving letter follow.

<a id="s-hr-17"></a>

### US-HR-17 · HR analytics — In progress (30%)

As the HR manager, I want hR analytics: headcount, joiners, leavers, attrition, tenure, age, gender, department cost, leave and attendance.

Done when:

- For the 12 months to a chosen date: headcount, joiners, leavers, annualised attrition on average headcount, leavers within a year, average tenure.
- Month-by-month headcount with joiners and leavers; departments with headcount, leavers, attrition and posted salary cost.
- Tenure, age and gender bands; leave taken by type; last month's attendance %; why people left (by exit kind).
- Office roles only; exportable to CSV.

<a id="s-hr-31"></a>

### US-HR-31 · Travel and expense: trips, advances, allowances, claims into payroll — In progress (75%)

As the HR manager, I want travel and expense: trips, advances, allowances, claims into payroll: travel policy by grade, trip request and approval from the phone, advance from the bank, trip claim with daily allowance, kilometres and receipt photos, advance set off, recovery through salary.

Done when:

- **Travel policy (TPL1)**: per travel grade (employee page has "Travel grade"; the row "all" covers the rest): daily allowance a day, hotel limit a night, rate a km for an own two-wheeler and own car, and the modes allowed (bus, train, air, cab, own vehicle). No policy means no limits and no allowance.
- **Trip (TRV1, phone Me › Trips)**: TR/0001 numbered; purpose, from and to, dates, mode (must be allowed for the grade), estimated cost, advance wanted (not above the estimate). Sent for approval to the employee's manager or the office; nobody approves their own trip; a rejection needs a reason. Managers approve trips from the phone (Approve › Trips).
- **Advance**: after approval, accounts pay it: payment voucher Dr "Employee Travel Advances" (loans and advances) Cr bank or cash. Cancelling the trip cancels the advance voucher.
- **Trip claim**: one claim per approved trip. Lines: daily allowance = days × policy rate (no bill needed), kilometres × policy rate for own vehicle (no bill needed), and bills (tickets, cab, hotel, food) with receipt photos from the phone. A hotel above the nightly limit is marked "Above policy" for the approver. The claim then goes through the normal expense claim flow (EC01, approval rules from PLT-32).
- **Booking the claim** sets the advance off: journal Dr Employee Reimbursements Payable Cr Employee Travel Advances for the smaller of advance and claim. What is left is repaid from the bank or with salary (not taxed). When the advance was larger, the trip shows "Recover from salary" and the next payroll deducts "Travel advance recovery" (TRADV), credited to the advance ledger, until fully recovered.
- **Cancel** a booked claim (not yet paid): its vouchers and the set-off are cancelled and the trip is open to claim again.

## 17.2 Staff planning

<a id="s-stp-01"></a>

### US-STP-01 · Planning roles and staff — In progress (50%)

As the HR manager, I want planning roles and staff: roles (cashier, technician, driver...) with colours; per person roles, cost per hour and most hours a week (48 under the labour codes).

Done when:

- Acceptance points to be written in the spec.

<a id="s-stp-02"></a>

### US-STP-02 · Planning board with clashes — In progress (50%)

As the HR manager, I want planning board with clashes: week board of people by day with open shifts; shifts for projects, helpdesk teams, service tickets, rental bookings, appointments or other; night shifts; clashes for overlap, approved leave, holiday, weekly off, appointments booked, weekly hours, 11-hour rest, role and employment dates; hard clashes block unless "plan anyway".

Done when:

- Acceptance points to be written in the spec.

<a id="s-stp-03"></a>

### US-STP-03 · Templates, copy week, auto-plan and publish — In progress (50%)

As the HR manager, I want templates, copy week, auto-plan and publish: weekly shift templates with people needed and usual person; make a week from templates; copy last week (clashing people left open); auto-plan open shifts to free people with the role, fewest hours first; publish drafts and tell staff on WhatsApp or e-mail; push published shifts to the HRMS roster.

Done when:

- Acceptance points to be written in the spec.

<a id="s-stp-04"></a>

### US-STP-04 · My schedule, open shifts, swaps — In progress (50%)

As the HR manager, I want my schedule, open shifts, swaps: employee sees published shifts, asks to take an open shift, swap to a colleague or give one up; manager approves or refuses with checks again.

Done when:

- Acceptance points to be written in the spec.

<a id="s-stp-05"></a>

### US-STP-05 · Planning analysis — In progress (30%)

As the HR manager, I want planning analysis: planned hours against capacity (weekly limit less leave) per person, utilisation, plan cost, by work and by role, open shifts left, absent or unmarked attendance for published shifts; CSV.

Done when:

- Acceptance points to be written in the spec.

<a id="s-18"></a>

# 18 Across the app

## 18.1 Platform services

<a id="s-plt-01"></a>

### US-PLT-01 · Roles and permissions — In progress (75%)

As the owner, I want roles and permissions: control who sees and edits what.

Done when:

- Sign-in by e-mail and password. The session cookie keeps only a hash of the token.
- One login can open several companies, with a separate role in each (`user_company`).
- Screens check edit rights before any change.
- Pay and staff records are for the owner, accountant and CA reviewer only.
- The employee and guard roles reach only their own things.
- The owner manages users in Users and Roles (US01) and Company Users (US02). This covers inviting, changing a role and removing a user.
- A removed user's session for that company ends.
- API keys act as their user with read or write scope.

<a id="s-plt-02"></a>

### US-PLT-02 · Audit trail (edit log) — In progress (75%)

As the owner, I want audit trail (edit log): every change logged, cannot be switched off, 8 years.

Done when:

- Lists the changes between two dates. Filters: kind of record, action, person, and text the record contains (number, name or amount).
- Opening a row shows each changed field with its value before and after.
- Shows the latest 200 changes. Narrow the filters to see older ones.
- Only the owner, accountant and CA reviewer can open it.

<a id="s-plt-03"></a>

### US-PLT-03 · Approval workflows — In progress (75%)

As the owner, I want approval workflows: approve orders, bills, discounts and payments.

Done when:

- What needs approval: **purchase order**, **sales order**, **purchase bill**, **payment**, or **sales invoice with a discount** of a given % or more.
- From what amount (₹, total of the document; for payments, the total paid).
- Who approves: a role (owner, accountant, sales, purchase, store) or one person; and how many **different** approvers are needed (1 to 3).
- Where several rules match, the one with the highest amount applies. The older "purchase orders above ₹ limit" company setting still works alongside.

<a id="s-plt-04"></a>

### US-PLT-04 · Compliance calendar — In progress (75%)

As the owner, I want compliance calendar: due dates for GST, TDS and other filings.

Done when:

- CAL1 lists every return and payment due between two dates (default: the last month and the next three), grouped by month, with the status: overdue, due within 7 days, upcoming, done, or done late.
- **GST**, for each registration while it is valid:
- **TDS and TCS**, once the company has a TAN or has deducted:
- **Income tax:**
- **GST notices**: every open notice's reply or appeal date from NT01. A notice that has been replied to shows as done.
- Other filings are marked done with the date and the ARN or reference, and can be undone. A filing marked done after its due date shows as "done late".
- Filter by GST, TDS and TCS, income tax or notices. Hide done. Export to Excel (CSV). Each line opens its screen.

<a id="s-plt-05"></a>

### US-PLT-05 · Dashboards — In progress (75%)

As the owner, I want dashboards: sales, cash, stock and dues at a glance.

Done when:

- The Home screen is now the business dashboard for the open company, for the current financial year up to today. Every figure opens the report it comes from.
- **Sales this month**: revenue from operations (sales ledgers, less credit notes) from the 1st to today, compared with last month up to the same day, so a part month is compared with a like part month.
- **Sales this year** and **Purchases**: the same, from the start of the financial year. Purchases are the purchase ledgers less debit notes.
- **Profit this year** and **Gross profit**: the same figures as the Profit and Loss report for the year to date (closing stock from the stock ledger).
- **Cash and bank**: closing balance of every cash and bank ledger today, also listed one by one.
- **Customers owe** and **We owe suppliers**: the Receivables and Payables Ageing totals by due date, with the overdue part, and an ageing bar for each (Not due, 0–30, 31–60, 61–90, 91–180, over 180 days).
- **Stock value**: the Stock Summary value today, number of items, and items below reorder level.
- **Money in and out**: receipts into and payments out of cash and bank in the year, leaving out transfers between them (contra).
- **Sales and purchases by month**: a bar chart for each month of the year so far, with a table view that also shows money in and out.
- **Top customers** (by sales before GST, net of credit notes, with their share) and **top items** (quantity and value sold before GST).

<a id="s-plt-06"></a>

### US-PLT-06 · Custom fields — In progress (75%)

As the owner, I want custom fields: add your own fields to masters and vouchers.

Done when:

- **FLD1 Custom Fields**: the company adds its own fields to **ledgers, items, vouchers and invoices, orders / quotations / challans, and leads**. Each has a name, a kind (text, number, date, choice list, yes / no), an order, and can be **required** and **shown on print**. A field can be switched off; the values stay.
- When a record is opened (item, ledger, voucher, invoice being changed), the fields appear under **More Details** and are saved with the record's other checks (a required field must be filled; numbers, dates and choices are checked).
- Fields marked **show on print** appear on the printed invoice under the place of supply (for example vehicle number, site, PO reference).
- **FLD2 Find by Field**: records with a value in a field, or whose value contains given text; exportable.
- A field already filled in cannot change its kind, and cannot be removed without removing its values ("Remove with Values").
- Changes are in the audit log.

<a id="s-plt-07"></a>

### US-PLT-07 · Report builder — In progress (75%)

As the owner, I want report builder: build and save custom reports.

Done when:

- Sources: ledger entries (each debit and credit of posted vouchers), invoices and bills, invoice lines (items), ledgers (with closing balance), items (with quantity in hand).
- Pick the columns (ticks), add filters (is, is not, contains, more or less than, on or before or after, blank or not), group by one or two columns (amounts are totalled and a Count is added), sort by any column ascending or descending.
- Run shows up to 5,000 rows with totals; Export gives a CSV; Print uses the landscape report print style.
- Save under a name to run again; a shared report is seen by every user of the company; only its owner (or the company owner) can delete it.

<a id="s-plt-08"></a>

### US-PLT-08 · Open API and integrations — In progress (75%)

As the owner, I want open API and integrations: connect e-commerce, banks and other apps.

Done when:

- API keys: the owner makes a key for an app (shop website, bank feed, spreadsheet, automation tool), read only or read and write. The key acts as the owner in this company. It is shown once; only a hash is kept. Last use is shown; a key can be revoked.
- Every existing /api address works with `Authorization: Bearer nmk_...`, with the same checks as on screen (GST, credit limit, lock date, approvals). A read key can only GET. Keys cannot manage keys or webhooks, users, sessions, backups, desktop sync, company split or signatures.
- Webhooks: an https address and the events to follow (voucher or invoice saved, changed, cancelled, posted; ledger added or changed; item added or changed; order, quotation or challan saved). The event is queued in the same database transaction as the change, so a refused or rolled-back change sends nothing.
- Each delivery is a JSON POST with `X-Numera-Event`, `X-Numera-Delivery` and `X-Numera-Signature: t=<unix time>,v1=<HMAC-SHA256(secret, time + "." + body)>`. The secret is shown once.
- Failed deliveries are retried after 1, 5, 30 minutes, 2 and 12 hours, then marked failed (Retry sends them again). Test sends a test event; webhooks can be paused.
- Addresses inside private networks (10.x, 192.168.x, 127.x, link-local, IPv6 private) are refused, checked again on every send, and redirects are not followed.
- The screen lists the main API addresses with what they do and a curl example.

<a id="s-plt-09"></a>

### US-PLT-09 · Tally and Excel import — In progress (75%)

As the owner, I want tally and Excel import: bring masters and opening data from Tally or Excel.

Done when:

- **Import Data (IMP1)** under Settings › Setup brings in masters and opening balances. It always shows a preview first: each row says Add, Set opening, Already there or Problem, with the reason. Nothing is saved until Import is pressed.
- **Ledgers from Excel (.xlsx) or CSV**: Name, Group, Alias, GSTIN, PAN, Opening Balance with Dr/Cr, Credit Days, Credit Limit, Bill-wise, Phone, Email, Address, City, PIN. Common column names (Ledger Name, Under, Party, Mobile, Pincode…) are recognised; a template can be downloaded. Words such as Debtors, Customers, Creditors, Suppliers, Bank and Capital Account are read as Numera's groups.
- **Items from Excel or CSV**: Name, Code, HSN/SAC, Unit, GST Rate, Service, Sale Rate, Purchase Rate, Reorder Level, Group, Opening Qty with Opening Rate or Opening Value, Godown. Units as people write them (Bags, Kg, Nos, Box, Ltr…) become GST unit codes (UQC); an unknown unit becomes OTH with a note. A code starting 99 is a service (SAC). The GST rate must be one of the notified rates. Item groups are created as needed.
- **Tally masters (XML)**: export from Tally with Gateway of Tally › Export › Masters, format XML. Groups of your own come across under Tally's groups, which match Numera's (Capital Account is Share Capital). Ledgers bring their group, alias, GSTIN, PAN, address, PIN, bill-wise flag, credit period and opening balance; Tally writes debit balances as negative, and this is reversed correctly. Stock items bring group, unit, HSN, IGST rate (as the GST rate) and opening stock with its value and godown. Tally's Profit & Loss A/c is left out. UTF-16 files, which Tally often writes, are read.
- A ledger or item already in Numera (same name) is left as it is. The one exception: a ledger whose opening balance is zero gets the opening from the file (Set opening), for example Cash.
- Each row is saved through the same checks as a hand-made entry (GSTIN and PAN format, PAN matching the GSTIN, PIN code, HSN, GST rate, lock date for opening stock). A row that is refused is reported and the rest still go in.
- The preview shows the opening difference that will remain (total of all opening debits less credits), which the Trial Balance shows until all ledgers are in.
- Every import is listed under Earlier Imports, and every record it adds or changes is in the audit trail.

<a id="s-plt-10"></a>

### US-PLT-10 · Regional languages — In progress (75%)

As the owner, I want regional languages: screens and invoices in Hindi and regional languages.

Done when:

- **Invoice print in 8 languages**: English, Hindi, Marathi, Gujarati, Tamil, Bengali, Telugu, Kannada. The labels print as
- The print language comes from the customer's ledger (new **Language** field in LD01, the same one the Collection Coach uses)
- **Hindi menus**: the हि / EN button in the top bar switches the top menu, drop-downs, side panel and screen search to Hindi.

<a id="s-plt-11"></a>

### US-PLT-11 · Multi-company consolidation — In progress (75%)

As the owner, I want multi-company consolidation: combined reports across companies.

Done when:

- Acceptance points to be written in the spec.

<a id="s-plt-12"></a>

### US-PLT-12 · Backup and restore — In progress (75%)

As the owner, I want backup and restore: automatic backups and restore.

Done when:

- **Backup and Restore (BK01)** under Settings › Setup.
- **Automatic backups**: Numera backs up each company once a day on its own and keeps the last 7 (Company Settings › System › Automatic backups to keep, 1 to 60). Older automatic backups are removed on their own.
- **Back Up Now**: the owner can make a backup at any time. These are kept until the owner removes them.
- A backup holds every record of the company: masters, vouchers and their lines, bills, stock movements, batches and serials, GST and TDS records, settings, number series and the audit trail. It does not hold sign-in sessions.
- **Download**: any backup can be downloaded as a .numera-backup file (compressed) to keep outside Numera.
- **Restore as Copy**: a backup, kept or uploaded from a file, is added as a **new company** named "<company> (restored dd-mm-yyyy)" or a name you give. The books in use are never overwritten. All records get new internal ids, so the copy and the original are fully separate. The copy keeps the lock date and every other setting. The person restoring gets owner access to the copy.
- A backup file is checked before restore: a file that is not a Numera backup, one made by a newer Numera, or one from another Numera account is refused. A name already used by a company is refused.
- **Select Company**: the company name at the top left now opens a list of the companies you can use; Numera opens the last one you used when you sign in.
- Only the owner (or admin) can make, download, remove or restore backups. Every backup and restore is written to the audit trail.
- **Whole-database backup** (for the computer that hosts Numera): `scripts/backup-db.sh` writes a full PostgreSQL backup of all companies and users, keeps the last 14, and can run every night.

<a id="s-plt-13"></a>

### US-PLT-13 · CA multi-client access — In progress (75%)

As the owner, I want cA multi-client access: cAs manage many clients from one login.

Done when:

- **My Clients (CA01, Settings > Practice)**: every company this login can open, across business accounts. For each one it shows the GSTIN,
- **Company Users (US02, Settings > Setup)**: the owner gives people access to this company:

<a id="s-plt-14"></a>

### US-PLT-14 · Data encryption and password policy — In progress (75%)

As the owner, I want data encryption and password policy: encrypted data, password rules, user lockout.

Done when:

- **Passwords.**
- **Sessions.** Only a hash of the session token is kept. A session expires, and signing out revokes it.
- **Sealed secrets.** Secrets such as the digital-signature certificate and desktop sync copies are sealed with AES-GCM using a key derived from the server secret.
- **Change Password (PW01, Settings > Setup).**

<a id="s-plt-15"></a>

### US-PLT-15 · Global search — In progress (75%)

As the owner, I want global search: find any master, voucher or report from one search box.

Done when:

- The search box in the top bar (Ctrl K) finds screens by code or name, as before. From two characters on, it also finds records of the company. Results are grouped:
- Arrow keys move through the results and Enter opens the selected one. A screen code typed in full still opens that screen at once.
- Results only come from the company that is open. Search text is treated as plain text, never as a query.

<a id="s-plt-16"></a>

### US-PLT-16 · Saved report views and filters — In progress (75%)

As the owner, I want saved report views and filters: save filters, columns and periods per report.

Done when:

- Every report with a period bar (Day Book, Trial Balance, Ledger Account, P&L, Balance Sheet, Cash Flow, Exceptions, ITC, TDS register, GST checks, e-invoice and e-way bill lists) now has a **View** list next to the dates.
- Quick periods are always offered: Today, This month, Last month, This quarter, Last quarter, This financial year, Last financial year. Quarters and years follow the Indian financial year (April to March).
- **Save this view…** keeps the period and the report's own filters under a name. A view can keep the period as a moving one ("Last month" always means the month before today) or as the exact dates shown.
- A view is the user's own unless it is shared. Owners, admins and accountants can share a view with everyone in the company; others can only keep their own. Only the person who saved a view can remove it.
- Two views of the same report cannot have the same name for one user. Saving and removing views is written to the audit log.
- Views are kept per company: a view saved in one company is not seen in another.

<a id="s-plt-17"></a>

### US-PLT-17 · Notifications and alerts — In progress (75%)

As the owner, I want notifications and alerts: due dates, approvals, renewals and GST activity alerts.

Done when:

- The bell in the top bar shows how many alerts need attention. Clicking it lists them: errors first, then warnings, then information. Each alert opens its screen.
- Alerts are worked out when a screen changes and every 5 minutes, from the same data as the screens. Each source is read with the user's own access, so a user sees only what their role allows.
- What is checked:
- "Later today" hides an alert for the rest of the day for that user, and it does not count on the bell. "Show again" brings it back.

<a id="s-plt-18"></a>

### US-PLT-18 · Export to Excel, PDF, JSON and XML — In progress (75%)

As the owner, I want export to Excel, PDF, JSON and XML: export any report or master.

Done when:

- **Every report** with a period bar, and the GST, TDS, banking, ageing and compliance screens, has an **Export** menu: Excel (.xlsx), CSV, JSON, and PDF (through the print dialog, Save as PDF). The Excel file has a bold, frozen header row, amounts as numbers (brackets read as minus) in Indian digit grouping, and columns sized to fit.
- **Export Data (EXP1)** under Settings › Setup takes masters and vouchers out of Numera:
- **Tally XML** can be imported into TallyPrime (Gateway of Tally › Import › Masters, then Transactions), so books kept in Numera can go to a CA who works in Tally:
- Exports open only the company in use and follow the user's access.

<a id="s-plt-19"></a>

### US-PLT-19 · Customisation and add-ons — In progress (75%)

As the owner, I want customisation and add-ons: scripting, plug-ins and marketplace extensions.

Done when:

- Transport and Dispatch
- Pharmacy and Medical
- Contractors and Sites
- Textile Traders
- Vehicle Workshop
- Exporters
- Jewellers
- Lead Sources and Budgets
- **Install from file**: a JSON add-on file that another company or a CA exported.
- **Export this set-up**: this company's active custom fields and shared reports as an add-on file, to set up a branch or a client the same way.

<a id="s-plt-20"></a>

### US-PLT-20 · Split company data by year — In progress (75%)

As the owner, I want split company data by year: split a large company file into financial years.

Done when:

- Split at the last day of a financial year that is closed (Year-End Close, PC01). Books must start on or before it, with no drafts up to it. Owner only.
- Makes a new company named "<company> (from FY yyyy-yy)" (the name can be changed). It starts the day after the split date and holds:
- The old company is not changed and stays as the archive of the earlier years.
- Tested: after the split, balance-sheet ledgers, balance sheet, profit for the year, receivables and payables bill by bill, and stock quantity and value all agree with the old company on a later date. A later receipt against a carried bill settles it.
- API: GET /api/company/split?at, POST /api/company/split.

<a id="s-plt-31"></a>

### US-PLT-31 · Move from Tally or Busy in one step — In progress (75%)

As the owner, I want move from Tally or Busy in one step: masters, opening balances and old vouchers from Tally XML or Busy Excel in one preview and one run; no duplicates on re-run; undo.

Done when:

- **Move from Tally or Busy (MIG1)** under Settings › Setup takes every exported file at once and shows one preview: masters to add, opening balances to set, vouchers by type and by month, the date range, the opening difference that will remain, and each problem with its reason. Nothing is saved until Bring In Everything is pressed.
- **Tally**: masters XML (Gateway of Tally › Export › Masters) and Day Book XML (Day Book › Export, format XML), or one Export Data XML holding both. **Busy**: account list, item list and day book exported to Excel (.xlsx) or CSV. Numera works out what each file holds from its contents.
- Order: masters first (same rules as Import Data, IMP1), then vouchers by date. Each voucher is saved through the same checks as a hand-made one (balanced, ledgers active, date inside a financial year and after the lock date) in its own transaction, so one bad voucher does not stop the rest.
- Voucher types: Sales, Purchase, Payment, Receipt, Contra, Journal, Credit Note and Debit Note (and types named after them, such as GST Sales) come in. Orders, delivery and receipt notes, stock journals, physical stock and memorandum vouchers are left out with a note; cancelled and optional vouchers are left out.
- Invoices come in as accounting entries: the party, sales or purchase ledger and tax ledgers from Tally's accounting allocations. Stock in old invoices is not replayed; opening stock at the start date carries the stock.
- Bill-wise details: New Ref, Agst Ref, Advance and On Account come across. A receipt or payment against a bill from before the start date (part of the opening balance) is kept On Account, and the result says so.
- The original voucher number is kept as the reference number and in the narration ("Tally Sales S-1"); Numera gives its own number in its series.
- Payments brought in are history: they are not held for approval.
- Every voucher is remembered by its Tally GUID (or type, number and date for Busy): running the same files again adds nothing twice.
- **Undo Vouchers** on an earlier move cancels every voucher it brought in (kept in the edit log); masters stay.

<a id="s-plt-32"></a>

### US-PLT-32 · Approval limits and phone approvals — In progress (75%)

As the owner, I want approval limits and phone approvals: amount bands for POs, payments, bills and expense claims; manager approves claims; decide from the phone with lines and bills; stand-ins while away; escalation.

Done when:

- **Approval Rules (AQR1)**: for purchase orders, sales orders, purchase bills, payments, invoices with a discount and now **expense claims**, a rule says from what amount approval is needed, who approves (a role, a named person, **the employee's manager** for claims, or the owner) and how many different people must approve (1 to 3).
- **Amount bands**: the rule with the highest amount an entry reaches decides. Example: payments from ₹10,000 by the accountant, from ₹1,00,000 by the owner.
- A held payment or bill stays outside the books (optional) until approved; a held order cannot be received or billed; a held expense claim cannot be booked. Rejecting needs a reason: the voucher or order is cancelled, the claim goes back to the employee as Rejected with the reason.
- Nobody approves their own entry, and nobody approves the same entry twice. The owner can always decide.
- **Phone (#/m › Approve)**: every entry the person can decide, with party, amount, who asked and when; a tap shows what it holds (ledger lines, items with quantity and rate, claim lines with dates and the bills photographed by the employee) and the decisions so far. Approve or Reject (with reason) from there. Managers with the employee login see their team's claims here.
- New entries to approve and decisions are sent as phone notifications.
- **Stand-in Approvers (AQD1)**: while an approver is away, another user decides for them between two dates. Anyone can name a stand-in for themselves; the owner can do it for anyone. Overlapping dates for the same approver are refused. The decision is recorded as "Name for Approver".
- **Escalation**: an entry waiting longer than the company's limit (Company Settings › Approvals › Escalate after, default 24 hours; 0 = never) is marked Escalated and the owner is told on the phone, once. Checked every hour.
- Every rule, stand-in, decision and escalation is in the edit log.

<a id="s-plt-33"></a>

### US-PLT-33 · Audit trail report for auditors (Companies Act rule 3(1), 11(g)) — In progress (75%)

As the owner, I want audit trail report for auditors (Companies Act rule 3(1), 11(g)): edit log summary by record, action and user; entries changed field by field; cancellations; back-dated entries; master and setting changes; row hashes and chained seals with integrity check; Excel workbook for the auditor.

Done when:

- **Law**: Companies (Accounts) Rules 2014, rule 3(1) proviso: accounting software must record an audit trail (edit log) of every transaction, with the date of each change, and it must not be possible to disable it. Companies (Audit and Auditors) Rules 2014, rule 11(g): the auditor reports whether the feature operated throughout the year for all relevant transactions, was not tampered with, and is preserved as required (books and papers for eight years, section 128(5)).
- **What the app already did (PLT-02)**: every save, change, cancellation and deletion writes an edit log row (who, when, values before and after); the database refuses any change or deletion of log rows. There is no setting to turn it off.
- **New: integrity**: each log row gets a SHA-256 hash of its content, written by the database on insert (older rows were hashed once when this was added). Seals, made every hour and whenever the report is opened, chain the hashes of each company's rows in order (each seal includes the previous seal). "Check Integrity" recomputes every row hash and seal: a row changed outside the application, or a row removed or added, shows as a mismatch. Seals are append-only too and are not carried into backups (a restored copy starts its own).
- **Report (Reports › Review, AUT1-AUT4)**, for a period (default: this financial year):
- Only the owner, accountant and CA reviewer see it.

<a id="s-usr-01"></a>

### US-USR-01 · Users and login settings — In progress (75%)

As the owner, I want users and login settings: owner manages every user of the company in one place: designation, department, employee code, menu language, start screen; login valid from/to, sign-in hours (India time), days of the week, allowed office network; must change password; reset password, sign out everywhere, switch off or unlock; per-company access end date and back-dated entry limit.

Done when:

- One list of everyone who can open the company: name, e-mail, designation and department, access (system role or permission profile), status, limits, last sign-in, open sign-ins.
- New user: e-mail, name and first password (must change it at first sign-in by default). An e-mail that already has a Numera login gets an invitation instead (same rule as US02, so the screen cannot be used to find out who has a login).
- Work details: designation, department, employee code, kind of login (staff, temporary, service), menu language, start screen (opened once per sign-in).
- Sign-in limits (checked at sign-in, India time): login valid from / to, hours (both or neither; overnight ranges allowed), days of the week, allowed addresses (exact IPs or prefixes ending in a dot). Refusals are logged as "not_allowed".
- Access in this company: role or profile; access ends after a date (every request refused after it); back-dated entry limit in days (any change carrying a date older than today minus the limit is refused).
- Reset password (ends their other sign-ins; must-change on by default), Sign Out Everywhere, Switch Off / Switch On login, Unlock, Remove from Company.
- Logins of another business account (a CA firm) show only company access; their own owner manages their password and sign-in limits.
- Only the owner changes anything; accountant and CA/auditor may look. Owners cannot get an end date or back-dated limit; the last owner stays; you cannot change your own access or switch yourself off.

<a id="s-usr-02"></a>

### US-USR-02 · Permission profiles — In progress (75%)

As the owner, I want permission profiles: named profiles on top of a system role with rights per menu module or group and action (view, create, edit, delete/cancel, approve, export); a profile only narrows its role; enforced on every API request; menus and screens without View are hidden.

Done when:

- A profile = name, purpose, the system role it is based on, rights per top menu (Accounting, Finance, Sales, Purchase, Vendors, Inventory, Production, HRMS, Reports, Settings) and optionally per menu group, for six actions: View, Create, Edit, Delete/Cancel, Approve, Export/Print.
- A group's own rights replace its menu's; "As Menu" goes back to the menu's rights.
- A profile can only narrow its base role: boxes beyond the role are greyed and the server drops them on save.
- Enforcement on every API request of a non-owner with an active profile: the API path is mapped to its menu group (shared/access.ts), the method and path to an action (GET view, POST create, PUT edit, DELETE or /cancel delete, /approve approve, export or print paths export). Lists that forms need (ledgers, items, godowns, price lists ...) stay readable. Paths not in the map are left to the system role's own checks.
- Menus, side panel and dropdowns hide groups without View; opening a hidden screen shows "not included in your profile".
- Changing the base role moves the profile's users to that role and ends their open company sign-ins. A profile in use cannot be removed; switching it off makes its users work with the plain role.
- System roles are shown read-only with what they reach, and any can be the start of a new profile.

<a id="s-usr-03"></a>

### US-USR-03 · External user management — In progress (75%)

As the owner, I want external user management: one list of everyone outside the business who can reach the company: CA and auditor logins (with end dates, invite with profile), supplier portal logins, customer portal links, dealer order links, supplier registration links; switch off or take away.

Done when:

- CAs, auditors and other outside logins (users from another business account, and anyone with the CA/Auditor role): access, status (invited, active, ended), editable end date, Take Away / Cancel Invitation; Invite by e-mail with a role or profile and an end date (carried with the invitation until accepted in My Clients, CA01).
- Supplier portal logins (VPL1): status, invited / locked, last sign-in; Switch Off (ends their sessions) / Switch On.
- Customer portal links (PRT1): live, expired or taken away, visits, last visit; Take Away.
- Dealer order links (DLR1) and supplier registration links (VRL1): Take Away.
- Counts of live access at the top. Every change goes to the edit log.

<a id="s-usr-04"></a>

### US-USR-04 · Sessions and sign-ins — In progress (75%)

As the owner, I want sessions and sign-ins: who is signed in now (address, browser, last active) with End; every sign-in attempt with result, failed only filter.

Done when:

- Signed in now: people of this company with open sign-ins, address, browser, started, last active, whether in this company; End (not your own).
- Sign-in attempts (last 300) of this company's people: result (signed in, wrong password, locked, switched off, outside allowed time or place, unknown), address; Only failed filter.
- Only the owner sees this screen.

<a id="s-usr-05"></a>

### US-USR-05 · Access review — In progress (75%)

As the owner, I want access review: who can do what by menu (V C E D A X) for each person, with points for the auditor: makes and approves, outside logins, end dates, never signed in or idle 90 days, password never changed; download for the auditor.

Done when:

- For each person: access (role or profile) and, per top menu, the actions they have (V C E D A X), from their profile or what their system role reaches.
- Points to look at: makes and approves in the same area; outside login; access ended or ending; never signed in; no sign-in for 90 days; login switched off or locked; password never changed.
- Only people to look at filter; Download for Auditor (CSV).

<a id="s-con-01"></a>

### US-CON-01 · Console for Numera staff — In progress (75%)

As the owner, I want console for Numera staff: separate admin portal (#/console) above every customer account, only for staff sign-ins (admin changes, support looks); overview of customers, trials, demos, on hold, companies, users online, what ends this week, module use, recent changes.

Done when:

- A separate portal above every customer account, opened at #/console or the Console button at the top right of the app. Only sign-ins marked as Numera staff can open it (app_user.console_role).
- Admin can change everything; Support can look at every screen but every change is refused.
- Staff are set by `npm run db:migrate`: demo@numera.local, OWNER_EMAIL, and CONSOLE_ADMINS (comma-separated emails).
- Overview: customers, trials, demos, on hold, companies, users, online in the last 30 minutes; what ends in the next 7 days; how many companies have each module on; the last 12 changes.

<a id="s-con-02"></a>

### US-CON-02 · Customers and their companies — In progress (75%)

As the owner, I want customers and their companies: create a customer account with owner sign-in (password made and shown once), first company and plan; edit contact; put on hold (signs everyone out, no sign-in) or close; add companies and owner sign-ins; reset passwords; all companies list.

Done when:

- New Customer: name, kind (business or CA firm), phone, city; paid or free trial; plan; owner name and email (password made and shown once if left blank, 10+ letters and digits); first company (name, type, state, industry, books from). Optional module set instead of the plan's.
- Customer page: plan, end date, companies and users against limits; subscription history; companies with modules on (Set Modules opens the grid on that company); users with Reset Password (shows a new temporary password once and ends their sign-ins); add company; add owner sign-in; history of changes.
- Put On Hold: every user is signed out and cannot sign in ("This Numera account is on hold"). Make Active lets them back. Closed: the same, for accounts that left. Staff cannot put their own account on hold.
- Companies: every company of every customer, entries, users and modules on.

<a id="s-con-03"></a>

### US-CON-03 · Module activation per company — In progress (75%)

As the owner, I want module activation per company: 35 modules (Accounting Core always on) switched on or off per company in a keyboard grid with sets (Accounting only, Accounting + HRMS, Trading, Manufacturing, Services, HRMS only, Everything); needs and needed-by applied; a switched-off module disappears from menus, Ctrl K, side panel, phone app, and its API answers 403; data kept.

Done when:

- Modules are defined in shared/modules.ts: 35 switchable modules plus Accounting Core (vouchers, masters, period, books and financial reports, outstanding, settings), which is always on.
- A company with no switches gets the modules of its plan; a company with no plan has everything on (companies made before the Console keep everything).
- Grid: one row per company, one column per module grouped by area; tick to switch on, untick to switch off; click a column title to tick or untick it for every row shown; Apply… per row: back to the plan, a ready set, or Accounting Core only. Arrows move, Space ticks, Ctrl S saves, Esc discards. Changes are outlined until saved; a dashed outline is a change made by a needed module.
- Needs: switching a module on switches on what it needs (Payroll needs HRMS; POS needs Sales and Inventory ...); switching one off switches off what needs it.
- Switched off: its menu groups, Ctrl K hits, recent and favourite entries and phone-app tabs disappear; opening its screen shows "not switched on"; its own API paths answer 403 naming the module. No data is deleted; switching back on shows it again.
- Tested: with every module off, every other GET API answers exactly as with everything on; with each module off alone, dashboard, alerts, search and phone home still work.

<a id="s-con-04"></a>

### US-CON-04 · Plans and subscriptions — In progress (75%)

As the owner, I want plans and subscriptions: plans as sets of modules with limits on companies and users and trial days (prices later); subscription history per customer (paid, trial, demo, free; start and end dates; own limits); plan limits enforced when adding companies and users.

Done when:

- Plans: code, name, description, modules (or every module, including ones added later), most companies, most users, trial days, offered or not. No prices yet (Manas, 8 Dec 2026).
- Ready plans: Accounting (1 company, 3 users), Accounting and HRMS (2, 10), Trading and Distribution (3, 25), Manufacturing (5, 100), Enterprise (every module, no limits).
- Subscription: plan, kind (paid, trial, demo, free), start, end (blank = no end), own limits (blank = the plan's), notes. Starting a new one closes the current one. A new plan clears the grid's switches unless asked to keep them.
- Limits: adding a company (New Company, restore, split) or a user beyond the limit is refused with "Your plan allows N ...".

<a id="s-con-05"></a>

### US-CON-05 · Trial management — In progress (75%)

As the owner, I want trial management: start a customer as a free trial for the plan's trial days; list with days left, entries made, last use; extend, convert to a paid plan, or end; after the end date the books are read-only (changes refused with a clear message) until extended or converted.

Done when:

- A trial runs for the plan's trial days (or the days given). The user sees days left in the app.
- After the end date the books are read-only: reading works, every change is refused with "Your free trial ended on dd-mm-yyyy ...".
- Extend by 7 or 14 days (from today if already ended), Convert to a paid plan (switches kept), End now.
- List: state running, ending (3 days or less), ended, converted; entries made; last use.

<a id="s-con-06"></a>

### US-CON-06 · Demo management — In progress (75%)

As the owner, I want demo management: a demo account for a prospect is a full copy of a chosen demo company, with its own sign-in and end date; reset puts the copy back; extend, end (sign-in refused after) or remove; the source company is never touched.

Done when:

- Demo companies: any company can be marked to be copied for demos (keep one with good sample entries).
- New demo: prospect, their email (their sign-in), phone, days (1 to 60), company to copy, plan for modules. The copy is a full copy (every entry), in its own account; the password is shown once.
- Reset: the demo's company is replaced by a fresh copy (one transaction); Extend; End (sign-in refused: "This demo ended on ..."); Remove (the demo account and everything in it).
- The source company is never changed.

<a id="s-con-07"></a>

### US-CON-07 · Account gate on every request — In progress (75%)

As the owner, I want account gate on every request: every signed-in request checks the account: on hold, closed or ended demo cannot sign in or call the API; ended trial is read-only; switched-off modules' own APIs answer 403; /api/auth/me returns modules off, menu groups off, plan and days left.

Done when:

- Runs after sign-in on every request: on hold, closed or ended demo: 401 with the reason, also at sign-in; ended trial: changes answer 402; switched-off module: its own API paths answer 403 with module_off.
- /api/auth/me adds modules_off, groups_off, account (kind, plan, end date, days left, read-only reason) and console_role.
- Scheduler jobs and no-login pages use moduleOn(db, company, key) themselves (docs/modules.md).

<a id="s-con-08"></a>

### US-CON-08 · Console log — In progress (75%)

As the owner, I want console log: every Console change (customers, plans, trials, demos, module switches, passwords) logged with who and when; filter by kind; per-customer history.

Done when:

- Every Console change is logged: when, which staff sign-in, what (customer created, put on hold, plan set, trial extended, modules switched with on and off lists, demo reset ...), customer and company, details.
- Filter by kind; each customer page shows its own history. The log is not part of company backups.

## 18.2 Editions

<a id="s-edn-01"></a>

### US-EDN-01 · Cloud web app — In progress (75%)

As the user, I want cloud web app: use from any browser, multi-user, multi-branch.

Done when:

- The same app runs on Manas's Mac today. Start Numera.command pulls, migrates and restarts it.
- Online hosting (Render) comes later and needs approval, because it is paid.
- `/api/health` reports the database and version.
- The progress page is a snapshot of the same app.

<a id="s-edn-02"></a>

### US-EDN-02 · Mobile app (view and quick actions) — In progress (75%)

As the user, I want mobile app (view and quick actions): dashboards, approvals, quick invoice, receipt, stock check.

Done when:

- **Home** (everyone): what is waiting for this person, which is entries to approve, team leave, expense claims and visitors inside. Owner and accountant also see this month's sales and purchases (against last month to the same day), cash and bank, receivable and payable with the overdue part, and the year's profit.
- **Approve** (office, sales, purchase): entries held for approval (approve, or reject with a reason), leave requests of the people who report to them, and expense claims.
- **Add**:
- **Leads** (sales): open leads with the follow-up date, red when due. Call the lead, log what happened and set the next follow-up, or add a new lead.
- **Stock** (store, purchase): stock in hand with search, and items below the reorder level.
- **Gate** (guard): check in a visitor, vehicle or material. The list shows who is inside, with Check Out, and today's expected visitors, with Arrived.
- **Ask** (office): a question about the books, answered by Ask Numera (ASK1).
- **Me** (everyone):

<a id="s-edn-03"></a>

### US-EDN-03 · Desktop with local data — In progress (55%)

As the user, I want desktop with local data: installed app, data on your own computer, works offline.

Done when:

- An installed app (Electron window) that runs Numera with its own PostgreSQL 16 database inside the app. The books are kept on the computer: Windows %APPDATA%\Numera, Mac ~/Library/Application Support/Numera. No internet is needed for accounting.
- First start: makes the data folder, a random database password and session secret (config.json, readable only by the user), creates the database, applies all database changes, and asks for the owner's name, email (sign-in), password (10+ characters), business name, state and type of business. No demo data.
- Every start applies new database changes, so updating is installing the new version over the old one. The database listens on this computer only.
- Same screens, rules and reports as the online app. Daily backups inside Numera work as online; the data folder can also be copied.
- The AI helpers work on the desktop when the owner enters an Anthropic key on DSK1 (kept in config.json on that computer).
- Installers: GitHub Actions builds the Windows installer (.exe) and the Mac (Apple silicon) disk image on request. Checked here: the Linux build of the app starts, creates its database and serves the first-run page.
- npm run desktop runs the same thing from the source folder.

<a id="s-edn-04"></a>

### US-EDN-04 · LAN multi-user on office server — In progress (55%)

As the user, I want lAN multi-user on office server: several users on one office server.

Done when:

- The owner can make one desktop the office server (DSK1, Make This the Office Server; takes effect on the next start). Numera then listens on the office network and shows the addresses for other computers (like http://192.168.1.10:4320).
- Other computers: install Numera and choose Use Office Server on the first page (the address is remembered; if the server cannot be reached the app offers to try again or use its own books), or open the address in a browser.
- Each person signs in with their own user and role, as online; several people work at once on the same books.
- Only office-network (private) addresses may connect: 10.x, 172.16–31.x, 192.168.x, 100.64–127.x, link-local and IPv6 private; anything else is refused.
- The database itself still listens only on the server computer.

<a id="s-edn-05"></a>

### US-EDN-05 · Optional cloud sync for desktop — In progress (55%)

As the user, I want optional cloud sync for desktop: sync desktop data to cloud only if turned on.

Done when:

- Off unless the owner turns it on. In the online Numera the owner makes a sync key for a computer (SYN1); it is shown once and only its SHA-256 fingerprint is kept.
- On the desktop (DSK1) the owner enters the online address and the key; the key is checked with the online service before it is kept.
- Every 15 minutes the desktop checks: if the copy is due (every N hours, default 6) and the books changed since the last copy (audit trail), it uploads a full company backup, encrypted on the desktop with AES-256-GCM under a key derived from the sync key. The online service cannot read it. Copy Now uploads at once.
- The online app keeps the last 10 copies per key and lists them (size, time, computer). Revoking a key stops further uploads and downloads.
- A new computer can restore the latest copy with the address and key: it is put back as a new company in that computer's account, with the books unchanged.

## 18.3 AI and smart features

<a id="s-ai-01"></a>

### US-AI-01 · Purchase bill scanning — In progress (75%)

As the owner, I want purchase bill scanning: photo or PDF of a bill becomes a draft purchase entry.

Done when:

- A photo (JPG, PNG, WebP, up to 10 MB, phone camera opens directly) or PDF of a supplier's bill is read into: supplier name and GSTIN, bill number and date, our GSTIN on the bill, item lines (description, HSN, qty, unit, rate, discount, GST rate, taxable value), GST and cess totals, round-off and grand total, and how legible it was.
- Supplier is matched by GSTIN first, then by name (M/s, Pvt Ltd and similar words ignored). Items are matched by name, then by HSN when only one item has it.
- The draft purchase bill (date = bill date, supplier's bill number as reference) is checked through the normal invoice preview. Marked points: supplier or item not found, missing qty or rate, total worked out differs from the bill's total by more than ₹1, same bill number already entered for that supplier, bill made out to another GSTIN (ITC risk), unclear photo, supplier matched only by name.
- Points that block posting must be fixed on the draft (choose supplier, items, correct figures). The same file cannot be read twice.
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.
- API: POST /api/ai/bills, GET /api/ai/drafts, GET/PUT /api/ai/drafts/:id, POST /api/ai/drafts/:id/post, /discard.

<a id="s-ai-02"></a>

### US-AI-02 · Trusted-supplier auto-approval — In progress (75%)

As the owner, I want trusted-supplier auto-approval: after N correctly read bills from a supplier, AI entries post without review (owner can switch off).

Done when:

- For each supplier, the app counts AI-read bills posted with no correction, in a row (a corrected bill restarts the count).
- When the count reaches the setting "Trust a supplier after" (default 5), the next AI-read bill from that supplier posts at once, but only if the draft has no marked point at all. It is shown as "Posted (trusted)" and recorded in the audit log.
- The owner can switch automatic posting off (ai.auto_post) or set the count (ai.trust_after, 0 = never).
- Approval rules for purchases still apply: an auto-posted bill above an approval limit waits for approval like any other.
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.
- API: GET /api/ai/trust.

<a id="s-ai-03"></a>

### US-AI-03 · Chat assistant over the books — In progress (75%)

As the owner, I want chat assistant over the books: ask questions about sales, dues and stock in plain words.

Done when:

- Questions in plain words about sales, purchases, dues, stock, cash, bank and profit. The AI answers only with figures from read-only tools that run with the user's own sign-in (so role and godown limits apply): profit and loss for a period, outstanding receivable or payable (one party or all, with overdue bills), stock by item, a ledger's statement, finding vouchers, sales or purchases by party, item or month, cash and bank balances.
- Each answer states the period and lists the entries it came from; each is a link to open the entry. The last three questions are kept as context for follow-ups. Questions and answers are kept per user (Asked before).
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.
- API: POST /api/ai/ask, GET /api/ai/questions.

<a id="s-ai-04"></a>

### US-AI-04 · Invoice drafted from a prompt — In progress (75%)

As the owner, I want invoice drafted from a prompt: type what you sold, get a draft invoice.

Done when:

- The user types the sale as they would tell a clerk ("Ramesh ko 10 bag cement, 380 rupaye, udhaar"). The business's own item list (with unit and usual rate) and customer list are given to the AI so it uses those names.
- The draft sales invoice has the customer, date (today unless said; "kal" = yesterday), item lines with quantity and rate. When no rate is said, the item's usual sale rate is used.
- Marked points: customer not found or matched only by name, item not found, missing qty or rate. If the order says paid in cash, UPI or bank, a reminder to record the receipt is shown and the narration says so.
- The draft is posted through the normal invoice route (GST, stock, margin and approval checks).
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.
- API: POST /api/ai/invoice, drafts as in AI-01.

<a id="s-ai-05"></a>

### US-AI-05 · Bank transaction suggestions — In progress (75%)

As the owner, I want bank transaction suggestions: suggests the ledger for each bank line.

Done when:

- In **Bank Reconciliation (BR01)**, each imported statement line that no entry in the books can match gets a suggested ledger, how sure Numera is (Sure, Likely, Guess) and why. One click on **Post Receipt** or **Post Payment** makes the entry (receipt, payment, or contra for cash and own bank accounts) dated on the statement date, with the statement description as narration, and matches it to the line. **Post All Sure Suggestions** does this for every Sure line. Any other ledger can be chosen instead, or the entry made by hand.
- Where the suggestion comes from, best first:
- When two different ledgers are almost equally likely, the confidence is lowered.
- The entries go through the normal voucher rules (lock date, balanced entry, bill-wise details, user rights).

<a id="s-ai-06"></a>

### US-AI-06 · Late-payer insights — In progress (75%)

As the owner, I want late-payer insights: shows which customers usually pay late.

Done when:

- For every customer, learns from settled bills (receipts allocated against bills, last 6/12/24 months): days paid after the due date (weighted by amount), share of bills paid late and over 30 days late, trend of the last 3 months against earlier, usual weekday, usual part of the month and usual mode (UPI, NEFT, cheque, cash...).
- Score 0 to 100 and a class: pays on time, a little slow, pays late, very late, or too few bills (fewer than 3 settled).
- Each open bill gets an expected payment date = due date + the customer's usual delay; "later than their usual" when a bill is already past that.
- API: GET /api/insights/payers?on&months.

<a id="s-ai-07"></a>

### US-AI-07 · Anomaly flags and cash forecast — In progress (75%)

As the owner, I want anomaly flags and cash forecast: flags unusual entries and forecasts cash.

Done when:

- Amount far above what an income, expense, purchase, sales or fixed-asset ledger usually sees: over 5 times the median and over mean + 4 standard deviations of the 12 months before (needs 6 earlier entries).
- Journals between ledgers never paired before (₹10,000 and above); large round-figure journals (₹1 lakh and above, multiple of ₹10,000).
- An expense group this month over twice its average of earlier months (and at least ₹10,000 more).
- Cash paid to one person over ₹10,000 in a day (not allowed as an expense under the Income-tax Act unless an exception applies).
- Cash received of ₹2 lakh or more from one person in a day (penalty equal to the amount).
- Cash in hand below nil on any day; entries dated on a Sunday.

<a id="s-ai-08"></a>

### US-AI-08 · Supplier compliance score — In progress (75%)

As the owner, I want supplier compliance score: scores suppliers on GSTR-1 filing, GSTIN status and past mismatches; warns before paying one whose invoices may not reach 2B.

Done when:

- New screen **Supplier Scores (SS01)** under Purchase, Checks. Every supplier whose bills carry GST gets a score out of 100 and a grade: **A Reliable** (85 and above), **B Watch** (65 to 84), **C Risky** (below 65), or **No Data Yet** until a GSTR-2B covering its bills is imported.
- The score is worked out from the GSTR-2B files imported on G2B1 and the bills in the books:
- **Credit at risk** is the GST on the supplier's bills that should be in 2B and are not; each such bill is listed. Credit cannot be claimed on them until the supplier reports them (section 16(2)(aa)).
- **Before paying:** on a Payment voucher (PV01), when a supplier with credit at risk or a C grade is on the entry, a note shows the score and the GST at risk, and suggests holding back that much until the supplier reports the bills.

<a id="s-ai-09"></a>

### US-AI-09 · Pre-filing auditor — In progress (75%)

As the owner, I want pre-filing auditor: before GSTR-1 or 3B, checks every invoice against HSN rates, e-invoice status, 2B, IMS and last month; explains issues with one-click fixes.

Done when:

- New screen **Pre-filing Audit (PF01)** under GST, Returns. Choose the month and GSTR-1 or GSTR-3B. Numera gives one verdict: **Ready to file**, **Review first** or **Not ready**, then each point found, what it means, and a fix.
- It brings in every GST check (GQ01: GSTINs, HSN, rates, credit on blocked items or from unregistered suppliers, duplicate bills, entries after set-off, IMS rejections, notices) and adds checks on each invoice of the month:
- One-click fixes where Numera can do it: **Apply the Rates in Force** (adds the HSN's rate to the item from 22-09-2025; earlier invoices keep their rate) and **Generate IRNs** (practice mode). If an IRN cannot be made, the reason is shown (for example a missing PIN code). Other points open the right screen; each invoice opens with a click.
- Export as Excel, CSV, JSON or PDF for the file.

<a id="s-ai-10"></a>

### US-AI-10 · HSN and GST rate finder — In progress (75%)

As the owner, I want hSN and GST rate finder: suggests HSN and rate from item name or photo, with the rate notification and confidence.

Done when:

- In **Items (IT01)**, while the name is typed (or an HSN/SAC is entered), Numera suggests up to three HSN/SAC codes with the GST rate in force, and says how sure it is (high, medium, low). Clicking a suggestion fills the HSN/SAC, the rate and whether it is a service. For an existing item whose rate changes, the new rate is dated from 22-09-2025, so old invoices keep the old rate.
- Rates are those in force from **22 September 2025** under the GST rate rationalisation: Notification No. 9/2025-Central Tax (Rate) (Schedule I 5%, II 18%, III 40%, IV 3%, V 0.25%, VI 1.5%, VII 28%) and No. 10/2025-CT(Rate) for nil-rated goods, with the matching IGST and state notifications. Each suggestion shows the notification and schedule.
- The list covers common goods and services of traders, distributors, builders' suppliers and service firms (cement, tiles, sanitaryware, paints, steel, pipes, wires, appliances, vehicles, farm machinery, daily-use goods, foods, medicines, stationery, jewellery, coal, and common SAC codes). Only items whose rate does not depend on price, size or use are listed; where it does (for example motorcycles above 350 cc, hotel rooms above ₹7,500, cut marble slabs), a note says so.
- A name with words the entry does not explain is a weaker match (for example "Water Pump" is not offered as drinking water).
- **GST Checks (GQ01)** now has a check: items whose GST rate in force today differs from the rate listed for their HSN, for example cement still at 28% after 22-09-2025. It names the notification and the expected rate.
- Suggestions only: nothing changes until a person saves the item.

<a id="s-ai-11"></a>

### US-AI-11 · Blocked-credit checker — In progress (75%)

As the owner, I want blocked-credit checker: flags expenses where ITC is blocked (food, cars, gifts) and suggests treatment.

Done when:

- Numera reads every purchase line in the period (and purchase or expense entries without items that take GST input on an expense or fixed-asset ledger) and flags those where input tax credit is usually blocked under **section 17(5) of the CGST Act**, while the line still claims the credit.
- Rules covered, each with the clause and a suggested treatment:
- Each rule has exceptions that stop a false alarm, for example vehicles bought by a dealer for resale or used to train drivers, catering that the firm supplies onward, or a legal duty to provide food to staff under the Factories Act.
- **GST Checks (GQ01)** has a new check "Credit claimed on blocked items" (area Entries). Each row opens the invoice.
- In **Items (IT01)**, while the name or HSN is typed, a note "Credit usually blocked" names the clause, with a button **Mark as Blocked Credit** that sets the item's credit type to blocked, so its GST goes to cost on future purchases.
- Suggestions only: nothing is changed until a person decides.

<a id="s-ai-12"></a>

### US-AI-12 · Compliance radar — In progress (75%)

As the owner, I want compliance radar: warns before crossing thresholds: e-invoice turnover, 30-day IRP, TDS per party, MSME 45 days, e-way bill expiry, composition limit.

Done when:

- New screen **Compliance Radar (RD01)** under GST, Compliance. It warns before a limit is crossed, with the law, how far along the business is (a bar with a mark at 80%) and what to do. Each line is Act Now, Watch or Clear. Warnings also show in the bell.
- Turnover is sales net of credit notes in these books for the year so far, and "on pace" scales it to the full year once a month has passed. If the books do not have last year, the owner enters last year's turnover and the highest yearly turnover since 2017-18 in Settings, GST (new settings).
- Limits watched:

<a id="s-ai-13"></a>

### US-AI-13 · Margin guard — In progress (75%)

As the owner, I want margin guard: warns at billing when price, discount or scheme takes a sale below cost or minimum margin.

Done when:

- While a **Sales Invoice (SI01)** is made, each item's selling price after line discount and any scheme is compared with its cost on the invoice date. Free goods count at nil, so 10 bags at ₹600 with 2 free is ₹500 a bag.
- Cost is the item's cost by its own valuation method (weighted average, FIFO, last purchase or standard), the same figure the stock valuation and balance sheet use. Items with no cost yet use the purchase rate in the item master; services are not checked.
- A line is flagged **below cost** (with the loss) or **below the minimum margin**. Margin is on the selling price before GST. The minimum comes from the item (new field "Minimum margin %" in Items) or the company default (Company Settings, Sales, "Minimum margin %"; 0 means only below cost is flagged).
- Company Settings, Sales, "Selling below cost or minimum margin": **warn** (save with a warning, the default), **block** (refused; the owner can tick "Allow below margin"), or **allow** (no check). This follows the same rule as selling below the price list.
- New report **Margin Guard (MG01)** under Sales, Checks: every posted sale in the period below cost or below the minimum, with selling rate, cost, margin and the amount sold under cost. Each row opens the invoice.

<a id="s-ai-14"></a>

### US-AI-14 · Voice and WhatsApp billing in Indian languages — In progress (75%)

As the owner, I want voice and WhatsApp billing in Indian languages: "Ramesh ko 10 bag cement, 380 rupaye" spoken or typed becomes a draft invoice; customers reorder on WhatsApp.

Done when:

- A Speak button turns speech into text in the browser (Chrome, Edge, Safari) in Hindi, English (India), Marathi, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi, Odia or Urdu. Speech recognition is the browser's own; only the text is sent.
- The text, in any of these languages or mixed (Hinglish), becomes a draft invoice as in AI-04: numbers said in words become digits, local words for units and credit (udhaar) are understood.
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.

<a id="s-ai-15"></a>

### US-AI-15 · Paper-book digitiser — In progress (75%)

As the owner, I want paper-book digitiser: reads handwritten ledgers, kachcha bills and challans into entries.

Done when:

- A photo or PDF of a page of bahi-khata, rokad (cash book), khata ledger, kachcha bill or challan, handwritten or printed, in any Indian language or script. An optional note helps ("left side is jama").
- Each written line becomes an entry: date (day first; year taken from the current books when only day and month are written), party, particulars, amount, received / paid / sold / bought / other, cash / bank / credit, items for sales and purchases, and whether the reader was unsure. Balance brought or carried forward and total lines are left out.
- Received and paid become receipt and payment vouchers against cash (or the first bank account for bank entries; changeable). Sold and bought with items become sales and purchase invoices. Other lines must be entered by hand or skipped.
- Checks: entries add up differently from the page total, unsure figures, unreadable page. Each entry can be corrected or skipped; posting goes entry by entry, so a failure leaves earlier entries posted and a retry continues from where it stopped.
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.
- API: POST /api/ai/books, drafts as in AI-01.

<a id="s-ai-16"></a>

### US-AI-16 · Collection coach — In progress (75%)

As the owner, I want collection coach: predicts late payers, picks best day and channel, writes reminders in the customer's language.

Done when:

- For each customer with open bills: when to remind (a few days before they usually pay, moved to their usual weekday; today when already overdue beyond their usual), which channel (WhatsApp if a mobile is known, else e-mail, else a call), the amount to ask for and a pay-by date.
- Tone: friendly, firm for late and very late payers.
- Message written in the customer's language: English, Hindi, Marathi, Gujarati, Tamil, Bengali, Telugu, Kannada (stored on the customer, PUT /api/insights/language/:ledger), with an English line for the record.
- API: GET /api/insights/coach?on.

<a id="s-ai-17"></a>

### US-AI-17 · Festival-aware reorder — In progress (75%)

As the owner, I want festival-aware reorder: forecasts demand from season, festivals, weddings and monsoon; drafts purchase orders.

Done when:

- Calendar per company (table season_event), filled on first use with Indian festivals for 2025 to 2027 (Sankranti/Pongal/Lohri, Holi, Eid al-Fitr, Akshaya Tritiya, Bakrid, Raksha Bandhan, Onam, Ganesh Chaturthi, Navratri to Dussehra, Dhanteras to Diwali, Christmas to New Year), three wedding seasons and summer, monsoon and winter. Festival dates were checked against state holiday lists; season windows are the usual ones. Each event has buying lead days (Diwali 30). Users add local fairs and events and next years' dates.
- For each stocked item with sales (sales and delivery challans, less sales returns):
- Every line says why (rate, season, each event's lift and how it was known) and roughly when stock runs out.
- Ticked lines become draft purchase orders, one per usual supplier, through the normal purchase order route (approval rules apply).
- API: GET /api/reorder/forecast?on&cover&lead&safety, POST /api/reorder/forecast/po, GET/POST/PUT /api/season-events, PUT /api/items/:id/lead-days.

<a id="s-ai-18"></a>

### US-AI-18 · Fraud and error guard — In progress (75%)

As the owner, I want fraud and error guard: flags duplicate bills, edits after filing, round-tripping, after-hours changes.

Done when:

- Possible duplicate supplier bills: same supplier and same total within 10 days, or bill numbers that match once punctuation and leading zeros are removed.
- Money going round: paid ₹25,000 or more to a party and the same amount (within 2%) received back from it within 30 days, with no sale to it between.
- Sales, credit and debit notes changed or cancelled after that month's GSTR-1 was marked filed in the compliance calendar.
- Changes at odd hours (10 pm to 6 am, or Sundays, India time), per user per day.
- Entries made more than 30 days after their date.
- Customers or suppliers sharing a phone, PAN or bank account (parties with the same PAN but different GSTINs, i.e. branches, are not flagged).
- More than 5 cancellations by one person in the period.
- Levels: act now, check, note.

<a id="s-ai-19"></a>

### US-AI-19 · Ask in your language — In progress (75%)

As the owner, I want ask in your language: questions in Hindi or regional languages, by text or voice, with figures linked to source entries.

Done when:

- A question in Hindi, Hinglish, Marathi, Gujarati, Tamil, Telugu, Kannada, Bengali, Punjabi, Malayalam, Odia or Urdu, typed or spoken (Speak button, browser speech recognition), is answered in the same language and script.
- Amounts are written in Indian grouping (₹12,34,567.00); figures link to the source entries as in AI-03.
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.

<a id="s-ai-20"></a>

### US-AI-20 · GST notice assistant — In progress (75%)

As the owner, I want gST notice assistant: reads a GST notice, pulls related invoices and reconciliations, drafts a reply for the CA.

Done when:

- Acceptance points to be written in the spec.

<a id="s-ai-21"></a>

### US-AI-21 · Close-the-month agent — In progress (75%)

As the owner, I want close-the-month agent: reconciles banks, posts depreciation and accruals, matches 2B, lists open items for approval.

Done when:

- Acceptance points to be written in the spec.

<a id="s-ai-22"></a>

### US-AI-22 · Loan-ready pack — In progress (75%)

As the owner, I want loan-ready pack: one-click bank-ready pack: statements, ratios, GST and bank summaries.

Done when:

- **Company**: legal name, constitution, PAN, CIN, GSTINs, address; the lock date if the books are locked.
- **Balance sheet** (Schedule III heads) as on the date, with the last year-end alongside; **profit and loss** for the year to date with the same period last year; gross profit and profit before tax.
- **Key ratios** (from RA01): current, quick, debt-equity, interest coverage, gross and net margin, ROCE, debtor, creditor and inventory days, each with how it is worked out.
- **12 months of trade and GST**: revenue from operations and purchases from each month's profit and loss (so journal-booked sales count too), number of sales invoices, GST charged and GST credit from the tax ledgers (set-off journals left out), net GST, and whether the GSTR-3B set-off was posted.
- **Each bank account month by month**: opening, credits, debits, closing, entries, and returns (statement lines with RETURN, RTN, BOUNCED, DISHONOURED, INSUFFICIENT), with the 12-month totals, average and lowest month-end balance.
- **Receivables and payables ageing** (AR01/AP01 buckets), **largest 5 customers** with their share of 12 months' sales, and **existing borrowings** ledger by ledger (long- and short-term).
- **Before You Send** warnings (not printed): balance sheet not tying, held entries left out, banks without an imported statement, months with sales but no 3B set-off.
- **Covering note (AI)**: from the pack's own figures plus the purpose and amount typed in: summary, the letter, strengths, points the bank may raise with an explanation, and the documents to attach that the pack does not hold (filed returns, ITRs, audited accounts, KYC, security papers). It names weak points rather than hiding them and invents nothing.
- **Export**: the monthly trade, GST and bank figures as a spreadsheet.

<a id="s-ai-23"></a>

### US-AI-23 · Peer benchmarks — Built

As the owner, I want peer benchmarks: compare margins, stock days, collection days with similar businesses (anonymised, with consent).

Done when:

- Acceptance points to be written in the spec.

