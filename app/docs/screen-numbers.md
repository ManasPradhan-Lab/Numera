# Numera screen numbers

Every screen, tab and box in the web app has a number to quote when testing or reporting a problem.

- **Screen**: its code, e.g. `EM01`. Shown at the left of the status bar at the bottom of every screen.
- **Tab** inside a screen: `EM01-T2`. The status bar shows the open tab's number instead of the screen's.
- **Box** (a panel, side form, pop-up or detail view): `EM01-3`. Shown in grey just before the box title.
- A box drawn more than once on a screen (one per table, bank or month) gets .1, .2 ... after its number, in the order shown: `G901-1.3`.
- A box used by several screens takes the code of the screen you are on (the Voucher form reads `PV01-2` on Payment Voucher, `JV01-2` on Journal).

This list is made by `npx tsx scripts/screen-numbers.ts` from the screens themselves; numbers never change once given.

523 screens, 183 tabs, 1440 boxes, forms and pop-ups.


## Home

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `HOME` | Screen | **Dashboard** | menu or Ctrl K |  |
| `HOME-1` | Box | Sales and Purchases by Month | only sometimes | home.tsx:94 |
| `HOME-2` | Box | Top Customers This Year | only sometimes | home.tsx:95 |
| `HOME-3` | Box | Top Items This Year | only sometimes | home.tsx:99 |
| `HOME-4` | Box | Cash and Bank | only sometimes | home.tsx:104 |
| `HOME-5` | Box | Customers Owe, by Age | only sometimes | home.tsx:107 |
| `HOME-6` | Box | We Owe Suppliers, by Age | only sometimes | home.tsx:108 |

## Accounting

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `JV01` | Screen | **Journal Voucher** (Vouchers) | menu or Ctrl K |  |
| `JV01-1` | Box | Voucher Details | always | voucher.tsx:209 |
| `JV01-2` | Box | Lines | always | voucher.tsx:220 |
| `JV01-3` | Box | Narration | always | voucher.tsx:266 |
| `JV01-4` | Box | Ledger Balance | always | voucher.tsx:269 |
| `JV01-5` | Form or pop-up | Templates | when opened | voucher.tsx:271 |
| `JV01-6` | Box | Last Entered ‹name› Vouchers | always | voucher.tsx:281 |
| `JV01-7` | Box | Keys | always | voucher.tsx:284 |
| `PV01` | Screen | **Payment Voucher** (Vouchers) | menu or Ctrl K |  |
| `PV01-1` | Box | Voucher Details | always | voucher.tsx:209 |
| `PV01-2` | Box | Lines | always | voucher.tsx:220 |
| `PV01-3` | Box | Narration | always | voucher.tsx:266 |
| `PV01-4` | Box | Ledger Balance | always | voucher.tsx:269 |
| `PV01-5` | Form or pop-up | Templates | when opened | voucher.tsx:271 |
| `PV01-6` | Box | Last Entered ‹name› Vouchers | always | voucher.tsx:281 |
| `PV01-7` | Box | Keys | always | voucher.tsx:284 |
| `RV01` | Screen | **Receipt Voucher** (Vouchers) | menu or Ctrl K |  |
| `RV01-1` | Box | Voucher Details | always | voucher.tsx:209 |
| `RV01-2` | Box | Lines | always | voucher.tsx:220 |
| `RV01-3` | Box | Narration | always | voucher.tsx:266 |
| `RV01-4` | Box | Ledger Balance | always | voucher.tsx:269 |
| `RV01-5` | Form or pop-up | Templates | when opened | voucher.tsx:271 |
| `RV01-6` | Box | Last Entered ‹name› Vouchers | always | voucher.tsx:281 |
| `RV01-7` | Box | Keys | always | voucher.tsx:284 |
| `CV01` | Screen | **Contra Voucher** (Vouchers) | menu or Ctrl K |  |
| `CV01-1` | Box | Voucher Details | always | voucher.tsx:209 |
| `CV01-2` | Box | Lines | always | voucher.tsx:220 |
| `CV01-3` | Box | Narration | always | voucher.tsx:266 |
| `CV01-4` | Box | Ledger Balance | always | voucher.tsx:269 |
| `CV01-5` | Form or pop-up | Templates | when opened | voucher.tsx:271 |
| `CV01-6` | Box | Last Entered ‹name› Vouchers | always | voucher.tsx:281 |
| `CV01-7` | Box | Keys | always | voucher.tsx:284 |
| `VP01` | Screen | **Voucher Print** (Vouchers) | menu or Ctrl K |  |
| `VP01-3` | Box | ‹title› | always | sendpanel.tsx:20 |
| `DN01` | Screen | **Debit Note** (Vouchers) | menu or Ctrl K |  |
| `DN01-1` | Box | Voucher Details | always | voucher.tsx:209 |
| `DN01-2` | Box | Lines | always | voucher.tsx:220 |
| `DN01-3` | Box | Narration | always | voucher.tsx:266 |
| `DN01-4` | Box | Ledger Balance | always | voucher.tsx:269 |
| `DN01-5` | Form or pop-up | Templates | when opened | voucher.tsx:271 |
| `DN01-6` | Box | Last Entered ‹name› Vouchers | always | voucher.tsx:281 |
| `DN01-7` | Box | Keys | always | voucher.tsx:284 |
| `CN01` | Screen | **Credit Note** (Vouchers) | menu or Ctrl K |  |
| `CN01-1` | Box | Voucher Details | always | voucher.tsx:209 |
| `CN01-2` | Box | Lines | always | voucher.tsx:220 |
| `CN01-3` | Box | Narration | always | voucher.tsx:266 |
| `CN01-4` | Box | Ledger Balance | always | voucher.tsx:269 |
| `CN01-5` | Form or pop-up | Templates | when opened | voucher.tsx:271 |
| `CN01-6` | Box | Last Entered ‹name› Vouchers | always | voucher.tsx:281 |
| `CN01-7` | Box | Keys | always | voucher.tsx:284 |
| `SA01` | Screen | **Sales Voucher** (Vouchers) | menu or Ctrl K |  |
| `SA01-1` | Box | Voucher Details | always | voucher.tsx:209 |
| `SA01-2` | Box | Lines | always | voucher.tsx:220 |
| `SA01-3` | Box | Narration | always | voucher.tsx:266 |
| `SA01-4` | Box | Ledger Balance | always | voucher.tsx:269 |
| `SA01-5` | Form or pop-up | Templates | when opened | voucher.tsx:271 |
| `SA01-6` | Box | Last Entered ‹name› Vouchers | always | voucher.tsx:281 |
| `SA01-7` | Box | Keys | always | voucher.tsx:284 |
| `PA01` | Screen | **Purchase Voucher** (Vouchers) | menu or Ctrl K |  |
| `PA01-1` | Box | Voucher Details | always | voucher.tsx:209 |
| `PA01-2` | Box | Lines | always | voucher.tsx:220 |
| `PA01-3` | Box | Narration | always | voucher.tsx:266 |
| `PA01-4` | Box | Ledger Balance | always | voucher.tsx:269 |
| `PA01-5` | Form or pop-up | Templates | when opened | voucher.tsx:271 |
| `PA01-6` | Box | Last Entered ‹name› Vouchers | always | voucher.tsx:281 |
| `PA01-7` | Box | Keys | always | voucher.tsx:284 |
| `RJ01` | Screen | **Reversing Journal** (Vouchers) | menu or Ctrl K |  |
| `RJ01-1` | Box | Voucher Details | always | voucher.tsx:209 |
| `RJ01-2` | Box | Lines | always | voucher.tsx:220 |
| `RJ01-3` | Box | Narration | always | voucher.tsx:266 |
| `RJ01-4` | Box | Ledger Balance | always | voucher.tsx:269 |
| `RJ01-5` | Form or pop-up | Templates | when opened | voucher.tsx:271 |
| `RJ01-6` | Box | Last Entered ‹name› Vouchers | always | voucher.tsx:281 |
| `RJ01-7` | Box | Keys | always | voucher.tsx:284 |
| `AIP1` | Screen | **Read Paper Books** (From Paper) | menu or Ctrl K |  |
| `AIP1-1` | Box | AI is not available yet | always | ai.tsx:36 |
| `AIP1-2` | Box | Drafts | always | ai.tsx:44 |
| `AIP1-3` | Box | Bill … from … / Invoice draft / Page: … | always | ai.tsx:74 |
| `AIP1-4` | Box | Read a bill | always | ai.tsx:119 |
| `AIP1-5` | Box | Trusted suppliers | always | ai.tsx:121 |
| `AIP1-6` | Box | Read a page | always | ai.tsx:150 |
| `LD01` | Screen | **Ledgers** (Masters) | menu or Ctrl K |  |
| `LD01-1` | Form or pop-up | Edit ledger / New ledger | when opened | ledgers.tsx:68 |
| `LD01-3` | Box | Delivery Addresses (Ship to) | always | flow.tsx:58 |
| `GR01` | Screen | **Account Groups** (Masters) | menu or Ctrl K |  |
| `GR01-1` | Form or pop-up | Group / New sub-group | when opened | groups.tsx:25 |
| `CC01` | Screen | **Cost Centres** (Masters) | menu or Ctrl K |  |
| `CC01-T1` | Tab | Cost Centres and Jobs |  | costcentres.tsx:33 |
| `CC01-T2` | Tab | Categories |  | costcentres.tsx:33 |
| `CC01-1` | Form or pop-up | ‹name› / New cost centre | when opened | costcentres.tsx:40 |
| `CC01-2` | Form or pop-up | ‹name› / New category | when opened | costcentres.tsx:59 |
| `FX01` | Screen | **Currencies and Rates** (Masters) | menu or Ctrl K |  |
| `FX01-1` | Box | Foreign-currency balances | always | currency.tsx:26 |
| `FX01-2` | Box | Rates | always | currency.tsx:33 |
| `BU01` | Screen | **Budgets** (Planning) | menu or Ctrl K |  |
| `BU01-T1` | Tab | Amounts |  | budgets.tsx:38 |
| `BU01-T2` | Tab | Budget vs Actual |  | budgets.tsx:38 |
| `BU01-T3` | Tab | Expenses |  | budgets.tsx:40 |
| `BU01-T4` | Tab | Income |  | budgets.tsx:40 |
| `RE01` | Screen | **Recurring and Deferred Entries** (Planning) | menu or Ctrl K |  |
| `RE01-T1` | Tab | New Recurring Journal |  | recurjournals.tsx:30 |
| `RE01-T2` | Tab | New Prepaid or Advance Spread |  | recurjournals.tsx:30 |
| `RE01-1` | Box | Schedules | always | recurjournals.tsx:53 |
| `JB01` | Screen | **Job Costing** (Planning) | menu or Ctrl K |  |
| `JB01-T1` | Tab | Open |  | jobcosting.tsx:23 |
| `JB01-T2` | Tab | Closed |  | jobcosting.tsx:23 |
| `JB01-T3` | Tab | All |  | jobcosting.tsx:23 |
| `FA01` | Screen | **Asset Register** (Fixed Assets) | menu or Ctrl K |  |
| `FA01-1` | Form or pop-up | New Asset | when opened | assets.tsx:50 |
| `FA01-2` | Form or pop-up | ‹code›· ‹name› | when opened | assets.tsx:71 |
| `FAC1` | Screen | **Asset Classes** (Fixed Assets) | menu or Ctrl K |  |
| `FAC1-1` | Form or pop-up | ‹name› / New Class | when opened | assets.tsx:110 |
| `DEP1` | Screen | **Depreciation Run** (Fixed Assets) | menu or Ctrl K |  |
| `DEP1-1` | Box | This period | always | assets.tsx:132 |
| `DEP1-2` | Box | Runs | always | assets.tsx:140 |
| `FAS1` | Screen | **Fixed Asset Schedule** (Fixed Assets) | menu or Ctrl K |  |
| `ITB1` | Screen | **Income-tax Depreciation** (Fixed Assets) | menu or Ctrl K |  |
| `MC01` | Screen | **Close the Month** (Period) | menu or Ctrl K |  |
| `MC01-1` | Form or pop-up | Checklist | when opened | closemonth.tsx:39 |
| `MC01-2` | Form or pop-up | Close Note | when opened | closemonth.tsx:55 |
| `PC01` | Screen | **Year-End Close** (Period) | menu or Ctrl K |  |
| `PC01-1` | Box | Changes | always | period.tsx:9 |
| `PC01-2` | Form or pop-up | Financial Years | when opened | period.tsx:60 |
| `PC01-3` | Form or pop-up | Before closing ‹label› | when opened | period.tsx:63 |
| `SPL1` | Screen | **Split Company by Year** (Period) | menu or Ctrl K |  |
| `SPL1-1` | Form or pop-up | Split At | when opened | split.tsx:21 |
| `SPL1-2` | Box | ‹name› | only sometimes | split.tsx:29 |
| `PC02` | Screen | **Lock Period** (Period) | menu or Ctrl K |  |
| `PC02-1` | Box | Changes | always | period.tsx:9 |
| `PC02-2` | Form or pop-up | Lock Date… | when opened | period.tsx:26 |
| `PC02-3` | Form or pop-up | Closing Stock by Date | when opened | period.tsx:31 |
| `BR01` | Screen | **Bank Reconciliation** (Banking) | menu or Ctrl K |  |
| `BR01-1` | Form or pop-up | All entries / Entries not yet in the bank | when opened | banking.tsx:53 |
| `BR01-2` | Form or pop-up | Statement lines not matched yet (‹length›) | when opened | banking.tsx:63 |
| `BS01` | Screen | **Import Statement** (Banking) | menu or Ctrl K |  |
| `BS01-1` | Box | Statement file | always | banking.tsx:123 |
| `BS01-2` | Form or pop-up | Columns | when opened | banking.tsx:127 |
| `CH01` | Screen | **Cheque Register** (Banking) | menu or Ctrl K |  |
| `PD01` | Screen | **Post-dated Cheques** (Banking) | menu or Ctrl K |  |
| `CQ01` | Screen | **Cheque Printing** (Banking) | menu or Ctrl K |  |
| `EP01` | Screen | **e-Payments** (Banking) | menu or Ctrl K |  |
| `EPB1` | Screen | **Payment Batches** (Banking) | menu or Ctrl K |  |
| `EPB1-1` | Form or pop-up | ‹number›· ‹bank› | when opened | epay.tsx:54 |
| `BFD1` | Screen | **Bank Feeds Dashboard** (Bank Feeds and UPI) | menu or Ctrl K |  |
| `BFD1-1` | Box | Banks | always | bankfeeds.tsx:43 |
| `BFD1-2` | Box | Large Debits This Week | always | bankfeeds.tsx:49 |
| `BFD1-3` | Box | Statements With Missing Lines | always | bankfeeds.tsx:51 |
| `BFC1` | Screen | **Bank Connections** (Bank Feeds and UPI) | menu or Ctrl K |  |
| `BFC1-1` | Box | Feeds | always | bankfeeds.tsx:68 |
| `BFC1-2` | Form or pop-up | ‹bank› / Connect a Bank | when opened | bankfeeds.tsx:74 |
| `BFC1-3` | Form or pop-up | Bring In a Statement: ‹bank› | when opened | bankfeeds.tsx:86 |
| `BFS1` | Screen | **Feed Imports** (Bank Feeds and UPI) | menu or Ctrl K |  |
| `BFS1-1` | Box | Imports | always | bankfeeds.tsx:107 |
| `BFL1` | Screen | **Feed Lines** (Bank Feeds and UPI) | menu or Ctrl K |  |
| `BFL1-1` | Box | Lines | always | bankfeeds.tsx:129 |
| `BFL1-2` | Form or pop-up | …· … in / out | when opened | bankfeeds.tsx:133 |
| `BFR1` | Screen | **Bank Rules** (Bank Feeds and UPI) | menu or Ctrl K |  |
| `BFR1-1` | Box | Rules | always | bankfeeds.tsx:152 |
| `BFR1-2` | Form or pop-up | ‹name› / New Rule | when opened | bankfeeds.tsx:157 |
| `BFU1` | Screen | **UPI Collections** (Bank Feeds and UPI) | menu or Ctrl K |  |
| `BFU1-1` | Box | Payments | always | bankfeeds.tsx:182 |
| `BFV1` | Screen | **UPI IDs and QR** (Bank Feeds and UPI) | menu or Ctrl K |  |
| `BFV1-1` | Box | UPI IDs | always | bankfeeds.tsx:199 |
| `BFV1-2` | Form or pop-up | Our UPI ID / A Party's UPI ID | when opened | bankfeeds.tsx:203 |
| `BFV1-3` | Box | UPI Payment QR | always | bankfeeds.tsx:209 |
| `BFG1` | Screen | **Gateway Settlements** (Bank Feeds and UPI) | menu or Ctrl K |  |
| `BFG1-1` | Box | Settlements | always | bankfeeds.tsx:230 |
| `BFG1-2` | Form or pop-up | Bring In a Settlement | when opened | bankfeeds.tsx:234 |
| `BFG1-3` | Box | This Year by Gateway | only sometimes | bankfeeds.tsx:228 |
| `BFG1-4` | Box | ‹provider› ‹settlement id› | only sometimes | bankfeeds.tsx:242 |
| `BFA1` | Screen | **Account Aggregator Consents** (Bank Feeds and UPI) | menu or Ctrl K |  |
| `BFA1-1` | Box | Consents | always | bankfeeds.tsx:263 |
| `BFA1-2` | Form or pop-up | Record a Consent | when opened | bankfeeds.tsx:268 |
| `G101` | Screen | **GSTR-1** (GST Returns) | menu or Ctrl K |  |
| `G101-T1` | Tab | Summary |  | gstr1.tsx:36 |
| `G101-T2` | Tab | B2B |  | gstr1.tsx:36 |
| `G101-T3` | Tab | B2C Large |  | gstr1.tsx:36 |
| `G101-T4` | Tab | Exports |  | gstr1.tsx:36 |
| `G101-T5` | Tab | B2C Others |  | gstr1.tsx:36 |
| `G101-T6` | Tab | Nil Rated |  | gstr1.tsx:36 |
| `G101-T7` | Tab | Credit Notes |  | gstr1.tsx:36 |
| `G101-T8` | Tab | HSN |  | gstr1.tsx:36 |
| `G101-T9` | Tab | Documents |  | gstr1.tsx:36 |
| `G101-T10` | Tab | Checks |  | gstr1.tsx:36 |
| `G3B1` | Screen | **GSTR-3B** (GST Returns) | menu or Ctrl K |  |
| `G3B1-1` | Box | 3.1 Outward and Reverse Charge Inward Supplies | only sometimes | gstr3b.tsx:33 |
| `G3B1-2` | Box | 3.2 Inter-State Supplies to Unregistered and Composition | only sometimes | gstr3b.tsx:36 |
| `G3B1-3` | Box | 5 Exempt, Nil and Non-GST Inward Supplies | only sometimes | gstr3b.tsx:38 |
| `G3B1-4` | Box | 4 Eligible ITC | only sometimes | gstr3b.tsx:42 |
| `G3B1-5` | Box | 6.1 Payment of Tax | only sometimes | gstr3b.tsx:47 |
| `G2B1` | Screen | **GSTR-2B Match** (GST Returns) | menu or Ctrl K |  |
| `G2B1-T1` | Tab | All |  | gstr2b.tsx:38 |
| `G2B1-T2` | Tab | Matched |  | gstr2b.tsx:38 |
| `G2B1-T3` | Tab | Mismatch |  | gstr2b.tsx:38 |
| `G2B1-T4` | Tab | In 2B Only |  | gstr2b.tsx:38 |
| `G2B1-T5` | Tab | In Books Only |  | gstr2b.tsx:38 |
| `G2B1-1` | Box | … | only sometimes | gstr2b.tsx:34 |
| `IM01` | Screen | **IMS Actions** (GST Returns) | menu or Ctrl K |  |
| `IM01-T1` | Tab | All (…) |  | ims.tsx:40 |
| `IM01-T2` | Tab | No action (…) |  | ims.tsx:40 |
| `IM01-T3` | Tab | Accepted (…) |  | ims.tsx:40 |
| `IM01-T4` | Tab | Pending (…) |  | ims.tsx:40 |
| `IM01-T5` | Tab | Rejected (…) |  | ims.tsx:40 |
| `ITC1` | Screen | **ITC Register** (GST Returns) | menu or Ctrl K |  |
| `ITC1-T1` | Tab | All (…) |  | itc.tsx:26 |
| `ITC1-T2` | Tab | Not in 2B (…) |  | itc.tsx:26 |
| `ITC1-T3` | Tab | Unpaid over 180 days (…) |  | itc.tsx:26 |
| `ITC1-T4` | Tab | Blocked (…) |  | itc.tsx:26 |
| `ITC1-1` | Box | Credit by Type | only sometimes | itc.tsx:23 |
| `G901` | Screen | **GSTR-9 Annual** (GST Returns) | menu or Ctrl K |  |
| `G901-1` | Box | ‹title› | always | gstr9.tsx:9 |
| `G901-2` | Box | Table 9: Tax Paid | only sometimes | gstr9.tsx:40 |
| `G901-3` | Box | ‹t› (one box for each: .1, .2 ...) | only sometimes | gstr9.tsx:43 |
| `IT04` | Screen | **ITC-04 Job Work** (GST Returns) | menu or Ctrl K |  |
| `IT04-1` | Form or pop-up | Delivery Challan to Job Worker / Goods Received for Job Work | when opened | jobwork.tsx:66 |
| `IT04-2` | Form or pop-up | Receive from Job Worker / Return to Principal· ‹number› | when opened | jobwork.tsx:82 |
| `IT04-3` | Form or pop-up | Challans / Goods Held | when opened | jobwork.tsx:99 |
| `IT04-4` | Box | Table 4: Sent to Job Workers | only sometimes | jobwork.tsx:114 |
| `IT04-5` | Box | Table 5A: Received Back | only sometimes | jobwork.tsx:117 |
| `IT04-6` | Box | Overdue: Treat as Supply | only sometimes | jobwork.tsx:120 |
| `QR01` | Screen | **QRMP (Quarterly)** (GST Returns) | menu or Ctrl K |  |
| `QR01-1` | Form or pop-up | Months 1 and 2 | when opened | qrmp.tsx:37 |
| `QR01-2` | Form or pop-up | Quarter: GSTR-1 and GSTR-3B | when opened | qrmp.tsx:53 |
| `CMP1` | Screen | **CMP-08 (Composition)** (GST Returns) | menu or Ctrl K |  |
| `CMP1-1` | Box | Table 3: Summary of Self-assessed Liability | only sometimes | cmp08.tsx:37 |
| `GQ01` | Screen | **GST Checks** (GST Returns) | menu or Ctrl K |  |
| `GQ01-T1` | Tab | All (…) |  | gstchecks.tsx:24 |
| `GQ01-T2` | Tab | Fix before filing (…) |  | gstchecks.tsx:24 |
| `GQ01-T3` | Tab | Review (…) |  | gstchecks.tsx:24 |
| `GQ01-T4` | Tab | Masters |  | gstchecks.tsx:24 |
| `GQ01-T5` | Tab | Entries |  | gstchecks.tsx:24 |
| `GQ01-T6` | Tab | Notices |  | gstchecks.tsx:24 |
| `GQ01-1` | Box | ‹title› (one box for each: .1, .2 ...) | only sometimes | gstchecks.tsx:29 |
| `PF01` | Screen | **Pre-filing Audit** (GST Returns) | menu or Ctrl K |  |
| `PF01-T1` | Tab | GSTR-1 |  | prefiling.tsx:28 |
| `PF01-T2` | Tab | GSTR-3B |  | prefiling.tsx:28 |
| `EI01` | Screen | **e-Invoice** (GST Documents) | menu or Ctrl K |  |
| `EI01-T1` | Tab | Pending (…) |  | einvoice.tsx:32 |
| `EI01-T2` | Tab | 30-day alert (…) |  | einvoice.tsx:32 |
| `EI01-T3` | Tab | Generated (…) |  | einvoice.tsx:32 |
| `EI01-T4` | Tab | All (…) |  | einvoice.tsx:32 |
| `EI01-1` | Form or pop-up | ‹number›· … | when opened | einvoice.tsx:40 |
| `EW01` | Screen | **e-Way Bill** (GST Documents) | menu or Ctrl K |  |
| `EW01-T1` | Tab | To generate (…) |  | ewaybill.tsx:35 |
| `EW01-T2` | Tab | Open (…) |  | ewaybill.tsx:35 |
| `EW01-T3` | Tab | All (…) |  | ewaybill.tsx:35 |
| `EW01-1` | Form or pop-up | ‹number›· ‹party› | when opened | ewaybill.tsx:40 |
| `MSM1` | Screen | **MSME Payments** (Tax Compliance) | menu or Ctrl K |  |
| `MSM1-1` | Form or pop-up | Open Bills | when opened | msme.tsx:44 |
| `MSM1-2` | Form or pop-up | Supplier Checks | when opened | msme.tsx:48 |
| `MSM1-3` | Form or pop-up | Checked on Udyam: ‹name› | when opened | msme.tsx:52 |
| `MSM2` | Screen | **MSME Tax Disallowance** (Tax Compliance) | menu or Ctrl K |  |
| `MSM2-4` | Box | Bills of … to … | only sometimes | msme.tsx:67 |
| `MSM3` | Screen | **MSME Form I** (Tax Compliance) | menu or Ctrl K |  |
| `MSM3-5` | Form or pop-up | ‹half›· due with MCA by … | when opened | msme.tsx:71 |
| `CAL1` | Screen | **Compliance Calendar** (Tax Compliance) | menu or Ctrl K |  |
| `CAL1-T1` | Tab | All |  | compliance.tsx:31 |
| `CAL1-T2` | Tab | GST |  | compliance.tsx:31 |
| `CAL1-T3` | Tab | TDS and TCS |  | compliance.tsx:31 |
| `CAL1-T4` | Tab | Income Tax |  | compliance.tsx:31 |
| `CAL1-T5` | Tab | Notices |  | compliance.tsx:31 |
| `CAL1-1` | Form or pop-up | ‹name› | when opened | vms.tsx:145 |
| `CAL1-2` | Form or pop-up | GSTIN Status | when opened | vms.tsx:151 |
| `CAL1-3` | Form or pop-up | Documents | when opened | vms.tsx:153 |
| `CAL1-4` | Form or pop-up | Categories | when opened | vms.tsx:160 |
| `CAL1-5` | Form or pop-up | Re-KYC Review | when opened | vms.tsx:162 |
| `RD01` | Screen | **Compliance Radar** (Tax Compliance) | menu or Ctrl K |  |
| `NT01` | Screen | **GST Notices** (Tax Compliance) | menu or Ctrl K |  |
| `NT01-T1` | Tab | Open (…) |  | notices.tsx:42 |
| `NT01-T2` | Tab | Due soon or overdue (…) |  | notices.tsx:42 |
| `NT01-T3` | Tab | Closed (…) |  | notices.tsx:42 |
| `NT01-T4` | Tab | All |  | notices.tsx:42 |
| `NT01-1` | Form or pop-up | Log a Notice | when opened | notices.tsx:50 |
| `NT01-2` | Form or pop-up | ‹form› ‹ref no› | when opened | notices.tsx:70 |
| `NTA1` | Screen | **Notice Assistant** (Tax Compliance) | menu or Ctrl K |  |
| `NTA1-1` | Box | Open Notices | always | noticeai.tsx:46 |
| `NTA1-2` | Form or pop-up | Read From the Notice | when opened | noticeai.tsx:53 |
| `NTA1-3` | Box | How It Works | only sometimes | noticeai.tsx:71 |
| `NTA1-4` | Form or pop-up | ‹form› ‹ref no› | when opened | noticeai.tsx:77 |
| `TD01` | Screen | **TDS and TCS** (TDS and TCS) | menu or Ctrl K |  |
| `TD01-T1` | Tab | Register |  | tds.tsx:39 |
| `TD01-T2` | Tab | Deposits |  | tds.tsx:39 |
| `TD01-T3` | Tab | Quarterly Statement |  | tds.tsx:39 |
| `TD01-T4` | Tab | Party Limits |  | tds.tsx:39 |
| `TD01-T5` | Tab | Lower Deduction Certificates |  | tds.tsx:39 |
| `TD01-1` | Form or pop-up | Add Certificate | when opened | tds.tsx:100 |

## Compliance

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `LID1` | Screen | **Licence Dashboard** (Licences and Renewals) | menu or Ctrl K |  |
| `LID1-1` | Box | Needs Attention | always | licences.tsx:56 |
| `LID1-2` | Box | Returns and Conditions Due (60 Days) | always | licences.tsx:61 |
| `LID1-3` | Box | Compliance Score by Site | always | licences.tsx:64 |
| `LID1-4` | Box | By Kind and Authority | always | licences.tsx:68 |
| `LIR1` | Screen | **Licence Register** (Licences and Renewals) | menu or Ctrl K |  |
| `LIR1-T1` | Tab | Details |  | licences.tsx:136 |
| `LIR1-T2` | Tab | Files (…) |  | licences.tsx:136 |
| `LIR1-T3` | Tab | Returns (…) |  | licences.tsx:136 |
| `LIR1-T4` | Tab | Renewals and History |  | licences.tsx:136 |
| `LIR1-1` | Box | Licences | always | licences.tsx:107 |
| `LIR1-2` | Form or pop-up | ‹title› / New Licence | when opened | licences.tsx:112 |
| `LIR1-3` | Form or pop-up | ‹title› | when opened | licences.tsx:135 |
| `LIR1-4` | Form or pop-up | Import from Excel | when opened | licences.tsx:100 |
| `LRN1` | Screen | **Renewals** (Licences and Renewals) | menu or Ctrl K |  |
| `LRN1-1` | Box | Due to Renew, Not Started | only sometimes | licences.tsx:186 |
| `LRN1-2` | Box | Renewals | always | licences.tsx:189 |
| `LRN1-3` | Form or pop-up | ‹number›· ‹title› | when opened | licences.tsx:193 |
| `LIO1` | Screen | **Conditions and Returns** (Licences and Renewals) | menu or Ctrl K |  |
| `LIO1-1` | Box | Due Dates | always | licences.tsx:237 |
| `LIO1-2` | Form or pop-up | New Return or Condition | when opened | licences.tsx:230 |
| `LIS1` | Screen | **Inspections and Notices** (Licences and Renewals) | menu or Ctrl K |  |
| `LIS1-1` | Box | Inspections and Notices | always | licences.tsx:264 |
| `LIS1-2` | Form or pop-up | …· … / New Inspection or Notice | when opened | licences.tsx:269 |
| `LIF1` | Screen | **Licence Fees** (Licences and Renewals) | menu or Ctrl K |  |
| `LIF1-1` | Box | Fees and Penalties Paid | always | licences.tsx:297 |
| `LIF1-2` | Box | Prepaid Fees to Spread | always | licences.tsx:302 |
| `LIT1` | Screen | **Licence Settings** (Licences and Renewals) | menu or Ctrl K |  |
| `LIT1-1` | Form or pop-up | Reminders and Books | when opened | licences.tsx:321 |
| `LIT1-2` | Box | Kinds of Licence | always | licences.tsx:339 |
| `LIT1-3` | Form or pop-up | New Kind of Licence | when opened | licences.tsx:327 |
| `LIT1-4` | Box | Reminders Sent | always | licences.tsx:344 |
| `LBD1` | Screen | **Labour Dashboard** (Labour Laws) | menu or Ctrl K |  |
| `LBD1-1` | Box | Issues to Fix | always | labour.tsx:68 |
| `LBD1-2` | Box | Overdue and Due Soon | always | labour.tsx:69 |
| `LBD1-3` | Box | Laws and Duties That Apply | always | labour.tsx:70 |
| `LBK1` | Screen | **Labour Code Checks** (Labour Laws) | menu or Ctrl K |  |
| `LBK1-1` | Box | Checks | always | labour.tsx:82 |
| `LBE1` | Screen | **Establishments and Settings** (Labour Laws) | menu or Ctrl K |  |
| `LBE1-1` | Box | Establishments | always | labour.tsx:102 |
| `LBE1-2` | Box | What Applies (Company) | only sometimes | labour.tsx:105 |
| `LBE1-3` | Form or pop-up | Change Establishment / New Establishment | when opened | labour.tsx:108 |
| `LBE1-4` | Form or pop-up | Labour Settings | when opened | labour.tsx:116 |
| `LBP1` | Screen | **Employee Labour Details** (Labour Laws) | menu or Ctrl K |  |
| `LBP1-1` | Box | Employees | always | labour.tsx:136 |
| `LBP1-2` | Form or pop-up | ‹name› | when opened | labour.tsx:139 |
| `LBW1` | Screen | **Minimum Wages** (Labour Laws) | menu or Ctrl K |  |
| `LBW1-1` | Box | Pay Check for … | always | labour.tsx:160 |
| `LBW1-2` | Box | Rates | always | labour.tsx:162 |
| `LBW1-3` | Form or pop-up | Change Rate / New Rate | when opened | labour.tsx:164 |
| `LBW1-4` | Form or pop-up | Import Rates | when opened | labour.tsx:169 |
| `LBC1` | Screen | **Contract Labour** (Labour Laws) | menu or Ctrl K |  |
| `LBC1-1` | Box | Contractors | always | labour.tsx:188 |
| `LBC1-2` | Box | ‹name›: Issues and Months | only sometimes | labour.tsx:192 |
| `LBC1-3` | Box | Contract Workers | only sometimes | labour.tsx:197 |
| `LBC1-4` | Form or pop-up | Change Contractor / New Contractor | when opened | labour.tsx:200 |
| `LBC1-5` | Form or pop-up | Change Worker / Add Worker | when opened | labour.tsx:205 |
| `LBC1-6` | Form or pop-up | …: Wages and Challans | when opened | labour.tsx:210 |
| `LBR1` | Screen | **Registers** (Labour Registers) | menu or Ctrl K |  |
| `LBR1-1` | Box | ‹title› / Register | always | labour.tsx:231 |
| `LBF1` | Screen | **Labour Returns and Dues** (Labour Registers) | menu or Ctrl K |  |
| `LBF1-1` | Box | Dues … to … | always | labour.tsx:245 |
| `LBF1-2` | Form or pop-up | ‹title› | when opened | labour.tsx:248 |
| `LBB1` | Screen | **Bonus** (Labour Registers) | menu or Ctrl K |  |
| `LBB1-1` | Box | Employees | always | labour.tsx:270 |
| `LBG1` | Screen | **Gratuity** (Labour Registers) | menu or Ctrl K |  |
| `LBG1-1` | Box | Employees | always | labour.tsx:282 |
| `LBG1-2` | Box | Paid on Leaving | always | labour.tsx:284 |
| `LBM1` | Screen | **Maternity Benefit** (Labour Registers) | menu or Ctrl K |  |
| `LBM1-1` | Box | Cases | always | labour.tsx:299 |
| `LBM1-2` | Form or pop-up | ‹name› / New Case | when opened | labour.tsx:302 |
| `LBA1` | Screen | **Accidents and Inspections** (Labour Registers) | menu or Ctrl K |  |
| `LBA1-1` | Box | Inspections and Notices | always | labour.tsx:325 |
| `LBA1-2` | Box | Accidents | always | labour.tsx:328 |
| `LBA1-3` | Form or pop-up | Change Accident / New Accident | when opened | labour.tsx:331 |
| `LBA1-4` | Form or pop-up | Change Inspection / New Inspection or Notice | when opened | labour.tsx:337 |

## Finance

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `TL01` | Screen | **Loans and Limits** (Treasury) | menu or Ctrl K |  |
| `TL01-1` | Box | Due in the Next 30 Days | only sometimes | treasury.tsx:29 |
| `TL01-2` | Box | Covenants from the Sanction Letters | only sometimes | treasury.tsx:54 |
| `TL01-3` | Form or pop-up | ‹lender› / New Borrowing | when opened | treasury.tsx:56 |
| `TL01-4` | Form or pop-up | ‹lender› | when opened | treasury.tsx:75 |
| `DP01` | Screen | **Drawing Power** (Treasury) | menu or Ctrl K |  |
| `DP01-1` | Box | Stock and Book Debts Statement, … | only sometimes | treasury.tsx:111 |
| `DP01-2` | Box | Statements | always | treasury.tsx:113 |
| `LG01` | Screen | **LCs and Guarantees** (Treasury) | menu or Ctrl K |  |
| `LG01-1` | Form or pop-up | New LC or Guarantee | when opened | treasury.tsx:137 |
| `LG01-2` | Form or pop-up | LC / Guarantee ‹number› | when opened | treasury.tsx:148 |
| `FD01` | Screen | **FDs and Investments** (Treasury) | menu or Ctrl K |  |
| `FD01-1` | Form or pop-up | New Investment | when opened | treasury.tsx:177 |
| `FD01-2` | Form or pop-up | ‹name› | when opened | treasury.tsx:189 |
| `LSD1` | Screen | **Loans and Subsidies Dashboard** (Loans and Subsidies) | menu or Ctrl K |  |
| `LSD1-1` | Box | Conditions Coming Up | always | loansubsidy.tsx:42 |
| `LSD1-2` | Box | By Kind | always | loansubsidy.tsx:44 |
| `LSD1-3` | Box | Lock-ins Ending | always | loansubsidy.tsx:47 |
| `LSD1-4` | Box | Credit Guarantees | always | loansubsidy.tsx:49 |
| `LSD1-5` | Box | Waiting Long | always | loansubsidy.tsx:51 |
| `LSC1` | Screen | **Subsidy and Incentive Claims** (Loans and Subsidies) | menu or Ctrl K |  |
| `LSC1-1` | Box | Claims | always | loansubsidy.tsx:70 |
| `LSC1-2` | Form or pop-up | ‹number› / New Claim | when opened | loansubsidy.tsx:74 |
| `LSC1-3` | Form or pop-up | ‹number› | when opened | loansubsidy.tsx:88 |
| `LSK1` | Screen | **Subsidy Conditions** (Loans and Subsidies) | menu or Ctrl K |  |
| `LSK1-1` | Box | Conditions | always | loansubsidy.tsx:127 |
| `LSK1-2` | Form or pop-up | Add a Condition | when opened | loansubsidy.tsx:132 |
| `LSG1` | Screen | **Credit Guarantees** (Loans and Subsidies) | menu or Ctrl K |  |
| `LSG1-1` | Box | Guarantees | always | loansubsidy.tsx:149 |
| `LSG1-2` | Form or pop-up | Add a Guarantee | when opened | loansubsidy.tsx:153 |
| `LSG1-3` | Form or pop-up | ‹scheme name› | when opened | loansubsidy.tsx:160 |
| `LSA1` | Screen | **Loan Applications** (Loans and Subsidies) | menu or Ctrl K |  |
| `LSA1-1` | Box | Applications | always | loansubsidy.tsx:182 |
| `LSA1-2` | Form or pop-up | New Application | when opened | loansubsidy.tsx:186 |
| `LSA1-3` | Form or pop-up | ‹number› | when opened | loansubsidy.tsx:192 |
| `LSA1-4` | Form or pop-up | Documents | when opened | loansubsidy.tsx:195 |
| `TRD1` | Screen | **TReDS Dashboard** (TReDS) | menu or Ctrl K |  |
| `TRD1-1` | Box | Invoices Worth Discounting | always | treds.tsx:41 |
| `TRD1-2` | Box | Dues to the Platforms | always | treds.tsx:46 |
| `TRD1-3` | Box | Supplier Units Waiting | always | treds.tsx:48 |
| `TRP1` | Screen | **TReDS Platforms and Parties** (TReDS) | menu or Ctrl K |  |
| `TRP1-1` | Box | Registrations | always | treds.tsx:66 |
| `TRP1-2` | Box | Parties on TReDS | always | treds.tsx:70 |
| `TRP1-3` | Form or pop-up | ‹name› / Add a Registration | when opened | treds.tsx:75 |
| `TRP1-4` | Form or pop-up | Add a Party | when opened | treds.tsx:84 |
| `TRP1-5` | Form or pop-up | TReDS Ledgers | when opened | treds.tsx:91 |
| `TRS1` | Screen | **Invoices on TReDS** (TReDS) | menu or Ctrl K |  |
| `TRS1-1` | Box | Units | always | treds.tsx:119 |
| `TRS1-2` | Form or pop-up | New Unit / Record a Supplier Unit | when opened | treds.tsx:125 |
| `TRS1-3` | Form or pop-up | ‹number› | when opened | treds.tsx:135 |
| `TRS1-4` | Box | Bids | only sometimes | treds.tsx:141 |
| `TRB1` | Screen | **Supplier Units to Pay** (TReDS) | menu or Ctrl K |  |
| `TRB1-1` | Box | Units | always | treds.tsx:119 |
| `TRB1-2` | Form or pop-up | New Unit / Record a Supplier Unit | when opened | treds.tsx:125 |
| `TRB1-3` | Form or pop-up | ‹number› | when opened | treds.tsx:135 |
| `TRB1-4` | Box | Bids | only sometimes | treds.tsx:141 |
| `STC1` | Screen | **Standard Costing** (Costing and MIS) | menu or Ctrl K |  |
| `STC1-1` | Box | Production Against Standard | always | costing.tsx:46 |
| `STC1-2` | Box | Standard Costs | always | costing.tsx:51 |
| `STC1-3` | Form or pop-up | Standard Cost | when opened | costing.tsx:56 |
| `STC1-4` | Form or pop-up | Materials for One Unit | when opened | costing.tsx:61 |
| `STC1-5` | Form or pop-up | ‹number› | when opened | costing.tsx:68 |
| `PPF1` | Screen | **Plant and Product Profit** (Costing and MIS) | menu or Ctrl K |  |
| `MIS1` | Screen | **Board MIS Pack** (Costing and MIS) | menu or Ctrl K |  |
| `MIS1-1` | Form or pop-up | Management Information: … | when opened | costing.tsx:120 |
| `MIS1-2` | Form or pop-up | Management Commentary | when opened | costing.tsx:143 |
| `MIS1-3` | Box | Saved Packs | only sometimes | costing.tsx:147 |
| `CPX1` | Screen | **Capex Projects** (Capex) | menu or Ctrl K |  |
| `CPX1-1` | Form or pop-up | ‹number›· ‹name› | when opened | capex.tsx:31 |
| `CPX1-2` | Form or pop-up | Spend | when opened | capex.tsx:34 |
| `CPX1-3` | Box | Capitalised | only sometimes | capex.tsx:37 |
| `CPX1-4` | Form or pop-up | Capitalise | when opened | capex.tsx:38 |
| `CPX1-5` | Form or pop-up | Edit … / New Project | when opened | capex.tsx:55 |
| `CPX1-6` | Form or pop-up | Budget by Head | when opened | capex.tsx:62 |
| `RCM1` | Screen | **Risks and Controls** (Internal Audit) | menu or Ctrl K |  |
| `RCM1-1` | Form or pop-up | ‹code›· ‹process› | when opened | internalaudit.tsx:49 |
| `RCM1-2` | Form or pop-up | Record a Test | when opened | internalaudit.tsx:51 |
| `RCM1-3` | Form or pop-up | Edit … / New Control | when opened | internalaudit.tsx:61 |
| `CRO1` | Screen | **CARO 2020 Checklist** (Internal Audit) | menu or Ctrl K |  |
| `CRO1-1` | Form or pop-up | ‹clause›· ‹subject› | when opened | internalaudit.tsx:96 |
| `SOD1` | Screen | **Duties Check** (Internal Audit) | menu or Ctrl K |  |
| `SOD1-1` | Box | Users and Their Powers | always | internalaudit.tsx:115 |
| `SOD1-2` | Box | What Happened in the Period | always | internalaudit.tsx:119 |
| `AUQ1` | Screen | **Audit Queries** (Internal Audit) | menu or Ctrl K |  |
| `AUQ1-1` | Form or pop-up | New Query | when opened | internalaudit.tsx:141 |
| `AUQ1-2` | Form or pop-up | ‹number›· ‹area› | when opened | internalaudit.tsx:151 |
| `AUQ1-3` | Box | Answer | only sometimes | internalaudit.tsx:153 |
| `MTG1` | Screen | **Meetings and Minutes** (Secretarial) | menu or Ctrl K |  |
| `MTG1-1` | Box | Directors and Key Managerial Personnel | always | secretarial.tsx:84 |
| `MTG1-2` | Box | Checks for FY | always | secretarial.tsx:88 |
| `MTG1-3` | Form or pop-up | ‹number›· … | when opened | secretarial.tsx:90 |
| `MTG1-4` | Form or pop-up | Attendance | when opened | secretarial.tsx:94 |
| `MTG1-5` | Form or pop-up | Minutes | when opened | secretarial.tsx:100 |
| `MTG1-6` | Form or pop-up | New Meeting | when opened | secretarial.tsx:112 |
| `MTG1-7` | Form or pop-up | Agenda | when opened | secretarial.tsx:121 |
| `MTG1-8` | Form or pop-up | ‹name› / New Director | when opened | secretarial.tsx:129 |
| `REG1` | Screen | **Statutory Registers** (Secretarial) | menu or Ctrl K |  |
| `REG1-1` | Box | … | always | secretarial.tsx:166 |
| `REG1-2` | Form or pop-up | ‹party› / New Entry | when opened | secretarial.tsx:171 |
| `MCA1` | Screen | **MCA Filings** (Secretarial) | menu or Ctrl K |  |
| `MCA1-1` | Form or pop-up | ‹form›· ‹what› | when opened | secretarial.tsx:200 |
| `DOC1` | Screen | **Document Vault** (Documents) | menu or Ctrl K |  |
| `DOC1-1` | Form or pop-up | ‹number›· ‹title› | when opened | documents.tsx:58 |
| `DOC1-2` | Box | Approvals | only sometimes | documents.tsx:63 |
| `DOC1-3` | Form or pop-up | Edit … / New Document | when opened | documents.tsx:85 |
| `DOC1-4` | Form or pop-up | ‹number›· ‹title› | when opened | documents.tsx:119 |
| `DOC2` | Screen | **Document Approvals** (Documents) | menu or Ctrl K |  |
| `DOC2-4` | Form or pop-up | ‹number›· ‹title› | when opened | documents.tsx:119 |

## Sales

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `QT01` | Screen | **Quotation** (Documents) | menu or Ctrl K |  |
| `QT01-1` | Box | Customer / Supplier and Details | always | orders.tsx:158 |
| `QT01-2` | Box | Items | always | orders.tsx:170 |
| `QT01-3` | Form or pop-up | Reason | when opened | orders.tsx:193 |
| `QT01-4` | Form or pop-up | Terms and Narration | when opened | orders.tsx:194 |
| `QT01-5` | Box | Totals | always | orders.tsx:198 |
| `QT01-6` | Box | Pending for this party | always | orders.tsx:103 |
| `QT01-7` | Box | ‹title›s | always | orders.tsx:200 |
| `SO01` | Screen | **Sales Order** (Documents) | menu or Ctrl K |  |
| `SO01-1` | Box | Customer / Supplier and Details | always | orders.tsx:158 |
| `SO01-2` | Box | Items | always | orders.tsx:170 |
| `SO01-3` | Form or pop-up | Reason | when opened | orders.tsx:193 |
| `SO01-4` | Form or pop-up | Terms and Narration | when opened | orders.tsx:194 |
| `SO01-5` | Box | Totals | always | orders.tsx:198 |
| `SO01-6` | Box | Pending for this party | always | orders.tsx:103 |
| `SO01-7` | Box | ‹title›s | always | orders.tsx:200 |
| `DC01` | Screen | **Delivery Challan** (Documents) | menu or Ctrl K |  |
| `DC01-1` | Box | Customer / Supplier and Details | always | orders.tsx:158 |
| `DC01-2` | Box | Items | always | orders.tsx:170 |
| `DC01-3` | Form or pop-up | Reason | when opened | orders.tsx:193 |
| `DC01-4` | Form or pop-up | Terms and Narration | when opened | orders.tsx:194 |
| `DC01-5` | Box | Totals | always | orders.tsx:198 |
| `DC01-6` | Box | Pending for this party | always | orders.tsx:103 |
| `DC01-7` | Box | ‹title›s | always | orders.tsx:200 |
| `SI01` | Screen | **Sales Invoice** (Documents) | menu or Ctrl K |  |
| `SI01-1` | Box | Customer / Supplier and Details | always | invoice.tsx:91 |
| `SI01-2` | Box | Items | always | invoice.tsx:111 |
| `SI01-3` | Box | Narration | always | invoice.tsx:147 |
| `SI01-4` | Box | Totals | always | invoice.tsx:150 |
| `SI01-5` | Box | Recent ‹title›s | always | invoice.tsx:157 |
| `SI01-6` | Box | Pending for this party | always | orders.tsx:103 |
| `AIV1` | Screen | **Invoice by Typing or Voice** (Documents) | menu or Ctrl K |  |
| `AIV1-1` | Box | AI is not available yet | always | ai.tsx:36 |
| `AIV1-2` | Box | Drafts | always | ai.tsx:44 |
| `AIV1-3` | Box | Bill … from … / Invoice draft / Page: … | always | ai.tsx:74 |
| `AIV1-4` | Box | Read a bill | always | ai.tsx:119 |
| `AIV1-5` | Box | Trusted suppliers | always | ai.tsx:121 |
| `AIV1-6` | Box | What was sold? | always | ai.tsx:135 |
| `RI01` | Screen | **Recurring Invoices** (Documents) | menu or Ctrl K |  |
| `RI01-1` | Box | New Schedule | always | recurring.tsx:39 |
| `RI01-2` | Box | Schedules | always | recurring.tsx:59 |
| `SR01` | Screen | **Sales Return** (Documents) | menu or Ctrl K |  |
| `SR01-1` | Form or pop-up | ‹number›· ‹dealer› | when opened | dealerplus.tsx:154 |
| `SR01-2` | Form or pop-up | Note a Dealer Return | when opened | dealerplus.tsx:163 |
| `RIN1` | Screen | **Rejection In** (Documents) | menu or Ctrl K |  |
| `RIN1-1` | Box | Customer / Supplier and Details | always | orders.tsx:158 |
| `RIN1-2` | Box | Items | always | orders.tsx:170 |
| `RIN1-3` | Form or pop-up | Reason | when opened | orders.tsx:193 |
| `RIN1-4` | Form or pop-up | Terms and Narration | when opened | orders.tsx:194 |
| `RIN1-5` | Box | Totals | always | orders.tsx:198 |
| `RIN1-6` | Box | Pending for this party | always | orders.tsx:103 |
| `RIN1-7` | Box | ‹title›s | always | orders.tsx:200 |
| `IP01` | Screen | **Invoice Print** (Documents) | menu or Ctrl K |  |
| `IP01-1` | Box | Email Invoice ‹number› | always | invoice.tsx:205 |
| `OV01` | Screen | **Order / Challan View** (Documents) | menu or Ctrl K |  |
| `OV01-1` | Box | Made from this document | only sometimes | orders.tsx:244 |
| `CU01` | Screen | **Customers** (Masters) | menu or Ctrl K |  |
| `CU01-1` | Form or pop-up | Edit ledger / New ledger | when opened | ledgers.tsx:68 |
| `CU01-3` | Box | Delivery Addresses (Ship to) | always | flow.tsx:58 |
| `PT01` | Screen | **Invoice Templates** (Masters) | menu or Ctrl K |  |
| `PT01-1` | Form or pop-up | New Template | when opened | printtemplates.tsx:63 |
| `PT01-2` | Form or pop-up | Show on the Invoice | when opened | printtemplates.tsx:77 |
| `PT01-3` | Form or pop-up | Pictures | when opened | printtemplates.tsx:79 |
| `PT01-4` | Form or pop-up | Customers Using This Template | when opened | printtemplates.tsx:84 |
| `PT01-5` | Form or pop-up | Preview· … /· sample invoice | when opened | printtemplates.tsx:91 |
| `PRT1` | Screen | **Customer Links** (Masters) | menu or Ctrl K |  |
| `PRT1-1` | Form or pop-up | New Link | when opened | portal.tsx:74 |
| `PRT2` | Screen | **Payments Reported** (Masters) | menu or Ctrl K |  |
| `SM01` | Screen | **Salesmen and Beats** (Masters) | menu or Ctrl K |  |
| `SM01-T1` | Tab | Salesmen |  | salesmen.tsx:39 |
| `SM01-T2` | Tab | Beats |  | salesmen.tsx:39 |
| `SM01-T3` | Tab | Day Plan |  | salesmen.tsx:39 |
| `SM01-T4` | Tab | Commission |  | salesmen.tsx:39 |
| `SM01-1` | Form or pop-up | ‹name› / New salesman | when opened | salesmen.tsx:46 |
| `SM01-2` | Form or pop-up | ‹name› / New beat | when opened | salesmen.tsx:60 |
| `SM01-3` | Box | ‹name› (one box for each: .1, .2 ...) | only sometimes | salesmen.tsx:69 |
| `PL02` | Screen | **Price Lists** (Masters) | menu or Ctrl K |  |
| `PL02-1` | Box | No price list yet | always | prices.tsx:53 |
| `PL02-2` | Box | Lists | always | prices.tsx:69 |
| `PL02-3` | Form or pop-up | Suppliers / Customers on ‹name› | when opened | prices.tsx:75 |
| `SC01` | Screen | **Schemes** (Masters) | menu or Ctrl K |  |
| `SC01-1` | Box | Schemes | always | prices.tsx:101 |
| `SC01-2` | Box | New Scheme | always | prices.tsx:108 |
| `SC01-3` | Box | Claims | always | dealers.tsx:171 |
| `SC01-4` | Box | Progress | always | dealers.tsx:175 |
| `SC01-5` | Box | Schemes | only sometimes | dealers.tsx:180 |
| `SC01-6` | Form or pop-up | ‹number›· ‹dealer› | when opened | dealers.tsx:183 |
| `SC01-7` | Form or pop-up | New Scheme | when opened | dealers.tsx:193 |
| `CPI1` | Screen | **Portal Inbox** (Customer Portal) | menu or Ctrl K |  |
| `CPI1-1` | Box | Waiting for You | always | cportal.tsx:38 |
| `CPU1` | Screen | **Portal Sign-ins** (Customer Portal) | menu or Ctrl K |  |
| `CPU1-2` | Box | Invite a Customer | always | cportal.tsx:48 |
| `CPO1` | Screen | **Online Payments** (Customer Portal) | menu or Ctrl K |  |
| `CPQ1` | Screen | **Quote Answers and Reorders** (Customer Portal) | menu or Ctrl K |  |
| `CPQ1-3` | Box | Answers on Quotations | always | cportal.tsx:76 |
| `CPQ1-4` | Box | Requests to Order Again | always | cportal.tsx:82 |
| `CPD1` | Screen | **Disputes** (Customer Portal) | menu or Ctrl K |  |
| `CPD1-5` | Form or pop-up | ‹number›· ‹customer›· ‹bill name› | when opened | cportal.tsx:97 |
| `CPF1` | Screen | **Form 16A from Customers** (Customer Portal) | menu or Ctrl K |  |
| `CPB1` | Screen | **Balance Confirmations** (Customer Portal) | menu or Ctrl K |  |
| `CPB1-6` | Box | Ask Customers to Confirm | always | cportal.tsx:120 |
| `CPW1` | Screen | **Shared Documents** (Customer Portal) | menu or Ctrl K |  |
| `CPW1-7` | Box | Share a Document | always | cportal.tsx:132 |
| `CPL1` | Screen | **Portal Activity** (Customer Portal) | menu or Ctrl K |  |
| `CPG1` | Screen | **Portal Settings** (Customer Portal) | menu or Ctrl K |  |
| `CPG1-8` | Box | What Customers See | always | cportal.tsx:157 |
| `CPG1-9` | Box | Payment Gateway | always | cportal.tsx:159 |
| `POS1` | Screen | **Counter Billing** (POS) | menu or Ctrl K |  |
| `POS1-1` | Box | Open a Shift on ‹name› | always | pos.tsx:53 |
| `POS2` | Screen | **Shifts and Day-end** (POS) | menu or Ctrl K |  |
| `POS2-1` | Box | Open a Shift on ‹name› | always | pos.tsx:53 |
| `POS2-2` | Form or pop-up | Shift Report (X) / Day-end Report (Z)· ‹number›· ‹counter› | when opened | pos.tsx:141 |
| `POS2-3` | Form or pop-up | Money In or Out of the Drawer | when opened | pos.tsx:150 |
| `POS2-4` | Form or pop-up | Close the Shift: Count the Drawer | when opened | pos.tsx:156 |
| `POS2-5` | Box | Shifts | always | pos.tsx:164 |
| `LE01` | Screen | **Leads** (CRM) | menu or Ctrl K |  |
| `LE01-T1` | Tab | All |  | leads.tsx:38 |
| `LE01-T2` | Tab | New |  | leads.tsx:38 |
| `LE01-T3` | Tab | Contacted |  | leads.tsx:38 |
| `LE01-T4` | Tab | Qualified |  | leads.tsx:38 |
| `LE01-T5` | Tab | Quoted |  | leads.tsx:38 |
| `LE01-T6` | Tab | Won |  | leads.tsx:38 |
| `LE01-T7` | Tab | Lost |  | leads.tsx:38 |
| `LE01-1` | Form or pop-up | Change lead / New lead | when opened | leads.tsx:47 |
| `LE01-2` | Form or pop-up | … | when opened | leads.tsx:60 |
| `LE01-3` | Form or pop-up | Quotation lines | when opened | leads.tsx:73 |
| `PP01` | Screen | **Sales Pipeline** (CRM) | menu or Ctrl K |  |
| `PP01-1` | Box | By stage | only sometimes | pipeline.tsx:21 |
| `PP01-2` | Box | Follow-ups due | only sometimes | pipeline.tsx:24 |
| `PP01-3` | Box | Sources | only sometimes | pipeline.tsx:28 |
| `PP01-4` | Box | Why deals were lost | only sometimes | pipeline.tsx:30 |
| `ACC1` | Screen | **Customer 360** (CRM) | menu or Ctrl K |  |
| `ACC1-1` | Form or pop-up | ‹name› | when opened | crmplus.tsx:53 |
| `ACC1-2` | Form or pop-up | People | when opened | crmplus.tsx:60 |
| `ACC1-3` | Form or pop-up | Tasks and History | when opened | crmplus.tsx:68 |
| `TSK1` | Screen | **Tasks and Calendar** (CRM) | menu or Ctrl K |  |
| `TSK1-1` | Box | ‹g› (‹length›) (one box for each: .1, .2 ...) | always | crmplus.tsx:99 |
| `TSK1-2` | Box | Week of … | always | crmplus.tsx:102 |
| `TSK1-3` | Form or pop-up | …: ‹title› | when opened | crmplus.tsx:105 |
| `TSK1-4` | Form or pop-up | Change Task / New Task | when opened | crmplus.tsx:112 |
| `CPN1` | Screen | **Campaigns** (CRM) | menu or Ctrl K |  |
| `CPN1-1` | Box | Enquiry Form for ‹name› | only sometimes | crmplus.tsx:138 |
| `CPN1-2` | Form or pop-up | ‹name› / New Campaign | when opened | crmplus.tsx:146 |
| `CPN1-3` | Form or pop-up | Paste Leads into ‹name› | when opened | crmplus.tsx:157 |
| `FC01` | Screen | **Forecast and Targets** (CRM) | menu or Ctrl K |  |
| `FC01-1` | Box | Forecast by Month | always | crmplus.tsx:175 |
| `FC01-2` | Box | Leads Needing a Close Date (‹length›) | always | crmplus.tsx:178 |
| `FC01-3` | Box | Salesman Targets, … | always | crmplus.tsx:184 |
| `FC01-4` | Box | Won and Lost This Year | always | crmplus.tsx:189 |
| `PJ01` | Screen | **Projects** (Projects) | menu or Ctrl K |  |
| `PJ01-T1` | Tab | Projects |  | projects.tsx:38 |
| `PJ01-T2` | Tab | Staff Rates |  | projects.tsx:38 |
| `PJ01-1` | Form or pop-up | Change project / New project | when opened | projects.tsx:53 |
| `PJ01-2` | Form or pop-up | ‹name› | when opened | projects.tsx:66 |
| `PJ01-3` | Form or pop-up | Time and invoices | when opened | projects.tsx:91 |
| `TS01` | Screen | **Timesheets** (Projects) | menu or Ctrl K |  |
| `TS01-1` | Box | Log time | always | timesheets.tsx:29 |
| `TS01-2` | Box | This week· ‹total› hours | always | timesheets.tsx:38 |
| `DLR1` | Screen | **Dealers** (Dealers) | menu or Ctrl K |  |
| `DLR1-1` | Form or pop-up | ‹name› | when opened | dealers.tsx:59 |
| `DLR1-2` | Form or pop-up | Stock at the Dealer | when opened | dealers.tsx:62 |
| `DLR1-3` | Form or pop-up | Stock Count | when opened | dealers.tsx:66 |
| `DLR1-4` | Form or pop-up | Edit … / New Dealer | when opened | dealers.tsx:80 |
| `DLO1` | Screen | **Dealer Orders** (Dealers) | menu or Ctrl K |  |
| `DLO1-1` | Form or pop-up | ‹number›· ‹dealer› | when opened | dealers.tsx:109 |
| `DLO1-2` | Form or pop-up | New Dealer Order | when opened | dealers.tsx:122 |
| `SEC1` | Screen | **Secondary Sales** (Dealers) | menu or Ctrl K |  |
| `SEC1-1` | Form or pop-up | Record Secondary Sale | when opened | dealers.tsx:147 |
| `SCL1` | Screen | **Scheme Claims** (Dealers) | menu or Ctrl K |  |
| `SCL1-3` | Box | Claims | always | dealers.tsx:171 |
| `SCL1-4` | Box | Progress | always | dealers.tsx:175 |
| `SCL1-5` | Box | Schemes | only sometimes | dealers.tsx:180 |
| `SCL1-6` | Form or pop-up | ‹number›· ‹dealer› | when opened | dealers.tsx:183 |
| `SCL1-7` | Form or pop-up | New Scheme | when opened | dealers.tsx:193 |
| `FV01` | Screen | **Field Visits** (Dealers) | menu or Ctrl K |  |
| `FV01-1` | Box | Beat Plan· … | always | dealers.tsx:223 |
| `FV01-2` | Box | Last 7 Days | always | dealers.tsx:228 |
| `FV01-3` | Form or pop-up | Check In | when opened | dealers.tsx:232 |
| `FV01-4` | Form or pop-up | Check Out· ‹dealer› | when opened | dealers.tsx:236 |
| `DAP1` | Screen | **Dealer Applications** (Dealers) | menu or Ctrl K |  |
| `DAP1-1` | Box | Share This Application Link | only sometimes | dealerplus.tsx:57 |
| `DAP1-2` | Form or pop-up | ‹number›· ‹firm› | when opened | dealerplus.tsx:65 |
| `DAP1-3` | Form or pop-up | KYC Checks | when opened | dealerplus.tsx:73 |
| `TGT1` | Screen | **Territories and Targets** (Dealers) | menu or Ctrl K |  |
| `TGT1-1` | Box | Territories | always | dealerplus.tsx:116 |
| `TGT1-2` | Box | Dealers in … | always | dealerplus.tsx:121 |
| `TGT1-3` | Form or pop-up | Territory ‹code› / Add Territory | when opened | dealerplus.tsx:128 |
| `DRT1` | Screen | **Dealer Returns** (Dealers) | menu or Ctrl K |  |
| `DRT1-1` | Form or pop-up | ‹number›· ‹dealer› | when opened | dealerplus.tsx:154 |
| `DRT1-2` | Form or pop-up | Note a Dealer Return | when opened | dealerplus.tsx:163 |
| `DPN1` | Screen | **Dealer Payments** (Dealers) | menu or Ctrl K |  |
| `DPN1-1` | Form or pop-up | ‹number›· ‹dealer› | when opened | dealerplus.tsx:191 |
| `DPN1-2` | Form or pop-up | Note a Dealer Payment | when opened | dealerplus.tsx:197 |
| `VAN1` | Screen | **Salesmen and Vans** (Field Sales) | menu or Ctrl K |  |
| `VAN1-1` | Form or pop-up | Salesmen | when opened | vansales.tsx:54 |
| `VAN1-2` | Form or pop-up | Beats and Visiting Order | when opened | vansales.tsx:57 |
| `VAN1-3` | Form or pop-up | ‹name› | when opened | vansales.tsx:60 |
| `VAN1-4` | Form or pop-up | Visiting Order· ‹name› | when opened | vansales.tsx:65 |
| `VAN2` | Screen | **Van Load and Day-end** (Field Sales) | menu or Ctrl K |  |
| `VAN2-1` | Form or pop-up | Load a Van | when opened | vansales.tsx:76 |
| `VAN2-2` | Form or pop-up | ‹number›· ‹salesman›· … | when opened | vansales.tsx:86 |
| `VAN3` | Screen | **Beat Calls** (Field Sales) | menu or Ctrl K |  |
| `VAN3-1` | Box | By Salesman | only sometimes | vansales.tsx:103 |
| `VAN3-2` | Box | Calls | only sometimes | vansales.tsx:107 |
| `SUB1` | Screen | **Subscriptions** (Subscriptions) | menu or Ctrl K |  |
| `SUB1-1` | Form or pop-up | New Subscription | when opened | subs.tsx:69 |
| `SUB1-2` | Form or pop-up | ‹number›· ‹customer› | when opened | subs.tsx:87 |
| `SUB1-3` | Form or pop-up | Plans | when opened | subs.tsx:95 |
| `SUB1-4` | Form or pop-up | … | when opened | subs.tsx:98 |
| `SUB1-5` | Form or pop-up | Invoices and Credit Notes | when opened | subs.tsx:114 |
| `SUB1-6` | Form or pop-up | History | when opened | subs.tsx:119 |
| `SBR1` | Screen | **Billing Run** (Subscriptions) | menu or Ctrl K |  |
| `SBR1-1` | Box | Preview | always | subs.tsx:139 |
| `SBR1-2` | Box | Raised | only sometimes | subs.tsx:147 |
| `SBR1-3` | Box | Settings | always | subs.tsx:149 |
| `SBR1-4` | Box | Past Runs | always | subs.tsx:153 |
| `SBI1` | Screen | **Subscription Invoices** (Subscriptions) | menu or Ctrl K |  |
| `SUS1` | Screen | **Usage** (Subscriptions) | menu or Ctrl K |  |
| `SUS1-1` | Box | Record Usage | always | subs.tsx:257 |
| `SUS1-2` | Box | Import from CSV | always | subs.tsx:264 |
| `SRN1` | Screen | **Renewals** (Subscriptions) | menu or Ctrl K |  |
| `SRN1-1` | Form or pop-up | Note for ‹number› | when opened | subs.tsx:294 |
| `SCL2` | Screen | **Collections and Dunning** (Subscriptions) | menu or Ctrl K |  |
| `SCL2-1` | Box | Dunning Steps | always | subs.tsx:324 |
| `SCL2-2` | Box | Reminders Sent | always | subs.tsx:333 |
| `SMD1` | Screen | **Mandates** (Subscriptions) | menu or Ctrl K |  |
| `SMD1-1` | Form or pop-up | Mandate / New Mandate | when opened | subs.tsx:350 |
| `SRV1` | Screen | **Revenue Recognition** (Subscriptions) | menu or Ctrl K |  |
| `SRV1-1` | Box | Month-end Journal | always | subs.tsx:380 |
| `SRV1-2` | Box | When Deferred Revenue Becomes Income | always | subs.tsx:385 |
| `SRV1-3` | Box | Unbilled Revenue (Billed in Arrears) | only sometimes | subs.tsx:379 |
| `SSR1` | Screen | **Self-service Requests** (Subscriptions) | menu or Ctrl K |  |
| `SSR1-1` | Form or pop-up | Apply: … on ‹number› | when opened | subs.tsx:408 |
| `SSR1-2` | Form or pop-up | Reply to ‹number› | when opened | subs.tsx:413 |
| `SSG1` | Screen | **Sign-up Pages** (Subscriptions) | menu or Ctrl K |  |
| `SSG1-1` | Form or pop-up | Edit Page / New Page | when opened | subs.tsx:429 |
| `SSG1-2` | Box | Sign-ups | always | subs.tsx:442 |
| `SAN1` | Screen | **Subscription Analytics** (Subscriptions) | menu or Ctrl K |  |
| `SAN1-1` | Box | MRR by Month | always | subs.tsx:465 |
| `SAN1-2` | Box | MRR Movement | always | subs.tsx:467 |
| `SAN1-3` | Box | MRR by Plan | always | subs.tsx:472 |
| `SAN1-4` | Box | Largest Customers | always | subs.tsx:473 |
| `SAN1-5` | Box | Cohorts (Subscriptions Still Live at Each Month End) | only sometimes | subs.tsx:470 |
| `SAN1-6` | Box | Usage Billed (Not in MRR) | only sometimes | subs.tsx:474 |
| `SPP1` | Screen | **Plans and Add-ons** (Subscriptions) | menu or Ctrl K |  |
| `SPP1-1` | Form or pop-up | Plan … / New Plan | when opened | subs.tsx:189 |
| `SCU1` | Screen | **Coupons** (Subscriptions) | menu or Ctrl K |  |
| `SCU1-1` | Form or pop-up | Coupon … / New Coupon | when opened | subs.tsx:228 |
| `ADB1` | Screen | **Appointments Today** (Appointments) | menu or Ctrl K |  |
| `ADB1-1` | Box | Today's Appointments | always | appointments.tsx:115 |
| `ADB1-2` | Box | Booking Page | only sometimes | appointments.tsx:121 |
| `ADB1-8` | Box | New Booking | always | appointments.tsx:85 |
| `ADB1-9` | Box | ‹number›· ‹name› | always | appointments.tsx:46 |
| `ACA1` | Screen | **Appointment Calendar** (Appointments) | menu or Ctrl K |  |
| `ACA1-1` | Box | … to … | always | appointments.tsx:140 |
| `ACA1-8` | Box | New Booking | always | appointments.tsx:85 |
| `ACA1-9` | Box | ‹number›· ‹name› | always | appointments.tsx:46 |
| `ABK1` | Screen | **Bookings** (Appointments) | menu or Ctrl K |  |
| `ABK1-1` | Box | Bookings | always | appointments.tsx:166 |
| `ABK1-8` | Box | New Booking | always | appointments.tsx:85 |
| `ABK1-9` | Box | ‹number›· ‹name› | always | appointments.tsx:46 |
| `ATY1` | Screen | **Appointment Types** (Appointments) | menu or Ctrl K |  |
| `ATY1-1` | Box | Appointment Types | always | appointments.tsx:183 |
| `ATY1-2` | Form or pop-up | …· … / New Appointment Type | when opened | appointments.tsx:188 |
| `AAV1` | Screen | **Staff Hours and Time Off** (Appointments) | menu or Ctrl K |  |
| `AAV1-1` | Box | Weekly Hours | always | appointments.tsx:233 |
| `AAV1-2` | Box | Time Off and Blocked Times | always | appointments.tsx:237 |
| `AAV1-3` | Form or pop-up | Hours of ‹name› | when opened | appointments.tsx:242 |
| `AAV1-4` | Form or pop-up | Add Time Off | when opened | appointments.tsx:245 |
| `AAV1-5` | Form or pop-up | Add Staff Member | when opened | appointments.tsx:254 |
| `AAV1-6` | Box | How Slots Are Worked Out | only sometimes | appointments.tsx:262 |
| `ARS1` | Screen | **Rooms and Resources** (Appointments) | menu or Ctrl K |  |
| `ARS1-1` | Box | Rooms and Resources | always | appointments.tsx:273 |
| `ARS1-2` | Form or pop-up | ‹name› / New Resource | when opened | appointments.tsx:276 |
| `ARP1` | Screen | **Appointment Reports** (Appointments) | menu or Ctrl K |  |
| `ARP1-1` | Box | By Appointment | only sometimes | appointments.tsx:297 |
| `ARP1-2` | Box | By Staff | only sometimes | appointments.tsx:297 |
| `ARP1-3` | Box | By Day | only sometimes | appointments.tsx:298 |
| `ASE1` | Screen | **Booking Page and Settings** (Appointments) | menu or Ctrl K |  |
| `ASE1-1` | Box | Booking Page | always | appointments.tsx:313 |
| `ASE1-2` | Box | Confirmations and Reminders | always | appointments.tsx:322 |
| `AMC1` | Screen | **AMC Contracts** (Service) | menu or Ctrl K |  |
| `AMC1-1` | Form or pop-up | ‹number›· ‹customer› | when opened | service.tsx:55 |
| `AMC1-2` | Form or pop-up | New Contract | when opened | service.tsx:67 |
| `AMC1-3` | Form or pop-up | Equipment Covered | when opened | service.tsx:77 |
| `WAR1` | Screen | **Warranty** (Service) | menu or Ctrl K |  |
| `WAR1-1` | Form or pop-up | ‹item›· ‹serial no› | when opened | service.tsx:104 |
| `WAR1-2` | Form or pop-up | Add Warranty by Hand | when opened | service.tsx:110 |
| `TKT1` | Screen | **Service Tickets** (Service) | menu or Ctrl K |  |
| `TKT1-1` | Box | Engineers, Last 90 Days | only sometimes | service.tsx:140 |
| `TKT1-2` | Form or pop-up | ‹number›· ‹customer› | when opened | service.tsx:143 |
| `TKT1-3` | Form or pop-up | New Ticket | when opened | service.tsx:168 |
| `CPA1` | Screen | **Complaints and CAPA** (Service) | menu or Ctrl K |  |
| `CPA1-1` | Form or pop-up | ‹number›· ‹customer› | when opened | service.tsx:202 |
| `CPA1-2` | Form or pop-up | New Complaint | when opened | service.tsx:216 |
| `SB01` | Screen | **Shipping Bills and LUT** (Exports) | menu or Ctrl K |  |
| `SB01-1` | Box | Letters of Undertaking | only sometimes | exim.tsx:58 |
| `SB01-2` | Form or pop-up | Letter of Undertaking | when opened | exim.tsx:60 |
| `SB01-3` | Form or pop-up | ‹number› | when opened | exim.tsx:66 |
| `SB01-4` | Form or pop-up | Packing List | when opened | exim.tsx:74 |
| `SB01-5` | Box | Packing List | always | exim.tsx:87 |
| `ICN1` | Screen | **Export Incentives** (Exports) | menu or Ctrl K |  |
| `ICN1-1` | Form or pop-up | ‹sb no› | when opened | exim.tsx:117 |
| `BRC1` | Screen | **Foreign Payments** (Exports) | menu or Ctrl K |  |
| `BRC1-1` | Form or pop-up | ‹sb no› | when opened | exim.tsx:155 |
| `BRC1-2` | Form or pop-up | ‹be no› | when opened | exim.tsx:165 |
| `ADV1` | Screen | **Advance and EPCG Licences** (Exports) | menu or Ctrl K |  |
| `ADV1-1` | Form or pop-up | New Licence | when opened | exim.tsx:197 |
| `ADV1-2` | Form or pop-up | ‹number› | when opened | exim.tsx:207 |
| `ADV1-3` | Box | Exports Against It | only sometimes | exim.tsx:209 |
| `ADV1-4` | Box | Duty-Free Imports | only sometimes | exim.tsx:210 |
| `MG01` | Screen | **Margin Guard** (Checks) | menu or Ctrl K |  |
| `MG01-T1` | Tab | All |  | marginguard.tsx:26 |
| `MG01-T2` | Tab | Below Cost |  | marginguard.tsx:26 |
| `MG01-T3` | Tab | Below Minimum |  | marginguard.tsx:26 |

## Tenders

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `GTD1` | Screen | **Tenders Dashboard** (Overview) | menu or Ctrl K |  |
| `GTD1-1` | Box | Bids Due This Week | always | tenders.tsx:67 |
| `GTD1-2` | Box | New Tenders Matching Your Watch-lists | always | tenders.tsx:70 |
| `GTD1-3` | Box | Government Money Waiting | always | tenders.tsx:72 |
| `GTD1-4` | Box | Bid Documents to Renew | always | tenders.tsx:75 |
| `GTR1` | Screen | **Tender Reports** (Overview) | menu or Ctrl K |  |
| `GTR1-T1` | Tab | (one tab for each entries(NAMES)) |  | tenders.tsx:88 |
| `GTR1-1` | Box | Win Rate by … | always | tenders.tsx:89 |
| `GTR1-2` | Box | Why Bids Were Lost | always | tenders.tsx:92 |
| `GTR1-3` | Box | Month by Month | always | tenders.tsx:93 |
| `GTF1` | Screen | **Tender Finder** (Bidding) | menu or Ctrl K |  |
| `GTF1-T1` | Tab | New |  | tenders.tsx:135 |
| `GTF1-T2` | Tab | Open |  | tenders.tsx:135 |
| `GTF1-T3` | Tab | Due in 7 Days |  | tenders.tsx:135 |
| `GTF1-T4` | Tab | All |  | tenders.tsx:135 |
| `GTF1-1` | Box | Tenders | always | tenders.tsx:137 |
| `GTF1-2` | Box | Watch-lists | always | tenders.tsx:141 |
| `GTF1-3` | Form or pop-up | New Tender | when opened | tenders.tsx:144 |
| `GTF1-4` | Form or pop-up | Paste a List of Tenders | when opened | tenders.tsx:146 |
| `GTF1-5` | Form or pop-up | ‹name› / New Watch-list | when opened | tenders.tsx:151 |
| `GTB1` | Screen | **Bids** (Bidding) | menu or Ctrl K |  |
| `GTB1-T1` | Tab | Open |  | tenders.tsx:175 |
| `GTB1-T2` | Tab | Due in 7 Days |  | tenders.tsx:175 |
| `GTB1-T3` | Tab | All |  | tenders.tsx:175 |
| `GTB1-T4` | Tab | Details and Dates |  | tenders.tsx:184 |
| `GTB1-T5` | Tab | Go / No-Go |  | tenders.tsx:184 |
| `GTB1-T6` | Tab | Checklist and Eligibility |  | tenders.tsx:184 |
| `GTB1-T7` | Tab | Price |  | tenders.tsx:184 |
| `GTB1-T8` | Tab | Results |  | tenders.tsx:184 |
| `GTB1-1` | Box | Bids | always | tenders.tsx:177 |
| `GTB1-2` | Form or pop-up | ‹number›· ‹title› | when opened | tenders.tsx:181 |
| `GTK1` | Screen | **Results and Competitors** (Bidding) | menu or Ctrl K |  |
| `GTK1-1` | Box | Competitors | always | tenders.tsx:282 |
| `GTK1-2` | Form or pop-up | ‹name› / New Competitor | when opened | tenders.tsx:285 |
| `GTE1` | Screen | **EMD and Bid Security** (Bank Security) | menu or Ctrl K |  |
| `GTE1-1` | Box | EMD Register / Performance Security Register | always | tenders.tsx:304 |
| `GTE1-2` | Form or pop-up | Record EMD / Record Performance Security | when opened | tenders.tsx:310 |
| `GTE1-3` | Form or pop-up | ‹tender number› / ‹order no›· … | when opened | tenders.tsx:325 |
| `GTP1` | Screen | **Performance Security** (Bank Security) | menu or Ctrl K |  |
| `GTP1-1` | Box | EMD Register / Performance Security Register | always | tenders.tsx:304 |
| `GTP1-2` | Form or pop-up | Record EMD / Record Performance Security | when opened | tenders.tsx:310 |
| `GTP1-3` | Form or pop-up | ‹tender number› / ‹order no›· … | when opened | tenders.tsx:325 |
| `GTO1` | Screen | **GeM Orders and Contracts** (Orders and Payments) | menu or Ctrl K |  |
| `GTO1-T1` | Tab | Open |  | tenders.tsx:348 |
| `GTO1-T2` | Tab | Delivered |  | tenders.tsx:348 |
| `GTO1-T3` | Tab | Closed |  | tenders.tsx:348 |
| `GTO1-T4` | Tab | All |  | tenders.tsx:348 |
| `GTO1-1` | Box | Orders | always | tenders.tsx:349 |
| `GTO1-2` | Form or pop-up | New Order | when opened | tenders.tsx:353 |
| `GTO1-3` | Form or pop-up | ‹order no›· ‹buyer org› | when opened | tenders.tsx:375 |
| `GTC1` | Screen | **CRAC and Payments** (Orders and Payments) | menu or Ctrl K |  |
| `GTC1-T1` | Tab | Open |  | tenders.tsx:410 |
| `GTC1-T2` | Tab | CRAC Overdue |  | tenders.tsx:410 |
| `GTC1-T3` | Tab | Payment Overdue |  | tenders.tsx:410 |
| `GTC1-T4` | Tab | Paid |  | tenders.tsx:410 |
| `GTC1-T5` | Tab | All |  | tenders.tsx:410 |
| `GTC1-1` | Box | Consignee Invoices | always | tenders.tsx:411 |
| `GTC1-2` | Box | By Buyer (not paid) | always | tenders.tsx:415 |
| `GTC1-3` | Form or pop-up | ‹invoice no›· ‹buyer org› | when opened | tenders.tsx:417 |
| `GTL1` | Screen | **Bid Document Library** (Setup) | menu or Ctrl K |  |
| `GTL1-1` | Box | Documents | always | tenders.tsx:443 |
| `GTL1-2` | Form or pop-up | ‹title› / Add Document | when opened | tenders.tsx:448 |
| `GTS1` | Screen | **Tender Profile and Settings** (Setup) | menu or Ctrl K |  |
| `GTS1-1` | Box | Tender Profile | always | tenders.tsx:467 |
| `GTS1-2` | Box | Days and Rates | always | tenders.tsx:480 |

## Purchase

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `PO01` | Screen | **Purchase Order** (Documents) | menu or Ctrl K |  |
| `PO01-1` | Box | Customer / Supplier and Details | always | orders.tsx:158 |
| `PO01-2` | Box | Items | always | orders.tsx:170 |
| `PO01-3` | Form or pop-up | Reason | when opened | orders.tsx:193 |
| `PO01-4` | Form or pop-up | Terms and Narration | when opened | orders.tsx:194 |
| `PO01-5` | Box | Totals | always | orders.tsx:198 |
| `PO01-6` | Box | Pending for this party | always | orders.tsx:103 |
| `PO01-7` | Box | ‹title›s | always | orders.tsx:200 |
| `GR02` | Screen | **Goods Receipt** (Documents) | menu or Ctrl K |  |
| `GR02-1` | Box | Customer / Supplier and Details | always | orders.tsx:158 |
| `GR02-2` | Box | Items | always | orders.tsx:170 |
| `GR02-3` | Form or pop-up | Reason | when opened | orders.tsx:193 |
| `GR02-4` | Form or pop-up | Terms and Narration | when opened | orders.tsx:194 |
| `GR02-5` | Box | Totals | always | orders.tsx:198 |
| `GR02-6` | Box | Pending for this party | always | orders.tsx:103 |
| `GR02-7` | Box | ‹title›s | always | orders.tsx:200 |
| `PI01` | Screen | **Purchase Bill** (Documents) | menu or Ctrl K |  |
| `PI01-1` | Box | Customer / Supplier and Details | always | invoice.tsx:91 |
| `PI01-2` | Box | Items | always | invoice.tsx:111 |
| `PI01-3` | Box | Narration | always | invoice.tsx:147 |
| `PI01-4` | Box | Totals | always | invoice.tsx:150 |
| `PI01-5` | Box | Recent ‹title›s | always | invoice.tsx:157 |
| `PI01-6` | Box | Pending for this party | always | orders.tsx:103 |
| `PR01` | Screen | **Purchase Return** (Documents) | menu or Ctrl K |  |
| `PR01-1` | Form or pop-up | ‹number›· ‹dealer› | when opened | dealerplus.tsx:154 |
| `PR01-2` | Form or pop-up | Note a Dealer Return | when opened | dealerplus.tsx:163 |
| `ROU1` | Screen | **Rejection Out** (Documents) | menu or Ctrl K |  |
| `ROU1-1` | Box | Customer / Supplier and Details | always | orders.tsx:158 |
| `ROU1-2` | Box | Items | always | orders.tsx:170 |
| `ROU1-3` | Form or pop-up | Reason | when opened | orders.tsx:193 |
| `ROU1-4` | Form or pop-up | Terms and Narration | when opened | orders.tsx:194 |
| `ROU1-5` | Box | Totals | always | orders.tsx:198 |
| `ROU1-6` | Box | Pending for this party | always | orders.tsx:103 |
| `ROU1-7` | Box | ‹title›s | always | orders.tsx:200 |
| `LC01` | Screen | **Landed Cost** (Documents) | menu or Ctrl K |  |
| `LC01-1` | Box | Cost | always | landed.tsx:36 |
| `LC01-2` | Box | Purchase Bills | always | landed.tsx:44 |
| `LC01-3` | Form or pop-up | Split | when opened | landed.tsx:51 |
| `LC01-4` | Box | Landed Cost Entries | always | landed.tsx:60 |
| `LC01-5` | Form or pop-up | Cancel ‹number› | when opened | landed.tsx:64 |
| `BE01` | Screen | **Bill of Entry** (Documents) | menu or Ctrl K |  |
| `BE01-1` | Form or pop-up | New bill of entry | when opened | billofentry.tsx:27 |
| `AIB1` | Screen | **Scan Purchase Bills** (Documents) | menu or Ctrl K |  |
| `AIB1-1` | Box | AI is not available yet | always | ai.tsx:36 |
| `AIB1-2` | Box | Drafts | always | ai.tsx:44 |
| `AIB1-3` | Box | Bill … from … / Invoice draft / Page: … | always | ai.tsx:74 |
| `AIB1-4` | Box | Read a bill | always | ai.tsx:119 |
| `AIB1-5` | Box | Trusted suppliers | always | ai.tsx:121 |
| `RFQ1` | Screen | **Requests for Quotation** (Sourcing) | menu or Ctrl K |  |
| `RFQ1-1` | Form or pop-up | Send These Links | when opened | sourcing.tsx:50 |
| `RFQ1-2` | Form or pop-up | New RFQ | when opened | sourcing.tsx:52 |
| `RFQ1-3` | Form or pop-up | Suppliers to Ask | when opened | sourcing.tsx:61 |
| `QCS1` | Screen | **Quote Comparison** (Sourcing) | menu or Ctrl K |  |
| `QCS1-1` | Form or pop-up | ‹number› ‹title› | when opened | sourcing.tsx:80 |
| `QCS1-2` | Form or pop-up | Award | when opened | sourcing.tsx:87 |
| `QCS1-3` | Form or pop-up | Suppliers | when opened | sourcing.tsx:94 |
| `QCS1-4` | Form or pop-up | Quote from ‹name› | when opened | sourcing.tsx:100 |
| `RCT1` | Screen | **Rate Contracts** (Sourcing) | menu or Ctrl K |  |
| `RCT1-1` | Box | Bought Above Contract Rate | always | sourcing.tsx:124 |
| `RCT1-2` | Form or pop-up | New Rate Contract | when opened | sourcing.tsx:128 |
| `RCT1-3` | Form or pop-up | ‹number› | when opened | sourcing.tsx:136 |
| `VCN1` | Screen | **Vendor Contracts** (Sourcing) | menu or Ctrl K |  |
| `VCN1-1` | Form or pop-up | ‹title› / New Contract | when opened | sourcing.tsx:160 |
| `SS01` | Screen | **Supplier Scores** (Checks) | menu or Ctrl K |  |

## Vendors

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `VON1` | Screen | **Supplier Applications** (Supplier Onboarding) | menu or Ctrl K |  |
| `VON1-1` | Form or pop-up | ‹number›· ‹firm› | when opened | vms.tsx:58 |
| `VON1-2` | Form or pop-up | Checks | when opened | vms.tsx:68 |
| `VON1-3` | Form or pop-up | Approval Steps | when opened | vms.tsx:69 |
| `VRL1` | Screen | **Registration Links and Settings** (Supplier Onboarding) | menu or Ctrl K |  |
| `VRL1-1` | Box | Share This Registration Link / Send This Invite to … | only sometimes | vms.tsx:98 |
| `VRL1-2` | Box | Invite a Supplier | always | vms.tsx:101 |
| `VRL1-3` | Box | Links | always | vms.tsx:104 |
| `VRL1-4` | Box | Onboarding Settings | always | vms.tsx:108 |
| `VCP1` | Screen | **Supplier Compliance** (Compliance and Risk) | menu or Ctrl K |  |
| `VCP1-1` | Form or pop-up | ‹name› | when opened | vms.tsx:145 |
| `VCP1-2` | Form or pop-up | GSTIN Status | when opened | vms.tsx:151 |
| `VCP1-3` | Form or pop-up | Documents | when opened | vms.tsx:153 |
| `VCP1-4` | Form or pop-up | Categories | when opened | vms.tsx:160 |
| `VCP1-5` | Form or pop-up | Re-KYC Review | when opened | vms.tsx:162 |
| `VAL1` | Screen | **Approved Vendor List** (Compliance and Risk) | menu or Ctrl K |  |
| `VAL1-1` | Box | ‹category› (one box for each: .1, .2 ...) | always | vms.tsx:180 |
| `VIN2` | Screen | **Supplier Invoices** (Invoices) | menu or Ctrl K |  |
| `VIN2-1` | Form or pop-up | Import E-invoice | when opened | vms.tsx:215 |
| `VIN2-2` | Form or pop-up | ‹supplier›: ‹invoice no› | when opened | vms.tsx:222 |
| `VIN2-3` | Form or pop-up | Checks | when opened | vms.tsx:225 |
| `VIN2-4` | Form or pop-up | Lines | when opened | vms.tsx:226 |
| `VMT1` | Screen | **Three-Way Match** (Invoices) | menu or Ctrl K |  |
| `VMT1-1` | Form or pop-up | Match Settings | when opened | vms.tsx:269 |
| `VMT1-2` | Form or pop-up | ‹number›: ‹supplier› | when opened | vms.tsx:276 |
| `VMT1-3` | Form or pop-up | Payment Hold | when opened | vms.tsx:282 |
| `VPH1` | Screen | **Payment Holds** (Invoices) | menu or Ctrl K |  |
| `VTN1` | Screen | **Tenders** (Tenders and Auctions) | menu or Ctrl K |  |
| `VTN1-1` | Form or pop-up | New Tender | when opened | vms.tsx:336 |
| `VTN1-2` | Form or pop-up | ‹number›: ‹title› | when opened | vms.tsx:353 |
| `VTN1-3` | Form or pop-up | Bidders | when opened | vms.tsx:358 |
| `VTN1-4` | Box | Price Comparison | only sometimes | vms.tsx:365 |
| `VTN1-5` | Form or pop-up | Questions from Bidders | when opened | vms.tsx:373 |
| `VTN1-6` | Form or pop-up | Corrigenda | when opened | vms.tsx:375 |
| `VEA1` | Screen | **Reverse Auctions** (Tenders and Auctions) | menu or Ctrl K |  |
| `VEA1-1` | Form or pop-up | New Auction | when opened | vms.tsx:409 |
| `VEA1-2` | Form or pop-up | ‹number›: ‹title› | when opened | vms.tsx:426 |
| `VEA1-3` | Form or pop-up | Ranking | when opened | vms.tsx:430 |
| `VEA1-4` | Form or pop-up | Bid History | when opened | vms.tsx:433 |
| `VPD1` | Screen | **Payables Dashboard** (Payables) | menu or Ctrl K |  |
| `VPD1-1` | Box | Ageing by Due Date | always | vms.tsx:545 |
| `VPD1-2` | Box | Cash Needed | always | vms.tsx:547 |
| `VPD1-3` | Box | Purchases and Payments by Month | always | vms.tsx:550 |
| `VPD1-4` | Box | Top Suppliers by Spend (12 Months) | always | vms.tsx:553 |
| `VPD1-5` | Box | Waiting for You | always | vms.tsx:557 |
| `VPD1-6` | Box | MSME Bills (45-Day Rule) | always | vms.tsx:559 |
| `VPD1-7` | Box | Received, Not Yet Billed | always | vms.tsx:562 |
| `VPD1-8` | Box | Billed Before Receipt | always | vms.tsx:564 |
| `VPD1-9` | Box | Spend by Category | always | vms.tsx:566 |
| `VPR1` | Screen | **Payment Runs** (Payables) | menu or Ctrl K |  |
| `VPR1-1` | Box | New Run | always | vms.tsx:465 |
| `VPR1-2` | Form or pop-up | …: pay on … from … / Proposal | when opened | vms.tsx:475 |
| `VED1` | Screen | **Early Payment** (Payables) | menu or Ctrl K |  |
| `VED1-1` | Form or pop-up | Offer to Suppliers | when opened | vms.tsx:514 |
| `VSS1` | Screen | **Supplier Scorecard** (Performance) | menu or Ctrl K |  |
| `VSS1-1` | Form or pop-up | ‹name› | when opened | vms.tsx:594 |
| `VSC1` | Screen | **Corrective Actions** (Performance) | menu or Ctrl K |  |
| `VSN1` | Screen | **Announcements** (Performance) | menu or Ctrl K |  |
| `VSN1-1` | Box | New Announcement | always | vms.tsx:641 |
| `VE01` | Screen | **Vendors** (Vendor Master) | menu or Ctrl K |  |
| `VE01-1` | Box | ‹name› | always | vendors.tsx:95 |
| `VE01-2` | Box | Documents | always | vendors.tsx:109 |
| `VE01-3` | Box | Vendor's Own Page | always | vendors.tsx:116 |
| `VUP1` | Screen | **Bills from Vendors** (Vendor Master) | menu or Ctrl K |  |
| `VUP1-1` | Box | ‹name› | always | vendors.tsx:95 |
| `VUP1-2` | Box | Documents | always | vendors.tsx:109 |
| `VUP1-3` | Box | Vendor's Own Page | always | vendors.tsx:116 |
| `VUP1-4` | Form or pop-up | Return the Invoice | when opened | vendors.tsx:134 |
| `VPL1` | Screen | **Portal Logins** (Vendor Portal) | menu or Ctrl K |  |
| `VPL1-1` | Form or pop-up | Send This Link to ‹who› | when opened | vendorportal.tsx:52 |
| `VPL1-2` | Form or pop-up | Invite Supplier | when opened | vendorportal.tsx:55 |
| `VPO1` | Screen | **Order Acceptance** (Vendor Portal) | menu or Ctrl K |  |
| `ASN1` | Screen | **Dispatch Notices** (Vendor Portal) | menu or Ctrl K |  |
| `ASN1-1` | Form or pop-up | ‹number›· ‹supplier› | when opened | vendorportal.tsx:90 |
| `VQ01` | Screen | **Vendor Queries** (Vendor Portal) | menu or Ctrl K |  |
| `VQ01-1` | Form or pop-up | ‹number›· ‹subject› | when opened | vendorportal.tsx:111 |
| `VCR1` | Screen | **Change Requests** (Vendor Portal) | menu or Ctrl K |  |
| `VCR1-1` | Form or pop-up | …· ‹supplier› | when opened | vendorportal.tsx:129 |
| `BCF1` | Screen | **Balance Confirmations** (Vendor Portal) | menu or Ctrl K |  |

## Helpdesk

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `HDT1` | Screen | **Ticket Inbox** (Tickets) | menu or Ctrl K |  |
| `HDT1-T1` | Tab | (one tab for each entries(VIEWS)) |  | helpdesk.tsx:54 |
| `HDT1-T7` | Tab | Reply to Customer |  | helpdesk.tsx:114 |
| `HDT1-T8` | Tab | Internal Note |  | helpdesk.tsx:114 |
| `HDT1-T9` | Tab | Customer Said |  | helpdesk.tsx:114 |
| `HDT1-1` | Form or pop-up | New Ticket | when opened | helpdesk.tsx:62 |
| `HDT1-2` | Box | ‹number›· ‹subject› | always | helpdesk.tsx:94 |
| `HDT1-3` | Box | Conversation | always | helpdesk.tsx:111 |
| `HDT1-4` | Box | Customer· | only sometimes | helpdesk.tsx:129 |
| `HDT1-5` | Box | Suggested Answers | only sometimes | helpdesk.tsx:127 |
| `HDT1-6` | Box | Time· ‹total› h (… h billable) | always | helpdesk.tsx:364 |
| `HDP1` | Screen | **Portal and Channels** (Tickets) | menu or Ctrl K |  |
| `HDP1-1` | Box | Help Centre and E-mail | always | helpdesk.tsx:282 |
| `HDP1-2` | Box | Customer Links | always | helpdesk.tsx:293 |
| `HDP1-3` | Box | Messages Received | always | helpdesk.tsx:298 |
| `HDP1-4` | Form or pop-up | New Customer Link | when opened | helpdesk.tsx:302 |
| `HKB1` | Screen | **Articles** (Knowledge Base) | menu or Ctrl K |  |
| `HKB1-1` | Form or pop-up | ‹title› / New Article | when opened | helpdesk.tsx:467 |
| `HKB1-2` | Box | Categories | always | helpdesk.tsx:465 |
| `HPL1` | Screen | **Support Plans** (Billing) | menu or Ctrl K |  |
| `HPL1-1` | Form or pop-up | ‹name› / New Support Plan | when opened | helpdesk.tsx:395 |
| `HPL1-2` | Form or pop-up | ‹name›· ‹customer› | when opened | helpdesk.tsx:408 |
| `HTB1` | Screen | **Time Billing** (Billing) | menu or Ctrl K |  |
| `HTB1-1` | Box | To Bill | always | helpdesk.tsx:432 |
| `HTB1-2` | Box | Billing Settings | always | helpdesk.tsx:440 |
| `TSG1` | Screen | **My Week** (Timesheets) | menu or Ctrl K |  |
| `TSG1-1` | Box | Week … | always | timegrid.tsx:67 |
| `TSG1-2` | Form or pop-up | Timer | when opened | timegrid.tsx:61 |
| `TSA1` | Screen | **Timesheet Approvals** (Timesheets) | menu or Ctrl K |  |
| `TSA1-1` | Box | Weeks | always | timegrid.tsx:101 |
| `TSA1-2` | Box | Last Week Not Done· … | always | timegrid.tsx:110 |
| `TSA1-3` | Form or pop-up | Settings | when opened | timegrid.tsx:112 |
| `TSU1` | Screen | **Utilisation** (Timesheets) | menu or Ctrl K |  |
| `TSU1-1` | Box | People | always | timegrid.tsx:136 |
| `TSU1-2` | Box | Where the Time Went | always | timegrid.tsx:140 |
| `HDA1` | Screen | **Helpdesk Reports** (Reports) | menu or Ctrl K |  |
| `HDA1-T1` | Tab | (one tab for each entries(BY)) |  | helpdesk.tsx:341 |
| `HDA1-1` | Box | Raised and Resolved by Day | always | helpdesk.tsx:336 |
| `HDA1-2` | Box | Breakdown | always | helpdesk.tsx:340 |
| `HDA1-3` | Box | Backlog Ageing | always | helpdesk.tsx:347 |
| `HDA1-4` | Box | What Customers Said | always | helpdesk.tsx:349 |
| `HDS1` | Screen | **SLA Policies** (SLA and Automation) | menu or Ctrl K |  |
| `HDS1-1` | Form or pop-up | ‹name› / New SLA Policy | when opened | helpdesk.tsx:151 |
| `HDR1` | Screen | **Rules** (SLA and Automation) | menu or Ctrl K |  |
| `HDR1-1` | Form or pop-up | ‹name› / New Rule | when opened | helpdesk.tsx:186 |
| `HDK1` | Screen | **Canned Replies** (SLA and Automation) | menu or Ctrl K |  |
| `HDK1-1` | Form or pop-up | ‹title› / New Canned Reply | when opened | helpdesk.tsx:219 |
| `HDC1` | Screen | **Teams and Working Hours** (SLA and Automation) | menu or Ctrl K |  |
| `HDC1-1` | Box | Teams | always | helpdesk.tsx:243 |
| `HDC1-2` | Form or pop-up | ‹name› / New Team | when opened | helpdesk.tsx:257 |
| `HDC1-3` | Form or pop-up | Working Hours | when opened | helpdesk.tsx:247 |

## Marketing

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `MKA1` | Screen | **Contacts** (Audience) | menu or Ctrl K |  |
| `MKA1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKA1-1` | Form or pop-up | ‹name› / New Contact | when opened | marketing.tsx:72 |
| `MKA1-2` | Box | Consent and History | always | marketing.tsx:99 |
| `MKA1-3` | Box | Consent Record | only sometimes | marketing.tsx:109 |
| `MKA1-4` | Box | Messages | only sometimes | marketing.tsx:110 |
| `MKA1-5` | Box | Import Contacts | always | marketing.tsx:130 |
| `MKA1-6` | Box | Bring In Contacts | always | marketing.tsx:146 |
| `MKL1` | Screen | **Lists and Segments** (Audience) | menu or Ctrl K |  |
| `MKL1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKL1-1` | Form or pop-up | ‹name› / New Segment / New Fixed List | when opened | marketing.tsx:172 |
| `MKL1-2` | Box | ‹count› People | only sometimes | marketing.tsx:186 |
| `MKX1` | Screen | **Do-Not-Contact List** (Audience) | menu or Ctrl K |  |
| `MKX1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKX1-1` | Box | Add an Address | always | marketing.tsx:201 |
| `MKC1` | Screen | **Campaigns** (Campaigns) | menu or Ctrl K |  |
| `MKC1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKC1-1` | Form or pop-up | … / New Campaign | when opened | marketing.tsx:358 |
| `MKC1-2` | Box | Results | always | marketing.tsx:396 |
| `MKC1-3` | Box | Recipients | always | marketing.tsx:415 |
| `MKT1` | Screen | **Templates** (Campaigns) | menu or Ctrl K |  |
| `MKT1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKT1-1` | Form or pop-up | ‹name› / New … Template | when opened | marketing.tsx:233 |
| `MKT1-2` | Box | Preview | only sometimes | marketing.tsx:259 |
| `MKT1-3` | Form or pop-up | Send a Test to Yourself | when opened | marketing.tsx:262 |
| `MKJ1` | Screen | **Journeys** (Automation) | menu or Ctrl K |  |
| `MKJ1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKJ1-1` | Form or pop-up | ‹name› / New Journey | when opened | marketing.tsx:447 |
| `MKJ1-2` | Box | People (…) | only sometimes | marketing.tsx:474 |
| `MKV1` | Screen | **Surveys** (Surveys and Forms) | menu or Ctrl K |  |
| `MKV1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKV1-1` | Form or pop-up | ‹name› / New Survey | when opened | marketing.tsx:505 |
| `MKV1-2` | Box | Answers (‹answers›) | only sometimes | marketing.tsx:526 |
| `MKF1` | Screen | **Sign-up Forms** (Surveys and Forms) | menu or Ctrl K |  |
| `MKF1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKF1-1` | Form or pop-up | ‹name› / New Form | when opened | marketing.tsx:554 |
| `MKF1-2` | Box | Sign-ups (…) | only sometimes | marketing.tsx:570 |
| `MKD1` | Screen | **Marketing Dashboard** (Reports) | menu or Ctrl K |  |
| `MKD1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKD1-1` | Box | Audience | only sometimes | marketing.tsx:586 |
| `MKD1-2` | Box | Messages | only sometimes | marketing.tsx:593 |
| `MKD1-3` | Box | Campaigns | only sometimes | marketing.tsx:599 |
| `MKM1` | Screen | **Message Log** (Reports) | menu or Ctrl K |  |
| `MKM1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKP1` | Screen | **Sending Services** (Setup) | menu or Ctrl K |  |
| `MKP1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKP1-1` | Form or pop-up | ‹name› / Add Sending Service | when opened | marketing.tsx:296 |
| `MKG1` | Screen | **Marketing Settings** (Setup) | menu or Ctrl K |  |
| `MKG1-T1` | Tab | (one tab for each tabs) |  | marketing.tsx:20 |
| `MKG1-1` | Form or pop-up | Rules | when opened | marketing.tsx:319 |

## WhatsApp

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `WAI1` | Screen | **Team Inbox** (Inbox) | menu or Ctrl K |  |
| `WAI1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAI1-T3` | Tab | Open (…) |  | whatsapp.tsx:62 |
| `WAI1-T4` | Tab | Mine (…) |  | whatsapp.tsx:62 |
| `WAI1-T5` | Tab | Unassigned (…) |  | whatsapp.tsx:62 |
| `WAI1-T6` | Tab | Resolved |  | whatsapp.tsx:62 |
| `WAI1-T7` | Tab | All |  | whatsapp.tsx:62 |
| `WAI1-1` | Box | Chats· … unread | always | whatsapp.tsx:64 |
| `WAI1-2` | Box | Start a Chat | always | whatsapp.tsx:77 |
| `WAI1-3` | Box | … | always | whatsapp.tsx:109 |
| `WAI1-4` | Box | Who and Actions | always | whatsapp.tsx:125 |
| `WAI1-5` | Box | ‹name› | only sometimes | whatsapp.tsx:141 |
| `WAB1` | Screen | **Send and Broadcast** (Inbox) | menu or Ctrl K |  |
| `WAB1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAB1-1` | Box | Send to One Number | always | whatsapp.tsx:159 |
| `WAB1-2` | Box | Broadcast to Opted-in People | always | whatsapp.tsx:168 |
| `WAB1-3` | Box | Payslips for a Month | always | whatsapp.tsx:165 |
| `WAO1` | Screen | **Chat Orders** (Commerce) | menu or Ctrl K |  |
| `WAO1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAO1-1` | Form or pop-up | Order ‹number› | when opened | whatsapp.tsx:191 |
| `WAP1` | Screen | **Payment Links** (Commerce) | menu or Ctrl K |  |
| `WAP1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAP1-1` | Form or pop-up | …· ‹note› | when opened | whatsapp.tsx:219 |
| `WAK1` | Screen | **Catalogue** (Commerce) | menu or Ctrl K |  |
| `WAK1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAK1-1` | Box | On WhatsApp | always | whatsapp.tsx:239 |
| `WAK1-2` | Box | Items | only sometimes | whatsapp.tsx:244 |
| `WAK1-3` | Form or pop-up | ‹name› | when opened | whatsapp.tsx:246 |
| `WAC1` | Screen | **Opt-ins and Contacts** (Audience) | menu or Ctrl K |  |
| `WAC1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAC1-1` | Box | Contacts with a Mobile | always | whatsapp.tsx:271 |
| `WAC1-2` | Form or pop-up | ‹name› / Add Contact | when opened | whatsapp.tsx:277 |
| `WAC1-3` | Box | Consent Changes | always | whatsapp.tsx:275 |
| `WAC1-4` | Box | Opt-in Link and QR | always | whatsapp.tsx:282 |
| `WAT1` | Screen | **WhatsApp Templates** (Audience) | menu or Ctrl K |  |
| `WAT1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAT1-1` | Form or pop-up | ‹name› / New Template … | when opened | whatsapp.tsx:305 |
| `WAT1-2` | Form or pop-up | Buttons (up to 3) | when opened | whatsapp.tsx:315 |
| `WAU1` | Screen | **Auto-replies and Bot** (Automation) | menu or Ctrl K |  |
| `WAU1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAU1-1` | Box | Keyword Rules | always | whatsapp.tsx:340 |
| `WAU1-2` | Form or pop-up | ‹name› / New Rule | when opened | whatsapp.tsx:352 |
| `WAU1-3` | Form or pop-up | Welcome, Away and Routing | when opened | whatsapp.tsx:343 |
| `WAU1-4` | Box | Quick Replies for the Team | always | whatsapp.tsx:361 |
| `WAD1` | Screen | **WhatsApp Dashboard** (Reports) | menu or Ctrl K |  |
| `WAD1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAD1-1` | Box | Messages per Day (14 days) | always | whatsapp.tsx:377 |
| `WAD1-2` | Box | Team | always | whatsapp.tsx:380 |
| `WAD1-3` | Box | Commerce and Set-up | always | whatsapp.tsx:381 |
| `WAM1` | Screen | **WhatsApp Message Log** (Reports) | menu or Ctrl K |  |
| `WAM1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAX1` | Screen | **WhatsApp Costs** (Reports) | menu or Ctrl K |  |
| `WAX1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAX1-1` | Box | By What It Was For | only sometimes | whatsapp.tsx:415 |
| `WAX1-2` | Box | By Number | only sometimes | whatsapp.tsx:417 |
| `WAX1-3` | Box | Last 6 Months | only sometimes | whatsapp.tsx:419 |
| `WAS1` | Screen | **WhatsApp Setup** (Setup) | menu or Ctrl K |  |
| `WAS1-T1` | Tab | (one tab for each tabs) |  | whatsapp.tsx:29 |
| `WAS1-1` | Box | Numbers | always | whatsapp.tsx:439 |
| `WAS1-2` | Form or pop-up | ‹name› / Add Number | when opened | whatsapp.tsx:449 |
| `WAS1-3` | Form or pop-up | Template for Each Business Message | when opened | whatsapp.tsx:444 |
| `WAS1-4` | Form or pop-up | Office Hours, Team and Costs | when opened | whatsapp.tsx:460 |

## Rental

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `RBK1` | Screen | **Quotes and Bookings** (Bookings) | menu or Ctrl K |  |
| `RBK1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RBK1-1` | Form or pop-up | Change … / New Quote | when opened | rental.tsx:68 |
| `RBK1-2` | Form or pop-up | ‹number›· ‹customer› | when opened | rental.tsx:89 |
| `RBK1-3` | Form or pop-up | Checks | when opened | rental.tsx:97 |
| `RAV1` | Screen | **Availability Calendar** (Bookings) | menu or Ctrl K |  |
| `RAV1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RAV1-1` | Box | Free Each Day· … to … | always | rental.tsx:127 |
| `RRQ1` | Screen | **Hire Requests** (Bookings) | menu or Ctrl K |  |
| `RRQ1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RRQ1-1` | Form or pop-up | Public Booking Page | when opened | rental.tsx:522 |
| `RRQ1-2` | Form or pop-up | ‹number›: … | when opened | rental.tsx:530 |
| `RDL1` | Screen | **Deliveries to Site** (Operations) | menu or Ctrl K |  |
| `RDL1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RDL1-1` | Box | To Send | only sometimes | rental.tsx:287 |
| `RDL1-2` | Form or pop-up | Send ‹number›· ‹customer› | when opened | rental.tsx:292 |
| `RDL1-3` | Box | Delivery Challans / Return Notes | always | rental.tsx:269 |
| `RRN1` | Screen | **Returns and Inspection** (Operations) | menu or Ctrl K |  |
| `RRN1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RRN1-1` | Box | On Hire | only sometimes | rental.tsx:328 |
| `RRN1-2` | Form or pop-up | Back from ‹number›· ‹customer› | when opened | rental.tsx:333 |
| `RRN1-3` | Box | Delivery Challans / Return Notes | always | rental.tsx:269 |
| `RRN1-4` | Form or pop-up | Swap a Unit | when opened | rental.tsx:346 |
| `RBL1` | Screen | **Rent Bills** (Billing) | menu or Ctrl K |  |
| `RBL1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RBL1-1` | Box | Due to Bill up to … | always | rental.tsx:374 |
| `RBL1-2` | Box | Bills Made | always | rental.tsx:378 |
| `RBL1-3` | Form or pop-up | ‹number›: What Will Be Billed | when opened | rental.tsx:381 |
| `RDP1` | Screen | **Security Deposits** (Billing) | menu or Ctrl K |  |
| `RDP1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RDP1-1` | Form or pop-up | ‹number›· ‹customer› | when opened | rental.tsx:408 |
| `RIT1` | Screen | **Rental Items and Rates** (Assets) | menu or Ctrl K |  |
| `RIT1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RIT1-1` | Form or pop-up | ‹name› / New Rental Item | when opened | rental.tsx:155 |
| `RIT1-2` | Form or pop-up | Customer Rates | when opened | rental.tsx:174 |
| `RUN1` | Screen | **Units Board** (Assets) | menu or Ctrl K |  |
| `RUN1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RUN1-1` | Form or pop-up | Unit … / New Unit | when opened | rental.tsx:210 |
| `RST1` | Screen | **Rental Settings** (Assets) | menu or Ctrl K |  |
| `RST1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RST1-1` | Form or pop-up | Hire Rules | when opened | rental.tsx:239 |
| `RDB1` | Screen | **Rental Dashboard** (Reports) | menu or Ctrl K |  |
| `RDB1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RDB1-1` | Box | Late Returns | only sometimes | rental.tsx:435 |
| `RDB1-2` | Box | Due Back in 7 Days | only sometimes | rental.tsx:436 |
| `RDB1-3` | Box | To Send Out in 7 Days | only sometimes | rental.tsx:437 |
| `RDB1-4` | Box | Rent Billed by Month | only sometimes | rental.tsx:439 |
| `RDB1-5` | Box | Hired-in Units to Send Back | only sometimes | rental.tsx:440 |
| `RDB1-6` | Box | Units in Repair | only sometimes | rental.tsx:441 |
| `RDB1-7` | Box | Counted Stock on Hire | only sometimes | rental.tsx:442 |
| `ROR1` | Screen | **On-Rent Register** (Reports) | menu or Ctrl K |  |
| `ROR1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `ROR1-1` | Box | Material at Site on … | always | rental.tsx:463 |
| `RUT1` | Screen | **Utilisation and ROI** (Reports) | menu or Ctrl K |  |
| `RUT1-T1` | Tab | (one tab for each GROUP_TABS[g]) |  | rental.tsx:28 |
| `RUT1-T4` | Tab | By Item |  | rental.tsx:485 |
| `RUT1-T5` | Tab | By Unit |  | rental.tsx:485 |
| `RUT1-T6` | Tab | Idle Units |  | rental.tsx:485 |
| `RUT1-1` | Box | Utilisation by Item, … to … | only sometimes | rental.tsx:486 |
| `RUT1-2` | Box | Units Idle … Days or More / Return on Each Unit | only sometimes | rental.tsx:490 |

## eCommerce

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `EDB1` | Screen | **eCommerce Dashboard** (Overview) | menu or Ctrl K |  |
| `EDB1-1` | Box | By Channel | always | ecom.tsx:53 |
| `EDB1-2` | Box | Orders by Day | always | ecom.tsx:56 |
| `EDB1-3` | Box | Profit by SKU | always | ecom.tsx:58 |
| `ECH1` | Screen | **Channels and Sync** (Channels) | menu or Ctrl K |  |
| `ECH1-1` | Box | Channels | always | ecom.tsx:79 |
| `ECH1-2` | Box | Sync Log | always | ecom.tsx:85 |
| `ECH1-3` | Form or pop-up | ‹name› / New Channel | when opened | ecom.tsx:87 |
| `ESK1` | Screen | **Listings and SKU Mapping** (Channels) | menu or Ctrl K |  |
| `ESK1-1` | Box | Channel SKUs | always | ecom.tsx:130 |
| `ESK1-2` | Form or pop-up | Paste Listing Report | when opened | ecom.tsx:134 |
| `ESK1-3` | Form or pop-up | ‹sku› / New SKU | when opened | ecom.tsx:136 |
| `EST1` | Screen | **Stock to Channels** (Channels) | menu or Ctrl K |  |
| `EST1-1` | Box | …· buffer … % + … units | always | ecom.tsx:164 |
| `EOR1` | Screen | **Channel Orders** (Orders) | menu or Ctrl K |  |
| `EOR1-1` | Box | Orders | always | ecom.tsx:190 |
| `EOR1-2` | Form or pop-up | Upload Order Report | when opened | ecom.tsx:194 |
| `EOR1-3` | Form or pop-up | ‹channel›· ‹order no› | when opened | ecom.tsx:199 |
| `ERT1` | Screen | **Returns and RTO** (Orders) | menu or Ctrl K |  |
| `ERT1-1` | Box | Returns | always | ecom.tsx:230 |
| `ERT1-2` | Form or pop-up | ‹number›· ‹order no› | when opened | ecom.tsx:234 |
| `ESE1` | Screen | **Settlements** (Payments) | menu or Ctrl K |  |
| `ESE1-1` | Box | Payouts | always | ecom.tsx:261 |
| `ESE1-2` | Form or pop-up | Upload Payout Report | when opened | ecom.tsx:265 |
| `ESE1-3` | Form or pop-up | ‹channel›· ‹ref› | when opened | ecom.tsx:272 |
| `ERC1` | Screen | **Payment Reconciliation** (Payments) | menu or Ctrl K |  |
| `ERC1-1` | Box | Orders and Payouts | always | ecom.tsx:296 |
| `ERC1-2` | Box | Payout Lines Without an Order | only sometimes | ecom.tsx:300 |
| `ETC1` | Screen | **TCS and TDS Reconciliation** (Tax) | menu or Ctrl K |  |
| `ETC1-T1` | Tab | GST TCS (s.52) |  | ecom.tsx:320 |
| `ETC1-T2` | Tab | TDS (s.393(1)) |  | ecom.tsx:320 |
| `ETC1-T3` | Tab | GSTR-1 Table 14 |  | ecom.tsx:320 |
| `ETC1-1` | Box | TCS by Operator and Month / TDS by Operator and Month | only sometimes | ecom.tsx:322 |
| `ETC1-2` | Box | Supplies through e-Commerce Operators (GSTR-1 Table 14) | only sometimes | ecom.tsx:330 |
| `ETC1-3` | Form or pop-up | Upload Portal or 26AS File | when opened | ecom.tsx:333 |

## Inventory

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `IT01` | Screen | **Items** (Stock) | menu or Ctrl K |  |
| `IT01-1` | Form or pop-up | Edit item / New item | when opened | items.tsx:78 |
| `GD01` | Screen | **Godowns** (Stock) | menu or Ctrl K |  |
| `ST01` | Screen | **Stock Summary** (Stock) | menu or Ctrl K |  |
| `ST01-1` | Box | Opening Stock | always | invoice.tsx:348 |
| `KT01` | Screen | **Kits** (Stock) | menu or Ctrl K |  |
| `KT01-1` | Form or pop-up | ‹name› / New kit | when opened | kits.tsx:33 |
| `IVM1` | Screen | **Stock-only Mode** (Stock) | menu or Ctrl K |  |
| `IVM1-1` | Box | Stock Only | always | invmode.tsx:18 |
| `IVM1-2` | Box | Users and Their Godowns | always | invmode.tsx:21 |
| `IVM1-3` | Form or pop-up | ‹name›: Godowns | when opened | invmode.tsx:24 |
| `ST02` | Screen | **Stock Transfer** (Stock) | menu or Ctrl K |  |
| `ST02-1` | Box | From and To | always | transfer.tsx:34 |
| `ST02-2` | Box | Items | always | transfer.tsx:40 |
| `ST02-3` | Box | Transfers | always | transfer.tsx:54 |
| `ST02-4` | Form or pop-up | Cancel ‹number› | when opened | transfer.tsx:58 |
| `SJ01` | Screen | **Stock Journal** (Stock) | menu or Ctrl K |  |
| `SJ01-1` | Form or pop-up | From a Recipe | when opened | stockjournal.tsx:80 |
| `SJ01-2` | Box | Details | always | stockjournal.tsx:85 |
| `SJ01-3` | Box | Consumed (goes out of stock) | always | stockjournal.tsx:91 |
| `SJ01-4` | Box | Produced (comes into stock) | always | stockjournal.tsx:92 |
| `SJ01-5` | Box | Stock Journals | always | stockjournal.tsx:100 |
| `SJ01-6` | Form or pop-up | ‹number› | when opened | stockjournal.tsx:104 |
| `SJ01-7` | Form or pop-up | Cancel ‹number› | when opened | stockjournal.tsx:108 |
| `PS01` | Screen | **Physical Stock** (Stock) | menu or Ctrl K |  |
| `PS01-1` | Box | Count | always | stockcount.tsx:35 |
| `PS01-2` | Box | Items in ‹gname› | always | stockcount.tsx:41 |
| `PS01-3` | Box | Counts | always | stockcount.tsx:54 |
| `PS01-4` | Form or pop-up | Cancel ‹number› | when opened | stockcount.tsx:58 |
| `RO01` | Screen | **Reorder** (Stock) | menu or Ctrl K |  |
| `RO01-1` | Form or pop-up | … (one box for each: .1, .2 ...) | when opened | stockcount.tsx:78 |
| `FR01` | Screen | **Festival Reorder** (Stock) | menu or Ctrl K |  |
| `FR01-1` | Box | ‹name› | only sometimes | festreorder.tsx:54 |
| `FCL1` | Screen | **Festival Calendar** (Stock) | menu or Ctrl K |  |
| `FCL1-1` | Form or pop-up | Change Event / New Event | when opened | festreorder.tsx:68 |
| `EX02` | Screen | **Expiry** (Stock) | menu or Ctrl K |  |
| `SA02` | Screen | **Stock Ageing** (Stock) | menu or Ctrl K |  |
| `MV01` | Screen | **Stock Movement** (Stock) | menu or Ctrl K |  |
| `SN01` | Screen | **Serial Numbers** (Stock) | menu or Ctrl K |  |
| `SN01-1` | Box | · ‹item› (one box for each: .1, .2 ...) | always | serials.tsx:22 |
| `BL01` | Screen | **Barcode Labels** (Stock) | menu or Ctrl K |  |
| `VR01` | Screen | **Visitor Register** (Gate) | menu or Ctrl K |  |
| `VR01-1` | Box | Check In / New Gate Entry | always | visitors.tsx:31 |
| `GK01` | Screen | **Gate Kiosk** (Gate) | menu or Ctrl K |  |
| `GK01-1` | Box | Check In / New Gate Entry | always | visitors.tsx:31 |
| `GK01-2` | Form or pop-up | Check Out | when opened | visitors.tsx:81 |
| `PUT1` | Screen | **Put-away** (Warehouse) | menu or Ctrl K |  |
| `PUT1-1` | Box | Items | always | warehouse.tsx:44 |
| `PUT1-2` | Box | Bins | always | warehouse.tsx:48 |
| `PUT1-3` | Form or pop-up | ‹item› | when opened | warehouse.tsx:51 |
| `PUT1-4` | Form or pop-up | Put Away | when opened | warehouse.tsx:52 |
| `PUT1-5` | Form or pop-up | Move Between Bins | when opened | warehouse.tsx:55 |
| `PUT1-6` | Form or pop-up | Take Off a Bin | when opened | warehouse.tsx:59 |
| `PUT1-7` | Form or pop-up | New Bins | when opened | warehouse.tsx:65 |
| `PCK1` | Screen | **Pick Lists** (Warehouse) | menu or Ctrl K |  |
| `PCK1-1` | Form or pop-up | New Pick List | when opened | warehouse.tsx:92 |
| `PCK1-2` | Form or pop-up | ‹number›· ‹doc› | when opened | warehouse.tsx:97 |
| `PKD1` | Screen | **Pack and Dispatch** (Warehouse) | menu or Ctrl K |  |
| `PKD1-1` | Form or pop-up | Packing List ‹number›· ‹doc› | when opened | warehouse.tsx:127 |
| `PKD1-2` | Form or pop-up | Still to Pack | when opened | warehouse.tsx:131 |
| `PKD1-3` | Form or pop-up | Scan / Dispatch | when opened | warehouse.tsx:133 |
| `PKD1-4` | Form or pop-up | Close Package | when opened | warehouse.tsx:136 |
| `TRN1` | Screen | **Transporters and Freight Rates** (Logistics) | menu or Ctrl K |  |
| `TRN1-1` | Box | Transporters | always | logistics.tsx:43 |
| `TRN1-2` | Box | Freight Rates | always | logistics.tsx:47 |
| `TRN1-3` | Form or pop-up | ‹name› / New Transporter | when opened | logistics.tsx:51 |
| `TRN1-4` | Form or pop-up | New Freight Rate | when opened | logistics.tsx:60 |
| `TRN1-5` | Form or pop-up | Item Weights | when opened | logistics.tsx:72 |
| `FRT1` | Screen | **Freight Bills** (Logistics) | menu or Ctrl K |  |
| `FRT1-1` | Form or pop-up | Check a Freight Bill | when opened | logistics.tsx:171 |
| `FRT1-2` | Form or pop-up | Trips on the Bill | when opened | logistics.tsx:176 |
| `FRT1-3` | Form or pop-up | ‹transporter›· ‹bill no› | when opened | logistics.tsx:180 |
| `DSP1` | Screen | **Dispatch Planning** (Logistics) | menu or Ctrl K |  |
| `DSP1-1` | Box | Not Yet Sent | always | logistics.tsx:102 |
| `DSP1-2` | Box | Trips | always | logistics.tsx:106 |
| `DSP1-3` | Form or pop-up | ‹number›· ‹route› | when opened | logistics.tsx:110 |
| `POD1` | Screen | **Proof of Delivery** (Logistics) | menu or Ctrl K |  |
| `POD1-1` | Form or pop-up | ‹doc›· ‹party› | when opened | logistics.tsx:141 |

## Fleet

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `FDB1` | Screen | **Fleet Dashboard** (Overview) | menu or Ctrl K |  |
| `FDB1-1` | Box | This Month by Head | always | fleet.tsx:67 |
| `FDB1-2` | Box | Highest Cost per Km (Month) | always | fleet.tsx:71 |
| `FDB1-3` | Box | Last Six Months | always | fleet.tsx:73 |
| `FVH1` | Screen | **Vehicles** (Vehicles) | menu or Ctrl K |  |
| `FVH1-1` | Box | Fleet | always | fleet.tsx:90 |
| `FVH1-2` | Form or pop-up | ‹reg no› / New Vehicle | when opened | fleet.tsx:96 |
| `FVH1-3` | Form or pop-up | ‹reg›· … | when opened | fleet.tsx:122 |
| `FDV1` | Screen | **Drivers** (Vehicles) | menu or Ctrl K |  |
| `FDV1-1` | Box | Drivers | always | fleet.tsx:144 |
| `FDV1-2` | Form or pop-up | ‹name› / New Driver | when opened | fleet.tsx:151 |
| `FRN1` | Screen | **Vehicle Papers** (Renewals) | menu or Ctrl K |  |
| `FRN1-1` | Box | To Renew | always | fleet.tsx:181 |
| `FRN1-2` | Box | Documents of a Vehicle | always | fleet.tsx:184 |
| `FRN1-3` | Form or pop-up | Renew … / Add Document | when opened | fleet.tsx:188 |
| `FCH1` | Screen | **Challans and Accidents** (Renewals) | menu or Ctrl K |  |
| `FCH1-T1` | Tab | Traffic Challans |  | fleet.tsx:215 |
| `FCH1-T2` | Tab | Accidents and Claims |  | fleet.tsx:215 |
| `FCH1-1` | Box | Challans | only sometimes | fleet.tsx:217 |
| `FCH1-2` | Box | Incidents | only sometimes | fleet.tsx:220 |
| `FCH1-3` | Form or pop-up | New Challan | when opened | fleet.tsx:223 |
| `FCH1-4` | Form or pop-up | Challan ‹challan no› | when opened | fleet.tsx:233 |
| `FCH1-5` | Form or pop-up | … | when opened | fleet.tsx:239 |
| `FTR1` | Screen | **Trip Sheets** (Trips and Fuel) | menu or Ctrl K |  |
| `FTR1-1` | Box | Trips | always | fleet.tsx:274 |
| `FTR1-2` | Form or pop-up | New Trip | when opened | fleet.tsx:278 |
| `FTR1-3` | Form or pop-up | ‹number›· ‹reg› | when opened | fleet.tsx:294 |
| `FTL1` | Screen | **Tolls and Advances** (Trips and Fuel) | menu or Ctrl K |  |
| `FTL1-T1` | Tab | Driver Accounts |  | fleet.tsx:326 |
| `FTL1-T2` | Tab | FASTag Tolls |  | fleet.tsx:326 |
| `FTL1-1` | Form or pop-up | Drivers | when opened | fleet.tsx:327 |
| `FTL1-2` | Form or pop-up | ‹driver› | when opened | fleet.tsx:329 |
| `FTL1-3` | Form or pop-up | Paste FASTag Statement | when opened | fleet.tsx:336 |
| `FTL1-4` | Form or pop-up | Tolls (60 Days) | when opened | fleet.tsx:340 |
| `FFU1` | Screen | **Fuel Log** (Trips and Fuel) | menu or Ctrl K |  |
| `FFU1-1` | Box | Fills (60 Days) | always | fleet.tsx:358 |
| `FFU1-2` | Form or pop-up | New Fill | when opened | fleet.tsx:363 |
| `FFU1-3` | Form or pop-up | Pump or Fuel-Card Statement | when opened | fleet.tsx:377 |
| `FMI1` | Screen | **Mileage Checks** (Trips and Fuel) | menu or Ctrl K |  |
| `FMI1-1` | Box | By Vehicle | always | fleet.tsx:397 |
| `FMI1-2` | Form or pop-up | ‹reg›: Tank to Tank | when opened | fleet.tsx:401 |
| `FSV1` | Screen | **Service Plans and Due** (Service and Tyres) | menu or Ctrl K |  |
| `FSV1-1` | Box | Due and Overdue | always | fleet.tsx:418 |
| `FSV1-2` | Box | Plans of the Vehicle | only sometimes | fleet.tsx:421 |
| `FSV1-3` | Form or pop-up | ‹name› / New Service Plan | when opened | fleet.tsx:424 |
| `FJC1` | Screen | **Job Cards and Defects** (Service and Tyres) | menu or Ctrl K |  |
| `FJC1-1` | Box | Job Cards | always | fleet.tsx:446 |
| `FJC1-2` | Box | Defects Reported | always | fleet.tsx:449 |
| `FJC1-3` | Form or pop-up | New Job Card | when opened | fleet.tsx:453 |
| `FJC1-4` | Form or pop-up | ‹number›· ‹reg› | when opened | fleet.tsx:462 |
| `FTY1` | Screen | **Tyres** (Service and Tyres) | menu or Ctrl K |  |
| `FTY1-1` | Box | Tyre Register | always | fleet.tsx:491 |
| `FTY1-2` | Form or pop-up | New Tyre | when opened | fleet.tsx:494 |
| `FTY1-3` | Form or pop-up | Tyre ‹serial no› | when opened | fleet.tsx:501 |
| `FCS1` | Screen | **Cost per Km** (Costs) | menu or Ctrl K |  |
| `FCS1-1` | Box | By Vehicle | always | fleet.tsx:522 |
| `FPB1` | Screen | **Post to Books** (Costs) | menu or Ctrl K |  |
| `FPB1-1` | Box | Not Yet in Books | always | fleet.tsx:543 |
| `FPB1-2` | Box | Posted | always | fleet.tsx:547 |

## ESG

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `ESD1` | Screen | **ESG Dashboard** (Overview) | menu or Ctrl K |  |
| `ESD1-1` | Box | Emissions and Energy by Month | always | esg.tsx:68 |
| `ESD1-2` | Box | Score by Pillar | always | esg.tsx:70 |
| `ESD1-3` | Box | Quickest Gains | always | esg.tsx:72 |
| `EAC1` | Screen | **Energy and Emissions** (Environment) | menu or Ctrl K |  |
| `EAC1-1` | Box | Entries | always | esg.tsx:97 |
| `EAC1-2` | Form or pop-up | Change Entry / New Entry | when opened | esg.tsx:101 |
| `EAC1-3` | Form or pop-up | Import Rows | when opened | esg.tsx:115 |
| `EGH1` | Screen | **GHG Inventory** (Environment) | menu or Ctrl K |  |
| `EGH1-1` | Box | By Source | always | esg.tsx:131 |
| `EGH1-2` | Box | By Site | always | esg.tsx:133 |
| `EGH1-3` | Box | Year on Year | always | esg.tsx:135 |
| `EGH1-4` | Box | By Month | always | esg.tsx:140 |
| `ES31` | Screen | **Scope 3 from Spend** (Environment) | menu or Ctrl K |  |
| `ES31-1` | Box | By Category | always | esg.tsx:151 |
| `ES31-2` | Box | Spend by Ledger | always | esg.tsx:154 |
| `EWT1` | Screen | **Water** (Environment) | menu or Ctrl K |  |
| `EWT1-1` | Box | Entries | always | esg.tsx:171 |
| `EWT1-2` | Form or pop-up | Change Entry / New Entry | when opened | esg.tsx:174 |
| `EWS1` | Screen | **Waste** (Environment) | menu or Ctrl K |  |
| `EWS1-1` | Box | Entries | always | esg.tsx:197 |
| `EWS1-2` | Form or pop-up | Change Entry / New Entry | when opened | esg.tsx:200 |
| `ESO1` | Screen | **Workforce and Safety** (Social and Governance) | menu or Ctrl K |  |
| `ESO1-1` | Box | Workforce at Year End | always | esg.tsx:224 |
| `ESO1-2` | Box | Pay, Benefits and Training | always | esg.tsx:227 |
| `ESO1-3` | Box | Safety Incidents | always | esg.tsx:231 |
| `ESO1-4` | Form or pop-up | ‹number› / New Incident | when opened | esg.tsx:235 |
| `EGV1` | Screen | **Governance Register** (Social and Governance) | menu or Ctrl K |  |
| `EGV1-1` | Box | Policies (NGRBC Principles) | always | esg.tsx:266 |
| `EGV1-2` | Box | Register | always | esg.tsx:268 |
| `EGV1-3` | Form or pop-up | Change Entry / New Entry | when opened | esg.tsx:271 |
| `EVC1` | Screen | **Value Chain Partners** (Social and Governance) | menu or Ctrl K |  |
| `EVC1-1` | Box | Suppliers | always | esg.tsx:295 |
| `EVC1-2` | Box | Customers | always | esg.tsx:295 |
| `EVC1-3` | Form or pop-up | ‹name› | when opened | esg.tsx:296 |
| `EBR1` | Screen | **BRSR Report** (Reports) | menu or Ctrl K |  |
| `EBR1-T1` | Tab | (one tab for each secs) |  | esg.tsx:325 |
| `EBR1-1` | Box | … | always | esg.tsx:326 |
| `EBC1` | Screen | **BRSR Core** (Reports) | menu or Ctrl K |  |
| `EBC1-1` | Box | Attributes | always | esg.tsx:339 |
| `ESC1` | Screen | **MSME ESG Scorecard** (Reports) | menu or Ctrl K |  |
| `ESC1-1` | Box | Environment | always | esg.tsx:358 |
| `ESC1-2` | Box | Social | always | esg.tsx:358 |
| `ESC1-3` | Box | Governance | always | esg.tsx:358 |
| `ESC1-4` | Box | What to Do Next | always | esg.tsx:359 |
| `ETG1` | Screen | **Targets** (Reports) | menu or Ctrl K |  |
| `ETG1-1` | Box | Targets | always | esg.tsx:372 |
| `ETG1-2` | Form or pop-up | Change Target / New Target | when opened | esg.tsx:376 |
| `ESS1` | Screen | **ESG Settings and Sites** (Setup) | menu or Ctrl K |  |
| `ESS1-1` | Box | Settings | always | esg.tsx:400 |
| `ESS1-2` | Box | Sites | always | esg.tsx:411 |
| `ESS1-3` | Form or pop-up | ‹name› / New Site | when opened | esg.tsx:415 |
| `EFL1` | Screen | **Factors and Maps** (Setup) | menu or Ctrl K |  |
| `EFL1-1` | Box | Factors | always | esg.tsx:437 |
| `EFL1-2` | Box | Fuel and Power Items | always | esg.tsx:439 |
| `EFL1-3` | Box | Scope 3 Ledger Maps | always | esg.tsx:442 |
| `EFL1-4` | Form or pop-up | ‹code› / New Factor | when opened | esg.tsx:446 |
| `EFL1-5` | Form or pop-up | Fuel or Power Item | when opened | esg.tsx:460 |
| `EFL1-6` | Form or pop-up | Scope 3 Ledger | when opened | esg.tsx:465 |

## Production

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `BOM1` | Screen | **Bill of Materials** (Manufacturing) | menu or Ctrl K |  |
| `BOM1-1` | Box | Edit ‹name› / New Bill of Materials | always | manufacturing.tsx:37 |
| `BOM1-2` | Box | Inputs and Outputs | always | manufacturing.tsx:44 |
| `BOM1-3` | Box | Recipes | always | manufacturing.tsx:60 |
| `PRD1` | Screen | **Production Orders** (Manufacturing) | menu or Ctrl K |  |
| `PRD1-1` | Box | New Production Order | always | manufacturing.tsx:85 |
| `PRD1-2` | Form or pop-up | ‹number›· ‹item› | when opened | manufacturing.tsx:97 |
| `PRD1-3` | Box | Orders | always | manufacturing.tsx:111 |
| `MRP1` | Screen | **Material Planning** (Manufacturing) | menu or Ctrl K |  |
| `MRP1-1` | Box | Make | only sometimes | mfgplan.tsx:41 |
| `MRP1-2` | Box | Buy | only sometimes | mfgplan.tsx:46 |
| `WIP1` | Screen | **Work in Progress** (Manufacturing) | menu or Ctrl K |  |
| `JW01` | Screen | **Job Work Out** (Manufacturing) | menu or Ctrl K |  |
| `JW01-1` | Form or pop-up | Delivery Challan to Job Worker / Goods Received for Job Work | when opened | jobwork.tsx:66 |
| `JW01-2` | Form or pop-up | Receive from Job Worker / Return to Principal· ‹number› | when opened | jobwork.tsx:82 |
| `JW01-3` | Form or pop-up | Challans / Goods Held | when opened | jobwork.tsx:99 |
| `JW02` | Screen | **Job Work In** (Manufacturing) | menu or Ctrl K |  |
| `JW02-1` | Form or pop-up | Delivery Challan to Job Worker / Goods Received for Job Work | when opened | jobwork.tsx:66 |
| `JW02-2` | Form or pop-up | Receive from Job Worker / Return to Principal· ‹number› | when opened | jobwork.tsx:82 |
| `JW02-3` | Form or pop-up | Challans / Goods Held | when opened | jobwork.tsx:99 |
| `CS01` | Screen | **Product Costing** (Manufacturing) | menu or Ctrl K |  |
| `SCR1` | Screen | **Scrap and By-products** (Manufacturing) | menu or Ctrl K |  |
| `QC01` | Screen | **Inspections** (Quality) | menu or Ctrl K |  |
| `QC01-1` | Form or pop-up | Waiting for Inspection | when opened | quality.tsx:54 |
| `QC01-2` | Form or pop-up | Inspect ‹item›· ‹source no› | when opened | quality.tsx:58 |
| `QC01-3` | Form or pop-up | Inspections | when opened | quality.tsx:69 |
| `QCP1` | Screen | **Inspection Plans** (Quality) | menu or Ctrl K |  |
| `QCP1-1` | Form or pop-up | Plans | when opened | quality.tsx:80 |
| `QCP1-2` | Form or pop-up | Inspection Plan | when opened | quality.tsx:86 |
| `QCR1` | Screen | **Rejection Analysis** (Quality) | menu or Ctrl K |  |
| `QCR1-1` | Box | By Supplier / By Item (one box for each: .1, .2 ...) | only sometimes | quality.tsx:105 |
| `MCH1` | Screen | **Machines** (Maintenance) | menu or Ctrl K |  |
| `MCH1-1` | Form or pop-up | ‹name› / New Machine | when opened | maintenance.tsx:52 |
| `MCH1-2` | Form or pop-up | ‹code› ‹name› | when opened | maintenance.tsx:66 |
| `MCH1-3` | Box | Preventive Plans | only sometimes | maintenance.tsx:71 |
| `MCH1-4` | Form or pop-up | History | when opened | maintenance.tsx:72 |
| `PMS1` | Screen | **Preventive Maintenance** (Maintenance) | menu or Ctrl K |  |
| `PMS1-1` | Form or pop-up | ‹title› / New Plan | when opened | maintenance.tsx:100 |
| `BRK1` | Screen | **Breakdowns and Jobs** (Maintenance) | menu or Ctrl K |  |
| `BRK1-1` | Form or pop-up | Report Breakdown | when opened | maintenance.tsx:134 |
| `BRK1-2` | Form or pop-up | ‹number› | when opened | maintenance.tsx:140 |
| `BRK1-3` | Box | Spares Issued | only sometimes | maintenance.tsx:145 |
| `SPR1` | Screen | **Spares and Downtime** (Maintenance) | menu or Ctrl K |  |
| `SPR1-1` | Box | Causes of Breakdown | only sometimes | maintenance.tsx:175 |
| `SPR1-2` | Box | Spares Used | only sometimes | maintenance.tsx:177 |
| `SFE1` | Screen | **Floor Entry** (Shop Floor) | menu or Ctrl K |  |
| `SFE1-1` | Box | Shift Entry | always | shopfloor.tsx:47 |
| `SFE1-2` | Box | Stoppages | always | shopfloor.tsx:58 |
| `SFE1-3` | Box | Rejections | always | shopfloor.tsx:62 |
| `SFE1-4` | Box | Entries to | always | shopfloor.tsx:67 |
| `SFE1-5` | Form or pop-up | ‹number›· ‹machine› ‹machine name› | when opened | shopfloor.tsx:72 |
| `SFE1-6` | Form or pop-up | Ideal Rates | when opened | shopfloor.tsx:86 |
| `SFE1-7` | Box | Stoppage Losses | only sometimes | shopfloor.tsx:115 |
| `SFE1-8` | Box | Rejection Reasons | only sometimes | shopfloor.tsx:116 |
| `SFE1-9` | Box | Breakdowns Logged in Maintenance | only sometimes | shopfloor.tsx:117 |
| `OEE1` | Screen | **Machine Efficiency (OEE)** (Shop Floor) | menu or Ctrl K |  |
| `OEE1-7` | Box | Stoppage Losses | only sometimes | shopfloor.tsx:115 |
| `OEE1-8` | Box | Rejection Reasons | only sometimes | shopfloor.tsx:116 |
| `OEE1-9` | Box | Breakdowns Logged in Maintenance | only sometimes | shopfloor.tsx:117 |
| `PLD1` | Screen | **PLM Dashboard** (Product Lifecycle) | menu or Ctrl K |  |
| `PLD1-1` | Box | Open Change Orders | always | plm.tsx:55 |
| `PLD1-2` | Box | By Stage | always | plm.tsx:59 |
| `PLD1-3` | Box | Released This Month | always | plm.tsx:61 |
| `PLD1-4` | Box | Documents Checked Out | always | plm.tsx:64 |
| `PLP1` | Screen | **Parts and Products** (Product Lifecycle) | menu or Ctrl K |  |
| `PLP1-1` | Box | Parts | always | plm.tsx:90 |
| `PLP1-2` | Form or pop-up | …· … / New Part | when opened | plm.tsx:96 |
| `PLP1-3` | Form or pop-up | ‹number›· ‹name› | when opened | plm.tsx:120 |
| `PLB1` | Screen | **BOM Revisions** (Product Lifecycle) | menu or Ctrl K |  |
| `PLB1-1` | Box | Revisions | always | plm.tsx:165 |
| `PLB1-2` | Form or pop-up | New BOM Revision | when opened | plm.tsx:168 |
| `PLB1-3` | Form or pop-up | ‹part number›· Rev ‹rev› | when opened | plm.tsx:173 |
| `PLW1` | Screen | **Where Used** (Product Lifecycle) | menu or Ctrl K |  |
| `PLW1-1` | Box | …· … / Used In | always | plm.tsx:197 |
| `PLF1` | Screen | **Drawings and Documents** (Product Lifecycle) | menu or Ctrl K |  |
| `PLF1-1` | Box | Documents | always | plm.tsx:216 |
| `PLF1-2` | Form or pop-up | New Document | when opened | plm.tsx:220 |
| `PLF1-3` | Form or pop-up | ‹number›· Rev ‹rev› | when opened | plm.tsx:228 |
| `PLR1` | Screen | **Change Requests** (Engineering Changes) | menu or Ctrl K |  |
| `PLR1-T1` | Tab | New |  | plm.tsx:258 |
| `PLR1-T2` | Tab | Accepted |  | plm.tsx:258 |
| `PLR1-T3` | Tab | Change Orders |  | plm.tsx:258 |
| `PLR1-T4` | Tab | Rejected |  | plm.tsx:258 |
| `PLR1-T5` | Tab | All |  | plm.tsx:258 |
| `PLR1-1` | Box | Requests | always | plm.tsx:259 |
| `PLR1-2` | Form or pop-up | Raise a Change Request | when opened | plm.tsx:263 |
| `PLR1-3` | Form or pop-up | ‹number›· ‹title› | when opened | plm.tsx:271 |
| `PLE1` | Screen | **Change Orders** (Engineering Changes) | menu or Ctrl K |  |
| `PLE1-T1` | Tab | Open |  | plm.tsx:304 |
| `PLE1-T2` | Tab | Waiting for Me |  | plm.tsx:304 |
| `PLE1-T3` | Tab | Applied |  | plm.tsx:304 |
| `PLE1-T4` | Tab | Cancelled |  | plm.tsx:304 |
| `PLE1-T5` | Tab | All |  | plm.tsx:304 |
| `PLE1-1` | Box | Change Orders | always | plm.tsx:305 |
| `PLE1-2` | Form or pop-up | New Change Order | when opened | plm.tsx:310 |
| `PLE1-3` | Form or pop-up | ‹number›· ‹title› | when opened | plm.tsx:322 |
| `PLI1` | Screen | **Change Impact** (Engineering Changes) | menu or Ctrl K |  |
| `PLI1-1` | Box | Parts Changed | only sometimes | plm.tsx:374 |
| `PLI1-2` | Box | Removed or Reduced Parts | only sometimes | plm.tsx:376 |
| `PLI1-3` | Box | Open Production Orders | only sometimes | plm.tsx:379 |
| `PLI1-4` | Box | Assemblies Above | only sometimes | plm.tsx:382 |
| `PLI1-5` | Box | Drawings and Documents of the Part | only sometimes | plm.tsx:383 |
| `PLS1` | Screen | **Change Stages and Approvers** (Engineering Changes) | menu or Ctrl K |  |
| `PLS1-T1` | Tab | (one tab for each entries(EKIND)) |  | plm.tsx:395 |
| `PLS1-1` | Box | Stages· … | always | plm.tsx:396 |

## HRMS

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `EM01` | Screen | **Employees** (People) | menu or Ctrl K |  |
| `EM01-1` | Form or pop-up | ‹name› / New Employee | when opened | hr.tsx:41 |
| `ORG1` | Screen | **Organisation** (People) | menu or Ctrl K |  |
| `ORG1-1` | Box | Departments | always | hrmsplus.tsx:51 |
| `ORG1-2` | Box | Grades | always | hrmsplus.tsx:54 |
| `ORG1-3` | Box | Designations | always | hrmsplus.tsx:57 |
| `ORG1-4` | Form or pop-up | Change / New Department / Grade / Designation | when opened | hrmsplus.tsx:61 |
| `ORC1` | Screen | **Positions and Org Chart** (People) | menu or Ctrl K |  |
| `ORC1-1` | Box | Sanctioned Posts | always | hrmsplus.tsx:91 |
| `ORC1-2` | Box | People Not Matched to a Department or Designation | only sometimes | hrmsplus.tsx:94 |
| `ORC1-3` | Form or pop-up | Sanctioned Posts | when opened | hrmsplus.tsx:96 |
| `ORC1-4` | Box | Org Chart | only sometimes | hrmsplus.tsx:101 |
| `HLT1` | Screen | **HR Letters** (People) | menu or Ctrl K |  |
| `HLT1-1` | Box | Letters Issued | always | hrmsplus.tsx:224 |
| `HLT1-2` | Box | Templates | always | hrmsplus.tsx:227 |
| `HLT1-3` | Form or pop-up | New Letter | when opened | hrmsplus.tsx:229 |
| `HLT1-4` | Form or pop-up | ‹number› ‹title› | when opened | hrmsplus.tsx:235 |
| `HLT1-5` | Form or pop-up | Template … / New Template | when opened | hrmsplus.tsx:241 |
| `EAS1` | Screen | **Assets with People** (People) | menu or Ctrl K |  |
| `EAS1-1` | Box | Items | always | hrmsplus.tsx:263 |
| `EAS1-2` | Form or pop-up | Give an Item | when opened | hrmsplus.tsx:266 |
| `EAS1-3` | Form or pop-up | …: ‹description› | when opened | hrmsplus.tsx:274 |
| `EXT1` | Screen | **Exits and Clearance** (People) | menu or Ctrl K |  |
| `EXT1-1` | Box | Exits | only sometimes | hrmsplus.tsx:297 |
| `EXT1-2` | Form or pop-up | New Exit | when opened | hrmsplus.tsx:301 |
| `EXT1-3` | Form or pop-up | ‹number› ‹name› | when opened | hrmsplus.tsx:308 |
| `EXT1-4` | Form or pop-up | Exit Interview | when opened | hrmsplus.tsx:318 |
| `FNF1` | Screen | **Full and Final** (People) | menu or Ctrl K |  |
| `FNF1-1` | Form or pop-up | New Settlement | when opened | hrms.tsx:134 |
| `FNF1-2` | Form or pop-up | ‹name› (‹code›) | when opened | hrms.tsx:147 |
| `HRA1` | Screen | **HR Analytics** (People) | menu or Ctrl K |  |
| `HRA1-1` | Box | Month by Month | always | hrmsplus.tsx:339 |
| `HRA1-2` | Box | Departments | always | hrmsplus.tsx:343 |
| `HRA1-3` | Box | Why People Left | always | hrmsplus.tsx:345 |
| `HRA1-4` | Box | Leave Taken | always | hrmsplus.tsx:346 |
| `HRA1-5` | Box | Tenure | always | hrmsplus.tsx:348 |
| `HRA1-6` | Box | Age (… without date of birth) | always | hrmsplus.tsx:349 |
| `HRA1-7` | Box | Gender | always | hrmsplus.tsx:350 |
| `RC01` | Screen | **Job Openings** (Hiring) | menu or Ctrl K |  |
| `RC01-1` | Form or pop-up | ‹title› / New Opening | when opened | hrms.tsx:171 |
| `RC02` | Screen | **Candidates** (Hiring) | menu or Ctrl K |  |
| `RC02-1` | Form or pop-up | ‹name› / Add Candidate | when opened | hrms.tsx:200 |
| `OB01` | Screen | **Onboarding** (Hiring) | menu or Ctrl K |  |
| `OB01-1` | Form or pop-up | ‹name› (one box for each: .1, .2 ...) | when opened | hrms.tsx:228 |
| `AT01` | Screen | **Attendance** (Time and Leave) | menu or Ctrl K |  |
| `LV01` | Screen | **Leave** (Time and Leave) | menu or Ctrl K |  |
| `LV01-1` | Box | Apply for Leave | always | hr.tsx:108 |
| `BIO1` | Screen | **Device Attendance** (Time and Leave) | menu or Ctrl K |  |
| `BIO1-1` | Box | Load a Punch File | always | hrms.tsx:43 |
| `BIO1-2` | Box | Recent Imports | always | hrms.tsx:50 |
| `BIO1-3` | Box | Day Register, … | always | hrms.tsx:53 |
| `SH01` | Screen | **Shifts** (Time and Leave) | menu or Ctrl K |  |
| `SH01-1` | Box | Employees, Shifts and Device Numbers | always | hrms.tsx:75 |
| `SH01-2` | Form or pop-up | … / New Shift | when opened | hrms.tsx:80 |
| `RS01` | Screen | **Shift Roster** (Time and Leave) | menu or Ctrl K |  |
| `ATR1` | Screen | **Attendance Corrections** (Time and Leave) | menu or Ctrl K |  |
| `ATR1-1` | Box | Requests | always | hrmsplus.tsx:117 |
| `ATR1-2` | Form or pop-up | ‹name›, … | when opened | hrmsplus.tsx:120 |
| `ATR1-3` | Form or pop-up | New Request | when opened | hrmsplus.tsx:124 |
| `SPB1` | Screen | **Planning Board** (Staff Planning) | menu or Ctrl K |  |
| `SPB1-1` | Box | Week of … | always | staffplan.tsx:83 |
| `SPB1-3` | Box | Change Shift / New Shift | always | staffplan.tsx:43 |
| `SPO1` | Screen | **Shift Requests** (Staff Planning) | menu or Ctrl K |  |
| `SPO1-1` | Box | Requests | always | staffplan.tsx:106 |
| `SPM1` | Screen | **Shift Templates** (Staff Planning) | menu or Ctrl K |  |
| `SPM1-1` | Box | Templates | always | staffplan.tsx:125 |
| `SPM1-2` | Form or pop-up | ‹name› / New Template | when opened | staffplan.tsx:128 |
| `SPY1` | Screen | **My Schedule** (Staff Planning) | menu or Ctrl K |  |
| `SPY1-1` | Box | Week of …· ‹hours› hours | always | staffplan.tsx:156 |
| `SPY1-2` | Form or pop-up | …: ‹label› | when opened | staffplan.tsx:160 |
| `SPY1-3` | Box | Open Shifts You Can Take (Next 4 Weeks) | always | staffplan.tsx:164 |
| `SPY1-4` | Box | My Requests | always | staffplan.tsx:168 |
| `SPA1` | Screen | **Planning Analysis** (Staff Planning) | menu or Ctrl K |  |
| `SPA1-1` | Box | People | only sometimes | staffplan.tsx:187 |
| `SPA1-2` | Box | By Work | only sometimes | staffplan.tsx:191 |
| `SPA1-3` | Box | By Role | only sometimes | staffplan.tsx:191 |
| `SPS1` | Screen | **Planning Roles and Staff** (Staff Planning) | menu or Ctrl K |  |
| `SPS1-1` | Box | Roles | always | staffplan.tsx:205 |
| `SPS1-2` | Box | Staff | always | staffplan.tsx:212 |
| `APR1` | Screen | **Appraisals** (Performance) | menu or Ctrl K |  |
| `APR1-1` | Form or pop-up | New Review Cycle | when opened | hrms.tsx:257 |
| `APR1-2` | Form or pop-up | ‹name› | when opened | hrms.tsx:263 |
| `TRG1` | Screen | **Training** (Performance) | menu or Ctrl K |  |
| `TRG1-1` | Box | Programmes | always | hrmsplus.tsx:154 |
| `TRG1-2` | Box | Mandatory Training Compliance | always | hrmsplus.tsx:158 |
| `TRG1-3` | Form or pop-up | Change … / New Training | when opened | hrmsplus.tsx:163 |
| `TRG1-4` | Form or pop-up | ‹number› ‹title› | when opened | hrmsplus.tsx:177 |
| `SKL1` | Screen | **Skills Matrix** (Performance) | menu or Ctrl K |  |
| `SKL1-1` | Box | Skills | always | hrmsplus.tsx:201 |
| `SKL1-2` | Box | Matrix | always | hrmsplus.tsx:203 |
| `PY01` | Screen | **Run Payroll** (Payroll) | menu or Ctrl K |  |
| `PY01-1` | Form or pop-up | ‹name›: this month only | when opened | payroll.tsx:67 |
| `PY01-2` | Box | Earlier Runs | only sometimes | payroll.tsx:72 |
| `SST1` | Screen | **Salary Structures** (Payroll) | menu or Ctrl K |  |
| `SST1-1` | Form or pop-up | ‹name› | when opened | payroll.tsx:93 |
| `PHD1` | Screen | **Pay Heads** (Payroll) | menu or Ctrl K |  |
| `PHD1-1` | Form or pop-up | New Pay Head / ‹name› | when opened | payroll.tsx:116 |
| `PSL1` | Screen | **Payslips** (Payroll) | menu or Ctrl K |  |
| `LN01` | Screen | **Loans and Advances** (Payroll) | menu or Ctrl K |  |
| `LN01-1` | Form or pop-up | New Loan or Advance | when opened | payroll.tsx:294 |
| `GRT1` | Screen | **Gratuity** (Payroll) | menu or Ctrl K |  |
| `STA1` | Screen | **PF, ESI and PT** (Statutory) | menu or Ctrl K |  |
| `STA1-1` | Form or pop-up | Pay … for … | when opened | payroll.tsx:177 |
| `STA1-2` | Form or pop-up | Provident Fund | when opened | payroll.tsx:182 |
| `STA1-3` | Form or pop-up | ESI | when opened | payroll.tsx:186 |
| `STA1-4` | Form or pop-up | Professional Tax and LWF | when opened | payroll.tsx:188 |
| `TAX1` | Screen | **Income Tax on Salary** (Statutory) | menu or Ctrl K |  |
| `TAX1-1` | Form or pop-up | ‹name› | when opened | payroll.tsx:211 |
| `F130` | Screen | **Form 130 (TDS Certificate)** (Statutory) | menu or Ctrl K |  |
| `F138` | Screen | **Form 138 (Quarterly TDS)** (Statutory) | menu or Ctrl K |  |
| `F138-1` | Box | Deposits | only sometimes | payroll.tsx:273 |
| `EC01` | Screen | **Expense Claims** (Claims) | menu or Ctrl K |  |
| `EC01-1` | Form or pop-up | New Claim | when opened | claims.tsx:38 |
| `EC01-2` | Form or pop-up | ‹number›· ‹title› | when opened | claims.tsx:51 |
| `TRV1` | Screen | **Trips** (Claims) | menu or Ctrl K |  |
| `TRV1-2` | Form or pop-up | New Trip | when opened | travel.tsx:63 |
| `TRV1-3` | Form or pop-up | ‹number›· ‹from city› to ‹to city› | when opened | travel.tsx:76 |
| `TRV1-4` | Form or pop-up | Claim for ‹number› | when opened | travel.tsx:93 |
| `TPL1` | Screen | **Travel Policy** (Claims) | menu or Ctrl K |  |
| `TPL1-1` | Form or pop-up | Allowances and Limits by Grade | when opened | travel.tsx:49 |

## Reports

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `ASK1` | Screen | **Ask Your Books** (Ask) | menu or Ctrl K |  |
| `ASK1-1` | Box | AI is not available yet | always | ai.tsx:36 |
| `ASK1-2` | Box | Drafts | always | ai.tsx:44 |
| `ASK1-3` | Box | Bill … from … / Invoice draft / Page: … | always | ai.tsx:74 |
| `ASK1-4` | Box | Read a bill | always | ai.tsx:119 |
| `ASK1-5` | Box | Trusted suppliers | always | ai.tsx:121 |
| `ASK1-6` | Box | ‹question› (one box for each: .1, .2 ...) | always | ai.tsx:174 |
| `ASK1-7` | Box | Asked before | only sometimes | ai.tsx:175 |
| `DB01` | Screen | **Day Book** (Books) | menu or Ctrl K |  |
| `LR01` | Screen | **Ledger** (Books) | menu or Ctrl K |  |
| `EX01` | Screen | **Exceptions** (Books) | menu or Ctrl K |  |
| `ANM1` | Screen | **Unusual Entries** (Books) | menu or Ctrl K |  |
| `FG01` | Screen | **Fraud and Mistake Guard** (Books) | menu or Ctrl K |  |
| `TB01` | Screen | **Trial Balance** (Financial) | menu or Ctrl K |  |
| `TB01-1` | Box | What-if: these held entries are included above / … held entr… not included | always | statements.tsx:31 |
| `PL01` | Screen | **Profit and Loss** (Financial) | menu or Ctrl K |  |
| `PL01-1` | Box | What-if: these held entries are included above / … held entr… not included | always | statements.tsx:31 |
| `BS02` | Screen | **Balance Sheet** (Financial) | menu or Ctrl K |  |
| `BS02-1` | Box | What-if: these held entries are included above / … held entr… not included | always | statements.tsx:31 |
| `CF01` | Screen | **Cash Flow** (Financial) | menu or Ctrl K |  |
| `CFC1` | Screen | **Cash Forecast** (Financial) | menu or Ctrl K |  |
| `CFC1-1` | Box | Biggest receipts expected | only sometimes | insights.tsx:45 |
| `FF01` | Screen | **Funds Flow** (Financial) | menu or Ctrl K |  |
| `FF01-1` | Box | Sources and uses of funds | only sometimes | statements.tsx:157 |
| `FF01-2` | Box | Schedule of changes in working capital | only sometimes | statements.tsx:163 |
| `RA01` | Screen | **Ratio Analysis** (Financial) | menu or Ctrl K |  |
| `BM01` | Screen | **Peer Benchmarks** (Financial) | menu or Ctrl K |  |
| `BM01-1` | Box | Your Figures and Peers | only sometimes | benchmarks.tsx:27 |
| `BM01-2` | Box | Sharing | only sometimes | benchmarks.tsx:35 |
| `CR01` | Screen | **Cost Centre Report** (Financial) | menu or Ctrl K |  |
| `CR01-T1` | Tab | (one tab for each categories) |  | costreport.tsx:28 |
| `CON1` | Screen | **Group Accounts** (Financial) | menu or Ctrl K |  |
| `CON1-1` | Box | Balance Sheet as on … | only sometimes | consolidation.tsx:34 |
| `CON1-2` | Box | Profit and Loss for each company's year to … | only sometimes | consolidation.tsx:40 |
| `CON1-3` | Box | Dealings Between Companies | only sometimes | consolidation.tsx:45 |
| `LRP1` | Screen | **Loan-Ready Pack** (Financial) | menu or Ctrl K |  |
| `LRP1-1` | Box | Before You Send | only sometimes | loanpack.tsx:31 |
| `LRP1-2` | Form or pop-up | Covering Note | when opened | loanpack.tsx:32 |
| `LRP1-3` | Box | Covering Note | only sometimes | loanpack.tsx:45 |
| `LRP1-4` | Form or pop-up | Balance Sheet as on … | when opened | loanpack.tsx:50 |
| `LRP1-5` | Form or pop-up | Profit and Loss, … to … | when opened | loanpack.tsx:55 |
| `LRP1-6` | Form or pop-up | Key Ratios | when opened | loanpack.tsx:61 |
| `LRP1-7` | Form or pop-up | Sales, Purchases and GST, Last 12 Months | when opened | loanpack.tsx:64 |
| `LRP1-8` | Form or pop-up | ‹name› (a/c …) (one box for each: .1, .2 ...) | when opened | loanpack.tsx:70 |
| `LRP1-9` | Form or pop-up | ‹t› as on … (one box for each: .1, .2 ...) | when opened | loanpack.tsx:77 |
| `LRP1-10` | Form or pop-up | Largest Customers, 12 Months | when opened | loanpack.tsx:82 |
| `LRP1-11` | Form or pop-up | Existing Borrowings | when opened | loanpack.tsx:84 |
| `RB01` | Screen | **Report Builder** (Custom) | menu or Ctrl K |  |
| `RB01-1` | Box | Saved Reports | always | reportbuilder.tsx:32 |
| `RB01-2` | Box | 1 row / … rows (first 5,000: add a filter for the rest) | only sometimes | reportbuilder.tsx:56 |
| `CAR1` | Screen | **CA Review Checklist** (Review) | menu or Ctrl K |  |
| `CAR1-1` | Form or pop-up | ‹title› | when opened | careview.tsx:56 |
| `CAR1-2` | Form or pop-up | Add Check | when opened | careview.tsx:75 |
| `AUT1` | Screen | **Audit Trail Report** (Review) | menu or Ctrl K |  |
| `AUT1-1` | Form or pop-up | Statement for the Auditor | when opened | auditreport.tsx:38 |
| `AUT1-2` | Form or pop-up | By Record and Action | when opened | auditreport.tsx:39 |
| `AUT1-3` | Form or pop-up | By User | when opened | auditreport.tsx:41 |
| `AUT1-4` | Form or pop-up | Integrity | when opened | auditreport.tsx:43 |
| `AUT2` | Screen | **Entries Changed** (Review) | menu or Ctrl K |  |
| `AUT2-5` | Form or pop-up | Entries Changed, Cancelled or Deleted | when opened | auditreport.tsx:48 |
| `AUT3` | Screen | **Masters and Settings Changed** (Review) | menu or Ctrl K |  |
| `AUT3-6` | Box | Master and Setting Changes | only sometimes | auditreport.tsx:52 |
| `AUT4` | Screen | **Entered Late** (Review) | menu or Ctrl K |  |
| `AUT4-7` | Box | Entered More Than ‹late days› Days After Their Date | only sometimes | auditreport.tsx:56 |
| `AR01` | Screen | **Receivables Ageing** (Outstanding) | menu or Ctrl K |  |
| `AP01` | Screen | **Payables Ageing** (Outstanding) | menu or Ctrl K |  |
| `RM01` | Screen | **Payment Reminders** (Outstanding) | menu or Ctrl K |  |
| `RM01-1` | Form or pop-up | ‹levelName› to ‹name› | when opened | reminders.tsx:42 |
| `SOA1` | Screen | **Statement of Account** (Outstanding) | menu or Ctrl K |  |
| `SOA1-1` | Box | Statement of account· Customer / Supplier | only sometimes | statement.tsx:37 |
| `SOA1-2` | Box | Bills still open· ₹… past due | only sometimes | statement.tsx:47 |
| `SOA1-3` | Box | ‹title› | always | sendpanel.tsx:20 |
| `CD01` | Screen | **Collections** (Outstanding) | menu or Ctrl K |  |
| `CD01-1` | Form or pop-up | Promise from ‹name› | when opened | collections.tsx:32 |
| `CD01-2` | Box | Customers | always | collections.tsx:38 |
| `CD01-3` | Box | Ageing | only sometimes | collections.tsx:46 |
| `CD01-4` | Box | Promises | always | collections.tsx:48 |
| `IN01` | Screen | **Interest on Overdue** (Outstanding) | menu or Ctrl K |  |
| `IN01-T1` | Tab | From Customers |  | interest.tsx:21 |
| `IN01-T2` | Tab | To MSME Suppliers |  | interest.tsx:21 |
| `LP01` | Screen | **Late-payer Insights** (Outstanding) | menu or Ctrl K |  |
| `LP01-1` | Box | ‹name› | only sometimes | payinsights.tsx:39 |
| `CCH1` | Screen | **Collection Coach** (Outstanding) | menu or Ctrl K |  |
| `CCH1-1` | Form or pop-up | ‹name› (one box for each: .1, .2 ...) | when opened | payinsights.tsx:49 |

## Settings

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `CP01` | Screen | **Company Profile** (Setup) | menu or Ctrl K |  |
| `CP01-1` | Form or pop-up | ‹name› | when opened | setup.tsx:89 |
| `NC01` | Screen | **New Company** (Setup) | menu or Ctrl K |  |
| `NC01-1` | Box | ‹name› is ready | only sometimes | newcompany.tsx:25 |
| `NC01-2` | Form or pop-up | Company details | when opened | newcompany.tsx:27 |
| `DS01` | Screen | **Digital Signature** (Setup) | menu or Ctrl K |  |
| `DS01-1` | Box | Certificate | always | dsc.tsx:30 |
| `DS01-2` | Box | Check a PDF | always | dsc.tsx:38 |
| `DS01-3` | Box | Signed PDFs | always | dsc.tsx:41 |
| `ML01` | Screen | **Email Settings** (Setup) | menu or Ctrl K |  |
| `ML01-4` | Box | Mail Server … | always | mail.tsx:37 |
| `ML01-5` | Box | Automatic Sending | always | mail.tsx:49 |
| `ML01-6` | Box | Invoice Email Wording | always | mail.tsx:55 |
| `ML01-7` | Box | Send a Test | always | mail.tsx:62 |
| `ML01-8` | Box | WhatsApp | always | mail.tsx:65 |
| `ML02` | Screen | **Sent Mail** (Setup) | menu or Ctrl K |  |
| `AIS1` | Screen | **AI Helpers** (Setup) | menu or Ctrl K |  |
| `AIS1-1` | Box | AI is not available yet | always | ai.tsx:36 |
| `AIS1-2` | Box | Drafts | always | ai.tsx:44 |
| `AIS1-3` | Box | Bill … from … / Invoice draft / Page: … | always | ai.tsx:74 |
| `AIS1-4` | Box | Read a bill | always | ai.tsx:119 |
| `AIS1-5` | Box | Trusted suppliers | always | ai.tsx:121 |
| `AIS1-6` | Box | Status | always | ai.tsx:186 |
| `AIS1-7` | Box | Settings | always | ai.tsx:190 |
| `AIS1-8` | Box | Use this month | always | ai.tsx:196 |
| `DSK1` | Screen | **This Computer** (Setup) | menu or Ctrl K |  |
| `DSK1-1` | Box | Desktop app | always | desktop.tsx:18 |
| `DSK1-2` | Box | Data | always | desktop.tsx:27 |
| `DSK1-3` | Box | Office server | always | desktop.tsx:29 |
| `DSK1-4` | Box | AI helpers on this computer | always | desktop.tsx:34 |
| `DSK1-5` | Box | Cloud copy | always | desktop.tsx:36 |
| `DSK1-6` | Box | Restore from the cloud | always | desktop.tsx:45 |
| `SYN1` | Screen | **Desktop Sync Keys** (Setup) | menu or Ctrl K |  |
| `SYN1-1` | Box | Desktop app | always | desktop.tsx:18 |
| `SYN1-2` | Box | Data | always | desktop.tsx:27 |
| `SYN1-3` | Box | Office server | always | desktop.tsx:29 |
| `SYN1-4` | Box | AI helpers on this computer | always | desktop.tsx:34 |
| `SYN1-5` | Box | Cloud copy | always | desktop.tsx:36 |
| `SYN1-6` | Box | Restore from the cloud | always | desktop.tsx:45 |
| `SYN1-7` | Box | New key | always | desktop.tsx:58 |
| `SYN1-8` | Box | Keys | always | desktop.tsx:61 |
| `SYN1-9` | Box | Copies kept | always | desktop.tsx:64 |
| `CO01` | Screen | **Company Settings** (Setup) | menu or Ctrl K |  |
| `CO01-1` | Box | GST states (‹length›) | only sometimes | settings.tsx:43 |
| `CO01-2` | Box | GST rates (‹length›) | only sometimes | settings.tsx:44 |
| `CO01-3` | Box | Units, UQC (‹length›) | only sometimes | settings.tsx:45 |
| `CO01-4` | Box | Mail Server … | always | mail.tsx:37 |
| `CO01-5` | Box | Automatic Sending | always | mail.tsx:49 |
| `CO01-6` | Box | Invoice Email Wording | always | mail.tsx:55 |
| `CO01-7` | Box | Send a Test | always | mail.tsx:62 |
| `CO01-8` | Box | WhatsApp | always | mail.tsx:65 |
| `API1` | Screen | **API and Webhooks** (Setup) | menu or Ctrl K |  |
| `API1-1` | Form or pop-up | ‹label› | when opened | integrations.tsx:21 |
| `API1-2` | Box | API Keys | always | integrations.tsx:25 |
| `API1-3` | Box | Webhooks | always | integrations.tsx:33 |
| `API1-4` | Box | API Reference | always | integrations.tsx:43 |
| `RF01` | Screen | **GST States, Units, Rates** (Setup) | menu or Ctrl K |  |
| `RF01-1` | Box | GST states (‹length›) | only sometimes | settings.tsx:43 |
| `RF01-2` | Box | GST rates (‹length›) | only sometimes | settings.tsx:44 |
| `RF01-3` | Box | Units, UQC (‹length›) | only sometimes | settings.tsx:45 |
| `RF01-4` | Box | Mail Server … | always | mail.tsx:37 |
| `RF01-5` | Box | Automatic Sending | always | mail.tsx:49 |
| `RF01-6` | Box | Invoice Email Wording | always | mail.tsx:55 |
| `RF01-7` | Box | Send a Test | always | mail.tsx:62 |
| `RF01-8` | Box | WhatsApp | always | mail.tsx:65 |
| `AQ01` | Screen | **Approvals** (Setup) | menu or Ctrl K |  |
| `AQ01-1` | Form or pop-up | ‹number›· ₹… | when opened | approvals.tsx:50 |
| `AQ01-4` | Form or pop-up | ‹number›· ‹title› | when opened | documents.tsx:119 |
| `AQR1` | Screen | **Approval Rules** (Setup) | menu or Ctrl K |  |
| `AQR1-1` | Form or pop-up | Change Rule / New Rule | when opened | approvals.tsx:64 |
| `AQR1-4` | Form or pop-up | ‹number›· ‹title› | when opened | documents.tsx:119 |
| `AQD1` | Screen | **Stand-in Approvers** (Setup) | menu or Ctrl K |  |
| `AQD1-2` | Form or pop-up | New Stand-in | when opened | approvals.tsx:80 |
| `AQD1-4` | Form or pop-up | ‹number›· ‹title› | when opened | documents.tsx:119 |
| `FLD1` | Screen | **Custom Fields** (Setup) | menu or Ctrl K |  |
| `FLD1-1` | Form or pop-up | Change Field / New Field | when opened | customfields.tsx:35 |
| `FLD2` | Screen | **Find by Field** (Setup) | menu or Ctrl K |  |
| `AD01` | Screen | **Add-ons** (Setup) | menu or Ctrl K |  |
| `AD01-1` | Box | Installed | only sometimes | addons.tsx:23 |
| `AD01-2` | Box | Catalogue | always | addons.tsx:27 |
| `NS01` | Screen | **Number Series** (Setup) | menu or Ctrl K |  |
| `NS01-1` | Form or pop-up | … series / New series | when opened | setup.tsx:24 |
| `GS01` | Screen | **GSTINs and Branches** (Setup) | menu or Ctrl K |  |
| `GS01-1` | Form or pop-up | GST registration / Add GST registration / Branch / Add branch | when opened | setup.tsx:55 |
| `GS01-2` | Box | GST registrations | always | setup.tsx:70 |
| `GS01-3` | Box | Branches | always | setup.tsx:73 |
| `IMP1` | Screen | **Import Data** (Setup) | menu or Ctrl K |  |
| `IMP1-1` | Box | What to Import | always | imports.tsx:53 |
| `IMP1-2` | Box | Result / Preview … | only sometimes | imports.tsx:62 |
| `IMP1-3` | Box | Earlier Imports | always | imports.tsx:71 |
| `MIG1` | Screen | **Move from Tally or Busy** (Setup) | menu or Ctrl K |  |
| `MIG1-1` | Box | From Which Software | always | migrate.tsx:49 |
| `MIG1-2` | Box | What Will Come In | only sometimes | migrate.tsx:60 |
| `MIG1-3` | Box | Result / Vouchers … | only sometimes | migrate.tsx:73 |
| `MIG1-4` | Box | Earlier Moves | always | migrate.tsx:83 |
| `EXP1` | Screen | **Export Data** (Setup) | menu or Ctrl K |  |
| `EXP1-1` | Box | What to Export | always | exports.tsx:25 |
| `BK01` | Screen | **Backup and Restore** (Setup) | menu or Ctrl K |  |
| `BK01-1` | Box | Restored | only sometimes | backups.tsx:25 |
| `BK01-2` | Box | Backups of This Company | always | backups.tsx:27 |
| `BK01-3` | Box | Restore From a File | always | backups.tsx:33 |
| `AU01` | Screen | **Edit Log** (Setup) | menu or Ctrl K |  |
| `USR1` | Screen | **Users** (Users and Access) | menu or Ctrl K |  |
| `USR1-1` | Form or pop-up | ‹name› / New user | when opened | access.tsx:66 |
| `USR2` | Screen | **Permission Profiles** (Users and Access) | menu or Ctrl K |  |
| `USR2-1` | Box | Permission Profiles | only sometimes | access.tsx:146 |
| `USR2-2` | Box | System Roles | only sometimes | access.tsx:151 |
| `USR2-3` | Form or pop-up | ‹name› | when opened | access.tsx:155 |
| `USR2-4` | Form or pop-up | ‹name› / New permission profile | when opened | access.tsx:158 |
| `USR3` | Screen | **External Users** (Users and Access) | menu or Ctrl K |  |
| `USR3-1` | Box | CAs, Auditors and Other Outside Logins | always | access.tsx:184 |
| `USR3-2` | Box | Supplier Portal Logins | always | access.tsx:194 |
| `USR3-3` | Box | Customer Portal Links | always | access.tsx:199 |
| `USR3-4` | Box | Dealer Order Links | always | access.tsx:203 |
| `USR3-5` | Box | Supplier Registration Links | always | access.tsx:208 |
| `USR4` | Screen | **Sessions and Sign-ins** (Users and Access) | menu or Ctrl K |  |
| `USR4-1` | Box | Signed In Now | always | access.tsx:226 |
| `USR4-2` | Box | Sign-in Attempts | always | access.tsx:230 |
| `USR5` | Screen | **Access Review** (Users and Access) | menu or Ctrl K |  |
| `USR5-1` | Box | Who Can Do What | always | access.tsx:249 |
| `US02` | Screen | **Company Users** (Users and Access) | menu or Ctrl K |  |
| `US02-1` | Form or pop-up | Waiting to Accept | when opened | practice.tsx:52 |
| `US02-2` | Box | Give Access | always | practice.tsx:54 |
| `US01` | Screen | **Roles** (Users and Access) | menu or Ctrl K |  |
| `US01-1` | Box | GST states (‹length›) | only sometimes | settings.tsx:43 |
| `US01-2` | Box | GST rates (‹length›) | only sometimes | settings.tsx:44 |
| `US01-3` | Box | Units, UQC (‹length›) | only sometimes | settings.tsx:45 |
| `US01-4` | Box | Mail Server … | always | mail.tsx:37 |
| `US01-5` | Box | Automatic Sending | always | mail.tsx:49 |
| `US01-6` | Box | Invoice Email Wording | always | mail.tsx:55 |
| `US01-7` | Box | Send a Test | always | mail.tsx:62 |
| `US01-8` | Box | WhatsApp | always | mail.tsx:65 |
| `PW01` | Screen | **Change Password** (Users and Access) | menu or Ctrl K |  |
| `CA01` | Screen | **My Clients** (Practice) | menu or Ctrl K |  |
| `CA01-1` | Box | Invitations | only sometimes | practice.tsx:18 |

## Home

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `APP2` | Screen | **Switch App (Alt+A)** (Launch Pad) | Press Alt+A on any screen |  |

## Outside the menus

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `LGN1` | Screen | **Sign In and First-time Setup** (Sign in) | Open Numera when signed out |  |
| `LGN1-1` | Box | Set up Numera on this computer | always | login.tsx:27 |
| `LGN1-2` | Box | Sign in to … | always | login.tsx:66 |
| `CPT1` | Screen | **Customer Portal (customer's page)** (Portals) | Open a portal link from PRT1 |  |
| `CPT1-1` | Box | Bills Due | always | portal.tsx:31 |
| `CPT1-2` | Box | Payments You Told Us About | only sometimes | portal.tsx:41 |
| `CPT1-3` | Box | Invoices | always | portal.tsx:43 |
| `CPT1-4` | Form or pop-up | Tax Invoice ‹number›· … | when opened | portal.tsx:45 |
| `CPT1-5` | Box | Statement from … | always | portal.tsx:49 |
| `CPT1-6` | Box | Your Subscriptions | always | subsportal.tsx:28 |
| `CPT1-7` | Box | Your Requests | only sometimes | subsportal.tsx:49 |
| `CPT1-8` | Box | Equipment on Hire | always | rentpublic.tsx:74 |
| `CPT1-9` | Box | Your Hire Requests | only sometimes | rentpublic.tsx:95 |
| `CPT2` | Screen | **Customer Portal (signed-in customer)** (Portals) | Open #/customer and sign in (invite from CPU1) |  |
| `CPT2-T1` | Tab | (one tab for each filter(([k]) => show(k))) |  | customerapp.tsx:57 |
| `CPT2-1` | Box | Sign In | always | customerapp.tsx:69 |
| `CPT2-2` | Box | To Do | always | customerapp.tsx:80 |
| `CPT2-3` | Box | What You Owe by Age | always | customerapp.tsx:82 |
| `CPT2-4` | Box | Recent Entries | always | customerapp.tsx:84 |
| `CPT2-5` | Form or pop-up | Tax Invoice / ‹type› ‹number›· … | when opened | customerapp.tsx:99 |
| `CPT2-6` | Box | Your Subscriptions | always | subsportal.tsx:28 |
| `CPT2-7` | Box | Your Requests | only sometimes | subsportal.tsx:49 |
| `CPT2-8` | Box | Equipment on Hire | always | rentpublic.tsx:74 |
| `CPT2-9` | Box | Your Hire Requests | only sometimes | rentpublic.tsx:95 |
| `CPT2-16` | Form or pop-up | Test Payment ‹number› | when opened | customerapp.tsx:132 |
| `CPT2-17` | Form or pop-up | Choose What to Pay | when opened | customerapp.tsx:135 |
| `CPT2-18` | Box | Payments Made Here | only sometimes | customerapp.tsx:142 |
| `CPT2-19` | Box | Statement of Account | always | customerapp.tsx:148 |
| `CPT2-20` | Box | Payments We Received | only sometimes | customerapp.tsx:155 |
| `CPT2-21` | Form or pop-up | Quotation ‹number›· … | when opened | customerapp.tsx:167 |
| `CPT2-22` | Box | Quotations | only sometimes | customerapp.tsx:175 |
| `CPT2-23` | Form or pop-up | Order Again from ‹number› | when opened | customerapp.tsx:178 |
| `CPT2-24` | Box | Your Orders | only sometimes | customerapp.tsx:182 |
| `CPT2-25` | Box | Reorder Requests | only sometimes | customerapp.tsx:186 |
| `CPT2-26` | Box | Please Confirm Your Balance (one box for each: .1, .2 ...) | always | customerapp.tsx:200 |
| `CPT2-27` | Form or pop-up | TDS Certificates (Form 16A) | when opened | customerapp.tsx:205 |
| `CPT2-28` | Box | Documents | always | customerapp.tsx:218 |
| `CPT2-29` | Form or pop-up | ‹number›· ‹bill name›· ‹reason name› … | when opened | customerapp.tsx:231 |
| `CPT2-30` | Box | Disputes | always | customerapp.tsx:236 |
| `CPT2-31` | Form or pop-up | Raise a Ticket | when opened | customerapp.tsx:246 |
| `CPT2-32` | Form or pop-up | ‹number›· ‹subject› | when opened | customerapp.tsx:249 |
| `CPT2-33` | Box | Your Tickets | always | customerapp.tsx:253 |
| `CPT2-34` | Box | Change Password | always | customerapp.tsx:263 |
| `CPT2-35` | Box | People of ‹customer› | always | customerapp.tsx:266 |
| `CIV1` | Screen | **Customer Portal invite (set password)** (Portals) | Open an invite link made in CPU1 |  |
| `CIV1-1` | Form or pop-up | Set Your Password | when opened | customerapp.tsx:38 |
| `SPT1` | Screen | **Supplier Portal (supplier's page)** (Portals) | Open a vendor's own page link from VE01 |  |
| `SPT1-1` | Form or pop-up | Send an Invoice | when opened | vendors.tsx:28 |
| `SPT1-2` | Box | Invoices You Sent | only sometimes | vendors.tsx:37 |
| `SPT1-3` | Box | Bills Not Yet Paid | always | vendors.tsx:40 |
| `SPT1-4` | Box | Purchase Orders | always | vendors.tsx:44 |
| `SPT1-5` | Box | Bills Booked by ‹company› | always | vendors.tsx:47 |
| `SPT1-6` | Box | Payments Made to You | always | vendors.tsx:49 |
| `SPT1-7` | Box | Your Documents | always | vendors.tsx:51 |
| `SQT1` | Screen | **Supplier's Quote Page (RFQ link)** (Portals) | Open a supplier quote link from RFQ1 |  |
| `SQT1-1` | Box | Terms | only sometimes | sourcing.tsx:192 |
| `SQT1-2` | Box | Your Rates (before GST) | always | sourcing.tsx:193 |
| `DPT1` | Screen | **Dealer Portal (dealer's page)** (Portals) | Open a dealer's own page link from DLR1 |  |
| `DPT1-1` | Box | Your Account | always | dealers.tsx:259 |
| `DPT1-2` | Box | Place an Order (rates before GST) | always | dealers.tsx:260 |
| `DPT1-3` | Box | Your Schemes | only sometimes | dealers.tsx:265 |
| `DPT1-4` | Form or pop-up | Report Your Sales | when opened | dealers.tsx:268 |
| `DPT1-5` | Box | Your Recent Orders | always | dealers.tsx:273 |
| `DPT1-6` | Box | Open Bills | always | dealerplus.tsx:243 |
| `DPT1-7` | Box | Tell Us You Have Paid | always | dealerplus.tsx:245 |
| `DPT1-8` | Box | Send Goods Back | always | dealerplus.tsx:252 |
| `DPT1-9` | Box | Your Statement | always | dealerplus.tsx:259 |
| `VSP1` | Screen | **Vendor Portal (supplier's sign-in and pages)** (Portals) | Open #/vendor, or Open Vendor Sign-in in VPL1 |  |
| `VSP1-1` | Box | Sign In | always | vendorportal.tsx:188 |
| `VSP1-2` | Box | To Do | always | vendorportal.tsx:199 |
| `VSP1-3` | Form or pop-up | Order ‹number› | when opened | vendorportal.tsx:212 |
| `VSP1-4` | Form or pop-up | Dispatch Against ‹number› | when opened | vendorportal.tsx:216 |
| `VSP1-5` | Box | Purchase Orders | always | vendorportal.tsx:222 |
| `VSP1-6` | Form or pop-up | Dispatch Notices | when opened | vendorportal.tsx:229 |
| `VSP1-7` | Form or pop-up | Send an Invoice | when opened | vendorportal.tsx:390 |
| `VSP1-8` | Box | Bills in Our Books | always | vendorportal.tsx:395 |
| `VSP1-9` | Box | Invoices You Sent | always | vendorportal.tsx:399 |
| `VSP1-10` | Box | Payments and Remittance Advice | always | vendorportal.tsx:407 |
| `VSP1-11` | Box | Please Confirm Your Balance (one box for each: .1, .2 ...) | always | vendorportal.tsx:418 |
| `VSP1-12` | Form or pop-up | Ask a Question | when opened | vendorportal.tsx:433 |
| `VSP1-13` | Form or pop-up | ‹number›· ‹subject› | when opened | vendorportal.tsx:437 |
| `VSP1-14` | Form or pop-up | Change … | when opened | vendorportal.tsx:461 |
| `VSP1-15` | Box | Details With Us | always | vendorportal.tsx:469 |
| `VSP1-16` | Box | Changes Asked | only sometimes | vendorportal.tsx:473 |
| `VSP1-17` | Form or pop-up | Your Team's Logins | when opened | vendorportal.tsx:474 |
| `VSP1-18` | Box | Documents Asked | always | vendorportal.tsx:449 |
| `VSP1-19` | Box | Documents With Us | always | vendorportal.tsx:453 |
| `VSP1-20` | Box | Orders You Can Bill | always | vendorportal.tsx:247 |
| `VSP1-21` | Form or pop-up | Invoice on … / Send an E-invoice | when opened | vendorportal.tsx:252 |
| `VSP1-22` | Box | Invoices Raised Here | always | vendorportal.tsx:263 |
| `VSP1-23` | Box | Tenders for You | always | vendorportal.tsx:284 |
| `VSP1-24` | Form or pop-up | ‹number›: ‹title› | when opened | vendorportal.tsx:290 |
| `VSP1-25` | Form or pop-up | Questions | when opened | vendorportal.tsx:309 |
| `VSP1-26` | Box | Auctions for You | always | vendorportal.tsx:325 |
| `VSP1-27` | Form or pop-up | ‹number›: ‹title› | when opened | vendorportal.tsx:329 |
| `VSP1-28` | Box | Payments Scheduled | only sometimes | vendorportal.tsx:404 |
| `VSP1-29` | Box | Get Paid Early | always | vendorportal.tsx:351 |
| `VSP1-30` | Box | Your Requests | only sometimes | vendorportal.tsx:358 |
| `VSP1-31` | Box | My Performance | always | vendorportal.tsx:368 |
| `VSP1-32` | Box | Corrective Action Requests | always | vendorportal.tsx:372 |
| `VSP1-33` | Box | Announcements | only sometimes | vendorportal.tsx:197 |
| `VSP1-34` | Box | Debit Notes | only sometimes | vendorportal.tsx:381 |
| `DAA1` | Screen | **Dealer Application (applicant's page)** (Portals) | Open the application link made in DAP1 |  |
| `DAA1-1` | Box | Your Firm | always | dealerplus.tsx:222 |
| `DAA1-2` | Box | Bank Account for Refunds and Schemes | always | dealerplus.tsx:227 |
| `DAA1-3` | Box | Documents (PDF or photo, up to 2 MB each) | always | dealerplus.tsx:229 |
| `VIN1` | Screen | **Vendor Portal invitation (set password)** (Portals) | Open the link made by Invite Supplier in VPL1 |  |
| `VIN1-1` | Form or pop-up | Set Your Password | when opened | vendorportal.tsx:165 |
| `ENQ1` | Screen | **Campaign enquiry form** (Portals) | Open the link made by Form Link in CPN1 |  |
| `ENQ1-1` | Form or pop-up | Your Enquiry | when opened | crmplus.tsx:206 |
| `SRG1` | Screen | **Supplier Registration (supplier's page)** (Portals) | Open the registration or invite link made in VRL1 |  |
| `SRG1-1` | Box | Your Firm | always | vms.tsx:661 |
| `SRG1-2` | Box | Tax and MSME | always | vms.tsx:665 |
| `SRG1-3` | Box | What You Supply | always | vms.tsx:667 |
| `SRG1-4` | Box | Bank Account for Payments | always | vms.tsx:670 |
| `SRG1-5` | Box | Documents (PDF or photo, up to 2 MB each) | always | vms.tsx:672 |
| `SRG1-6` | Box | Declarations | always | vms.tsx:675 |
| `SRG1-7` | Box | Application ‹number› Sent | always | vms.tsx:688 |
| `ABP1` | Screen | **Appointment Booking Page (customer's page)** (Portals) | Open the booking page link from ADB1 or ASE1: #/book/<key> |  |
| `ABP1-1` | Box | What For | always | booking.tsx:56 |
| `ABP1-2` | Form or pop-up | When | when opened | booking.tsx:61 |
| `ABP1-3` | Form or pop-up | Your Details | when opened | booking.tsx:70 |
| `ABP1-5` | Box | Pay … | always | booking.tsx:23 |
| `ABP1-6` | Box | Booking ‹number› | always | booking.tsx:48 |
| `AMB1` | Screen | **My Booking (customer's link)** (Portals) | Open the customer link on a booking (ABK1): #/my-booking/<token> |  |
| `AMB1-1` | Box | ‹type› | always | booking.tsx:99 |
| `AMB1-2` | Box | Move To | only sometimes | booking.tsx:110 |
| `AMB1-3` | Form or pop-up | Cancel This Booking? | when opened | booking.tsx:115 |
| `AMB1-5` | Box | Pay … | always | booking.tsx:23 |
| `RBP1` | Screen | **Equipment Hire Request Page (customer's page)** (Portals) | Open the public booking page link from RRQ1: #/rent-book/<key> |  |
| `RBP1-1` | Form or pop-up | When | when opened | rentpublic.tsx:34 |
| `RBP1-2` | Form or pop-up | What You Need | when opened | rentpublic.tsx:37 |
| `RBP1-3` | Form or pop-up | Your Details and Site | when opened | rentpublic.tsx:44 |
| `SSP1` | Screen | **Subscription Sign-up Page (customer's page)** (Portals) | Open a sign-up page link from SSG1 |  |
| `SSP1-1` | Form or pop-up | Choose a Plan | when opened | subsportal.tsx:67 |
| `SSP1-2` | Form or pop-up | Your Business | when opened | subsportal.tsx:71 |
| `SRS1` | Screen | **Supplier Application Status (supplier's page)** (Portals) | Open the status link shown after registering |  |
| `SRS1-1` | Box | Your Firm | always | vms.tsx:661 |
| `SRS1-2` | Box | Tax and MSME | always | vms.tsx:665 |
| `SRS1-3` | Box | What You Supply | always | vms.tsx:667 |
| `SRS1-4` | Box | Bank Account for Payments | always | vms.tsx:670 |
| `SRS1-5` | Box | Documents (PDF or photo, up to 2 MB each) | always | vms.tsx:672 |
| `SRS1-6` | Box | Declarations | always | vms.tsx:675 |
| `SRS1-7` | Box | Status | always | vms.tsx:705 |
| `CNS1` | Screen | **Console: Overview** (Console (Numera staff)) | Open #/console/CNS1 (staff sign-in), or Console at the top right |  |
| `CNS1-1` | Box | Ending within 7 days | always | console.tsx:79 |
| `CNS1-2` | Box | Module use (companies with it on) | always | console.tsx:83 |
| `CNS1-3` | Box | Recent changes | always | console.tsx:85 |
| `CNS1-9` | Box | Numera Console | always | console.tsx:42 |
| `CNS2` | Screen | **Console: Customers** (Console (Numera staff)) | Open #/console/CNS2 (staff sign-in), or Console at the top right |  |
| `CNS2-1` | Box | Customers | always | console.tsx:109 |
| `CNS2-2` | Box | ‹name› is ready | always | console.tsx:136 |
| `CNS2-3` | Box | New Customer | always | console.tsx:140 |
| `CNS2-11` | Box | New password | only sometimes | console.tsx:183 |
| `CNS2-12` | Form or pop-up | Customer details | when opened | console.tsx:184 |
| `CNS2-13` | Box | Subscription | always | console.tsx:192 |
| `CNS2-14` | Box | Companies | always | console.tsx:211 |
| `CNS2-15` | Box | Users | always | console.tsx:224 |
| `CNS2-16` | Box | Demo | only sometimes | console.tsx:232 |
| `CNS2-17` | Box | Changes to this customer | always | console.tsx:234 |
| `CNS3` | Screen | **Console: Companies** (Console (Numera staff)) | Open #/console/CNS3 (staff sign-in), or Console at the top right |  |
| `CNS3-1` | Box | Companies | always | console.tsx:258 |
| `CNS4` | Screen | **Console: Module Activation** (Console (Numera staff)) | Open #/console/CNS4 (staff sign-in), or Console at the top right |  |
| `CNS4-1` | Box | Companies and modules | always | console.tsx:301 |
| `CNS4-2` | Box | What will change | only sometimes | console.tsx:320 |
| `CNS5` | Screen | **Console: Plans and Subscriptions** (Console (Numera staff)) | Open #/console/CNS5 (staff sign-in), or Console at the top right |  |
| `CNS5-1` | Form or pop-up | New plan / ‹name› | when opened | console.tsx:341 |
| `CNS5-2` | Box | Plans | always | console.tsx:353 |
| `CNS5-3` | Box | Subscriptions | always | console.tsx:357 |
| `CNS6` | Screen | **Console: Trials** (Console (Numera staff)) | Open #/console/CNS6 (staff sign-in), or Console at the top right |  |
| `CNS6-1` | Box | Trials | always | console.tsx:376 |
| `CNS7` | Screen | **Console: Demos** (Console (Numera staff)) | Open #/console/CNS7 (staff sign-in), or Console at the top right |  |
| `CNS7-1` | Box | Demo ready | only sometimes | console.tsx:399 |
| `CNS7-2` | Form or pop-up | New demo | when opened | console.tsx:400 |
| `CNS7-3` | Box | Demos | always | console.tsx:409 |
| `CNS7-4` | Box | Demo companies | always | console.tsx:417 |
| `CNS8` | Screen | **Console: Console Log** (Console (Numera staff)) | Open #/console/CNS8 (staff sign-in), or Console at the top right |  |
| `CNS8-1` | Box | Changes | always | console.tsx:431 |
| `MSV1` | Screen | **Survey (marketing)** (Public pages) | Survey link from a campaign email, QR code or shared link: #/survey/<token> |  |
| `MSV1-1` | Form or pop-up | ‹title› | when opened | marketing.tsx:614 |
| `MSV1-2` | Box | Not Available | only sometimes | marketing.tsx:613 |
| `MSV1-3` | Box | Thank You | only sometimes | marketing.tsx:613 |
| `MSV1-4` | Box | Closed | only sometimes | marketing.tsx:613 |
| `MSF1` | Screen | **Sign-up form (marketing)** (Public pages) | Sign-up form link, QR code or website embed: #/signup/<token> |  |
| `MSF1-1` | Form or pop-up | ‹title› | when opened | marketing.tsx:630 |
| `MSF1-2` | Box | Not Available | only sometimes | marketing.tsx:629 |
| `MSF1-3` | Box | Thank You | only sometimes | marketing.tsx:629 |
| `MSF1-4` | Box | Closed | only sometimes | marketing.tsx:629 |
| `MSC1` | Screen | **Confirm email (marketing double opt-in)** (Public pages) | Link in the confirmation email after a sign-up: #/confirm/<token> |  |
| `MSC1-1` | Box | Confirm Your Email | only sometimes | marketing.tsx:644 |
| `MSC1-2` | Box | Link Not Valid | only sometimes | marketing.tsx:643 |
| `MSC1-3` | Box | Confirmed | only sometimes | marketing.tsx:643 |
| `WPY1` | Screen | **Pay by link (WhatsApp payment page)** (Public pages) | Payment link sent on WhatsApp from WAP1: #/pay/<token> |  |
| `WPY1-1` | Form or pop-up | Pay … | when opened | whatsapp.tsx:485 |
| `WPY1-2` | Box | Link Not Valid | only sometimes | whatsapp.tsx:484 |
| `WPY1-3` | Box | Thank You | only sometimes | whatsapp.tsx:484 |
| `UNS1` | Screen | **Unsubscribe (marketing)** (Public pages) | Unsubscribe link at the foot of a marketing email: #/unsubscribe/<token> |  |
| `UNS1-1` | Form or pop-up | Stop Messages from ‹company› | when opened | marketing.tsx:656 |
| `UNS1-2` | Box | Link Not Valid | only sometimes | marketing.tsx:655 |
| `UNS1-3` | Box | Done | only sometimes | marketing.tsx:655 |
| `HLR1` | Screen | **Rate Your Ticket (customer's rating page)** (Portals) | Resolve a ticket, then Rating Link on it (also e-mailed when e-mail replies are on) |  |
| `HLR1-1` | Box | Your Rating | always | helpcentre.tsx:87 |
| `HLP1` | Screen | **Help Centre (customers' page)** (Portals) | Open the help centre link made in HDP1 |  |
| `HLP1-1` | Box | Answers | always | helpcentre.tsx:40 |
| `HLP1-2` | Form or pop-up | Raise a Ticket | when opened | helpcentre.tsx:32 |
| `HLM1` | Screen | **My Tickets (customer contact's page)** (Portals) | Open a customer link made in HDP1 or Portal Link on a ticket |  |
| `HLM1-1` | Box | Tickets | always | helpcentre.tsx:73 |
| `HLM1-2` | Form or pop-up | ‹number›· ‹subject› | when opened | helpcentre.tsx:67 |
| `HLM1-3` | Form or pop-up | New Ticket | when opened | helpcentre.tsx:63 |

## Every screen

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `TOP1-1` | Form or pop-up | Search results (Ctrl K) |  | shell/Shell.tsx |
| `TOP1-2` | Form or pop-up | Keyboard Shortcuts (F1) |  | shell/Shell.tsx |
| `TOP1-3` | Form or pop-up | Alerts (bell) |  | shell/Shell.tsx |
| `TOP1-4` | Form or pop-up | Select Company (switch company) |  | shell/Shell.tsx |

## Phone app (#/m)

| No. | Kind | Name | Shows | Source |
|---|---|---|---|---|
| `MHM1` | Screen | **Home tab** (Phone app) |  | mobile.tsx |
| `MAP1` | Screen | **Approve tab** (Phone app) |  | mobile.tsx |
| `MAD1` | Screen | **Add tab** (Phone app) |  | mobile.tsx |
| `MAD1-T1` | Tab | Add: Sale |  | mobile.tsx |
| `MAD1-T2` | Tab | Add: Money In |  | mobile.tsx |
| `MAD1-T3` | Tab | Add: Money Out |  | mobile.tsx |
| `MAD1-T4` | Tab | Add: Bill Photo |  | mobile.tsx |
| `MLD1` | Screen | **Leads tab** (Phone app) |  | mobile.tsx |
| `MST1` | Screen | **Stock tab** (Phone app) |  | mobile.tsx |
| `MGT1` | Screen | **Gate tab** (Phone app) |  | mobile.tsx |
| `MHR1` | Screen | **Hire tab (rental yard and drivers)** (Phone app) |  | mobile.tsx |
| `MHR1-1` | Form or pop-up | Deliver or Take Back |  | mobile.tsx |
| `MHR1-2` | Form or pop-up | Pickups Asked |  | mobile.tsx |
| `MHR1-3` | Form or pop-up | To Deliver |  | mobile.tsx |
| `MHR1-4` | Form or pop-up | On Site |  | mobile.tsx |
| `MAK1` | Screen | **Ask tab** (Phone app) |  | mobile.tsx |
| `MME1` | Screen | **Me tab** (Phone app) |  | mobile.tsx |
| `MME1-1` | Form or pop-up | Apply for Leave |  | mobile.tsx |
| `MME1-2` | Form or pop-up | Payslip |  | mobile.tsx |
| `MME1-3` | Form or pop-up | New Expense Claim |  | mobile.tsx |
| `MME1-4` | Form or pop-up | New Trip |  | mobile.tsx |
| `MME1-5` | Form or pop-up | Claim for Trip |  | mobile.tsx |
| `MME1-6` | Form or pop-up | Correct Attendance |  | mobile.tsx |
| `MME1-7` | Form or pop-up | Letter |  | mobile.tsx |
| `MME1-8` | Form or pop-up | Resign |  | mobile.tsx |
| `MME1-9` | Form or pop-up | My Resignation |  | mobile.tsx |
| `MDV1` | Screen | **Drive tab (drivers)** (Phone app) |  | mobile.tsx |
| `MDV1-1` | Form or pop-up | Daily Vehicle Check |  | mobile.tsx |
| `MDV1-2` | Form or pop-up | Start Trip |  | mobile.tsx |
| `MDV1-3` | Form or pop-up | Trip Expense |  | mobile.tsx |
| `MDV1-4` | Form or pop-up | End Trip |  | mobile.tsx |
| `MDV1-5` | Form or pop-up | Fuel Fill |  | mobile.tsx |
| `MDV1-6` | Form or pop-up | Report a Problem |  | mobile.tsx |
| `MCO1` | Screen | **Choose Company** (Phone app) |  | mobile.tsx |
