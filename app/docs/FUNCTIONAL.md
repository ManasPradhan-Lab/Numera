# Numera — Functional specification

What each module does, for whom, and the rules it follows, arranged as one numbered feature tree. The same numbers are used in the technical design and the user stories. Each feature's text is its spec (`docs/specs/<ID>.md`), written from the rules as built and tested.

Status: **Done** = built and signed off by a CA · **Built** = spec, tables, API, screen and passing tests all proven by the app, waiting for CA review · **In progress (n%)** = some steps proven (what is missing is named) · **Not started**. Status is worked out from the code each time these documents are made, never typed by hand (the same rules as the Build Progress screen BP01).

Last made: 15-Dec-2026, from `main` at 5b4691b (2026-12-15). **13 of 433 features built** (71.4% overall). Release notes: `docs/RELEASES.md`.

## Feature tree

- [0 The product](#f-0)
- [1 Accounting](#f-1) — 1 of 62 built
  - [1.1 Accounting](#f-1-1) — 1 of 26 built
    - [1.1.1 Indian chart of accounts and groups](#f-acc-01) · [1.1.2 All voucher types](#f-acc-02) · [1.1.3 Keyboard-first fast entry](#f-acc-03) · [1.1.4 Multi-branch and multi-GSTIN](#f-acc-04) · [1.1.5 Cost centres and dimensions](#f-acc-05) · [1.1.6 Bank feeds and auto-reconciliation](#f-acc-06) · [1.1.7 Receivables and payables ageing](#f-acc-07) · [1.1.8 Cheque printing and post-dated cheques](#f-acc-08) · [1.1.9 Interest on overdue amounts](#f-acc-09) · [1.1.10 Budgets](#f-acc-10) · [1.1.11 Multi-currency](#f-acc-11) · [1.1.12 Recurring journals and deferred revenue/expense](#f-acc-12) · [1.1.13 Year-end closing and lock dates](#f-acc-13) · [1.1.14 Schedule III financial statements](#f-acc-14) · [1.1.15 Bill-wise details and pending bills](#f-acc-15) · [1.1.16 Optional, memo, reversing and post-dated vouchers](#f-acc-16) · [1.1.17 Voucher templates (voucher classes)](#f-acc-17) · [1.1.18 Separate voucher number series](#f-acc-18) · [1.1.19 Cost categories and job costing](#f-acc-19) · [1.1.20 Bank reconciliation statement and cheque register](#f-acc-20) · [1.1.21 e-Payments from books](#f-acc-21) · [1.1.22 Ratio analysis, cash flow and funds flow](#f-acc-22) · [1.1.23 Scenario and what-if reports](#f-acc-23) · [1.1.24 Exception reports and data verification](#f-acc-24) · [1.1.25 Books and trial balance](#f-acc-25) · [1.1.26 Settle oldest bills first](#f-flw-06)
  - [1.2 GST compliance](#f-1-2) — 0 of 20 built
    - [1.2.1 GSTR-1 and GSTR-1A](#f-gst-01) · [1.2.2 GSTR-3B](#f-gst-02) · [1.2.3 IMS actions](#f-gst-03) · [1.2.4 GSTR-2B reconciliation](#f-gst-04) · [1.2.5 ITC tracking and blocked credit](#f-gst-05) · [1.2.6 Reverse charge](#f-gst-06) · [1.2.7 Composition scheme](#f-gst-07) · [1.2.8 GSTR-9 annual return data](#f-gst-08) · [1.2.9 GSTIN validation and status check](#f-gst-09) · [1.2.10 GST notice tracking](#f-gst-10) · [1.2.11 QRMP and IFF support](#f-gst-11) · [1.2.12 Return JSON and Excel export](#f-gst-12) · [1.2.13 GST data-quality check](#f-gst-13) · [1.2.14 IRN and signed QR through GSP](#f-gst-14) · [1.2.15 Bulk e-invoice](#f-gst-15) · [1.2.16 e-invoice cancellation](#f-gst-16) · [1.2.17 e-way bill Part A and B](#f-gst-17) · [1.2.18 Vehicle update and validity extension](#f-gst-18) · [1.2.19 30-day IRP reporting alert](#f-gst-19) · [1.2.20 e-invoice practice mode](#f-gst-20)
  - [1.3 TDS/TCS](#f-1-3) — 0 of 6 built
    - [1.3.1 TDS on bills and payments (Income Tax Act 2025)](#f-tds-01) · [1.3.2 TCS](#f-tds-02) · [1.3.3 Form 140 and 131 data, FVU file](#f-tds-03) · [1.3.4 Lower-deduction certificates](#f-tds-04) · [1.3.5 Per-party threshold tracking](#f-tds-05) · [1.3.6 PAN checks and higher rate without PAN](#f-tds-06)
  - [1.4 Fixed assets](#f-1-4) — 0 of 2 built
    - [1.4.1 Asset register](#f-fa-01) · [1.4.2 Depreciation (Companies Act and Income Tax)](#f-fa-02)
  - [1.5 Bank feeds and UPI](#f-1-5) — 0 of 8 built
    - [1.5.1 Bank connections and statement imports](#f-bfu-01) · [1.5.2 Account Aggregator consents and data](#f-bfu-02) · [1.5.3 Narrations and bank rules](#f-bfu-03) · [1.5.4 UPI IDs, collections, link and QR](#f-bfu-04) · [1.5.5 Payment gateway settlements](#f-bfu-05) · [1.5.6 Feed lines and posting](#f-bfu-06) · [1.5.7 Balance checks and alerts](#f-bfu-07) · [1.5.8 Bank feeds dashboard and module](#f-bfu-08)
- [2 Compliance](#f-2) — 0 of 18 built
  - [2.1 Licences and renewals](#f-2-1) — 0 of 8 built
    - [2.1.1 Licence register and ready Indian licence kinds](#f-lic-01) · [2.1.2 Expiry status, reminders, escalation, calendar and alerts](#f-lic-02) · [2.1.3 Document vault per licence and renewal](#f-lic-03) · [2.1.4 Renewal workflow with history](#f-lic-04) · [2.1.5 Fees and late fees to the books, prepaid spread](#f-lic-05) · [2.1.6 Conditions and licence returns](#f-lic-06) · [2.1.7 Inspections, notices and penalties](#f-lic-07) · [2.1.8 Dashboard, fees report and module](#f-lic-08)
  - [2.2 Labour law compliance](#f-2-2) — 0 of 10 built
    - [2.2.1 Establishments, settings and applicability](#f-lbr-01) · [2.2.2 Employee labour details](#f-lbr-02) · [2.2.3 State minimum wages and the pay check](#f-lbr-03) · [2.2.4 Statutory registers from HR and payroll](#f-lbr-04) · [2.2.5 Contract labour (principal employer duties)](#f-lbr-05) · [2.2.6 Bonus](#f-lbr-06) · [2.2.7 Gratuity register and liability](#f-lbr-07) · [2.2.8 Maternity benefit](#f-lbr-08) · [2.2.9 Accidents, inspections and labour returns](#f-lbr-09) · [2.2.10 Labour code checks and dashboard](#f-lbr-10)
- [3 Finance](#f-3) — 0 of 29 built
  - [3.1 Treasury](#f-3-1) — 0 of 4 built
    - [3.1.1 Loans and credit limits](#f-try-01) · [3.1.2 Drawing power and stock statement](#f-try-02) · [3.1.3 Letters of credit and bank guarantees](#f-try-03) · [3.1.4 Deposits and investments](#f-try-04)
  - [3.2 Costing and MIS](#f-3-2) — 0 of 3 built
    - [3.2.1 Standard costing and variances](#f-cst-01) · [3.2.2 Plant and product profitability](#f-cst-02) · [3.2.3 Board MIS pack](#f-cst-03)
  - [3.3 Internal audit](#f-3-3) — 0 of 3 built
    - [3.3.1 Risks and controls (IFC)](#f-ia-01) · [3.3.2 CARO 2020 checklist](#f-ia-02) · [3.3.3 Duties check and audit queries](#f-ia-03)
  - [3.4 Company secretarial](#f-3-4) — 0 of 2 built
    - [3.4.1 Meetings and minutes](#f-cs-01) · [3.4.2 Statutory registers and MCA filings](#f-cs-02)
  - [3.5 Documents](#f-3-5) — 0 of 2 built
    - [3.5.1 Document vault with expiry](#f-doc-01) · [3.5.2 Document approvals](#f-doc-02)
  - [3.6 Capex projects](#f-3-6) — 0 of 1 built
    - [3.6.1 Capex projects](#f-cpx-01)
  - [3.7 TReDS](#f-3-7) — 0 of 7 built
    - [3.7.1 Platforms and parties](#f-trd-01) · [3.7.2 Factoring units from open invoices](#f-trd-02) · [3.7.3 Financier bids and the best one](#f-trd-03) · [3.7.4 Financing posted without recourse](#f-trd-04) · [3.7.5 Supplier units: accept and pay](#f-trd-05) · [3.7.6 Dues, calendar and alerts](#f-trd-06) · [3.7.7 TReDS dashboard and invoices worth discounting](#f-trd-07)
  - [3.8 Loans and subsidies](#f-3-8) — 0 of 7 built
    - [3.8.1 Subsidy and incentive claims](#f-lns-01) · [3.8.2 Subsidy accounting](#f-lns-02) · [3.8.3 Interest subvention from the loan](#f-lns-03) · [3.8.4 PMEGP margin money](#f-lns-04) · [3.8.5 Credit guarantees and fees](#f-lns-05) · [3.8.6 Loan applications](#f-lns-06) · [3.8.7 Conditions, calendar, alerts, dashboard](#f-lns-07)
- [4 Sales](#f-4) — 1 of 78 built
  - [4.1 Sales and billing](#f-4-1) — 1 of 23 built
    - [4.1.1 Quotations and sales orders](#f-sal-01) · [4.1.2 Delivery challans](#f-sal-02) · [4.1.3 GST invoice, bill of supply, export invoice](#f-sal-03) · [4.1.4 Credit and debit notes](#f-sal-04) · [4.1.5 Recurring invoices](#f-sal-05) · [4.1.6 Price lists and customer-wise rates](#f-sal-06) · [4.1.7 Schemes, discounts and free quantity](#f-sal-07) · [4.1.8 Credit limit check](#f-sal-08) · [4.1.9 UPI QR and payment links](#f-sal-09) · [4.1.10 WhatsApp and email sharing](#f-sal-10) · [4.1.11 Custom invoice templates](#f-sal-11) · [4.1.12 Salesman, beat and commission](#f-sal-12) · [4.1.13 Customer portal](#f-sal-13) · [4.1.14 Digital signature on invoices](#f-sal-14) · [4.1.15 Collections dashboard](#f-sal-15) · [4.1.16 Field and van sales: beats, outlet calls, van stock, collections on mobile](#f-sal-31) · [4.1.17 Next document in one click](#f-flw-01) · [4.1.18 Copy as new](#f-flw-02) · [4.1.19 Bill to / Ship to (delivery addresses)](#f-flw-04) · [4.1.20 Receive payment / pay bill from the invoice](#f-flw-05) · [4.1.21 Place of supply from the delivery address](#f-flw-07) · [4.1.22 Statement of account by print, PDF, email or WhatsApp](#f-flw-08) · [4.1.23 Send the receipt after saving](#f-flw-09)
  - [4.2 POS](#f-4-2) — 0 of 4 built
    - [4.2.1 Fast counter billing](#f-pos-01) · [4.2.2 Barcode scan billing](#f-pos-02) · [4.2.3 Cash drawer and day-end closing](#f-pos-03) · [4.2.4 Offline POS](#f-pos-04)
  - [4.3 CRM](#f-4-3) — 0 of 7 built
    - [4.3.1 Leads and follow-ups](#f-crm-01) · [4.3.2 Sales pipeline](#f-crm-02) · [4.3.3 Quote-to-order conversion](#f-crm-03) · [4.3.4 Customer 360](#f-crm-04) · [4.3.5 Tasks and calendar](#f-crm-05) · [4.3.6 Campaigns and lead capture](#f-crm-06) · [4.3.7 Forecast, targets and win/loss](#f-crm-07)
  - [4.4 Projects and services](#f-4-4) — 0 of 4 built
    - [4.4.1 Projects and tasks](#f-prj-01) · [4.4.2 Timesheets](#f-prj-02) · [4.4.3 Milestone and retainer billing](#f-prj-03) · [4.4.4 Project profitability](#f-prj-04)
  - [4.5 Exports and imports](#f-4-5) — 0 of 4 built
    - [4.5.1 Export documents and LUT](#f-exm-01) · [4.5.2 Export incentives](#f-exm-02) · [4.5.3 Foreign payment tracking](#f-exm-03) · [4.5.4 Advance Authorisation and EPCG](#f-exm-04)
  - [4.6 Dealer management](#f-4-6) — 0 of 8 built
    - [4.6.1 Dealer ordering](#f-dms-01) · [4.6.2 Secondary sales and dealer stock](#f-dms-02) · [4.6.3 Scheme claims and settlement](#f-dms-03) · [4.6.4 Field force visits](#f-dms-04) · [4.6.5 Dealer onboarding and KYC](#f-dms-05) · [4.6.6 Territories and targets](#f-dms-06) · [4.6.7 Dealer returns](#f-dms-07) · [4.6.8 Dealer account and payments](#f-dms-08)
  - [4.7 Service and warranty](#f-4-7) — 0 of 4 built
    - [4.7.1 AMC and service contracts](#f-svc-01) · [4.7.2 Warranty registration and claims](#f-svc-02) · [4.7.3 Service tickets and engineer visits](#f-svc-03) · [4.7.4 Complaints and CAPA](#f-svc-04)
  - [4.8 Subscriptions](#f-4-8) — 0 of 10 built
    - [4.8.1 Plans, add-ons and coupons](#f-sub-01) · [4.8.2 Subscriptions and contracts](#f-sub-02) · [4.8.3 Recurring billing runs](#f-sub-03) · [4.8.4 Plan changes with proration](#f-sub-04) · [4.8.5 Usage and meter billing](#f-sub-05) · [4.8.6 Renewal worklist, reminders and quotes](#f-sub-06) · [4.8.7 Mandates, collections and dunning](#f-sub-07) · [4.8.8 Revenue recognition (Ind AS 115)](#f-sub-08) · [4.8.9 Customer self-service and sign-up pages](#f-sub-09) · [4.8.10 MRR, ARR, churn and retention analytics](#f-sub-10)
  - [4.9 Customer portal](#f-4-9) — 0 of 8 built
    - [4.9.1 Customer sign-ins](#f-cpt-01) · [4.9.2 Account, statement and ageing](#f-cpt-02) · [4.9.3 Pay online](#f-cpt-03) · [4.9.4 Quotations and orders](#f-cpt-04) · [4.9.5 Form 16A, balance confirmations, documents](#f-cpt-05) · [4.9.6 Disputes](#f-cpt-06) · [4.9.7 One place for other modules](#f-cpt-07) · [4.9.8 Seller side and module](#f-cpt-08)
  - [4.10 Appointments](#f-4-10) — 0 of 6 built
    - [4.10.1 Appointment types, staff hours and resources](#f-apt-01) · [4.10.2 Free times that respect HR leave, holidays, shifts and rooms](#f-apt-02) · [4.10.3 Public booking page and the customer's own link](#f-apt-03) · [4.10.4 WhatsApp and e-mail confirmations and reminders](#f-apt-04) · [4.10.5 Pay while booking, receipt and GST invoice](#f-apt-05) · [4.10.6 Front desk, calendar and reports](#f-apt-06)
- [5 Tenders](#f-5) — 0 of 10 built
  - [5.1 Government tenders](#f-5-1) — 0 of 10 built
    - [5.1.1 Tender profile and settings](#f-gem-01) · [5.1.2 Tender finder, paste import and watch-lists](#f-gem-02) · [5.1.3 Bid register: stages, dates, corrigenda, tasks, go/no-go](#f-gem-03) · [5.1.4 Bid preparation: checklist, eligibility, price build-up](#f-gem-04) · [5.1.5 EMD and bid security](#f-gem-05) · [5.1.6 Results, reverse auction and competitors](#f-gem-06) · [5.1.7 GeM orders, LOAs and work orders](#f-gem-07) · [5.1.8 Performance security (PBG, ePBG)](#f-gem-08) · [5.1.9 CRAC and government payments](#f-gem-09) · [5.1.10 Bid document library, dashboard, reports and alerts](#f-gem-10)
- [6 Purchase](#f-6) — 1 of 12 built
  - [6.1 Purchase](#f-6-1) — 1 of 9 built
    - [6.1.1 Purchase requests and orders with approvals](#f-pur-01) · [6.1.2 Goods receipt note (GRN)](#f-pur-02) · [6.1.3 Purchase invoices and bills](#f-pur-03) · [6.1.4 Landed cost](#f-pur-04) · [6.1.5 Import bill of entry](#f-pur-05) · [6.1.6 MSME 45-day payment tracking](#f-pur-06) · [6.1.7 Vendor portal](#f-pur-07) · [6.1.8 Vendor management](#f-pur-08) · [6.1.9 MSME 45-day tracker with alerts and 43B(h) disallowance](#f-pur-21)
  - [6.2 Sourcing](#f-6-2) — 0 of 3 built
    - [6.2.1 Requests for quotation](#f-src-01) · [6.2.2 Quote comparison](#f-src-02) · [6.2.3 Rate contracts and vendor contracts](#f-src-03)
- [7 Vendors](#f-7) — 0 of 14 built
  - [7.1 Vendor portal](#f-7-1) — 0 of 4 built
    - [7.1.1 Supplier logins](#f-vpt-01) · [7.1.2 Order acceptance and dispatch notices](#f-vpt-02) · [7.1.3 Bills, payments and balance confirmation](#f-vpt-03) · [7.1.4 Queries and change requests](#f-vpt-04)
  - [7.2 Vendor management](#f-7-2) — 0 of 10 built
    - [7.2.1 Supplier registration and onboarding](#f-vms-01) · [7.2.2 Supplier compliance and risk](#f-vms-02) · [7.2.3 Supplier invoice integration](#f-vms-03) · [7.2.4 Three-way match and payment hold](#f-vms-04) · [7.2.5 Tenders](#f-vms-05) · [7.2.6 Reverse e-auctions](#f-vms-06) · [7.2.7 Payment runs](#f-vms-07) · [7.2.8 Early-payment discounts](#f-vms-08) · [7.2.9 Supplier performance](#f-vms-09) · [7.2.10 Payables dashboard](#f-vms-10)
- [8 Helpdesk](#f-8) — 0 of 10 built
  - [8.1 Helpdesk](#f-8-1) — 0 of 7 built
    - [8.1.1 Helpdesk tickets and inbox](#f-hdk-01) · [8.1.2 SLA policies and working hours](#f-hdk-02) · [8.1.3 Assignment, rules and canned replies](#f-hdk-03) · [8.1.4 Help centre, customer ticket portal and channels](#f-hdk-04) · [8.1.5 Knowledge base](#f-hdk-05) · [8.1.6 Satisfaction ratings and helpdesk reports](#f-hdk-06) · [8.1.7 Support plans and billing of ticket time](#f-hdk-07)
  - [8.2 Timesheets](#f-8-2) — 0 of 3 built
    - [8.2.1 Weekly timesheet and timers](#f-tsh-01) · [8.2.2 Submit and approve timesheet weeks](#f-tsh-02) · [8.2.3 Utilisation](#f-tsh-03)
- [9 Marketing](#f-9) — 0 of 10 built
  - [9.1 Marketing](#f-9-1) — 0 of 10 built
    - [9.1.1 Marketing audience: contacts, lists and segments](#f-mkt-01) · [9.1.2 Consent and compliance](#f-mkt-02) · [9.1.3 Message templates](#f-mkt-03) · [9.1.4 Sending services](#f-mkt-04) · [9.1.5 Campaigns](#f-mkt-05) · [9.1.6 Tracking and attribution](#f-mkt-06) · [9.1.7 Automation journeys](#f-mkt-07) · [9.1.8 Surveys and NPS](#f-mkt-08) · [9.1.9 Sign-up forms](#f-mkt-09) · [9.1.10 Marketing dashboard](#f-mkt-10)
- [10 WhatsApp](#f-10) — 0 of 10 built
  - [10.1 WhatsApp](#f-10-1) — 0 of 10 built
    - [10.1.1 WhatsApp setup and numbers](#f-wa-01) · [10.1.2 WhatsApp templates with approval status](#f-wa-02) · [10.1.3 WhatsApp opt-in and opt-out](#f-wa-03) · [10.1.4 One WhatsApp service for every module](#f-wa-04) · [10.1.5 Two-way team inbox](#f-wa-05) · [10.1.6 Helpdesk and CRM routing](#f-wa-06) · [10.1.7 Chat orders and payment links](#f-wa-07) · [10.1.8 Cost per conversation](#f-wa-08) · [10.1.9 Auto-replies and bot](#f-wa-09) · [10.1.10 WhatsApp dashboard and message log](#f-wa-10)
- [11 Rental](#f-11) — 0 of 8 built
  - [11.1 Equipment rental](#f-11-1) — 0 of 8 built
    - [11.1.1 Rental items, units and rates](#f-rnt-01) · [11.1.2 Quotes, bookings and availability](#f-rnt-02) · [11.1.3 Deliveries to site](#f-rnt-03) · [11.1.4 Returns and inspection](#f-rnt-04) · [11.1.5 Security deposits](#f-rnt-05) · [11.1.6 Rent billing with GST](#f-rnt-06) · [11.1.7 Rental dashboard and reports](#f-rnt-07) · [11.1.8 Customer self-service and phone](#f-rnt-08)
- [12 eCommerce](#f-12) — 0 of 10 built
  - [12.1 eCommerce sync](#f-12-1) — 0 of 10 built
    - [12.1.1 Channels and connectors](#f-ecm-01) · [12.1.2 Listings and SKU mapping](#f-ecm-02) · [12.1.3 Channel orders to GST invoices](#f-ecm-03) · [12.1.4 Stock to channels](#f-ecm-04) · [12.1.5 Returns and RTO](#f-ecm-05) · [12.1.6 Settlements to the books](#f-ecm-06) · [12.1.7 Payment reconciliation](#f-ecm-07) · [12.1.8 TCS (s.52) and TDS (s.393(1)) reconciliation](#f-ecm-08) · [12.1.9 eCommerce dashboard](#f-ecm-09) · [12.1.10 Auto-sync, sync log and alerts](#f-ecm-10)
- [13 Inventory](#f-13) — 1 of 21 built
  - [13.1 Inventory and warehouse](#f-13-1) — 1 of 15 built
    - [13.1.1 HSN/SAC on items with rate history](#f-inv-01) · [13.1.2 Units and conversions](#f-inv-02) · [13.1.3 Multiple godowns and bins](#f-inv-03) · [13.1.4 Batch and expiry](#f-inv-04) · [13.1.5 Serial numbers](#f-inv-05) · [13.1.6 Barcode](#f-inv-06) · [13.1.7 Reorder levels and replenishment](#f-inv-07) · [13.1.8 Stock transfer](#f-inv-08) · [13.1.9 Stock valuation (FIFO, weighted average)](#f-inv-09) · [13.1.10 Physical stock audit](#f-inv-10) · [13.1.11 Kits and composite items](#f-inv-11) · [13.1.12 Stock journal (conversion and consumption)](#f-inv-12) · [13.1.13 Rejections and tracking numbers](#f-inv-13) · [13.1.14 Inventory-only mode](#f-inv-14) · [13.1.15 Stock ageing and movement analysis](#f-inv-15)
  - [13.2 Front desk](#f-13-2) — 0 of 1 built
    - [13.2.1 Visitor register and gate kiosk](#f-dsk-01)
  - [13.3 Logistics](#f-13-3) — 0 of 3 built
    - [13.3.1 Transporters and freight](#f-log-01) · [13.3.2 Dispatch planning](#f-log-02) · [13.3.3 Proof of delivery](#f-log-03)
  - [13.4 Warehouse operations](#f-13-4) — 0 of 2 built
    - [13.4.1 Put-away and pick lists](#f-wms-01) · [13.4.2 Pack and dispatch scanning](#f-wms-02)
- [14 Fleet](#f-14) — 0 of 10 built
  - [14.1 Fleet management](#f-14-1) — 0 of 10 built
    - [14.1.1 Vehicle register](#f-flt-01) · [14.1.2 Drivers](#f-flt-02) · [14.1.3 Renewals, challans and accidents](#f-flt-03) · [14.1.4 Fuel log and mileage checks](#f-flt-04) · [14.1.5 Trip sheets, tolls and driver advances](#f-flt-05) · [14.1.6 Service plans, job cards and defects](#f-flt-06) · [14.1.7 Tyres](#f-flt-07) · [14.1.8 Cost per km and posting to books](#f-flt-08) · [14.1.9 Driver phone tab](#f-flt-09) · [14.1.10 Fleet dashboard and alerts](#f-flt-10)
- [15 ESG](#f-15) — 8 of 23 built
  - [15.1 ESG and BRSR](#f-15-1) — 8 of 10 built
    - [15.1.1 Setup: sites, settings and emission factors](#f-esg-01) · [15.1.2 Energy and emissions data (Scope 1 and 2)](#f-esg-02) · [15.1.3 Scope 3 and GHG inventory](#f-esg-03) · [15.1.4 Water and waste](#f-esg-04) · [15.1.5 Workforce and safety](#f-esg-05) · [15.1.6 Governance register and policies](#f-esg-06) · [15.1.7 Value chain partners](#f-esg-07) · [15.1.8 BRSR report and BRSR Core](#f-esg-08) · [15.1.9 MSME ESG scorecard](#f-esg-09) · [15.1.10 Targets and ESG dashboard](#f-esg-10)
  - [15.2 Print formats](#f-15-2) — 0 of 13 built
    - [15.2.1 Quotations, orders and challans in the print template](#f-prn-01) · [15.2.2 Invoice print corrections](#f-prn-02) · [15.2.3 Export and SEZ place of supply](#f-prn-03) · [15.2.4 Invoice PDF matches the printed invoice](#f-prn-04) · [15.2.5 Voucher print (receipt, payment, journal, contra)](#f-prn-06) · [15.2.6 Reminder letter and payslip prints](#f-prn-08) · [15.2.7 Gate pass, visitor pass and barcode labels](#f-prn-09) · [15.2.8 Pick list and packing list prints](#f-prn-10) · [15.2.9 Export packing list with exporter IEC](#f-prn-11) · [15.2.10 HR letter print](#f-prn-12) · [15.2.11 Board meeting notice and minutes](#f-prn-13) · [15.2.12 Customer portal statement print](#f-prn-14) · [15.2.13 Report prints](#f-prn-15)
- [16 Production](#f-16) — 0 of 21 built
  - [16.1 Manufacturing](#f-16-1) — 0 of 8 built
    - [16.1.1 Bill of materials](#f-mfg-01) · [16.1.2 Production entry and orders](#f-mfg-02) · [16.1.3 Work in progress](#f-mfg-03) · [16.1.4 Job work in and out (ITC-04)](#f-mfg-04) · [16.1.5 Scrap and by-products](#f-mfg-05) · [16.1.6 Material planning (MRP)](#f-mfg-06) · [16.1.7 Quality checks](#f-mfg-07) · [16.1.8 Product costing](#f-mfg-08)
  - [16.2 Plant maintenance](#f-16-2) — 0 of 3 built
    - [16.2.1 Machine register](#f-pm-01) · [16.2.2 Preventive maintenance](#f-pm-02) · [16.2.3 Breakdowns, spares and downtime](#f-pm-03)
  - [16.3 Shop floor](#f-16-3) — 0 of 2 built
    - [16.3.1 Floor production entry](#f-sfc-01) · [16.3.2 Machine efficiency (OEE)](#f-sfc-02)
  - [16.4 Product lifecycle](#f-16-4) — 0 of 8 built
    - [16.4.1 Parts and products](#f-plm-01) · [16.4.2 BOM revisions, compare and where-used](#f-plm-02) · [16.4.3 Drawings and documents](#f-plm-03) · [16.4.4 Change requests](#f-plm-04) · [16.4.5 Engineering change orders](#f-plm-05) · [16.4.6 Change impact](#f-plm-06) · [16.4.7 Change stages and approvers](#f-plm-07) · [16.4.8 PLM dashboard, product history and alerts](#f-plm-08)
- [17 HRMS](#f-17) — 0 of 23 built
  - [17.1 Payroll and HR](#f-17-1) — 0 of 18 built
    - [17.1.1 Employees, attendance and leave](#f-hr-01) · [17.1.2 Salary structures and payslips](#f-hr-02) · [17.1.3 PF, ESI, professional tax, LWF](#f-hr-03) · [17.1.4 Salary TDS and Form 130](#f-hr-04) · [17.1.5 Gratuity, NPS, loans and advances](#f-hr-05) · [17.1.6 Expense claims](#f-hr-06) · [17.1.7 Biometric attendance import](#f-hr-07) · [17.1.8 Shifts and roster](#f-hr-08) · [17.1.9 Full and final settlement](#f-hr-09) · [17.1.10 Recruitment and onboarding](#f-hr-10) · [17.1.11 Appraisals](#f-hr-11) · [17.1.12 Organisation: departments, grades, positions, org chart](#f-hr-12) · [17.1.13 Attendance corrections (regularisation)](#f-hr-13) · [17.1.14 Training and skills matrix](#f-hr-14) · [17.1.15 HR letters and assets with people](#f-hr-15) · [17.1.16 Exit and clearance](#f-hr-16) · [17.1.17 HR analytics](#f-hr-17) · [17.1.18 Travel and expense: trips, advances, allowances, claims into payroll](#f-hr-31)
  - [17.2 Staff planning](#f-17-2) — 0 of 5 built
    - [17.2.1 Planning roles and staff](#f-stp-01) · [17.2.2 Planning board with clashes](#f-stp-02) · [17.2.3 Templates, copy week, auto-plan and publish](#f-stp-03) · [17.2.4 My schedule, open shifts, swaps](#f-stp-04) · [17.2.5 Planning analysis](#f-stp-05)
- [18 Across the app](#f-18) — 1 of 64 built
  - [18.1 Platform services](#f-18-1) — 0 of 36 built
    - [18.1.1 Roles and permissions](#f-plt-01) · [18.1.2 Audit trail (edit log)](#f-plt-02) · [18.1.3 Approval workflows](#f-plt-03) · [18.1.4 Compliance calendar](#f-plt-04) · [18.1.5 Dashboards](#f-plt-05) · [18.1.6 Custom fields](#f-plt-06) · [18.1.7 Report builder](#f-plt-07) · [18.1.8 Open API and integrations](#f-plt-08) · [18.1.9 Tally and Excel import](#f-plt-09) · [18.1.10 Regional languages](#f-plt-10) · [18.1.11 Multi-company consolidation](#f-plt-11) · [18.1.12 Backup and restore](#f-plt-12) · [18.1.13 CA multi-client access](#f-plt-13) · [18.1.14 Data encryption and password policy](#f-plt-14) · [18.1.15 Global search](#f-plt-15) · [18.1.16 Saved report views and filters](#f-plt-16) · [18.1.17 Notifications and alerts](#f-plt-17) · [18.1.18 Export to Excel, PDF, JSON and XML](#f-plt-18) · [18.1.19 Customisation and add-ons](#f-plt-19) · [18.1.20 Split company data by year](#f-plt-20) · [18.1.21 Move from Tally or Busy in one step](#f-plt-31) · [18.1.22 Approval limits and phone approvals](#f-plt-32) · [18.1.23 Audit trail report for auditors (Companies Act rule 3(1), 11(g))](#f-plt-33) · [18.1.24 Users and login settings](#f-usr-01) · [18.1.25 Permission profiles](#f-usr-02) · [18.1.26 External user management](#f-usr-03) · [18.1.27 Sessions and sign-ins](#f-usr-04) · [18.1.28 Access review](#f-usr-05) · [18.1.29 Console for Numera staff](#f-con-01) · [18.1.30 Customers and their companies](#f-con-02) · [18.1.31 Module activation per company](#f-con-03) · [18.1.32 Plans and subscriptions](#f-con-04) · [18.1.33 Trial management](#f-con-05) · [18.1.34 Demo management](#f-con-06) · [18.1.35 Account gate on every request](#f-con-07) · [18.1.36 Console log](#f-con-08)
  - [18.2 Editions](#f-18-2) — 0 of 5 built
    - [18.2.1 Cloud web app](#f-edn-01) · [18.2.2 Mobile app (view and quick actions)](#f-edn-02) · [18.2.3 Desktop with local data](#f-edn-03) · [18.2.4 LAN multi-user on office server](#f-edn-04) · [18.2.5 Optional cloud sync for desktop](#f-edn-05)
  - [18.3 AI and smart features](#f-18-3) — 1 of 23 built
    - [18.3.1 Purchase bill scanning](#f-ai-01) · [18.3.2 Trusted-supplier auto-approval](#f-ai-02) · [18.3.3 Chat assistant over the books](#f-ai-03) · [18.3.4 Invoice drafted from a prompt](#f-ai-04) · [18.3.5 Bank transaction suggestions](#f-ai-05) · [18.3.6 Late-payer insights](#f-ai-06) · [18.3.7 Anomaly flags and cash forecast](#f-ai-07) · [18.3.8 Supplier compliance score](#f-ai-08) · [18.3.9 Pre-filing auditor](#f-ai-09) · [18.3.10 HSN and GST rate finder](#f-ai-10) · [18.3.11 Blocked-credit checker](#f-ai-11) · [18.3.12 Compliance radar](#f-ai-12) · [18.3.13 Margin guard](#f-ai-13) · [18.3.14 Voice and WhatsApp billing in Indian languages](#f-ai-14) · [18.3.15 Paper-book digitiser](#f-ai-15) · [18.3.16 Collection coach](#f-ai-16) · [18.3.17 Festival-aware reorder](#f-ai-17) · [18.3.18 Fraud and error guard](#f-ai-18) · [18.3.19 Ask in your language](#f-ai-19) · [18.3.20 GST notice assistant](#f-ai-20) · [18.3.21 Close-the-month agent](#f-ai-21) · [18.3.22 Loan-ready pack](#f-ai-22) · [18.3.23 Peer benchmarks](#f-ai-23)
- [19 Open questions for the CA panel](#f-ca)

<a id="f-0"></a>

# 0 The product

Numera is smart accounting and compliance software for Indian businesses: one product that starts as a Tally-style
accounting and GST package for a small trader and grows, module by module, into a full ERP for a company of about
₹300 crore turnover. Every module can be sold on its own, in bundles, or as the full ERP; the parts a company has are
switched on and off from the Console (see the Console and Module activation sections).

**Who it is for.** Indian MSMEs of every kind (traders and distributors first, then services and manufacturing), their
accountants and CA firms, and larger companies that need HR, payroll, compliance, dealers, vendors, fleet, plant and
ESG in the same books. It must cover everything TallyPrime does, and the useful parts of Busy, Zoho, Odoo, SAP B1 and
Dynamics (feature grid: `Numera feature grid.xlsx`).

**How it is used.**

- **Office screens (web).** A classic layout with a modern look: top menu, left side panel, one work area. Every
  screen has a short code (for example `JV01` Journal Voucher, `GSTR-1` is `G101`) that can be typed in the search
  (Ctrl K). The style follows Medora's *Ink & Blue*; fonts, colours and sizes live in one file
  (`web/src/styles/theme.css`).
- **Keyboard first.** Executives work by keyboard: Tab, Enter, arrow keys and shortcuts work on every screen and are
  tested (`scripts/keys-check.mjs`, `menu-keys-check.mjs`, `enter-check.mjs`).
- **Phone app** (`#/m`). One phone app for every job (owner, accountant, salesman, store, employee, gate, driver),
  close to a native app: offline queue, push alerts, install to home screen.
- **One link per app** (`/app/<key>/`). Every app (7 phone apps, one per module, the full ERP, Console, Supplier and
  Customer portals) install separately, each with its own name, colour and icon.
- **Desktop.** An Electron edition keeps the data on the user's own computer (embedded PostgreSQL), with sync.
- **AI prepares, a person approves.** AI features (reading paper books, typed or spoken invoices, notice replies,
  HSN finder, pre-filing audit, Ask) never post on their own.

**Where it runs.** On the owner's Mac only (`http://localhost:4310`), started from `Start Numera.command`. Online
hosting was dropped on 12-Dec-2026. A read-only online demo of the real screens with sample books is on GitHub Pages
(see Configuration › Links).

**How progress is measured.** Every feature in `progress/features.json` has a written spec (`docs/specs/<ID>.md`)
and evidence: its tables in the database, its API routes, its screen and its tests. A step counts only when the
app proves it (spec 10, database 20, API 20, screen 25, tests 15, CA review 10). "Built" in these documents means
every step except the CA review is proven; "Done" means a CA has also signed it off.

**Screen numbers.** Every screen, tab and box carries a number for manual testing (`docs/screen-numbers.md`,
`npm run screens:number`).

## 0.1 The menus

| Top menu | Groups | Screens |
|---|---|---|
| Accounting | Vouchers, From Paper, Masters, Planning, Fixed Assets, Period, Banking, Bank Feeds and UPI, GST Returns, GST Documents, Tax Compliance, TDS and TCS | 64 |
| Compliance | Licences and Renewals, Labour Laws, Labour Registers | 19 |
| Finance | Treasury, Loans and Subsidies, TReDS, Costing and MIS, Capex, Internal Audit, Secretarial, Documents | 26 |
| Sales | Documents, Masters, Customer Portal, POS, CRM, Projects, Dealers, Field Sales, Subscriptions, Appointments, Service, Exports, Checks | 79 |
| Tenders | Overview, Bidding, Bank Security, Orders and Payments, Setup | 11 |
| Purchase | Documents, Sourcing, Checks | 13 |
| Vendors | Supplier Onboarding, Compliance and Risk, Invoices, Tenders and Auctions, Payables, Performance, Vendor Master, Vendor Portal | 23 |
| Helpdesk | Tickets, Knowledge Base, Billing, Timesheets, Reports, SLA and Automation | 13 |
| Marketing | Audience, Campaigns, Automation, Surveys and Forms, Reports, Setup | 12 |
| WhatsApp | Inbox, Commerce, Audience, Automation, Reports, Setup | 12 |
| Rental | Bookings, Operations, Billing, Assets, Reports | 13 |
| eCommerce | Overview, Channels, Orders, Payments, Tax | 9 |
| Inventory | Stock, Gate, Warehouse, Logistics | 25 |
| Fleet | Overview, Vehicles, Renewals, Trips and Fuel, Service and Tyres, Costs | 14 |
| ESG | Overview, Environment, Social and Governance, Reports, Setup | 15 |
| Production | Manufacturing, Quality, Maintenance, Shop Floor, Product Lifecycle, Engineering Changes | 26 |
| HRMS | People, Hiring, Time and Leave, Staff Planning, Performance, Payroll, Statutory, Claims | 39 |
| Reports | Ask, Books, Financial, Custom, Review, Outstanding | 31 |
| Settings | Setup, Users and Access, Practice | 33 |

## 0.2 Sellable modules

Each can be switched on or off for a company from the Console (Module Activation, CNS4). "Needs" are switched on with it.

| Module | Area | What it covers | Needs |
|---|---|---|---|
| Accounting Core (always on) | Accounting | Vouchers, ledgers, period close, books and financial reports, outstanding, settings |  |
| Banking | Accounting | Bank reconciliation, statements, cheques, post-dated cheques, e-payments |  |
| Bank Feeds and UPI | Accounting | Bank feeds from statement files of 24 Indian banks, MT940, CAMT.053, Account Aggregator consents and data, pushes by API; balance checks; bank rules; UPI IDs, UPI collections fitted to invoices, UPI links and QR; payment gateway settlements with MDR and GST | Banking |
| GST Returns and e-Invoice | Accounting | GSTR-1, 3B, 2B match, IMS, ITC register, GSTR-9, e-invoice, e-way bill |  |
| Tax Compliance | Accounting | MSME payments and 43B(h), compliance calendar and radar, GST notices |  |
| Licences and Renewals | Compliance | Factory licence, pollution consents, FSSAI, fire NOC, trade, shops, IEC, BIS, drug, legal metrology, CLRA and more: register by site, expiry alerts and reminders, document vault, renewal workflow, fees and penalties to the books, licence returns and conditions, inspections and notices, compliance score |  |
| Labour Law Compliance | Compliance | Labour codes checks, establishments and registrations, minimum wages, statutory registers, contract labour, bonus, gratuity, maternity, accidents, inspections, labour returns | HRMS |
| TDS and TCS | Accounting | Deduction register, challans, returns and certificates |  |
| Budgets and Planning | Accounting | Budgets, recurring and deferred entries, job costing |  |
| Fixed Assets | Accounting | Asset register, depreciation (books and income tax), schedule |  |
| Sales and Billing | Sales | Quotations, orders, challans, invoices, returns, price lists, schemes, templates |  |
| POS Counter | Sales | Counter billing, shifts and day-end | Sales and Billing, Inventory |
| CRM | Sales | Leads, pipeline, customer 360, tasks, campaigns, forecast |  |
| Projects and Timesheets | Sales | Projects, tasks, timesheets, billing from time |  |
| Dealer Management | Sales | Dealers, orders, secondary sales, schemes, claims, territories, dealer portal | Sales and Billing |
| Field and Van Sales | Sales | Salesmen with vans, van load and day-end, beat calls | Sales and Billing, Inventory |
| Subscriptions and Recurring Billing | Sales | Plans, add-ons, coupons, subscriptions with trials and renewals, billing runs | Sales and Billing |
| Customer Portal | Sales | Customer sign-ins; invoices, statement and ageing; pay online through a gateway; accept quotations; Form 16A, balance confirmations and disputes; subscriptions, rentals and tickets in one place | Sales and Billing |
| Appointments | Sales | Appointment types with price and GST, staff and rooms, weekly hours and time off, public booking page, move or cancel by link, WhatsApp and e-mail confirmations and reminders, pay while booking, desk calendar, check-in, GST invoice, reports |  |
| Service and Warranty | Sales | AMC contracts, warranty, service tickets, complaints and CAPA |  |
| Exports and Imports | Sales | Shipping bills, LUT, export incentives, foreign payments, licences |  |
| Helpdesk | Helpdesk | Ticket inbox, help centre and customer ticket links, e-mail and WhatsApp intake, knowledge base, satisfaction ratings and reports, support plans and billing of ticket time, SLA policies on working hours, rules, canned replies, teams |  |
| Timesheets | Helpdesk | Weekly timesheet across projects, tickets and activities, timers, submit and approve weeks, utilisation |  |
| Equipment Rental | Rental | Rental items and units, rates, quotes and bookings with availability, deliveries and returns, deposits, rent billing with GST, utilisation |  |
| Marketing | Marketing | Contacts, lists and segments, consent, templates, email/SMS/WhatsApp campaigns, journeys, surveys and forms |  |
| WhatsApp Business | WhatsApp | One WhatsApp service for every module: team inbox, invoices, reminders, payslips, approvals and codes on WhatsApp, templates with Meta approval, opt-ins, chat orders and payment links, auto-replies and self-service bot, delivery and cost reports |  |
| Purchase | Purchase | Purchase orders, goods receipt, bills, returns, landed cost, bill of entry, supplier scores |  |
| Sourcing | Purchase | RFQs, quote comparison, rate and vendor contracts | Purchase |
| Vendor Management | Vendors | Supplier onboarding, compliance, invoices, 3-way match, tenders, auctions, payment runs, vendor portal | Purchase |
| Inventory | Inventory | Items and godowns screens, stock summary, transfers, journals, counts, reorder, expiry, serials, kits |  |
| Gate and Visitors | Inventory | Visitor register and gate kiosk |  |
| Warehouse | Inventory | Bins, put-away, pick lists, pack and dispatch | Inventory |
| Logistics | Inventory | Transporters, freight bills, dispatch planning, proof of delivery |  |
| Fleet | Fleet | Vehicles, drivers, renewals, challans and claims, fuel and mileage, trips and tolls, service, tyres, cost per km, driver phone |  |
| eCommerce Sync | eCommerce | Amazon, Flipkart, Meesho, Shopify and WooCommerce orders, stock, returns, payouts, GST TCS and TDS reconciliation into the books |  |
| ESG and BRSR | ESG | Emissions (Scope 1, 2, 3), energy, water, waste, workforce and safety, governance register, value chain, SEBI BRSR and BRSR Core, MSME ESG scorecard, targets |  |
| Government Tenders (GeM) | Tenders | GeM, CPPP and state e-procurement tenders: finder and watch-lists, bids with go/no-go, checklist, price build-up and results, EMD and performance security, GeM orders and consignees, CRAC and government payments, bid document library |  |
| Manufacturing | Production | Bills of material, production orders, material planning, WIP, job work, scrap | Inventory |
| Product Lifecycle (PLM) | Production | Parts with lifecycle and revisions, BOM revisions, drawings and documents with check-out, change requests, engineering change orders with approvals, change impact on production, stock and cost |  |
| Quality | Production | Inspections, inspection plans, rejection analysis | Inventory |
| Plant Maintenance | Production | Machines, preventive maintenance, breakdowns, spares and downtime |  |
| Shop Floor | Production | Floor entry and machine efficiency (OEE) |  |
| Treasury | Finance | Loans and limits, drawing power, LCs and guarantees, FDs and investments |  |
| Loans and Subsidies | Finance | Government subsidies and incentives from eligible to received (capital subsidy, interest subvention, SGST reimbursement, power and stamp duty, PMEGP margin money, PLI) with their accounting, conditions and lock-ins; CGTMSE and other credit guarantees with annual fees; loan applications under Mudra, Stand-Up India and PMEGP booked into Treasury | Treasury |
| TReDS | Finance | TReDS invoice discounting on RXIL, M1xchange, Invoicemart, C2treds and DTX: factoring units from open invoices, financier bids ranked by cost, financing posted without recourse, supplier units accepted and paid on the due date, MSME 45-day and buyer mandate checks |  |
| Costing and MIS | Finance | Standard costing, plant and product profit, board MIS pack |  |
| Capex | Finance | Capex projects, budgets and capitalisation | Fixed Assets |
| Internal Audit | Finance | Risks and controls, CARO 2020, duties check, audit queries |  |
| Company Secretarial | Finance | Meetings and minutes, statutory registers, MCA filings |  |
| Documents | Finance | Document vault with expiry reminders and approvals |  |
| HRMS | HRMS | Employees, organisation, hiring, onboarding, attendance, leave, shifts, appraisals, training |  |
| Payroll | HRMS | Payroll runs, salary structures, payslips, loans, PF, ESI, PT, salary TDS | HRMS |
| Staff Planning | HRMS | Planning board of shifts by person across projects, helpdesk teams, service tickets, rental bookings and the appointment desk; open shifts, templates, copy week, auto-plan, conflicts with leave, holidays, weekly off and the 48-hour week; publish on WhatsApp; my schedule, take, swap and drop; hours, cost and HR roster |  |
| Expense Claims and Travel | HRMS | Expense claims, trips and travel policy | HRMS |

## 0.3 Apps

| App | Kind | Who uses it | What it is for | Link |
|---|---|---|---|---|
| Numera Owner | phone | Owner, directors | The day's figures, approvals, quick entries and Ask on the phone. | `/app/owner/` |
| Numera Accounts | phone | Accountants | Approve entries, add sales, money in and out, bill photos, Ask. | `/app/accountant/` |
| Numera Sales | phone | Salesmen, van sales | Day beat, van sales, quick sales, leads and approvals. | `/app/salesman/` |
| Numera Store | phone | Store keepers, rental yard | Stock look-up, goods on hire out and back, approvals. | `/app/store/` |
| Numera Me | phone | Every employee | Payslips, leave, attendance, expense and travel claims; team approvals for managers. | `/app/employee/` |
| Numera Gate | phone | Security guards, front desk | Visitor register, gate passes, vehicles in and out. | `/app/gate/` |
| Numera Driver | phone | Drivers | Trips, fuel, expenses, vehicle checks and defects from the road. | `/app/driver/` |
| Numera ERP | web | Office staff (all modules) | All of Numera: accounting, GST, sales, purchase, stock, HRMS and every module. | `/app/erp/` |
| Numera Accounting | module | Accountants | Vouchers, ledgers, banking, GST returns, e-invoice, TDS and period close. | `/app/accounting/` |
| Numera Finance | module | Finance team, CFO | Treasury and borrowings, costing and MIS, capex, internal audit, secretarial. | `/app/finance/` |
| Numera Sales Office | module | Sales office, CRM | Quotations, orders, invoices, POS, CRM, dealers, service, subscriptions, exports. | `/app/sales/` |
| Numera Purchase | module | Purchase team | Indents, sourcing, purchase orders, bills and imports. | `/app/purchase/` |
| Numera Vendors | module | Purchase and accounts | Vendor management: onboarding, compliance, invoices, matching, tenders, auctions, pay runs. | `/app/vendors/` |
| Numera Helpdesk | module | Support team | Tickets, help centre, SLAs, timesheets. | `/app/helpdesk/` |
| Numera Marketing | module | Marketing team | Campaigns, journeys, audiences and surveys. | `/app/marketing/` |
| Numera Rental | module | Rental desk | Equipment on hire: bookings, moves, deposits, billing. | `/app/rental/` |
| Numera Inventory | module | Store, warehouse, gate office | Items, stock, warehouse, gate, logistics. | `/app/inventory/` |
| Numera eCommerce | module | Online sales team, accounts | Amazon, Flipkart, Meesho, Shopify and WooCommerce orders, stock, returns, payouts and TCS into the books. | `/app/ecommerce/` |
| Numera Fleet | module | Fleet manager | Vehicles, drivers, documents, fuel, trips, service and fleet costs. | `/app/fleet/` |
| Numera PLM | module | Design and engineering | Parts, BOM revisions, drawings, change requests and engineering change orders with approvals and impact, beside production. | `/app/plm/` |
| Numera ESG | module | Sustainability and compliance team, CFO | Emissions, energy, water, waste, people and safety, governance; SEBI BRSR and BRSR Core; MSME ESG scorecard. | `/app/esg/` |
| Numera Appointments | module | Front desk, clinics, salons, service centres, consultants | Online booking page, calendar by staff, rooms and resources, WhatsApp and e-mail reminders, pay while booking, GST invoice after the visit. | `/app/appointments/` |
| Numera Staff Planning | module | Operations and HR managers, staff | Weekly shift plans across projects, helpdesk, service and rental crews; leave and weekly-off aware; open shifts, swaps, publish on WhatsApp. | `/app/staffplan/` |
| Numera Tenders | module | Tender and government sales team | GeM, CPPP and state tenders: finder, bids, EMD and performance security, GeM orders, CRAC and government payments. | `/app/tenders/` |
| Numera Compliance | module | Compliance, admin, HR and plant heads | Licences and renewals (factory, pollution, FSSAI, fire, trade and more by site: expiry alerts, renewals, documents, fees to the books, returns and inspections) and labour law compliance. | `/app/compliance/` |
| Numera Production | module | Production, quality, maintenance | BOMs, production, shop floor, quality and plant maintenance. | `/app/production/` |
| Numera HRMS | module | HR and payroll team | Employees, attendance, shifts, leave, payroll, F&F, hiring and appraisals. | `/app/hrms/` |
| Numera Reports | module | Management, auditors | Reports, analytics, report builder and the CA review checklist. | `/app/reports/` |
| Numera Console | web | Numera staff | Customers, companies, module activation, trials and demos. | `/app/console/` |
| Numera Supplier Portal | portal | Suppliers' staff | Purchase orders to accept, dispatch notices, bills, payments and balance confirmations. | `/app/supplier/` |
| Numera Customer Portal | portal | Customers' staff | Invoices, statement and ageing, pay online, quotations and orders, Form 16A, disputes, support tickets, subscriptions and hires. | `/app/customer/` |

<a id="f-1"></a>

# 1 Accounting — 1 of 62 built

Menu groups: **Vouchers** (JV01, PV01, RV01, CV01, VP01, DN01, CN01, SA01, PA01, RJ01) · **From Paper** (AIP1) · **Masters** (LD01, GR01, CC01, FX01) · **Planning** (BU01, RE01, JB01) · **Fixed Assets** (FA01, FAC1, DEP1, FAS1, ITB1) · **Period** (MC01, PC01, SPL1, PC02) · **Banking** (BR01, BS01, CH01, PD01, CQ01, EP01, EPB1) · **Bank Feeds and UPI** (BFD1, BFC1, BFS1, BFL1, BFR1, BFU1, BFV1, BFG1, BFA1) · **GST Returns** (G101, G3B1, G2B1, IM01, ITC1, G901, IT04, QR01, CMP1, GQ01, PF01) · **GST Documents** (EI01, EW01) · **Tax Compliance** (MSM1, MSM2, MSM3, CAL1, RD01, NT01, NTA1) · **TDS and TCS** (TD01).

<a id="f-1-1"></a>

## 1.1 Accounting — 1 of 26 built

<a id="f-acc-01"></a>

### 1.1.1 ACC-01 Indian chart of accounts and groups — In progress (75%)

_Ready Indian ledger groups for proprietor, partnership, LLP and company._ Phase 1.

**Where:** Accounting › Masters › `GR01` Account Groups · Accounting › Masters › `LD01` Ledgers · Sales › Masters › `CU01` Customers

**Still to prove:** tests.

#### Purpose
Every new company starts with the standard Indian 28-group chart (Tally-style names), mapped to Schedule III heads so the balance sheet and P&L need no extra setup.

#### Groups (Schedule III head)
Capital Account [equity]; Reserves & Surplus [equity.reserves]; Loans (Liability), Secured Loans, Unsecured Loans [ncl.borrowings]; Bank OD A/c [cl.borrowings]; Current Liabilities [cl]; Duties & Taxes, Suspense A/c, Branch / Divisions [cl.other]; Provisions [cl.provisions]; Sundry Creditors [cl.payables]; Fixed Assets [nca.ppe]; Investments [nca.investments]; Misc. Expenses (Asset) [nca.other]; Current Assets [ca]; Bank Accounts, Cash-in-Hand [ca.cash]; Deposits (Asset) [ca.other]; Loans & Advances (Asset) [ca.loans]; Stock-in-Hand [ca.inventories]; Sundry Debtors [ca.receivables]; Sales Accounts, Direct Incomes [pl.revenue]; Indirect Incomes [pl.other_income]; Purchase Accounts [pl.purchases]; Direct Expenses [pl.direct]; Indirect Expenses [pl.other_exp].

#### Rules
- Users add sub-groups under any group; a sub-group inherits nature and Schedule III head from its parent.
- Default ledgers created with each company: Profit & Loss A/c, Cash, Sales, Purchase, Output and Input CGST/SGST/IGST, rounding. Their names and places are fixed.
- Ledger names are unique in a company (case ignored). GSTIN, PAN and state are checked against each other.
- Opening balances: total debit must equal total credit (shown as a difference until it does).

#### Screens
LD01 Ledgers, GR01 Account Groups.

<a id="f-acc-02"></a>

### 1.1.2 ACC-02 All voucher types — In progress (75%)

_Payment, receipt, contra, journal, sales, purchase, debit and credit notes._ Phase 1.

**Where:** Accounting › Vouchers › `JV01` Journal Voucher · Accounting › Vouchers › `PV01` Payment Voucher · Accounting › Vouchers › `RV01` Receipt Voucher · Accounting › Vouchers › `CV01` Contra Voucher · Accounting › Vouchers › `DN01` Debit Note · Accounting › Vouchers › `CN01` Credit Note · Accounting › Vouchers › `SA01` Sales Voucher · Accounting › Vouchers › `PA01` Purchase Voucher

**Still to prove:** tests.

#### Types
Contra, Payment, Receipt, Journal, Sales, Purchase, Credit Note, Debit Note, Reversing Journal, Memorandum. Screens JV01 PV01 RV01 CV01 SA01 PA01 CN01 DN01 RJ01 share one entry form.

#### Rules checked on saving
- Each line is debit or credit, never both, never negative. At least two lines; debit = credit to post. The database also refuses an unbalanced posted voucher.
- Contra: only cash and bank ledgers. Payment must credit cash/bank; receipt must debit cash/bank.
- Sales must credit a ledger under Sales Accounts; purchase must debit Purchase Accounts or Fixed Assets.
- Credit note credits a party; debit note debits a party. A journal cannot be all cash/bank (use contra).
- Bill-wise and cost centre splits must add up to the line. Cheque/transfer details only on a bank line.
- Date must fall in an open financial year and after the lock date.
- Posted vouchers are never deleted: they are cancelled with a reason and drop out of the books. Drafts may be deleted. Every change is in the audit log.

<a id="f-acc-03"></a>

### 1.1.3 ACC-03 Keyboard-first fast entry — In progress (75%)

_Tally-style keyboard entry and quick navigation, no mouse needed._ Phase 1.

**Where:** Accounting › Vouchers › `JV01` Journal Voucher · Accounting › Vouchers › `PV01` Payment Voucher · Accounting › Vouchers › `RV01` Receipt Voucher · Accounting › Vouchers › `CV01` Contra Voucher · Accounting › Vouchers › `DN01` Debit Note · Accounting › Vouchers › `CN01` Credit Note · Accounting › Vouchers › `SA01` Sales Voucher · Accounting › Vouchers › `PA01` Purchase Voucher

**Still to prove:** tests.

#### Keys
F4 Contra, F5 Payment, F6 Receipt, F7 Journal, F8 Sales, F9 Purchase, F10 Reversing Journal; Enter moves to the next box; Ctrl+S saves; Alt+D saves a draft; Alt+N adds a line; Ctrl+Del removes a line; Esc goes back. Ctrl+K searches any screen by code or plain words.

#### Behaviour
- Focusing an empty amount box offers the amount that balances the voucher.
- A new line appears by itself while the voucher is out of balance.
- The right panel shows the chosen ledger's group, balance and pending bills.

<a id="f-acc-04"></a>

### 1.1.4 ACC-04 Multi-branch and multi-GSTIN — In progress (75%)

_Several branches and GST registrations in one company._ Phase 1.

**Still to prove:** tests.

#### Rules
- A company can hold several GST registrations; all must share the company's PAN. A GSTIN cannot be changed once saved.
- A branch belongs to one GSTIN and takes its state; the state must match the GSTIN's first two digits.
- A voucher can carry a branch; it then uses that branch's number series, else the GSTIN's, else the default.
- Only the owner can change GSTINs, branches and series.

#### Screen
GS01 GSTINs and Branches.

<a id="f-acc-05"></a>

### 1.1.5 ACC-05 Cost centres and dimensions — In progress (75%)

_Tag entries by branch, project, department for reports._ Phase 1.

**Where:** Accounting › Masters › `CC01` Cost Centres

**Still to prove:** tests.

#### Rules
- Cost centres can be grouped in categories. A ledger can be set to ask for cost centres.
- On a voucher line the cost centre amounts must add up to the line amount.

#### Screen
CC01 Cost Centres; cost centre column on the voucher form.

#### Not yet
Cost centre reports by period; job costing (ACC-19, phase 2).

<a id="f-acc-06"></a>

### 1.1.6 ACC-06 Bank feeds and auto-reconciliation — In progress (75%)

_Import bank statements or feeds and match them to entries._ Phase 1.

**Still to prove:** tests.

#### Built
- Import a bank statement (CSV from any bank: date, description, ref, withdrawal, deposit, balance). Re-importing skips lines already in.
- Auto-match: same amount and side; the cheque/UTR number or the closest date (within 10 days) wins.
- Unmatched statement lines stay listed for manual matching or entry.

#### Screen
BS01 Import Statement.

#### Not yet
Direct bank feeds through account aggregator or bank APIs (needs a provider; will ask before any paid service).

<a id="f-acc-07"></a>

### 1.1.7 ACC-07 Receivables and payables ageing — In progress (75%)

_Outstanding by party and age bucket, with reminders._ Phase 1.

**Where:** Reports › Outstanding › `RM01` Payment Reminders

**Still to prove:** tests.

#### Rules
- Outstanding by party and bill, as on a date, by bill date or due date, in buckets: not due, 0-30, 31-60, 61-90, 91-180, over 180 days.
- Bill-wise parties: on-account amounts are applied to the oldest bills first. Other parties: first-in first-out.
- MSME (MSMED Act s.15 and Income-tax s.43B(h)): for micro and small suppliers the limit is the agreed credit days, at most 45 (15 if none agreed); amounts beyond it are flagged.

#### Screens
AR01 Receivables, AP01 Payables.

#### Payment reminders (RM01)
- Lists customers with bills past their due date: overdue amount, oldest bill in days, last reminder and next follow-up.
- Reminder letter in three levels (friendly, second, final), listing each overdue bill with its date, due date, amount and days overdue. A foreign-currency customer is reminded in its own currency.
- The level rises with each reminder sent after the oldest overdue bill fell due.
- Copy the text, open it in the user's email or WhatsApp, or print it; then log how it was sent and the next follow-up date.

#### Not yet
Sending email or WhatsApp from Numera itself (needs an email/WhatsApp provider; will ask before any paid service). Interest on overdue amounts is ACC-09 (phase 2).

<a id="f-acc-08"></a>

### 1.1.8 ACC-08 Cheque printing and post-dated cheques — In progress (75%)

_Print cheques and track PDCs._ Phase 1.

**Still to prove:** tests.

#### Post-dated cheques (PD01)
- A payment or receipt dated after today, or marked post-dated, is listed as a PDC. It stays out of the books and bank balance until its date.
- Totals of PDCs issued and received, and those due within 7 days.

#### Cheque printing (CQ01)
- Prints payee, date in boxes (DDMMYYYY), amount in figures and in words in the Indian system (lakh, crore, paise) and the A/c Payee crossing.
- Default layout: CTS-2010 leaf, 202 x 92 mm. Positions can be moved in millimetres and are saved per bank account.
- Only a credit to a bank ledger (a payment) can be printed.

<a id="f-acc-09"></a>

### 1.1.9 ACC-09 Interest on overdue amounts — In progress (75%)

_Calculate interest on late payments by party._ Phase 2.

**Where:** Reports › Outstanding › `IN01` Interest on Overdue · Accounting › Masters › `LD01` Ledgers · Sales › Masters › `CU01` Customers

**Still to prove:** tests.

- New screen **Interest on Overdue (IN01)** under Reports, Outstanding, with two tabs.
- **From customers:** simple interest on each bill still open after its due date, at the customer's own yearly rate (new fields on Ledgers: "Interest on overdue % a year" and "Interest grace days") or the company rate (Company Settings, Accounting, "Interest on overdue bills % a year"; 0 means none). Days are counted from the day after the due date plus grace days, up to the date chosen, on a 365-day year.
- **To MSME suppliers:** for micro and small suppliers paid after the agreed days (at most 45; 15 if nothing is agreed), interest at **three times the RBI bank rate, compounded monthly**, from the day after that limit (MSMED Act section 16). The bank rate is a setting (6.25% from 5 December 2026). The screen notes that this interest is not an allowed expense for income tax (section 23).
- **Post Interest:** one click makes a journal for the party up to the chosen date. For a customer: Dr customer (a new bill "INT/date") and Cr "Interest on Late Payment Received" (Indirect Incomes). For an MSME supplier: Dr "Interest on Delayed MSME Payments" (Indirect Expenses) and Cr supplier. Missing ledgers are created. The same date cannot be posted twice for a party, and interest bills earn no further interest.
- Bill by bill detail, and export to Excel, CSV, JSON or PDF.

#### Points for the CA panel
- Should GST be charged on interest billed to customers (it is a supply of the same nature as the principal supply)? Today it is posted without GST.
- Is interest on bills partly paid late (already settled) needed, or only on what is still open?

#### Not yet
- Interest on amounts that were paid late and are already settled (only open bills are counted).
- Interest debit note with GST.

<a id="f-acc-10"></a>

### 1.1.10 ACC-10 Budgets — In progress (75%)

_Budgets by ledger, cost centre and period, with variance._ Phase 2.

**Where:** Accounting › Planning › `BU01` Budgets

**Still to prove:** tests.

- New screen **Budgets (BU01)** under Accounting, Planning. A budget has a name and covers one financial year; a company can keep several (for example "Plan" and "Stretch").
- **Amounts:** a grid of every income and expense ledger and group, with a column for each month of the year and the year total. A group's amount covers all its ledgers (all levels below); give either the group or its ledgers. Balance-sheet ledgers and months outside the year are refused.
- **Fill from Last Year:** last year's actual income and expense of each ledger, month by month, raised or lowered by a percentage, as a starting point to change.
- **Budget vs Actual** for the months chosen: budget, actual from the books, difference and percentage for each head, with status. For expenses: Within or **Over Budget**; for income: **Below Target** or Target Met. Totals of income, expenses and profit against budget.
- Export to Excel, CSV, JSON or PDF.

#### Points for the CA panel
- Should budgets also cover cost centres and balance-sheet items (for example capital spending, loans)?
- Should an expense over budget warn at voucher entry, or only show here?

#### Not yet
- Budgets by cost centre or branch.
- A warning or approval when a payment would take an expense over its budget.

<a id="f-acc-11"></a>

### 1.1.11 ACC-11 Multi-currency — Built

_Foreign currency invoices, rates and exchange gain or loss._ Phase 1.

#### Rules
- A ledger can be kept in a foreign currency (export customer, import supplier, foreign bank account). Its currency cannot change once it has entries.
- Rates are rupees for one unit, by date. A voucher line takes the latest rate on or before its date; the user can change it.
- Rupee amount = currency amount x rate, always worked out by the server.
- Bills of a foreign party are tracked in that currency: receiving the full currency amount settles the bill, even at a different rate. Receiving more than is pending is refused.
- Exchange difference (AS 11 / Ind AS 21): Post Exchange Difference restates every foreign-currency balance at the rate of the chosen date. A settled bill leaves its realised gain or loss; an open balance its unrealised one. The journal goes to Exchange Gain or Loss (Indirect Expenses). Posting again on the same date finds nothing to post.
- Ledger report shows currency amount, rate and running currency balance.

#### Screen
FX01 Currencies and Rates.

<a id="f-acc-12"></a>

### 1.1.12 ACC-12 Recurring journals and deferred revenue/expense — In progress (75%)

_Automatic recurring entries and spreading of income or cost._ Phase 2.

**Where:** Accounting › Planning › `RE01` Recurring and Deferred Entries

**Still to prove:** tests.

- New screen **Recurring and Deferred Entries (RE01)** under Accounting, Planning.
- **Recurring journal:** a balanced entry (journal, payment or receipt) posted on a day of the month (1 to 28) every month, quarter, half-year or year, from a start date, until an end date, a number of times, or until stopped. Typical uses: depreciation, rent or salary provisions, standing instructions.
- **Prepaid or advance spread:** an amount paid or received in advance, spread evenly over 2 to 120 months; the last month takes the rounding so the total is exact.
  - Prepaid expense: each month Dr the expense, Cr the prepaid asset ledger. The asset ledger must be an asset and the other an expense.
  - Income received in advance: each month Dr the advance liability ledger, Cr the income. The ledgers must be a liability and an income.
- Entries are made on their own every hour (and on demand with **Post Due Now**) as the person who set the schedule up, through the normal voucher rules: balanced, lock date, financial year, user rights. The schedule is checked against the same rules when it is saved. A failed entry is shown with its reason and tried again on the next run.
- Each schedule shows its entry, next date, how many are done, status (Active, Paused, Ended) and its last entries, which open with a click. Schedules can be paused, resumed or ended.

#### Points for the CA panel
- Should deferrals follow days in each month (for example 31 or 30 days) rather than equal monthly amounts?
- Should a recurring journal be able to vary its amount (for example from a formula or the last actual)?

#### Not yet
- Spreading by days, and deferrals created straight from a purchase bill or sales invoice line.

<a id="f-acc-13"></a>

### 1.1.13 ACC-13 Year-end closing and lock dates — In progress (75%)

_Close the year, carry balances forward, lock filed periods._ Phase 1.

**Still to prove:** tests.

#### Lock date (PC02)
- No voucher on or before the lock date can be added, changed or cancelled (enforced in the database).
- Only the owner can move the lock date back.

#### Year-end close (PC01), owner only
Checks before closing: the year has ended; earlier years are closed; trial balance balances; opening balances agree; no drafts; closing stock entered; optional vouchers and post-dated cheques reviewed.
Closing opens the next year, carries closing stock forward by journal, closes the year and sets the lock date to its last day. Balance sheet ledgers carry forward; P&L goes to the Profit & Loss A/c.

<a id="f-acc-14"></a>

### 1.1.14 ACC-14 Schedule III financial statements — In progress (75%)

_Balance sheet and P&L; in Schedule III and LLP/proprietor formats._ Phase 1.

**Still to prove:** tests.

#### Balance sheet (BS02) and P&L (PL01)
- Heads come from each group's Schedule III code (see ACC-01).
- Comparatives: the balance sheet shows the previous year-end beside the date chosen; the P&L shows the same period one year earlier. Shown only when the books cover that period. Ledgers with a balance only last year still appear, with nil this year.
- Closing stock is entered by date (setting acc.closing_stock) until inventory valuation is built in Stage 2.
- P&L profit equals the profit in the balance sheet; the balance sheet must balance (both tested, also after year-end close).

#### Not yet
Notes to accounts; Ind AS format; GST output and input shown net or gross by choice.

<a id="f-acc-15"></a>

### 1.1.15 ACC-15 Bill-wise details and pending bills — In progress (75%)

_Track each bill against payments, sort pending bills by due date._ Phase 1.

**Where:** Accounting › Vouchers › `JV01` Journal Voucher · Accounting › Vouchers › `PV01` Payment Voucher · Accounting › Vouchers › `RV01` Receipt Voucher · Accounting › Vouchers › `CV01` Contra Voucher · Accounting › Vouchers › `DN01` Debit Note · Accounting › Vouchers › `CN01` Credit Note · Accounting › Vouchers › `SA01` Sales Voucher · Accounting › Vouchers › `PA01` Purchase Voucher

**Still to prove:** tests.

#### Rules
- Party ledgers can be bill-wise. Each line on such a party carries references: New bill, Against bill, Advance, On account.
- A bill-wise party line with no details gets a default reference (new bill for sales and purchases, on account for receipts and payments).
- Against: the bill must be pending, on the opposite side, and the amount cannot exceed what is pending.
- Pending bills list per party (used by the voucher form and ageing).

<a id="f-acc-16"></a>

### 1.1.16 ACC-16 Optional, memo, reversing and post-dated vouchers — In progress (75%)

_Draft entries that do not hit books until confirmed, auto-reversing and future-dated entries._ Phase 1.

**Where:** Accounting › Vouchers › `JV01` Journal Voucher · Accounting › Vouchers › `PV01` Payment Voucher · Accounting › Vouchers › `RV01` Receipt Voucher · Accounting › Vouchers › `CV01` Contra Voucher · Accounting › Vouchers › `DN01` Debit Note · Accounting › Vouchers › `CN01` Credit Note · Accounting › Vouchers › `SA01` Sales Voucher · Accounting › Vouchers › `PA01` Purchase Voucher

**Still to prove:** tests.

#### Rules
- Optional vouchers stay out of the books until made regular.
- Memorandum vouchers never affect the books.
- A reversing journal needs a reversing date after its own date; it counts in reports up to the day before that date.
- Post-dated vouchers stay out of the books until their date (see ACC-08).

<a id="f-acc-17"></a>

### 1.1.17 ACC-17 Voucher templates (voucher classes) — In progress (75%)

_Predefined ledger splits and defaults per voucher type._ Phase 2.

**Where:** Accounting › Vouchers › `JV01` Journal Voucher · Accounting › Vouchers › `PV01` Payment Voucher · Accounting › Vouchers › `RV01` Receipt Voucher · Accounting › Vouchers › `CV01` Contra Voucher · Accounting › Vouchers › `DN01` Debit Note · Accounting › Vouchers › `CN01` Credit Note · Accounting › Vouchers › `SA01` Sales Voucher · Accounting › Vouchers › `PA01` Purchase Voucher

**Still to prove:** tests.

- On every voucher screen (JV01, PV01, RV01, CV01, ...), card **Templates** on the right. API /api/voucher-templates.

#### What it does
A template is a named set of lines for one voucher type. Each line is a ledger on the debit or credit side with either
- a fixed amount (rent ₹25,000),
- a percentage of the amount you enter (office salary 60%), or
- the balance (at most one such line on each side).

On the voucher screen, choose a template, enter the amount and press **Apply**: the lines are filled and can be checked and changed before saving.
Ordinary voucher checks apply when it is saved. **Save as Template** turns the current balanced lines into a template: by default each line becomes a
share of the total with the last line on each side as the balance; tick **Fixed amounts** to keep the amounts as entered. Saving under an existing name replaces it.

#### Rules
- A template needs at least two lines, a debit and a credit, ledgers of this company, amounts above nil and percentages from 0 to 100.
- It must balance: fixed and percentage lines are checked against a sample amount when saved.
- If one side has no fixed or percentage line at all, that side's balance line takes the amount entered (e.g. the bank paying a salary split).
- Applying with fixed amounts larger than the amount entered is refused.
- Removing a template does not touch vouchers already made from it. Saves and removals are in the audit log.

#### Points for the CA panel
- Is "percentage of the amount" enough, or do you also want formulas (e.g. PF at 12% of basic only)?
- Should templates be shared across companies of the same group?

#### Not yet
- Item invoice templates (SI01/PI01 have their own copy-from-last).
- A separate master list screen for templates (they are managed from the voucher screen).

<a id="f-acc-18"></a>

### 1.1.18 ACC-18 Separate voucher number series — In progress (75%)

_Numbering per GST registration, branch or device, kept on insert and delete._ Phase 1.

**Still to prove:** tests.

#### Rules
- Each voucher type has one or more series (by branch or GSTIN). Numbers restart every financial year; {FY} in a prefix prints the year (SI/26-27/0001).
- GST invoice numbers: at most 16 characters, letters, digits, / and - only.
- The next number can only move forward. The format cannot change during a year once numbers are used.
- A number is unique per voucher type within a financial year (checked in the database). Drafts get a number only when posted.

#### Screen
NS01 Number Series.

<a id="f-acc-19"></a>

### 1.1.19 ACC-19 Cost categories and job costing — In progress (75%)

_Allocate income and cost to jobs and categories._ Phase 2.

**Where:** Accounting › Masters › `CC01` Cost Centres · Reports › Financial › `CR01` Cost Centre Report · Accounting › Planning › `JB01` Job Costing

**Still to prove:** tests.

- **Cost Centres (CC01)** now has two tabs: Cost Centres and Jobs, and Categories. Centres can be edited and moved under another centre.
- New **Cost Centre Report (CR01)** under Reports, Financial, and **Job Costing (JB01)** under Accounting, Planning.
- Sales invoices and purchase bills have a **Cost Centre / Job** field: it takes all their income or expense lines (goods, services, charges, and tax that becomes cost).
- On a voucher line, give one centre per category separated by commas (for example "Civil, Mehta Tower"); each takes the whole line. A split saved earlier is kept as it was.

#### Rules
- **Categories** say what may be allocated: income and expense lines (on by default), and asset and liability lines such as work in progress or advances (off by default).
- A line can be split over centres of several categories. **Within each category** the split must add up to the line amount. The same centre cannot be given twice on a line.
- A centre can be a **job**, with a customer, start date, contract value (before GST) and cost budget.
- **Closing a job** fixes a closing date. Nothing can be booked to the job after that date until it is reopened. A job cannot be closed from a date earlier than an entry already booked to it.
- A cost centre used in entries, or with centres under it, cannot be deleted. A category with centres cannot be deleted. A centre cannot be put under itself.

#### Reports
- **Cost Centre Report**: for the period chosen, income, expense and net for every centre of a category. A centre's figures include the centres under it. The report also shows how much of the income and expenses in the books is not allocated in that category. Click a centre to see its ledgers and entries.
- **Job Costing**: figures run from the job's first entry to date and are not limited to one year.
  - Cost = expenses plus asset lines (work in progress) booked to the job.
  - It also shows budget used %, billed against the contract value, amount still to bill, profit and margin.
  - Flags: over budget, 90% or more of the budget used, billed more than the contract value, and a closed job with part of its value not billed.

#### Points for the CA panel
- Should a closed job's work in progress be moved to cost of sales automatically when it is closed?
- Is "cost = expense + WIP booked" right for contract accounting (Ind AS 115 / AS 7 percentage-of-completion)? Revenue recognition by stage is not done yet.
- Should allocation be compulsory for some ledgers (Tally's "cost centres are applicable")? It is optional for now.

#### Not yet
- Percentage splits on voucher lines in the screen (the API takes any split).
- Cost centres on individual invoice lines (the whole invoice goes to one centre).
- Percentage-of-completion revenue and WIP transfer on closing.

<a id="f-acc-20"></a>

### 1.1.20 ACC-20 Bank reconciliation statement and cheque register — In progress (75%)

_Manual and auto BRS, cheque register, deposit slips._ Phase 1.

**Still to prove:** tests.

#### BRS (BR01)
- Mark the bank date on each entry; unreconciled entries give the balance as per bank: books balance, plus cheques issued not presented, less cheques deposited not credited.
- If a statement balance is given, the difference from the expected balance is shown.

#### Cheque register (CH01)
All cheques issued and received with status pending, cleared (bank date) or cancelled; print button for issued cheques.

<a id="f-acc-21"></a>

### 1.1.21 ACC-21 e-Payments from books — In progress (75%)

_Send payments to the bank from the voucher and track status._ Phase 2.

**Where:** Accounting › Banking › `EP01` e-Payments · Accounting › Banking › `EPB1` Payment Batches

**Still to prove:** tests.

#### What it does
- Lists payment vouchers (posted, not held for approval) whose bank line is NEFT, RTGS or IMPS, not yet seen in the bank statement and not already in a batch.
- Checks each: party on the payment, beneficiary account number (6 to 20 letters or digits) and IFSC (4 letters, 0, 6 letters or digits) from the party's ledger bank details; RTGS only from ₹2 lakh; IMPS up to ₹5 lakh.
- A batch (EP/0001...) is for one bank account. Its bulk-upload file has: payment type, debit account, beneficiary name, account, IFSC, amount, value date, reference (voucher number), remarks. Comma (.csv) or pipe (.txt) separated.
- Batch life: file made → marked sent to the bank → each payment paid (UTR, 10 to 22 letters or digits; written on the voucher's instrument number if blank) or failed (reason). A batch is finished when no payment is left with the bank. A batch not yet sent can be cancelled.
- Follow Statement: payments reconciled in bank reconciliation become paid, with the UTR from the statement; a deposit of the same amount after the batch date whose text says return, reject, reversal or failure marks the payment failed. A failed payment can be put in a new batch.
- API: GET /api/epay/pending, GET/POST /api/epay/batches, GET /api/epay/batches/:id, GET /api/epay/batches/:id/file, POST /api/epay/batches/:id/sent, /cancel, POST /api/epay/items/:id/status, POST /api/epay/follow.

#### Points for the CA panel
- A failed or returned payment stays in the books until the user cancels the voucher or sends it again; the app does not reverse it by itself. Is that the right default?
- Bank file layouts differ by bank; the generic layout fits most corporate net banking "bulk upload with mapping". Tell us the banks your clients use first.

#### Not yet
- Direct sending through a bank's API (needs the bank's tie-up and usually a fee: will ask before taking up); maker-checker inside the batch (payment approvals already apply to the vouchers); beneficiary name check (penny drop).

<a id="f-acc-22"></a>

### 1.1.22 ACC-22 Ratio analysis, cash flow and funds flow — In progress (75%)

_Key ratios, cash flow and funds flow statements._ Phase 1.

**Still to prove:** tests.

#### Cash flow (CF01)
AS 3 indirect method: profit, adjusted for non-cash items and working capital changes; investing and financing activities. The closing figure ties to cash and bank balances (tested).

#### Ratios (RA01)
Current ratio, quick ratio, debt-equity, interest coverage, gross and net profit margin, return on capital employed, debtor days, creditor days, inventory days.

#### Funds flow (FF01)
- Sources and uses of funds for a period: funds from operations (profit plus depreciation and other items that use no funds), capital introduced or withdrawn, long-term borrowings raised or repaid, fixed assets and investments bought or sold (fixed assets before depreciation).
- Schedule of changes in working capital: current assets less current liabilities, opening and closing; bank overdraft counts as working capital.
- Sources less uses must equal the change in working capital (shown as a check; tested).

<a id="f-acc-23"></a>

### 1.1.23 ACC-23 Scenario and what-if reports — In progress (75%)

_See reports with or without optional and provisional entries._ Phase 3.

**Still to prove:** tests.

#### What it does
Trial Balance (TB01), Profit and Loss (PL01) and Balance Sheet (BS02) leave held entries out of the books. Held entries are vouchers saved
as optional, and entries waiting for approval.

When the period has held entries, the report:
- lists them under a "not included" card; and
- shows a switch, "What if the N held entries were posted". Turn it on to see the same report as if they were posted. The report is marked
  "What-if" while the switch is on.

Profit and Loss also shows the profit in the books and the profit with the held entries, plus the difference.

Nothing is posted. Turning the switch off, or posting or approving the entries, returns to the books.

#### Rules
- Held entries before the period change the openings, and those inside the period change the movements, exactly as posting would.
- Reversing entries (reverse_on) are respected the same way as for posted ones.
- The trial balance and the balance sheet still balance in the what-if view.

#### API
`held=1` on /api/reports/trial-balance, /api/reports/profit-loss and /api/reports/balance-sheet.
Each response also carries `held`, `heldEntries` and, for P&L, `whatIf`: {booksProfit, withHeldProfit}.

#### Files
server/src/routes/reports.ts (tb with held, heldList), web/src/screens/statements.tsx (HeldSwitch, HeldList), trialbalance.tsx, tests/whatif.test.ts.

<a id="f-acc-24"></a>

### 1.1.24 ACC-24 Exception reports and data verification — In progress (75%)

_Negative stock or cash, missing details, analyse and verify books._ Phase 1.

**Where:** Reports › Books › `EX01` Exceptions

**Still to prove:** tests.

#### Checks (EX01)
Negative cash; ledgers on the wrong side; invalid GSTINs; cash payments over 10,000 (s.40A(3)); cash receipts of 2 lakh or more (s.269ST); gaps in voucher numbers; drafts left; vouchers without narration; possible duplicate entries; opening balance difference.
Each finding links to the voucher or ledger.

<a id="f-acc-25"></a>

### 1.1.25 ACC-25 Books and trial balance — In progress (75%)

_Day book, ledger account with running balance, trial balance with drill-down to vouchers._ Phase 1.

**Where:** Reports › Books › `DB01` Day Book · Reports › Books › `LR01` Ledger · Reports › Financial › `TB01` Trial Balance

**Still to prove:** tests.

#### Reports
- Day book (DB01): all vouchers for a period by date.
- Ledger (LR01): opening, entries with running balance, closing; foreign ledgers also in their currency.
- Trial balance (TB01): opening, debit, credit, closing per ledger, grouped; total debit equals total credit (tested).
All reports read one source (book_line view and trial_balance function), so figures agree everywhere. Excel (CSV) export and print on each.

<a id="f-flw-06"></a>

### 1.1.26 FLW-06 Settle oldest bills first — In progress (55%)

_On a receipt or payment, one amount against a bill-wise party is split over its pending bills from the oldest (credit settles receivables, debit payables); anything left stays on account._ Phase 1.

**Where:** Accounting › Vouchers › `JV01` Journal Voucher · Accounting › Vouchers › `PV01` Payment Voucher · Accounting › Vouchers › `RV01` Receipt Voucher · Accounting › Vouchers › `CV01` Contra Voucher · Accounting › Vouchers › `DN01` Debit Note · Accounting › Vouchers › `CN01` Credit Note · Accounting › Vouchers › `SA01` Sales Voucher · Accounting › Vouchers › `PA01` Purchase Voucher

**Still to prove:** database, tests.

#### What it does
- On a bill-wise party line of a receipt or payment, the bill type "Oldest bills first" takes one amount and, when saved, splits it over the party's pending bills from the oldest bill date: a credit (money received from a customer) settles receivable bills, a debit (money paid to a supplier) settles payable bills. Each bill gets an "Against" reference for the part it takes; whatever is left over is kept "On account".
- The line shows beforehand which bills will be settled and what stays on account.
- Only for a single rupee amount on the line (not for foreign-currency lines or lines already split by hand).
- API: a bill `{ ref_type: 'fifo', amount }` on POST/PUT /api/vouchers is expanded by the server (`oldestFirst` in routes/vouchers.ts).
- Why: one cheque or NEFT often pays several invoices; Zoho applies a payment across invoices and Tally offers bill-wise auto allocation. Before this, the user needed one voucher line per bill.

#### Points for the CA panel
- Oldest is by bill date, not due date. Should disputed bills be skipped?

<a id="f-1-2"></a>

## 1.2 GST compliance — 0 of 20 built

<a id="f-gst-01"></a>

### 1.2.1 GST-01 GSTR-1 and GSTR-1A — In progress (75%)

_Prepare, check and file outward returns._ Phase 1.

**Where:** Accounting › GST Returns › `G101` GSTR-1

**Still to prove:** tests.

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
- Checks: lines without an HSN, HSN shorter than the required digits (4 or 6, Company Settings), and sales vouchers entered with output tax but without invoice lines (they cannot be reported until entered as invoices).
- Tie: when the company has one GSTIN, the net tax in GSTR-1 is compared with the output CGST, SGST, IGST and cess ledgers for the month; any difference is shown.
- The summary and HSN tables export to Excel (CSV).

#### Points for the CA panel
- Items at 0% are all reported as nil rated. Should items carry a flag for exempt and non-GST supplies, so table 8 is split three ways?
- Exports go on the B2C tab of the HSN summary. Please confirm this is how you report them.
- Credit notes on nil-rated lines are not reported in table 8 (the table has no place for them). Is that your practice?

#### Not yet
GSTR-1A and table 9A/10/11 amendments, reverse-charge supplies (4B), e-commerce supplies (14, 15), advances (11), the portal JSON file (GST-12), marking a month as filed and locking it.

<a id="f-gst-02"></a>

### 1.2.2 GST-02 GSTR-3B — In progress (75%)

_Prepare 3B from books, locked to GSTR-1 and 2B._ Phase 1.

**Where:** Accounting › GST Returns › `G3B1` GSTR-3B

**Still to prove:** tests.

- G3B1 GSTR-3B for one GSTIN and month. Outward supplies are taken from the month's GSTR-1, so the two returns always agree.
- 3.1(a) taxable outward supplies: B2B (other than SEZ), B2C large and B2C others, less credit notes on them. 3.1(b) zero rated: exports and SEZ supplies, less their credit notes. 3.1(c): nil-rated supplies. 3.1(d) reverse charge and 3.1(e) non-GST show nil until those features are built.
- 3.2: inter-state supplies to unregistered buyers (B2C large and B2C others, less B2C large credit notes) and to composition dealers, by place of supply.
- 4(A): input tax from the month's purchase bills less debit notes issued to this GSTIN: from overseas suppliers as import of goods or services, the rest as all other ITC. 4(C) net ITC. Input tax in the books for the month is shown beside it.
- 5: purchases from composition dealers and nil-rated purchases, inter and intra-state. Bills from composition and unregistered suppliers now carry no GST.
- 6.1 Payment: tax payable per head; credit brought forward (the input tax ledgers' balance before the month); credit used in the Rule 88A order (IGST credit first: IGST, then CGST and SGST where their own credit falls short; then CGST credit for CGST then IGST; SGST credit for SGST then IGST; cess only for cess); cash payable; credit carried forward.
- Post Set-off Journal: dated the last day of the month, debits the output tax ledgers by the tax payable, credits the input tax ledgers by the credit used and GST Payable by the cash due. Allowed only when GSTR-1 ties to the output tax in the books and the purchase bills tie to the input tax in the books, and only once a month (cancel the journal to post again). Set-off journals are left out of the next month's figures.
- The return exports to Excel (CSV).

#### Points for the CA panel
- ITC is taken from the purchase bills entered. Rule 36(4) limits it to what appears in GSTR-2B; the 2B match (GST-04) will show bills not yet in 2B. Should 3B take only matched credit once that is built?
- When IGST credit is left after IGST, Numera uses it first for CGST or SGST where their own credit falls short, to keep cash payment lowest. Is that your preference?
- Customs IGST on imports (bill of entry) is not yet entered separately; import ITC comes only from bills from overseas suppliers.

#### Not yet
ITC reversals 4(B) and ineligible credit 4(D), reverse charge 3.1(d) and 4(A)(3), e-commerce supplies 3.1.1, interest and late fee 5.1, quarterly returns (QRMP), the portal JSON file, marking a month as filed.

<a id="f-gst-03"></a>

### 1.2.3 GST-03 IMS actions — In progress (75%)

_Accept, reject or keep pending supplier invoices._ Phase 1.

**Where:** Accounting › GST Returns › `IM01` IMS Actions

**Still to prove:** tests.

- IM01 lists every bill, credit note and debit note that suppliers reported for the month, taken from the GSTR-2B (or IMS download) JSON uploaded on G2B1.
- Each document is matched to your purchase bills by supplier GSTIN and bill number (G2B1 rules), and Numera suggests an action:
  - Matches your bill: Accept.
  - Value, tax, date or reverse-charge flag differs: Pending, with the difference shown.
  - Not in your books: Pending, with the note "reject if you did not receive it, keep pending if the bill is still to come".
- For each document you choose Accept, Reject or Pending, or leave it with no action. The portal treats no action as accepted when it generates GSTR-2B.
- A reason is required to reject. Actions are kept per GSTIN and document, carry over to later months, can be cleared, and are recorded in the audit log.
- Credit totals: accepted (including no action), pending, and rejected. Credit notes reduce the total.
- GQ01 GST Checks lists bills still in your books that you rejected in IMS ("Fix before filing"): either cancel the bill or change the action.
- Exports to Excel (CSV) for keying the same actions on the portal.

#### Points for the CA panel
- Should Numera suggest Reject automatically for documents not in the books after a set number of days, or always leave it to the user?
- Credit notes from suppliers: should a rejected credit note be flagged (it means credit is kept that the supplier has reduced)?

#### Not yet
- Sending actions to the portal and fetching IMS records directly. This needs a GST Suvidha Provider (paid, waiting for approval). Today the actions are keyed on the portal.
- Pending carried to a later month, with reminders before the GSTR-3B due date.

<a id="f-gst-04"></a>

### 1.2.4 GST-04 GSTR-2B reconciliation — In progress (75%)

_Match purchase bills with 2B before claiming ITC._ Phase 1.

**Where:** Accounting › GST Returns › `G2B1` GSTR-2B Match

**Still to prove:** tests.

- G2B1 GSTR-2B Match: the user downloads the month's GSTR-2B (JSON) from the GST portal and uploads it. Numera checks the file is for this GSTIN and the month chosen, and keeps it (a new upload for the same month replaces it).
- Bills (B2B) and supplier credit and debit notes (CDNR) are read with their taxable value, IGST, CGST, SGST, cess, ITC availability and reverse-charge flag.
- Each 2B bill is matched to a purchase bill by supplier GSTIN and bill number. Numbers are compared ignoring separators and leading zeros (KD/2026/0012 matches KD-2026-12). A supplier's credit note is matched to our debit note to that supplier with the same tax.
- Status: Matched; Mismatch (taxable value or tax differs by more than ₹1, the bill date differs, 2B says ITC not available, or reverse charge); In 2B only (no bill in the books); In books only (a bill with GST from a registered supplier that the supplier has not reported).
- Bills entered in earlier months (from the start of the previous financial year) that have not appeared in any 2B are listed too; a bill reported in another month's 2B is not listed as missing.
- Totals: input tax available as per 2B (net of supplier credit notes, excluding ITC not available and reverse charge), matched with bills, and in bills entered this month.
- The list exports to Excel (CSV).

#### Points for the CA panel
- Matching tolerance is ₹1 on the total of taxable value and tax. Is that the tolerance you use, or should it be a company setting?
- Should a bill whose supplier has not reported it by the 2B of the following month be flagged for ITC reversal (Rule 37A, 30 September of the next year)?

#### Not yet
Fetching 2B from the portal through a GSP, IMS accept/reject/pending actions (GST-03), matching ISD, import (IMPG) and amendment sections, suggestions for near-matches with a different number, linking 3B ITC to matched credit only.

<a id="f-gst-05"></a>

### 1.2.5 GST-05 ITC tracking and blocked credit — In progress (75%)

_Track eligible, blocked and reversed input tax credit._ Phase 1.

**Where:** Accounting › GST Returns › `G3B1` GSTR-3B · Inventory › Stock › `IT01` Items

**Still to prove:** tests.

- Every item has an input tax credit type (IT01 Items): inputs, capital goods, input services, or blocked under section 17(5) (for example food and gifts, motor vehicles, works contracts for immovable property).
- On a purchase bill, the GST on a blocked item is not taken as credit: the purchase ledger and the item's stock value carry the tax as cost; only eligible tax goes to the input tax ledgers. A purchase return of such an item takes the same cost back out.
- Bills from composition dealers and unregistered suppliers carry no GST.
- GSTR-3B: table 4(A) shows all tax on purchase bills (blocked included), 4(B)(1) reverses the blocked part, 4(C) is the net. Set-off and the tie to the books use the net.
- ITC1 ITC Register, for any period: each purchase bill and debit note with eligible and blocked tax, whether the supplier has reported the bill in an uploaded GSTR-2B, and the payment position for bill-wise suppliers.
- Rule 37: a bill still unpaid more than 180 days after its date is flagged; the credit on the unpaid part is totalled as "to reverse" (credit can be re-availed when paid).
- Totals by credit type (inputs, capital goods, input services, blocked, to reverse) and filters for bills not in 2B, unpaid over 180 days and blocked. Exports to Excel (CSV).

#### Points for the CA panel
- Blocked credit is set per item. Some 17(5) cases depend on use (a vehicle used for transport of goods is allowed). Should the purchase line allow overriding the item's setting?
- The Rule 37 amount is proportional to the unpaid share of the bill. Is that how you compute partial reversals?
- Credit on capital goods is taken in full on the bill. Should Numera track depreciation claimed on the tax portion (section 16(3))?

#### Not yet
Posting the Rule 37 and Rule 42/43 reversal journals, re-availment on payment, common credit split for exempt supplies (Rule 42/43), ITC-04 job work, credit ledger balance check against the portal.

<a id="f-gst-06"></a>

### 1.2.6 GST-06 Reverse charge — In progress (75%)

_RCM on purchases with self-invoice._ Phase 1.

**Where:** Accounting › GST Returns › `G3B1` GSTR-3B · Inventory › Stock › `IT01` Items

**Still to prove:** tests.

- An item can be marked "reverse charge on purchases" (IT01 Items) for goods and services notified under section 9(3) of the CGST Act and 5(3) of the IGST Act: for example goods transport agency, legal services by an advocate, security services, sponsorship, services of directors.
- On a purchase bill, tax on such a line is worked out at the item's rate even when the supplier is unregistered or a composition dealer, but it is not part of the supplier's bill: the supplier is owed the value only.
- Books: input tax ledgers are debited (or the cost, if the item's credit is blocked) and new ledgers CGST/SGST/IGST/Cess Payable (RCM) under Duties & Taxes are credited.
- GSTR-3B: 3.1(d) shows the value and tax; 4(A)(3) shows the credit. Reverse-charge tax is paid in cash only (section 49(4)): it is added to the cash column and is not set off against credit. The set-off journal debits the RCM payable ledgers and credits GST Payable.
- The set-off is refused if the RCM payable in the books differs from the bills.
- A purchase return of a reverse-charge line reverses the RCM payable and the credit; the supplier is debited only with the value.
- GSTR-2B match: a 2B bill marked reverse charge matches a reverse-charge bill without being flagged; a difference either way is shown.

#### Points for the CA panel
- Credit on reverse-charge tax is taken in the same month's 3B as the tax is paid. Please confirm this is how you file.
- A self-invoice is required when the supplier is unregistered (section 31(3)(f)) and a payment voucher on payment (31(3)(g)). Numera does not yet print these.
- Section 9(4) (purchases by promoters from unregistered suppliers) is not covered.

#### Not yet
Self-invoice and payment voucher printing, outward supplies on reverse charge (GSTR-1 table 4B, for example a GTA charging on RCM), import of services under reverse charge, the 9(4) cases.

<a id="f-gst-07"></a>

### 1.2.7 GST-07 Composition scheme — In progress (75%)

_Bill of supply and CMP-08 for composition dealers._ Phase 1.

**Where:** Accounting › GST Returns › `CMP1` CMP-08 (Composition)

**Still to prove:** tests.

- A GSTIN is under composition when its registration type on GS01 is Composition. Everything below follows from that, per GSTIN.
- **Sales** are bills of supply: no tax is charged on any line, the item's GST rate is kept for reporting only (shown as "—" on the print), and the print carries "Composition taxable person, not eligible to collect tax on supplies".
- **Inter-state sales are refused** (section 10(2)(c)): the place of supply must be the dealer's own state.
- **Sales returns** of a bill of supply carry no tax either.
- **Purchases**: the supplier's GST is charged as on the bill, but no credit is taken. The tax goes into the purchase cost and the stock value (the same treatment as blocked credit), including tax on freight and other charges on the bill.
- **Reverse charge**: on items marked reverse charge, the dealer owes the tax at the normal rate. It is credited to "X Payable (RCM)" and, with no credit, also goes into cost.
- **CMP-08 (CMP1)**, for each quarter (April to June, July to September, October to December, January to March):
  - **Category and rate.** The category is set on CO01 Settings, and the rate follows rule 7:
    - Trader: 1% of the turnover of taxable supplies. Exempt and nil-rated sales are left out.
    - Manufacturer: 1% of the turnover in the state.
    - Restaurant: 5%.
    - Services under section 10(2A): 6%.
    - In each case the tax is split half CGST and half SGST.
  - **Turnover** is bills of supply less credit notes in the quarter. It includes freight and other charges billed. A line with a 0% item rate counts as exempt or nil-rated.
  - **Table 3** shows three rows:
    - Row 1: outward supplies, including exempt supplies, with the tax on turnover.
    - Row 2: inward supplies under reverse charge, net of debit notes.
    - Row 3: the total payable.
  - **Due date** is the 18th of the month after the quarter.
  - **Posting** makes one journal dated the last day of the quarter:
    - Dr Composition Tax (Indirect Expenses), because composition tax cannot be collected and is a cost.
    - Dr each "X Payable (RCM)".
    - Cr GST Payable for the cash to pay.
  - The quarter is then marked posted, and posting again is refused. Entries in the quarter made or changed afterwards are listed on GQ01 GST Checks.
- GSTR-1 and GSTR-3B are refused for a composition GSTIN, with a pointer to CMP-08.

#### Points for the CA panel
- Traders: is "turnover of taxable supplies" right to exclude exempt and nil-rated sales, as rule 7 now reads? Should non-taxable supplies such as sale of land be handled separately?
- Should a composition dealer's purchase tax go to a separate "GST on purchases (no credit)" ledger rather than into the purchase account?
- Supplies under 10(2A) beside goods: should a dealer be able to set the category per item rather than per company?

#### Not yet
- GSTR-4 annual return and the opening/closing ITC reversal on opting in or out (ITC-03 / ITC-01).
- Interest for late payment of CMP-08.
- Portal JSON for CMP-08 (filed online today; the screen gives the figures to key in).
- The ₹1.5 crore (₹75 lakh in special category states) turnover limit warning.

<a id="f-gst-08"></a>

### 1.2.8 GST-08 GSTR-9 annual return data — In progress (75%)

_Year summary for the annual return._ Phase 2.

**Where:** Accounting › GST Returns › `G901` GSTR-9 Annual

**Still to prove:** tests.

G901 shows the annual return's tables for a financial year and GSTIN, built with the same rules as the monthly returns. Exports to Excel (CSV).

#### How each table is built
- **Table 4** (tax payable):
  - B2C (B2C large and others), B2B, exports with tax, SEZ with tax, deemed exports.
  - Inward supplies on reverse charge.
  - Credit notes on these, deducted.
  - 4N total.
- **Table 5** (no tax payable):
  - Exports and SEZ supplies without tax (LUT).
  - Exempt, nil-rated and non-GST supplies.
  - Credit notes on these.
  - 5N total.
- **Turnover** = 4N less reverse-charge inward supplies, plus 5N.
- **Table 6** (credit availed): 6A as availed in GSTR-3B (table 4A), and 6B split into inputs, capital goods and input services by each item's credit type. Blocked credit is shown as availed, under inputs, and reversed in Table 7, the same as in GSTR-3B. Reverse charge comes next, then 6O total and 6J, the difference from 6A.
- **Table 7** (reversed):
  - 7A Rule 37: bills unpaid after 180 days, as on the earlier of today and the year end.
  - 7E Section 17(5): blocked credit.
  - 7J net credit.
- **Table 8**: credit in the uploaded GSTR-2B files of the year (bills less supplier credit notes, credit available and not reverse charge), against 6B, and the difference. The screen shows how many months of 2B are uploaded.
- **Table 9**: tax payable by head (4N), how much of it the posted set-off journals settled, and the credit of each head used. Cash paid comes through GST Payable and the electronic cash ledger.
- **Table 17**: HSN summary of outward supplies (B2B and B2C together).
- **Table 18**: HSN summary of inward supplies (bills less debit notes).

#### Points for the CA panel
- **Blocked credit.** Should it be shown in 6B and reversed in 7E (as now, matching GSTR-3B), or left out of 6B? Table 6 instructions allow either if consistent.
- **Table 9.** Should it show tax paid split by the head of credit used (IGST credit paying CGST and so on), as the return form does?
- **Tables 10 to 14.** Should these be worked out from the next year's April to November entries for this year? They cover amendments and credit taken in the next year.

#### Not yet
- Tables 10 to 16 (next-year amendments, late fee, demands, composition and job-work details).
- GSTR-9C reconciliation with the audited accounts.
- The portal JSON for GSTR-9.

<a id="f-gst-09"></a>

### 1.2.9 GST-09 GSTIN validation and status check — In progress (75%)

_Check a party's GSTIN and filing status._ Phase 1.

**Where:** Accounting › GST Returns › `GQ01` GST Checks · Accounting › Masters › `LD01` Ledgers · Sales › Masters › `CU01` Customers

**Still to prove:** tests.

- Every GSTIN typed into Numera (party ledgers on LD01, the company's own registrations on GS01) is checked offline:
  - 15 characters, in the pattern state code (2 digits), PAN (10), entity number (1), Z, check character.
  - The state code must be a GST state or UT code (01 to 38, 97 other territory, 99 centre jurisdiction).
  - The PAN inside the GSTIN must match the PAN on the ledger, and the ledger's state is taken from the GSTIN.
  - The 15th character must equal the check character worked out from the first 14 the way the GST portal does it (each character's value 0 to 35, multiplied by 1 and 2 in turn, digits of each product in base 36 added, check = 36 minus the total mod 36). This catches almost every single mistyped character and most swapped pairs.
- A format or state-code error stops the save. A wrong check character does not stop it (old masters and sample data have such GSTINs) but the save returns a warning, the form shows it as you type, and GQ01 GST Checks lists every such GSTIN until it is corrected.
- For the company's own GSTIN the warning adds that a GSTIN cannot be changed once added, so it should be checked against the registration certificate first.
- Special GSTINs with other layouts (UN bodies, non-resident online service providers, TDS/TCS registrations) pass the length and state test and are left to the portal.

#### Points for the CA panel
- Should a wrong check character block the save for new parties (with an override for the owner), rather than only warn?
- Is a mismatch between the GSTIN's state and the party's address state ever acceptable (for example a branch billing address)? Today the GSTIN's state always wins.

#### Not yet
- Live status check on the GST portal (active, suspended, cancelled; legal and trade name; filing status of GSTR-1 and 3B). This needs a GST Suvidha Provider subscription, which is paid and waits for approval.
- Periodic re-check of all supplier GSTINs and a supplier compliance score built on filing history.

<a id="f-gst-10"></a>

### 1.2.10 GST-10 GST notice tracking — In progress (75%)

_Log notices, due dates and replies._ Phase 2.

**Where:** Accounting › Tax Compliance › `NT01` GST Notices

**Still to prove:** tests.

- NT01 GST Notices keeps every notice or letter from the department for the company's GSTINs: form, reference number, notice date, date received, section, tax period, what it is about, tax, interest and penalty proposed, and who is handling it (staff or CA).
- The same form and reference number cannot be logged twice for a GSTIN.
- The reply due date is worked out from the form, counted from the date of the notice. It can be changed to the date printed on the notice.

  | Form | What it is | Answer with | Time allowed |
  |---|---|---|---|
  | ASMT-10 | Scrutiny of returns (s. 61, r. 99) | ASMT-11 | 30 days |
  | DRC-01A | Intimation before show cause notice (r. 142(1A)) | DRC-01A Part B | 30 days |
  | DRC-01 | Show cause notice (s. 73/74/74A) | DRC-06 | 30 days |
  | DRC-01B | GSTR-1 tax more than GSTR-3B (r. 88C) | DRC-01B Part B | 7 days |
  | DRC-01C | ITC in GSTR-3B more than GSTR-2B (r. 88D) | DRC-01C Part B | 7 days |
  | REG-03 | Clarification on registration application (r. 9) | REG-04 | 7 working days |
  | REG-17 | Show cause notice for cancelling registration (r. 22) | REG-18 | 7 working days |
  | GSTR-3A | Return not filed (s. 46) | File the return | 15 days |
  | CMP-05 | Composition eligibility (r. 6(4)) | CMP-06 | 15 days |
  | ADT-01 | Audit by the department (s. 65) | Records on the date given | 15 days |
  | RFD-08 | Show cause notice on a refund (r. 92(3)) | RFD-09 | 15 days |
  | DRC-07 | Order: summary of demand | Pay (DRC-03) or appeal (APL-01) | 3 months |
  | Other | Any other notice or letter | As stated | 30 days |

  Working days skip Sundays only. Public holidays are not known to Numera, so the screen asks the user to check the notice.
- What happened since is recorded as steps, each with a date, reference and details:
  - **Reply filed**: needs the acknowledgement number or what the reply said. The notice moves to Replied.
  - **Hearing fixed**: needs the hearing date. The next hearing date is shown.
  - **More time given**: needs a new due date, later than the current one. The due date moves.
  - **Order received**: tax, interest and penalty confirmed. With a demand, the notice moves to Order passed and the due date becomes the appeal date, 3 months from the order (s. 107). With no demand, the notice closes.
  - **Paid**: amount and the DRC-03 or challan (CPIN) reference. The unpaid demand goes down.
  - **Appeal filed**: needs the APL-01 acknowledgement number.
  - **Note**: free text.
- Dates of steps cannot be before the notice or in the future (notes excepted).
- A notice is closed with a line saying how it ended. A closed notice takes no more steps until it is reopened.
- Summary at the top: open notices, overdue, due within 7 days, and demand not yet paid (proposed or confirmed, less payments).
- GQ01 GST Checks shows open notices, and orders awaiting appeal or payment, that are due within 7 days or overdue, as "Fix before filing".
- Every change is recorded in the audit log. The list exports to Excel (CSV).

#### Points for the CA panel
- Are the default reply periods right for your practice? In particular DRC-01A (the time is usually set in the intimation) and ADT-01.
- Should the appeal date count from the date the order is communicated rather than its date? Numera uses the date entered on the order step.
- Should payments made on the notice also post a DRC-03 voucher to the books automatically? Today the payment is entered in the books separately.

#### Not yet
- Fetching notices from the GST portal (Additional Notices and Orders). This needs a GST Suvidha Provider (paid, waiting for approval).
- Attaching the notice PDF and reply documents.
- Email or WhatsApp reminders before the due date (part of PLT-17 notifications).

<a id="f-gst-11"></a>

### 1.2.11 GST-11 QRMP and IFF support — In progress (75%)

_Quarterly returns with monthly payment and invoice furnishing._ Phase 1.

**Where:** Accounting › GST Returns › `QR01` QRMP (Quarterly)

**Still to prove:** tests.

- A GSTIN that has opted into the Quarterly Return Monthly Payment scheme is marked Quarterly on GS01. QR01 works quarter by quarter (April to June, July to September, October to December, January to March).
- **Months 1 and 2**, for each:
  - **IFF**: B2B invoices and credit/debit notes to registered buyers in the month. It shows the count and value, a ₹50 lakh warning, a due date of the 13th of the next month, and the JSON in the portal's GSTR-1 layout for that month.
  - **PMT-06**, due the 25th of the next month, by either method:
    - Fixed sum: 35% of the tax paid in cash for the previous quarter, worked out from that quarter's figures, head by head and rounded to the rupee.
    - Self-assessment: that month's tax less that month's input credit, in the Rule 88A order.
  - **Saving a deposit** posts a payment voucher: Dr Electronic Cash Ledger (Current Assets), Cr the chosen bank or cash ledger. PMT-06 is refused for the third month of a quarter.
- **The quarter**:
  - GSTR-1 and GSTR-3B are worked out on the whole quarter. The portal files carry the quarter's last month as the return period (for example 092026). GSTR-1 is due the 13th after the quarter. GSTR-3B is due the 22nd or the 24th, depending on the state (Notification 76/2020-CT).
  - The set-off is posted once for the quarter:
    - The cash part is paid first from the PMT-06 deposits, head by head (Cr Electronic Cash Ledger).
    - The rest goes to GST Payable.
    - Deposits left over stay in the Electronic Cash Ledger, to be used later or claimed as a refund.
  - The quarter is then marked posted for all three months, so GQ01 lists later changes.
- **Monthly GSTR-3B set-off is refused** for a QRMP GSTIN, and a quarter is refused for a monthly GSTIN.

#### Points for the CA panel
- Fixed sum: the first quarter after moving from monthly returns should use 100% of the last month's cash tax. Today it always uses 35% of the previous quarter. Should Numera ask which applies?
- Self-assessment for month 2: should month 1's unused deposit or credit be carried into the month 2 figure?
- No interest is worked out when deposits are short (section 50, for the self-assessment method).

#### Not yet
- **IFF filing record.** Numera does not yet record which IFF was actually filed, so the quarter's GSTR-1 file still contains all B2B invoices of the quarter. If IFF was used, upload months 1 and 2 through IFF, then remove those invoices from the quarter's file.
- **Opt-in checks.** No warning yet for the ₹5 crore turnover limit, or for the opt-in/opt-out windows.

<a id="f-gst-12"></a>

### 1.2.12 GST-12 Return JSON and Excel export — In progress (75%)

_Export returns for offline tool or CA filing._ Phase 1.

**Where:** Accounting › GST Returns › `G101` GSTR-1 · Accounting › GST Returns › `G3B1` GSTR-3B

**Still to prove:** tests.

- G101 GSTR-1: "Portal JSON" makes the file the GST portal accepts for upload (Returns › GSTR-1 › Prepare offline › Upload), named GSTR1_<GSTIN>_<MMYYYY>.json. Sections: b2b (by buyer GSTIN, with invoice type R, SEWP, SEWOP, DE), b2cl (by place of supply), b2cs, exp (WPAY / WOPAY), nil, cdnr, cdnur, hsn (B2B and B2C tabs) and doc_issue. Dates are dd-mm-yyyy. Intra-state rows carry CGST and SGST; inter-state and SEZ rows carry IGST.
- "Excel (Offline Tool)": a workbook with the sheets of the GST offline tool's template (b2b, b2cl, b2cs, cdnr, cdnur, exp, exemp, hsn(b2b), hsn(b2c), docs) and its column headings, so it can be pasted into the tool or checked by the CA. Place of supply is written as "27-Maharashtra".
- G3B1 GSTR-3B: "Portal JSON" with 3.1 (osup_det, osup_zero, osup_nil_exmp, isup_rev, osup_nongst), 3.2 (unregistered and composition by place of supply), ITC (available by type, reversed, net, ineligible) and table 5.
- The figures in each file are exactly those on the screen; the same checks apply.
- The summary tables also export to CSV.

#### Points for the CA panel
- Please try uploading a JSON file on the portal for a test month and tell us any section the portal rejects.
- Shipping bill number, date and port code for exports are not yet captured on the invoice; the exp section leaves them blank, to be filled in on the portal.

#### Not yet
Shipping bill details on export invoices, GSTR-1 amendment sections, GSTR-1A, GSTR-9 annual return file, direct filing through a GSP.

<a id="f-gst-13"></a>

### 1.2.13 GST-13 GST data-quality check — In progress (75%)

_Find uncertain transactions (wrong GSTIN, state, HSN) and fix before filing._ Phase 1.

**Where:** Accounting › GST Returns › `GQ01` GST Checks

**Still to prove:** tests.

GQ01 GST Checks runs on any period and lists what would make GSTR-1 or GSTR-3B wrong, or get it rejected, before filing. Each check is marked "Fix before filing" or "Review", explains the fix, and each row opens the ledger, item, invoice or voucher. Nothing is changed by the check itself. Exports to Excel (CSV).

#### Masters
- **Company GSTIN fails the check-character test** (fix): see GST-09.
- **Party GSTIN fails the check-character test** (fix): shows how many invoices this period carry it.
- **GST registration type does not fit the GSTIN** (review): a party with a GSTIN marked unregistered, consumer or overseas; or a party marked regular, composition, SEZ or deemed export with no GSTIN (its invoices fall into B2C).
- **Party without a state** (review): place of supply, and so CGST+SGST or IGST, depends on it. Parties with a GSTIN or a foreign currency are left out.
- **Items without HSN/SAC or with too few digits** (fix): fewer digits than the CO01 setting (4 up to ₹5 crore turnover, 6 above); services always need a 6-digit SAC.
- **Items without a GST rate** (review): such items are billed at nil tax.

#### Entries in the period
- **Invoice lines with no HSN** (fix): they cannot go into the HSN summary.
- **Input credit on bills from suppliers with no GSTIN** (fix): credit needs a tax invoice carrying the supplier's GSTIN (section 16(2)). Blocked and reverse-charge lines are left out.
- **Same supplier bill entered twice** (fix): bill numbers of the same supplier in the financial year that differ only in punctuation or leading zeros (KD/12 and KD-0012). Exact repeats are already refused at entry.
- **Plain vouchers posting to GST ledgers** (review): journals, payments and the like that touch input, output or RCM tax ledgers. Returns are built from invoices and notes, so these make books and returns differ. Numera's own set-off journals are left out.
- **Entries added or changed after the month's set-off was posted** (fix): invoices and notes dated in a month whose GSTR-3B set-off is posted, but entered, edited or cancelled after it. They go in the next return as amendments, or the set-off is cancelled and re-posted if not yet filed.
- **Party GSTIN changed after the invoice was made** (review): the return uses the GSTIN printed on the invoice.

#### Points for the CA panel
- Which of these should block posting the GSTR-3B set-off rather than only be listed?
- Are there other checks you run by hand before filing that should be added (for example rate on the invoice different from the item's current rate, IGST on a sale within the state)?

#### Not yet
- GSTIN live status and supplier filing status (needs a GST Suvidha Provider).
- Checks on e-invoice IRN and e-way bill numbers (come with GST-14 to GST-20).

<a id="f-gst-14"></a>

### 1.2.14 GST-14 IRN and signed QR through GSP — Not started

_Generate e-invoice from the invoice in one click._ Phase 1.

**Still to prove:** spec, database, api, screen, tests.

_No written spec yet._

<a id="f-gst-15"></a>

### 1.2.15 GST-15 Bulk e-invoice — In progress (75%)

_Generate many e-invoices at once._ Phase 1.

**Where:** Accounting › GST Documents › `EI01` e-Invoice

**Still to prove:** tests.

- On EI01, pending documents can be ticked, or all pending selected at once, and their IRNs issued together. This works in practice mode today.
- Each document goes through the same checks as a single one (see GST-20): e-invoicing on for the GSTIN, the 30-day rule, addresses, PIN, HSN, document number, and no earlier IRN. Each succeeds or fails on its own, so one bad invoice does not hold back the rest.
- The result lists how many IRNs were issued and, for each one refused, the reason. Up to 500 documents per run.

#### Points for the CA panel
- Should a bulk run skip documents with warnings (for example a buyer GSTIN that fails the check character) rather than fail them?

#### Not yet
- Live bulk generation through a GST Suvidha Provider (paid, waiting for approval).
- Generating the IRN automatically when an invoice is saved.

<a id="f-gst-16"></a>

### 1.2.16 GST-16 e-invoice cancellation — In progress (75%)

_Cancel within 24 hours with reason._ Phase 1.

**Where:** Accounting › GST Documents › `EI01` e-Invoice

**Still to prove:** tests.

- An IRN is cancelled from EI01 within 24 hours of its acknowledgement time. After 24 hours Numera refuses and says to issue a credit note instead.
- The reason is one of the IRP codes: 1 Duplicate, 2 Data entry mistake, 3 Order cancelled, 4 Others. A remark (up to 100 characters) is required.
- While an IRN is active, the invoice cannot be changed or cancelled in the books. Once the IRN is cancelled, the invoice can be cancelled with a reason.
- The IRP does not accept the same invoice number again after its IRN is cancelled, so Numera refuses a new IRN on that number and asks for a new invoice.
- The cancellation, reason and remark are kept on the e-invoice record and in the audit log. EI01 shows the invoice as "IRN cancelled" or "Invoice cancelled".
- Practice mode: the IRN is computed the way the IRP does, but nothing is sent to the IRP.

#### Points for the CA panel
- Should Numera warn when the invoice is also reported in a filed GSTR-1 (the IRP auto-populates GSTR-1, so a cancelled IRN removes it)?

#### Not yet
- Live cancellation through a GST Suvidha Provider (paid, waiting for approval).

<a id="f-gst-17"></a>

### 1.2.17 GST-17 e-way bill Part A and B — In progress (75%)

_Generate from invoice or challan._ Phase 1.

**Where:** Accounting › GST Documents › `EW01` e-Way Bill

**Still to prove:** tests.

- **Which documents.** EW01 lists sales invoices (tax invoices, export invoices, bills of supply) and delivery challans in the period. A document needs an e-way bill when it carries goods (not only services) and its value with tax is above the limit. The limit is set on CO01 and defaults to ₹50,000.
- **Part A**, in the portal's layout:
  - Supply type outward and the reason. The default is supply, export for overseas buyers, or "others" for challans. Job work, own use, line sales and exhibition can be chosen.
  - Document type: invoice, bill of supply or challan. Document number and date.
  - From and to: GSTIN, name, address, place, PIN and state. Exports go to URP with PIN 999999.
  - Values and tax by head, and the goods lines (HSN, quantity, unit, taxable value, rates).
- **Part B** is the vehicle number for road. Rail, air and ship need the transport document number. Without a vehicle, a transporter ID (GSTIN or TRANSIN) can be given, so the transporter fills Part B.
- **Checks before issue**:
  - Company and party address, city and PIN.
  - The GSTIN check character.
  - HSN on goods.
  - Distance of 1 to 4000 km.
  - Vehicle number format, for example MH12AB1234 (temporary TR… numbers are accepted).
  - Either the vehicle or the transporter ID.
- **Practice mode** gives a 12-digit e-way bill number.
- **Validity** runs from when Part B is first given: one day per 200 km, or 20 km for over-dimensional cargo. It ends at midnight IST of the last day, and the first day ends at the midnight after the day of start. For example, 840 km from 10:00 on 6 December is valid until 23:59 on 10 December.
- **While an e-way bill is active**, the invoice cannot be changed or cancelled in the books, and the challan cannot be cancelled.
- **Cancelling** is allowed within 24 hours of generation, with a reason (duplicate, order cancelled, data entry mistake, others) and a remark.

#### Points for the CA panel
- Intra-state limits differ by state (for example some states use ₹1 lakh within the state). Should the limit be per state rather than one company setting?
- Should purchases from unregistered suppliers and sales returns (inward movement) get e-way bills too?

#### Not yet
- Live generation through a GST Suvidha Provider (paid, waiting for approval).
- Distance worked out from PIN codes (the portal does this).
- Consolidated e-way bills for many consignments in one vehicle.
- A lock on editing a challan while its e-way bill is active. Cancelling the challan is already blocked.

<a id="f-gst-18"></a>

### 1.2.18 GST-18 Vehicle update and validity extension — In progress (75%)

_Change vehicle, extend e-way bill validity._ Phase 1.

**Where:** Accounting › GST Documents › `EW01` e-Way Bill

**Still to prove:** tests.

- **Adding the vehicle (Part B) for the first time** starts the validity from that moment.
- **Changing the vehicle later** keeps the same validity. It needs:
  - a reason: break down, transhipment or others;
  - the place the goods are moving from;
  - optionally, a remark.
- The vehicle cannot be changed after the e-way bill has expired; it has to be extended first.
- **Extension** is allowed from 8 hours before expiry to 8 hours after. Earlier, Numera says how many hours remain until the window opens. Later, it says a new e-way bill is needed. An extension needs:
  - a reason: natural calamity, law and order, transhipment, accident, others;
  - the distance still to go, which cannot be more than the original distance;
  - the current place, with an optional PIN;
  - optionally, a remark.
- The new validity is counted from the moment of extension for the remaining distance (200 km a day, 20 for over-dimensional cargo), to midnight IST.
- **Each update and extension is kept as history** (time, vehicle or distance, place, reason, remark) and shown on EW01. The list shows each e-way bill as Active, Part B pending or Expired.

#### Points for the CA panel
- Should Numera warn a set number of hours before expiry (on the home page or by message)?

#### Not yet
- Live updates through a GST Suvidha Provider.
- Changing the transporter (assigning Part B to another transporter).
- Multi-vehicle movement when one consignment is split across vehicles.

<a id="f-gst-19"></a>

### 1.2.19 GST-19 30-day IRP reporting alert — In progress (75%)

_Warn before invoices cross the 30-day limit._ Phase 1.

**Where:** Accounting › GST Documents › `EI01` e-Invoice

**Still to prove:** tests.

- From 1 April 2025, taxpayers with aggregate turnover of ₹10 crore or more cannot report an invoice or credit note to the IRP more than 30 days after its date.
- Setting "e-invoice within 30 days" on CO01 (off by default) turns the rule on for the company.
- When on, EI01 counts the days since each pending document's date:
  - 25 to 30 days: "Soon".
  - Over 30: "Over 30".
- A banner and a "30-day alert" tab list them.
- Generating an IRN for a document more than 30 days old is refused, with the advice to issue a new invoice.

#### Points for the CA panel
- Should the setting turn on automatically from the turnover in the books (last year's aggregate turnover)?
- Should "soon" start earlier than 25 days, or be configurable?

#### Not yet
- Reminders by email or WhatsApp before the limit.
- Turnover-based switch-on and the ₹5 crore e-invoicing threshold warning.

<a id="f-gst-20"></a>

### 1.2.20 GST-20 e-invoice practice mode — In progress (75%)

_Sandbox to practise e-invoicing without touching live data._ Phase 1.

**Where:** Accounting › GST Documents › `EI01` e-Invoice

**Still to prove:** tests.

- **What gets an e-invoice.** e-Invoicing is switched on per GSTIN on GS01. When it is on, EI01 lists every tax invoice, export invoice and credit note to a registered buyer, SEZ unit, deemed-export buyer or overseas buyer in the period, with its status:
  - Pending
  - Generated
  - IRN cancelled
  - Invoice cancelled
  - Not required (GSTIN not on e-invoicing)

  B2C invoices and bills of supply are not e-invoiced.
- **The IRP request (schema 1.1)** is built from the saved invoice:
  - Supply type: B2B, SEZWP or SEZWOP, EXPWP or EXPWOP, or DEXP. The type follows the buyer's GST type and LUT. Reverse charge is flagged.
  - Document type, number and date. Credit notes are typed CRN and carry the original invoice.
  - Seller and buyer: GSTIN, legal name, address, place, PIN and state. Exports go to URP with state and place of supply 96 and PIN 999999.
  - Items: HSN, quantity, unit, price, discount, taxable value, rate and tax. Charges such as freight are added as service lines.
  - Totals, including round-off.
- **Checks before issue**, as the IRP does them:
  - Company GSTIN and its check character.
  - Company address, city and PIN, from CP01 Company Profile (new).
  - Buyer GSTIN, address, city and PIN, from the ledger on LD01 (address fields new).
  - Document number of 16 characters or fewer, using letters, digits, / and -, and not starting with 0, / or -.
  - HSN on every line, and line totals that add up to the invoice value.
- **Practice mode** issues the IRN the way the IRP computes it: SHA-256 of seller GSTIN, financial year, document type and number. It also gives a 15-digit acknowledgement number and time, and a QR code with the IRP's fields. The QR is unsigned and marked PRACTICE. The invoice print shows the IRN, the acknowledgement and the QR under a "PRACTICE: not a valid e-invoice" label. The request JSON can be downloaded.
- **While an IRN is active**, the invoice cannot be changed or cancelled in the books.
- **Cancelling an IRN** is allowed only within 24 hours of the acknowledgement, with the IRP reason code (duplicate, data entry mistake, order cancelled, others) and a remark. After that, a credit note is the way. A cancelled IRN's document number cannot be used again, so the invoice is cancelled and a new one issued.
- **Live mode** is refused with a clear message until a GST Suvidha Provider is connected.

#### Points for the CA panel
- Should Numera stop printing or sharing a B2B invoice for an e-invoicing GSTIN until its IRN is generated?
- Is it right to send freight and similar charges as separate service lines under the main goods' HSN, or should they be spread into the goods' value?

#### Not yet
- Live IRN generation and cancellation through a GST Suvidha Provider (GST-14, GST-16). This is paid and waits for approval.
- Bulk generation (GST-15), and e-way bill Part A and B from the IRN (GST-17).
- Fetching the e-invoice details back into GSTR-1 (the portal auto-fills them).

<a id="f-1-3"></a>

## 1.3 TDS/TCS — 0 of 6 built

<a id="f-tds-01"></a>

### 1.3.1 TDS-01 TDS on bills and payments (Income Tax Act 2025) — In progress (75%)

_Deduct TDS under new sections 392 to 394._ Phase 2.

**Where:** Accounting › Masters › `LD01` Ledgers · Sales › Masters › `CU01` Customers · Accounting › TDS and TCS › `TD01` TDS and TCS

**Still to prove:** tests.

- The TDS nature of payment is set on the supplier's ledger (LD01). On each purchase bill from that party, PI01 works out TDS and shows it under the totals; it can be changed for one bill (another nature, or none).
- TDS is worked out on the value before GST (GST shown separately on the bill), and rounded to the rupee.
- Posting: purchase or expense Dr with the full value, input GST Dr, supplier Cr with the bill total less TDS, **TDS Payable** Cr with the TDS. The supplier's pending bill is the net amount.
- Natures and rates (tax year 2026-27):

  | Nature | Section (old) | Code | Rate | Limit |
  |---|---|---|---|---|
  | Contract work, labour supply | 393(1) Sl. 6(i) (194C) | 1023 / 1024 | 1% individual or HUF, 2% others | ₹30,000 a bill or ₹1,00,000 a year |
  | Professional fees | 393(1) Sl. 6(iii) (194J(b)) | 1027 | 10% | ₹50,000 a year |
  | Technical services, call centre | 393(1) Sl. 6(iii) (194J(a)) | 1026 | 2% | ₹50,000 a year |
  | Director's fees (not salary) | 393(1) Sl. 6(iii) (194J) | 1028 | 10% | None |
  | Commission or brokerage | 393(1) Sl. 1(ii) (194H) | 1006 | 2% | ₹20,000 a year |
  | Insurance commission | 393(1) Sl. 1(i) (194D) | 1005 | 2% individual, 10% others | ₹20,000 a year |
  | Rent of plant or machinery | 393(1) Sl. 2(ii) (194I(a)) | 1008 | 2% | ₹50,000 a month |
  | Rent of land, building, furniture | 393(1) Sl. 2(ii) (194I(b)) | 1009 | 10% | ₹50,000 a month |
  | Interest (not by a bank) | 393(1) Sl. 5(iii) (194A) | 1022 | 10% | ₹10,000 a year |
  | Business perquisite | 393(1) Sl. 8(iv) (194R) | 1033 | 10% | ₹20,000 a year |
  | Partner's salary, commission, interest | 393(3) Sl. 7 (194T) | 1067 | 10% | ₹20,000 a year |
  | Purchase of goods | 393(1) Sl. 8(ii) (194Q) | 1031 | 0.1% | Above ₹50 lakh a year from the seller |

- Individual or HUF is read from the 4th character of the PAN (P or H).
- A changed bill is worked out again, leaving itself out of the year's totals. A cancelled bill drops out of the register and the totals.
- Settings: "Deduct TDS on bills" (on by default) and "TDS on purchase of goods" (on only if last year's turnover was above ₹10 crore).
- Register on TD01: by period, totals by nature, every entry with the reason (normal, below limit, limit crossed, no PAN, lower certificate). Exports to Excel (CSV) with "PANNOTAVBL" where there is no PAN.

#### Points for the CA panel
- Rent limit is applied per bill (one bill a month). Is that enough, or should Numera add up all rent bills of a month?
- Should TDS also be worked out on journal and payment vouchers (expenses booked without a purchase bill, advances paid)?
- TDS on the value before GST: correct when GST is shown separately on the bill. Any case where it should be on the total?

#### Not yet
- TDS on journal and payment vouchers, and on advances (TDS at the earlier of credit or payment).
- Reversing TDS on debit notes and purchase returns.
- Payments to non-residents (Form 144) and salary (section 392, Form 138).
- TDS challan deposit, interest for late deduction or payment, quarterly statement (TDS-03).

<a id="f-tds-02"></a>

### 1.3.2 TDS-02 TCS — In progress (75%)

_Collect TCS where it applies._ Phase 2.

**Where:** Accounting › TDS and TCS › `TD01` TDS and TCS

**Still to prove:** tests.

- The TCS nature is set on the customer's ledger (LD01), or chosen on the sales invoice (SI01). TCS is worked out on the invoice value including GST and rounded to the rupee.
- Posting: customer Dr with the invoice total plus TCS, sales and output GST Cr as usual, **TCS Payable** Cr with the TCS. The customer's pending bill is the total receivable.
- The printed invoice shows "TCS u/s 394(1) @ rate" and the total receivable below the invoice total. GST returns and e-invoices use the invoice value without TCS.
- Natures (tax year 2026-27): scrap (code 1073), timber or forest produce (1070), coal, lignite or iron ore (1074), tendu leaves (1069), alcoholic liquor (1068), all at 2%; motor vehicle above ₹10 lakh (1075) at 1%, per vehicle.
- Without a valid PAN: twice the rate or 5%, whichever is higher.
- TCS on sale of goods (old 206C(1H)) is not there: it was removed from 1 April 2025 and is not in section 394.

#### Points for the CA panel
- Confirm the 2% rate for liquor, tendu leaves and minerals for tax year 2026-27 (older law had 1% for liquor and minerals, 5% for tendu leaves).
- Motor vehicle: the ₹10 lakh test is on each vehicle. Is "one vehicle per invoice" an acceptable rule?

#### Not yet
- TCS on overseas tour packages and LRS remittances, parking, toll and mining leases.
- TCS reversal on sales returns and credit notes.
- Quarterly TCS statement (Form 143) and certificates (Form 133): TDS-03.

<a id="f-tds-03"></a>

### 1.3.3 TDS-03 Form 140 and 131 data, FVU file — In progress (75%)

_Quarterly return data and certificates._ Phase 2.

**Where:** Accounting › TDS and TCS › `TD01` TDS and TCS

**Still to prove:** tests.

#### Deposits (TD01, Deposits)
- Months with TDS (or TCS) not yet paid are listed with the amount, the due date and the interest if paid today. Due date: the 7th of the next month; tax of March by 30 April.
- Recording a payment needs the bank, the date, the 7-digit BSR code and the 5-digit challan serial from the receipt. Numera links every unpaid entry of that month to the challan and posts a payment voucher: TDS (or TCS) Payable Dr, Interest and Fee on TDS/TCS Dr, bank Cr.
- Late payment: interest of 1.5% a month or part for TDS (1% for TCS), from the date of deduction or collection to the date of payment, counted by calendar month. Numera fills it in and refuses less.
- The same challan (BSR code, date and serial) cannot be entered twice.
- Once its tax is paid, the TDS on a bill cannot change: changing the bill so that TDS changes is refused.
- Cancelling the payment voucher puts the month back to unpaid.

#### Quarterly statement (TD01, Quarterly Statement)
- Form 140 (TDS on payments to residents, old 26Q) and Form 143 (TCS, old 27EQ) for each quarter. TDS due 31 July, 31 October, 31 January and 31 May; TCS by the 15th of those months.
- Shows the deductor (name, TAN, PAN), the challans of the quarter and every deductee row: PAN (PANNOTAVBL when missing), section, payment code, date, amount, rate, tax, the challan that paid it, and the flag: A for a lower deduction certificate, C for the higher rate without PAN.
- Checks before preparing: TAN set, every entry paid, entries without PAN, challans paid late without interest, challans that no longer match their entries (a bill changed or cancelled after paying).
- Exports to Excel (CSV) for the free return preparation utility, which makes the file to upload.

#### Certificates
- For each party, the amount and tax of the quarter with the challans that paid it: the figures on Form 131 (TDS) or Form 133 (TCS).
- The certificate itself is downloaded from TRACES after the statement is processed.

#### Points for the CA panel
- Interest counted by calendar month from the date of deduction: correct for your practice?
- Should Numera work out the late fee for a statement filed after the due date (₹200 a day, up to the tax)?

#### Not yet
- Making the upload file directly (needs the file validation utility of Protean).
- Corrections to filed statements, justification reports and the TRACES default summary.
- Salary (Form 138) and non-resident (Form 144) statements.

<a id="f-tds-04"></a>

### 1.3.4 TDS-04 Lower-deduction certificates — In progress (75%)

_Apply lower or nil rates per party._ Phase 2.

**Where:** Accounting › TDS and TCS › `TD01` TDS and TCS

**Still to prove:** tests.

- Certificates are entered on TD01 (Lower Deduction Certificates): party, nature, certificate number, rate (0 for nil), valid from and to, and the amount it covers.
- The party must have a valid PAN, and the rate must be below the normal rate for that party. The same certificate number cannot be entered twice.
- On a bill dated within the validity, the certificate rate applies to the bill's TDS base up to what is left of the amount covered; any balance goes at the normal rate. The entry shows the certificate number and how much was at each rate.
- What is used is counted from posted bills only: changing or cancelling a bill gives the room back.
- A certificate already used on a bill cannot be removed.

#### Points for the CA panel
- Should the certificate amount count the TDS base or the bill amount (for bills where the yearly limit caught up earlier bills)? Numera counts the base.

#### Not yet
- Self-declarations for no deduction (Form 121, old 15G/15H) for interest and similar payments.
- Checking the certificate against the TRACES records.

<a id="f-tds-05"></a>

### 1.3.5 TDS-05 Per-party threshold tracking — In progress (75%)

_Track thresholds like purchase of goods per party._ Phase 2.

**Where:** Accounting › TDS and TCS › `TD01` TDS and TCS

**Still to prove:** tests.

- For each party and nature, Numera adds up the bills of the financial year (posted only; the bill being changed is left out).
- Limit a bill (contract ₹30,000, rent ₹50,000 a month, motor vehicle ₹10 lakh): TDS or TCS on that bill when it is above the limit.
- Limit a year (contract ₹1 lakh, professional ₹50,000 and others): nothing while the year's total is within it. On the bill that takes the year over the limit, TDS is worked out on that bill plus the earlier bills of the year on which nothing was deducted (catch-up), and the entry says so.
- Purchase of goods: TDS only on the part of the year's purchases from the seller above ₹50 lakh. This counts every purchase bill from the seller in the year, including bills entered before the setting was switched on.
- TD01 Party Limits: each party with a TDS or TCS nature, the year so far, the limit, what is left or "Crossed", the rate that applies (or "Higher" without PAN) and the tax so far.

#### Points for the CA panel
- Catch-up on the bill that crosses the yearly limit: is that how you want it, or should the earlier amount be deducted on a separate entry?
- Bills entered before a nature was set on the party are not counted for that party's limit (except purchase of goods). Should they be?

#### Not yet
- Counting payments made by voucher (without bills) towards the limits.

<a id="f-tds-06"></a>

### 1.3.6 TDS-06 PAN checks and higher rate without PAN — In progress (75%)

_Validate PAN, apply higher TDS or TCS rate where PAN is missing._ Phase 2.

**Where:** Accounting › Masters › `LD01` Ledgers · Sales › Masters › `CU01` Customers · Accounting › TDS and TCS › `TD01` TDS and TCS

**Still to prove:** tests.

- PAN is entered on the ledger (LD01), checked for format (AAAAA9999A) and against the GSTIN; with a GSTIN it is filled from it.
- Without a valid PAN, TDS is at 20% or the normal rate if higher, and 5% for purchase of goods (section 397). TCS is at twice the rate or 5%, whichever is higher.
- LD01 warns when a TDS nature is set on a party with no PAN. The register marks such entries "No PAN: higher rate", counts them, and exports PANNOTAVBL in the PAN column.
- Lower deduction certificates need a valid PAN.

#### Points for the CA panel
- Inoperative PAN (not linked with Aadhaar) also attracts the higher rate. Numera cannot check this without a paid service; should there be a tick on the ledger for it?

#### Not yet
- PAN verification and PAN-Aadhaar link status through an online service (paid, needs approval).
- Rates for non-filers of returns, if notified again.

<a id="f-1-4"></a>

## 1.4 Fixed assets — 0 of 2 built

<a id="f-fa-01"></a>

### 1.4.1 FA-01 Asset register — In progress (75%)

_Assets by location, purchase and disposal._ Phase 3.

**Where:** Accounting › Fixed Assets › `FA01` Asset Register · Accounting › Fixed Assets › `FAC1` Asset Classes · Accounting › Fixed Assets › `DEP1` Depreciation Run · Accounting › Fixed Assets › `FAS1` Fixed Asset Schedule · Accounting › Fixed Assets › `ITB1` Income-tax Depreciation

**Still to prove:** tests.

#### What it does
- Asset classes with Schedule II useful lives (Companies Act 2013, Part C) and a 5% residual value, method straight line or written-down value, and the Income-tax block rate. Defaults: land (not depreciated), buildings 60 yrs / 10%, factory buildings 30 / 10%, plant and machinery 15 / 15%, furniture 10 / 10%, electrical installations 10 / 10%, office equipment 5 / 15%, computers 3 / 40%, servers and networks 6 / 40%, motor cars 8 / 15%, two-wheelers 10 / 15%, software 3 / 40%. Each can be changed.
- Each class gets its own cost ledger and "Accumulated Depreciation" ledger under Fixed Assets, made on first use.
- An asset: name, class, dates bought and put to use, cost (without GST taken as credit), residual (blank = class %), life override, location, employee holding it, serial number, supplier, cost centre.
- How it was bought: paid from bank or cash (payment voucher), on credit from a supplier (journal), already entered (linked to the purchase bill or voucher by its number), or owned before the books started (opening, with depreciation till then).
- Moves between locations and people, kept as history.
- Sale or scrapping: depreciation for the part period up to the day before the sale, then one entry: money received, accumulated depreciation and cost leave the books, difference to Profit on Sale of Assets or Loss on Sale of Assets. A sale on or before the last depreciation run is refused (cancel the run first).

#### Keyboard
- Enter walks the New Asset form, Ctrl+S saves, Esc closes, arrows move through the register and Enter opens an asset; Alt+arrows switch the five tabs.

#### Points for the CA panel
- Component accounting (Schedule II note 4) is done by entering each significant part as its own asset.
- GST on a sold asset (section 18(6): tax on the higher of transaction value and ITC reversal) is not worked out here: raise a sales invoice and receive the money against the customer.
- Revaluation and impairment (Ind AS 16/36, AS 10/28) are not built.

<a id="f-fa-02"></a>

### 1.4.2 FA-02 Depreciation (Companies Act and Income Tax) — In progress (75%)

_Both rate sets with separate reports._ Phase 3.

**Where:** Accounting › Fixed Assets › `FA01` Asset Register · Accounting › Fixed Assets › `FAC1` Asset Classes · Accounting › Fixed Assets › `DEP1` Depreciation Run · Accounting › Fixed Assets › `FAS1` Fixed Asset Schedule · Accounting › Fixed Assets › `ITB1` Income-tax Depreciation

**Still to prove:** tests.

#### Companies Act (books)
- By the day from the date put to use: straight line = (cost − residual) ÷ life × days ÷ 365; written-down value rate = 1 − (residual ÷ cost)^(1 ÷ life), applied to the book value. Never below the residual value; land is not depreciated.
- A run works out depreciation from the day after the last run to the chosen date, for every asset in use, and posts one journal: Dr Depreciation, Cr the accumulated depreciation ledger of each class. Only the latest run can be cancelled (it cancels its journal), and not when an asset was sold after it.
- Fixed Asset Schedule for the notes (Schedule III): by class, gross block (opening, additions, deletions, closing), depreciation (opening, for the period, on deletions, closing), and net block.

#### Income-tax (block of assets)
- Written-down value per rate block (Income-tax Act 2025, carried over from Appendix I of the 1961 rules): opening WDV (entered from last year's return or tax audit report, else carried from the year before), plus additions, less money from assets sold in the year.
- Additions put to use for less than 180 days in the year get half the rate. Sale money is taken first from the full-rate part.
- Sale money above the block is a short-term capital gain; when every asset of a block is sold, the WDV left is a short-term capital loss and the block has no depreciation.

#### Points for the CA panel
- Additional depreciation (20% on new plant and machinery for manufacturers) and the 50% restriction on it are not built.
- Assets used for less than the whole year are not split by business use; the tax report assumes 100% business use.
- Tax depreciation is a report only; it does not post entries.

<a id="f-1-5"></a>

## 1.5 Bank feeds and UPI — 0 of 8 built

<a id="f-bfu-01"></a>

### 1.5.1 BFU-01 Bank connections and statement imports — In progress (75%)

_One feed per bank ledger (statement file, Account Aggregator, API push, e-mailed statement); 24 Indian bank formats found from the file plus any CSV with the usual columns, MT940, CAMT.053; preview with totals and running-balance check; duplicates skipped by UTR, transaction id or narration across file and feed; matched to book entries on import; pause, resume; import log._ Phase 4.

**Where:** Accounting › Bank Feeds and UPI › `BFD1` Bank Feeds Dashboard · Accounting › Bank Feeds and UPI › `BFC1` Bank Connections · Accounting › Bank Feeds and UPI › `BFS1` Feed Imports · Accounting › Bank Feeds and UPI › `BFL1` Feed Lines · Accounting › Bank Feeds and UPI › `BFR1` Bank Rules · Accounting › Bank Feeds and UPI › `BFU1` UPI Collections · Accounting › Bank Feeds and UPI › `BFV1` UPI IDs and QR · Accounting › Bank Feeds and UPI › `BFG1` Gateway Settlements

**Still to prove:** tests.

#### What it does
- One feed per bank ledger (statement file, Account Aggregator, API push, e-mailed statement); 24 Indian bank formats found from the file plus any CSV with the usual columns, MT940, CAMT.053; preview with totals and running-balance check; duplicates skipped by UTR, transaction id or narration across file and feed; matched to book entries on import; pause, resume; import log
- Connect a bank ledger to a feed: statement file, Account Aggregator, push by API key (Settings › API and Webhooks), or e-mailed statement.
- Read the file the bank gave: CSV or Excel copied as text from SBI, HDFC, ICICI, Axis, Kotak, Yes, IDFC First, IndusInd, BoB, PNB, Canara, Union, BoI, Indian, IOB, Central, Federal, RBL, AU, Standard Chartered, HSBC, DBS, IDBI and co-operative banks (the bank is found from its name or IFSC in the first lines); any file with Date, Narration, Withdrawal / Deposit (or Amount with Dr/Cr) and Balance; SWIFT MT940; ISO 20022 CAMT.053; Account Aggregator JSON.
- Dates in every Indian style (05/04/26, 05-Apr-2026, 2026-04-05); amounts with lakh commas, Cr/Dr suffix or brackets; newest-first files put back in date order.
- Preview before saving: lines, period, deposits, withdrawals, opening and closing, and whether the balance carries line to line.
- A line already in from a file or a feed (same date, amount and side and the same UTR, transaction id or narration) is skipped.
- After import: matched to book entries (BR01 rules), then rules that post on import, then UPI credits that fit one invoice.
- Lines are kept in the same statement store as Bank Reconciliation (BR01) and Import Statement (BS01).

#### Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

#### Not covered yet
- A bank's own API needs a signed agreement or a paid provider; until then the bank or provider pushes lines with an API key.
- PDF statements: save them as CSV / Excel first.

<a id="f-bfu-02"></a>

### 1.5.2 BFU-02 Account Aggregator consents and data — In progress (75%)

_Consents per bank feed with the AA (OneMoney, Finvu, CAMS Finserv, Anumati, NADL, Saafe, PhonePe AA, Protean, Yodlee AA), data period, fetch frequency, expiry and consent handle; status pending, active, paused, revoked, rejected and expired by date; ReBIT FI data (deposit account transactions with txnId, mode, balance) brought in from a file or pushed by the provider; repeat data skipped by transaction id._ Phase 4.

**Where:** Accounting › Bank Feeds and UPI › `BFD1` Bank Feeds Dashboard · Accounting › Bank Feeds and UPI › `BFC1` Bank Connections · Accounting › Bank Feeds and UPI › `BFS1` Feed Imports · Accounting › Bank Feeds and UPI › `BFL1` Feed Lines · Accounting › Bank Feeds and UPI › `BFR1` Bank Rules · Accounting › Bank Feeds and UPI › `BFU1` UPI Collections · Accounting › Bank Feeds and UPI › `BFV1` UPI IDs and QR · Accounting › Bank Feeds and UPI › `BFG1` Gateway Settlements

**Still to prove:** tests.

#### What it does
- Consents per bank feed with the AA (OneMoney, Finvu, CAMS Finserv, Anumati, NADL, Saafe, PhonePe AA, Protean, Yodlee AA), data period, fetch frequency, expiry and consent handle; status pending, active, paused, revoked, rejected and expired by date; ReBIT FI data (deposit account transactions with txnId, mode, balance) brought in from a file or pushed by the provider; repeat data skipped by transaction id
- Record a consent the account holder approved in the AA app: AA, data from / to (blank = ongoing), how often (once, hourly, daily, weekly, monthly), valid to, handle.
- Status: waiting for approval, active, paused, revoked, rejected; active or pending past its date shows as expired. Revoked and rejected cannot change: raise a new one.
- FI data in ReBIT JSON (account › Transactions › Transaction with type CREDIT / DEBIT, mode, amount, currentBalance, valueDate, narration, txnId) is read like a statement; a transaction id already in is skipped.

#### Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

#### Not covered yet
- Numera is not itself a registered FIU: fetching through an AA needs an FIU partner or a provider (Setu, Finvu, OneMoney FIU services) who then pushes the data here.

<a id="f-bfu-03"></a>

### 1.5.3 BFU-03 Narrations and bank rules — In progress (75%)

_Mode (UPI, IMPS, NEFT, RTGS, ACH, cheque, cash, card, charges, interest), UTR or RRN, UPI ID and name read from each narration (or the reference column); rules by words, starts with, exact, pattern or UPI ID, plus mode, amount range, money in or out and bank, to a ledger with a narration template; priority; try on open lines; rule made from a line; post on import or on Run; hits counted._ Phase 4.

**Where:** Accounting › Bank Feeds and UPI › `BFD1` Bank Feeds Dashboard · Accounting › Bank Feeds and UPI › `BFC1` Bank Connections · Accounting › Bank Feeds and UPI › `BFS1` Feed Imports · Accounting › Bank Feeds and UPI › `BFL1` Feed Lines · Accounting › Bank Feeds and UPI › `BFR1` Bank Rules · Accounting › Bank Feeds and UPI › `BFU1` UPI Collections · Accounting › Bank Feeds and UPI › `BFV1` UPI IDs and QR · Accounting › Bank Feeds and UPI › `BFG1` Gateway Settlements

**Still to prove:** tests.

#### What it does
- Mode (UPI, IMPS, NEFT, RTGS, ACH, cheque, cash, card, charges, interest), UTR or RRN, UPI ID and name read from each narration (or the reference column); rules by words, starts with, exact, pattern or UPI ID, plus mode, amount range, money in or out and bank, to a ledger with a narration template; priority; try on open lines; rule made from a line; post on import or on Run; hits counted
- Reads the usual Indian narrations: UPI/RRN/NAME/vpa@bank/note, UPI-NAME-vpa-IFSC-RRN-note, NEFT-UTR-NAME, IMPS/P2A/RRN/NAME, RTGS, ACH / NACH, charges, interest, cash and cheques.
- A rule fits when every condition given fits; punctuation and spacing do not matter. Lowest priority number first; the first rule that fits posts.
- Narration template: {name} {vpa} {utr} {mode} {desc}.
- Try It shows which open lines a rule would post and which an earlier rule would take first.

#### Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

#### Not covered yet
- Rules post a receipt, payment or contra to one ledger; splitting one line over several ledgers is done by hand.

<a id="f-bfu-04"></a>

### 1.5.4 BFU-04 UPI IDs, collections, link and QR — In progress (75%)

_Company UPI IDs by bank and parties' UPI IDs (typed or learned when a UPI line is posted); UPI link and QR for any amount, invoice and note (NPCI upi://pay); UPI and IMPS credits fitted to open invoices by invoice number in the note, known payer UPI ID, amount and payer name; one sure fit is posted as a receipt against the invoice on import; known payer with no invoice of that amount goes on account; collections by day._ Phase 4.

**Where:** Accounting › Bank Feeds and UPI › `BFD1` Bank Feeds Dashboard · Accounting › Bank Feeds and UPI › `BFC1` Bank Connections · Accounting › Bank Feeds and UPI › `BFS1` Feed Imports · Accounting › Bank Feeds and UPI › `BFL1` Feed Lines · Accounting › Bank Feeds and UPI › `BFR1` Bank Rules · Accounting › Bank Feeds and UPI › `BFU1` UPI Collections · Accounting › Bank Feeds and UPI › `BFV1` UPI IDs and QR · Accounting › Bank Feeds and UPI › `BFG1` Gateway Settlements

**Still to prove:** tests.

#### What it does
- Company UPI IDs by bank and parties' UPI IDs (typed or learned when a UPI line is posted); UPI link and QR for any amount, invoice and note (NPCI upi://pay); UPI and IMPS credits fitted to open invoices by invoice number in the note, known payer UPI ID, amount and payer name; one sure fit is posted as a receipt against the invoice on import; known payer with no invoice of that amount goes on account; collections by day
- Fit points: invoice number in the narration 60, known UPI ID of the party with the same amount 40, same amount as pending 30, payer name words up to 20. A fit is sure at 70 or more when no other is within 10.
- Two equally good fits are left for a person; the list shows why each could be.
- A party's UPI ID is learned the first time a line from it is posted to that party (setting: learn UPI IDs).

#### Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

#### Not covered yet
- UPI AutoPay mandates and UPI collect requests need a PSP account.

<a id="f-bfu-05"></a>

### 1.5.5 BFU-05 Payment gateway settlements — In progress (75%)

_Settlement reports of Razorpay, PhonePe, Paytm, Cashfree, PayU, Pine Labs, CCAvenue, BharatPe, Juspay read row by row (payments, refunds, MDR fee, GST on fee, net); totals checked; receipts into the gateway clearing account for invoices named in a payment; payout journal: bank for the net, Payment Gateway Charges, GST on Gateway Charges (ITC to check), clearing for gross less refunds; tied to the bank credit by UTR or amount and date; MDR % by gateway._ Phase 4.

**Where:** Accounting › Bank Feeds and UPI › `BFD1` Bank Feeds Dashboard · Accounting › Bank Feeds and UPI › `BFC1` Bank Connections · Accounting › Bank Feeds and UPI › `BFS1` Feed Imports · Accounting › Bank Feeds and UPI › `BFL1` Feed Lines · Accounting › Bank Feeds and UPI › `BFR1` Bank Rules · Accounting › Bank Feeds and UPI › `BFU1` UPI Collections · Accounting › Bank Feeds and UPI › `BFV1` UPI IDs and QR · Accounting › Bank Feeds and UPI › `BFG1` Gateway Settlements

**Still to prove:** tests.

#### What it does
- Settlement reports of Razorpay, PhonePe, Paytm, Cashfree, PayU, Pine Labs, CCAvenue, BharatPe, Juspay read row by row (payments, refunds, MDR fee, GST on fee, net); totals checked; receipts into the gateway clearing account for invoices named in a payment; payout journal: bank for the net, Payment Gateway Charges, GST on Gateway Charges (ITC to check), clearing for gross less refunds; tied to the bank credit by UTR or amount and date; MDR % by gateway
- Net = payments less refunds less charges less GST on charges; a settlement with nothing net is refused; the same settlement id of a gateway comes in once.
- Clearing ledger: Payment Gateway Clearing (the same one the customer portal pays into), or the one chosen in settings.
- GST on charges goes to its own ledger to be checked against the gateway's invoice before claiming ITC.

#### Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

#### Not covered yet
- Pulling settlements straight from a gateway API needs the merchant's keys; the file is used meanwhile.

<a id="f-bfu-06"></a>

### 1.5.6 BFU-06 Feed lines and posting — In progress (75%)

_Every fed line with mode, UTR, UPI ID and name, and how it reached the books (matched, rule, UPI fit, settlement, by hand); possible invoices for UPI credits; post to a ledger and a bill in one step (receipt, payment or contra) and tie it to the line; run rules and UPI fitting again for a bank or all; export._ Phase 4.

**Where:** Accounting › Bank Feeds and UPI › `BFD1` Bank Feeds Dashboard · Accounting › Bank Feeds and UPI › `BFC1` Bank Connections · Accounting › Bank Feeds and UPI › `BFS1` Feed Imports · Accounting › Bank Feeds and UPI › `BFL1` Feed Lines · Accounting › Bank Feeds and UPI › `BFR1` Bank Rules · Accounting › Bank Feeds and UPI › `BFU1` UPI Collections · Accounting › Bank Feeds and UPI › `BFV1` UPI IDs and QR · Accounting › Bank Feeds and UPI › `BFG1` Gateway Settlements

**Still to prove:** tests.

#### What it does
- Every fed line with mode, UTR, UPI ID and name, and how it reached the books (matched, rule, UPI fit, settlement, by hand); possible invoices for UPI credits; post to a ledger and a bill in one step (receipt, payment or contra) and tie it to the line; run rules and UPI fitting again for a bank or all; export
- Posting uses the Banking route (receipt for money in, payment for money out, contra to cash or another bank) so every voucher rule applies.

#### Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

<a id="f-bfu-07"></a>

### 1.5.7 BFU-07 Balance checks and alerts — In progress (55%)

_Bank balance from the feed against the books on the same date per bank; statements whose running balance jumps (lines missing); feeds not updated for 3 days; balance below the set minimum; debits at or above the set limit; AA consents expiring in 15 days; lines not in the books; all in the main alerts under Banking._ Phase 4.

**Where:** Accounting › Bank Feeds and UPI › `BFD1` Bank Feeds Dashboard · Accounting › Bank Feeds and UPI › `BFC1` Bank Connections · Accounting › Bank Feeds and UPI › `BFS1` Feed Imports · Accounting › Bank Feeds and UPI › `BFL1` Feed Lines · Accounting › Bank Feeds and UPI › `BFR1` Bank Rules · Accounting › Bank Feeds and UPI › `BFU1` UPI Collections · Accounting › Bank Feeds and UPI › `BFV1` UPI IDs and QR · Accounting › Bank Feeds and UPI › `BFG1` Gateway Settlements

**Still to prove:** database, tests.

#### What it does
- Bank balance from the feed against the books on the same date per bank; statements whose running balance jumps (lines missing); feeds not updated for 3 days; balance below the set minimum; debits at or above the set limit; AA consents expiring in 15 days; lines not in the books; all in the main alerts under Banking
- Difference = bank balance less book balance on the feed's last date; it should be nil once every line is posted.

#### Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

<a id="f-bfu-08"></a>

### 1.5.8 BFU-08 Bank feeds dashboard and module — In progress (55%)

_Cash across banks from feeds and in the books, lines to post, share done without typing in 30 days (matched, rules, UPI, settlements), UPI this month, settlements to post, large debits, statements with gaps; module "bankfeeds" (Accounting › Bank Feeds and UPI, needs Banking) for sale alone, bundled or in full ERP._ Phase 4.

**Where:** Accounting › Bank Feeds and UPI › `BFD1` Bank Feeds Dashboard · Accounting › Bank Feeds and UPI › `BFC1` Bank Connections · Accounting › Bank Feeds and UPI › `BFS1` Feed Imports · Accounting › Bank Feeds and UPI › `BFL1` Feed Lines · Accounting › Bank Feeds and UPI › `BFR1` Bank Rules · Accounting › Bank Feeds and UPI › `BFU1` UPI Collections · Accounting › Bank Feeds and UPI › `BFV1` UPI IDs and QR · Accounting › Bank Feeds and UPI › `BFG1` Gateway Settlements

**Still to prove:** database, tests.

#### What it does
- Cash across banks from feeds and in the books, lines to post, share done without typing in 30 days (matched, rules, UPI, settlements), UPI this month, settlements to post, large debits, statements with gaps; module "bankfeeds" (Accounting › Bank Feeds and UPI, needs Banking) for sale alone, bundled or in full ERP
- Switched off from the Console, its menus, routes and alerts go away; statement lines stay in Banking.

#### Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

<a id="f-2"></a>

# 2 Compliance — 0 of 18 built

Menu groups: **Licences and Renewals** (LID1, LIR1, LRN1, LIO1, LIS1, LIF1, LIT1) · **Labour Laws** (LBD1, LBK1, LBE1, LBP1, LBW1, LBC1) · **Labour Registers** (LBR1, LBF1, LBB1, LBG1, LBM1, LBA1).

<a id="f-2-1"></a>

## 2.1 Licences and renewals — 0 of 8 built

Module notes: `docs/licences.md`.

<a id="f-lic-01"></a>

### 2.1.1 LIC-01 Licence register and ready Indian licence kinds — In progress (75%)

_35 ready kinds (factory licence, CTE/CTO, hazardous and bio-medical waste, plastic EPR, EC, CGWA, FSSAI registration/state/central, fire NOC, occupancy, stability, trade, signboard, shops and establishment, CLRA, IEC, RCMC, BIS and CRS, drug retail/wholesale/manufacturing, legal metrology, boiler, PESO, lift, electrical, trade mark, ISO, Udyam) with authority, law, usual validity, lead days, documents and returns; own kinds; licences by site with number, authority, validity (blank = usual months), owner and back-up, capacity, conditions, portal; applied-for licences; import from Excel all-or-nothing._ Phase 4.

**Where:** Compliance › Licences and Renewals › `LID1` Licence Dashboard · Compliance › Licences and Renewals › `LIR1` Licence Register · Compliance › Licences and Renewals › `LRN1` Renewals · Compliance › Licences and Renewals › `LIO1` Conditions and Returns · Compliance › Licences and Renewals › `LIS1` Inspections and Notices · Compliance › Licences and Renewals › `LIF1` Licence Fees · Compliance › Licences and Renewals › `LIT1` Licence Settings

**Still to prove:** tests.

#### What it does
- 35 ready kinds (factory licence, CTE/CTO, hazardous and bio-medical waste, plastic EPR, EC, CGWA, FSSAI registration/state/central, fire NOC, occupancy, stability, trade, signboard, shops and establishment, CLRA, IEC, RCMC, BIS and CRS, drug retail/wholesale/manufacturing, legal metrology, boiler, PESO, lift, electrical, trade mark, ISO, Udyam) with authority, law, usual validity, lead days, documents and returns.
- Own kinds.
- Licences by site with number, authority, validity (blank = usual months), owner and back-up, capacity, conditions, portal.
- Applied-for licences.
- Import from Excel all-or-nothing.

#### Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

#### Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.

<a id="f-lic-02"></a>

### 2.1.2 LIC-02 Expiry status, reminders, escalation, calendar and alerts — In progress (75%)

_Status valid / renew now / expiring / expired / renewal applied / applied in time (deemed) / no expiry / pending / closed; e-mail reminders at chosen days and the lead days, escalation to back-up and a named person every 30 days after expiry, logged when no mail server; daily scheduler; renewals, expiries, returns and replies in the Compliance Calendar CAL1; alerts in the alert list._ Phase 4.

**Where:** Compliance › Licences and Renewals › `LID1` Licence Dashboard · Compliance › Licences and Renewals › `LIR1` Licence Register · Compliance › Licences and Renewals › `LRN1` Renewals · Compliance › Licences and Renewals › `LIO1` Conditions and Returns · Compliance › Licences and Renewals › `LIS1` Inspections and Notices · Compliance › Licences and Renewals › `LIF1` Licence Fees · Compliance › Licences and Renewals › `LIT1` Licence Settings

**Still to prove:** tests.

#### What it does
- Status valid / renew now / expiring / expired / renewal applied / applied in time (deemed) / no expiry / pending / closed.
- E-mail reminders at chosen days and the lead days, escalation to back-up and a named person every 30 days after expiry, logged when no mail server.
- Daily scheduler.
- Renewals, expiries, returns and replies in the Compliance Calendar CAL1.
- Alerts in the alert list.

#### Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

#### Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.

<a id="f-lic-03"></a>

### 2.1.3 LIC-03 Document vault per licence and renewal — In progress (75%)

_Licence copy, application, challan, certificate, inspection report and returns filed kept per licence, linked to a renewal or inspection; PDF, pictures, Word, Excel up to 5 MB; download; remove._ Phase 4.

**Where:** Compliance › Licences and Renewals › `LID1` Licence Dashboard · Compliance › Licences and Renewals › `LIR1` Licence Register · Compliance › Licences and Renewals › `LRN1` Renewals · Compliance › Licences and Renewals › `LIO1` Conditions and Returns · Compliance › Licences and Renewals › `LIS1` Inspections and Notices · Compliance › Licences and Renewals › `LIF1` Licence Fees · Compliance › Licences and Renewals › `LIT1` Licence Settings

**Still to prove:** tests.

#### What it does
- Licence copy, application, challan, certificate, inspection report and returns filed kept per licence, linked to a renewal or inspection.
- PDF, pictures, Word, Excel up to 5 MB.
- Download.
- Remove.

#### Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

#### Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.

<a id="f-lic-04"></a>

### 2.1.4 LIC-04 Renewal workflow with history — In progress (75%)

_Renewal, amendment or first application; one open per licence; documents checklist from the kind; applied date and acknowledgement number; inspection date; approval with new number and validity (default day after expiry for the usual months), old period kept in history; reject; cancel._ Phase 4.

**Where:** Compliance › Licences and Renewals › `LID1` Licence Dashboard · Compliance › Licences and Renewals › `LIR1` Licence Register · Compliance › Licences and Renewals › `LRN1` Renewals · Compliance › Licences and Renewals › `LIO1` Conditions and Returns · Compliance › Licences and Renewals › `LIS1` Inspections and Notices · Compliance › Licences and Renewals › `LIF1` Licence Fees · Compliance › Licences and Renewals › `LIT1` Licence Settings

**Still to prove:** tests.

#### What it does
- Renewal, amendment or first application.
- One open per licence.
- Documents checklist from the kind.
- Applied date and acknowledgement number.
- Inspection date.
- Approval with new number and validity (default day after expiry for the usual months), old period kept in history.
- Reject.
- Cancel.

#### Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

#### Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.

<a id="f-lic-05"></a>

### 2.1.5 LIC-05 Fees and late fees to the books, prepaid spread — In progress (55%)

_Fee and late fee posted once as a payment voucher from cash or bank (Licence and Registration Fees, Penalties and Compounding Fees); fee locked once posted (unless the voucher is cancelled); multi-year fee to Prepaid Licence Fees and moved to expense by journal up to a date by days of validity._ Phase 4.

**Where:** Compliance › Licences and Renewals › `LID1` Licence Dashboard · Compliance › Licences and Renewals › `LIR1` Licence Register · Compliance › Licences and Renewals › `LRN1` Renewals · Compliance › Licences and Renewals › `LIO1` Conditions and Returns · Compliance › Licences and Renewals › `LIS1` Inspections and Notices · Compliance › Licences and Renewals › `LIF1` Licence Fees · Compliance › Licences and Renewals › `LIT1` Licence Settings

**Still to prove:** database, tests.

#### What it does
- Fee and late fee posted once as a payment voucher from cash or bank (Licence and Registration Fees, Penalties and Compounding Fees).
- Fee locked once posted (unless the voucher is cancelled).
- Multi-year fee to Prepaid Licence Fees and moved to expense by journal up to a date by days of validity.

#### Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

#### Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.

<a id="f-lic-06"></a>

### 2.1.6 LIC-06 Conditions and licence returns — In progress (75%)

_Returns and conditions per licence (once, monthly, quarterly, half-yearly, yearly) with due rules; ready returns added with the licence (Form V, Form 4, D-1, factory annual and half-yearly, IEC update, EC compliance); mark done with date and reference, undo; shown in CAL1._ Phase 4.

**Where:** Compliance › Licences and Renewals › `LID1` Licence Dashboard · Compliance › Licences and Renewals › `LIR1` Licence Register · Compliance › Licences and Renewals › `LRN1` Renewals · Compliance › Licences and Renewals › `LIO1` Conditions and Returns · Compliance › Licences and Renewals › `LIS1` Inspections and Notices · Compliance › Licences and Renewals › `LIF1` Licence Fees · Compliance › Licences and Renewals › `LIT1` Licence Settings

**Still to prove:** tests.

#### What it does
- Returns and conditions per licence (once, monthly, quarterly, half-yearly, yearly) with due rules.
- Ready returns added with the licence (Form V, Form 4, D-1, factory annual and half-yearly, IEC update, EC compliance).
- Mark done with date and reference, undo.
- Shown in CAL1.

#### Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

#### Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.

<a id="f-lic-07"></a>

### 2.1.7 LIC-07 Inspections, notices and penalties — In progress (75%)

_Inspections, notices, directions, show-cause and closure orders with authority, reference, reply due (overdue flagged), action, replied/closed; penalty posted once to the books._ Phase 4.

**Where:** Compliance › Licences and Renewals › `LID1` Licence Dashboard · Compliance › Licences and Renewals › `LIR1` Licence Register · Compliance › Licences and Renewals › `LRN1` Renewals · Compliance › Licences and Renewals › `LIO1` Conditions and Returns · Compliance › Licences and Renewals › `LIS1` Inspections and Notices · Compliance › Licences and Renewals › `LIF1` Licence Fees · Compliance › Licences and Renewals › `LIT1` Licence Settings

**Still to prove:** tests.

#### What it does
- Inspections, notices, directions, show-cause and closure orders with authority, reference, reply due (overdue flagged), action, replied/closed.
- Penalty posted once to the books.

#### Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

#### Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.

<a id="f-lic-08"></a>

### 2.1.8 LIC-08 Dashboard, fees report and module — In progress (55%)

_Dashboard by status, 30/60/90-day expiries, needs attention, returns due, compliance score by site, by kind and authority, fees this year; fees, late fees and penalties report by licence and site; module 'licences' in the Compliance menu, sold alone, bundled or full ERP; app link and demo sign-in._ Phase 4.

**Where:** Compliance › Licences and Renewals › `LID1` Licence Dashboard · Compliance › Licences and Renewals › `LIR1` Licence Register · Compliance › Licences and Renewals › `LRN1` Renewals · Compliance › Licences and Renewals › `LIO1` Conditions and Returns · Compliance › Licences and Renewals › `LIS1` Inspections and Notices · Compliance › Licences and Renewals › `LIF1` Licence Fees · Compliance › Licences and Renewals › `LIT1` Licence Settings

**Still to prove:** database, tests.

#### What it does
- Dashboard by status, 30/60/90-day expiries, needs attention, returns due, compliance score by site, by kind and authority, fees this year.
- Fees, late fees and penalties report by licence and site.
- Module 'licences' in the Compliance menu, sold alone, bundled or full ERP.
- App link and demo sign-in.

#### Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

#### Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.

<a id="f-2-2"></a>

## 2.2 Labour law compliance — 0 of 10 built

Module notes: `docs/labour.md`.

<a id="f-lbr-01"></a>

### 2.2.1 LBR-01 Establishments, settings and applicability — In progress (75%)

_Establishments. Each place of work (factory, shop, office, warehouse, site) with its state and minimum wage zone, Shops and Establishments registration and validity, OSH Code registration, factory licence and validity, LIN, and whether it is an industrial establishment. Made from branches in one click; people of a branch (and those with no branch, to the head office) are placed in it. Applicability. From headcount today, counting contract workers: Code on Wages (all), bonus (20+), PF (20+), ESI (10+), gratuity and maternity (10+), creche (50+), grievance committee (20+ workers), works committe._ Phase 4.

**Where:** Compliance › Labour Laws › `LBD1` Labour Dashboard · Compliance › Labour Laws › `LBK1` Labour Code Checks · Compliance › Labour Laws › `LBE1` Establishments and Settings · Compliance › Labour Laws › `LBP1` Employee Labour Details · Compliance › Labour Laws › `LBW1` Minimum Wages · Compliance › Labour Laws › `LBC1` Contract Labour · Compliance › Labour Registers › `LBR1` Registers · Compliance › Labour Registers › `LBF1` Labour Returns and Dues

**Still to prove:** tests.

#### What it does
- **Establishments.** Each place of work (factory, shop, office, warehouse, site) with its state and minimum wage zone, Shops and Establishments registration and validity, OSH Code registration, factory licence and validity, LIN, and whether it is an industrial establishment. Made from branches in one click; people of a branch (and those with no branch, to the head office) are placed in it.
- **Applicability.** From headcount today, counting contract workers: Code on Wages (all), bonus (20+), PF (20+), ESI (10+), gratuity and maternity (10+), creche (50+), grievance committee (20+ workers), works committee (100+) and standing orders (300+) for industrial establishments, OSH registration (10+ or a factory), canteen (100+), safety committee (500+ in a factory), principal employer duties (any contract labour), contractor licence (a contractor with 50+), women on night shifts, OSH annual return.
- **Settings.** Bonus % (8.33 to 20), overtime cap a quarter (default 125, as states differ), maternity medical bonus (₹3,500), creche allowance (₹500 a month a child), and whether the creche, canteen and committees are in place.

#### Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.

<a id="f-lbr-02"></a>

### 2.2.2 LBR-02 Employee labour details — In progress (75%)

_What the registers need beyond HR: establishment, category (worker, clerical employee, supervisor, manager), skill (unskilled to highly skilled, for minimum wages), father's or spouse's name, address, appointment letter date (or taken from appointment / offer letters in HR Letters), written night-shift consent for women (refused for men), surviving children (maternity weeks) and gratuity nominee._ Phase 4.

**Where:** Compliance › Labour Laws › `LBD1` Labour Dashboard · Compliance › Labour Laws › `LBK1` Labour Code Checks · Compliance › Labour Laws › `LBE1` Establishments and Settings · Compliance › Labour Laws › `LBP1` Employee Labour Details · Compliance › Labour Laws › `LBW1` Minimum Wages · Compliance › Labour Laws › `LBC1` Contract Labour · Compliance › Labour Registers › `LBR1` Registers · Compliance › Labour Registers › `LBF1` Labour Returns and Dues

**Still to prove:** tests.

#### What it does
- What the registers need beyond HR: establishment, category (worker, clerical employee, supervisor, manager), skill (unskilled to highly skilled, for minimum wages), father's or spouse's name, address, appointment letter date (or taken from appointment / offer letters in HR Letters), written night-shift consent for women (refused for men), surviving children (maternity weeks) and gratuity nominee.

#### Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.

<a id="f-lbr-03"></a>

### 2.2.3 LBR-03 State minimum wages and the pay check — In progress (75%)

_Rates by state, zone and skill (basic + VDA a month) with the date each revision applies from, typed or pasted from Excel (all rows checked before any is saved). Numera does not ship rates: enter them from the state notification. Pay check for any month: each employee's full-month earnings on the posted payslip against the rate of their establishment's state and zone and their skill on the last day of the month: OK, below (with the shortfall), no rate, or no payslip._ Phase 4.

**Where:** Compliance › Labour Laws › `LBD1` Labour Dashboard · Compliance › Labour Laws › `LBK1` Labour Code Checks · Compliance › Labour Laws › `LBE1` Establishments and Settings · Compliance › Labour Laws › `LBP1` Employee Labour Details · Compliance › Labour Laws › `LBW1` Minimum Wages · Compliance › Labour Laws › `LBC1` Contract Labour · Compliance › Labour Registers › `LBR1` Registers · Compliance › Labour Registers › `LBF1` Labour Returns and Dues

**Still to prove:** tests.

#### What it does
- Rates by state, zone and skill (basic + VDA a month) with the date each revision applies from, typed or pasted from Excel (all rows checked before any is saved). Numera does not ship rates: enter them from the state notification.
- Pay check for any month: each employee's full-month earnings on the posted payslip against the rate of their establishment's state and zone and their skill on the last day of the month: OK, below (with the shortfall), no rate, or no payslip.

#### Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.

<a id="f-lbr-04"></a>

### 2.2.4 LBR-04 Statutory registers from HR and payroll — In progress (55%)

_Employees (Code on Wages Form I / OSH Form XIII); wages (Form IV / XV) with every earning head, days paid, loss of pay, overtime, gross, deductions, net and paid date; attendance register cum muster roll (Form IX / XIV) day by day; overtime with hours this quarter against the cap; advances, fines and deductions; leave with wages (one day per 20 days worked once 180 days are worked in the calendar year); bonus; gratuity; maternity; accidents; contract workers. Each register can be limited to one establishment, printed, or saved for Excel._ Phase 4.

**Where:** Compliance › Labour Laws › `LBD1` Labour Dashboard · Compliance › Labour Laws › `LBK1` Labour Code Checks · Compliance › Labour Laws › `LBE1` Establishments and Settings · Compliance › Labour Laws › `LBP1` Employee Labour Details · Compliance › Labour Laws › `LBW1` Minimum Wages · Compliance › Labour Laws › `LBC1` Contract Labour · Compliance › Labour Registers › `LBR1` Registers · Compliance › Labour Registers › `LBF1` Labour Returns and Dues

**Still to prove:** database, tests.

#### What it does
- Employees (Code on Wages Form I / OSH Form XIII); wages (Form IV / XV) with every earning head, days paid, loss of pay, overtime, gross, deductions, net and paid date; attendance register cum muster roll (Form IX / XIV) day by day; overtime with hours this quarter against the cap; advances, fines and deductions; leave with wages (one day per 20 days worked once 180 days are worked in the calendar year); bonus; gratuity; maternity; accidents; contract workers.
- Each register can be limited to one establishment, printed, or saved for Excel.

#### Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.

<a id="f-lbr-05"></a>

### 2.2.5 LBR-05 Contract labour (principal employer duties) — In progress (75%)

_Contractors with PAN, nature of work, establishment, maximum workers, licence number and validity, PF and ESIC codes, contract dates. Contract workers register (father / spouse, gender, skill, UAN, ESIC, wage a month, dates). Each month: workers, man-days, wages due (suggested from the register), wages paid and date, PF and ESI challan numbers, amount paid by us. Flags: licence needed at 50 workers and missing, licence expired or ending within 90 days (renew 90 to 30 days before), more workers than the licence, wages unpaid after the 7th (the principal employer must pay and recover), wages pai._ Phase 4.

**Where:** Compliance › Labour Laws › `LBD1` Labour Dashboard · Compliance › Labour Laws › `LBK1` Labour Code Checks · Compliance › Labour Laws › `LBE1` Establishments and Settings · Compliance › Labour Laws › `LBP1` Employee Labour Details · Compliance › Labour Laws › `LBW1` Minimum Wages · Compliance › Labour Laws › `LBC1` Contract Labour · Compliance › Labour Registers › `LBR1` Registers · Compliance › Labour Registers › `LBF1` Labour Returns and Dues

**Still to prove:** tests.

#### What it does
- Contractors with PAN, nature of work, establishment, maximum workers, licence number and validity, PF and ESIC codes, contract dates. Contract workers register (father / spouse, gender, skill, UAN, ESIC, wage a month, dates).
- Each month: workers, man-days, wages due (suggested from the register), wages paid and date, PF and ESI challan numbers, amount paid by us. Flags: licence needed at 50 workers and missing, licence expired or ending within 90 days (renew 90 to 30 days before), more workers than the licence, wages unpaid after the 7th (the principal employer must pay and recover), wages paid late, PF or ESI challan not seen after the 15th.

#### Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.

<a id="f-lbr-06"></a>

### 2.2.6 LBR-06 Bonus — In progress (75%)

_Worked out for a financial year from posted payroll: months with full wages (basic + DA with the 50% rule) up to ₹21,000 count; wages counted up to ₹7,000 or the minimum wage, whichever is higher, for the share of the month paid; eligible after 30 days. 8.33% to 20%. Saved once a year; approve, mark paid (due 30 November, 8 months after the year end) or cancel._ Phase 4.

**Where:** Compliance › Labour Laws › `LBD1` Labour Dashboard · Compliance › Labour Laws › `LBK1` Labour Code Checks · Compliance › Labour Laws › `LBE1` Establishments and Settings · Compliance › Labour Laws › `LBP1` Employee Labour Details · Compliance › Labour Laws › `LBW1` Minimum Wages · Compliance › Labour Laws › `LBC1` Contract Labour · Compliance › Labour Registers › `LBR1` Registers · Compliance › Labour Registers › `LBF1` Labour Returns and Dues

**Still to prove:** tests.

#### What it does
- Worked out for a financial year from posted payroll: months with full wages (basic + DA with the 50% rule) up to ₹21,000 count; wages counted up to ₹7,000 or the minimum wage, whichever is higher, for the share of the month paid; eligible after 30 days. 8.33% to 20%. Saved once a year; approve, mark paid (due 30 November, 8 months after the year end) or cancel.

#### Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.

<a id="f-lbr-07"></a>

### 2.2.7 LBR-07 Gratuity register and liability — In progress (55%)

_For everyone in service: years (more than 6 months counts as a year), last wages, gratuity today (15/26 × wages × years, up to ₹20 lakh), eligible after 5 years or 1 year on a fixed term, nominee. Total liability. Exits with gratuity in full and final, with the 30-day pay-by date and late flag._ Phase 4.

**Where:** Compliance › Labour Laws › `LBD1` Labour Dashboard · Compliance › Labour Laws › `LBK1` Labour Code Checks · Compliance › Labour Laws › `LBE1` Establishments and Settings · Compliance › Labour Laws › `LBP1` Employee Labour Details · Compliance › Labour Laws › `LBW1` Minimum Wages · Compliance › Labour Laws › `LBC1` Contract Labour · Compliance › Labour Registers › `LBR1` Registers · Compliance › Labour Registers › `LBF1` Labour Returns and Dues

**Still to prove:** database, tests.

#### What it does
- For everyone in service: years (more than 6 months counts as a year), last wages, gratuity today (15/26 × wages × years, up to ₹20 lakh), eligible after 5 years or 1 year on a fixed term, nominee. Total liability. Exits with gratuity in full and final, with the 30-day pay-by date and late flag.

#### Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.

<a id="f-lbr-08"></a>

### 2.2.8 LBR-08 Maternity benefit — In progress (75%)

_Cases for delivery (26 weeks, 12 from the third child, up to 8 weeks before), adoption of a child under 3 months and commissioning mother (12 weeks), miscarriage (6 weeks), tubectomy (2 weeks). Days worked in the 12 months before (80 needed) and the average daily wage of the last three months come from payroll; benefit for the leave days; medical bonus for delivery and miscarriage. Mark paid, close or cancel._ Phase 4.

**Where:** Compliance › Labour Laws › `LBD1` Labour Dashboard · Compliance › Labour Laws › `LBK1` Labour Code Checks · Compliance › Labour Laws › `LBE1` Establishments and Settings · Compliance › Labour Laws › `LBP1` Employee Labour Details · Compliance › Labour Laws › `LBW1` Minimum Wages · Compliance › Labour Laws › `LBC1` Contract Labour · Compliance › Labour Registers › `LBR1` Registers · Compliance › Labour Registers › `LBF1` Labour Returns and Dues

**Still to prove:** tests.

#### What it does
- Cases for delivery (26 weeks, 12 from the third child, up to 8 weeks before), adoption of a child under 3 months and commissioning mother (12 weeks), miscarriage (6 weeks), tubectomy (2 weeks). Days worked in the 12 months before (80 needed) and the average daily wage of the last three months come from payroll; benefit for the leave days; medical bonus for delivery and miscarriage. Mark paid, close or cancel.

#### Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.

<a id="f-lbr-09"></a>

### 2.2.9 LBR-09 Accidents, inspections and labour returns — In progress (75%)

_Accident and dangerous occurrence register (who, when, where, what, days lost, reported to the authority). Inspections, notices, show cause notices, claims and prosecutions with reply due, reply date, penalty and status. Dues: wages by the 7th, PF and ESI by the 15th (only for months whose payroll deducted them), each contractor's wages by the 7th, OSH annual return (Form XVII) by the end of February, bonus by 30 November, S&E, factory licence and contractor licence renewals, replies to notices. Items known from the books mark themselves done; others are marked with the date and acknowledgemen._ Phase 4.

**Where:** Compliance › Labour Laws › `LBD1` Labour Dashboard · Compliance › Labour Laws › `LBK1` Labour Code Checks · Compliance › Labour Laws › `LBE1` Establishments and Settings · Compliance › Labour Laws › `LBP1` Employee Labour Details · Compliance › Labour Laws › `LBW1` Minimum Wages · Compliance › Labour Laws › `LBC1` Contract Labour · Compliance › Labour Registers › `LBR1` Registers · Compliance › Labour Registers › `LBF1` Labour Returns and Dues

**Still to prove:** tests.

#### What it does
- Accident and dangerous occurrence register (who, when, where, what, days lost, reported to the authority). Inspections, notices, show cause notices, claims and prosecutions with reply due, reply date, penalty and status.
- Dues: wages by the 7th, PF and ESI by the 15th (only for months whose payroll deducted them), each contractor's wages by the 7th, OSH annual return (Form XVII) by the end of February, bonus by 30 November, S&E, factory licence and contractor licence renewals, replies to notices. Items known from the books mark themselves done; others are marked with the date and acknowledgement.

#### Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.

<a id="f-lbr-10"></a>

### 2.2.10 LBR-10 Labour code checks and dashboard — In progress (55%)

_Checks: pay below minimum wage; no rate for an employee; basic + DA below 50% of pay (amount added back to wages); wages not paid by the 7th (last 6 months); full and final not paid within 2 working days; overtime above the quarterly cap; weeks over 48 hours; women on night shifts without consent; appointment letters missing; labour details missing; duties that apply but are not in place; registrations missing or expired; contractor issues; bonus not paid by the due date; gratuity not paid within 30 days; replies to notices overdue. Score out of 100 weighted by level (high 3, medium 2, low 1)._ Phase 4.

**Where:** Compliance › Labour Laws › `LBD1` Labour Dashboard · Compliance › Labour Laws › `LBK1` Labour Code Checks · Compliance › Labour Laws › `LBE1` Establishments and Settings · Compliance › Labour Laws › `LBP1` Employee Labour Details · Compliance › Labour Laws › `LBW1` Minimum Wages · Compliance › Labour Laws › `LBC1` Contract Labour · Compliance › Labour Registers › `LBR1` Registers · Compliance › Labour Registers › `LBF1` Labour Returns and Dues

**Still to prove:** database, tests.

#### What it does
- Checks: pay below minimum wage; no rate for an employee; basic + DA below 50% of pay (amount added back to wages); wages not paid by the 7th (last 6 months); full and final not paid within 2 working days; overtime above the quarterly cap; weeks over 48 hours; women on night shifts without consent; appointment letters missing; labour details missing; duties that apply but are not in place; registrations missing or expired; contractor issues; bonus not paid by the due date; gratuity not paid within 30 days; replies to notices overdue.
- Score out of 100 weighted by level (high 3, medium 2, low 1). Dashboard: score, open issues, overdue and due soon, people, contract workers, establishments, maternity cases, accidents, notices, duties that apply.

#### Built to be sold on its own
All labour code is in server/src/labour/ with its own lab_* tables (migration 1350), module key 'labour' (needs HRMS). It reads HR, attendance, shifts, payroll, exits and HR letters and never writes to them.

<a id="f-3"></a>

# 3 Finance — 0 of 29 built

Menu groups: **Treasury** (TL01, DP01, LG01, FD01) · **Loans and Subsidies** (LSD1, LSC1, LSK1, LSG1, LSA1) · **TReDS** (TRD1, TRP1, TRS1, TRB1) · **Costing and MIS** (STC1, PPF1, MIS1) · **Capex** (CPX1) · **Internal Audit** (RCM1, CRO1, SOD1, AUQ1) · **Secretarial** (MTG1, REG1, MCA1) · **Documents** (DOC1, DOC2).

<a id="f-3-1"></a>

## 3.1 Treasury — 0 of 4 built

<a id="f-try-01"></a>

### 3.1.1 TRY-01 Loans and credit limits — In progress (75%)

_Term loans, cash credit and overdraft limits with sanction terms, interest, repayment schedule and covenants._ Phase 4.

**Where:** Finance › Treasury › `TL01` Loans and Limits · Finance › Treasury › `DP01` Drawing Power · Finance › Treasury › `LG01` LCs and Guarantees · Finance › Treasury › `FD01` FDs and Investments

**Still to prove:** tests.

#### What it does
- A borrowing is a term loan, cash credit, overdraft, working capital demand loan, vehicle loan or other. It has the lender, loan account number, sanctioned amount or limit, rate (fixed or floating), sanction date, security, renewal date and covenants.
- Its ledger is chosen or made: term loans under Secured Loans, cash credit and overdraft under Bank OD A/c, other borrowings under Unsecured Loans. One active borrowing per ledger.
- Term loans: tenure, moratorium (interest only) and repayment by EMI, equal principal plus interest, or bullet. The schedule is worked out monthly from the start date; the last instalment clears the balance.
- Disbursement: receipt voucher Dr bank / Cr loan, refused above the sanction.
- Instalment: payment voucher Dr loan (principal), Dr Interest on Borrowings (interest), Cr bank. Principal and interest default to the schedule row for that month; either can be typed. Principal above the outstanding is refused.
- Cash credit and overdraft: interest for a month = sum of daily debit balances x rate / 365, booked as a journal on the month end (Dr Interest on Borrowings / Cr the CC account). A month is booked once; that entry is left out when it is worked out again.
- List: outstanding from the books, unused limit, next instalment, interest this financial year, renewal due.
- Covenants: current ratio, quick ratio, debt-equity and interest coverage, "at least" or "at most", checked against Ratio Analysis (RA01) on the date: met, breached or no data.
- Summary: total borrowed, unused limits, LCs and guarantees open, investments, and what falls due in 30 days (EMIs, renewals within 60 days, LC/BG expiry, deposit maturity).

#### Points for the CA panel
- Ind AS 109 / AS: processing fees are not spread over the loan (effective interest rate); confirm whether needed for this size.
- Current maturities of long-term debt (Schedule III: shown under short-term borrowings) are not yet split out on the balance sheet.
- Floating-rate changes: the schedule uses the present rate for all months.

<a id="f-try-02"></a>

### 3.1.2 TRY-02 Drawing power and stock statement — In progress (75%)

_Monthly stock and debtors statement for the bank and the drawing power it gives._ Phase 4.

**Where:** Finance › Treasury › `TL01` Loans and Limits · Finance › Treasury › `DP01` Drawing Power · Finance › Treasury › `LG01` LCs and Guarantees · Finance › Treasury › `FD01` FDs and Investments

**Still to prove:** tests.

#### What it does
- For a cash credit, overdraft or working capital limit, on any date:
  - stock at cost (Stock Summary valuation on that date), less creditors for goods (total payables), = paid stock; less the stock margin;
  - book debts by bill date: those up to the age the bank allows (default 90 days) are eligible; less the debtors margin;
  - drawing power = the two added; allowed = the lower of drawing power and the limit;
  - outstanding in the CC account; "can still draw" or "drawn above drawing power".
- Margins and debtor age limit come from the borrowing (defaults 25% stock, 40% debtors, 90 days).
- A statement is saved for a date (draft, can be saved again) and marked submitted to the bank; a submitted one cannot change. Export to Excel.

#### Points for the CA panel
- Creditors are all trade payables, not only those for stock-in-trade; banks may want only goods creditors.
- Stock is at cost; banks may ask for lower of cost or market and to leave out obsolete or slow stock (use Stock Ageing SA02).
- Debtors over the age limit are left out in full; related-party debtors are not yet left out.

<a id="f-try-03"></a>

### 3.1.3 TRY-03 Letters of credit and bank guarantees — In progress (75%)

_LCs and BGs with margin money, expiry, charges and claims._ Phase 4.

**Where:** Finance › Treasury › `TL01` Loans and Limits · Finance › Treasury › `DP01` Drawing Power · Finance › Treasury › `LG01` LCs and Guarantees · Finance › Treasury › `FD01` FDs and Investments

**Still to prove:** tests.

#### What it does
- Kind (LC or bank guarantee), bank, number (unique per kind), beneficiary, party in the books, purpose, amount and currency, issue date, expiry, claim period end, margin % and bank commission.
- On issue: payment voucher Dr Margin Money with Banks (Deposits, asset), Dr Bank Charges, Cr bank.
- Closing: expired, utilised (LC paid) or returned: receipt voucher Dr bank / Cr Margin Money (the margin comes back).
- Invoked: journal Dr Guarantees Invoked (expense) for the amount paid, Cr Margin Money up to the margin, Cr bank for the rest; any margin left over goes back to the bank.
- The list shows days left and flags those expiring within 30 days; they also show on the treasury summary.

#### Points for the CA panel
- Open LCs and guarantees are contingent liabilities (Schedule III note); the note to accounts is not yet drawn from here.
- Commission for a guarantee running past the year end is expensed at once, not spread over the period.

<a id="f-try-04"></a>

### 3.1.4 TRY-04 Deposits and investments — In progress (75%)

_Fixed deposits, mutual funds and other investments with interest accrual and maturity alerts._ Phase 4.

**Where:** Finance › Treasury › `TL01` Loans and Limits · Finance › Treasury › `DP01` Drawing Power · Finance › Treasury › `LG01` LCs and Guarantees · Finance › Treasury › `FD01` FDs and Investments

**Still to prove:** tests.

#### What it does
- Kinds: fixed deposit, mutual fund, bond, shares, other. Each gets its own ledger (FDs under Deposits (Asset), the rest under Investments). Paid from a bank (payment voucher) or already in the books.
- Deposits: rate, maturity, interest added (cumulative, compounded monthly, quarterly, half-yearly or yearly, or simple) or paid out (monthly, quarterly, yearly: simple interest). Value today and at maturity are shown.
- Accrue interest up to a date (month or year end): journal Dr Interest Accrued on Deposits / Cr Interest on Deposits for the interest since the last accrual; once per period.
- Unit-based investments: units and NAV; value = units x NAV; NAV can be updated.
- Maturity, break or sale: receipt voucher Dr bank (received), Dr TDS Receivable (TDS cut), Cr the investment ledger (its book balance), Cr Interest Accrued (all accrued), and the rest to Interest on Deposits (deposits) or Profit / Loss on Sale of Investments.
- Lien marked against a loan or guarantee is noted.

#### Points for the CA panel
- Current vs non-current investments and fair value (Ind AS 109 / AS 13) are not classified yet.
- Capital gains on mutual funds and shares (short / long term, grandfathering) are not worked out for income tax.

<a id="f-3-2"></a>

## 3.2 Costing and MIS — 0 of 3 built

<a id="f-cst-01"></a>

### 3.2.1 CST-01 Standard costing and variances — In progress (75%)

_Standard cost per product; material, labour and overhead variances against actual._ Phase 4.

**Where:** Finance › Costing and MIS › `STC1` Standard Costing · Finance › Costing and MIS › `PPF1` Plant and Product Profit · Finance › Costing and MIS › `MIS1` Board MIS Pack

**Still to prove:** tests.

#### What it does
- Standard cost per product from a date: materials for one unit (item, quantity, standard rate), labour a unit, overhead a unit. A later date's standard takes over from then.
- Materials can be taken from the product's bill of materials: input quantity / output quantity x (1 + wastage %), at the BOM line rate, else the item purchase rate, else stock value on the date. A product cannot be its own material. A nil standard is refused.
- Every posted production or conversion stock journal in the period whose product has a standard is compared with the standard for the quantity produced:
  - Material price variance = (standard rate - actual rate) x actual quantity.
  - Material usage variance = (standard quantity - actual quantity) x standard rate. A material used but not in the standard is valued at its actual cost.
  - Conversion variance = (standard labour + overhead) x output - extra cost entered on the journal.
  - Total = standard cost of output - actual cost. Positive is favourable; adverse shows in brackets.
- Summary by product with actual and standard cost a unit; products produced without a standard are listed.

#### Points for the CA panel
- By-products and scrap credited at a set rate are not netted in the variance.
- Overhead absorption is one rate per unit; no split into fixed and variable overhead (volume variance).

<a id="f-cst-02"></a>

### 3.2.2 CST-02 Plant and product profitability — In progress (75%)

_Profit by plant, product, customer and channel after allocations._ Phase 4.

**Where:** Finance › Costing and MIS › `STC1` Standard Costing · Finance › Costing and MIS › `PPF1` Plant and Product Profit · Finance › Costing and MIS › `MIS1` Board MIS Pack

**Still to prove:** tests.

#### What it does
- For a period, by product, customer, plant (branch on the invoice, else Head office) or channel (the customer's account group).
- Revenue = taxable value of posted sales invoices less credit notes (memo/optional entries left out).
- Cost of goods = base quantity x the item's cost on the sale date (its valuation method; purchase rate where there is no stock history). Services carry nil cost.
- Gross = revenue - cost of goods. Direct expenses (group Direct Expenses and its sub-groups) and indirect expenses (Indirect Expenses) booked in the period are spread by share of revenue, rounding left on the largest row; or not spread (gross only).
- Net and net % for each row; totals.

#### Points for the CA panel
- Spreading by revenue is the only basis for now; activity-based bases (machine hours, kg, orders) are not available.
- Stock and purchase accounts are not used here: cost of goods is from stock values, so it can differ from the P&L if purchases and stock are booked differently.

<a id="f-cst-03"></a>

### 3.2.3 CST-03 Board MIS pack — In progress (75%)

_Monthly management pack: results against budget, cash, working capital, KPIs and commentary._ Phase 4.

**Where:** Finance › Costing and MIS › `STC1` Standard Costing · Finance › Costing and MIS › `PPF1` Plant and Product Profit · Finance › Costing and MIS › `MIS1` Board MIS Pack

**Still to prove:** tests.

#### What it does
- For a month: revenue, other income, gross profit and profit before tax for the month and year to date, with the same period last year where the books cover it (from the Profit and Loss report).
- Against budget: the active budget of the year (or the one chosen): income, expenses and profit for the month and year to date, and heads over or short.
- Position at month end from the Balance Sheet: cash and bank, receivables, inventories, payables, working capital, borrowings, net worth. Key ratios year to date from Ratio Analysis: margins, current ratio, debt-equity, debtor, creditor and inventory days.
- Six-month trend of revenue and profit (within the year) and top five customers of the month.
- Management commentary: typed, or drafted by AI from the figures only (to be checked and edited).
- Save Pack keeps the figures as they were (Refresh Figures rebuilds them); Make Final needs a commentary and freezes the pack: a final pack cannot be changed. Print on A4.

<a id="f-3-3"></a>

## 3.3 Internal audit — 0 of 3 built

<a id="f-ia-01"></a>

### 3.3.1 IA-01 Risks and controls (IFC) — In progress (75%)

_Risk and control matrix with owners, tests and results for internal financial controls._ Phase 4.

**Where:** Finance › Internal Audit › `RCM1` Risks and Controls · Finance › Internal Audit › `CRO1` CARO 2020 Checklist · Finance › Internal Audit › `SOD1` Duties Check · Finance › Internal Audit › `AUQ1` Audit Queries

**Still to prove:** tests.

#### What it does
- Risk and control matrix for internal financial controls. On first open each company gets a starting library of 17 controls across Record to report, Procure to pay, Order to cash, Inventory, Treasury, Payroll, Fixed assets and Statutory compliance.
- Each control: code, process, risk, control, preventive or detective, manual / automated / IT dependent, how often, owner, key control flag, how to test, in use.
- Checks Numera runs on the books for some controls: books locked within 45 days; changes to posted entries logged; purchase orders approved by their maker (90 days); supplier bill number booked twice; physical stock count within 100 days; negative stock allowed in Settings.
- Record a test: period, date, tester, sample size, exceptions, result (effective, deficient, significant deficiency, material weakness). Exceptions cannot exceed the sample; effective with exceptions needs a note; any other result needs the remediation agreed.
- State of each control: last test result if tested, else the check on the books (passes or flags), else Not tested. Summary per process: controls working out of total.
- Only owner, accountant and CA reviewer can change controls or record tests.

<a id="f-ia-02"></a>

### 3.3.2 IA-02 CARO 2020 checklist — In progress (75%)

_Clause-by-clause CARO reporting checklist with evidence from the books._ Phase 4.

**Where:** Finance › Internal Audit › `RCM1` Risks and Controls · Finance › Internal Audit › `CRO1` CARO 2020 Checklist · Finance › Internal Audit › `SOD1` Duties Check · Finance › Internal Audit › `AUQ1` Audit Queries

**Still to prove:** tests.

#### What it does
- All 21 clauses of paragraph 3 of CARO 2020, 3(i) to 3(xxi), per financial year, with what the auditor reports on.
- Evidence from the books: 3(i) fixed asset register and depreciation run up to; 3(ii) physical stock counts in the year, working capital limits (above or not above ₹5 crore) and drawing power statements submitted; 3(iii) loans and advances outstanding; 3(vi) production entries (cost records question); 3(vii) duties and taxes payable, and how much was already payable six months earlier; 3(ix) borrowings outstanding against schedule (from Treasury); 3(xiv) control tests and audit queries in the year; 3(xvii) cash loss = profit before tax plus depreciation, with previous year.
- Each clause is marked Open, Nothing to report, To report (qualified) or Not applicable. To report and Not applicable need a remark. Who marked it and when is kept.
- Export to CSV and print.

<a id="f-ia-03"></a>

### 3.3.3 IA-03 Duties check and audit queries — In progress (75%)

_Segregation-of-duties conflicts by user role; audit queries raised, answered and closed._ Phase 4.

**Where:** Finance › Internal Audit › `RCM1` Risks and Controls · Finance › Internal Audit › `CRO1` CARO 2020 Checklist · Finance › Internal Audit › `SOD1` Duties Check · Finance › Internal Audit › `AUQ1` Audit Queries

**Still to prove:** tests.

#### What it does
- Duties check: each active user of the company, their role and the conflicting powers the role gives (add a supplier and pay it; raise a purchase order and approve it; post journals and move the period lock; run payroll and pay it).
- What happened in a period (default last 90 days): purchase orders approved by their maker; payments to a party the same user created; users changing their own entries after saving (from the Edit Log).
- Audit queries: AQ/0001 onwards; area, about (entry, bill or party), query, priority, with whom, reply-by date. Accounts answers; the auditor closes it, or sends it back with a further question (added to the query). An unanswered query can be closed only with a note. Past reply date is counted as overdue.
- Raising, closing and sending back: owner, accountant, CA reviewer. Answering: anyone who can edit accounts.

<a id="f-3-4"></a>

## 3.4 Company secretarial — 0 of 2 built

<a id="f-cs-01"></a>

### 3.4.1 CS-01 Meetings and minutes — In progress (75%)

_Board, committee and general meetings: notices, attendance, resolutions and minutes._ Phase 4.

**Where:** Finance › Secretarial › `MTG1` Meetings and Minutes · Finance › Secretarial › `REG1` Statutory Registers · Finance › Secretarial › `MCA1` MCA Filings

**Still to prove:** tests.

#### What it does
- Directors and key managerial personnel: name, role (director, MD, WTD, independent, nominee, CS, CFO, CEO, manager), DIN (8 digits, needed for directors, one DIN once among current directors), PAN, appointment and cessation dates, last DIR-3 KYC year.
- Meetings: board, audit / NRC / CSR / stakeholders committees, AGM and EGM. Numbered BM/2026-27/1, CM/…, AGM/…, EGM/…. Date, time, venue, mode (in person, video, hybrid), notice date, shorter notice agreed, agenda items (board, ordinary, special resolution, for noting; whether MGT-14 is to be filed; whether the item appoints the auditor).
- Mark held: attendance of directors in office on the day (board and committees) or members present (general meetings), chairperson, result of each item (passed, deferred, withdrawn, not passed). Refused when the quorum is not present or the date is still ahead.
- Minutes: draft saved, then signed with a date. Signed minutes cannot change. Signed more than 30 days after the meeting is flagged.
- Cancel a planned meeting with a reason.
- Year checks: board meetings held, gaps over 120 days, days since the last meeting, AGM held by 30 September, and every meeting's flags.

#### Rules used
- Board meetings: at least four a year, no more than 120 days between two (s.173(1)). Notice seven days (s.173(3)) unless shorter notice is agreed.
- Board quorum: one third of the directors or two, whichever is more (s.174).
- General meetings: 21 clear days' notice, day of notice and of meeting left out (s.101(1)); quorum two members for a private company, five for a public company (s.103; larger public companies need more: enter the members present).
- Minutes signed within 30 days of the meeting (SS-1 / SS-2).
- AGM within six months of the year end, by 30 September (s.96).

#### Not covered yet
- Notice and minutes drafted by AI; e-voting and postal ballot; the larger public company quorum by member count (15/30).

<a id="f-cs-02"></a>

### 3.4.2 CS-02 Statutory registers and MCA filings — In progress (75%)

_Registers of members, directors, charges and contracts; AOC-4, MGT-7, DIR-3 KYC due dates._ Phase 4.

**Where:** Finance › Secretarial › `MTG1` Meetings and Minutes · Finance › Secretarial › `REG1` Statutory Registers · Finance › Secretarial › `MCA1` MCA Filings

**Still to prove:** tests.

#### Registers (REG1)
- Members (MGT-1): folio, member, class, shares, nominal value, PAN, address; transfer date ends an entry. Totals: members and shares.
- Charges (CHG-7): charge holder, kind, MCA charge ID, assets, amount; satisfaction date ends it. Totals: charges open and amount secured.
- Contracts with related parties (MBP-4): party, relation, nature, value, board approval date, arm's length.
- Loans, guarantees, security and investments (MBP-2): party, kind, amount, rate, purpose, resolution.

#### MCA calendar (MCA1)
Worked out per financial year from the company's own records, with the basis shown on each line:
- AGM by 30 September (done when an AGM is marked held in MTG1).
- AOC-4 30 days and MGT-7 / MGT-7A 60 days from the AGM (from 30 September when the AGM is not entered). ADT-1 15 days from the AGM that appointed the auditor.
- DPT-3 by 30 June; MSME-1 by 31 October and 30 April (shown as "File if dues" once past, since it is needed only when such dues exist).
- DIR-3 KYC by 30 June after every third financial year from the last KYC (Rule 12A as amended, effective 31 March 2026).
- DIR-12 30 days from a director's appointment or cessation; CHG-1 30 days from a charge, CHG-4 30 days from satisfaction; MGT-14 30 days from a passed special resolution or an item marked for MGT-14.
- LLPs: Form 11 by 30 May and Form 8 by 30 October.
- Record a filing with date, SRN (a letter then 8 to 11 letters or digits), fee and note; filed after the due date shows as late. A filing can be removed.

#### Not covered yet
- Filing from the app (MCA V3 has no public filing API); additional fees worked out; event-based forms beyond those above (INC-22, SH-7, PAS-3).

<a id="f-3-5"></a>

## 3.5 Documents — 0 of 2 built

<a id="f-doc-01"></a>

### 3.5.1 DOC-01 Document vault with expiry — In progress (75%)

_Contracts, licences and certificates stored with expiry reminders._ Phase 4.

**Where:** Finance › Documents › `DOC1` Document Vault · Finance › Documents › `DOC2` Document Approvals

**Still to prove:** tests.

#### What it does
- Store contracts, agreements, licences, certificates, registrations, insurance policies, company policies and statutory records, numbered DOC/0001.
- Each has title, category, party or issuer, reference no., issue and expiry dates, days before expiry to remind (default 30), renewal owner, tags, note, and a confidential flag.
- Files: PDF, JPG, PNG, WEBP, Word (.docx) or Excel (.xlsx), up to 10 MB, type checked from the file's own bytes. Every version is kept with who uploaded it, when, and its SHA-256 fingerprint. Uploading the same file again is refused.
- New version (renewal) can bring new issue and expiry dates. Any approval still running on the old file is stopped.
- State: Expired, Renew Soon (inside the reminder window), Valid, No expiry, Archived. Search by title, party, reference or tag; filter by category and state; export.
- Alerts show documents expired and to renew soon.
- Archive with a reason (not while an approval is running); restore.
- Confidential documents are seen only by owners, accountants and the person who added them. Viewers, employees, guards and CA reviewers cannot add or change documents.

<a id="f-doc-02"></a>

### 3.5.2 DOC-02 Document approvals — In progress (75%)

_Approval workflow and sign-off on documents._ Phase 4.

**Where:** Finance › Documents › `DOC1` Document Vault · Finance › Documents › `DOC2` Document Approvals

**Still to prove:** tests.

#### What it does
- Send a document's current version for approval to named users of the company, in order, with a purpose. Numbered DA/0001.
- One approval at a time per document. The sender cannot be on the route; a person can be on it once. Confidential documents go only to owners and accountants.
- Each approver, in turn, approves or rejects (a reason is needed to reject), with a note. The time of each decision is recorded. Only the person whose turn it is can decide.
- The approval records the file's SHA-256 fingerprint: it is proof of exactly what was approved. A new version stops the approval (Superseded) and needs a fresh one.
- The sender, an owner or an accountant can recall a running approval.
- Waiting for me / all approvals; the count waiting for the user shows on Alerts.

#### Not covered yet
- Legally valid e-signature (Aadhaar e-sign or DSC on the PDF itself): DSC signing exists in Settings for returns; adding e-sign needs a paid provider and Manas's approval.

<a id="f-3-6"></a>

## 3.6 Capex projects — 0 of 1 built

<a id="f-cpx-01"></a>

### 3.6.1 CPX-01 Capex projects — In progress (75%)

_Budget against spend for new projects, capital work in progress and capitalisation to assets._ Phase 4.

**Where:** Finance › Capex › `CPX1` Capex Projects

**Still to prove:** tests.

#### What it does
- A project (CPX/0001) has a name, purpose, approved budget, optional budget by head (heads must add up to the budget), start and target dates, and the board approval reference.
- Each project gets its own ledger "CWIP: <project>" in a Capital Work-in-Progress group under Fixed Assets. The balance sheet shows it as its own Schedule III line, Capital work-in-progress, under non-current assets.
- Spend = every posted entry booked to that ledger (contractor bills, machine purchases, payments, journals). Each spend line can be tagged to a head; budget, spent and left are shown by head and in total, with over-budget and past-target-date flags.
- Capitalise when ready for use: assets by class, cost, put-to-use date and location. One journal moves the cost from CWIP to the asset class ledgers, and the assets are added to the fixed asset register on that journal, so depreciation runs from the put-to-use date. Partial capitalisation is allowed; more than the CWIP balance is refused. When CWIP reaches nil the project shows Capitalised.
- Close with a note once nothing is left in CWIP (a project with no spend closes as Cancelled).

#### Not covered yet
- Borrowing cost capitalisation (Ind AS 23 / AS 16) and pre-operative expense allocation by formula; purchase order commitments against the budget.

<a id="f-3-7"></a>

## 3.7 TReDS — 0 of 7 built

<a id="f-trd-01"></a>

### 3.7.1 TRD-01 Platforms and parties — In progress (75%)

_TReDS registrations on RXIL, M1xchange, Invoicemart, C2treds and DTX as seller, buyer or both, with registration number, designated bank, charges per unit (% with a minimum), annual fee and renewal; customers and suppliers on each platform with their code, limit and longest credit days._ Phase 4.

**Where:** Finance › TReDS › `TRD1` TReDS Dashboard · Finance › TReDS › `TRP1` TReDS Platforms and Parties · Finance › TReDS › `TRS1` Invoices on TReDS · Finance › TReDS › `TRB1` Supplier Units to Pay

**Still to prove:** tests.

#### What it does
- TReDS registrations on RXIL, M1xchange, Invoicemart, C2treds and DTX as seller, buyer or both, with registration number, designated bank, charges per unit (% with a minimum), annual fee and renewal; customers and suppliers on each platform with their code, limit and longest credit days
- A registration per platform: seller (MSME), buyer or both; a customer can only be added on a platform where the company sells, a supplier where it buys.
- Charges per unit as a % of the amount with a minimum, plus GST (18% unless changed); annual fee and renewal date go to the Compliance Calendar.
- Each party: code on the platform, limit (live units cannot go over it) and longest credit days (a unit's due date cannot be later).
- Ledgers for discount, charges, GST on charges and TReDS dues can be chosen; left blank Numera makes its own.

#### Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

#### Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.

<a id="f-trd-02"></a>

### 3.7.2 TRD-02 Factoring units from open invoices — In progress (75%)

_Factoring units made from a customer's open bill-wise invoices (whole or part), checked against open amounts, other live units, the party's limit and longest days; numbered FU/0001; draft, uploaded with the platform's unit id, accepted, rejected with a reason, expired or cancelled; drafts can be deleted._ Phase 4.

**Where:** Finance › TReDS › `TRD1` TReDS Dashboard · Finance › TReDS › `TRP1` TReDS Platforms and Parties · Finance › TReDS › `TRS1` Invoices on TReDS · Finance › TReDS › `TRB1` Supplier Units to Pay

**Still to prove:** tests.

#### What it does
- Factoring units made from a customer's open bill-wise invoices (whole or part), checked against open amounts, other live units, the party's limit and longest days; numbered FU/0001; draft, uploaded with the platform's unit id, accepted, rejected with a reason, expired or cancelled; drafts can be deleted
- Only open bills of the customer that are not already in a draft, uploaded or accepted unit can be chosen; part of a bill can go in.
- The due date is the latest due date of the bills unless given, and cannot be more than the party's longest days after the invoice.
- Moves allowed: draft to uploaded (the platform's unit id is needed) or cancelled; uploaded to accepted, rejected (reason needed) or cancelled; accepted to financed, expired or cancelled; financed to settled.
- Rejecting, expiring or cancelling lapses open bids.

#### Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

#### Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.

<a id="f-trd-03"></a>

### 3.7.3 TRD-03 Financier bids and the best one — In progress (75%)

_Bids on accepted units with financier, rate, fee and validity; each bid's discount (actual days / 365) and cost; the cheapest live bid with net money after platform charges and GST, effective rate a year, and the saving or extra cost against drawing the cash credit for the same days._ Phase 4.

**Where:** Finance › TReDS › `TRD1` TReDS Dashboard · Finance › TReDS › `TRP1` TReDS Platforms and Parties · Finance › TReDS › `TRS1` Invoices on TReDS · Finance › TReDS › `TRB1` Supplier Units to Pay

**Still to prove:** tests.

#### What it does
- Bids on accepted units with financier, rate, fee and validity; each bid's discount (actual days / 365) and cost; the cheapest live bid with net money after platform charges and GST, effective rate a year, and the saving or extra cost against drawing the cash credit for the same days
- Discount = amount × rate × days to due ÷ 365; cost = discount + financier fee.
- Bids past their validity or withdrawn are left out; the lowest cost wins (lower rate on a tie).
- Net = amount − cost − platform charges − GST on charges; effective rate = cost ÷ net × 365 ÷ days.
- Against cash credit: interest at the Treasury cash credit / overdraft rate for the same amount and days, less the TReDS cost.

#### Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

#### Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.

<a id="f-trd-04"></a>

### 3.7.4 TRD-04 Financing posted without recourse — In progress (55%)

_Accepting a bid posts one journal: designated bank Dr net, Discount on TReDS Dr, TReDS Platform Charges Dr, GST on charges Dr, customer Cr against each invoice in the unit; other bids lapse; the buyer's payment to the financier on the due date marks the unit settled with nothing more to post._ Phase 4.

**Where:** Finance › TReDS › `TRD1` TReDS Dashboard · Finance › TReDS › `TRP1` TReDS Platforms and Parties · Finance › TReDS › `TRS1` Invoices on TReDS · Finance › TReDS › `TRB1` Supplier Units to Pay

**Still to prove:** database, tests.

#### What it does
- Accepting a bid posts one journal: designated bank Dr net, Discount on TReDS Dr, TReDS Platform Charges Dr, GST on charges Dr, customer Cr against each invoice in the unit; other bids lapse; the buyer's payment to the financier on the due date marks the unit settled with nothing more to post
- TReDS is without recourse to the MSME seller, so the customer's invoices are closed when the financier pays; there is no contingent liability.
- Discount is a finance cost; GST on platform charges goes to a separate ledger to check for input credit.
- Only an accepted unit can be financed, not after its due date.

#### Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

#### Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.

<a id="f-trd-05"></a>

### 3.7.5 TRD-05 Supplier units: accept and pay — In progress (35%)

_Units our suppliers raised on us (FB/0001) from their open bills; acceptance tracked against the MSME 45-day limit; when financed, the supplier's bills move to TReDS Dues Payable by journal; on the due date a payment from the designated bank clears the dues with any platform charges and GST, late days shown._ Phase 4.

**Where:** Finance › TReDS › `TRD1` TReDS Dashboard · Finance › TReDS › `TRP1` TReDS Platforms and Parties · Finance › TReDS › `TRS1` Invoices on TReDS · Finance › TReDS › `TRB1` Supplier Units to Pay

**Still to prove:** database, api, tests.

#### What it does
- Units our suppliers raised on us (FB/0001) from their open bills; acceptance tracked against the MSME 45-day limit; when financed, the supplier's bills move to TReDS Dues Payable by journal; on the due date a payment from the designated bank clears the dues with any platform charges and GST, late days shown
- A micro or small supplier must be paid within 45 days of acceptance of goods (MSMED Act section 15; income-tax 43B(h)); days left or days past are shown until we accept.
- Financed: journal supplier Dr against each bill, TReDS Dues Payable Cr.
- Paid: payment TReDS Dues Payable Dr (and charges, GST) from the designated bank; a missed TReDS due is reported as a default, so it is flagged.

#### Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

#### Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.

<a id="f-trd-06"></a>

### 3.7.6 TRD-06 Dues, calendar and alerts — In progress (55%)

_Buyer dues to the platforms, MSME units to accept by day 45 and registration renewals in the Compliance Calendar; alerts for dues overdue or within 3 days, MSME units past 45 days, units waiting for acceptance, and a company over the buyer-mandate turnover not registered as a buyer._ Phase 4.

**Where:** Finance › TReDS › `TRD1` TReDS Dashboard · Finance › TReDS › `TRP1` TReDS Platforms and Parties · Finance › TReDS › `TRS1` Invoices on TReDS · Finance › TReDS › `TRB1` Supplier Units to Pay

**Still to prove:** database, tests.

#### What it does
- Buyer dues to the platforms, MSME units to accept by day 45 and registration renewals in the Compliance Calendar; alerts for dues overdue or within 3 days, MSME units past 45 days, units waiting for acceptance, and a company over the buyer-mandate turnover not registered as a buyer
- Calendar items: Pay TReDS (due date, done when paid), Accept supplier unit (invoice + 45 days), Renew registration.
- Buyer mandate: last financial year's sales above the limit (₹250 crore by default, can be changed) and no active buyer registration.

#### Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

#### Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.

<a id="f-trd-07"></a>

### 3.7.7 TRD-07 TReDS dashboard and invoices worth discounting — In progress (55%)

_Money awaiting acceptance and open for bids, discounted this year, cost, effective rate and saving against the cash credit; dues to platforms and supplier units waiting; open invoices of customers on TReDS with 15 days or more to run, with estimated cost and the cash credit comparison._ Phase 4.

**Where:** Finance › TReDS › `TRD1` TReDS Dashboard · Finance › TReDS › `TRP1` TReDS Platforms and Parties · Finance › TReDS › `TRS1` Invoices on TReDS · Finance › TReDS › `TRB1` Supplier Units to Pay

**Still to prove:** database, tests.

#### What it does
- Money awaiting acceptance and open for bids, discounted this year, cost, effective rate and saving against the cash credit; dues to platforms and supplier units waiting; open invoices of customers on TReDS with 15 days or more to run, with estimated cost and the cash credit comparison
- Suggestions: invoices of customers registered on an active platform, not already in a unit, 15 days or more to due, largest amount × days first.
- Estimated at the company's average TReDS rate this year (9% until a unit is financed) plus platform charges and GST.

#### Built to be sold on its own
All TReDS code is in server/src/trd/ with its own trd_* tables (migration 1500). It reaches the books only through server/src/trd/common.ts (party ledgers and open bills, bank ledgers, journals and payments through the voucher route, last year's sales, the Treasury cash credit rate).

#### Not covered yet
- The platforms' own APIs need an agreement with each platform; units, acceptances and bids are typed in (or pasted) from the platform until then.
- GST on platform charges is kept in its own ledger for the CA to confirm input credit.

<a id="f-3-8"></a>

## 3.8 Loans and subsidies — 0 of 7 built

<a id="f-lns-01"></a>

### 3.8.1 LNS-01 Subsidy and incentive claims — In progress (75%)

_Register of government subsidies and incentives (capital investment subsidy, interest subvention, SGST reimbursement, power tariff and electricity duty, stamp duty refund, PMEGP margin money, PLI, export interest equalisation, training) by scheme and authority, from eligible to applied, query, sanctioned, received, rejected, lapsed or clawed back, with the scheme limit and days waiting._ Phase 4.

**Where:** Finance › Loans and Subsidies › `LSD1` Loans and Subsidies Dashboard · Finance › Loans and Subsidies › `LSC1` Subsidy and Incentive Claims · Finance › Loans and Subsidies › `LSK1` Subsidy Conditions · Finance › Loans and Subsidies › `LSG1` Credit Guarantees · Finance › Loans and Subsidies › `LSA1` Loan Applications

**Still to prove:** tests.

#### What it does
- Register of government subsidies and incentives (capital investment subsidy, interest subvention, SGST reimbursement, power tariff and electricity duty, stamp duty refund, PMEGP margin money, PLI, export interest equalisation, training) by scheme and authority, from eligible to applied, query, sanctioned, received, rejected, lapsed or clawed back, with the scheme limit and days waiting
- Moves: eligible to applied (amount claimed needed) or lapsed; applied to query, sanctioned or rejected; query back to applied, or sanctioned, rejected, lapsed; sanctioned to received or clawed back.
- The sanctioned amount cannot be above the scheme limit; rejecting or lapsing needs a reason.
- Once anything is posted only the paperwork (authority, reference, lock-in, life, note) can change.

#### Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

#### Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.

<a id="f-lns-02"></a>

### 3.8.2 LNS-02 Subsidy accounting — In progress (75%)

_Sanction posts Government Subsidy Receivable against other income, deferred government grants, the asset's cost or the expense it pays for; money received by receipt; a deferred capital grant released to income straight-line over the asset life; clawbacks paid back from the bank against deferred grants or a refund expense._ Phase 4.

**Where:** Finance › Loans and Subsidies › `LSD1` Loans and Subsidies Dashboard · Finance › Loans and Subsidies › `LSC1` Subsidy and Incentive Claims · Finance › Loans and Subsidies › `LSK1` Subsidy Conditions · Finance › Loans and Subsidies › `LSG1` Credit Guarantees · Finance › Loans and Subsidies › `LSA1` Loan Applications

**Still to prove:** tests.

#### What it does
- Sanction posts Government Subsidy Receivable against other income, deferred government grants, the asset's cost or the expense it pays for; money received by receipt; a deferred capital grant released to income straight-line over the asset life; clawbacks paid back from the bank against deferred grants or a refund expense
- Treatments (Ind AS 20 / AS 12): other income on sanction; deferred income released over the asset life; reduce the asset cost; reduce the expense (interest subvention credits Interest on Borrowings).
- Receipts can come in parts; the claim is Received when the sanctioned amount is in.
- Release due = sanctioned ÷ life years × years since sanction, less what is already released.
- Clawback: the unreleased part comes out of deferred grants, the rest goes to Subsidy Refunded.

#### Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

#### Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.

<a id="f-lns-03"></a>

### 3.8.3 LNS-03 Interest subvention from the loan — In progress (55%)

_Interest subvention worked out from the linked Treasury loan's daily outstanding for the claim period at the subvention rate (never above the loan's own rate), capped at the scheme limit, with the loan interest for comparison._ Phase 4.

**Where:** Finance › Loans and Subsidies › `LSD1` Loans and Subsidies Dashboard · Finance › Loans and Subsidies › `LSC1` Subsidy and Incentive Claims · Finance › Loans and Subsidies › `LSK1` Subsidy Conditions · Finance › Loans and Subsidies › `LSG1` Credit Guarantees · Finance › Loans and Subsidies › `LSA1` Loan Applications

**Still to prove:** database, tests.

#### What it does
- Interest subvention worked out from the linked Treasury loan's daily outstanding for the claim period at the subvention rate (never above the loan's own rate), capped at the scheme limit, with the loan interest for comparison
- Subvention = sum of each day's outstanding × rate ÷ 36,500; rate = the lower of the subvention rate and the loan rate.
- A claim period of up to 5 years at a time; a claim to make shows in the calendar 30 days after the period ends.

#### Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

#### Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.

<a id="f-lns-04"></a>

### 3.8.4 LNS-04 PMEGP margin money — In progress (55%)

_PMEGP margin money received into a 3-year TDR held by the bank (PMEGP Margin Money TDR against deferred grants), lock-in counted from the loan's first disbursement, set off against the loan after the lock-in, refused before it; clawback if the unit closes._ Phase 4.

**Where:** Finance › Loans and Subsidies › `LSD1` Loans and Subsidies Dashboard · Finance › Loans and Subsidies › `LSC1` Subsidy and Incentive Claims · Finance › Loans and Subsidies › `LSK1` Subsidy Conditions · Finance › Loans and Subsidies › `LSG1` Credit Guarantees · Finance › Loans and Subsidies › `LSA1` Loan Applications

**Still to prove:** database, tests.

#### What it does
- PMEGP margin money received into a 3-year TDR held by the bank (PMEGP Margin Money TDR against deferred grants), lock-in counted from the loan's first disbursement, set off against the loan after the lock-in, refused before it; clawback if the unit closes
- The bank keeps margin money as a TDR for 3 years with no interest either way on that part of the loan.
- After the lock-in: loan Dr, PMEGP Margin Money TDR Cr; the deferred grant is released over the asset life like other capital grants.

#### Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

#### Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.

<a id="f-lns-05"></a>

### 3.8.5 LNS-05 Credit guarantees and fees — In progress (75%)

_Credit guarantees on Treasury loans (CGTMSE, CGFMU, CGSSI, CGSSD, ECLGS, other NCGTC) with cover and amount; the CGTMSE annual fee rate filled from its slabs up to ₹1 crore; fee years due from the start date; fee on the outstanding at the year's start (the guaranteed amount in year one) with GST, paid from the loan or a bank account._ Phase 4.

**Where:** Finance › Loans and Subsidies › `LSD1` Loans and Subsidies Dashboard · Finance › Loans and Subsidies › `LSC1` Subsidy and Incentive Claims · Finance › Loans and Subsidies › `LSK1` Subsidy Conditions · Finance › Loans and Subsidies › `LSG1` Credit Guarantees · Finance › Loans and Subsidies › `LSA1` Loan Applications

**Still to prove:** tests.

#### What it does
- Credit guarantees on Treasury loans (CGTMSE, CGFMU, CGSSI, CGSSD, ECLGS, other NCGTC) with cover and amount; the CGTMSE annual fee rate filled from its slabs up to ₹1 crore; fee years due from the start date; fee on the outstanding at the year's start (the guaranteed amount in year one) with GST, paid from the loan or a bank account
- CGTMSE slabs used (guarantees from 1 April 2025): up to ₹10 lakh 0.37%, to ₹50 lakh 0.55%, to ₹1 crore 0.60%; above that the bank's rate is typed.
- Every unpaid year is listed; fees post to Credit Guarantee Fee and GST on Guarantee Fee (ITC to check).
- An unpaid fee ends the guarantee, so a fee due in 15 days raises an alert.

#### Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

#### Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.

<a id="f-lns-06"></a>

### 3.8.6 LNS-06 Loan applications — In progress (75%)

_Loan applications to banks and NBFCs with product and scheme (Mudra with its Shishu, Kishore, Tarun, Tarun Plus category, Stand-Up India, PMEGP, CGTMSE, PM SVANidhi, state), scheme limits checked, a document checklist, submitted, query, sanctioned with rate and tenure, rejected or withdrawn with a reason, and a sanctioned loan booked into Treasury._ Phase 4.

**Where:** Finance › Loans and Subsidies › `LSD1` Loans and Subsidies Dashboard · Finance › Loans and Subsidies › `LSC1` Subsidy and Incentive Claims · Finance › Loans and Subsidies › `LSK1` Subsidy Conditions · Finance › Loans and Subsidies › `LSG1` Credit Guarantees · Finance › Loans and Subsidies › `LSA1` Loan Applications

**Still to prove:** tests.

#### What it does
- Loan applications to banks and NBFCs with product and scheme (Mudra with its Shishu, Kishore, Tarun, Tarun Plus category, Stand-Up India, PMEGP, CGTMSE, PM SVANidhi, state), scheme limits checked, a document checklist, submitted, query, sanctioned with rate and tenure, rejected or withdrawn with a reason, and a sanctioned loan booked into Treasury
- Limits: Mudra up to ₹20 lakh; Stand-Up India ₹10 lakh to ₹1 crore; PMEGP up to ₹50 lakh.
- Submitting with documents still open needs a deliberate 'documents to follow'.
- Booking makes the Treasury borrowing with its own ledger and repayment schedule.

#### Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

#### Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.

<a id="f-lns-07"></a>

### 3.8.7 LNS-07 Conditions, calendar, alerts, dashboard — In progress (75%)

_Conditions on sanctions (one-off or repeating every quarter, half year or year) moved to their next date when done; conditions, lock-in ends, subvention claims and guarantee fees in the Compliance Calendar; alerts for overdue conditions, fees due, PMEGP ready to set off, queries, claims waiting over 90 days, grants to release and eligible claims not applied; dashboard of claims, money to come, received this year, lock-ins, guarantees and applications._ Phase 4.

**Where:** Finance › Loans and Subsidies › `LSD1` Loans and Subsidies Dashboard · Finance › Loans and Subsidies › `LSC1` Subsidy and Incentive Claims · Finance › Loans and Subsidies › `LSK1` Subsidy Conditions · Finance › Loans and Subsidies › `LSG1` Credit Guarantees · Finance › Loans and Subsidies › `LSA1` Loan Applications

**Still to prove:** tests.

#### What it does
- Conditions on sanctions (one-off or repeating every quarter, half year or year) moved to their next date when done; conditions, lock-in ends, subvention claims and guarantee fees in the Compliance Calendar; alerts for overdue conditions, fees due, PMEGP ready to set off, queries, claims waiting over 90 days, grants to release and eligible claims not applied; dashboard of claims, money to come, received this year, lock-ins, guarantees and applications
- A missed utilisation or CA certificate can hold back or claw back a subsidy, so overdue conditions are warnings.
- The module needs Treasury, where the loans live.

#### Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

#### Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.

<a id="f-4"></a>

# 4 Sales — 1 of 78 built

Menu groups: **Documents** (QT01, SO01, DC01, SI01, AIV1, RI01, SR01, RIN1, IP01, OV01) · **Masters** (CU01, PT01, PRT1, PRT2, SM01, PL02, SC01) · **Customer Portal** (CPI1, CPU1, CPO1, CPQ1, CPD1, CPF1, CPB1, CPW1, CPL1, CPG1) · **POS** (POS1, POS2) · **CRM** (LE01, PP01, ACC1, TSK1, CPN1, FC01) · **Projects** (PJ01, TS01) · **Dealers** (DLR1, DLO1, SEC1, SCL1, FV01, DAP1, TGT1, DRT1, DPN1) · **Field Sales** (VAN1, VAN2, VAN3) · **Subscriptions** (SUB1, SBR1, SBI1, SUS1, SRN1, SCL2, SMD1, SRV1, SSR1, SSG1, SAN1, SPP1, SCU1) · **Appointments** (ADB1, ACA1, ABK1, ATY1, AAV1, ARS1, ARP1, ASE1) · **Service** (AMC1, WAR1, TKT1, CPA1) · **Exports** (SB01, ICN1, BRC1, ADV1) · **Checks** (MG01).

<a id="f-4-1"></a>

## 4.1 Sales and billing — 1 of 23 built

<a id="f-sal-01"></a>

### 4.1.1 SAL-01 Quotations and sales orders — In progress (75%)

_Quote, convert to order, track pending orders._ Phase 1.

**Still to prove:** tests.

#### Quotation (QT01)
- Numbered QT/26-27/0001 per financial year. Has a "valid until" date (not before the quotation date).
- Rates, discount and GST worked out exactly as on the invoice (place of supply decides CGST+SGST or IGST). Nothing is posted to the books and no stock moves.

#### Sales order (SO01)
- Numbered SO/26-27/0001. Can be made from a quotation: the quotation's rate, discount and unit are carried over, and the quotation shows Completed once fully ordered.
- Pending quantity is kept line by line: ordered less delivered on challans less invoiced directly from the order.
- States: Open, Part done, Completed, Short closed (owner or user closes the rest with a reason), Cancelled (only if nothing has been made from it).
- Customer's credit limit is shown; it is checked on challans and invoices, not on the order.

#### Not yet
Quotation revisions, advance against order, order-wise profitability.

<a id="f-sal-02"></a>

### 4.1.2 SAL-02 Delivery challans — In progress (75%)

_Challans for goods sent, converted to invoice later._ Phase 1.

**Still to prove:** tests.

- DC01, numbered DC/26-27/0001. Made from a sales order (lines pulled with pending quantity) or on its own.
- Stock goes out on the challan date from the chosen godown. Nothing is posted to the books until the challan is invoiced; the challan is printed as "not a tax invoice".
- Invoicing the challan (SI01 pulls its pending lines) posts sales and GST but does not move stock a second time.
- A challan cannot deliver more than is pending on the order line; a challan or order of another customer cannot be pulled.
- Cancelling a challan (only if not yet invoiced) gives the stock back.
- Goods on challans not yet invoiced count towards the customer's credit limit.

#### Points for the CA panel
- Between challan and invoice, stock is reduced but no sale is booked (same as Tally). A "challans pending invoicing" list is on each challan screen; month-end cut-off should invoice or accrue these.

#### Not yet
Job-work and returnable challans (GST rule 55 types), e-way bill from challan.

<a id="f-sal-03"></a>

### 4.1.3 SAL-03 GST invoice, bill of supply, export invoice — In progress (75%)

_All GST invoice formats with HSN, place of supply and tax split._ Phase 1.

**Still to prove:** tests.

#### Rules
- Place of supply: the customer's state by default, can be changed. Same state as our GSTIN: CGST + SGST (half each); other state: IGST.
- Each line: quantity x rate less discount % = taxable value; GST rate is the item's rate in force on the invoice date (rate history, see INV-01). Cess if the item has it.
- Total is rounded to the nearest rupee; the difference goes to Round Off.
- Composition dealer: bill of supply, no tax. Export / SEZ customer: export invoice, with IGST or under LUT without tax.
- Posting: customer Dr total (a new bill with due date = date + credit days), Sales Cr taxable, Output CGST/SGST/IGST/Cess Cr, Round Off. Stock goes out of the chosen godown.
- Numbers come from the sales series (per branch/GSTIN, restart each year, 16-character GST limit).
- The accounting entry of an invoice cannot be edited from the voucher screen; cancelling the invoice reverses books and stock.
- Print: our GSTIN and state, buyer GSTIN/state, place of supply, HSN/SAC per line, tax per line, HSN-wise summary, amount in words, declaration and signatory.

#### Screens
SI01 Sales Invoice, IP01 Invoice Print.

#### Changing a saved invoice or bill
- "Change" on the printed invoice opens it on SI01/PI01. The number stays; books, bill, items and stock are redone together, and the audit trail keeps the old and new totals.
- Refused when: the invoice is cancelled; it has a sales or purchase return (use a credit or debit note); more has been received or paid against it than the new total; the party is changed after part settlement; the date is in a locked period.

#### Stock check
- An invoice, challan, purchase return, transfer or cancellation that would take an item below nil in a godown on any later date is refused (setting "Allow negative stock", off by default).

#### Not yet
e-invoice IRN and QR (Stage 3); e-way bill; foreign-currency invoices.

<a id="f-sal-04"></a>

### 4.1.4 SAL-04 Credit and debit notes — Built

_Returns, rate differences and corrections linked to the invoice._ Phase 1.

#### Sales return / credit note (SR01) and purchase return / debit note (PR01)
- Always against a posted invoice or bill; the note shows that invoice's number and date.
- Same rate, discount, GST rate and place of supply as the original line; the quantity cannot exceed what is still unreturned on that line.
- Not before the invoice date. A GST note must be issued by 30 November after the end of the invoice's financial year (s.34 CGST Act); later ones are refused with GST.
- Sales return: Sales and Output GST debited, customer credited against the invoice's bill (any excess stays on account); stock comes back.
- Purchase return: supplier debited against its bill, Purchase and Input GST credited; stock goes out.
- Printed as Credit Note / Debit Note with the reason.

#### Not yet
Notes for rate differences or discounts without goods; editing a note.

<a id="f-sal-05"></a>

### 4.1.5 SAL-05 Recurring invoices — In progress (75%)

_Monthly or yearly invoices raised automatically._ Phase 1.

**Where:** Sales › Documents › `RI01` Recurring Invoices

**Still to prove:** tests.

- RI01 Recurring Invoices holds a sales invoice template (customer, items or services, quantities, rates, narration) with a schedule: monthly, quarterly, half-yearly or yearly, on a day from 1 to 28, from a start date and optionally until an end date.
- The template is checked like an invoice when saved (customer, items, GST rates), so a broken schedule is caught at once.
- Each due invoice is a normal sales invoice dated on its schedule day: GST, place of supply, due date, numbering, stock and books are worked out as for any invoice. The narration says which schedule and period it is for.
- Due invoices are raised every hour by the server, as the person who set the schedule up, and can be raised at once with "Raise Due Now". Each period is raised once only; missed periods (server off) are caught up, at most 24 at a time.
- If an invoice cannot be raised (for example stock is short, books locked, customer closed), the reason is logged against the schedule and the same period is tried again on the next run.
- A schedule can be paused, resumed or ended. It ends by itself after its end date.

#### Points for the CA panel
- Should invoices for past periods (catch-up) be dated on the schedule day or on the day they are actually raised? Rule 46 of the CGST Rules needs the date of issue; for services the invoice is due within 30 days of supply.
- Should a recurring invoice wait for approval (draft) instead of posting directly?

#### Not yet
Rate changes on a date (escalation), emailing the invoice to the customer when raised, recurring purchase bills and journals.

<a id="f-sal-06"></a>

### 4.1.6 SAL-06 Price lists and customer-wise rates — In progress (75%)

_Different rates by customer, group, quantity and date._ Phase 1.

**Still to prove:** tests.

- PL02. Lists for sales or purchase; one list per side can be the default. A customer (or supplier) can be put on its own list.
- Rate for a party: its own list, else the default list, else the item's own sale or purchase rate. A unit with no rate of its own uses the base unit's rate times the conversion.
- Quantity breaks: a rate can start from a quantity ("50 boxes and more: 760").
- Revisions: new rates apply from a date; the rate on an earlier date stays as it was, so old invoices and orders are untouched.
- On SI01, orders and challans the rate fills in from the list (shown as "Rate from Standard") until the user types a rate.
- Setting "Selling below the price list": warn (default; saved with a warning), block (owner can allow), allow.

#### Not yet
Price list in another currency, rates including GST (MRP-based), importing a price list from Excel.

<a id="f-sal-07"></a>

### 4.1.7 SAL-07 Schemes, discounts and free quantity — In progress (75%)

_Trade schemes like buy 10 get 1, slab discounts._ Phase 1.

**Still to prove:** tests.

- SC01. A scheme runs between two dates for one item or every item of a group, optionally only for customers on one price list.
- Buy X get Y free: free quantity = whole multiples of X bought times Y (buy 20 get 1: 45 bags gives 2 free). Or an extra discount % once X is bought, added to the list discount.
- When more than one scheme fits, the one giving the most free goods, then the most discount, is offered.
- On the invoice the offer shows under the line; "Add Free Goods" adds a line at nil rate marked "Free: scheme name". Stock goes out for the free goods; no GST is charged on them, the GST being on the price the customer pays for the whole lot (CBIC circular 92/11/2019: such goods are not a free supply, so no input credit reversal).
- A free line under a running scheme is not counted as "below the price list".
- Stopping a scheme ends it at once; old invoices keep their free lines.

#### Points for the CA panel
- Free goods change cost per unit sold; the stock ledger values them at cost going out like any sale. Should a scheme report show the cost of free goods given?

#### Not yet
Free line updating itself when the bought quantity changes, cash discount for early payment, slab discount on invoice value.

<a id="f-sal-08"></a>

### 4.1.8 SAL-08 Credit limit check — In progress (75%)

_Warn or block billing above a customer's credit limit._ Phase 1.

**Still to prove:** tests.

- Credit limit is set on the customer ledger (LD01). Exposure = balance in the books + goods on challans not yet invoiced.
- Checked when saving a delivery challan or a sales invoice. Setting "When a customer is over the credit limit": block (default; the owner can tick "Allow over limit"), warn (saved with a warning), off.
- Invoicing a challan does not count those goods twice.

#### Not yet
Credit days check (overdue bills block new sales), limit by branch or salesman.

<a id="f-sal-09"></a>

### 4.1.9 SAL-09 UPI QR and payment links — In progress (75%)

_Print UPI QR on invoice and send payment links._ Phase 1.

**Where:** Settings › Setup › `CO01` Company Settings · Settings › Setup › `RF01` GST States, Units, Rates · Settings › Users and Access › `US01` Roles

**Still to prove:** tests.

- The owner sets the company's UPI ID (and optionally the payee name) in Company Settings (CO01). The ID is checked for the name@bank form.
- A posted sales invoice shows a UPI QR with the amount still due on that bill (total less receipts set against it). Any UPI app can scan it; the note says "Invoice SI/…". When nothing is due, no QR is shown.
- The QR can be switched off in settings ("UPI QR on sales invoices").
- The same UPI payment link (upi://pay…) is what the QR holds; it is included as text when the invoice is shared.

#### Points for the CA panel
- Receipts by UPI still need to be entered (or matched from the bank statement import, BS01). Should a later version match UPI credits to invoices by the note automatically?

#### Not yet
Payment gateway links (Razorpay, Cashfree) with automatic receipt entry, QR on statements and reminders.

<a id="f-sal-10"></a>

### 4.1.10 SAL-10 WhatsApp and email sharing — In progress (75%)

_Send invoices and statements on WhatsApp and email._ Phase 1.

**Where:** Settings › Setup › `ML01` Email Settings · Settings › Setup › `ML02` Sent Mail · Reports › Outstanding › `RM01` Payment Reminders

**Still to prove:** tests.

#### What it does
- The owner sets the company's own mail server once (ML01): server, port, security (STARTTLS, SSL/TLS), user name and password (an "app password" for Gmail, Outlook or Zoho), the name and address mail is sent from, and a reply-to address. Quick fill for Gmail, Microsoft 365, Zoho (India) and Yahoo. The password is kept encrypted (AES-256-GCM) and never shown again. A test message checks the settings. A server name that points inside a private network (10.x, 192.168.x, localhost, the cloud metadata address 169.254.169.254) is refused when saving and again before each send (BUG-39); an office mail server on the local network is allowed only where Numera runs with NUMERA_MAIL_ALLOW_PRIVATE=1 (desktop or local install).
- On a posted sales invoice, **Email** (or Alt+M) opens a panel with the customer's address from their ledger, a copy-to field, the subject and the message; Send Email (Ctrl+Enter) sends it from Numera with the invoice PDF attached. The PDF follows the invoice's print template (SAL-11). Earlier sends of that invoice are listed in the panel. **Email App** still opens the device's own email app.
- The wording of invoice emails can be changed on ML01 with placeholders: {customer}, {number}, {date}, {total}, {due}, {due_date}, {due_line}, {upi_line}, {company}.
- Payment Reminders (RM01): **Send Email Now** emails the reminder letter at the chosen level and logs it as a reminder (channel email, follow-up date).
- Automatic sending (ML01): each new posted sales invoice is emailed once to customers with an email on their ledger (only invoices made after it is turned on); and once a day after the chosen hour (IST), overdue customers whose follow-up date has come get the reminder at the next level (friendly, second, final), at most once every N days. Automatic sends use the rights of the person who turned them on. A failed automatic send is tried again after 5 minutes, 30 minutes and 2 hours, including one that failed before it was sent (its address and wording are filled in then).
- WhatsApp: a share link (wa.me) opens WhatsApp with the message to the customer's phone; the person presses send. The share is logged. The WhatsApp Business API (paid) is not used.
- Sent Mail (ML02): every email and WhatsApp share with time, who or "Automatic", customer, invoice, address, subject and status; failed emails show the mail server's answer and can be sent again.
- API: GET/PUT/DELETE /api/mail/settings, POST /api/mail/test, GET/POST /api/mail/invoice/:id, POST /api/mail/reminder/:ledger, POST /api/mail/share, GET /api/mail/log, POST /api/mail/log/:id/retry.

#### Points for the CA panel
- Rule 46 does not require an emailed invoice to be signed; an e-invoice (IRN) is the legal copy where e-invoicing applies. Confirm whether clients want the signed PDF (SAL-14) attached by default.

#### Not yet
- Account statements by email; automatic WhatsApp (needs the paid Business API, not approved).

<a id="f-sal-11"></a>

### 4.1.11 SAL-11 Custom invoice templates — In progress (75%)

_Design print layouts, logo, signatory, amount in words._ Phase 1.

**Where:** Sales › Masters › `PT01` Invoice Templates

**Still to prove:** tests.

#### What it does
- A template sets how sales invoices, credit notes and debit notes print and how their PDF looks (the PDF that is downloaded, signed or emailed): paper (A4, A5, Letter), colour (six presets from the theme), font (plain or classic), text size, logo and its position (left, right, centre), a line under the company name, standard terms (used when an invoice has none), a footer line, the signatory's name and designation, a signature picture, and whether to print all three copies by default.
- Parts that can be shown or hidden: logo, our phone and email, tagline, discount column, item description, batch numbers, HSN summary, amount in words, bank details, UPI QR, terms, custom fields, the "certified" line, signature picture, footer. The parts Rule 46 needs (names, addresses and GSTINs, invoice number and date, HSN/SAC, taxable value, tax rates and amounts, place of supply, reverse charge, signatory) cannot be hidden.
- Logo and signature: PNG or JPEG, up to 300 KB, checked by their content.
- One template is the default; a template can also be given to particular customers, whose invoices then use it. On the invoice screen (IP01) any other template can be chosen for that print.
- The designer shows a live preview on the latest sales invoice (or a sample when there is none).
- API: GET/POST /api/print-templates, PUT/DELETE /api/print-templates/:id, GET/PUT/DELETE /api/print-templates/:id/logo|signature, GET /api/print-templates/for/:voucher; POST /api/invoices/:id/pdf takes an optional template.

#### Points for the CA panel
- Confirm the parts that may be hidden (bank details, HSN summary, amount in words) are acceptable for clients' invoices.

#### Not yet
- Templates for quotations, orders, challans and purchase orders; free placement of blocks (drag and drop); regional-language PDF (the printed invoice already has it, PLT-10).

<a id="f-sal-12"></a>

### 4.1.12 SAL-12 Salesman, beat and commission — In progress (75%)

_Track sales by salesman and route, calculate commission._ Phase 2.

**Where:** Sales › Masters › `SM01` Salesmen and Beats

**Still to prove:** tests.

- New screen **Salesmen and Beats (SM01)** under Sales, Masters, with four tabs: Salesmen, Beats, Day Plan and Commission.
- Sales invoices have a **Salesman** field. "From customer or beat" is the default; a salesman or "None" can be chosen instead.

#### Rules
- A **salesman** has a commission rate (0 to 50%), paid on either:
  - **sales less returns**: taxable value of invoices dated in the period, less sales returns in the period against their invoices; or
  - **money collected**: amounts set against the salesman's invoices in the period, excluding returns, counted before GST in proportion to each invoice.
- A **beat** is a route: a salesman, the weekdays it is visited, and its customers. A customer is on one beat at a time.
- A customer's salesman is the one set on the customer; if none is set, it is the salesman of the customer's beat. The invoice stores the salesman at the time of billing, so later changes to beats do not move old sales.
- **Day Plan** lists the beats visited on the chosen date, with each customer's balance owed, city, phone and last bill date.
- **Posting commission** makes a journal on the last day of the period:
  - Dr "Sales Commission" under Indirect Expenses.
  - Cr "<salesman> (Commission)" under Sundry Creditors.
  - Ledgers that do not exist yet are made.
  - The same salesman cannot be posted twice for overlapping periods, unless the earlier journal is cancelled.

#### Points for the CA panel
- Should commission to agents show TDS (section 393, old 194H, 2% above ₹20,000 a year)? It is not deducted yet. Pay it through a payment voucher, where TDS can be applied.
- Is commission on collections before GST the right base, or do you want it on the amount received with GST?
- Should slabs or targets (e.g. 1% up to ₹5 lakh, 2% above) be added?

#### Not yet
- Slab or target-based commission, and commission by item or item group.
- A mobile beat app for salesmen (order taking on the visit): planned with the mobile app.
- TDS on commission at posting.

<a id="f-sal-13"></a>

### 4.1.13 SAL-13 Customer portal — In progress (75%)

_Customers see invoices and statements and pay online._ Phase 2.

**Still to prove:** tests.

#### What it does
- The business makes a private link for a customer (works 7 to 365 days; a new link withdraws the old; links can be withdrawn). Only a SHA-256 hash of the link is stored, so the link is shown once.
- The customer opens the link without signing in and sees: balance due; bills due bill by bill with due dates and overdue marks; invoices, credit and debit notes of the last 400 days with what is still due on each; a statement from the start of the year with opening and running balance; an invoice's lines, HSN/SAC, tax and total, printable.
- Pay by UPI: each bill, each invoice and the whole balance carry a UPI link to the business's UPI ID (Company Settings), so payment goes straight to the business's bank. No payment gateway, no fee.
- "I have paid": the customer reports amount, date, mode and UTR or cheque number (at most 10 a day per link). The report waits in Payments Reported and in the alerts bell. After checking the bank, the business posts the receipt (against the bill the customer chose, else on account) or marks it not received; the customer's page shows the status.
- A customer sees only their own entries; an invoice of another party is refused.
- API (no sign-in): GET /api/portal/v/:token, GET /api/portal/v/:token/invoice/:id, POST /api/portal/v/:token/paid. Business: GET/POST /api/portal/links, POST /api/portal/links/:id/revoke, GET /api/portal/notices, POST /api/portal/notices/:id/post, /reject.

#### Points for the CA panel
- The statement shows the year from 1 April; earlier years only as the opening balance.

#### Not yet
- Card and net-banking payments through a payment gateway (paid: will ask before adding); sending the link by WhatsApp or e-mail from the app; customer sign-in for several companies; download of the GST invoice PDF.

<a id="f-sal-14"></a>

### 4.1.14 SAL-14 Digital signature on invoices — In progress (75%)

_Sign PDF invoices and reports with a DSC._ Phase 2.

**Where:** Settings › Setup › `DS01` Digital Signature

**Still to prove:** tests.

#### What it does
- The owner keeps the company's signing certificate: a .pfx or .p12 file with its private key. The app reads the signer's name, organisation, issuer, serial and validity; refuses a wrong password or an expired certificate; warns when 30 days or less are left.
- The file is kept encrypted (AES-256-GCM with a key from the server secret). Its password is never kept: it is asked each time someone signs.
- Every sales invoice, credit note and debit note has PDF (unsigned) and Signed PDF (posted only, needs the sales right and the password). The PDF shows supplier and buyer with GSTIN, place of supply, lines with HSN/SAC, taxable value, GST and total, amount in words, and a "Digitally signed by … Date … IST" block.
- The signature is a standard PDF signature (adbe.pkcs7.detached, SHA-256) over the whole file, so Adobe Reader and other readers can check it. A sample was checked independently with poppler's pdfsig: "Signature is Valid".
- Register of signed PDFs (number, signer, time, who, SHA-256).
- Check a PDF: is there a signature, is it intact (any change after signing is caught), and is it one this company signed.
- API: GET/POST/DELETE /api/dsc, POST /api/invoices/:id/pdf, GET /api/dsc/signed, POST /api/dsc/verify.

#### Points for the CA panel
- Rule 48(4)/e-invoice rules accept invoices authenticated by digital signature; please confirm the wording in the signature block suits clients.
- A self-signed or company document-signing certificate shows "issuer unknown" in readers until the issuing CA is trusted; Class 3 certificates from a licensed CA show as valid.

#### Not yet
- Certificates on USB tokens (cannot be exported): through the Windows app (EDN-03) with the token's driver.
- Signing reports and statements, and signing many invoices at once.

<a id="f-sal-15"></a>

### 4.1.15 SAL-15 Collections dashboard — In progress (75%)

_Receivables ageing, follow-ups and promised dates in one place._ Phase 1.

**Where:** Reports › Outstanding › `CD01` Collections

**Still to prove:** tests.

- CD01 Collections shows, on any date: total receivable from customers (Sundry Debtors), the overdue part and its share, days sales outstanding (receivable ÷ average daily credit sales of the last 90 days), money collected this month, in the last 30 days and the change on the 30 days before.
- Ageing by due date: not due (including bills due today), 0-30, 31-60, 61-90, 91-180 and over 180 days overdue. A bill due today is not overdue; this also changed the Receivables and Payables Ageing reports (AR01, AP01) so all three agree.
- Customers list: balance, overdue, oldest overdue days, last follow-up from Payment Reminders (RM01) with its next date, open promise, and what to do: "Follow up" when overdue and no follow-up is set for a later date, "Promise due" when a promised date is today.
- Promises to pay: amount and pay-by date noted against a customer. Kept, part kept or broken is worked out from receipts actually entered between the promise and its date (receipts, contras and journals crediting the customer), never typed. The dashboard shows what is promised for the next 7 days, open promises, promises broken in the last 30 days and the share kept.

#### Points for the CA panel
- DSO uses credit sales posted to customers in the last 90 days, GST included, against the receivable including GST. Is that the basis you use?

#### Not yet
Collections by salesman, expected cash-in by week (from due dates and promises), customer risk scores.

<a id="f-sal-31"></a>

### 4.1.16 SAL-31 Field and van sales: beats, outlet calls, van stock, collections on mobile — In progress (75%)

_Salesman login and van godown, beat visiting order, check-in with location, order, van invoice, collection against oldest bills, no-order reasons, van load and day-end cash, strike rate._ Phase 2.

**Where:** Sales › Field Sales › `VAN1` Salesmen and Vans · Sales › Field Sales › `VAN2` Van Load and Day-end · Sales › Field Sales › `VAN3` Beat Calls

**Still to prove:** tests.

- **Setup (VAN1)**: each salesman (from SM01) is linked to a login and, for van sales, a van godown of its own. A cash account "Cash with <salesman>" (cash-in-hand group) is made for money collected. Each beat's outlets get a visiting order.
- **The day on the phone (Beat tab, sales role)**: today's beats (by weekday) list outlets in visiting order with what each owes and the last bill date; done calls are marked. A login not linked to a salesman sees the quick sale instead.
- **Outlet call**: Check In saves the time and the phone's location. At the outlet: **Order** (a sales order SO), **Sell** (a sales invoice from the van godown, with the salesman on it for commission), **Collect** (receipt: cash or cheque into the salesman's cash account, UPI into the bank; set against the oldest open bills, the rest on account), then **Check Out**. With no order or sale, a reason is needed (enough stock, no money, owner away, price, competitor, shop closed, other).
- **Van day (VAN2)**: the store loads the van (stock transfer into the van godown, VD/0001 per salesman per day; more loads add to it). Day-end (owner or accountant): the cash handed over is checked first (not more than the salesman holds), booked as a contra into the chosen cash or bank account, then the goods left in the van go back by stock transfer. A shortage stays on the salesman's cash account.
- **Beat Calls (VAN3)**: every call with in/out time, map link, result, reason and amounts; by salesman: outlets planned (from beat days), visited, coverage, productive, strike rate, ordered, sold, collected, reasons, minutes a call. Amounts follow cancellations (cancelled orders, invoices or receipts drop out).
- Salesmen (sales role) may now raise sales invoices; purchase bills stay with accounts.

#### Points for the CA panel
- Cheques collected are kept in the salesman's cash account until handed over (not "cheques in hand"): acceptable, or a separate account?

<a id="f-flw-01"></a>

### 4.1.17 FLW-01 Next document in one click — In progress (30%)

_Buttons on a quotation, order, challan, purchase order and goods receipt open the next document (sales order, challan, invoice, GRN, supplier bill) with the party, ship-to and all pending lines filled in._ Phase 1.

**Where:** Sales › Documents › `OV01` Order / Challan View

**Still to prove:** database, screen, tests.

#### What it does
- On an open quotation, sales order, delivery challan, purchase order or goods receipt, buttons open the next document: Quotation → Make Sales Order; Sales Order → Make Delivery Challan or Make Invoice; Delivery Challan → Make Invoice; Purchase Order → Receive Goods (GRN) or Enter Supplier Bill; Goods Receipt → Enter Supplier Bill.
- The next screen opens with the party and the ship-to address filled in and every pending line of that document pulled in (quantity still pending, rate and discount as ordered, linked to the source line), exactly as if "Add all of …" had been pressed. The user checks and saves.
- Not offered on a document awaiting approval, cancelled, short-closed or fully done.
- Why: Tally, Zoho and Odoo all convert a document into the next in one step; before this the user had to open the next screen, retype the party and press Add.

#### Points for the CA panel
- Nothing is posted until the next document is saved, so the usual checks (credit limit, stock, approval) still apply.

<a id="f-flw-02"></a>

### 4.1.18 FLW-02 Copy as new — In progress (30%)

_Copy an invoice, bill, quotation or order into a new one with the same party, ship-to, items and rates; new date and number._ Phase 1.

**Where:** Sales › Documents › `IP01` Invoice Print

**Still to prove:** database, screen, tests.

#### What it does
- "Copy as New" on a sales invoice, purchase bill, quotation, order, challan or goods receipt opens a new document of the same kind with the same party, ship-to address, items, quantities, rates and discounts. Date, number and references are new; nothing links back to the copied document.
- Foreign-currency invoices copy the rate in the invoice currency.
- Why: repeat orders and monthly bills to the same customer (Zoho "Clone", Tally "Duplicate voucher").

#### Points for the CA panel
- A copy is a fresh document: GST, stock and credit checks run again when it is saved.

<a id="f-flw-04"></a>

### 4.1.19 FLW-04 Bill to / Ship to (delivery addresses) — In progress (75%)

_Several delivery addresses per customer with consignee name and GSTIN; picked on quotations, orders, challans and invoices; printed as Ship to; e-invoice ShipDtls and e-way bill Bill to - Ship to._ Phase 1.

**Where:** Accounting › Masters › `LD01` Ledgers · Sales › Masters › `CU01` Customers

**Still to prove:** tests.

#### What it does
- A customer or supplier keeps any number of delivery addresses: short name, consignee name, address lines, city, PIN, state, consignee GSTIN (optional), phone at site; one can be the default. Checks: PIN of 6 digits not starting with 0, consignee GSTIN valid and of the same state as the address, names unique per party. Removing an address only puts it away; documents keep their own copy.
- Quotations, sales orders, delivery challans and sales invoices have a "Ship To" choice (default address preselected; "Same as billing address" for none). The chosen address is copied onto the document and printed as a "Ship to" box beside "Bill to" (Rule 46 address of delivery), and carried to the next document made from it.
- e-Invoice: ShipDtls (consignee name, address, PIN, state, GSTIN when given); BuyerDtls stays the billing party.
- e-Way bill: transaction type 2 "Bill To - Ship To"; "To" address, place, PIN and actual state are the delivery address; state of supply stays the place of supply.
- An address of another party is refused.
- Why: every competitor has Bill to / Ship to; GSTN has announced validation of the ship-to GSTIN on e-invoices and e-way bills (on hold as of Dec 2026).
- API: GET/POST /api/ledgers/:id/addresses, PUT/DELETE /api/party-addresses/:id; ship_to_id on POST /api/invoices and /api/orders.

#### Points for the CA panel
- Place of supply is not changed automatically when the delivery address is in another state (bill-to-ship-to under section 10(1)(b)): the user chooses it. Should Numera suggest it?

<a id="f-flw-05"></a>

### 4.1.20 FLW-05 Receive payment / pay bill from the invoice — In progress (30%)

_Receive Payment on a sales invoice and Pay Bill on a purchase bill open a receipt or payment voucher with the party, pending amount and the bill reference filled in._ Phase 1.

**Where:** Sales › Documents › `IP01` Invoice Print

**Still to prove:** database, screen, tests.

#### What it does
- A posted sales invoice shows "Receive Payment"; a posted purchase bill shows "Pay Bill".
- It opens a Receipt (RV01) or Payment (PV01) voucher with the date today, the party line for the amount still pending on that bill marked "Against bill <number>" (the supplier's bill number for purchases), and the bank line: the bank printed on the invoice for receipts, left for the user to choose for payments. Narration "Received against …" / "Paid against bill …".
- An invoice already fully settled says so instead.
- After saving, "Save and Print" gives the receipt or payment advice (FLW-03).
- Why: Zoho's "Record Payment" on the invoice; in Numera the user had to open the receipt voucher and look up the bill.

#### Points for the CA panel
- Part payments: the amount filled in is the full pending amount; the user changes it before saving.

<a id="f-flw-07"></a>

### 4.1.21 FLW-07 Place of supply from the delivery address — In progress (30%)

_Choosing a Ship To address suggests the place of supply (IGST s.10(1)(a) delivery state for the buyer, s.10(1)(b) buyer's state for a third person) with a Use button; never changed by itself._ Phase 1.

**Where:** Sales › Documents › `SI01` Sales Invoice

**Still to prove:** database, screen, tests.

#### What it does
- On a sales invoice (SI01) and on quotations, orders and challans, choosing a Ship To address can show a short note under it with a "Use <state>" button. Nothing changes until the user presses it.
- Goods sent to the buyer (the address has no GSTIN, or a GSTIN with the buyer's own PAN): the suggestion is the state where the delivery ends, IGST Act s.10(1)(a).
- Goods sent to another business on the buyer's direction (the address has a GSTIN with a different PAN): the suggestion is the buyer's own state, s.10(1)(b) ("bill to, ship to").
- No note when the place of supply already matches.
- Why: Tally and Zoho leave the place of supply to the user; a Pune buyer's Goa site billed as intra-state is a common error that becomes a wrong CGST/SGST split.

#### Points for the CA panel
- Goods only. For services (s.12) the recipient's registered location usually decides; the note does not look at whether the lines are services.
- Delivery to the buyer's own registration in another state (same PAN, different GSTIN) is a distinct person under GST: the note suggests the delivery state, but often the invoice should be raised on that GSTIN instead. Please confirm the wording.

<a id="f-flw-08"></a>

### 4.1.22 FLW-08 Statement of account by print, PDF, email or WhatsApp — In progress (75%)

_SOA1: a customer's or supplier's account for a period with references, running balance and open bills; PDF; emailed with the PDF through the mail server or shared on WhatsApp, logged._ Phase 1.

**Where:** Reports › Outstanding › `SOA1` Statement of Account

**Still to prove:** tests.

#### What it does
- Reports › Outstanding › Statement of Account (SOA1): choose a customer or supplier and a period.
- Shows the opening balance, every invoice, receipt, payment, credit and debit note with its number and the party's reference (order or bill number), the running balance, totals and the closing balance with "due from you", "due from us" or "in your favour".
- Below it, the bills still open with their dates, due dates and days overdue, and a line asking the party to report differences within 15 days.
- Print (company letterhead, page numbers), Download PDF, and Email or WhatsApp (Alt+M): the email goes through the company's mail server (ML01) with the statement PDF attached and is logged in the sent log (ML02); WhatsApp opens a message with the balances and is logged too.
- Ledgers that are not customers or suppliers are refused. Figures are those of the Ledger report (LR01).
- Why: Zoho Books sends statements by email; Tally prints them; Numera had neither.

#### Points for the CA panel
- Should the statement also carry the closing balance confirmation format used at year end (balance confirmation for audit)?

<a id="f-flw-09"></a>

### 4.1.23 FLW-09 Send the receipt after saving — In progress (75%)

_Save and Send on a receipt voucher; the printed receipt goes to the customer by email with a PDF or on WhatsApp, logged._ Phase 1.

**Where:** Accounting › Vouchers › `VP01` Voucher Print

**Still to prove:** tests.

#### What it does
- Receipt Voucher (RV01) has "Save and Send": it saves, opens the printed receipt (VP01) and the send box.
- On VP01 a posted receipt shows "Email or WhatsApp" (Alt+M): the email carries the receipt as a PDF (amount in figures and words, mode and cheque number, bills it settles, "subject to realisation" for cheques) and is logged; WhatsApp opens a message with the same words (or sends through the WhatsApp module when it is on).
- Only posted receipts can be sent; payment vouchers are refused.
- Why: Zoho and Vyapar send a payment receipt as soon as the payment is recorded; customers ask for it to close their own books.

<a id="f-4-2"></a>

## 4.2 POS — 0 of 4 built

<a id="f-pos-01"></a>

### 4.2.1 POS-01 Fast counter billing — In progress (75%)

_Retail billing screen with quick item search._ Phase 2.

**Where:** Sales › POS › `POS1` Counter Billing · Sales › POS › `POS2` Shifts and Day-end

**Still to prove:** tests.

#### Counters and shifts
- A **counter** (POS2 setup) names the godown stock leaves from, the cash ledger of its drawer, and the bank ledgers that receive UPI and card money. The first counter is made with the company's Cash ledger, first bank account, first godown and a bill-wise ledger **Counter Customer (Walk-in)** under Sundry Debtors.
- A **shift** opens with the cash counted in the drawer (one open shift per counter). It is not an entry in the books: the cash is already in the Cash ledger.

#### Bills (POS1)
- Scan a barcode (any unit's barcode), or type an item code or part of the name and press Enter; `3*code` adds 3. F9 saves, Esc clears.
- A bill is a **normal sales invoice** to the walk-in customer (or a chosen customer), with GST, stock and margin checks as usual, plus **one receipt voucher per way of payment** (cash to the drawer's cash ledger; UPI and card to their bank ledgers) set against the invoice.
- Cash given above the bill is change: only the bill amount goes into the books. UPI and card together cannot exceed the bill. A shortfall is allowed only for a chosen customer (on credit); a walk-in bill must be fully paid.

#### Cash drawer and day-end (POS-03)
- Paid in / paid out during the shift, with a reason and the other ledger (for example an expense): a receipt or payment voucher in the drawer's cash ledger.
- **Shift (X) report** at any time; **day-end (Z) report** on closing: bills, sales, average bill, by mode (cash, UPI, card, credit), taxable value and GST, item-wise quantities, opening cash, paid in and out, cash expected.
- Closing counts notes and coins (₹500 to ₹1). Expected = opening + cash taken + paid in − paid out. A difference is booked by journal to **Cash Short and Excess** (indirect expenses); a difference over ₹100 needs a note.

#### Offline (POS-04)
- The counter keeps the item catalogue (names, codes, barcodes, rates, stock) in the browser, so search and scanning work without the server.
- A bill saved while the server cannot be reached is kept in the browser with its own id and sent when the connection returns (or with the Send button). The server makes each such bill once, even if it is sent twice. Bill numbers are given when the bill reaches the server; the bill is dated the shift's date.

#### Points for the CA panel
- Walk-in sales are B2C; invoices under ₹200 still get a full tax invoice here. Should small cash sales use a consolidated daily invoice (Rule 46 proviso) instead?
- Cash short and excess goes to an indirect expense ledger. Should a cashier-wise recovery ledger be offered instead?

#### Not yet
- Receipt printer layout (80 mm) and cash drawer kick; weighing-scale barcodes with price inside.
- Returns at the counter (use a sales return / credit note for now).
- Desktop app with local database for long outages (EDN-03).

<a id="f-pos-02"></a>

### 4.2.2 POS-02 Barcode scan billing — In progress (75%)

_Scan items into the bill._ Phase 2.

**Where:** Sales › POS › `POS1` Counter Billing · Sales › POS › `POS2` Shifts and Day-end

**Still to prove:** tests.

Built together with POS-01: see [POS-01.md](POS-01.md) for the rules (barcode scan, cash drawer and day-end, offline bills).

#### Points for the CA panel
- See POS-01.

#### Not yet
- See POS-01.

<a id="f-pos-03"></a>

### 4.2.3 POS-03 Cash drawer and day-end closing — In progress (75%)

_Cash in hand, shift and day-end report._ Phase 2.

**Where:** Sales › POS › `POS1` Counter Billing · Sales › POS › `POS2` Shifts and Day-end

**Still to prove:** tests.

Built together with POS-01: see [POS-01.md](POS-01.md) for the rules (barcode scan, cash drawer and day-end, offline bills).

#### Points for the CA panel
- See POS-01.

#### Not yet
- See POS-01.

<a id="f-pos-04"></a>

### 4.2.4 POS-04 Offline POS — In progress (75%)

_Keep billing when internet is down._ Phase 2.

**Where:** Sales › POS › `POS1` Counter Billing · Sales › POS › `POS2` Shifts and Day-end

**Still to prove:** tests.

Built together with POS-01: see [POS-01.md](POS-01.md) for the rules (barcode scan, cash drawer and day-end, offline bills).

#### Points for the CA panel
- See POS-01.

#### Not yet
- See POS-01.

<a id="f-4-3"></a>

## 4.3 CRM — 0 of 7 built

<a id="f-crm-01"></a>

### 4.3.1 CRM-01 Leads and follow-ups — In progress (75%)

_Track enquiries and reminders._ Phase 2.

**Where:** Sales › CRM › `LE01` Leads

**Still to prove:** tests.

- New screen **Leads (LE01)** under Sales, CRM.
- A lead records:
  - who: contact, firm, phone, email and city;
  - where it came from: source (walk-in, referral, website, IndiaMART ...);
  - what they need and the expected value;
  - the salesman and the next follow-up date.
- Every call, visit, meeting, WhatsApp message, email or note is kept on the lead with the date and who made it, and can set the next follow-up date.
- The first call or visit moves a new lead to Contacted.
- A second open lead with the same phone number is refused.
- **Alerts** (the bell): follow-ups missed (warning) and due today (information), linking to LE01.
- A lead can be made a **customer** (a ledger under Sundry Debtors, bill-wise, with phone, email, city and salesman) or linked to an existing one.

#### Points for the CA panel
- Should leads be private to the salesman who owns them?

#### Not yet
- Reading enquiries from IndiaMART, JustDial or the website automatically; WhatsApp reminders (paid services, need approval).

<a id="f-crm-02"></a>

### 4.3.2 CRM-02 Sales pipeline — In progress (75%)

_Stages from lead to won or lost._ Phase 2.

**Where:** Sales › CRM › `PP01` Sales Pipeline

**Still to prove:** tests.

- New screen **Sales Pipeline (PP01)** under Sales, CRM.
- **Stages:** New, Contacted, Qualified, Quoted, Won and Lost. Every stage change is kept on the lead's history.
- **Lost** needs a reason. Won and lost leads close, which clears the follow-up; a closed lead can be reopened.
- For leads made in the period, PP01 shows:
  - leads and expected value per stage;
  - **open pipeline value**: leads not yet won or lost;
  - **win rate**: won ÷ (won + lost);
  - follow-ups missed and due today;
  - leads and wins by source;
  - reasons deals were lost.

#### Not yet
- A drag-and-drop board.
- Weighted pipeline (value × chance by stage).
- Targets per salesman.

<a id="f-crm-03"></a>

### 4.3.3 CRM-03 Quote-to-order conversion — In progress (75%)

_Turn a won quote into an order and invoice._ Phase 2.

**Where:** Sales › CRM › `LE01` Leads

**Still to prove:** tests.

- From a lead that is a customer, **Make Quotation** creates a normal quotation (QT01) with the lines given. The normal quotation checks apply.
- The lead moves to **Quoted**, and its value becomes the quotation's taxable value.
- The quotation is turned into a sales order (SO01) or invoice the usual way, by picking its lines.
- When any sales order, challan or invoice is made from the quotation's lines (and not cancelled), the lead is marked **Won** on that document's date, with a note in its history. The check runs whenever leads or the pipeline are opened.

#### Not yet
- Revised quotations (versions) on one lead.
- Partial wins (only some lines ordered) are counted as won.

<a id="f-crm-04"></a>

### 4.3.4 CRM-04 Customer 360 — In progress (50%)

_Each customer on one page: 12-month sales, top items, dues and overdue, open quotes and orders, people, tasks, leads and history; health (active, slowing, dormant)._ Phase 4.

**Where:** Sales › CRM › `ACC1` Customer 360 · Sales › CRM › `TSK1` Tasks and Calendar · Sales › CRM › `CPN1` Campaigns · Sales › CRM › `FC01` Forecast and Targets

**Still to prove:** screen, tests.

#### What it does
- The list shows every customer (a ledger under Sundry Debtors, or marked customer or both) with:
  - the salesman;
  - sales this financial year (invoices before GST, less credit notes, posted only);
  - the last invoice date and the days since;
  - the balance (opening balance plus posted entries);
  - open tasks.
- Health comes from the days since the last invoice: active (60 days or fewer), slowing (61 to 120), dormant (over 120), or no invoice yet. The list can be filtered by health and searched by name or GSTIN.
- One page per customer shows:
  - sales by month for the last 12 months, and top items;
  - what they owe, and how much is overdue (from the bill's due date, else the credit days);
  - open quotations and sales orders, and their leads;
  - the people to talk to (designation, phone, e-mail, birthday; one main contact);
  - open tasks;
  - one history that merges account notes with the activities of their leads.
- Birthdays of contacts in the next 14 days are available for greetings.

#### Not covered yet
- Customer segments (RFM), and a credit-risk score.

<a id="f-crm-05"></a>

### 4.3.5 CRM-05 Tasks and calendar — In progress (50%)

_Calls, visits, meetings and to-dos per person on leads or customers; done with an outcome into history and the next task; week calendar._ Phase 4.

**Where:** Sales › CRM › `ACC1` Customer 360 · Sales › CRM › `TSK1` Tasks and Calendar · Sales › CRM › `CPN1` Campaigns · Sales › CRM › `FC01` Forecast and Targets

**Still to prove:** screen, tests.

#### What it does
- A task is one of: call, visit, meeting, WhatsApp, e-mail or to-do. It has a date, an optional time and a priority. It can be about a lead or a customer, and it can be given to any person of the company (by default, the one who makes it).
- A task on a lead brings the lead's next follow-up forward to the task date.
- The screen lists my tasks (or everyone's) as overdue, today and coming up, with a click-to-call number. It also has a week calendar.
- Mark Done needs what happened. The outcome goes into the lead's activities, or the customer's history. A call or visit moves a new lead to Contacted.
- The next task can be planned in the same step. For a lead, its date becomes the next follow-up. Dropping a task keeps it, marked cancelled.

#### Not covered yet
- Reminders by push or e-mail before a task is due; syncing with Google or Outlook calendars.

<a id="f-crm-06"></a>

### 4.3.6 CRM-06 Campaigns and lead capture — In progress (50%)

_Campaigns with budget and cost; public enquiry form per campaign; pasted lead lists; duplicate phones noted on the open lead; ROI._ Phase 4.

**Where:** Sales › CRM › `ACC1` Customer 360 · Sales › CRM › `TSK1` Tasks and Calendar · Sales › CRM › `CPN1` Campaigns · Sales › CRM › `FC01` Forecast and Targets

**Still to prove:** screen, tests.

#### What it does
- A campaign has a code, name, channel (exhibition, WhatsApp, SMS, e-mail, website, marketplace, ads, referral, other), dates, budget and actual cost.
- Each active campaign can have an enquiry form link (no sign-in). It asks for name, mobile, firm, city, e-mail and what is needed. Each entry becomes a lead with the campaign as its source and a follow-up today. A new link stops the old one. Closing the campaign closes the form. Up to 60 enquiries an hour are taken.
- A list can be pasted, for example exhibition visitors copied from Excel: up to 2,000 lines. Rows without a 10-digit mobile are reported and skipped.
- If a mobile number (last 10 digits) is already an open lead, a note "Enquired again through <campaign>" is added to that lead instead of making a second one.
- For each campaign the screen shows: leads, qualified or better, won, won value, open value, cost per lead, cost per win, conversion %, and ROI % ((won value − cost) ÷ cost).

#### Not covered yet
- Sending the WhatsApp or e-mail blast itself; UTM tracking of website forms.

<a id="f-crm-07"></a>

### 4.3.7 CRM-07 Forecast, targets and win/loss — In progress (50%)

_Expected close and chance on leads; weighted forecast by month and salesman; monthly salesman targets against invoiced sales; win/loss by salesman._ Phase 4.

**Where:** Sales › CRM › `ACC1` Customer 360 · Sales › CRM › `TSK1` Tasks and Calendar · Sales › CRM › `CPN1` Campaigns · Sales › CRM › `FC01` Forecast and Targets

**Still to prove:** screen, tests.

#### What it does
- An open lead can have an expected close date and a chance (0 to 100%). With no chance given, the stage decides it: new 10%, contacted 20%, qualified 40%, quoted 60%.
- The forecast covers the next 6 months from the chosen month. For each month it shows:
  - leads expected to close;
  - best case (full value);
  - weighted (value × chance);
  - commit (leads at 70% or more);
  - won (leads closed won in that month).
- The forecast is also split by salesman. Leads with no close date, or whose date has passed, are listed so they can be dated.
- Salesman targets are set per month. They are measured on invoiced sales before GST, less credit notes. The salesman is the invoice's, else the customer's. The screen also shows leads won that month and leads due to close.
- Win/loss for the financial year, by salesman: won, lost, win rate, value won, average days from lead to win, and the most common lost reason.

#### Not covered yet
- Item-wise targets and commission on targets (commission stays in Salesmen and Beats).

<a id="f-4-4"></a>

## 4.4 Projects and services — 0 of 4 built

<a id="f-prj-01"></a>

### 4.4.1 PRJ-01 Projects and tasks — In progress (75%)

_Projects with tasks and owners._ Phase 2.

**Where:** Sales › Projects › `PJ01` Projects

**Still to prove:** tests.

- New screen **Projects (PJ01)** under Sales, Projects.
- A project has a customer, a billing method (by the hour, by milestone, monthly retainer, or not billed), the service item billed (its SAC and GST rate), the rate or retainer, budget hours, start and end dates, and a status (open, on hold, closed).
- Each project gets a **job cost centre** "Project: <name>" in a "Projects" cost category (ACC-19), so its invoices and any costs booked to it count in its profit. Closing the project closes the job.
- **Tasks** have an owner, a due date, estimated hours and a status (to do, doing, done); overdue tasks show in red. A task can be a **milestone** with an amount billed when it is done.

#### Not yet
- Task dependencies and a Gantt chart.
- Task reminders to owners.

<a id="f-prj-02"></a>

### 4.4.2 PRJ-02 Timesheets — In progress (75%)

_Log hours by project and task._ Phase 2.

**Where:** Sales › Projects › `TS01` Timesheets

**Still to prove:** tests.

- New screen **Timesheets (TS01)** under Sales, Projects: log hours by date, project and task, with a note and whether it is billable. It shows the week, and owners can see everyone's time.
- Rules:
  - 0.25 to 24 hours an entry, and not more than 24 hours a day for a person.
  - No future dates, and no time on closed projects.
  - Only the person, or the owner, can change or remove an entry.
  - Billed time cannot be changed unless its invoice is cancelled.
- **Staff Rates** (PJ01 tab): each person's cost of an hour. It is copied onto each entry when logged, so later rate changes do not alter past costs.

#### Not yet
- Approval of timesheets by a manager.
- A start/stop timer.
- Linking to payroll attendance.

<a id="f-prj-03"></a>

### 4.4.3 PRJ-03 Milestone and retainer billing — In progress (75%)

_Bill by milestone, hours or monthly retainer._ Phase 2.

**Where:** Sales › Projects › `PJ01` Projects

**Still to prove:** tests.

**Bill Now** on a project shows what is due up to today, then raises a normal sales invoice. The invoice carries the project's cost centre, and the normal invoice checks and GST apply. What is due depends on the billing method:

- **By the hour:** billable hours not yet billed, one line per task (hours × rate).
- **By milestone:** milestones marked done and not yet billed.
- **Monthly retainer:** each month from the start date (to the end date, if set) not yet billed.

Billed hours, milestones and months are marked against the invoice. If the invoice is cancelled, they can be billed again. A billed milestone cannot change amount or go back from Done.

#### Not yet
- Advance billing with adjustment against later bills.
- Billing several projects of one customer on one invoice.
- Billing different rates per person.

<a id="f-prj-04"></a>

### 4.4.4 PRJ-04 Project profitability — In progress (75%)

_Income vs cost by project._ Phase 2.

**Where:** Sales › Projects › `PJ01` Projects

**Still to prove:** tests.

For each project, PJ01 shows:
- **Hours** (and % of budget hours).
- **Billed**: income booked to the project's cost centre.
- **Not billed yet**: billable hours × rate, plus milestones done but not billed.
- **Cost**:
  - time: hours × each person's hourly cost on the day;
  - booked: expenses and work in progress booked to the project's cost centre.
- **Profit** = billed − cost, and margin % of billing.

The cost of time is a management figure, not an entry in the books. Salaries are already in the books as expenses, so the cost of time is not added again in the accounts.

#### Points for the CA panel
- Should unbilled time be shown as work in progress (Ind AS 2 / AS 7) at year end? Not yet.

<a id="f-4-5"></a>

## 4.5 Exports and imports — 0 of 4 built

<a id="f-exm-01"></a>

### 4.5.1 EXM-01 Export documents and LUT — In progress (75%)

_Shipping bill details, LUT, export packing list and certificate of origin._ Phase 4.

**Where:** Sales › Exports › `SB01` Shipping Bills and LUT · Sales › Exports › `ICN1` Export Incentives · Sales › Exports › `BRC1` Foreign Payments · Sales › Exports › `ADV1` Advance and EPCG Licences

**Still to prove:** tests.

#### What it does
- Letter of Undertaking: one per financial year (ARN, filed on, valid 1 April to 31 March unless changed). Re-filing the same year replaces it. A note shows when the current year has none.
- Every posted export invoice (sales to an overseas or SEZ party) is listed with its currency value.
- Shipping bill: number, date (not before the invoice), 6-character port code (INNSA1), let export order date (not before the SB), FOB in foreign currency (defaults to the invoice value) and the customs exchange rate; FOB in rupees is worked out. One shipping bill per invoice and one number per port.
- Proceeds must be realised by the shipping bill date + 9 months (FEMA). The list shows what is still to come and whether it is open, due within 30 days, overdue or realised.
- Packing list (marks, description, qty, net and gross kg, size) and a certificate of origin note; the packing list prints on A4.
- Shipping bills can be tied to an Advance or EPCG licence (EXM-04).

#### Points for the CA panel
- Shipping bill data is typed in; there is no ICEGATE download yet.
- Export invoices in rupees with no currency show FOB in INR.

<a id="f-exm-02"></a>

### 4.5.2 EXM-02 Export incentives — In progress (75%)

_RoDTEP and duty drawback claimed, received and used._ Phase 4.

**Where:** Sales › Exports › `SB01` Shipping Bills and LUT · Sales › Exports › `ICN1` Export Incentives · Sales › Exports › `BRC1` Foreign Payments · Sales › Exports › `ADV1` Advance and EPCG Licences

**Still to prove:** tests.

#### What it does
- On the shipping bill choose RoDTEP, drawback, both or none, with the rate as % of FOB (RoDTEP up to 10%, drawback up to 30%). Amount = FOB in rupees x rate.
- Book Incentive: journal on the LEO date (or the SB date): Dr RoDTEP Receivable and/or Duty Drawback Receivable (current assets), Cr Export Incentives (other income). Booked once; FOB and rates cannot change after.
- Drawback received: receipt Dr bank / Cr Duty Drawback Receivable.
- RoDTEP scrip used for customs duty: journal Dr Customs Duty Payable / Cr RoDTEP Receivable.
- More than is still due is refused. Totals: earned, used/received, not yet booked.

#### Points for the CA panel
- Incentive is recognised when the LEO is given (reasonable certainty); confirm timing for your policy.
- RoDTEP scrips sold to others (at a discount) are not handled yet: book the sale and loss by journal.

<a id="f-exm-03"></a>

### 4.5.3 EXM-03 Foreign payment tracking — In progress (75%)

_Export proceeds (EDPMS) and import payments (IDPMS) tracked to closure within RBI time limits._ Phase 4.

**Where:** Sales › Exports › `SB01` Shipping Bills and LUT · Sales › Exports › `ICN1` Export Incentives · Sales › Exports › `BRC1` Foreign Payments · Sales › Exports › `ADV1` Advance and EPCG Licences

**Still to prove:** tests.

#### What it does
- Export side: each shipping bill shows the amount due (the larger of invoice and FOB in foreign currency), received, still to come, realise-by date and EDPMS status.
- Enter Receipt: date, foreign currency amount, rupees credited, IRM number (required) and e-BRC number. More than is still to come is refused. When the full value is in, EDPMS closes.
- Extension: the date the AD bank extended realisation to (EDPMS status extension).
- Import side: each posted bill of entry with the supplier invoice value in foreign currency, pay-by date (BOE date + 6 months unless given) and payments with SWIFT reference. Overpaying is refused; IDPMS closes when fully paid.
- The bank receipt or payment itself is entered in Receipts or Payments as usual; this screen tracks it for the bank's reporting.

#### Points for the CA panel
- Exchange difference on realisation is booked through the normal receipt entry, not here.
- Write-off of unrealised proceeds needs the AD bank's approval: only the status is kept.

<a id="f-exm-04"></a>

### 4.5.4 EXM-04 Advance Authorisation and EPCG — In progress (75%)

_Licence import entitlements and export obligations tracked to redemption._ Phase 4.

**Where:** Sales › Exports › `SB01` Shipping Bills and LUT · Sales › Exports › `ICN1` Export Incentives · Sales › Exports › `BRC1` Foreign Payments · Sales › Exports › `ADV1` Advance and EPCG Licences

**Still to prove:** tests.

#### What it does
- Licence: kind, number (unique), issue date, duty saved, export obligation, import period and obligation date.
- EPCG: obligation defaults to 6 x duty saved within 6 years, imports within 24 months. Advance Authorisation: obligation as on the licence, exports within 18 months, imports within 12 months.
- Duty-free imports are listed against the licence (date, BOE, item, value, duty saved); for Advance, duty saved adds up from them. Imports after the import period are refused.
- Exports count when a shipping bill is linked to the licence: FOB in rupees fills the obligation; % met, shortfall and days left are shown (due soon within 90 days, overdue after the date).
- Redeem is allowed only when the obligation is met; a licence can be marked lapsed.

#### Points for the CA panel
- EPCG average export obligation (over and above past average) is not tracked.
- Duty plus interest payable on a shortfall is not worked out.

<a id="f-4-6"></a>

## 4.6 Dealer management — 0 of 8 built

<a id="f-dms-01"></a>

### 4.6.1 DMS-01 Dealer ordering — In progress (75%)

_Dealers place orders from a portal or phone with their prices, schemes and credit._ Phase 4.

**Where:** Sales › Dealers › `DLR1` Dealers · Sales › Dealers › `DLO1` Dealer Orders · Sales › Dealers › `SEC1` Secondary Sales · Sales › Dealers › `SCL1` Scheme Claims · Sales › Dealers › `FV01` Field Visits

**Still to prove:** tests.

#### What it does
- A dealer is a customer ledger (Sundry Debtors) set up as distributor, dealer or retailer, optionally under a distributor, with territory, salesman and a minimum order value. Credit limit and credit days stay on the ledger.
- The dealer gets a private link (180 days by default, can be withdrawn; only a hash of it is stored). On it they see their balance, credit left and overdue amount, order items at their own price list rates, see recent orders, report sales and claim schemes. No sign-in.
- Orders also come from salesmen on visits and from the office. Each order is priced from the dealer's price list (then default list, then item rate) and checked: over credit limit (balance + earlier orders waiting + this order), overdue bills, dealer on hold. The minimum order is enforced.
- Approving makes a sales order. An order that fails the check can only be approved by the owner with Allow; the reason is kept on the order. Reject and cancel need a reason. At most 10 link orders an hour per dealer.

#### Not covered yet
- Sending a dealer's order on to their distributor (orders are with us); dealer-wise schemes applied as free goods on the order are shown from the existing Schemes (SC01) only.

<a id="f-dms-02"></a>

### 4.6.2 DMS-02 Secondary sales and dealer stock — In progress (75%)

_Dealer sales to retailers and stock at dealers._ Phase 4.

**Where:** Sales › Dealers › `DLR1` Dealers · Sales › Dealers › `DLO1` Dealer Orders · Sales › Dealers › `SEC1` Secondary Sales · Sales › Dealers › `SCL1` Scheme Claims · Sales › Dealers › `FV01` Field Visits

**Still to prove:** tests.

#### What it does
- Secondary sales (dealer to retailer or customer) are reported by the dealer on their link or entered in the office: date, sold to, items, quantity and value. Future dates are refused.
- Dealer stock count can be entered by date. Stock at the dealer = last count + what we billed them since (sales less credit notes, in base units) - what they reported sold since. Days of cover = stock / average daily sales of the last 30 days; more than 60 days is shown as slow.
- SEC1 lists for any period, per distributor and dealer: primary (our billing, before GST), secondary, sell-through %, last sale date, stock in hand and slow items.

#### Not covered yet
- Retailer-level stock; sales imported from a distributor's own billing software.

<a id="f-dms-03"></a>

### 4.6.3 DMS-03 Scheme claims and settlement — In progress (75%)

_Dealer scheme, discount and incentive claims checked and settled by credit note._ Phase 4.

**Where:** Sales › Dealers › `DLR1` Dealers · Sales › Dealers › `DLO1` Dealer Orders · Sales › Dealers › `SEC1` Secondary Sales · Sales › Dealers › `SCL1` Scheme Claims · Sales › Dealers › `FV01` Field Visits

**Still to prove:** tests.

#### What it does
- A target scheme has a code, period, basis (value billed, or quantity of chosen items), who it is for (distributors, dealers, retailers) and slabs. The slab reached pays on the whole achievement: value x % or quantity x rate a unit. Slabs above 25% are refused.
- Achievement is our billing to the dealer in the period (GST-exclusive, less returns, posted entries only). Progress and the gap to the next slab show on SCL1 and on the dealer's link.
- A claim can be made only after the scheme ends, once per dealer and scheme, from the link or in the office (DC/0001). Approve (up to what the slab gives; more needs a note) or reject with a reason.
- Settle posts a journal (financial credit note, no GST adjustment): Dr Dealer Scheme Discounts (indirect expense) / Cr the dealer's ledger, so it reduces what the dealer owes.

#### Not covered yet
- GST credit note with tax reversal (only when the discount is agreed before supply and linked to invoices, section 15(3)); TDS on incentives paid as commission.

<a id="f-dms-04"></a>

### 4.6.4 DMS-04 Field force visits — In progress (75%)

_Sales staff check-in at dealers, orders taken, collections and beat compliance._ Phase 4.

**Where:** Sales › Dealers › `DLR1` Dealers · Sales › Dealers › `DLO1` Dealer Orders · Sales › Dealers › `SEC1` Secondary Sales · Sales › Dealers › `SCL1` Scheme Claims · Sales › Dealers › `FV01` Field Visits

**Still to prove:** tests.

#### What it does
- A salesman checks in at a dealer (location taken from the phone when allowed); only one open visit per salesman. Check-out records the outcome: order taken (the order goes to Dealer Orders with its credit check), payment collected (amount needed), no order (reason needed), shop closed or complaint. Times are India time.
- The beat plan for a day lists the dealers on each salesman's beats that run that weekday (from Salesmen and Beats, SM01), with visited / not visited, plus visits outside the beat.
- The 7-day summary per salesman: planned calls, planned calls visited, compliance %, visits, productive % (order or collection), order value and collections.

#### Not covered yet
- Collections booked as receipts directly from a visit; geo-fence check of check-in location against the dealer's address.

<a id="f-dms-05"></a>

### 4.6.5 DMS-05 Dealer onboarding and KYC — In progress (50%)

_Dealers apply through one shared link with GSTIN, PAN, bank and documents; KYC checks (GSTIN check character, PAN in GSTIN, state, duplicates, documents); approval makes the ledger and the dealer._ Phase 4.

**Where:** Sales › Dealers › `DAP1` Dealer Applications · Sales › Dealers › `TGT1` Territories and Targets · Sales › Dealers › `DRT1` Dealer Returns · Sales › Dealers › `DPN1` Dealer Payments

**Still to prove:** screen, tests.

#### What it does
- The company makes one application link (valid 90 days; a new link stops the old one, and it can be withdrawn). It is shared on WhatsApp, the website or by field staff. No sign-in is needed to apply.
- The applicant gives the firm, contact person, a 10-digit mobile, e-mail, GSTIN (if registered), PAN, address, city, PIN, tier (distributor, dealer or retailer), area, expected monthly purchase, shop details and bank account. They can attach the GST certificate, PAN card, cancelled cheque and shop photo (PDF or photo, up to 2 MB each). Up to 20 applications an hour are taken per company, and only one open application per mobile.
- KYC checks shown to the office:
  - the GSTIN check character;
  - the PAN inside the GSTIN;
  - the state code against the GSTIN;
  - the mobile number and IFSC format;
  - whether the GSTIN is already a customer's ledger;
  - another open application with the same GSTIN or mobile;
  - the documents that are missing (no GST certificate is asked of an unregistered dealer).
- Approve: the office sets the tier, territory, credit limit and days, salesman, distributor (for a dealer who buys through one) and minimum order. Numera makes the customer ledger under Sundry Debtors, with the GSTIN, PAN, contact and bank. It then makes the dealer and places it in the territory. Failed checks block approval unless the office ticks "approve despite the checks" and writes why; the reason is kept. Missing documents do not block.
- Reject needs a reason. Every step is in the edit log.

#### Not covered yet
- A GSTIN status check on the GST portal (needs a GSP, not approved); e-mail or SMS to the applicant on the decision; KYC renewal dates.

<a id="f-dms-06"></a>

### 4.6.6 DMS-06 Territories and targets — In progress (50%)

_Zones, regions and areas with managers; dealers placed in areas; monthly primary and secondary targets rolled up the territory tree; copy last month._ Phase 4.

**Where:** Sales › Dealers › `DAP1` Dealer Applications · Sales › Dealers › `TGT1` Territories and Targets · Sales › Dealers › `DRT1` Dealer Returns · Sales › Dealers › `DPN1` Dealer Payments

**Still to prove:** screen, tests.

#### What it does
- Territories have three levels: zone, region and area. A region sits under a zone, and an area sits under a region or a zone. Nothing can sit under itself. Each territory can have a manager (a salesman).
- A territory with dealers, or with territories under it, cannot be removed.
- Each dealer is placed in one territory, and the dealer's territory name follows it.
- Monthly targets can be set per dealer and per territory, for two things:
  - primary: our invoices to the dealer, before GST, less sales returns;
  - secondary: the sales the dealer reports.
- Achievement for the month comes from the books (posted, not optional) and the dealer's reported sales.
- Each territory shows the totals of the dealers in it and in every territory below it. If a territory has no target of its own, it shows the sum of its dealers' targets.
- "Copy Last Month" copies all targets into an empty month, optionally with a growth %.

#### Not covered yet
- Item-wise or category-wise targets, quarterly incentive slabs for salesmen on territory achievement, and a map view.

<a id="f-dms-07"></a>

### 4.6.7 DMS-07 Dealer returns — In progress (50%)

_Dealers ask to return damaged, expired or excess goods on their link; approved returns become sales returns against the dealer's own invoices, newest first, within the credit-note time limit._ Phase 4.

**Where:** Sales › Dealers › `DAP1` Dealer Applications · Sales › Dealers › `TGT1` Territories and Targets · Sales › Dealers › `DRT1` Dealer Returns · Sales › Dealers › `DPN1` Dealer Payments

**Still to prove:** screen, tests.

#### What it does
- The dealer asks on their link, or the office notes it: items, quantity and reason (damaged, expired, excess, wrong item, quality). Up to 10 an hour come from a link.
- The office approves or rejects it; a rejection needs a reason, which the dealer sees.
- Make Credit Notes: Numera looks at the dealer's posted sales invoices for those items, newest first. It uses only invoice lines that still have quantity not returned. It skips invoices past the last date for a GST credit note (30 November after the end of the invoice's financial year, section 34 CGST Act). It then makes one sales return (credit note) per invoice through the normal Sales Return, at the original rate, discount and GST, with stock coming back.
- If more is asked back than was billed and is still open, nothing is made, and the office is told which items are short. The credit notes made are listed on the return and shown to the dealer.

#### Not covered yet
- Quality inspection on receipt before credit; a scrap or destroy option without stock coming back; claims for transit damage from the transporter.

<a id="f-dms-08"></a>

### 4.6.8 DMS-08 Dealer account and payments — In progress (50%)

_Statement and open bills on the dealer's link; dealers report payments with UTR; office books them as receipts against the oldest bills._ Phase 4.

**Where:** Sales › Dealers › `DAP1` Dealer Applications · Sales › Dealers › `TGT1` Territories and Targets · Sales › Dealers › `DRT1` Dealer Returns · Sales › Dealers › `DPN1` Dealer Payments

**Still to prove:** screen, tests.

#### What it does
- The dealer's link now shows the following:
  - open bills, with due dates (from the bill or the credit days) and days late;
  - the statement for the last 90 days: opening balance, each entry, running balance and closing balance, from posted entries only;
  - their payment notes;
  - their return requests.
- "Tell us you have paid": the dealer gives the amount, the mode (NEFT, RTGS, IMPS, UPI, cheque or cash) and the UTR or cheque number, which is required except for cash. The same UTR cannot be reported twice for a dealer. The office or field staff can also note a payment.
- Book Receipt: the office checks the money in the bank, chooses the bank (or cash) ledger and the date, and books it. Numera makes a receipt voucher that is set against the dealer's oldest open bills first. Anything left over goes on account.
- Reject needs a reason, for example "not in the bank statement". The dealer sees the status.

#### Not covered yet
- Matching payment notes automatically to imported bank statement lines; payment gateway links on the dealer page.

<a id="f-4-7"></a>

## 4.7 Service and warranty — 0 of 4 built

<a id="f-svc-01"></a>

### 4.7.1 SVC-01 AMC and service contracts — In progress (75%)

_Annual maintenance contracts with visits, billing and renewal._ Phase 4.

**Where:** Sales › Service › `AMC1` AMC Contracts · Sales › Service › `WAR1` Warranty · Sales › Service › `TKT1` Service Tickets · Sales › Service › `CPA1` Complaints and CAPA

**Still to prove:** tests.

#### What it does
- Contract AMC/0001 onwards: customer, kind (comprehensive, non-comprehensive, labour only), equipment covered (item, serial, location; empty = all the customer's equipment), period, value before GST, billing (upfront, quarterly, monthly), service item used on the bills, preventive visits a year, response time in hours.
- Billing: instalments split evenly (last takes the paise), billed in advance at the start of each period. Bill Due Periods makes one sales invoice (GST from the service item) for every unbilled period started by the date; a period is not billed twice; a cancelled invoice frees the period again.
- Visit plan: visits spread evenly over the period (middle of each slice); done = preventive visit tickets resolved or closed; behind plan when fewer done than planned to date.
- State: in force, ending soon (30 days), expired, starts later, renewed, cancelled. Renew makes a new contract from the day after the end (12 months by default, new value); the old one is marked renewed and still covers calls until its end. Cancel needs a reason.

<a id="f-svc-02"></a>

### 4.7.2 SVC-02 Warranty registration and claims — In progress (75%)

_Serial-wise warranty, claims and replacements._ Phase 4.

**Where:** Sales › Service › `AMC1` AMC Contracts · Sales › Service › `WAR1` Warranty · Sales › Service › `TKT1` Service Tickets · Sales › Service › `CPA1` Complaints and CAPA

**Still to prove:** tests.

#### What it does
- Register from Sales: every serial sold on a posted sales invoice whose item carries warranty months (Items master) is registered from the invoice date: ends on sale date + months - 1 day, customer and invoice kept. Running it again registers only new sales.
- Add by hand: item, serial, customer, date sold or installed, months (from the item by default), for sales before Numera. One warranty per item and serial.
- State: active, ending soon (30 days), expired, void (needs a reason).
- Claims: service tickets on the serial while under warranty are warranty calls (no charge); claims and parts cost show on each warranty and by product in service analysis.

<a id="f-svc-03"></a>

### 4.7.3 SVC-03 Service tickets and engineer visits — In progress (75%)

_Complaints logged, assigned to engineers, spares used, closed with customer sign-off._ Phase 4.

**Where:** Sales › Service › `AMC1` AMC Contracts · Sales › Service › `WAR1` Warranty · Sales › Service › `TKT1` Service Tickets · Sales › Service › `CPA1` Complaints and CAPA

**Still to prove:** tests.

#### What it does
- Ticket ST/0001 onwards: customer, contact, site, equipment and serial, kind (breakdown, installation, preventive visit, warranty claim), problem, priority, engineer.
- Cover worked out on the date: warranty on the serial, else a contract of the customer in force covering the item or serial (AMC), else chargeable. A preventive visit needs a contract; a warranty claim needs a serial under warranty.
- Response due: logged time + the contract's response hours, else by priority (critical 4, high 8, normal 24, low 72 hours). Late when resolved (or still open) after the due time. Times are Indian time.
- Spares: on warranty or AMC calls, issued from stock by stock journal (consumption at cost), cost kept on the ticket. On chargeable calls, added to the bill at the item's sale rate (or rate given) and moved out of stock by the invoice.
- Resolve: engineer, fault found (breakdowns), action taken, visit and resolve times (not before logging). Close: customer sign-off name needed, rating 1 to 5, feedback; a chargeable call is billed in the same step (spares + visit charge on a service item). Cancel needs a reason and no spares issued.
- Analysis (90 days): by engineer (calls, resolved, average hours, within response time %, rating); by product (calls, warranty calls and cost, AMC spares cost); repeat calls on the same serial.

<a id="f-svc-04"></a>

### 4.7.4 SVC-04 Complaints and CAPA — In progress (75%)

_Customer complaints with root cause and corrective and preventive action, linked to quality._ Phase 4.

**Where:** Sales › Service › `AMC1` AMC Contracts · Sales › Service › `WAR1` Warranty · Sales › Service › `TKT1` Service Tickets · Sales › Service › `CPA1` Complaints and CAPA

**Still to prove:** tests.

#### What it does
- Complaint CC/0001 onwards: customer, date received, item, batch or serial, service ticket if any, category (quality, delivery, billing, service, other), severity (minor, major, critical), description, containment, owner, target date (7 days for critical, else 30 by default).
- Investigation: containment, up to five whys, root cause, corrective action, preventive action, owner, target. Status moves to investigating, then action taken, as these are filled.
- Close: only with root cause, corrective and preventive action recorded, and a statement whether the action was checked and found effective (a note is needed if not). Days open are counted; past target shows overdue.

<a id="f-4-8"></a>

## 4.8 Subscriptions — 0 of 10 built

Module notes: `docs/subscriptions.md`.

<a id="f-sub-01"></a>

### 4.8.1 SUB-01 Plans, add-ons and coupons — In progress (75%)

_Subscription price book: plans and add-ons billed monthly to every 3 years, flat, per-unit, tiered or volume pricing, setup fee, free trial, service item with SAC and GST; coupons (% or amount, number of bills, validity, uses)._ Phase 4.

**Where:** Sales › Subscriptions › `SUB1` Subscriptions · Sales › Subscriptions › `SBR1` Billing Run · Sales › Subscriptions › `SBI1` Subscription Invoices · Sales › Subscriptions › `SUS1` Usage · Sales › Subscriptions › `SRN1` Renewals · Sales › Subscriptions › `SCL2` Collections and Dunning · Sales › Subscriptions › `SMD1` Mandates · Sales › Subscriptions › `SRV1` Revenue Recognition

**Still to prove:** tests.

- A **plan** or **add-on** has a code, a name, a billing period (monthly, quarterly, half-yearly, yearly, 2 or 3 years) and a **service item**, which gives the SAC and GST rate on the invoice. Goods items are refused; an item without a GST rate is refused.
- **Pricing**: flat price per period; per unit (users, machines...); **tiered** (each band of units at its own price, e.g. first 10 at ₹100, next 40 at ₹80); **volume** (all units at the price of the band the quantity falls in). Only the last band can be open-ended; two bands cannot share an upper limit.
- **Setup fee**: charged once, on the first bill. **Trial days**: the subscription is free for those days and billing starts the day after.
- A plan in use cannot change its billing period. A plan no longer sold stays on running subscriptions.
- **Coupons**: % or amount off each bill, for a number of bills or all, till a date, up to a number of uses. Shown on the invoice as a discount % on the recurring lines, so GST is on the net value. Not on setup fees.

<a id="f-sub-02"></a>

### 4.8.2 SUB-02 Subscriptions and contracts — In progress (75%)

_Customer subscriptions with plans and quantities, agreed prices, term, auto-renew, notice, price rise at renewal, trial, pause and resume, cancel now, at period end or term end, withdraw cancellation, AMC contract link, history._ Phase 4.

**Where:** Sales › Subscriptions › `SUB1` Subscriptions · Sales › Subscriptions › `SBR1` Billing Run · Sales › Subscriptions › `SBI1` Subscription Invoices · Sales › Subscriptions › `SUS1` Usage · Sales › Subscriptions › `SRN1` Renewals · Sales › Subscriptions › `SCL2` Collections and Dunning · Sales › Subscriptions › `SMD1` Mandates · Sales › Subscriptions › `SRV1` Revenue Recognition

**Still to prove:** tests.

- A subscription is for one customer (a Sundry Debtors ledger) with one or more plans and add-ons of the same billing period, each with a quantity and an optional agreed price.
- **Billing**: in advance (on the first day of each period) or in arrears (the day after it ends); periods from the start date, or calendar periods (month, quarter Apr-Jun..., half-year Apr-Sep / Oct-Mar, year Apr-Mar) with the first part period charged by days.
- **Term**: a number of months (a whole number of periods), or till cancelled. At the end it renews on its own unless switched off; the agreed flat and per-unit prices rise by the **escalation %** at each renewal. **Notice days** show the last day to give notice.
- **Trial** from the plan (or none): status Trial until it ends; it can be converted early (billing from that day).
- **Pause** from a day after what is already billed; nothing is billed while paused. **Resume** restarts the periods from that day and extends the term by the days paused. The days before the pause must be billed first.
- **Cancel** now, at the end of the billed period, or at the end of the term, with a reason. If days after the end are already billed, the user must say whether to give a GST credit note for them (SUB-04). A future cancellation can be withdrawn.
- An AMC contract (Sales › Service) of the same customer can be linked.
- Every step is kept in the subscription's history (who, when, what).

<a id="f-sub-03"></a>

### 4.8.3 SUB-03 Recurring billing runs — In progress (75%)

_GST invoices for every period due: in advance or arrears, calendar (financial-year) or anniversary periods with part-period by days, setup fee, coupons, one invoice per customer, renewal with escalation, end of term, preview, hourly automatic run._ Phase 4.

**Where:** Sales › Subscriptions › `SUB1` Subscriptions · Sales › Subscriptions › `SBR1` Billing Run · Sales › Subscriptions › `SBI1` Subscription Invoices · Sales › Subscriptions › `SUS1` Usage · Sales › Subscriptions › `SRN1` Renewals · Sales › Subscriptions › `SCL2` Collections and Dunning · Sales › Subscriptions › `SMD1` Mandates · Sales › Subscriptions › `SRV1` Revenue Recognition

**Still to prove:** tests.

- **Preview** first: every invoice due up to a chosen date (at most a month ahead), with its lines, renewals and totals. Nothing is posted.
- **Raise Invoices** makes a GST sales invoice per customer and date (all its subscriptions together) or one per subscription period (setting). The invoice is a normal Numera sales invoice: its own number series, place of supply, e-invoice, approval rules and lock date apply. Line text: plan, units, period, "part period" when not a full one, subscription number. One customer PO goes on the invoice when it covers one subscription.
- A period's amount = price for the period × days of the period the line runs ÷ days in the full period. Setup fees go on the first bill; coupons as a discount %.
- A term that renews is extended before its next period is billed; the next bill uses the raised price. A term that does not renew stops billing at its end and the subscription shows Expired.
- A failure (for example a locked period) stops only that customer's subscriptions in the run; it is listed and tried again next run. Nothing is billed twice: each period is recorded against its invoice.
- **Automatic**: every hour, for companies with the setting on, as the chosen user or the person who made the subscription. Past runs are listed with who ran them.

<a id="f-sub-04"></a>

### 4.8.4 SUB-04 Plan changes with proration — In progress (75%)

_Upgrade, downgrade or quantity change now (part-period invoice for the extra, GST credit note against the invoice for the reduction) or from the next period or renewal; credit on cancellation._ Phase 4.

**Where:** Sales › Subscriptions › `SUB1` Subscriptions · Sales › Subscriptions › `SBR1` Billing Run · Sales › Subscriptions › `SBI1` Subscription Invoices · Sales › Subscriptions › `SUS1` Usage · Sales › Subscriptions › `SRN1` Renewals · Sales › Subscriptions › `SCL2` Collections and Dunning · Sales › Subscriptions › `SMD1` Mandates · Sales › Subscriptions › `SRV1` Revenue Recognition

**Still to prove:** tests.

- A change gives the new set of plans and quantities and when it takes effect: **today**, **from the next period**, or **from the renewal**.
- Today, when the current period is already billed: for each plan that costs more, a **part-period invoice** for the extra × days left ÷ days in the period; for each plan that costs less or is dropped, a **GST credit note** (Numera's sales return against that invoice, section 34) for that share of the days left, by quantity on the original invoice line. A change cannot be back-dated into a billed period.
- From the next period or renewal: nothing is charged or credited now; the new lines start that day.
- Cancelling with credit gives a credit note for all billed days after the end. Credits already given are taken into account, so a day is never credited twice.
- Not in this version: refund of money (the credit stays on the customer's account), credits for tiered plans worked out by bands (taken in proportion).

<a id="f-sub-05"></a>

### 4.8.5 SUB-05 Usage and meter billing — In progress (75%)

_Metered plans (per unit, bands, units included, minimum charge), counted or meter readings, CSV import, usage billed once per period._ Phase 4.

**Where:** Sales › Subscriptions › `SUB1` Subscriptions · Sales › Subscriptions › `SBR1` Billing Run · Sales › Subscriptions › `SBI1` Subscription Invoices · Sales › Subscriptions › `SUS1` Usage · Sales › Subscriptions › `SRN1` Renewals · Sales › Subscriptions › `SCL2` Collections and Dunning · Sales › Subscriptions › `SMD1` Mandates · Sales › Subscriptions › `SRV1` Revenue Recognition

**Still to prove:** tests.

- A plan can be **charged on usage** (metered): a price per unit, or bands (graduated or volume), with **units included** free each period and a **minimum charge** per period.
- A metered plan is either **counted** (each entry is units used) or **read from a meter** (each entry is a reading; units used = this reading less the last one). The first reading only sets the start. A reading below the last one is refused, and so is a reading before a later one.
- Usage can be entered one by one or imported from a CSV (subscription number, plan code, date, units or reading). Rows with errors are listed and the rest are saved.
- Billing in advance charges the **previous** period's usage with the next invoice; billing in arrears charges the same period. A period's usage is billed once: entries in a billed period are refused, and billed usage cannot be removed.
- The invoice line shows the units and the period. GST follows the plan's service item.

<a id="f-sub-06"></a>

### 4.8.6 SUB-06 Renewal worklist, reminders and quotes — In progress (75%)

_Renewals due in 90 days with value and stage, renewal quotation for the next term, reminders by e-mail/WhatsApp, automatic reminders._ Phase 4.

**Where:** Sales › Subscriptions › `SUB1` Subscriptions · Sales › Subscriptions › `SBR1` Billing Run · Sales › Subscriptions › `SBI1` Subscription Invoices · Sales › Subscriptions › `SUS1` Usage · Sales › Subscriptions › `SRN1` Renewals · Sales › Subscriptions › `SCL2` Collections and Dunning · Sales › Subscriptions › `SMD1` Mandates · Sales › Subscriptions › `SRV1` Revenue Recognition

**Still to prove:** tests.

- The renewal worklist shows every subscription with a term ending in the next 90 days (or already ended and not renewed), its value for a year at today's prices, the stage (due, reminded, quoted, renewing, ending) and a note.
- **Renewal quote**: makes a Numera quotation for the next term at the agreed prices (metered plans are left out). The quote is linked to the subscription.
- **Remind**: by e-mail (through the company mail server), WhatsApp (a ready link) or just logged. Each reminder is kept in the log.
- Settings: how many days before the end reminders start, and whether Numera sends them by e-mail on its own (checked every 6 hours, once per subscription per term).

<a id="f-sub-07"></a>

### 4.8.7 SUB-07 Mandates, collections and dunning — In progress (75%)

_UPI Autopay / e-NACH / card / PDC mandate register, collections list and receipts, dunning steps (reminder, pause)._ Phase 4.

**Where:** Sales › Subscriptions › `SUB1` Subscriptions · Sales › Subscriptions › `SBR1` Billing Run · Sales › Subscriptions › `SBI1` Subscription Invoices · Sales › Subscriptions › `SUS1` Usage · Sales › Subscriptions › `SRN1` Renewals · Sales › Subscriptions › `SCL2` Collections and Dunning · Sales › Subscriptions › `SMD1` Mandates · Sales › Subscriptions › `SRV1` Revenue Recognition

**Still to prove:** tests.

- **Mandate register**: UPI Autopay, e-NACH (UMRN), card, post-dated cheques or standing instruction, with the bank, the most per debit, start and end dates and status. UPI Autopay above ₹1,00,000 a debit is refused (NPCI limit without extra authentication for most categories). A subscription can be linked to one mandate of its customer.
- **Collections** lists unpaid subscription invoices with the mandate to debit, exports them for the bank or gateway, and records what came in as receipts (one receipt per customer, adjusted bill by bill against those invoices). Needs edit rights in Accounting.
- **Dunning** steps (up to 6): days after the due date and the action, a reminder or a pause of the service. A run takes the latest step each overdue invoice has reached, once per step; a pause stops the subscription from the next day. Steps can run by e-mail or be logged with a WhatsApp link; automatic runs every 6 hours when switched on.
- Not in this version: calling a payment gateway or the bank's NACH file format directly (the export is a CSV).

<a id="f-sub-08"></a>

### 4.8.8 SUB-08 Revenue recognition (Ind AS 115) — In progress (75%)

_Deferred income by service days, month-end true-up journal to Income Received in Advance, waterfall and unbilled._ Phase 4.

**Where:** Sales › Subscriptions › `SUB1` Subscriptions · Sales › Subscriptions › `SBR1` Billing Run · Sales › Subscriptions › `SBI1` Subscription Invoices · Sales › Subscriptions › `SUS1` Usage · Sales › Subscriptions › `SRN1` Renewals · Sales › Subscriptions › `SCL2` Collections and Dunning · Sales › Subscriptions › `SMD1` Mandates · Sales › Subscriptions › `SRV1` Revenue Recognition

**Still to prove:** tests.

- Under Ind AS 115 a subscription is a service satisfied over time: income belongs to the days of the service period, not the invoice date.
- Switched on in settings, which creates the liability ledger **Income Received in Advance** (current liabilities).
- For each month end Numera works out, line by line, the part of each subscription invoice for days after that month end (amount × days after ÷ days in the period, before GST). A month-end **true-up journal** moves the change since the last posting: Dr income / Cr Income Received in Advance (or the reverse when it falls).
- Months are posted in order; a month, or an earlier one, cannot be posted twice. Cancelling the journal frees the month.
- The screen shows the deferred balance by subscription, a waterfall of when it will be earned (next 12 months), and invoices not yet raised for periods already served (unbilled).

<a id="f-sub-09"></a>

### 4.8.9 SUB-09 Customer self-service and sign-up pages — In progress (75%)

_Subscriptions on the customer portal link; change plan, pause, resume, cancel requests applied by the team or on their own; hosted sign-up pages that make the customer and subscription._ Phase 4.

**Where:** Sales › Subscriptions › `SUB1` Subscriptions · Sales › Subscriptions › `SBR1` Billing Run · Sales › Subscriptions › `SBI1` Subscription Invoices · Sales › Subscriptions › `SUS1` Usage · Sales › Subscriptions › `SRN1` Renewals · Sales › Subscriptions › `SCL2` Collections and Dunning · Sales › Subscriptions › `SMD1` Mandates · Sales › Subscriptions › `SRV1` Revenue Recognition

**Still to prove:** tests.

- **On the customer portal** (the private link from Sales › Customer Portal, PRT1) the customer also sees their subscriptions: plans and quantities, amount a period before GST, next bill date, term, recent usage, and their requests.
- The customer can ask to **change plan or quantity** (from the next period or at renewal, only plans billed on the same cycle), **pause**, **resume** or **cancel** (at the end of the period or term, with a reason). One request at a time per subscription; a pending request can be withdrawn.
- The team sees requests in SSR1 and **applies** them through the same rules as SUB1 (part-period bills and credit notes only if the team chooses "now"), or **replies no** with a reason the customer sees. Agreed prices of plans kept are carried over.
- Setting: **apply safe requests on their own** (anything that does not touch a billed period). If it cannot be applied, it stays waiting with the reason.
- Setting: **show subscriptions on the customer portal** (off hides them). The public routes answer only when the Subscriptions module is on for the company.
- **Sign-up pages** (SSG1): a public link `/#/subscribe/<key>` offering chosen plans (not add-ons) with GST rate, free trial and setup fee. The customer gives business name, GSTIN (checked, including the check character) or state, e-mail, mobile, PIN and address, and accepts the terms if any.
- Each sign-up waits for the team to **make the subscription** (finds the customer by GSTIN or name, else creates the ledger under Sundry Debtors with the contact details) or is made **straight away** when the page says so. The plan's free trial applies. A hidden bot trap and a limit of 30 sign-ups an hour per page.
- Not in this version: online card or UPI payment at sign-up (no payment gateway), customer log-in with password (the private link is used).

<a id="f-sub-10"></a>

### 4.8.10 SUB-10 MRR, ARR, churn and retention analytics — In progress (75%)

_MRR/ARR, monthly movement (new, expansion, contraction, churn, reactivation), ARPU, logo and revenue churn, NRR/GRR, trial conversion, plan mix, cohorts, renewals due._ Phase 4.

**Where:** Sales › Subscriptions › `SUB1` Subscriptions · Sales › Subscriptions › `SBR1` Billing Run · Sales › Subscriptions › `SBI1` Subscription Invoices · Sales › Subscriptions › `SUS1` Usage · Sales › Subscriptions › `SRN1` Renewals · Sales › Subscriptions › `SCL2` Collections and Dunning · Sales › Subscriptions › `SMD1` Mandates · Sales › Subscriptions › `SRV1` Revenue Recognition

**Still to prove:** tests.

- **MRR**: the recurring charge of live subscriptions at the agreed price, per month (a quarterly plan counts a third, a yearly one a twelfth), before GST and coupons. Usage (metered) charges are left out and shown apart as billed. **ARR** = MRR × 12.
- A subscription is **live** on a day when it has started, is past its free trial, is not paused (pause spans come from the pause and resume history) and has not been cancelled or expired.
- **Movement** each month, customer by customer between month ends: new (first time), expansion, contraction, churn (to nothing), reactivation (back after churn). Logo churn % = customers lost ÷ customers at the start of the month; revenue churn % = (churn + contraction) ÷ MRR at the start.
- **ARPU** = MRR ÷ paying customers. **Net revenue retention** = what customers paying 12 months ago pay now ÷ what they paid then; **gross** caps each customer at what they paid then.
- **Trial conversion**: trials that ended in the last 90 days and went on to pay. **Plan mix** today, **largest customers** and their share, **cohorts** by start month (share still live at each month end), renewals due in 30 and 90 days with value.
- Export of the monthly table to CSV.

<a id="f-4-9"></a>

## 4.9 Customer portal — 0 of 8 built

Module notes: `docs/customer-portal.md`.

<a id="f-cpt-01"></a>

### 4.9.1 CPT-01 Customer sign-ins — In progress (75%)

_Customer contacts sign in with e-mail and password at #/customer: staff invite (one-time link), customer admin adds colleagues, one login across companies, lockout, 12 h session with 60 min idle end._ Phase 4.

**Where:** Sales › Customer Portal › `CPI1` Portal Inbox · Sales › Customer Portal › `CPU1` Portal Sign-ins · Sales › Customer Portal › `CPO1` Online Payments · Sales › Customer Portal › `CPQ1` Quote Answers and Reorders · Sales › Customer Portal › `CPD1` Disputes · Sales › Customer Portal › `CPF1` Form 16A from Customers · Sales › Customer Portal › `CPB1` Balance Confirmations · Sales › Customer Portal › `CPW1` Shared Documents

**Still to prove:** tests.

#### Staff (CPU1)
- **New Invite**: customer (a ledger under Sundry Debtors), person's name, e-mail (the ledger's contact e-mail if left blank), phone, administrator or not.
- Makes a one-time link that works for 7 days. The link is shown once; send it by e-mail or WhatsApp. **New Link** makes another while the person has not signed up.
- **Disable** ends every session of that person at once. **Enable** also clears a lock.
- Up to 10 sign-ins per customer. One e-mail once per company.

#### Customer
- Sets a password from the link (10 or more characters, letters and numbers). The link then stops working.
- Signs in at #/customer (or the app link /app/customer/) with e-mail and password. These sign-ins are separate from the business's users.
- An e-mail that has sign-ins at more than one company (same Numera) chooses the company.
- Five wrong passwords lock that sign-in for 15 minutes. A session lasts 12 hours and ends after 60 minutes without use.
- **My Sign-in**: change password (other sessions end). An administrator adds colleagues (invite link) and removes them.
- Every sign-in, download, payment and answer is written to the activity log (CPL1).

<a id="f-cpt-02"></a>

### 4.9.2 CPT-02 Account, statement and ageing — In progress (75%)

_Home with balance, overdue and ageing buckets, invoices and notes with search and PDF, statement for any period with CSV download, payments received._ Phase 4.

**Still to prove:** tests.

- **Home**: balance, overdue amount, next bill due, payments made online in 30 days, what waits for the customer (overdue, quotations, our replies on disputes, balance confirmation), what is owed by age (not yet due, 1-30, 31-60, 61-90, over 90 days late, counted from the due date), recent entries.
- **Invoices**: sales invoices, credit and debit notes of the last year (dates and number search). Status: paid, part paid, due, overdue, disputed.
  - Opening one shows the lines, HSN/SAC, GST, IRN when there is an e-invoice, and what is due. **Download PDF** gives the invoice in the company's print template.
- **Statement**: any period (default 90 days), opening balance, entries with running balance, closing balance; **Download CSV**; **Print**.
- **Payments We Received**: receipts and adjustments of the last year with the bills they settled.
- A customer sees only their own ledger. Another customer's invoice answers "not found".

<a id="f-cpt-03"></a>

### 4.9.3 CPT-03 Pay online — In progress (75%)

_Gateway adapter (built-in test mode, Razorpay), pick bills and part pay, signed webhook, receipt posted against the bills automatically with gateway charges, no double posting._ Phase 4.

**Where:** Sales › Customer Portal › `CPI1` Portal Inbox · Sales › Customer Portal › `CPU1` Portal Sign-ins · Sales › Customer Portal › `CPO1` Online Payments · Sales › Customer Portal › `CPQ1` Quote Answers and Reorders · Sales › Customer Portal › `CPD1` Disputes · Sales › Customer Portal › `CPF1` Form 16A from Customers · Sales › Customer Portal › `CPB1` Balance Confirmations · Sales › Customer Portal › `CPW1` Shared Documents

**Still to prove:** tests.

#### Customer
- Picks bills to pay, whole or part (**All**, **Pick All Due**), and may add an advance. A bill under dispute is marked.
- Cannot pay more than is due on a bill. The smallest payment is set in CPG1 (default ₹1); at most ₹50 lakh at a time.
- **Test gateway** (default): no money moves; the customer chooses "Pay by UPI (Test)" or "Bank Declines (Test)". The test sends the same signed event a real gateway sends, so the whole path is the real one.
- **Razorpay**: the Razorpay window opens with the order made for the amount; the receipt appears when Razorpay's webhook arrives.

#### What Numera does on payment
- The gateway's webhook (payment.captured / payment.failed) is checked with HMAC-SHA256 of the raw body. A wrong signature is refused and logged.
- The same event twice is ignored; a payment is posted once only. An amount that does not match the order is flagged, not posted.
- **Receipt** dated the day paid: Dr the gateway's bank account (default "Payment Gateway Account", a Bank Accounts ledger) for the amount less charges, Dr "Payment Gateway Charges" (Indirect Expenses) for the gateway's charges, Cr the customer against the bills chosen (capped at what is still due then; the rest on account). Mode UPI, card or other with the gateway's payment id.
- Money moves from the gateway account to the real bank with a contra when the gateway settles.
- If posting fails (for example a locked period), the payment stays "Paid, receipt pending" with the reason; **Post Receipt** in CPO1 tries again.

<a id="f-cpt-04"></a>

### 4.9.4 CPT-04 Quotations and orders — In progress (75%)

_Accept a quotation with typed-name signature and PO number, decline or ask changes; staff make the sales order in one click; order status with delivered and pending; order again._ Phase 4.

**Where:** Sales › Customer Portal › `CPI1` Portal Inbox · Sales › Customer Portal › `CPU1` Portal Sign-ins · Sales › Customer Portal › `CPO1` Online Payments · Sales › Customer Portal › `CPQ1` Quote Answers and Reorders · Sales › Customer Portal › `CPD1` Disputes · Sales › Customer Portal › `CPF1` Form 16A from Customers · Sales › Customer Portal › `CPB1` Balance Confirmations · Sales › Customer Portal › `CPW1` Shared Documents

**Still to prove:** tests.

- The customer sees approved quotations of the last year with lines, total, terms and valid-till date.
- **Accept**: the person's full name typed as signature (at least 3 letters) and their PO number. **Decline** needs a reason; **Ask for Changes** says what to change. Only while the quotation is open and valid. After changes are asked, the customer may answer again (for example accept the revised one).
- Staff see answers in CPQ1. **Make Sales Order** makes the order from the quotation's open lines with the customer's PO number as reference (the usual credit and approval checks apply). Once only.
- **Your Orders**: sales orders with each line's ordered, done (delivered or invoiced) and still to come.
- **Order Again** from an order: the customer sets quantities; staff **Send Quotation** (same items at the last rates, valid 15 days) or **Decline** with a reason. Up to 10 open requests per customer; the customer may withdraw one.

<a id="f-cpt-05"></a>

### 4.9.5 CPT-05 Form 16A, balance confirmations, documents — In progress (75%)

_Customer uploads Form 16A, staff book TDS Receivable against the bills; balance confirmation confirm or differ; documents shared and uploaded._ Phase 4.

**Where:** Sales › Customer Portal › `CPI1` Portal Inbox · Sales › Customer Portal › `CPU1` Portal Sign-ins · Sales › Customer Portal › `CPO1` Online Payments · Sales › Customer Portal › `CPQ1` Quote Answers and Reorders · Sales › Customer Portal › `CPD1` Disputes · Sales › Customer Portal › `CPF1` Form 16A from Customers · Sales › Customer Portal › `CPB1` Balance Confirmations · Sales › Customer Portal › `CPW1` Shared Documents

**Still to prove:** tests.

#### Form 16A (TDS the customer deducted on our bills)
- The customer gives: financial year (2026-27), quarter, certificate number, TAN (checked), section, amount paid, TDS, and the TDS on each open bill; attaches the certificate (PDF or picture up to 5 MB, type checked from the file).
- The TDS put on bills cannot exceed the certificate or a bill's due amount. A certificate number once per customer.
- Staff (CPF1) view the file, check it against Form 26AS / AIS, then **Book**: journal Dr TDS Receivable, Cr the customer against those bills (capped at what is due then, the rest on account), or **Reject** with a reason the customer sees.

#### Balance confirmation
- Staff (CPB1) ask every customer with a portal sign-in to confirm the balance as on a date (default 31 March). Our figure is the ledger balance on that date.
- The customer **Confirms**, or gives the balance in their books and what makes the difference. Staff see the answers; an unanswered request can be withdrawn.

#### Documents
- Staff share a document with one customer or every customer (price list, agreement, catalogue). Customers upload theirs (purchase order, GST certificate, PAN, agreement); staff see new uploads in the inbox. Up to 20 uploads a day per customer.

<a id="f-cpt-06"></a>

### 4.9.6 CPT-06 Disputes — In progress (75%)

_Dispute on an invoice (reason, amount), conversation, disputed bill out of reminders, resolve with credit note or reject._ Phase 4.

**Where:** Sales › Customer Portal › `CPI1` Portal Inbox · Sales › Customer Portal › `CPU1` Portal Sign-ins · Sales › Customer Portal › `CPO1` Online Payments · Sales › Customer Portal › `CPQ1` Quote Answers and Reorders · Sales › Customer Portal › `CPD1` Disputes · Sales › Customer Portal › `CPF1` Form 16A from Customers · Sales › Customer Portal › `CPB1` Balance Confirmations · Sales › Customer Portal › `CPW1` Shared Documents

**Still to prove:** tests.

- From an open invoice the customer chooses **Dispute**: what is wrong (short supply, rate or discount, damaged, quality, GST or tax, billed twice, not ordered, other), the amount in question (up to the invoice total) and the details. One open dispute per invoice; numbered DSP/0001.
- While a dispute is open or answered, that bill is left out of payment reminders (reminder list RM01 and the reminder e-mails of SAL-10).
- Both sides write on it. Staff **Send Reply** (status answered), **Resolve** with how it was settled and, if any, the customer's credit note, or **Reject (Bill Stands)** with the reason. The customer may **Withdraw**.

<a id="f-cpt-07"></a>

### 4.9.7 CPT-07 One place for other modules — In progress (75%)

_Subscriptions, rental hires and helpdesk tickets in the same sign-in when those modules are on._ Phase 4.

**Still to prove:** tests.

- **Subscriptions** (SUB-09) and **equipment hires** (RNT-08) show in the same sign-in, with the same requests as on the private link. Each session carries its own portal link; the browser never holds its token.
- **Support** (Helpdesk): the customer's tickets (raised on any channel for this customer), the replies (internal notes never shown), **Raise a Ticket**, **Send Reply**, **It Is Solved**. Up to 10 tickets an hour.
- A tab shows only while its module is on for the company.

<a id="f-cpt-08"></a>

### 4.9.8 CPT-08 Seller side and module — In progress (75%)

_Portal inbox, sign-ins, online payments, quote answers, disputes, Form 16A, confirmations, documents, activity log, settings; module customerportal on/off._ Phase 4.

**Where:** Sales › Customer Portal › `CPI1` Portal Inbox · Sales › Customer Portal › `CPU1` Portal Sign-ins · Sales › Customer Portal › `CPO1` Online Payments · Sales › Customer Portal › `CPQ1` Quote Answers and Reorders · Sales › Customer Portal › `CPD1` Disputes · Sales › Customer Portal › `CPF1` Form 16A from Customers · Sales › Customer Portal › `CPB1` Balance Confirmations · Sales › Customer Portal › `CPW1` Shared Documents

**Still to prove:** tests.

- **CPI1 Portal Inbox**: customers signed up and active in 30 days, payments in 30 days, and what waits: quotation answers, reorder requests, open disputes, Form 16A to book, differing balances, payments whose receipt did not post, new uploads. Enter opens the screen.
- **CPL1 Portal Activity**: last 500 actions with customer, person, what and reference.
- **CPG1 Portal Settings**: portal open, pay online, quotations, sales orders, disputes, Form 16A on or off; welcome note; gateway (test or Razorpay key id, key secret and webhook secret kept sealed, never shown again); the bank or gateway account money lands in; charges ledger; test charges %; smallest payment; the webhook URL to give the gateway.
- Module **Customer Portal** (customerportal, needs Sales) in the Console: when off, the menu group goes, /api/cportal answers 403 and the customer pages answer 404. In the Trading, Services and Rental sets.
- The private link page of SAL-13 (CPT1, made in PRT1 "Customer Links") stays as it was.

<a id="f-4-10"></a>

## 4.10 Appointments — 0 of 6 built

Module notes: `docs/appointments.md`.

<a id="f-apt-01"></a>

### 4.10.1 APT-01 Appointment types, staff hours and resources — In progress (50%)

_Appointment types with duration, buffers before and after, price with GST rate and SAC, linked service item, pay online (none, optional, required), place (office, online, customer site), group seats, who gives it (customer picks, round-robin, least busy), notice and how far ahead, questions to ask; staff weekly hours per day with breaks, time off; rooms and equipment with how many at once._ Phase 4.

**Where:** Sales › Appointments › `ADB1` Appointments Today · Sales › Appointments › `ACA1` Appointment Calendar · Sales › Appointments › `ABK1` Bookings · Sales › Appointments › `ATY1` Appointment Types · Sales › Appointments › `AAV1` Staff Hours and Time Off · Sales › Appointments › `ARS1` Rooms and Resources · Sales › Appointments › `ARP1` Appointment Reports · Sales › Appointments › `ASE1` Booking Page and Settings

**Still to prove:** screen, tests.

#### What it does
Appointment types with duration, buffers before and after, price with GST rate and SAC, linked service item, pay online (none, optional, required), place (office, online, customer site), group seats, who gives it (customer picks, round-robin, least busy), notice and how far ahead, questions to ask; staff weekly hours per day with breaks, time off; rooms and equipment with how many at once.

#### Where it is
- Tables: apt_setting, apt_type, apt_type_staff, apt_type_resource, apt_hours, apt_block, apt_resource (migration 1400_appointments_planning.sql).
- API: GET /api/apt/settings, PUT /api/apt/settings, POST /api/apt/settings/new-link, GET /api/apt/lists, GET /api/apt/types, POST /api/apt/types, PUT /api/apt/types/:id, GET /api/apt/hours, PUT /api/apt/hours/:emp, POST /api/apt/blocks, POST /api/apt/resources.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt01, apt.rules).

#### Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.

<a id="f-apt-02"></a>

### 4.10.2 APT-02 Free times that respect HR leave, holidays, shifts and rooms — In progress (50%)

_Free start times per day from staff hours (or the HRMS shift and roster when no own hours), less approved leave, holidays, weekly offs, time off, planned shifts on other work, existing bookings with buffers and resources in use; slot step; notice and booking window; group seats left._ Phase 4.

**Where:** Sales › Appointments › `ADB1` Appointments Today · Sales › Appointments › `ACA1` Appointment Calendar · Sales › Appointments › `ABK1` Bookings · Sales › Appointments › `ATY1` Appointment Types · Sales › Appointments › `AAV1` Staff Hours and Time Off · Sales › Appointments › `ARS1` Rooms and Resources · Sales › Appointments › `ARP1` Appointment Reports · Sales › Appointments › `ASE1` Booking Page and Settings

**Still to prove:** screen, tests.

#### What it does
Free start times per day from staff hours (or the HRMS shift and roster when no own hours), less approved leave, holidays, weekly offs, time off, planned shifts on other work, existing bookings with buffers and resources in use; slot step; notice and booking window; group seats left.

#### Where it is
- Tables: apt_booking (migration 1400_appointments_planning.sql).
- API: GET /api/apt/slots, GET /api/apt/calendar.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt02, apt.rules).

#### Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.

<a id="f-apt-03"></a>

### 4.10.3 APT-03 Public booking page and the customer's own link — In progress (50%)

_Booking page #/book/<key> with no sign-in: choose the appointment, the person, a day with free times and a time; questions; mobile or e-mail; spam guard (hidden field, per-mobile and per-minute limits); confirmation link #/my-booking/<token> to see, pay, move or cancel up to the cut-off hours._ Phase 4.

**Where:** Sales › Appointments › `ADB1` Appointments Today · Sales › Appointments › `ACA1` Appointment Calendar · Sales › Appointments › `ABK1` Bookings · Sales › Appointments › `ATY1` Appointment Types · Sales › Appointments › `AAV1` Staff Hours and Time Off · Sales › Appointments › `ARS1` Rooms and Resources · Sales › Appointments › `ARP1` Appointment Reports · Sales › Appointments › `ASE1` Booking Page and Settings

**Still to prove:** screen, tests.

#### What it does
Booking page #/book/<key> with no sign-in: choose the appointment, the person, a day with free times and a time; questions; mobile or e-mail; spam guard (hidden field, per-mobile and per-minute limits); confirmation link #/my-booking/<token> to see, pay, move or cancel up to the cut-off hours.

#### Where it is
- Tables: apt_booking (migration 1400_appointments_planning.sql).
- API: GET /api/apt-pub/p/:key, GET /api/apt-pub/p/:key/days, GET /api/apt-pub/p/:key/slots, POST /api/apt-pub/p/:key/book, GET /api/apt-pub/b/:token, POST /api/apt-pub/b/:token/move, POST /api/apt-pub/b/:token/cancel.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt03).

#### Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.

<a id="f-apt-04"></a>

### 4.10.4 APT-04 WhatsApp and e-mail confirmations and reminders — In progress (50%)

_Confirmation, moved and cancelled messages by WhatsApp (shared WhatsApp service, purpose "appointment") and e-mail; reminders at set hours before (default 24 and 2), each sent once and logged; staff told of new and changed bookings; send again from the desk._ Phase 4.

**Where:** Sales › Appointments › `ADB1` Appointments Today · Sales › Appointments › `ACA1` Appointment Calendar · Sales › Appointments › `ABK1` Bookings · Sales › Appointments › `ATY1` Appointment Types · Sales › Appointments › `AAV1` Staff Hours and Time Off · Sales › Appointments › `ARS1` Rooms and Resources · Sales › Appointments › `ARP1` Appointment Reports · Sales › Appointments › `ASE1` Booking Page and Settings

**Still to prove:** screen, tests.

#### What it does
Confirmation, moved and cancelled messages by WhatsApp (shared WhatsApp service, purpose "appointment") and e-mail; reminders at set hours before (default 24 and 2), each sent once and logged; staff told of new and changed bookings; send again from the desk.

#### Where it is
- Tables: apt_notice (migration 1400_appointments_planning.sql).
- API: POST /api/apt/bookings/:id/notify.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt04).

#### Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.

<a id="f-apt-05"></a>

### 4.10.5 APT-05 Pay while booking, receipt and GST invoice — In progress (50%)

_Online payment through the customer-portal gateway (Razorpay or test), required or optional; signed webhook with amount check and de-duplication; unpaid required bookings let go after 30 minutes; paid amount posted as a receipt on account to the customer ledger; GST invoice from the service item after the visit._ Phase 4.

**Where:** Sales › Appointments › `ADB1` Appointments Today · Sales › Appointments › `ACA1` Appointment Calendar · Sales › Appointments › `ABK1` Bookings · Sales › Appointments › `ATY1` Appointment Types · Sales › Appointments › `AAV1` Staff Hours and Time Off · Sales › Appointments › `ARS1` Rooms and Resources · Sales › Appointments › `ARP1` Appointment Reports · Sales › Appointments › `ASE1` Booking Page and Settings

**Still to prove:** screen, tests.

#### What it does
Online payment through the customer-portal gateway (Razorpay or test), required or optional; signed webhook with amount check and de-duplication; unpaid required bookings let go after 30 minutes; paid amount posted as a receipt on account to the customer ledger; GST invoice from the service item after the visit.

#### Where it is
- Tables: apt_webhook, apt_booking (migration 1400_appointments_planning.sql).
- API: POST /api/apt-pub/b/:token/pay, POST /api/apt-pub/gateway/:hook, POST /api/apt/bookings/:id/post-receipt, POST /api/apt/bookings/:id/invoice.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt03, apt06.desk).

#### Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.

<a id="f-apt-06"></a>

### 4.10.6 APT-06 Front desk, calendar and reports — In progress (50%)

_Today at the desk (check in, done, no-show, move, cancel with reason), calendar by staff and week or day, bookings list with filters and CSV, new booking at the counter for a customer or walk-in; reports by type, staff and day with no-show rate and value._ Phase 4.

**Where:** Sales › Appointments › `ADB1` Appointments Today · Sales › Appointments › `ACA1` Appointment Calendar · Sales › Appointments › `ABK1` Bookings · Sales › Appointments › `ATY1` Appointment Types · Sales › Appointments › `AAV1` Staff Hours and Time Off · Sales › Appointments › `ARS1` Rooms and Resources · Sales › Appointments › `ARP1` Appointment Reports · Sales › Appointments › `ASE1` Booking Page and Settings

**Still to prove:** screen, tests.

#### What it does
Today at the desk (check in, done, no-show, move, cancel with reason), calendar by staff and week or day, bookings list with filters and CSV, new booking at the counter for a customer or walk-in; reports by type, staff and day with no-show rate and value.

#### Where it is
- Tables: apt_booking (migration 1400_appointments_planning.sql).
- API: GET /api/apt/dashboard, GET /api/apt/bookings, POST /api/apt/bookings, POST /api/apt/bookings/:id/move, POST /api/apt/bookings/:id/status, GET /api/apt/reports.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt06.desk, apt06.reports).

#### Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.

<a id="f-5"></a>

# 5 Tenders — 0 of 10 built

Menu groups: **Overview** (GTD1, GTR1) · **Bidding** (GTF1, GTB1, GTK1) · **Bank Security** (GTE1, GTP1) · **Orders and Payments** (GTO1, GTC1) · **Setup** (GTL1, GTS1).

<a id="f-5-1"></a>

## 5.1 Government tenders — 0 of 10 built

Module notes: `docs/tenders.md`.

<a id="f-gem-01"></a>

### 5.1.1 GEM-01 Tender profile and settings — In progress (75%)

_Udyam number and size (micro, small, medium), owner category (general, SC/ST, women), DPIIT startup number and validity, Make in India class (Class-I 50%+ local content, Class-II 20-50%, non-local) and local content %, GeM seller ID, years of past supply, turnover by financial year (average of the last three is used for eligibility). Days and rates: CRAC due days after delivery (10), payment due days after CRAC (10), LD % per week (0.5) and cap (10%), RBI bank rate for MSMED Act interest, default margin for price build-up._ Phase 4.

**Where:** Tenders › Overview › `GTD1` Tenders Dashboard · Tenders › Overview › `GTR1` Tender Reports · Tenders › Bidding › `GTF1` Tender Finder · Tenders › Bidding › `GTB1` Bids · Tenders › Bidding › `GTK1` Results and Competitors · Tenders › Bank Security › `GTE1` EMD and Bid Security · Tenders › Bank Security › `GTP1` Performance Security · Tenders › Orders and Payments › `GTO1` GeM Orders and Contracts

**Still to prove:** tests.

#### What it does
Udyam number and size (micro, small, medium), owner category (general, SC/ST, women), DPIIT startup number and validity, Make in India class (Class-I 50%+ local content, Class-II 20-50%, non-local) and local content %, GeM seller ID, years of past supply, turnover by financial year (average of the last three is used for eligibility). Days and rates: CRAC due days after delivery (10), payment due days after CRAC (10), LD % per week (0.5) and cap (10%), RBI bank rate for MSMED Act interest, default margin for price build-up.

#### Rules
- Udyam numbers are checked as UDYAM-XX-00-0000000. Only micro and small units with a Udyam number count as MSE for EMD exemption and purchase preference (PPP-MSE Order 2012).
- A startup counts while its recognition date has not passed.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

#### Where it is
- Tables: gt_settings (migration 1250_tenders.sql).
- API: GET /api/tenders/settings, PUT /api/tenders/settings, GET /api/tenders/lists.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem02).

#### Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.

<a id="f-gem-02"></a>

### 5.1.2 GEM-02 Tender finder, paste import and watch-lists — In progress (75%)

_Tenders from GeM, CPPP (eprocure), state e-procurement, PSU, defence and railway portals are typed in or pasted from the portal search results or Excel (columns read by header name: Bid No, Title, Department, Value, EMD, Due Date, Opening Date, Link, Portal). A row already entered (same portal and bid number) is skipped; bad rows are listed by row number. Each tender is scored 0-100 against active watch-lists (keywords 60, state 15, portal 10, value band 15; no keyword hit = 0) and the lists it matches (50+) are shown; "Score again" re-ranks open tenders after a watch-list changes. New matches._ Phase 4.

**Where:** Tenders › Overview › `GTD1` Tenders Dashboard · Tenders › Overview › `GTR1` Tender Reports · Tenders › Bidding › `GTF1` Tender Finder · Tenders › Bidding › `GTB1` Bids · Tenders › Bidding › `GTK1` Results and Competitors · Tenders › Bank Security › `GTE1` EMD and Bid Security · Tenders › Bank Security › `GTP1` Performance Security · Tenders › Orders and Payments › `GTO1` GeM Orders and Contracts

**Still to prove:** tests.

#### What it does
Tenders from GeM, CPPP (eprocure), state e-procurement, PSU, defence and railway portals are typed in or pasted from the portal search results or Excel (columns read by header name: Bid No, Title, Department, Value, EMD, Due Date, Opening Date, Link, Portal). A row already entered (same portal and bid number) is skipped; bad rows are listed by row number. Each tender is scored 0-100 against active watch-lists (keywords 60, state 15, portal 10, value band 15; no keyword hit = 0) and the lists it matches (50+) are shown; "Score again" re-ranks open tenders after a watch-list changes. New matches show on the dashboard and in Alerts.

#### Rules
- No live feed from GeM or CPPP: those portals give no open API, and licensed data feeds cost money (not planned now).
- Owner, accountant and sales roles change tenders; everyone signed in can view.

#### Where it is
- Tables: gt_tender, gt_watch (migration 1250_tenders.sql).
- API: GET /api/tenders, POST /api/tenders, PUT /api/tenders/:id, DELETE /api/tenders/:id, POST /api/tenders/import, POST /api/tenders/rescore, GET /api/tenders/watch, POST /api/tenders/watch, PUT /api/tenders/watch/:id, DELETE /api/tenders/watch/:id.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem02).

#### Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.

<a id="f-gem-03"></a>

### 5.1.3 GEM-03 Bid register: stages, dates, corrigenda, tasks, go/no-go — In progress (75%)

_Each tender moves new, evaluating, preparing, submitted, technical opened, financial opened, reverse auction, then won or lost (or no-go, cancelled); only allowed moves are offered. Pre-bid meeting, query date, due and opening times (IST); a corrigendum records what changed and moves the due date, keeping the old one. Tasks with assignee and due date. Go/no-go: weighted marks out of 5 on six standard criteria (fit, eligibility, price, buyer pays on time, location, competition), 60% and over suggests go._ Phase 4.

**Where:** Tenders › Overview › `GTD1` Tenders Dashboard · Tenders › Overview › `GTR1` Tender Reports · Tenders › Bidding › `GTF1` Tender Finder · Tenders › Bidding › `GTB1` Bids · Tenders › Bidding › `GTK1` Results and Competitors · Tenders › Bank Security › `GTE1` EMD and Bid Security · Tenders › Bank Security › `GTP1` Performance Security · Tenders › Orders and Payments › `GTO1` GeM Orders and Contracts

**Still to prove:** tests.

#### What it does
Each tender moves new, evaluating, preparing, submitted, technical opened, financial opened, reverse auction, then won or lost (or no-go, cancelled); only allowed moves are offered. Pre-bid meeting, query date, due and opening times (IST); a corrigendum records what changed and moves the due date, keeping the old one. Tasks with assignee and due date. Go/no-go: weighted marks out of 5 on six standard criteria (fit, eligibility, price, buyer pays on time, location, competition), 60% and over suggests go.

#### Rules
- Submitting needs: every required checklist line ready, our quoted price, and the EMD recorded (paid, exempt or declaration) when the tender asks for one.
- A tender with an EMD entry, or one already bid, cannot be deleted.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

#### Where it is
- Tables: gt_tender, gt_corrigendum, gt_task (migration 1250_tenders.sql).
- API: GET /api/tenders/:id, POST /api/tenders/:id/stage, POST /api/tenders/:id/corrigenda, POST /api/tenders/:id/tasks, PUT /api/tenders/tasks/:task, PUT /api/tenders/:id/go.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem03).

#### Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.

<a id="f-gem-04"></a>

### 5.1.4 GEM-04 Bid preparation: checklist, eligibility, price build-up — In progress (75%)

_Standard checklist filled from the library: the latest document of each kind valid on the due date is attached and ticked (GST, PAN, Udyam, CA turnover certificate, ITRs, experience, OEM authorisation, Make in India certificate, ISO) plus technical and price bid lines. Eligibility: average turnover and years of experience against what the tender asks (relaxed for startups when the tender says so), Make in India class, every required document valid on the due date. Price build-up: lines of qty x unit cost, freight, other costs, margin %, GST; break-even, quoted price and the margin it leaves._ Phase 4.

**Where:** Tenders › Overview › `GTD1` Tenders Dashboard · Tenders › Overview › `GTR1` Tender Reports · Tenders › Bidding › `GTF1` Tender Finder · Tenders › Bidding › `GTB1` Bids · Tenders › Bidding › `GTK1` Results and Competitors · Tenders › Bank Security › `GTE1` EMD and Bid Security · Tenders › Bank Security › `GTP1` Performance Security · Tenders › Orders and Payments › `GTO1` GeM Orders and Contracts

**Still to prove:** tests.

#### What it does
Standard checklist filled from the library: the latest document of each kind valid on the due date is attached and ticked (GST, PAN, Udyam, CA turnover certificate, ITRs, experience, OEM authorisation, Make in India certificate, ISO) plus technical and price bid lines. Eligibility: average turnover and years of experience against what the tender asks (relaxed for startups when the tender says so), Make in India class, every required document valid on the due date. Price build-up: lines of qty x unit cost, freight, other costs, margin %, GST; break-even, quoted price and the margin it leaves.

#### Rules
- An expired document is never attached automatically.
- GST rate must be a GST slab.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

#### Where it is
- Tables: gt_check, gt_doc (migration 1250_tenders.sql).
- API: PUT /api/tenders/:id/checklist, POST /api/tenders/:id/checklist/standard, PUT /api/tenders/:id/price.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem03).

#### Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.

<a id="f-gem-05"></a>

### 5.1.5 GEM-05 EMD and bid security — In progress (75%)

_EMD given online/NEFT, by DD, FDR or bank guarantee, exempt (Udyam micro/small or DPIIT startup, where the tender allows: GFR 2017 rule 170) or a bid security declaration. Money paid is booked by payment voucher (EMD and Security Deposits Dr, bank Cr). Close as refunded (receipt voucher back to the bank), forfeited (journal to EMD and Security Forfeited) or adjusted into the performance security of the order won. A bank guarantee is made in Treasury (LCs and Guarantees, LG01) with margin and commission when Treasury is on, and closed there. Register shows money blocked, EMDs to get back (bid l._ Phase 4.

**Where:** Tenders › Overview › `GTD1` Tenders Dashboard · Tenders › Overview › `GTR1` Tender Reports · Tenders › Bidding › `GTF1` Tender Finder · Tenders › Bidding › `GTB1` Bids · Tenders › Bidding › `GTK1` Results and Competitors · Tenders › Bank Security › `GTE1` EMD and Bid Security · Tenders › Bank Security › `GTP1` Performance Security · Tenders › Orders and Payments › `GTO1` GeM Orders and Contracts

**Still to prove:** tests.

#### What it does
EMD given online/NEFT, by DD, FDR or bank guarantee, exempt (Udyam micro/small or DPIIT startup, where the tender allows: GFR 2017 rule 170) or a bid security declaration. Money paid is booked by payment voucher (EMD and Security Deposits Dr, bank Cr). Close as refunded (receipt voucher back to the bank), forfeited (journal to EMD and Security Forfeited) or adjusted into the performance security of the order won. A bank guarantee is made in Treasury (LCs and Guarantees, LG01) with margin and commission when Treasury is on, and closed there. Register shows money blocked, EMDs to get back (bid lost, cancelled or no-go) and guarantees expiring in 30 days.

#### Rules
- One live EMD per tender. Exemption is refused when the profile is not MSE/startup or the tender gives none.
- Vouchers are posted with the user's own rights: a sales user records the EMD, the books entry needs an accountant or owner.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

#### Where it is
- Tables: gt_security (migration 1250_tenders.sql).
- API: GET /api/tenders/security, POST /api/tenders/security, POST /api/tenders/security/:id/close.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem05).

#### Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.

<a id="f-gem-06"></a>

### 5.1.6 GEM-06 Results, reverse auction and competitors — In progress (75%)

_Bid opening results: every bidder with price, technically qualified or not, MSE; ranks worked out (qualified only, equal prices share a rank), our rank and L1 saved. MSE purchase preference (within L1 + 15% when L1 is not an MSE: may match L1 and get up to 25%) and Make in India preference (Class-I within L1 + 20%) shown. Reverse auction rounds: our price only comes down. Won or lost with a reason (price, technical, eligibility, late, cancelled by buyer). Competitor register built from results: bids met, times L1, average price against ours._ Phase 4.

**Where:** Tenders › Overview › `GTD1` Tenders Dashboard · Tenders › Overview › `GTR1` Tender Reports · Tenders › Bidding › `GTF1` Tender Finder · Tenders › Bidding › `GTB1` Bids · Tenders › Bidding › `GTK1` Results and Competitors · Tenders › Bank Security › `GTE1` EMD and Bid Security · Tenders › Bank Security › `GTP1` Performance Security · Tenders › Orders and Payments › `GTO1` GeM Orders and Contracts

**Still to prove:** tests.

#### What it does
Bid opening results: every bidder with price, technically qualified or not, MSE; ranks worked out (qualified only, equal prices share a rank), our rank and L1 saved. MSE purchase preference (within L1 + 15% when L1 is not an MSE: may match L1 and get up to 25%) and Make in India preference (Class-I within L1 + 20%) shown. Reverse auction rounds: our price only comes down. Won or lost with a reason (price, technical, eligibility, late, cancelled by buyer). Competitor register built from results: bids met, times L1, average price against ours.

#### Rules
- Results are entered only after submission.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

#### Where it is
- Tables: gt_bidder, gt_competitor, gt_ra_round (migration 1250_tenders.sql).
- API: PUT /api/tenders/:id/results, POST /api/tenders/:id/ra, POST /api/tenders/:id/outcome, GET /api/tenders/competitors, POST /api/tenders/competitors, PUT /api/tenders/competitors/:id.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem05).

#### Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.

<a id="f-gem-07"></a>

### 5.1.7 GEM-07 GeM orders, LOAs and work orders — In progress (75%)

_Orders won (GeM contract, letter of award, work order, purchase order, rate contract) with buyer, customer ledger, items, consignees with their own delivery dates, performance security % and LD terms. Recording an order from a tender marks the tender won. "Make Sales Order" creates the sales order in Sales from the order lines (every line linked to a stock item). Consignee invoices are picked from the buyer's sales invoices or typed in; late delivery and LD are worked out per invoice._ Phase 4.

**Where:** Tenders › Overview › `GTD1` Tenders Dashboard · Tenders › Overview › `GTR1` Tender Reports · Tenders › Bidding › `GTF1` Tender Finder · Tenders › Bidding › `GTB1` Bids · Tenders › Bidding › `GTK1` Results and Competitors · Tenders › Bank Security › `GTE1` EMD and Bid Security · Tenders › Bank Security › `GTP1` Performance Security · Tenders › Orders and Payments › `GTO1` GeM Orders and Contracts

**Still to prove:** tests.

#### What it does
Orders won (GeM contract, letter of award, work order, purchase order, rate contract) with buyer, customer ledger, items, consignees with their own delivery dates, performance security % and LD terms. Recording an order from a tender marks the tender won. "Make Sales Order" creates the sales order in Sales from the order lines (every line linked to a stock item). Consignee invoices are picked from the buyer's sales invoices or typed in; late delivery and LD are worked out per invoice.

#### Rules
- Contract numbers are unique per company. An order with unpaid invoices cannot be closed.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

#### Where it is
- Tables: gt_order, gt_order_line, gt_consignee (migration 1250_tenders.sql).
- API: GET /api/tenders/orders, GET /api/tenders/orders/:id, POST /api/tenders/orders, POST /api/tenders/orders/:id/consignees, POST /api/tenders/orders/:id/status, POST /api/tenders/orders/:id/sales-order, GET /api/tenders/orders/:id/invoices.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem07).

#### Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.

<a id="f-gem-08"></a>

### 5.1.8 GEM-08 Performance security (PBG, ePBG) — In progress (75%)

_Performance bank guarantee, GeM ePBG or cash security deposit for each order (amount defaults to the order's % of value), validity and claim period; made in Treasury as a bank guarantee when Treasury is on; released after the warranty or invoked by the buyer (Treasury books the invocation)._ Phase 4.

**Where:** Tenders › Overview › `GTD1` Tenders Dashboard · Tenders › Overview › `GTR1` Tender Reports · Tenders › Bidding › `GTF1` Tender Finder · Tenders › Bidding › `GTB1` Bids · Tenders › Bidding › `GTK1` Results and Competitors · Tenders › Bank Security › `GTE1` EMD and Bid Security · Tenders › Bank Security › `GTP1` Performance Security · Tenders › Orders and Payments › `GTO1` GeM Orders and Contracts

**Still to prove:** tests.

#### What it does
Performance bank guarantee, GeM ePBG or cash security deposit for each order (amount defaults to the order's % of value), validity and claim period; made in Treasury as a bank guarantee when Treasury is on; released after the warranty or invoked by the buyer (Treasury books the invocation).

#### Rules
- One live performance security per order. A guarantee needs its number and expiry.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

#### Where it is
- Tables: gt_security (migration 1250_tenders.sql).
- API: GET /api/tenders/security, POST /api/tenders/security, POST /api/tenders/security/:id/close.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem07).

#### Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.

<a id="f-gem-09"></a>

### 5.1.9 GEM-09 CRAC and government payments — In progress (75%)

_Every consignee invoice moves to delivered, CRAC (consignee receipt and acceptance certificate, due 10 days after delivery; auto-CRAC can be ticked), payment due (10 days after CRAC) and paid. Payment received with GST TDS (2% of taxable value under s.51 when the contract is over 2.5 lakh, suggested), income-tax TDS, LD (suggested from the delay) and other deductions; the receipt voucher settles the invoice bill-wise (bank, GST TDS Receivable, TDS Receivable, Liquidated Damages, Deductions by Government Buyers Dr; buyer Cr). Undo cancels the receipt. Totals and an ageing by buyer for each stag._ Phase 4.

**Where:** Tenders › Overview › `GTD1` Tenders Dashboard · Tenders › Overview › `GTR1` Tender Reports · Tenders › Bidding › `GTF1` Tender Finder · Tenders › Bidding › `GTB1` Bids · Tenders › Bidding › `GTK1` Results and Competitors · Tenders › Bank Security › `GTE1` EMD and Bid Security · Tenders › Bank Security › `GTP1` Performance Security · Tenders › Orders and Payments › `GTO1` GeM Orders and Contracts

**Still to prove:** tests.

#### What it does
Every consignee invoice moves to delivered, CRAC (consignee receipt and acceptance certificate, due 10 days after delivery; auto-CRAC can be ticked), payment due (10 days after CRAC) and paid. Payment received with GST TDS (2% of taxable value under s.51 when the contract is over 2.5 lakh, suggested), income-tax TDS, LD (suggested from the delay) and other deductions; the receipt voucher settles the invoice bill-wise (bank, GST TDS Receivable, TDS Receivable, Liquidated Damages, Deductions by Government Buyers Dr; buyer Cr). Undo cancels the receipt. Totals and an ageing by buyer for each stage; micro and small units see MSMED Act interest (compound monthly at 3 x RBI bank rate after 45 days of acceptance).

#### Rules
- No payment before CRAC. Received plus deductions cannot be more than the invoice.
- Owner, accountant and sales roles change tenders; everyone signed in can view.

#### Where it is
- Tables: gt_delivery (migration 1250_tenders.sql).
- API: GET /api/tenders/payments, POST /api/tenders/deliveries, PUT /api/tenders/deliveries/:id, POST /api/tenders/deliveries/:id/payment, DELETE /api/tenders/deliveries/:id/payment.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem07).

#### Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.

<a id="f-gem-10"></a>

### 5.1.10 GEM-10 Bid document library, dashboard, reports and alerts — In progress (75%)

_Library of bid papers with number, issue and expiry dates and the file (up to 5 MB). Dashboard: open bids, due in 7 days, submitted value, win rate, EMD blocked and to get back, CRAC and payments overdue, new matches, documents to renew. Reports: win rate and value by buyer, category, value band and portal; loss reasons; month by month. Alerts (in the common Alerts list): bids due within 3 days, CRAC overdue, payments overdue after CRAC, EMDs to get back, documents expiring within 15 days, new matching tenders. Switching the Tenders module off hides menus, answers 403 on its API and drops its ._ Phase 4.

**Where:** Tenders › Overview › `GTD1` Tenders Dashboard · Tenders › Overview › `GTR1` Tender Reports · Tenders › Bidding › `GTF1` Tender Finder · Tenders › Bidding › `GTB1` Bids · Tenders › Bidding › `GTK1` Results and Competitors · Tenders › Bank Security › `GTE1` EMD and Bid Security · Tenders › Bank Security › `GTP1` Performance Security · Tenders › Orders and Payments › `GTO1` GeM Orders and Contracts

**Still to prove:** tests.

#### What it does
Library of bid papers with number, issue and expiry dates and the file (up to 5 MB). Dashboard: open bids, due in 7 days, submitted value, win rate, EMD blocked and to get back, CRAC and payments overdue, new matches, documents to renew. Reports: win rate and value by buyer, category, value band and portal; loss reasons; month by month. Alerts (in the common Alerts list): bids due within 3 days, CRAC overdue, payments overdue after CRAC, EMDs to get back, documents expiring within 15 days, new matching tenders. Switching the Tenders module off hides menus, answers 403 on its API and drops its alerts.

#### Rules
- Every list exports to Excel (CSV).
- Owner, accountant and sales roles change tenders; everyone signed in can view.

#### Where it is
- Tables: gt_doc (migration 1250_tenders.sql).
- API: GET /api/tenders/docs, POST /api/tenders/docs, PUT /api/tenders/docs/:id, DELETE /api/tenders/docs/:id, GET /api/tenders/docs/:id/file, GET /api/tenders/dashboard, GET /api/tenders/reports, GET /api/tenders/alerts.
- Screen: web/src/screens/tenders.tsx. Tests: tests/tenders.test.ts (gem10).

#### Built to be sold on its own
All tender code is in server/src/tenders/ with its own gt_* tables (module key "tenders", app /app/tenders/). It works without Sales, Treasury or the books; when they are on, orders become sales orders, EMD and payments are booked and guarantees live in Treasury.

<a id="f-6"></a>

# 6 Purchase — 1 of 12 built

Menu groups: **Documents** (PO01, GR02, PI01, PR01, ROU1, LC01, BE01, AIB1) · **Sourcing** (RFQ1, QCS1, RCT1, VCN1) · **Checks** (SS01).

<a id="f-6-1"></a>

## 6.1 Purchase — 1 of 9 built

<a id="f-pur-01"></a>

### 6.1.1 PUR-01 Purchase requests and orders with approvals — In progress (75%)

_Request, approve and raise purchase orders._ Phase 1.

**Still to prove:** tests.

- PO01, numbered PO/26-27/0001. Rates and GST worked out as on the bill.
- Setting "Purchase orders needing approval above" (Purchase section, 0 = off). An order above it waits as "Awaiting approval"; only the owner can approve, and goods cannot be received against it until then. Approver and time are kept in the audit trail.
- Pending quantity per line: ordered less received on GRNs less billed directly from the order. Short close with a reason; cancel only if nothing was made from it.

#### Not yet
Purchase requisitions, multi-level approval by amount, comparing supplier quotes.

<a id="f-pur-02"></a>

### 6.1.2 PUR-02 Goods receipt note (GRN) — In progress (75%)

_Record goods received against the order._ Phase 1.

**Still to prove:** tests.

- GR02, numbered GRN/26-27/0001, with the supplier's challan number. Made from an approved purchase order (cannot receive more than pending) or on its own.
- Stock comes in on the GRN date at the order rate. When the supplier's bill is entered against the GRN (PI01 pulls its lines), stock is revalued to the bill rate and does not come in twice. If that bill is cancelled, the GRN goes back to the order rate.
- Cancelling a GRN (only if not yet billed) takes the stock out again.

#### Points for the CA panel
- Goods received but not billed are in stock with no liability booked (same as Tally). A "GRNs pending bill" list shows them; at year end, book a provision for these or enter the bills.

#### Not yet
Quality check and rejection on GRN, landed cost (PUR-04).

<a id="f-pur-03"></a>

### 6.1.3 PUR-03 Purchase invoices and bills — Built

_Enter supplier bills with GST and TDS._ Phase 1.

#### Rules
- Supplier bill number is required; the same bill number of the same supplier cannot be entered twice in a financial year.
- Input CGST + SGST when the supplier is in our state, IGST otherwise.
- Posting: Purchase Dr taxable, Input CGST/SGST/IGST Dr, supplier Cr total (a new bill under the supplier's bill number), Round Off. Stock comes in at the taxable value (cost).

#### Screen
PI01 Purchase Bill.

#### Not yet
TDS on the bill, reverse charge, ITC eligibility flags, landed cost (PUR-04).

<a id="f-pur-04"></a>

### 6.1.4 PUR-04 Landed cost — In progress (75%)

_Spread freight, duty and charges over item cost._ Phase 1.

**Still to prove:** tests.

- LC01 Landed Cost adds freight, duty, clearing, loading or similar costs to the stock value of goods on one or more purchase bills. Numbered LC/YY-YY/0001.
- The cost is booked first on its own voucher (transporter's bill, payment or journal debiting an expense ledger such as Freight Inward). The landed cost entry can be linked to that voucher; it then cannot add more than the voucher's expense debits not yet used. It can also be left unlinked (for example when one cash payment covers several things).
- Split across the stock lines of the chosen bills by value of goods (taxable value), by quantity, or by amounts typed (which must add up to the cost).
- No accounting entry. The expense stays in the P&L where it was booked; closing stock rises by the part still in stock, which is the cost of purchase under AS 2 (purchase price, import duty, transport, handling).
- The extra value sits on the bill's stock movements (or on the goods receipt's, when the bill was made from a GRN) and survives the bill being re-valued from the GRN.
- While a landed cost entry is live, the purchase bill cannot be changed or cancelled, and the linked cost voucher cannot be changed or cancelled. Cancel the landed cost entry first.
- Not allowed on a bill dated in the locked period, since it would change locked closing stock. Cancelling follows the same rule.
- The cost is added from the bill date. Under weighted average every unit of the item, sold or not, takes the new average; goods already sold before the cost is added are not re-costed in earlier closing stock figures.

#### Charges typed on the bill itself
- Freight, packing, insurance and similar charges can be typed under the items on a purchase bill or sales invoice, each to its own ledger (an expense ledger on a bill; income or expense on an invoice).
- They are part of the value of supply (CGST Act section 15(2)(c)) and taxed at the rate of the main goods (highest rate on the document) unless a rate is given. They appear in the invoice print and in the HSN summary under the main goods' HSN.
- On a purchase bill a charge marked "Add" goes into the stock cost of the goods, split by value or quantity. If the bill was made from a goods receipt, the receipt's stock takes the cost.
- Returns (credit and debit notes) carry goods lines only, not the charges.

#### Points for the CA panel
- GST paid on freight (GTA under reverse charge or forward charge) stays as input tax credit, not stock cost. Is that the treatment you expect?
- Should unlinked entries be allowed at all, or should Numera insist on a linked expense voucher so the books and stock cannot drift apart?

#### Not yet
Returning charges on a credit or debit note, TCS on sale of goods, import bill of entry with customs duty and IGST (PUR-05), a landed cost register report.

<a id="f-pur-05"></a>

### 6.1.5 PUR-05 Import bill of entry — In progress (75%)

_Record imports with customs duty and IGST._ Phase 2.

**Where:** Purchase › Documents › `BE01` Bill of Entry

**Still to prove:** tests.

- New screen **Bill of Entry (BE01)** under Purchase, Documents.
- The overseas supplier's bill is entered first, as a purchase bill. A supplier with GST treatment "overseas" is billed with no GST.

#### How it works
For each line, enter the assessable value in rupees, as on the bill of entry (CIF value at the customs exchange rate, plus landing charges if any). Then:
- **Basic Customs Duty (BCD)** = assessable value × BCD rate.
- **Social Welfare Surcharge (SWS)** = 10% of BCD, unless the line is marked exempt.
- **IGST** = (assessable value + BCD + SWS) × IGST rate. Compensation cess, if any, is worked out on the same base.

Saving posts a journal on the bill of entry date:
- Dr **Customs Duty on Imports** (under Purchase Accounts) for BCD + SWS.
- Dr **Input IGST** (and **Input Cess**) for the tax paid.
- Cr the bank it was paid from, or **Customs Duty Payable** if not paid yet.

If the supplier's bill is chosen, BCD + SWS is added to the stock value of its goods, shared by value, through landed cost (PUR-04).

IGST and cess on bills of entry dated in the return period show in **GSTR-3B table 4(A)(1) Import of goods**.

#### Checks
- A bill of entry number has 6 to 8 digits. A port code has 6 characters (e.g. INNSA1).
- The same number cannot be entered twice at the same port in the same year.
- A supplier's bill can have only one bill of entry, and it must be from an overseas supplier.
- IGST rates must be GST rates.
- Cancelling a bill of entry cancels its journal and its landed cost, with a reason.

#### Points for the CA panel
- IGST credit on imports should be checked against GSTR-2B (IMPG section, from ICEGATE). The 2B match does not cover bills of entry yet.
- Should BCD and SWS go to a separate ledger per port or per item group?
- From when should imports from SEZ units (IMPGSEZ) be treated separately?

#### Not yet
- GSTR-2B IMPG matching, and GSTR-9 table 6E.
- Reading the bill of entry from ICEGATE (needs a paid GSP or an ICEGATE login).
- Duty drawback and export-linked schemes (EPCG, Advance Authorisation).

<a id="f-pur-06"></a>

### 6.1.6 PUR-06 MSME 45-day payment tracking — In progress (75%)

_Udyam flag on suppliers, due dates, 43B(h) report._ Phase 1.

**Where:** Reports › Outstanding › `IN01` Interest on Overdue · Accounting › Masters › `LD01` Ledgers · Sales › Masters › `CU01` Customers

**Still to prove:** tests.

#### What it does
- **Supplier flag.** A supplier ledger (LD01) carries its MSME type (micro, small or medium) and Udyam number.
- **Payment limit.** A micro or small supplier must be paid within 15 days, or up to 45 days where there is a written agreement (MSMED Act s.15).
- **Payables Ageing (AR02).**
  - Marks MSME suppliers.
  - Shows each bill's limit.
  - Totals what is unpaid beyond the limit. Under the 45-day rule (old s.43B(h)), that amount is not deductible until it is paid.
- **Compliance Radar.** Warns 7 days before an MSME bill reaches its limit, and flags bills already past it.
- **Interest on Overdue (IN01).** Works out the interest owed on delayed MSME payments: three times the RBI bank rate, compounded monthly (s.16). It can post that interest as an expense.

#### API
- `GET /api/reports/outstanding?side=payable`: msme, msmeLimit and msmeOver for each party, and totals.msmeOver.
- `GET /api/interest`.

#### Tests
- acc.ageing
- interest

<a id="f-pur-07"></a>

### 6.1.7 PUR-07 Vendor portal — In progress (75%)

_Suppliers see orders and payments, upload invoices._ Phase 3.

**Where:** Vendors › Vendor Master › `VE01` Vendors · Vendors › Vendor Master › `VUP1` Bills from Vendors

**Still to prove:** tests.

#### What it does
A supplier gets a private link: VE01 > vendor > Vendor's Own Page > Make Link, valid 180 days. A new link replaces the old one. The link uses the
same portal_link table as the customer portal and is opened at `/#/supplier/<token>`, with no sign-in. The supplier sees:
- what the business owes it, bill by bill, with payments made on account shown separately;
- purchase orders from the last year (approved ones only), with items, quantities and delivery dates;
- the bills the business has booked (by the supplier's bill number) and the payments made to it;
- the invoices it sent and their status (received, booked, or returned with the reason);
- its onboarding documents and which ones are still needed.

The supplier can:
- **Send an invoice**: number, date, total, optional purchase order, and the file (PDF/JPG/PNG/WEBP, at most 5 MB). A returned invoice can be
  sent again with the same number and replaces the returned copy.
- **Send a document**: GST certificate, PAN, cancelled cheque, Udyam, agreement, ISO or other, with an optional expiry date.

#### Business side: VUP1 Bills from Vendors
- Open the file.
- **Read with AI**: the invoice is read into a draft purchase bill in Scan Purchase Bills (AI-01) for checking and posting.
- **Mark Booked**: links the purchase bill with the same supplier bill number. It is refused if there is none yet.
- **Return** with a reason (the supplier sees it), and **Reopen**.

#### Safety
- Only a SHA-256 hash of the token is stored. Links expire and can be withdrawn.
- A customer's link does not open the supplier page.
- A file's type is checked from its first bytes, not from the name or the browser's claim.
- Files are served only to signed-in users of the company, with nosniff and a sandboxing CSP.
- Limits per link and day: 20 invoices and 15 documents. The same bill number cannot be sent twice unless it was returned.

#### Files
db/migrations/098_vendor_portal.sql (vendor_upload), server/src/routes/vendors.ts (public routes under /api/portal/s/*, listed in PORTAL_OPEN),
web/src/screens/vendors.tsx (SupplierPortal, VendorBills), tests/vendors.test.ts.

<a id="f-pur-08"></a>

### 6.1.8 PUR-08 Vendor management — In progress (75%)

_Vendor onboarding, documents and performance._ Phase 3.

**Where:** Vendors › Vendor Master › `VE01` Vendors · Vendors › Vendor Master › `VUP1` Bills from Vendors

**Still to prove:** tests.

#### What it does
Every supplier is listed with:
- its onboarding status: New, Documents received, Approved or Blocked;
- its documents, with the missing ones named and expired ones counted;
- its GST filing score (AI-08 supplier score from GSTR-2B);
- its open purchase orders, and the invoices it has sent in.

Opening a vendor shows:
- PAN, GSTIN and MSME details;
- performance over the last 12 months: bills, value, returns and their %, and late deliveries (goods receipt after the PO's delivery date);
- a profile to edit: status, category, contact person and notes;
- its documents: view, mark checked, remove or upload;
- the link to its own page (PUR-07).

#### Rules
- A vendor becomes "Documents received" when it sends a document itself.
- **Approve**: only the owner or the accountant can approve. The GST certificate (not needed for an unregistered vendor), PAN and a cancelled
  cheque must be on file, or the approver ticks "approve without them".
- **Block**: needs a reason. A blocked vendor cannot be given a new purchase order (orders.ts checks vendorBlocked).
- Every change is in the audit log.

#### Files
db/migrations/098_vendor_portal.sql (vendor_profile, vendor_doc), server/src/routes/vendors.ts, web/src/screens/vendors.tsx (Vendors, VendorCard),
server/src/routes/orders.ts (blocked check), tests/vendors.test.ts.

<a id="f-pur-21"></a>

### 6.1.9 PUR-21 MSME 45-day tracker with alerts and 43B(h) disallowance — In progress (75%)

_Due dates per bill, phone reminders before due, traders excluded, year's tax disallowance, MSME Form I._ Phase 1.

**Where:** Accounting › Tax Compliance › `MSM1` MSME Payments · Accounting › Tax Compliance › `MSM2` MSME Tax Disallowance · Accounting › Tax Compliance › `MSM3` MSME Form I

**Still to prove:** tests.

- **Who is covered**: suppliers marked Micro or Small in the ledger, registered on Udyam for manufacturing or services. A supplier registered as a **trader** is outside the rule (Udyam for retail and wholesale trade is for priority lending only); medium enterprises are outside it too. The ledger form now asks what the Udyam registration is for.
- **Due date**: bill date plus the agreed credit days, at most 45; 15 days when nothing is agreed (MSMED Act section 15). Bill-wise suppliers are tracked by bill; others first-in-first-out.
- **MSME Payments (MSM1)**: every open bill with due date, days left, status (In time, Due soon within 7 days, Late) and interest so far at three times the RBI bank rate with monthly rests (section 16; set the bank rate in Company Settings). Supplier checks: suppliers whose MSME status is not known, micro/small without a Udyam number, and traders. "Save as Checked" records what was found on the Udyam portal and the date.
- **Reminders**: the owner and accountant get a phone notification 7, 3 and 1 days before a bill's due date and when it is late (days set in Company Settings › Payables), each only once per bill. Alerts show "due within 7 days" and "beyond 45 days".
- **Tax Disallowance (MSM2)** for a financial year: bills of the year unpaid at year end whose due date has passed are disallowed; bills due after year end are disallowed if not paid by the due date, "Paid in time" if paid by then, and "Pay by due date" while there is still time. Shows the tax it costs at the rate entered (default 25.17%). Disallowed amounts are allowed in the year paid; MSMED interest is never allowed (section 23). Export to Excel for the tax audit report (Form 3CD).
- **MSME Form I (MSM3)**: amounts due beyond 45 days on 30 September and 31 March, by supplier, with the date due since and a reason for delay typed in and kept; due with the MCA by 31 October and 30 April. For companies; others see it for follow-up.

#### Points for the CA panel
- Default tax rate 25.17% (domestic company, section 115BAA) for the "tax it costs" figure: should it read the company's own regime?

<a id="f-6-2"></a>

## 6.2 Sourcing — 0 of 3 built

<a id="f-src-01"></a>

### 6.2.1 SRC-01 Requests for quotation — In progress (75%)

_RFQs to several vendors from a purchase request; vendors quote online._ Phase 4.

**Where:** Purchase › Sourcing › `RFQ1` Requests for Quotation · Purchase › Sourcing › `QCS1` Quote Comparison · Purchase › Sourcing › `RCT1` Rate Contracts · Purchase › Sourcing › `VCN1` Vendor Contracts

**Still to prove:** tests.

#### What it does
- RFQ: number RFQ/0001 onwards, date, quotes wanted by (not before the date), title, items with quantity and specification, terms for suppliers, and the suppliers asked (suppliers or parties marked supplier; a blocked vendor is refused).
- Each supplier gets a private link (#/rfq/<token>, no sign-in). The page shows the items, terms and closing date; the supplier enters a rate and delivery days for each line (blank = cannot supply), freight, other charges, credit days, validity and remarks, or declines. The quote can be changed until the closing date; after it, or once the RFQ is awarded or cancelled, quotes are refused.
- Staff can enter a quote received by mail or phone (marked "entered by us"), add another supplier, or make a new link (the old one stops working). Link views are counted.
- Only the hash of each link is stored.

<a id="f-src-02"></a>

### 6.2.2 SRC-02 Quote comparison — In progress (75%)

_Side-by-side comparison of rate, terms and landed cost; choose and convert to order._ Phase 4.

**Where:** Purchase › Sourcing › `RFQ1` Requests for Quotation · Purchase › Sourcing › `QCS1` Quote Comparison · Purchase › Sourcing › `RCT1` Rate Contracts · Purchase › Sourcing › `VCN1` Vendor Contracts

**Still to prove:** tests.

#### What it does
- Side by side for each supplier: rate per line (lowest in bold), basic value = rate x qty, landed = basic + freight + other charges, effective = landed x (1 - credit days x 12% / 365), so longer credit counts in the supplier's favour.
- Ranked L1, L2... on effective cost among suppliers who quoted every line.
- Award to one supplier: a purchase order is made at their quoted rates (delivery date from the longest delivery days; freight and credit noted in the narration), through the normal order rules (approval limits, blocked vendors). Awarding anyone but L1 needs a reason, kept with the RFQ and in the edit log.
- Optional: fix the quoted rates as a rate contract until a date.
- An open RFQ can be cancelled.

#### Points for the CA panel
- GST is not compared (rates are before GST, credit assumed available). Freight is not added to the order lines.

<a id="f-src-03"></a>

### 6.2.3 SRC-03 Rate contracts and vendor contracts — In progress (75%)

_Agreed rates for a period used on orders; contract renewals and expiry alerts._ Phase 4.

**Where:** Purchase › Sourcing › `RFQ1` Requests for Quotation · Purchase › Sourcing › `QCS1` Quote Comparison · Purchase › Sourcing › `RCT1` Rate Contracts · Purchase › Sourcing › `VCN1` Vendor Contracts

**Still to prove:** tests.

#### What it does
- Rate contract: number RC/0001 onwards, supplier, period, items with agreed rate (per base unit) and optional maximum quantity. Two active contracts with the same supplier cannot fix a rate for the same item in overlapping periods.
- Make Purchase Order from a contract: only while it is in force, at the agreed rates; refused past the maximum quantity (counting all purchase orders to that supplier for the item in the period).
- Bought above contract rate: purchase orders and purchase bills of a period from the contract supplier, for a contract item, at a rate per base unit above the rate in force; shows the extra paid.
- Contract rate lookup: GET /api/sourcing/contract-rate for a supplier, item and date.
- Vendor contract: supplier, what it is for, kind (supply, service, AMC, lease, job work, other), period, value, notice period, renews-itself flag, note. Status: in force; ending soon (within notice + 30 days); give notice now (within the notice period); expired.
- Renew: a new contract from the day after the old one ends (new end date and value), the old one marked renewed. End: marked ended.

<a id="f-7"></a>

# 7 Vendors — 0 of 14 built

Menu groups: **Supplier Onboarding** (VON1, VRL1) · **Compliance and Risk** (VCP1, VAL1) · **Invoices** (VIN2, VMT1, VPH1) · **Tenders and Auctions** (VTN1, VEA1) · **Payables** (VPD1, VPR1, VED1) · **Performance** (VSS1, VSC1, VSN1) · **Vendor Master** (VE01, VUP1) · **Vendor Portal** (VPL1, VPO1, ASN1, VQ01, VCR1, BCF1).

<a id="f-7-1"></a>

## 7.1 Vendor portal — 0 of 4 built

<a id="f-vpt-01"></a>

### 7.1.1 VPT-01 Supplier logins — In progress (75%)

_Supplier staff sign in with their own e-mail and password (invited by a one-time link); the supplier's admin adds colleagues; lockout after wrong tries._ Phase 4.

**Where:** Vendors › Vendor Portal › `VPL1` Portal Logins · Vendors › Vendor Portal › `VPO1` Order Acceptance · Vendors › Vendor Portal › `ASN1` Dispatch Notices · Vendors › Vendor Portal › `VQ01` Vendor Queries · Vendors › Vendor Portal › `VCR1` Change Requests · Vendors › Vendor Portal › `BCF1` Balance Confirmations

**Still to prove:** tests.

#### What it does
- The buyer invites a person at a supplier (supplier ledger, name, e-mail). They get a one-time link (7 days) to set their password: 10 or more characters with letters and numbers. Only hashes of links, passwords and sessions are stored.
- The supplier signs in at #/vendor with e-mail and password. Someone who supplies more than one company of the same business chooses the company. 5 wrong passwords lock the login for 15 minutes. A session lasts 12 hours and ends after 60 minutes idle.
- A supplier login is not a staff login: it opens only /api/vp/*, and only for its own supplier ledger.
- The first person is the supplier's administrator and can add up to 10 colleagues (they get their own links) and remove them. The buyer can disable or re-enable any login (this ends its sessions) and make a new link.

#### Not covered yet
- Two-factor sign-in; sending the invitation e-mail from the app (the link is copied and sent by mail or WhatsApp until e-mail sending is merged).

<a id="f-vpt-02"></a>

### 7.1.2 VPT-02 Order acceptance and dispatch notices — In progress (75%)

_Suppliers accept or decline purchase orders with a promised date and send dispatch notices (invoice, vehicle, LR, e-way bill, quantities) that the buyer receives into a goods receipt._ Phase 4.

**Where:** Vendors › Vendor Portal › `VPL1` Portal Logins · Vendors › Vendor Portal › `VPO1` Order Acceptance · Vendors › Vendor Portal › `ASN1` Dispatch Notices · Vendors › Vendor Portal › `VQ01` Vendor Queries · Vendors › Vendor Portal › `VCR1` Change Requests · Vendors › Vendor Portal › `BCF1` Balance Confirmations

**Still to prove:** tests.

#### What it does
- Approved purchase orders of the last year are shown with each line's ordered, received and in-transit quantity.
- The supplier accepts an open order with the date they promise to deliver by (today or later), or declines it with a reason. The answer can be changed until goods are on the way.
- A dispatch notice (ASN/0001) gives the dispatch date (today or the last 30 days), expected arrival, invoice number, vehicle, transporter, LR and e-way bill (12 digits), and the quantity per line. It cannot exceed what is still to come: ordered - received - on notices still in transit. A notice not yet received can be cancelled.
- On ASN1 the buyer receives a notice with the quantities actually received (and godown): a goods receipt is made against the purchase order, quantities capped at what is still pending on the order.

#### Not covered yet
- Partial receipt leaving the rest of a notice open (the remainder can be sent on a new notice); barcode labels for packages.

<a id="f-vpt-03"></a>

### 7.1.3 VPT-03 Bills, payments and balance confirmation — In progress (75%)

_Suppliers send invoices and see bills booked with TDS, paid and pending with MSME due dates, payments with remittance advice, statement, and confirm or dispute balances._ Phase 4.

**Where:** Vendors › Vendor Portal › `VPL1` Portal Logins · Vendors › Vendor Portal › `VPO1` Order Acceptance · Vendors › Vendor Portal › `ASN1` Dispatch Notices · Vendors › Vendor Portal › `VQ01` Vendor Queries · Vendors › Vendor Portal › `VCR1` Change Requests · Vendors › Vendor Portal › `BCF1` Balance Confirmations

**Still to prove:** tests.

#### What it does
- The supplier sends an invoice (number, date, total, PDF or photo up to 5 MB); it appears in VUP1 Bills from Vendors to be booked. The same number cannot be sent twice unless rejected.
- Bills booked to the supplier (purchase invoices and journals crediting the supplier, last 400 days) show the amount, TDS deducted on that bill, paid, pending, due date and status (due, part paid, overdue, paid).
- Due date: the bill's own due date; else for a micro or small enterprise (MSMED Act s.15) the agreed credit days but never more than 45 days, or 15 days with no agreement; else the credit days.
- Payments show the amount, bank UTR and mode when paid through e-payments, and a remittance advice: the bills settled with the amount and each bill's TDS, plus any amount on account.
- Statement for any period from the supplier's side: billed, paid/adjusted and running balance (what we owe them).
- The buyer asks for a balance confirmation as on a date (all suppliers on the portal or chosen ones). The supplier confirms, or gives their figure and what makes the difference; BCF1 shows our figure, theirs and the difference.

#### Not covered yet
- Form 16A download on the portal; interest on late payment to MSMEs (s.16) shown to the supplier.

<a id="f-vpt-04"></a>

### 7.1.4 VPT-04 Queries and change requests — In progress (75%)

_Suppliers raise queries the buyer answers; bank, contact and MSME changes wait for the buyer's approval, a bank change with a cancelled cheque._ Phase 4.

**Where:** Vendors › Vendor Portal › `VPL1` Portal Logins · Vendors › Vendor Portal › `VPO1` Order Acceptance · Vendors › Vendor Portal › `ASN1` Dispatch Notices · Vendors › Vendor Portal › `VQ01` Vendor Queries · Vendors › Vendor Portal › `VCR1` Change Requests · Vendors › Vendor Portal › `BCF1` Balance Confirmations

**Still to prove:** tests.

#### What it does
- A supplier raises a query (VQ/0001) about a payment, bill, order, TDS or other, with a reference; the buyer answers on VQ01; either side can close it. At most 20 open queries per supplier.
- Bank account, contact/address and MSME (type and Udyam number) changes are requests: nothing changes in the ledger until approved on VCR1. One pending request of each kind.
- A bank change needs account number (6-18 digits), IFSC, holder and a cancelled cheque or bank letter; only the owner or accountant can approve it, after which the account is saved on the supplier ledger (used for e-payments) and the cheque marked verified. The supplier sees only the last 4 digits.
- Every approval keeps the earlier details on the request and in the edit log.

#### Not covered yet
- Penny-drop verification of the bank account through a bank API (needs a paid tie-up).

<a id="f-7-2"></a>

## 7.2 Vendor management — 0 of 10 built

Module notes: `docs/vendor-management.md`.

<a id="f-vms-01"></a>

### 7.2.1 VMS-01 Supplier registration and onboarding — In progress (75%)

_Open registration link and personal invites; questionnaire, GSTIN/PAN/Udyam/bank checks, duplicates by PAN, GSTIN or bank account, documents, code of conduct and related-party declaration; 1-3 approval steps by different people; send back for corrections; approval makes the supplier ledger, vendor profile, documents and portal login._ Phase 4.

**Where:** Vendors › Supplier Onboarding › `VON1` Supplier Applications · Vendors › Supplier Onboarding › `VRL1` Registration Links and Settings · Vendors › Compliance and Risk › `VCP1` Supplier Compliance · Vendors › Compliance and Risk › `VAL1` Approved Vendor List · Vendors › Invoices › `VIN2` Supplier Invoices · Vendors › Invoices › `VMT1` Three-Way Match · Vendors › Invoices › `VPH1` Payment Holds · Vendors › Tenders and Auctions › `VTN1` Tenders

**Still to prove:** tests.

#### What it does
- **Links.** One open registration link per company (for the website or WhatsApp; valid 180 days; a new one stops the old one) and personal invites for a named firm (valid 30 days, used once). Links can be withdrawn. No sign-in is needed to register.
- **Form.** Firm, constitution, contact person, 10-digit mobile, e-mail (required: orders and payment advice go there), address, GSTIN, PAN (taken from the GSTIN if not given), Udyam number with micro/small/medium, categories supplied (from the company's list), products, last year's turnover, years in business, capacity, certifications, client references, bank account (holder, number, IFSC, bank, branch), documents (GST certificate, PAN, cancelled cheque, Udyam certificate, ISO, other; PDF or photo up to 2 MB; expiry date for Udyam and ISO), acceptance of the code of conduct and a related-party / conflict-of-interest declaration. Up to 30 applications an hour per company; one open application per mobile, GSTIN or PAN.
- **Status link.** The supplier gets its own link showing the steps done and waiting. If the application is sent back, the same link shows the form filled in to correct and send again.
- **Checks shown to the approvers:** GSTIN check character; PAN inside the GSTIN; state against the GSTIN; mobile format; Udyam format and type (micro/small get the 45-day note); bank account digits, IFSC format and the account holder's name against the firm's name (words in common); an existing supplier with the same GSTIN, PAN or bank account; another open application with the same mobile, GSTIN, PAN or bank account; related party declared; code of conduct accepted; documents missing (GST certificate only if registered, Udyam certificate only if MSME).
- **Approvals.** Setting: 1 step (owner or accountant), 2 steps (purchase check by purchase/accountant/owner, then finance approval by accountant/owner; the default) or 3 steps (then owner). Each step must be a different person from the earlier steps. Failed checks block a step unless "approve despite the checks" is ticked with a reason (kept in the history). A supplier already in the books with the same GSTIN, PAN or bank account cannot be approved again at all. Send back needs what to correct; reject needs a reason.
- **Last approval** makes the supplier ledger under Sundry Creditors (bill-wise, GSTIN, PAN, state, MSME type and Udyam number, contact, bank, credit days: 45 by default for micro and small, and never more than 45 for them, MSMED Act s.15), the vendor profile marked approved with its categories, copies the documents to the vendor's documents as verified, and, unless unticked, makes the supplier's portal login and invite for the e-mail given.
- **Settings:** approval steps, the categories offered and the code of conduct text.
- Every step is in the edit log and in the application history.

#### Built to be sold on its own later
All vendor-management code is in server/src/vms/ and uses its own tables. Only server/src/vms/books.ts touches the books (making the supplier ledger, finding duplicates). A standalone edition replaces that file with its own supplier master and a connector to the customer's ERP.

#### Not covered yet
- Live GSTIN status from the GST portal and bank account verification by a small test payment (penny drop) need a GSP / bank API: planned in VMS-02 in practice mode.
- E-mail or SMS to the supplier on each decision (the status link shows it).
- Document expiry alerts and yearly re-KYC: VMS-02.

<a id="f-vms-02"></a>

### 7.2.2 VMS-02 Supplier compliance and risk — In progress (75%)

_Categories and approved vendor list; documents expired, expiring and missing; documents asked of the supplier and uploaded from its portal login; yearly re-KYC review; GSTIN status as seen on the GST portal; risk rating with reasons and override; a blocked supplier cannot be paid._ Phase 4.

**Where:** Vendors › Supplier Onboarding › `VON1` Supplier Applications · Vendors › Supplier Onboarding › `VRL1` Registration Links and Settings · Vendors › Compliance and Risk › `VCP1` Supplier Compliance · Vendors › Compliance and Risk › `VAL1` Approved Vendor List · Vendors › Invoices › `VIN2` Supplier Invoices · Vendors › Invoices › `VMT1` Three-Way Match · Vendors › Invoices › `VPH1` Payment Holds · Vendors › Tenders and Auctions › `VTN1` Tenders

**Still to prove:** tests.

#### What it does
- **Every supplier** (Sundry Creditors, or a party marked supplier) is listed with:
  - its documents: expired, expiring in 30 days, and missing. PAN and cancelled cheque are always needed, the GST certificate when registered, and the Udyam certificate when MSME. A renewed copy that is still valid replaces an expired one.
  - when re-KYC is due: one year after approval, or after the last review;
  - GSTIN status;
  - purchases in the last 12 months, and their share of all purchases;
  - the GST filing score (AI-08);
  - a risk rating.
- **Risk points**:

  | Finding | Points |
  |---|---|
  | Blocked | always high |
  | GSTIN cancelled on the GST portal | 60 |
  | GSTIN suspended | 40 |
  | Not registered under GST | 10 |
  | No PAN and no GSTIN | 20 |
  | Each expired document | 15 (at most 30) |
  | Each missing document | 10 (at most 30) |
  | Re-KYC overdue | 15 |
  | Related party declared at onboarding | 20 |
  | GST score C / B | 25 / 10 |
  | 40% or more of all purchases | 10 |

  50 points or more is high, 20 or more is medium, and less is low. The owner or accountant can set the rating by hand with a reason. The worked-out rating stays visible beside it.
- **GSTIN status.** The buyer searches the GSTIN on the GST portal and records active, suspended or cancelled, with the date. This is practice mode until a GSP is connected for live lookups.
- **Re-KYC review.** The outcome is all fine (next review in a year), issues to follow up (next in 90 days, note needed) or block. Only the owner or accountant can block. A block marks the vendor blocked with the reason, and takes it off the approved vendor list.
- **Documents asked.** The buyer asks for a document, for example a renewed Udyam or ISO certificate, with a note. The supplier sees it in the Documents tab of its portal login and uploads the file, with its valid-till date. Already-expired files are refused. The file reaches the vendor's documents as unverified, and the buyer marks it verified. Only one open request is allowed per kind, and a request can be withdrawn.
- **Categories and approved vendor list.** A supplier is given categories from the company's list, each approved or not. VAL1 lists the approved suppliers for each category, with their risk, GST score, purchases and re-KYC date. A blocked supplier cannot be put on the list.
- **Payments.** A payment voucher that pays a blocked supplier is refused until the block is lifted in VE01. E-payment batches are made from payment vouchers, so they are covered too.

#### Not covered yet
- Live GSTIN status and return-filing data from a GSP; sanctions / debarment lists.
- Alerts on the bell for documents expiring (shown on VCP1 for now).

<a id="f-vms-03"></a>

### 7.2.3 VMS-03 Supplier invoice integration — In progress (75%)

_Supplier raises its invoice from an open PO on the vendor portal (PO flip) or sends its e-invoice JSON / signed QR; buyer imports e-mailed e-invoices; checks on our GSTIN, seller GSTIN, IRN, totals, tax split, PO lines and duplicates; booked into a purchase bill taking the GRN quantity first, then the PO._ Phase 4.

**Where:** Vendors › Supplier Onboarding › `VON1` Supplier Applications · Vendors › Supplier Onboarding › `VRL1` Registration Links and Settings · Vendors › Compliance and Risk › `VCP1` Supplier Compliance · Vendors › Compliance and Risk › `VAL1` Approved Vendor List · Vendors › Invoices › `VIN2` Supplier Invoices · Vendors › Invoices › `VMT1` Three-Way Match · Vendors › Invoices › `VPH1` Payment Holds · Vendors › Tenders and Auctions › `VTN1` Tenders

**Still to prove:** tests.

#### What it does
- **PO flip (supplier side).** On its portal login the supplier sees every open, approved purchase order with the quantity still left to bill on each line. It picks an order, enters the quantity it is billing on each line and its own invoice number and date. Rates, discounts, HSN and GST rates come from the PO, so the invoice matches our books. It can attach the invoice PDF or photo (up to 5 MB).
- **E-invoice (supplier side).** The supplier can also send the e-invoice it generated on the IRP: the JSON file, or the text of the signed QR code. Number, date, IRN, items and totals are read from it. It can be sent with a PO (the lines are then billed against the PO) or on its own.
- **Import (buyer side).** E-invoices that come by e-mail are pasted or chosen as a file in VIN2. The supplier is found by the seller GSTIN, or chosen by hand. **Read** shows what was read before importing.
- **Left to bill** on a PO line is the ordered quantity, less what bills already took from it (directly or through its GRNs), less what other supplier invoices still waiting hold. A supplier cannot bill more than that.
- **Numbering.** Each one gets our reference SIV/0001, SIV/0002, ...

#### Checks (shown on each invoice)
| Check | Passes when |
|---|---|
| Buyer | The buyer GSTIN on the e-invoice is one of our GST registrations |
| Seller | The seller GSTIN is the GSTIN of the supplier's ledger |
| IRN | 64 hex characters and equal to SHA-256 of seller GSTIN + financial year + document type + document number |
| Total | Item totals add up to the invoice total (₹1 tolerance) |
| Tax split | Same state: CGST = SGST and no IGST. Other state: only IGST |
| PO | The invoice total equals the PO lines billed, with GST (₹1 tolerance) |
| Duplicate | The same invoice number (ignoring case, spaces, symbols and leading zeros) is not already with this supplier, waiting or booked, or entered as a purchase bill ref; the same IRN is not already in |
| Date | Not in the future |

A duplicate is refused outright. A rejected invoice does not count, so a corrected one with the same number can come again.

#### Booking
- **Book Purchase Bill** makes a purchase bill dated today (or the date chosen), with the supplier's invoice number and date as the bill ref, and the SIV number and IRN in the narration.
- When it is billed against a PO, each line takes the quantity from the open GRNs of that PO line first, oldest first, then the rest from the PO itself. This way stock received on the GRN is not counted twice.
- Lines with no PO (an imported e-invoice) need our item chosen for each line.
- If any check (other than duplicate) failed, the button reads **Book Anyway**: a person decides.
- **Reject** needs a reason, which the supplier sees on its portal.
- The owner, accountant or purchase user can import, book and reject. Every action goes to the audit trail.

#### Practice mode
The IRN is checked against its formula, not looked up on the IRP. A live IRP/GSP lookup of the IRN and signed QR comes when a GSP is connected.

#### Tests
tests/vmsinvoices.test.ts: vms03.rules, vms03.flip, vms03.einvoice.

<a id="f-vms-04"></a>

### 7.2.4 VMS-04 Three-way match and payment hold — In progress (75%)

_Each purchase bill line matched to its PO (rate, quantity ordered) and GRNs (quantity received) with tolerances; exceptions put the bill on payment hold; a payment against a held bill is refused; release by owner/accountant with a note; holds by hand released by another person._ Phase 4.

**Where:** Vendors › Supplier Onboarding › `VON1` Supplier Applications · Vendors › Supplier Onboarding › `VRL1` Registration Links and Settings · Vendors › Compliance and Risk › `VCP1` Supplier Compliance · Vendors › Compliance and Risk › `VAL1` Approved Vendor List · Vendors › Invoices › `VIN2` Supplier Invoices · Vendors › Invoices › `VMT1` Three-Way Match · Vendors › Invoices › `VPH1` Payment Holds · Vendors › Tenders and Auctions › `VTN1` Tenders

**Still to prove:** tests.

#### What it does
- Every posted **purchase bill** is matched line by line:
  - **PO line:** the line the bill was pulled from. If it was pulled from a GRN, the PO line of that GRN line is used.
  - **Received:** what the GRNs of that PO line received (cancelled GRNs left out).
  - **Billed up to here:** all purchase bills on that PO line up to and including this one, by bill date then entry time. So the later bill is the one that shows the excess.
- **Exceptions**:

  | Issue | When |
  |---|---|
  | Rate above PO | The net rate billed (after discount) is above the PO's net rate by more than the rate tolerance %, and the excess on the line is more than the ₹ amount to ignore |
  | More than ordered | Billed up to here is more than the PO quantity plus the quantity tolerance % |
  | More than received | GRN needed is on, and billed up to here is more than received plus the quantity tolerance %. A line billed straight from the PO, with no GRN, shows here. |

  A lower rate or a shorter quantity is not an exception. A bill with no PO line at all shows as **No PO** and is not held.
- **Settings** (owner or accountant), per company:
  - quantity tolerance % (default 0);
  - rate tolerance % (default 0);
  - ₹ amount to ignore (default 1);
  - GRN needed before billing (default on; turn it off where the bill itself is the receipt);
  - hold payment of exceptions (default on).

  Saving the settings matches every bill again.
- **When it runs**:
  - when VMT1 opens, for bills of the chosen dates that are new or changed since their last match;
  - when a payment is made against a bill.

  Exceptions are matched again each time, so a change in settings or a correction clears them.
- **Payment hold**:
  - An exception puts the bill on hold, with the issues as the reason.
  - A payment voucher with a line settling a held bill ("against" reference) is refused, with the reason.
  - When a later match clears the exception, the hold is released by itself, with the note "Matched now".
  - Anyone in purchase or accounts can also **hold a bill by hand**, with a reason.
- **Release**:
  - Only the owner or an accountant releases a hold, and must give a note, for example "debit note raised" or "rate agreed by mail".
  - The person who put a hold by hand cannot release it.
  - A released match hold stays released while the bill is unchanged. If the bill is edited, it is matched afresh and held again if it still fails.
- Every hold and release goes to the audit trail. Both lists export to Excel (CSV).

#### Not covered yet
- Payments "on account" (with no bill reference) to the supplier are not stopped. VMS-07 payment runs will leave held bills out of the proposal.
- GRN quantity in a different unit from the bill is compared as entered.

#### Tests
tests/vmsmatch.test.ts: vms04.rules, vms04.hold, vms04.manual.

<a id="f-vms-05"></a>

### 7.2.5 VMS-05 Tenders — In progress (75%)

_Single and two-envelope sealed tenders bid from the vendor portal; invite by name or approved category; EMD with MSE exemption; questions and corrigenda to all bidders; opening by one to three people after the opening time; technical then price evaluation; L1 with credit-adjusted cost; award to PO._ Phase 4.

**Where:** Vendors › Supplier Onboarding › `VON1` Supplier Applications · Vendors › Supplier Onboarding › `VRL1` Registration Links and Settings · Vendors › Compliance and Risk › `VCP1` Supplier Compliance · Vendors › Compliance and Risk › `VAL1` Approved Vendor List · Vendors › Invoices › `VIN2` Supplier Invoices · Vendors › Invoices › `VMT1` Three-Way Match · Vendors › Invoices › `VPH1` Payment Holds · Vendors › Tenders and Auctions › `VTN1` Tenders

**Still to prove:** tests.

#### What it does
- **Tender** (TND/0001...): title, scope, items with quantity and specification, terms, closing date and time for bids, opening time (not before closing), EMD amount, and how many people must open it (1, 2 or 3).
  - **Single envelope:** price only.
  - **Two-envelope:** technical criteria are answered first. Prices are opened only for bidders who are technically qualified. Needs at least one criterion.
- **Bidders**: suppliers invited by name, and on publishing, all suppliers approved for a chosen category (Approved Vendor List, VMS-02). Blocked suppliers are left out. A draft can be changed; once published it changes only through a corrigendum. Publishing needs the closing time at least an hour away.
- **EMD (bid security)**:
  - Micro and small enterprises (Udyam) are exempt, as in public procurement.
  - Others give the UTR or DD number with the bid.
  - Accounts marks the EMD received. Later it is refunded, forfeited (reason needed) or adjusted.
  - In a two-envelope tender a bidder cannot be qualified until its EMD is received. The winner's EMD cannot be marked refunded straight after the award: mark it adjusted, or refunded later.
- **Questions and corrigenda**:
  - Bidders ask questions until bids close. The answer goes to every bidder, without the asker's name.
  - A corrigendum goes to every bidder, and can move the closing time. The opening time moves by the same amount.
- **Sealed bid (supplier side)**:
  - The supplier answers the criteria, attaches a PDF, and gives a rate and delivery days for each line, plus freight, credit days, how long the price is valid, and the EMD reference.
  - It gets a receipt: SHA-256 of the bid and the time.
  - It can replace or withdraw its bid, or decline, until bids close. Nothing is accepted after the closing time.
- **Opening**:
  - Before the opening time, the buyer sees only who has bid and when.
  - From the opening time, each opener clicks Open. The envelope opens when the set number of different people have done so. Who opened and when is recorded.
  - Two-envelope: technical bids open first. Each bidder is marked qualified, or disqualified with a reason the bidder sees. Prices are opened only when every bidder has been evaluated.
- **Comparison**: the same as RFQs (SRC-02).
  - Landed cost = rates × quantity + freight + other charges.
  - "After credit" takes away 12% a year for the credit days offered.
  - Bids that quote every line are ranked L1, L2, ...
- **Award**:
  - Goes to a bidder whose price bid was opened. A reason is needed if it is not L1. The EMD must be received or exempt, and the price must still be valid.
  - Makes the purchase order (Numera's PO rules and approval apply), with the due date from the longest delivery days.
  - Lists the other bidders whose EMD should be refunded.
- **Supplier's view**: its own bid only, never others' prices; its result (awarded, not awarded, not qualified with the reason, cancelled).
- **Cancel**: any time before the award, with a reason the bidders see.
- Every step goes to the audit trail.

#### Not covered yet
- Sealing is by the application: bids are kept in the database and never sent to the buyer's screens before opening. They are not encrypted with the openers' keys (DSC-based encryption as on the GeM/CPPP portals).
- Tenders open to the public (suppliers not yet registered) go through supplier registration (VMS-01) first.

#### Tests
tests/vmstenders.test.ts: vms05.rules, vms05.tender, vms05.single.

<a id="f-vms-06"></a>

### 7.2.6 VMS-06 Reverse e-auctions — In progress (75%)

_Live reverse auctions from the vendor portal: ceiling, minimum decrement on own last bid, rank to bidder (lowest price only if allowed), ties by time, auto-extension against sniping, append-only bid history, start from a tender's qualified bidders, award at the winner's last rates to a PO._ Phase 4.

**Where:** Vendors › Supplier Onboarding › `VON1` Supplier Applications · Vendors › Supplier Onboarding › `VRL1` Registration Links and Settings · Vendors › Compliance and Risk › `VCP1` Supplier Compliance · Vendors › Compliance and Risk › `VAL1` Approved Vendor List · Vendors › Invoices › `VIN2` Supplier Invoices · Vendors › Invoices › `VMT1` Three-Way Match · Vendors › Invoices › `VPH1` Payment Holds · Vendors › Tenders and Auctions › `VTN1` Tenders

**Still to prove:** tests.

#### What it does
- **Auction** (AUC/0001...): items and quantities (the lot), ceiling (the highest lot total accepted), minimum decrement (% or ₹), start and end time (at least 10 minutes apart), auto-extension minutes and the most extensions, and whether bidders may see the lowest price.
- **After a tender**: an auction can follow a tender whose bids are opened. It takes the tender's lines and its qualified bidders (all bidders who bid, for a single-envelope tender). Awarding the auction also closes the tender as awarded.
- **Bidders**: at least two invited suppliers. Blocked suppliers are refused. Bidders can be added until it starts. Publishing needs a start time in the future.
- **Bidding** (supplier side, live):
  - The supplier enters a rate for each line. The lot total is rates × quantities.
  - The first bid must be at or below the ceiling. Each later bid must be at or below the bidder's own last bid less the minimum decrement.
  - The supplier sees a countdown, its rank (L1, L2...) out of the bidders who bid, its own bids, and the most it may bid next. If the buyer allows it, it also sees the lowest bid, never who made it.
  - The screen refreshes every 3 seconds. Bids are taken only between start and end.
- **Ranking**: each bidder's latest bid counts. Lowest total first. An equal total ranks behind the bid made earlier.
- **Auto-extension**: a bid in the last N minutes moves the end to N minutes after that bid, up to the most extensions set. This stops last-second sniping.
- **History**: every bid is kept with its time and who placed it. Bids cannot be changed or deleted, even in the database (trigger).
- **Buyer's board (VEA1)**: ranking with names, saving against the ceiling, bid history, and who has not bid. It refreshes every 3 seconds while live.
- **Award** after the end:
  - L1 by default; another bidder needs a reason.
  - Makes the purchase order at the winner's last rates.
  - Shows the saving against the ceiling.
- **Cancel**: before the award, with a reason the bidders see. Every step goes to the audit trail.

#### Tests
tests/vmsauctions.test.ts: vms06.rules, vms06.auction, vms06.tender.

<a id="f-vms-07"></a>

### 7.2.7 VMS-07 Payment runs — In progress (75%)

_Proposal of supplier bills due (MSME at most 45 days and first, overdue, due), held bills and blocked suppliers out, advances set off, cash limit; maker-checker approval makes one payment per supplier and the e-payment batch; supplier sees scheduled payments in the portal._ Phase 4.

**Where:** Vendors › Supplier Onboarding › `VON1` Supplier Applications · Vendors › Supplier Onboarding › `VRL1` Registration Links and Settings · Vendors › Compliance and Risk › `VCP1` Supplier Compliance · Vendors › Compliance and Risk › `VAL1` Approved Vendor List · Vendors › Invoices › `VIN2` Supplier Invoices · Vendors › Invoices › `VMT1` Three-Way Match · Vendors › Invoices › `VPH1` Payment Holds · Vendors › Tenders and Auctions › `VTN1` Tenders

**Still to prove:** tests.

#### What it does
- **Proposal**: every bill-wise supplier ledger (Sundry Creditors, or a party marked supplier) and its pending bills, as in bill-wise outstanding.
  - **Due date used**: the bill's own due date (or the bill date if none). For micro and small enterprises it is never later than 45 days from the bill date (MSMED Act s.15; also what s.43B(h) of the Income-tax Act looks at).
  - **Bills taken**: those due on or before "Bills due by".
  - **Order**: MSME bills first, then overdue bills, then bills falling due. Within each, the earliest due date comes first.
  - **Left out, with the reason**: bills on payment hold (VMS-04: three-way match exceptions or held by hand) and bills of blocked suppliers (VMS-02).
  - **Advances**: a supplier's unadjusted advances (references of type "advance") are set off against its bills, oldest first. Only the rest is paid in cash.
  - **Cash limit** (optional): bills are taken in the order above while the money lasts. The rest are left out as "over the cash limit". MSME bills come first.
- **Run** (PR/0001...): the proposal is saved for approval with the payment date, bank and mode (NEFT, RTGS, IMPS). Bills can be left out or put back while it is waiting. Held or blocked bills cannot be put back.
- **Approval (maker-checker)**: an owner or accountant other than the person who made the run approves it. Then:
  - one payment voucher is made per supplier. It settles each bill ("against" reference) and sets off the advance references, and the bank line carries the payment mode. The amounts are re-read at approval, so a bill paid in the meantime is not paid twice. If advances cover the bills fully, a journal is made instead.
  - Numera's payment approval rules (PLT-03) still apply: payments waiting there are listed and left out of the bank file.
  - one e-payment batch (ACC-21) is made with all the payments, ready as the bank's bulk-upload file. Beneficiary account and IFSC are checked there.
  - suppliers that could not be paid are listed with the reason (for example: blocked or held since the proposal).
- **Supplier's view**: in its portal login, under Payments, "Payments Scheduled" shows each bill in an approved run: the amount, advance set off, date, and status (with the bank, paid with UTR, returned).
- Every run and approval goes to the audit trail. The run exports to Excel (CSV).

#### Not covered yet
- TDS is deducted when the bill is booked (as Numera does now), not in the run.
- On-account payments (with no reference) are not set off: give them an "advance" reference to have them adjusted.

#### Tests
tests/vmspayruns.test.ts: vms07.rules, vms07.run.

<a id="f-vms-08"></a>

### 7.2.8 VMS-08 Early-payment discounts — In progress (75%)

_Dynamic discounting: supplier asks in the portal to be paid a bill early for a discount at the buyer's yearly rate for the days gained; held and blocked never offered; approval pays bill less discount, books discount income, e-payment batch; monthly budget; decline with reason._ Phase 4.

**Where:** Vendors › Supplier Onboarding › `VON1` Supplier Applications · Vendors › Supplier Onboarding › `VRL1` Registration Links and Settings · Vendors › Compliance and Risk › `VCP1` Supplier Compliance · Vendors › Compliance and Risk › `VAL1` Approved Vendor List · Vendors › Invoices › `VIN2` Supplier Invoices · Vendors › Invoices › `VMT1` Three-Way Match · Vendors › Invoices › `VPH1` Payment Holds · Vendors › Tenders and Auctions › `VTN1` Tenders

**Still to prove:** tests.

#### What it does
- **Settings** (owner or accountant):
  - switch it on or off;
  - yearly rate % (default 18);
  - the least number of days early (default 7);
  - optional monthly budget for money paid early;
  - the bank and mode (NEFT, RTGS, IMPS) to pay from;
  - the income ledger for the discount. If none is chosen, "Early Payment Discount" is made under Indirect Incomes when it is first used.
- **Supplier side**:
  - The supplier chooses the date it wants the money (today or later).
  - It sees each of its pending bills that is due at least the set number of days after that date, with the discount and what it would get:
    - **discount** = bill amount × yearly rate × days early ÷ 365, to the paisa;
    - for example, ₹1,00,000 paid 40 days early at 18% is ₹1,972.60.
  - Bills on payment hold (VMS-04), bills already asked for or paid, and all bills of a blocked supplier (VMS-02) are not offered.
  - It asks for a bill, and can withdraw the request until it is decided. A declined bill can be asked for again.
- **Buyer side** (owner or accountant): VED1 lists the requests. Each one can be:
  - **Paid early:**
    1. The bill is read again. If it is already paid, it is refused. If the asked date has passed, it is paid today and the discount is worked out again for the days actually gained. If it is no longer early enough, it is refused.
    2. One payment voucher settles the whole bill: Dr supplier (bill amount, against the bill), Cr bank (bill less discount, with the payment mode), Cr discount ledger (the discount).
    3. The monthly budget (bill less discount, by payment date) is checked.
    4. Payment approval rules (PLT-03) still apply. If no approval is needed, the payment goes into an e-payment batch (ACC-21) for the bank file.
  - **Declined:** a reason is needed, and the supplier sees it.
- **Summary**: requests waiting, money paid early, discount earned, average days early, budget left this month. The list exports to Excel (CSV).
- Every request and decision goes to the audit trail.

#### GST and income tax
- The discount is a cash discount given after the supply. The bill's taxable value and the buyer's ITC are not reduced (CGST Act s.15(3)(b) needs the discount to be agreed before the supply and linked to the invoice).
- The supplier may issue a financial credit note without GST.
- The discount is income of the buyer.

#### Tests
tests/vmsearlypay.test.ts: vms08.rules, vms08.flow.

<a id="f-vms-09"></a>

### 7.2.9 VMS-09 Supplier performance — In progress (75%)

_Scorecard per supplier from POs, GRNs, receipt inspections, matched bills and tenders (on time, in full, quality, price, response; weights 30/20/30/10/10, grades A-D); corrective action requests answered by the supplier in its portal, sent back or closed; announcements by category with read receipts; supplier sees its own score and debit notes._ Phase 4.

**Where:** Vendors › Supplier Onboarding › `VON1` Supplier Applications · Vendors › Supplier Onboarding › `VRL1` Registration Links and Settings · Vendors › Compliance and Risk › `VCP1` Supplier Compliance · Vendors › Compliance and Risk › `VAL1` Approved Vendor List · Vendors › Invoices › `VIN2` Supplier Invoices · Vendors › Invoices › `VMT1` Three-Way Match · Vendors › Invoices › `VPH1` Payment Holds · Vendors › Tenders and Auctions › `VTN1` Tenders

**Still to prove:** tests.

#### Scorecard (VSS1)
Worked out for any period (default: the last 12 months) from Numera's own records. Nothing is typed in by hand.

| Measure | Weight | How it is worked out |
|---|---|---|
| On time | 30 | Goods receipts (GRN) against a PO with a delivery date: share received on or before that date |
| In full | 20 | PO lines whose delivery date falls in the period (and has passed): share received in full by that date |
| Quality | 30 | Receipt inspections (MFG-07): quantity accepted ÷ quantity inspected |
| Price | 10 | Purchase bills matched to a PO (VMS-04): share without a rate above the PO rate |
| Response | 10 | Tenders (VMS-05) and RFQs (SRC-01) closed in the period: share answered |

- A measure with no data is left out, and the other weights are scaled up to 100.
- Grade: A 85 and above, B 70 and above, C 50 and above, else D.
- Clicking a supplier shows its late deliveries (GRN, PO, days late), rejections at inspection, and corrective action requests.
- Exports to Excel (CSV).

#### Corrective action requests (SCAR, VSC1)
1. A purchase user raises one from the scorecard: title, what went wrong, about (quality, delivery, price, other), a reference, and a reply-by date (default 14 days, not in the past). Numbered SCAR/0001 onwards.
2. The supplier answers from the vendor portal: root cause, corrective action, and the date it will be done. All three are needed.
3. The buyer then either **closes** it with a note on how the fix was checked, or **sends it back** with what is missing and a new reply date (default 7 days). The rounds are counted.
4. Only an answered request can be closed or sent back. Open requests past their date show as overdue.
- Every step goes to the audit trail.

#### Announcements (VSN1)
- Title, message, from and to dates; for all suppliers or only those approved in one category (VMS-02 Approved Vendor List).
- Shown on the supplier's portal home page while live. The supplier marks it read by clicking; the buyer sees how many suppliers read each one.
- Take Down ends it at once.

#### Supplier side (portal)
- **My Performance**: its own grade, score and each measure for the last 12 months; its corrective action requests with the answer form; debit notes we raised on it in the last year.

#### Not in this version
- Supplier comments on its score; weights set by the company; trend by quarter.

<a id="f-vms-10"></a>

### 7.2.10 VMS-10 Payables dashboard — In progress (75%)

_Accounts payable at a glance: owed, overdue, ageing by due date, cash needed by week, DPO, purchases and payments by month, top suppliers and spend by category, MSME 45-day bills at risk, payment holds, goods received not billed and billed before receipt, work waiting._ Phase 4.

**Where:** Vendors › Supplier Onboarding › `VON1` Supplier Applications · Vendors › Supplier Onboarding › `VRL1` Registration Links and Settings · Vendors › Compliance and Risk › `VCP1` Supplier Compliance · Vendors › Compliance and Risk › `VAL1` Approved Vendor List · Vendors › Invoices › `VIN2` Supplier Invoices · Vendors › Invoices › `VMT1` Three-Way Match · Vendors › Invoices › `VPH1` Payment Holds · Vendors › Tenders and Auctions › `VTN1` Tenders

**Still to prove:** tests.

#### What it shows (as on a chosen date, default today)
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
- **Billed before receipt**: the reverse, billed more than received.
- **Waiting for you**: supplier applications, supplier invoices to book, held bills, payment runs to approve, early-payment requests, corrective actions to check and overdue ones, each with a link.
- Everything exports to Excel (CSV).

#### Not in this version
- Drill-down from a figure to its bills (open AP01 or MSM1 for that); targets for DPO.

<a id="f-8"></a>

# 8 Helpdesk — 0 of 10 built

Menu groups: **Tickets** (HDT1, HDP1) · **Knowledge Base** (HKB1) · **Billing** (HPL1, HTB1) · **Timesheets** (TSG1, TSA1, TSU1) · **Reports** (HDA1) · **SLA and Automation** (HDS1, HDR1, HDK1, HDC1).

<a id="f-8-1"></a>

## 8.1 Helpdesk — 0 of 7 built

<a id="f-hdk-01"></a>

### 8.1.1 HDK-01 Helpdesk tickets and inbox — In progress (75%)

_Tickets from phone, e-mail, portal, WhatsApp and walk-ins; customer found from mobile or e-mail; views (mine, unassigned, overdue); replies, internal notes, what the customer said; merge; tags, category, team and agent; warranty or AMC cover from the serial; send an engineer (service ticket); customer balance, tickets and invoices on the ticket._ Phase 4.

**Where:** Helpdesk › Tickets › `HDT1` Ticket Inbox · Helpdesk › Tickets › `HDP1` Portal and Channels · Helpdesk › Knowledge Base › `HKB1` Articles · Helpdesk › Billing › `HPL1` Support Plans · Helpdesk › Billing › `HTB1` Time Billing · Helpdesk › Reports › `HDA1` Helpdesk Reports · Helpdesk › SLA and Automation › `HDS1` SLA Policies · Helpdesk › SLA and Automation › `HDR1` Rules

**Still to prove:** tests.

#### Logging a ticket
- Subject is required. Channel: phone, e-mail, portal, WhatsApp, web form, walk-in, other. Priority low, medium, high, urgent. Type question, incident, problem, service request, complaint.
- Customer: chosen, or found from the caller's mobile or e-mail (an earlier ticket from the same contact, else the e-mail / phone on the customer's ledger).
- Product and serial number: the service module works out the cover (under warranty, under AMC contract, or chargeable) and it is noted on the ticket.
- Numbered HD/0001 onwards (prefix can be changed in Teams and Working Hours). A ticket with an agent starts Open, else New.
- Rules (HDK-03) run first; then a team that assigns automatically picks the agent.

#### Working a ticket
- **Reply to customer** (customer sees it). The first reply stamps the first response; the agent who replies takes an unassigned ticket. After the reply the ticket goes to: waiting on customer (default), open, on hold or resolved.
- **Internal note**: only staff see it.
- **Customer said**: a call or e-mail from the customer. A waiting, on-hold or resolved ticket opens again and its SLA clock restarts.
- Change priority (due times worked out again), type, team, agent, customer, category, tags. Each change is written into the conversation.
- **Merge**: a duplicate goes into another open ticket of the same customer; its messages and tags move, it shows Merged.
- **Send Engineer**: opens a service ticket (Sales › Service › TKT1) for the same customer, product and serial, once only.
- Resolve needs a resolution note or an earlier reply. Closed tickets cannot be reopened (log a new one).
- The customer box shows the ledger balance, other tickets and the last five sales invoices.

#### Views
My tickets, unassigned, all open, overdue (first response or resolution past due, clock running), resolved, all. Search by number, subject, customer, contact or serial. Export to Excel (CSV).

#### Who
Owner, accountant and sales users, and any user who is a member of a helpdesk team, work on tickets. Others can only look.

<a id="f-hdk-02"></a>

### 8.1.2 HDK-02 SLA policies and working hours — In progress (75%)

_Working hours by weekday and holidays (or 24x7); SLA policies by priority for one customer, for AMC customers, or default; AMC response time honoured; clock stops while waiting on the customer and due times move on; first response and resolution breaches; escalation to team lead then second level; auto-close of resolved tickets._ Phase 4.

**Where:** Helpdesk › Tickets › `HDT1` Ticket Inbox · Helpdesk › Tickets › `HDP1` Portal and Channels · Helpdesk › Knowledge Base › `HKB1` Articles · Helpdesk › Billing › `HPL1` Support Plans · Helpdesk › Billing › `HTB1` Time Billing · Helpdesk › Reports › `HDA1` Helpdesk Reports · Helpdesk › SLA and Automation › `HDS1` SLA Policies · Helpdesk › SLA and Automation › `HDR1` Rules

**Still to prove:** tests.

#### Working hours
- From and to time for each weekday (India time); a day with no time is closed. Default Mon to Fri 09:30-18:30, Sat 09:30-14:00. Holidays by date. Or "open all hours" (24x7).
- SLA times count only in working hours: a 2-hour target given at 17:30 on Friday is due 10:30 on Saturday.

#### Policies
- Each policy gives first-response and resolution minutes for each priority. Resolution cannot be shorter than first response.
- Which policy: the customer's own, else the AMC customers' policy (if the ticket is under an AMC contract), else the default. With no policy: urgent 30 min / 4 h, high 1 h / 8 h, medium 4 h / 1 day, low 8 h / 2 days.
- An AMC contract's promised response hours win if they are sooner.

#### Clock stopped
- Waiting on customer and on hold stop the clock. When the ticket opens again, the working minutes it was stopped are added to both due times.

#### Breach and escalation (checked every 5 minutes)
- First response not given by its due time, or not resolved by its due time: flagged late, escalated to level 1 (the team's lead, else the agent). The note goes in the conversation.
- Still not resolved when overdue by half the time the ticket was given again: level 2 (the policy's second-level person, else the owner).
- Resolved after its due time is recorded as a resolution breach.
- Resolved tickets close by themselves after the set days (default 3; 0 = never).

<a id="f-hdk-03"></a>

### 8.1.3 HDK-03 Assignment, rules and canned replies — In progress (75%)

_Teams with round-robin or least-loaded assignment, members away skipped; rules on new ticket or customer reply (subject words, channel, priority, customer, e-mail domain) that set priority, type, category, team, agent, tags or add a note; canned replies with placeholders and use count._ Phase 4.

**Where:** Helpdesk › Tickets › `HDT1` Ticket Inbox · Helpdesk › Tickets › `HDP1` Portal and Channels · Helpdesk › Knowledge Base › `HKB1` Articles · Helpdesk › Billing › `HPL1` Support Plans · Helpdesk › Billing › `HTB1` Time Billing · Helpdesk › Reports › `HDA1` Helpdesk Reports · Helpdesk › SLA and Automation › `HDS1` SLA Policies · Helpdesk › SLA and Automation › `HDR1` Rules

**Still to prove:** tests.

#### Teams
- Members are company users (any role: being in a team makes them an agent). A member can be marked away.
- Assignment: manual; round robin (each active member in turn, by name); least loaded (fewest open tickets, then by name). Escalate-to person for SLA breaches.

#### Rules
- When: a ticket comes in, or the customer replies. Run top to bottom by order; each rule whose conditions all match does its actions; a later rule sees the earlier rule's changes.
- Conditions: subject or description, subject, channel, priority, type, category, customer, e-mail domain, cover; tests "contains any of" (comma-separated words), "is", "is not".
- Actions: set priority, set type, set category, send to team, assign to, add tag, add internal note. Each run is counted and noted on the ticket.

#### Canned replies
- Title, text, for all teams or one. Placeholders {customer} {contact} {number} {subject} {agent} {company} are filled when inserted into a reply. Most used first.

<a id="f-hdk-04"></a>

### 8.1.4 HDK-04 Help centre, customer ticket portal and channels — In progress (75%)

_Public help centre per company (published answers and a form to raise a ticket, bot trap, 5 an hour per contact); private links for customer contacts to follow, answer and mark solved their tickets (customer-wide or own e-mail/mobile, never internal notes); intake address for e-mail and WhatsApp providers (quoted ticket number or the contact's latest open WhatsApp ticket joins it, only from that ticket's contact); replies e-mailed through the company's mail server with a log._ Phase 4.

**Where:** Helpdesk › Tickets › `HDT1` Ticket Inbox · Helpdesk › Tickets › `HDP1` Portal and Channels · Helpdesk › Knowledge Base › `HKB1` Articles · Helpdesk › Billing › `HPL1` Support Plans · Helpdesk › Billing › `HTB1` Time Billing · Helpdesk › Reports › `HDA1` Helpdesk Reports · Helpdesk › SLA and Automation › `HDS1` SLA Policies · Helpdesk › SLA and Automation › `HDR1` Rules

**Still to prove:** tests.

#### Help centre (HLP1, public link #/help/…)
- Made in HDP1 (owner or accountant). A new link stops the old one. Can be switched off with the customer links.
- Shows published customer articles (HDK-05) with search, and a Raise a Ticket form: name, e-mail or 10-digit mobile (one needed), subject, details.
- Protection: a hidden field that bots fill is refused; at most 5 web tickets an hour from one e-mail or mobile.
- After sending, the customer gets the ticket number and their private link.

#### Customer links (HLM1, #/help-me/…)
- Made by an agent in HDP1 or with Portal Link on a ticket; also given after a help-centre ticket. Only a hash of the link is kept; links can be withdrawn.
- A link for a customer shows all that customer's tickets; without a customer, only tickets raised from its e-mail or mobile.
- The contact sees replies and their own messages, never internal notes or system lines. They can reply (a waiting or solved ticket opens again and its SLA clock restarts), mark it solved, or raise a new ticket (channel Portal).

#### E-mail and WhatsApp intake
- HDP1 makes an intake address (shown once). E-mail forwarding (inbound parse) or a WhatsApp provider posts JSON: channel, from, name, subject, text.
- E-mail: a subject quoting a ticket number (like [HD/0007]) from that ticket's own contact e-mail joins the ticket; otherwise a new ticket. Someone else quoting the number gets a new ticket.
- WhatsApp: a message from a mobile whose open (or just solved) ticket changed in the last 7 days joins it; otherwise a new ticket.
- Every message is listed under Messages Received with the result.

#### E-mail replies
- When switched on, each reply to the customer is e-mailed through the company's mail server (Settings › Email Settings) with subject "[HD/0001] subject". Sent or failed is noted on the ticket and logged.

<a id="f-hdk-05"></a>

### 8.1.5 HDK-05 Knowledge base — In progress (75%)

_Categories; articles in draft or published, for customers or staff only, with tags; search by words (title, tags, text); views and helpful votes from the help centre; answers suggested on a ticket from its words and used as a reply or note._ Phase 4.

**Where:** Helpdesk › Tickets › `HDT1` Ticket Inbox · Helpdesk › Tickets › `HDP1` Portal and Channels · Helpdesk › Knowledge Base › `HKB1` Articles · Helpdesk › Billing › `HPL1` Support Plans · Helpdesk › Billing › `HTB1` Time Billing · Helpdesk › Reports › `HDA1` Helpdesk Reports · Helpdesk › SLA and Automation › `HDS1` SLA Policies · Helpdesk › SLA and Automation › `HDR1` Rules

**Still to prove:** tests.

- Categories in order. Articles: title (unique), text, category, tags, draft or published, for customers and staff or staff only.
- Search matches words in the title (counts most), tags, then the text; common words are ignored.
- Help centre: only published customer articles; opening one counts a view; "Did this help?" Yes / No counted.
- On a ticket, published articles that fit its subject, first message and tags are suggested (staff-only ones too). Use puts the text into a reply, or into a note for a staff-only article.
- Agents (owner, accountant, sales, or helpdesk team members) write articles. Changes go to the audit trail.

<a id="f-hdk-06"></a>

### 8.1.6 HDK-06 Satisfaction ratings and helpdesk reports — In progress (75%)

_Rating link when a ticket is resolved (e-mailed, or sent by WhatsApp from the ticket), 1 to 5 stars and a comment, also from the customer's own page; low ratings noted on the ticket; reports by date range: volume by day, SLA kept for first response and resolution, median and average times in working hours, by agent, team, channel, priority and category, backlog ageing, satisfaction spread and comments, CSV export._ Phase 4.

**Where:** Helpdesk › Tickets › `HDT1` Ticket Inbox · Helpdesk › Tickets › `HDP1` Portal and Channels · Helpdesk › Knowledge Base › `HKB1` Articles · Helpdesk › Billing › `HPL1` Support Plans · Helpdesk › Billing › `HTB1` Time Billing · Helpdesk › Reports › `HDA1` Helpdesk Reports · Helpdesk › SLA and Automation › `HDS1` SLA Policies · Helpdesk › SLA and Automation › `HDR1` Rules

**Still to prove:** tests.

#### Ratings (CSAT)
- Switch: Portal and Channels (HDP1) › "Ask for a rating when a ticket is resolved" (on by default).
- When a ticket becomes Resolved, a one-ticket rating link is made (`#/rate/<token>`). With e-mail replies on and a contact e-mail, it is e-mailed with the ticket number in the subject. Links in e-mails use the app address saved from the browser when the settings are changed (or APP_URL).
- From a resolved or closed ticket, "Rating Link" makes a fresh link to send by WhatsApp or SMS; the earlier link stops working.
- The customer picks 1 to 5 stars (arrow keys work) and may add a comment. They can change it later. Ratings are taken for 30 days after the ticket was resolved, and only on resolved or closed tickets.
- A contact with a private link (HLM1) can rate their resolved tickets from that page too.
- Every rating adds a note to the ticket; 1 or 2 stars is marked "unhappy: follow up".
- The rating shows on the ticket header.

#### Reports (HDA1)
- Date range (default: the last 30 days, India time) by the day a ticket was raised; merged tickets left out.
- Tiles: tickets, resolved, backlog now (all open tickets), first response in SLA %, resolved in SLA %, median first response and resolution, satisfaction (average, % rating 4 or 5, number rated).
- SLA kept: first response before its due time and not flagged late; a ticket never answered but flagged late counts as a miss. Same for resolution.
- Times are in working hours from the helpdesk calendar (holidays and 24x7 respected); resolution time leaves out time waiting on the customer or on hold.
- Raised and resolved by day (bar chart).
- Breakdown by agent, team, channel, priority or category: tickets, open, resolved, SLA %, average times, satisfaction. Export CSV.
- Backlog ageing: open tickets by age (under 1 day, 1-3, 3-7, 7-14, over 14 days) and priority.
- What customers said: count of each star and the comments, lowest first.

#### Tests
`tests/helpdesk-csat.test.ts` (hdk06.calc, hdk06.flow).

<a id="f-hdk-07"></a>

### 8.1.7 HDK-07 Support plans and billing of ticket time — In progress (75%)

_Time logged on tickets into the shared timesheet; support plans with an allowance of hours or tickets per month, quarter, year or term, their own SLA and a rate above the allowance; new tickets join the plan; use per period; invoices for overage and for time-and-material customers at the hourly rate, marking time billed._ Phase 4.

**Where:** Helpdesk › Tickets › `HDT1` Ticket Inbox · Helpdesk › Tickets › `HDP1` Portal and Channels · Helpdesk › Knowledge Base › `HKB1` Articles · Helpdesk › Billing › `HPL1` Support Plans · Helpdesk › Billing › `HTB1` Time Billing · Helpdesk › Reports › `HDA1` Helpdesk Reports · Helpdesk › SLA and Automation › `HDS1` SLA Policies · Helpdesk › SLA and Automation › `HDR1` Rules

**Still to prove:** tests.

#### Time on tickets
- Agents log hours on a ticket: date (today by default, never in the future), hours (0.05 to 24), what was done, billable or not.
- The time goes into the same timesheet table as project time (no project, the ticket set). One person cannot log more than 24 hours on a day across projects and tickets.
- Project timesheet screens cannot change or remove ticket time. Billed time cannot be removed unless its invoice is cancelled. Only the owner or accountant can remove someone else's time.

#### Support plans
- A plan names a customer, an allowance of hours or tickets, a period (each month, quarter or year, or the whole term), from and to dates, an optional SLA, and a rate above the allowance (per hour or per ticket).
- A customer cannot have two active plans in overlapping dates.
- New tickets from the customer inside the plan's dates join the plan and take its SLA; a note says so. Open tickets of the customer join a new plan when it is made.
- Use: an hours plan counts billable hours logged on its tickets in each period; a tickets plan counts tickets raised in each period (merged ones left out). Periods run from the plan's start date, the last cut at its end date.
- Once a plan has bills, its customer, kind and period cannot change; end it and start a new one.

#### Billing (HTB1)
- Up to a date: for each plan, use above the allowance in each period, less what was billed before, at the plan's rate; for customers without a plan, unbilled billable ticket hours at the helpdesk hourly rate (time with no rate is shown at nil).
- Make Invoice raises one sales invoice per customer through the normal invoices screen rules (GST from the chosen service item). Plan bills are recorded per period, and ticket time is marked billed. Cancelling the invoice frees them to bill again.
- Billing settings: hourly rate and the service item on bills (owner or accountant).

#### Tests
`tests/helpdesk-plans.test.ts` (hdk07.calc, hdk07.flow).

<a id="f-8-2"></a>

## 8.2 Timesheets — 0 of 3 built

<a id="f-tsh-01"></a>

### 8.2.1 TSH-01 Weekly timesheet and timers — In progress (75%)

_Grid per person per week across projects and tasks, helpdesk tickets and activities; keyboard entry; 24 h a day and no future days; billed cells locked; running timer logs to the minute; shared with project and ticket billing._ Phase 4.

**Still to prove:** tests.

- One grid per person per week (Monday to Sunday). Each line is a project (with or without a task), a helpdesk ticket, or an activity such as a meeting, training or leave. The company sets its activities in TSA1.
- Projects are offered only when the Projects module is on, and tickets only when Helpdesk is on. Closed projects and merged tickets cannot take time.
- Cells take 0 to 24 hours in steps of 0.05 (3 minutes). A day cannot pass 24 hours, and future days cannot be filled.
- Arrow keys and Enter move between cells; Ctrl+S saves.
- Saving replaces that person's entries for a changed line and day with one entry, keeping the notes. Billed cells are locked. A line left out of the grid is cleared.
- Activities are never billable. Project and ticket time is billable unless marked otherwise.
- All time goes into the same timesheet as project billing and ticket billing (HDK-07), so it shows on the project and the ticket too.
- Timer: one running timer per person, on any line, with a note. Stop logs the time on the day it started, rounded to 3 minutes (at least 3 minutes, at most 24 hours). Starting a new timer stops and logs the old one; Discard drops it.
- The owner, accountant and the named approver can open anyone's week to read it.

Tests: `tests/timesheets.test.ts` (tsh01.calc, tsh01.flow).

<a id="f-tsh-02"></a>

### 8.2.2 TSH-02 Submit and approve timesheet weeks — In progress (75%)

_Submit a week; approver approves or sends back with a note; submitted and approved weeks locked across the grid, tickets and projects; not their own; who has not submitted last week; activities, expected hours and approver settings._ Phase 4.

**Still to prove:** tests.

- A person submits a week from its Friday on, if it has time. With approvals switched off, it is approved at once.
- A submitted or approved week is locked everywhere: the weekly grid, time on tickets, and project timesheets all refuse changes for that person and week.
- The owner, the accountant and the named approver see every week. They approve a submitted week, or send it back with a note saying what to correct; an approved week can be reopened the same way. Nobody but the owner approves their own week.
- A week sent back opens again for changes, and the person submits it again.
- "Last Week Not Done" lists people who logged time in the last 8 weeks and either have not submitted last week or logged fewer than the expected hours.
- Settings (owner or accountant): activities, expected hours a week (default 45), whether weeks need approval, and the approver.

Tests: `tests/timesheets.test.ts` (tsh02.flow).

<a id="f-tsh-03"></a>

### 8.2.3 TSH-03 Utilisation — In progress (75%)

_Available, logged, billable and non-billable hours per person, logged and utilisation %, by project, customer and activity, cost of time for owner and accountant, CSV._ Phase 4.

**Still to prove:** tests.

- Date range: the last 4 weeks to today by default, a year at most.
- Per person who logged time: available hours (expected hours a week × days ÷ 7), logged hours split into projects, tickets and activities, billable and non-billable hours, logged % and utilisation % (billable ÷ available). Utilisation is shown green from 70% and amber from 40%.
- Where the time went: hours and billable hours by project, by helpdesk customer and by activity, with the number of people.
- The cost of time (hours × each person's cost rate from Projects) is shown only to the owner and accountant.
- Only the owner, accountant and timesheet approver see this screen. Export CSV.

Tests: `tests/timesheets.test.ts` (tsh03.utilisation).

<a id="f-9"></a>

# 9 Marketing — 0 of 10 built

Menu groups: **Audience** (MKA1, MKL1, MKX1) · **Campaigns** (MKC1, MKT1) · **Automation** (MKJ1) · **Surveys and Forms** (MKV1, MKF1) · **Reports** (MKD1, MKM1) · **Setup** (MKP1, MKG1).

<a id="f-9-1"></a>

## 9.1 Marketing — 0 of 10 built

Module notes: `docs/marketing.md`.

<a id="f-mkt-01"></a>

### 9.1.1 MKT-01 Marketing audience: contacts, lists and segments — In progress (75%)

_Own contact list (one per email or mobile) brought in from CRM leads, customers in the books and contact persons, or imported from CSV with merge; tags; fixed lists; segments from rules including books data (bought in last N days, not bought for N days, sales in 365 days, amount owed, lead stage); works without CRM; switchable per company._ Phase 4.

**Where:** Marketing › Audience › `MKA1` Contacts · Marketing › Audience › `MKL1` Lists and Segments · Marketing › Audience › `MKX1` Do-Not-Contact List · Marketing › Campaigns › `MKC1` Campaigns · Marketing › Campaigns › `MKT1` Templates · Marketing › Automation › `MKJ1` Journeys · Marketing › Surveys and Forms › `MKV1` Surveys · Marketing › Surveys and Forms › `MKF1` Sign-up Forms

**Still to prove:** tests.

#### Contacts (MKA1)
- One contact per email and one per mobile. Mobiles are kept with the country code: 10 digits starting 6-9 get 91; a number with + keeps its code.
- Fields: name, firm, email, mobile, city, state code, language, birthday, anniversary, tags, note.
- **Bring In**: customers from the books (Sundry Debtors, or ledgers marked customer), CRM leads (tagged `lead`, its source, and `lost-lead` when lost) and contact persons. A person already there is filled in, never overwritten. Leads and contact persons need CRM switched on; customers do not.
- **Import**: CSV with a header row (name, firm, email, mobile/phone, city, state, tags, birthday). Same merge rule. Bad rows are listed with the reason and skipped. Tags and a fixed list can be given for all rows. Consent can be set for the rows only with a note of how they agreed.
- Tick contacts to add or remove a tag, or add them to a fixed list. Export to CSV.
- The contact panel shows consent per channel, sales in the last 365 days and last purchase date (when linked to a customer), the CRM lead stage, lists and every message sent.

#### Lists and segments (MKL1)
- **Fixed list**: holds the people put in it.
- **Segment**: rules, all must match, worked out each time it is used. Rules: city, state, firm, tag, came from, language, lead stage, consent per channel, has email, has mobile, is a customer, added in the last N days, birthday month, **last purchase within / more than N days ago, sales in the last 365 days at least / at most ₹, amount owed at least / at most ₹** (from posted sales vouchers and the ledger balance).
- Count Now shows how many match and the first names before saving.

#### Selling it alone
Marketing is a module of its own (key `marketing`): switched on or off per company in the Console. Without CRM it works on its own contacts and imports.

<a id="f-mkt-02"></a>

### 9.1.2 MKT-02 Consent and compliance — In progress (75%)

_Consent per channel (email, SMS, WhatsApp) with how and proof, append-only consent record (DPDP Act 2023); do-not-contact list kept after erasure as hashes; unsubscribe page and one-click unsubscribe for mail apps; STOP replies; export and erase on request; quiet hours for promotional messages (TRAI 10:00-21:00), weekly cap per person, DLT entity ID._ Phase 4.

**Where:** Marketing › Audience › `MKA1` Contacts · Marketing › Audience › `MKL1` Lists and Segments · Marketing › Audience › `MKX1` Do-Not-Contact List · Marketing › Campaigns › `MKC1` Campaigns · Marketing › Campaigns › `MKT1` Templates · Marketing › Automation › `MKJ1` Journeys · Marketing › Surveys and Forms › `MKV1` Surveys · Marketing › Surveys and Forms › `MKF1` Sign-up Forms

**Still to prove:** tests.

#### Consent (DPDP Act 2023)
- Each contact has consent per channel: Agreed, Opted out, or Not asked.
- Setting "Agreed" needs how they agreed (form, call, shop counter) and may carry proof. Every change is written to a consent record that cannot be changed or deleted (database guard).
- Opting out puts the address on the do-not-contact list for that channel. Agreeing again lifts it.
- Who gets what (used by campaigns from MKT-05): SMS and WhatsApp only to people who agreed (Meta requires opt-in; TRAI for promotional SMS). Email also to "Not asked" unless the setting "only to people who agreed" is on; never to "Opted out".

#### Do-not-contact list (MKX1)
- Reasons: unsubscribed, replied STOP, bounced, complained, erased, added by hand. Nothing is ever sent to these, even after a fresh import.
- Only addresses added by hand or bounced can be taken off; opt-outs only by the person agreeing again.

#### Unsubscribe (UNS1, no login)
- Every marketing email carries a personal link and the mail-app one-click header (RFC 8058). The page shows the company and the masked address, and lets the person stop email, SMS or WhatsApp.
- A reply that is one of the STOP words (default STOP, UNSUBSCRIBE, STOP ALL, UNSUB, बंद) stops that channel.

#### Data requests
- **Export Their Data**: everything held about the person (contact, lists, consent record, messages) as a file.
- **Erase**: type ERASE. The contact goes, message text is blanked, and the email and mobile stay on the do-not-contact list only as one-way codes, so they are never messaged again. The consent record stays without the link to the person.

#### Settings (MKG1)
- Sender name and postal address (email footer), quiet hours for promotional SMS and WhatsApp (default 21:00 to 10:00, TRAI allows 10 am to 9 pm), most messages a week per person (default 3), DLT entity ID, STOP words, double opt-in for sign-up forms.

<a id="f-mkt-03"></a>

### 9.1.3 MKT-03 Message templates — In progress (75%)

_Email from blocks (heading, text, button, image, line) with merge fields, sender address and unsubscribe footer; SMS with TRAI DLT template ID, header and part count (GSM/Unicode); WhatsApp templates as approved by Meta (name, language, category, buttons, approval state); preview with warnings; Hindi and regional languages._ Phase 4.

**Where:** Marketing › Audience › `MKA1` Contacts · Marketing › Audience › `MKL1` Lists and Segments · Marketing › Audience › `MKX1` Do-Not-Contact List · Marketing › Campaigns › `MKC1` Campaigns · Marketing › Campaigns › `MKT1` Templates · Marketing › Automation › `MKJ1` Journeys · Marketing › Surveys and Forms › `MKV1` Surveys · Marketing › Surveys and Forms › `MKF1` Sign-up Forms

**Still to prove:** tests.

- Merge fields: {{name}}, {{first_name}}, {{firm}}, {{city}}, {{email}}, {{phone}}, {{company}}, {{sender}}, {{unsubscribe_url}}. An unknown field is refused when saving.
- **Email**: subject, preview line, blocks (heading, text, button, image, line) moved up and down. Links must be https. Every email gets a footer with the sender, postal address and unsubscribe link, and a plain-text part.
- **SMS**: kind (promotional, service implicit, service explicit, transactional), header (promotional: 6 digits; others: 6 letters), DLT template ID (15-25 digits). Characters and parts are counted: GSM 160 / 153 per part, Unicode (Hindi etc.) 70 / 67. At most 6 parts. The text must match the DLT template word for word.
- **WhatsApp**: template name as approved by Meta (lower case, digits, _), category (marketing, utility, authentication), approval state, language, up to 3 buttons (quick reply or link). Fields fill {{1}}, {{2}}… in the order they appear.
- Preview for a sample person (or a chosen contact) with warnings: no postal address, SMS without DLT ID or header, missing DLT entity ID, WhatsApp template not approved.
- Templates can be put away (hidden, kept for old campaigns).

<a id="f-mkt-04"></a>

### 9.1.4 MKT-04 Sending services — In progress (75%)

_Email through the company mail server; SMS (MSG91, Gupshup, Kaleyra, Twilio) and WhatsApp (Meta Cloud API, Interakt, WATI, Gupshup) adapters with sealed keys; test mode by default (nothing sent, no cost); set-up check without sending; test send to yourself; delivery and read reports and STOP replies by webhook; message log with cost._ Phase 4.

**Where:** Marketing › Audience › `MKA1` Contacts · Marketing › Audience › `MKL1` Lists and Segments · Marketing › Audience › `MKX1` Do-Not-Contact List · Marketing › Campaigns › `MKC1` Campaigns · Marketing › Campaigns › `MKT1` Templates · Marketing › Automation › `MKJ1` Journeys · Marketing › Surveys and Forms › `MKV1` Surveys · Marketing › Surveys and Forms › `MKF1` Sign-up Forms

**Still to prove:** tests.

- **Test mode** is what every channel uses until a service is set up: messages are logged as sent, nothing leaves Numera, no cost.
- **Email**: the company's own mail server from Settings › Email Settings (no extra cost).
- **SMS**: MSG91, Gupshup Enterprise, Kaleyra, Twilio. **WhatsApp**: Meta Cloud API, Interakt, WATI, Gupshup. The company signs up with the provider itself and enters its keys; keys are kept locked (AES-GCM) and never shown again. Cost per message is entered for estimates.
- The first service of a channel becomes its default. A service can be switched off.
- **Check Set-up** lists what is missing without sending anything (sending costs money).
- **Send Test** (on a template) sends one message to your own email or mobile through the default service; at most 30 an hour.
- **Delivery reports and replies**: each service has its own link to give the provider as webhook. Sent → delivered → read never steps back. A STOP reply marks the person opted out on that channel.
- The provider calls follow each provider's published API; check against your account before the first live send.
- **Message Log** (MKM1): every message with channel, address, text, status, error and the service used. Export.

<a id="f-mkt-05"></a>

### 9.1.5 MKT-05 Campaigns — In progress (75%)

_One-off email, SMS or WhatsApp campaigns to lists and segments; schedule; batches; consent, opt-out, quiet hours and weekly cap applied per person with reasons; A/B test of subject or message; approval before large sends; cost estimate._ Phase 4.

**Where:** Marketing › Audience › `MKA1` Contacts · Marketing › Audience › `MKL1` Lists and Segments · Marketing › Audience › `MKX1` Do-Not-Contact List · Marketing › Campaigns › `MKC1` Campaigns · Marketing › Campaigns › `MKT1` Templates · Marketing › Automation › `MKJ1` Journeys · Marketing › Surveys and Forms › `MKV1` Surveys · Marketing › Surveys and Forms › `MKF1` Sign-up Forms

**Still to prove:** tests.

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

<a id="f-mkt-06"></a>

### 9.1.6 MKT-06 Tracking and attribution — In progress (75%)

_Email opens and clicks, delivered and read, bounces; leads created and sales invoices from recipients after the campaign; cost and return per campaign; contact timeline._ Phase 4.

**Where:** Marketing › Audience › `MKA1` Contacts · Marketing › Audience › `MKL1` Lists and Segments · Marketing › Audience › `MKX1` Do-Not-Contact List · Marketing › Campaigns › `MKC1` Campaigns · Marketing › Campaigns › `MKT1` Templates · Marketing › Automation › `MKJ1` Journeys · Marketing › Surveys and Forms › `MKV1` Surveys · Marketing › Surveys and Forms › `MKF1` Sign-up Forms

**Still to prove:** tests.

- **Opens**: every campaign email carries a 1×1 image (`/api/mkt-pub/o/<token>`); the first load marks it opened. Mail apps that block or pre-load images under- or over-count; this is said on the screen.
- **Clicks**: every link in an email goes through `/api/mkt-pub/c/<token>/<n>`, which records the click and sends the person on (302). Only the links the message was sent with can be used (no open redirect). WhatsApp and SMS use read and delivery reports.
- **Delivery reports** from the sending service move a message to delivered, read, failed or bounced. A bounced email marks the contact "bounced" and puts the address on the do-not-contact list.
- **Results**: sent, delivered %, opened %, clicked %, click-to-open, unsubscribed within 7 days, failed and bounced, reasons for not sending, provider errors, clicks per link, A/B versions side by side.
- **Leads**: CRM leads created within the counted days after a person's message with the same email or mobile (last 10 digits), or leads tagged with the chosen CRM campaign.
- **Sales after**: posted sales vouchers to recipients who are customers in the books, dated within the counted days (default 30) after their message. Cost = message cost + other cost; return = (sales - cost) / cost.
- **Recipients** list by status (sent, opened, clicked, failed, skipped…) with CSV export.
- With the Marketing module switched off, links still take people on but nothing is recorded.

<a id="f-mkt-07"></a>

### 9.1.7 MKT-07 Automation journeys — In progress (75%)

_Journeys started by new lead, lead stage, new customer, tag, form or survey answer, birthday, no purchase in N days; wait, send, branch on opened/clicked, tag, CRM task; ready-made journeys._ Phase 4.

**Where:** Marketing › Audience › `MKA1` Contacts · Marketing › Audience › `MKL1` Lists and Segments · Marketing › Audience › `MKX1` Do-Not-Contact List · Marketing › Campaigns › `MKC1` Campaigns · Marketing › Campaigns › `MKT1` Templates · Marketing › Automation › `MKJ1` Journeys · Marketing › Surveys and Forms › `MKV1` Surveys · Marketing › Surveys and Forms › `MKF1` Sign-up Forms

**Still to prove:** tests.

- **Starts when**: a new lead comes in, a lead moves to a stage, a new customer ledger is added, a contact gets a tag, the contact's birthday, no purchase for N days (7-730), by hand or from a list. (Form and survey triggers come with MKT-08/09.)
- Only leads, customers and tags from after the journey is switched on start it. Leads and customers are brought into the marketing contacts on their own.
- **Steps**: wait (days and hours), send a template, add or remove a tag, make a CRM task (call, visit… due in N days; only when CRM is on and the person is a lead or customer), move the lead to contacted, qualified or quoted (never reopens won or lost), branch on whether the last message was opened, clicked or read (forward only, so no loops), end here. At most 30 steps.
- **Ready-made**: welcome new leads, win back customers who stopped buying (90 days), birthday wishes, nurture qualified leads. They are added as drafts; choose the templates, then switch on.
- **Once or again**: without "may go through again" a person goes through once. Birthdays run once a year; lapsed customers again only after the same number of days. Tags start a person once.
- Messages from journeys follow the same consent, do-not-contact, quiet-hour and weekly-limit rules as campaigns.
- A running journey must be paused to change it; steps people are waiting on cannot be removed. A journey people have been through cannot be deleted (pause it).
- Each person's path is logged (what was done at each step); anyone can be taken off by hand.

<a id="f-mkt-08"></a>

### 9.1.8 MKT-08 Surveys and NPS — In progress (75%)

_Survey builder (text, choice, rating, NPS 0-10, yes/no), public link and send by campaign, one answer per person, results per question, NPS and CSAT, detractor follow-up task._ Phase 4.

**Where:** Marketing › Audience › `MKA1` Contacts · Marketing › Audience › `MKL1` Lists and Segments · Marketing › Audience › `MKX1` Do-Not-Contact List · Marketing › Campaigns › `MKC1` Campaigns · Marketing › Campaigns › `MKT1` Templates · Marketing › Automation › `MKJ1` Journeys · Marketing › Surveys and Forms › `MKV1` Surveys · Marketing › Surveys and Forms › `MKF1` Sign-up Forms

**Still to prove:** tests.

- **Kinds**: NPS (0-10, "would you recommend us"), satisfaction (1-5) or your own questions. Up to 20 questions: score 0-10, rating 1-5, pick one, pick any (2-12 choices), written answer; each can be "must be answered". `{{company}}` in a question shows the company name.
- **Status**: draft (link does not open), open, closed (page says closed; no answers). Optional closing date.
- **Links**: the plain link and its QR code take anonymous answers (at most 20 an hour from one network). The personal link for a campaign email (`…/#/survey/<token>.{{contact_key}}`) ties the answer to the contact; they see their first name and their earlier answers, and answering again changes their answer.
- **On a named answer (first time)**: the contact gets the chosen tag; a low score (NPS 0-6, rating 1-2) makes a CRM call task due tomorrow for the lead or customer (CRM on); journeys started by "answers a survey" (this one or any) begin.
- **Results**: number of answers and named answers, NPS = % promoters (9-10) - % detractors (0-6), spread of scores, average and % satisfied (4-5) for ratings, counts per choice, written answers with name and time. Export all answers to CSV.
- After answers exist the wording can change but not the kind, order or choices of questions (make a new survey). A survey with answers cannot be deleted; close it.
- With Marketing switched off the public page is not found.

<a id="f-mkt-09"></a>

### 9.1.9 MKT-09 Sign-up forms — In progress (75%)

_Public sign-up form with link, embed code and QR code; consent ticks per channel; double opt-in by email; spam guard._ Phase 4.

**Where:** Marketing › Audience › `MKA1` Contacts · Marketing › Audience › `MKL1` Lists and Segments · Marketing › Audience › `MKX1` Do-Not-Contact List · Marketing › Campaigns › `MKC1` Campaigns · Marketing › Campaigns › `MKT1` Templates · Marketing › Automation › `MKJ1` Journeys · Marketing › Surveys and Forms › `MKV1` Surveys · Marketing › Surveys and Forms › `MKF1` Sign-up Forms

**Still to prove:** tests.

- **Fields**: name (always), email, mobile, firm, city, birthday, message; each can be required. An email or a mobile must be asked.
- **Consent tick boxes** for email, SMS and/or WhatsApp, with the company's name in the words; a channel needs its address field. Nothing is ticked in advance. Standard words say how to stop and that consent is recorded; they can be changed.
- **Proof**: each ticked channel is logged as consent with source "form" and proof "Form "<name>", time, network <hash>"; the entry keeps the data, channels ticked and network hash (no raw IP).
- **Double opt-in** (on by default): email consent counts only after the person presses Confirm on the page linked from a confirmation email (opening the link alone does not confirm, as mail scanners open links). The link works for 7 days. The confirmation email is a service email through the company's email service (test mode by default).
- New people are added (or the person with the same email/mobile is filled in, never overwritten) with source "form", the form's tags and its fixed list. The message field goes into the contact's note.
- Journeys started by "fills a sign-up form" (this one or any) begin.
- **Robots**: a hidden field filled means nothing is saved. At most 10 sign-ups an hour from one network per form.
- **Share**: link, QR code for the counter, and an iframe code to paste on a website.
- A closed form refuses sign-ups. A form with sign-ups cannot be deleted (the consent proof stays); close it.

<a id="f-mkt-10"></a>

### 9.1.10 MKT-10 Marketing dashboard — In progress (55%)

_Sent, reached, opened, clicked, read, leads and revenue by channel and month; list growth and opt-outs; best time to send._ Phase 4.

**Where:** Marketing › Audience › `MKA1` Contacts · Marketing › Audience › `MKL1` Lists and Segments · Marketing › Audience › `MKX1` Do-Not-Contact List · Marketing › Campaigns › `MKC1` Campaigns · Marketing › Campaigns › `MKT1` Templates · Marketing › Automation › `MKJ1` Journeys · Marketing › Surveys and Forms › `MKV1` Surveys · Marketing › Surveys and Forms › `MKF1` Sign-up Forms

**Still to prove:** database, tests.

- Period: last 7, 30, 90 or 365 days.
- **Audience**: contacts and how many were added (by source), email-reachable (email ok, not opted out), SMS and WhatsApp agreed, customers and leads among them, form sign-ups (and not yet confirmed), opt-outs and bounces in the period.
- **Messages**: sent per channel (not test sends), delivered %, opened or read %, clicked %, failed, not sent (consent, limits), how many came from journeys, cost; sent per week.
- **Campaigns** launched in the period, best first by sales after them (posted sales to recipient customers within the campaign's counted days, from the books), with opens, clicks and cost (message cost + other cost). Enter opens Campaigns.
- **Journeys** switched on and people on them; **NPS** over all NPS surveys answered in the period.
- Totals: sent, spent, sales after campaigns.

<a id="f-10"></a>

# 10 WhatsApp — 0 of 10 built

Menu groups: **Inbox** (WAI1, WAB1) · **Commerce** (WAO1, WAP1, WAK1) · **Audience** (WAC1, WAT1) · **Automation** (WAU1) · **Reports** (WAD1, WAM1, WAX1) · **Setup** (WAS1).

<a id="f-10-1"></a>

## 10.1 WhatsApp — 0 of 10 built

Module notes: `docs/whatsapp.md`.

<a id="f-wa-01"></a>

### 10.1.1 WA-01 WhatsApp setup and numbers — In progress (75%)

_Meta Cloud API, Gupshup, Interakt and WATI numbers on the shared sending services (test mode by default), webhook link and verify token, quality and limit check, office hours, holidays, team assignment, module switch._ Phase 4.

**Where:** WhatsApp › Inbox › `WAI1` Team Inbox · WhatsApp › Inbox › `WAB1` Send and Broadcast · WhatsApp › Commerce › `WAO1` Chat Orders · WhatsApp › Commerce › `WAP1` Payment Links · WhatsApp › Commerce › `WAK1` Catalogue · WhatsApp › Audience › `WAC1` Opt-ins and Contacts · WhatsApp › Audience › `WAT1` WhatsApp Templates · WhatsApp › Automation › `WAU1` Auto-replies and Bot

**Still to prove:** tests.

- **Numbers** sit on Marketing's shared sending-service table (channel WhatsApp), so one number serves campaigns and the WhatsApp module. Providers: Meta Cloud API, Gupshup, Interakt, WATI, or Test (default). Secrets are sealed; test mode sends nothing out.
- **Webhook**: each number shows its link (`/api/wa-pub/hook/<token>`) and Meta verify token; Meta's GET challenge is answered only with the right token.
- **Health**: Check fetches quality rating and messaging limit (Meta); shown on WAS1 and the dashboard.
- **Settings**: office hours per day, holidays, welcome / away / menu text, what happens to an unknown number (lead, ticket or nothing), complaint words, assignment (round robin among chosen users), portal link days, rates, free service messages, monthly limit and alert %, payment link kind (UPI or Razorpay).
- Module key `whatsapp` (api `/api/wa`); switched off, every /api/wa call is refused and the webhook ignores WhatsApp traffic for the inbox.

<a id="f-wa-02"></a>

### 10.1.2 WA-02 WhatsApp templates with approval status — In progress (75%)

_Templates on the shared template table: category, header, footer, buttons, Meta rules checked, submit to Meta and sync status (draft, with Meta, approved, rejected, paused), starter set linked to purposes._ Phase 4.

**Where:** WhatsApp › Inbox › `WAI1` Team Inbox · WhatsApp › Inbox › `WAB1` Send and Broadcast · WhatsApp › Commerce › `WAO1` Chat Orders · WhatsApp › Commerce › `WAP1` Payment Links · WhatsApp › Commerce › `WAK1` Catalogue · WhatsApp › Audience › `WAC1` Opt-ins and Contacts · WhatsApp › Audience › `WAT1` WhatsApp Templates · WhatsApp › Automation › `WAU1` Auto-replies and Bot

**Still to prove:** tests.

- Templates live on Marketing's template table with WhatsApp fields: category (marketing, utility, authentication), header (none/text/document/image), body, footer, buttons.
- Meta rules checked before submit: body may not start or end with a {{field}}, at most 1,024 characters, fields become {{1}}..{{n}} for Meta.
- Status: draft → with Meta → approved / rejected (reason shown) / paused. Submit and Sync talk to Meta; in test mode the status can be set by hand. Editing an approved template sends it back to draft.
- **Purposes** (invoice, receipt, reminder, approval, payslip, OTP, order, payment, ticket, opt-in) each point to one template. A marketing template cannot serve a business purpose; OTP needs an authentication template. Starter set makes one template per purpose.

<a id="f-wa-03"></a>

### 10.1.3 WA-03 WhatsApp opt-in and opt-out — In progress (55%)

_STOP and START by reply, offers only to opted-in contacts, proof needed for staff opt-in, opt-in link and QR, consent log shared with Marketing._ Phase 4.

**Where:** WhatsApp › Inbox › `WAI1` Team Inbox · WhatsApp › Inbox › `WAB1` Send and Broadcast · WhatsApp › Commerce › `WAO1` Chat Orders · WhatsApp › Commerce › `WAP1` Payment Links · WhatsApp › Commerce › `WAK1` Catalogue · WhatsApp › Audience › `WAC1` Opt-ins and Contacts · WhatsApp › Audience › `WAT1` WhatsApp Templates · WhatsApp › Automation › `WAU1` Auto-replies and Bot

**Still to prove:** api, tests.

- Contacts and consent are Marketing's (one list for email, SMS and WhatsApp).
- A reply of STOP (or unsubscribe words) opts the contact out and is logged; START opts back in.
- Marketing templates go only to contacts who said yes; business messages (invoice, reminder) go unless the contact said no.
- Staff can mark yes only with proof (where and when the customer agreed). Opt-in link and QR open a chat that sends START.

<a id="f-wa-04"></a>

### 10.1.4 WA-04 One WhatsApp service for every module — In progress (75%)

_Send invoice with customer link, payment reminder (logged in RM01), payslip and month of payslips, approval with Approve/Reject buttons, OTP, broadcast to a list; buttons on invoice print, reminders, payslips and approvals._ Phase 4.

**Where:** WhatsApp › Inbox › `WAI1` Team Inbox · WhatsApp › Inbox › `WAB1` Send and Broadcast · WhatsApp › Commerce › `WAO1` Chat Orders · WhatsApp › Commerce › `WAP1` Payment Links · WhatsApp › Commerce › `WAK1` Catalogue · WhatsApp › Audience › `WAC1` Opt-ins and Contacts · WhatsApp › Audience › `WAT1` WhatsApp Templates · WhatsApp › Automation › `WAU1` Auto-replies and Bot

**Still to prove:** tests.

- All sends go through one service: it picks the number, checks consent, uses free text inside the 24-hour window and the approved template outside it, logs the message, costs it and updates the conversation.
- Invoice (with a customer portal link), receipt, payment reminder (entered in RM01 as sent by WhatsApp), payslip and a month of payslips, approval request with Approve / Reject buttons, OTP (6 digits, valid 10 minutes, 5 wrong tries, 5 codes an hour per number), any template to a number, broadcast to a list (count confirmed, at most 1,000).
- Buttons "Send on WhatsApp" show on invoice print, payment reminders, payslips and approvals only when the WhatsApp module is on.

<a id="f-wa-05"></a>

### 10.1.5 WA-05 Two-way team inbox — In progress (75%)

_Conversations with 24-hour window, reply, template outside the window, notes, assign (round robin), labels, resolve, customer 360 from the books, quick replies, keyboard first._ Phase 4.

**Where:** WhatsApp › Inbox › `WAI1` Team Inbox · WhatsApp › Inbox › `WAB1` Send and Broadcast · WhatsApp › Commerce › `WAO1` Chat Orders · WhatsApp › Commerce › `WAP1` Payment Links · WhatsApp › Commerce › `WAK1` Catalogue · WhatsApp › Audience › `WAC1` Opt-ins and Contacts · WhatsApp › Audience › `WAT1` WhatsApp Templates · WhatsApp › Automation › `WAU1` Auto-replies and Bot

**Still to prove:** tests.

- One conversation per number; the left list shows unread, assigned to me, open, labels. Arrow keys move, Enter opens, Ctrl+Enter sends, /shortcut Tab inserts a quick reply.
- Inside 24 hours of the customer's last message: free text. Outside: only a template (the box says so).
- Notes (not sent), assign, labels, resolve, link to a ledger. Right panel shows the customer from the books: balance, open invoices, orders, tickets.

<a id="f-wa-06"></a>

### 10.1.6 WA-06 Helpdesk and CRM routing — In progress (75%)

_Complaint words open a helpdesk ticket, agent replies go back on WhatsApp, unknown numbers become CRM leads, delivery and read status from the webhook._ Phase 4.

**Where:** WhatsApp › Inbox › `WAI1` Team Inbox · WhatsApp › Inbox › `WAB1` Send and Broadcast · WhatsApp › Commerce › `WAO1` Chat Orders · WhatsApp › Commerce › `WAP1` Payment Links · WhatsApp › Commerce › `WAK1` Catalogue · WhatsApp › Audience › `WAC1` Opt-ins and Contacts · WhatsApp › Audience › `WAT1` WhatsApp Templates · WhatsApp › Automation › `WAU1` Auto-replies and Bot

**Still to prove:** tests.

- A message with a complaint word opens a helpdesk ticket (Helpdesk on); later messages join the open ticket; an agent's reply on the ticket goes back on WhatsApp.
- An unknown number becomes a CRM lead or a ticket, as set in WAS1.
- Delivery and read status come from the webhook (Meta and the partners) and show on each message.

<a id="f-wa-07"></a>

### 10.1.7 WA-07 Chat orders and payment links — In progress (75%)

_Catalogue, ORDER messages to sales orders, UPI or Razorpay payment links, customer reports UTR, receipt voucher posted._ Phase 4.

**Where:** WhatsApp › Inbox › `WAI1` Team Inbox · WhatsApp › Inbox › `WAB1` Send and Broadcast · WhatsApp › Commerce › `WAO1` Chat Orders · WhatsApp › Commerce › `WAP1` Payment Links · WhatsApp › Commerce › `WAK1` Catalogue · WhatsApp › Audience › `WAC1` Opt-ins and Contacts · WhatsApp › Audience › `WAT1` WhatsApp Templates · WhatsApp › Automation › `WAU1` Auto-replies and Bot

**Still to prove:** tests.

- Catalogue: items with WhatsApp price and code; CATALOGUE sends the list.
- ORDER <code> <qty>, ... makes a chat order; staff turn it into a sales order or cancel it.
- Payment link: UPI (from sales.upi_id) or Razorpay; the customer's page shows amount and UPI QR, and they can report the UTR. Staff check and post a receipt voucher.

<a id="f-wa-08"></a>

### 10.1.8 WA-08 Cost per conversation — In progress (75%)

_Meta India rates by category, free service allowance, cost by purpose and month, monthly spend limit holds offers, alert._ Phase 4.

**Where:** WhatsApp › Inbox › `WAI1` Team Inbox · WhatsApp › Inbox › `WAB1` Send and Broadcast · WhatsApp › Commerce › `WAO1` Chat Orders · WhatsApp › Commerce › `WAP1` Payment Links · WhatsApp › Commerce › `WAK1` Catalogue · WhatsApp › Audience › `WAC1` Opt-ins and Contacts · WhatsApp › Audience › `WAT1` WhatsApp Templates · WhatsApp › Automation › `WAU1` Auto-replies and Bot

**Still to prove:** tests.

- Meta India rates by category (from 1 Oct 2026): marketing ₹0.8631, utility ₹0.115, authentication ₹0.115, service ₹0.115 after 1,000 free per number per month. Rates editable in WAS1.
- Cost by category, purpose and month; spend this month against the limit; at the limit marketing sends are held, business messages still go.

<a id="f-wa-09"></a>

### 10.1.9 WA-09 Auto-replies and bot — In progress (75%)

_Keyword rules: menu, balance, statement, last invoice, order status, catalogue, human hand-over; welcome and away messages; approvals by reply._ Phase 4.

**Where:** WhatsApp › Inbox › `WAI1` Team Inbox · WhatsApp › Inbox › `WAB1` Send and Broadcast · WhatsApp › Commerce › `WAO1` Chat Orders · WhatsApp › Commerce › `WAP1` Payment Links · WhatsApp › Commerce › `WAK1` Catalogue · WhatsApp › Audience › `WAC1` Opt-ins and Contacts · WhatsApp › Audience › `WAT1` WhatsApp Templates · WhatsApp › Automation › `WAU1` Auto-replies and Bot

**Still to prove:** tests.

- Keyword rules (exact, contains, starts with) with an action: reply text, menu, balance, statement, last invoice, order status, catalogue, hand over to a person.
- Balance, statement and invoices come from the books for the ledger matched by phone.
- Welcome on the first message, away message outside office hours (once in 12 hours).
- Approvers answer APPROVE / REJECT <code> or press the buttons; the decision is recorded as theirs.

<a id="f-wa-10"></a>

### 10.1.10 WA-10 WhatsApp dashboard and message log — In progress (75%)

_Messages in and out, delivered and read rates, orders, 14-day trend, spend alert, message log with filters and CSV._ Phase 4.

**Where:** WhatsApp › Inbox › `WAI1` Team Inbox · WhatsApp › Inbox › `WAB1` Send and Broadcast · WhatsApp › Commerce › `WAO1` Chat Orders · WhatsApp › Commerce › `WAP1` Payment Links · WhatsApp › Commerce › `WAK1` Catalogue · WhatsApp › Audience › `WAC1` Opt-ins and Contacts · WhatsApp › Audience › `WAT1` WhatsApp Templates · WhatsApp › Automation › `WAU1` Auto-replies and Bot

**Still to prove:** tests.

- Messages in and out, delivered and read rates, open chats, unread, orders and payments, 14-day trend, spend alert.
- Message log with filters (direction, status, purpose, dates) and CSV export.

<a id="f-11"></a>

# 11 Rental — 0 of 8 built

Menu groups: **Bookings** (RBK1, RAV1, RRQ1) · **Operations** (RDL1, RRN1) · **Billing** (RBL1, RDP1) · **Assets** (RIT1, RUN1, RST1) · **Reports** (RDB1, ROR1, RUT1).

<a id="f-11-1"></a>

## 11.1 Equipment rental — 0 of 8 built

Module notes: `docs/rental.md`.

<a id="f-rnt-01"></a>

### 11.1.1 RNT-01 Rental items, units and rates — In progress (75%)

_Rental catalogue of numbered units (hour meter, depot, cost, own or hired in from another firm) and counted bulk stock (props, plates); kits; SAC and GST rate of the goods; hour/day/week/month list rates and customer contract rates; cheapest mix of rates for a hire; minimum days; deposit per unit; units board with repair and retire; settings._ Phase 4.

**Where:** Rental › Bookings › `RBK1` Quotes and Bookings · Rental › Bookings › `RAV1` Availability Calendar · Rental › Bookings › `RRQ1` Hire Requests · Rental › Operations › `RDL1` Deliveries to Site · Rental › Operations › `RRN1` Returns and Inspection · Rental › Billing › `RBL1` Rent Bills · Rental › Billing › `RDP1` Security Deposits · Rental › Assets › `RIT1` Rental Items and Rates

**Still to prove:** tests.

#### What it does
- **Rental items** (owner, accountant or sales): name, code, category, unit, and how it is tracked:
  - **numbered units**: each machine has its own unit number, serial or engine number, depot, hour meter, cost, purchase date and asset code;
  - **counted quantity**: props, plates and pipes are hired by count from the quantity owned.
- **Rates**: by day, week and month, plus an extra-hour rate for machines with set hours a day (for example 8). At least one rate is needed.
- **Customer rates**: a customer's agreed rates replace the list rates for that customer.
- **Cheapest mix**: for a hire of N days Numera finds the cheapest mix of month (30 days), week and day rates. A week or month may cover fewer days when that is cheaper. Example: 23 days at ₹1,000 a day, ₹5,000 a week or ₹15,000 a month is charged one month (₹15,000).
- **Minimum hire** in days, **deposit per unit**, and **replacement value** (charged when one is lost, RNT-04).
- **Kits**: an item can take other items with it (a genset with a cable set). Booking the kit holds the parts too.
- **Units hired in** from another rental firm (cross-hire): supplier, monthly hire cost, and the date it goes back. After that date it is not counted as available.
- **Units Board**: every unit as available, on hire (customer, booking, site, due date), in repair or retired. A unit on hire cannot be sent to repair or retired until it comes back.
- **Settings**:
  - days a unit is kept back after a return (cleaning, checks);
  - month rate shared over the days of each calendar month, or over 30 days;
  - whether the day of return is charged (default yes: both days counted);
  - Sundays free;
  - late fee as a % of the day rate;
  - how many days a hold lasts;
  - the terms printed on the rental agreement.

#### GST
- Hire of goods without an operator is a supply of service: SAC 9973 (997313 construction machinery, 997314 office machines and computers, 997319 other machinery). Default 997319.
- It is taxed at the same rate as a sale of those goods. The item keeps that rate, default 18%.
- When first billed (RNT-06), a service item "Hire of ‹name›" with this SAC and rate is made in Items. Rent invoices use it.

#### Tests
tests/rent.test.ts: rnt01.rules, rnt01.flow.

<a id="f-rnt-02"></a>

### 11.1.2 RNT-02 Quotes, bookings and availability — In progress (75%)

_Quote to hold to confirmed booking; stock checked day by day with buffer days and kit parts; availability calendar; holds lapse after set days; site, contact, billing cycle, deposit and transport; KYC (GSTIN/PAN) and credit limit checks with owner override and reason; extend or shorten with re-check; cancel with reason._ Phase 4.

**Where:** Rental › Bookings › `RBK1` Quotes and Bookings · Rental › Bookings › `RAV1` Availability Calendar · Rental › Bookings › `RRQ1` Hire Requests · Rental › Operations › `RDL1` Deliveries to Site · Rental › Operations › `RRN1` Returns and Inspection · Rental › Billing › `RBL1` Rent Bills · Rental › Billing › `RDP1` Security Deposits · Rental › Assets › `RIT1` Rental Items and Rates

**Still to prove:** tests.

#### What it does
- **Quote**: customer, site name, address and contact, hire dates, billing (monthly, weekly or at the end of hire), transport charge, deposit and lines (item, quantity, rate per day, week or month).
  - A blank rate takes the customer's agreed rate, or else the list rate.
  - "Best Price" shows the cheapest mix for the dates and picks the single period that fits best.
  - The deposit, when left blank, is the deposit per unit × quantity.
  - The estimate is quantity × rate × days ÷ period length (week 7, month 30), plus transport.
  - A quote holds no stock.
- **Hold**: keeps the stock for the set number of days (default 3). It is checked first. When it lapses it holds nothing.
- **Confirm**: keeps the stock from the start date to the end date, plus the days kept back after return.
  - **Stock check**: free quantity day by day = owned (units not in repair or retired; hired-in units only until they go back; or quantity owned) less other holds and confirmed or running bookings. Goods still out on an overdue hire stay held until they come back. Kit parts count too. A shortage names the item, the day, what is free and which bookings hold it.
  - **Customer checks**: GSTIN or PAN on file (KYC); balance plus this hire within the credit limit, if one is set. Only an owner or accountant can confirm past a failed check, and must give a reason. It goes to the audit trail.
- **Change**: quotes, holds and confirmed bookings can be changed. Holds and confirmed bookings are checked again.
- **Change end date** (extend or shorten): stock is checked for the added days. A hire cannot end before goods last moved.
- **Cancel**: a reason is needed. Not possible once goods have gone out.
- **Availability Calendar**: free quantity of each item for each day, 2 weeks to 3 months, by category. Partly booked days are amber and none free is red. The bookings holding each item are listed.
- **Print Agreement**: booking, items, rates, estimate, deposit and your terms, with signature lines.
- The list shows quotes, holds, confirmed bookings, those starting in 7 days, goods on hire and overdue returns. It exports to Excel (CSV).

#### Tests
tests/rent.test.ts: rnt02.flow.

<a id="f-rnt-03"></a>

### 11.1.3 RNT-03 Deliveries to site — In progress (75%)

_Rental delivery challan (goods sent on hire, not a sale), units picked by number or scan, partial deliveries, transport charge, vehicle and driver, e-way bill number, received-by, unit swap mid-hire._ Phase 4.

**Where:** Rental › Bookings › `RBK1` Quotes and Bookings · Rental › Bookings › `RAV1` Availability Calendar · Rental › Bookings › `RRQ1` Hire Requests · Rental › Operations › `RDL1` Deliveries to Site · Rental › Operations › `RRN1` Returns and Inspection · Rental › Billing › `RBL1` Rent Bills · Rental › Billing › `RDP1` Security Deposits · Rental › Assets › `RIT1` Rental Items and Rates

**Still to prove:** tests.

#### What it does
- **To Send** lists confirmed and running bookings with what is still to go, and marks those whose start date has come.
- **Delivery challan** (RDC/0001…), owner, accountant or sales. It can be made only:
  - for a confirmed or running booking;
  - dated within the hire (to send earlier, change the booking's start date; to send after the end, extend the hire first).
- Each challan records the vehicle, driver, e-way bill number (12 digits), transport charge, who received the goods and a note.
- **Numbered units** are picked one by one from the free units of that item. A unit in repair, retired, already on hire, or a hired-in unit past its return date is refused. The hour meter is noted when the unit goes out, and the unit shows as on hire on the Units Board.
- **Counted stock** goes by quantity, in one go or in parts. The total out can never be more than booked.
- The first challan makes the booking **On Hire**. Rent runs from the day each lot goes out (RNT-06).
- **Print**: the challan shows our GSTIN, the hirer, the site, items with SAC, unit and serial numbers, quantities and the value of the goods (replacement value). It states that the goods remain ours and are sent on hire till the end date.

#### GST and e-way bill
- Goods sent for hire are not sold. A delivery challan is used (CGST Rules, rule 55, for movement other than by way of supply), and no tax invoice is raised for the goods. Rent is invoiced as a service (RNT-06).
- An e-way bill is needed when the value of the goods moved is over ₹50,000. The challan warns when the value is over that and no e-way bill number is given.

#### Tests
tests/rent.test.ts: rnt03.flow.

<a id="f-rnt-04"></a>

### 11.1.4 RNT-04 Returns and inspection — In progress (75%)

_Partial returns; condition (OK, cleaning, damaged, missing); damage and shortage charges at replacement value; late return fees; hour meter in and out with extra hours; unit to repair._ Phase 4.

**Where:** Rental › Bookings › `RBK1` Quotes and Bookings · Rental › Bookings › `RAV1` Availability Calendar · Rental › Bookings › `RRQ1` Hire Requests · Rental › Operations › `RDL1` Deliveries to Site · Rental › Operations › `RRN1` Returns and Inspection · Rental › Billing › `RBL1` Rent Bills · Rental › Billing › `RDP1` Security Deposits · Rental › Assets › `RIT1` Rental Items and Rates

**Still to prove:** tests.

#### What it does
- **On Hire** lists bookings with goods out, the due date and the days late.
- **Return note** (RRN/0001…):
  - Dated today or earlier, never before the goods first went out.
  - In part or in full. It can never take back more than is out.
  - **Numbered units**: each unit ticked back with its hour meter. The meter cannot be lower than when the unit went out. The hours used are kept for billing extra hours (RNT-06).
  - **Condition**: OK, needs cleaning, damaged or missing. A damaged item needs a note of what is wrong. A counted line can be split, for example 150 OK and 10 missing.
  - **Charges**: missing goods are charged at the replacement value × quantity unless another charge is typed. Damage is charged as typed.
  - **Units**: a damaged unit goes to repair, with the note. A missing unit is retired as "Lost on hire ‹booking›". Others become available again.
  - When everything is back the booking becomes **Returned**. The days late are shown (return date after the agreed end).
- **Swap a unit**: a unit that breaks on site comes back (meter, condition, reason) and a free unit of the same item goes out the same day, as a return note and a challan marked swap. The swap day is charged once.
- Return notes print with condition, notes and charges. Lists export to Excel (CSV).

#### Tests
tests/rent.test.ts: rnt04.flow.

<a id="f-rnt-05"></a>

### 11.1.5 RNT-05 Security deposits — In progress (75%)

_Deposit received to Rental Security Deposits (a liability); adjusted against rent and charges; refund of the balance; advance rent._ Phase 4.

**Where:** Rental › Bookings › `RBK1` Quotes and Bookings · Rental › Bookings › `RAV1` Availability Calendar · Rental › Bookings › `RRQ1` Hire Requests · Rental › Operations › `RDL1` Deliveries to Site · Rental › Operations › `RRN1` Returns and Inspection · Rental › Billing › `RBL1` Rent Bills · Rental › Billing › `RDP1` Security Deposits · Rental › Assets › `RIT1` Rental Items and Rates

**Still to prove:** tests.

#### What it does
- A security deposit is money owed back to the hirer, not income. It is kept in the ledger **Rental Security Deposits** under Current Liabilities (made on first use).
- **Deposits** lists each booking with the deposit asked, received, set off, refunded and still held.
- For each booking:
  - **Received**: a receipt voucher, bank or cash Dr, Rental Security Deposits Cr.
  - **Set off**: a journal, Rental Security Deposits Dr, customer Cr. It is matched against that booking's unpaid rent invoices, oldest first. Anything left over goes on account. It is refused when the booking has no unpaid rent invoice.
  - **Refunded**: a payment voucher, Rental Security Deposits Dr, bank or cash Cr.
- The amount held never goes below zero. A set-off or refund larger than the amount held is refused.
- Cancelled bookings take no deposit entries.
- A returned booking is **Closed** once its final rent bill is made and no deposit is held.
- Every entry is audited. Entries need accounts edit rights.

#### Tests
tests/rent.test.ts: rnt05.flow.

<a id="f-rnt-06"></a>

### 11.1.6 RNT-06 Rent billing with GST — In progress (75%)

_Monthly, weekly or end-of-hire bills from the day-wise running hire (each delivery and return changes the rent from that day), pro-rata, Sundays free option, transport, damage and late charges, as a sales invoice of the hire service (SAC 9973, GST at the rate of the goods), e-invoice ready._ Phase 4.

**Where:** Rental › Bookings › `RBK1` Quotes and Bookings · Rental › Bookings › `RAV1` Availability Calendar · Rental › Bookings › `RRQ1` Hire Requests · Rental › Operations › `RDL1` Deliveries to Site · Rental › Operations › `RRN1` Returns and Inspection · Rental › Billing › `RBL1` Rent Bills · Rental › Billing › `RDP1` Security Deposits · Rental › Assets › `RIT1` Rental Items and Rates

**Still to prove:** tests.

#### What it does
- Rent runs **day by day** from the movements. Each delivery and return changes the quantity on hire from that day.
- Settings decide three things:
  - whether the return day is charged;
  - whether Sundays are free;
  - how a month rate becomes a day rate: calendar days of the month, or 30 days.
- **Billing cycle** per booking: monthly (calendar month), weekly, or once at the end of hire.
  - While goods are still out, only whole periods are billed.
  - An end-of-hire booking is billed once everything is back.
  - The last bill runs to the last return day.
- Bills never overlap: the next one starts the day after the last. Rent can be billed up to today, not later.
- **Each bill is a sales invoice** in the books:
  - One line per booking line for the "Hire of ‹item›" service, with SAC 9973xx and GST at the rate of the goods.
  - The description shows the dates, unit-days and rate.
  - Further lines for:
    - extra meter hours above the hours a day included;
    - the late return fee (setting: % of the day rate per day late, 0 = off, the default);
    - damage and shortage charges from the return notes;
    - the minimum hire top-up, on the last bill only.
  - Transport is billed as a charge to **Transport Charges Collected**: the booking's quote on the first bill, and challan transport in the window.
  - The invoice follows the usual GST rules (CGST+SGST or IGST by place of supply) and is ready for e-invoice.
- **Preview** shows what a bill would contain before it is posted.
- **Bill run** makes every bill due up to a date, for all bookings.
- The **To bill** list shows bookings with rent waiting. **Bills** lists invoices made, with their periods.

#### Tests
tests/rent.test.ts: rnt06.flow.

<a id="f-rnt-07"></a>

### 11.1.7 RNT-07 Rental dashboard and reports — In progress (75%)

_On-rent register, overdue returns, material at each site by customer, utilisation %, revenue and ROI per unit, idle units, hired-in units due back._ Phase 4.

**Where:** Rental › Bookings › `RBK1` Quotes and Bookings · Rental › Bookings › `RAV1` Availability Calendar · Rental › Bookings › `RRQ1` Hire Requests · Rental › Operations › `RDL1` Deliveries to Site · Rental › Operations › `RRN1` Returns and Inspection · Rental › Billing › `RBL1` Rent Bills · Rental › Billing › `RDP1` Security Deposits · Rental › Assets › `RIT1` Rental Items and Rates

**Still to prove:** tests.

All three screens are read-only. They are worked out from the challans and return notes, the units board and the rent bills.

#### RDB1 Rental Dashboard
- **Units on hire**: units out of the fleet (retired units are left out), as a % today and over the last 30 days.
- **Bookings**: on hire, and confirmed or on hold.
- **Rent to bill**: what a bill run up to today would make.
- **Billed this month**: by invoice date, before GST.
- **Deposits held**.
- **Lists to act on** (Enter opens the screen that deals with each):
  - late returns (goods out past the agreed end date, with days late);
  - due back in 7 days;
  - to send out in 7 days;
  - hired-in units to send back to their supplier by their return date (past dates are shown in red);
  - units in repair;
  - counted stock on hire against the quantity owned.
- **Rent billed by month**: the last 6 months.

#### ROR1 On-Rent Register
- Material at each customer's site on a chosen date (today or earlier): quantity and unit numbers out, out since, days on site, agreed end, days late and replacement value.
- Goods returned on the date count as back.
- Grouped by customer and site. It can be filtered by customer, or to late hires only.
- Exports to Excel (CSV).

#### RUT1 Utilisation and ROI
- For a period (up to two years, ending today at the latest):
  - **By item**: days on hire over capacity. For numbered units, capacity is each unit's days owned in the period, counted from purchase or from its first hire if that is earlier, until retired. For counted stock it is the quantity owned × days.
  - **Rent billed**: each bill's rent, hours, late, damage and minimum lines are spread evenly over the days of the bill; transport is left out. The screen also shows rent per day on hire.
  - **By unit**: the item's rent is shared over its units by their days on hire.
    - **Return on cost** = rent billed ÷ unit cost.
    - **Yearly return** scales that to 365 days.
    - Hired-in units show the hire paid (monthly hire cost × days ÷ 30) and the margin.
  - **Idle units**: available units not out for the chosen number of days or more.
- Exports to Excel (CSV).

#### Tests
tests/rent.test.ts: rnt07.flow.

<a id="f-rnt-08"></a>

### 11.1.8 RNT-08 Customer self-service and phone — In progress (75%)

_Customer booking request page with live availability, customer portal tab for hires and pickup requests, phone cards for drivers (deliver, return, photos)._ Phase 4.

**Where:** Rental › Bookings › `RBK1` Quotes and Bookings · Rental › Bookings › `RAV1` Availability Calendar · Rental › Bookings › `RRQ1` Hire Requests · Rental › Operations › `RDL1` Deliveries to Site · Rental › Operations › `RRN1` Returns and Inspection · Rental › Billing › `RBL1` Rent Bills · Rental › Billing › `RDP1` Security Deposits · Rental › Assets › `RIT1` Rental Items and Rates

**Still to prove:** tests.

#### Public booking page (RBP1, #/rent-book/‹key›)
- Opened and closed from RRQ1. The welcome text is set there too. **New Link** makes a new key, and the old link stops working.
- Shows active rental items that have a list rate: day, week and month rates before GST, the GST rate, the minimum days and the deposit for each.
- **Live check**: for the dates asked it shows whether each item is free. This uses the same day-by-day stock check as bookings, with buffer days and kit parts. It also shows the estimate (the cheapest mix of rates) and the deposit.
  - The hire cannot start before today or more than a year ahead.
- **Request**: name, mobile (10 digits), e-mail, GSTIN (with the check digit verified) or state, site and site address, note, and acceptance of the hire terms when the company has terms.
  - Bots are stopped by a hidden field and by a limit of 30 requests an hour.
  - Each request gets a number, RRQ/0001.

#### Customer portal (CPT1, the private link of SAL-13)
- **Equipment on Hire** shows each hire: items with quantity on site now and unit numbers, dates, days past the end, deposit held and rent bills.
- The customer can ask to:
  - **pick up** goods on a date (today or later);
  - **extend** a hire to a later end date;
  - **hire more** (dates and items).
- Only one open pickup or extension per hire. A request still with the team can be withdrawn.
- The customer sees the status and the team's reply.

#### RRQ1 Hire Requests (team)
- New, done, declined and withdrawn requests, with counts.
- **Make Quote** (booking requests): for a customer chosen from the list, or a new customer made from the request (name, GSTIN, state, contact).
  - The dates move to today if the request waited past its start; the team may change them.
  - Each line is priced at the longest whole period the hire covers: month for 30 days or more, week for 7 or more, else day. Contract rates of an existing customer apply.
  - Billing is monthly for 30 days or more, else at the end.
  - The quote then follows the usual checks: KYC, credit and stock on hold or confirm.
- **Mark Done** (pickup or extension, after acting on the booking) and **Decline** both need a reply, which the customer sees.

#### Phone Hire tab (MHR1, store role)
- Shows pickups asked, goods to deliver in the next two days (with a map link to the site), and goods on site (with days late).
- **Deliver**: pick free units by number, or give a quantity, plus vehicle, driver and received-by. This makes the challan.
- **Take Back**: tick units with the hour meter and condition, or give a quantity and condition. This makes the return note.
- Entries made with no signal are kept on the phone and sent when the signal is back.
- The yard (store role) may now make challans and return notes; before this, only owner, accountant and sales could.

#### Module switch
- With the rental module off for the company, the public page and the portal's hires answer "not open" (404) and show nothing.

#### Tests
tests/rent.test.ts: rnt08.flow.

<a id="f-12"></a>

# 12 eCommerce — 0 of 10 built

Menu groups: **Overview** (EDB1) · **Channels** (ECH1, ESK1, EST1) · **Orders** (EOR1, ERT1) · **Payments** (ESE1, ERC1) · **Tax** (ETC1).

<a id="f-12-1"></a>

## 12.1 eCommerce sync — 0 of 10 built

Module notes: `docs/ecommerce.md`.

<a id="f-ecm-01"></a>

### 12.1.1 ECM-01 Channels and connectors — In progress (75%)

_Amazon, Flipkart, Meesho, Shopify, WooCommerce or any other channel, each in test mode (built-in sample adapter), report upload or live API (keys kept on the server, never sent back); operator GSTIN and TAN; receivable ledger made per channel; bank, godown, stock buffer, rate card, payout days; connection check._ Phase 4.

**Where:** eCommerce › Overview › `EDB1` eCommerce Dashboard · eCommerce › Channels › `ECH1` Channels and Sync · eCommerce › Channels › `ESK1` Listings and SKU Mapping · eCommerce › Channels › `EST1` Stock to Channels · eCommerce › Orders › `EOR1` Channel Orders · eCommerce › Orders › `ERT1` Returns and RTO · eCommerce › Payments › `ESE1` Settlements · eCommerce › Payments › `ERC1` Payment Reconciliation

**Still to prove:** tests.

#### What it does
- Amazon, Flipkart, Meesho, Shopify, WooCommerce or any other channel, each in test mode (built-in sample adapter), report upload or live API (keys kept on the server, never sent back).
- Operator GSTIN and TAN.
- Receivable ledger made per channel.
- Bank, godown, stock buffer, rate card, payout days.
- Connection check.

#### Data and API
- Tables: ecom_channel, ecom_sync_log.
- API: GET /api/ecom/lists, GET /api/ecom/channels, POST /api/ecom/channels, PUT /api/ecom/channels/:id, POST /api/ecom/channels/:id/check.
- Tests: tests/ecom.test.ts (ecom02).

#### Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

#### Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.

<a id="f-ecm-02"></a>

### 12.1.2 ECM-02 Listings and SKU mapping — In progress (75%)

_Channel SKU to item: single item, pack of n, or combo of several items; SKUs added from orders or the listing report; auto-map by item code or name; GST filled in on waiting orders once a SKU is mapped._ Phase 4.

**Where:** eCommerce › Overview › `EDB1` eCommerce Dashboard · eCommerce › Channels › `ECH1` Channels and Sync · eCommerce › Channels › `ESK1` Listings and SKU Mapping · eCommerce › Channels › `EST1` Stock to Channels · eCommerce › Orders › `EOR1` Channel Orders · eCommerce › Orders › `ERT1` Returns and RTO · eCommerce › Payments › `ESE1` Settlements · eCommerce › Payments › `ERC1` Payment Reconciliation

**Still to prove:** tests.

#### What it does
- Channel SKU to item: single item, pack of n, or combo of several items.
- SKUs added from orders or the listing report.
- Auto-map by item code or name.
- GST filled in on waiting orders once a SKU is mapped.

#### Data and API
- Tables: ecom_listing.
- API: GET /api/ecom/listings, POST /api/ecom/listings, PUT /api/ecom/listings/:id, DELETE /api/ecom/listings/:id, POST /api/ecom/listings/automap, POST /api/ecom/listings/import.
- Tests: tests/ecom.test.ts (ecom02).

#### Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

#### Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.

<a id="f-ecm-03"></a>

### 12.1.3 ECM-03 Channel orders to GST invoices — In progress (75%)

_Orders pulled in test mode or read from Amazon, Flipkart, Meesho, Shopify and WooCommerce order reports; statuses move forward only; GST split from prices that include it; one B2C sales invoice per shipped order to the channel receivable, place of supply from the ship-to state; combos split by sale rate; bulk posting; cancelled and RTO orders are not sales._ Phase 4.

**Where:** eCommerce › Overview › `EDB1` eCommerce Dashboard · eCommerce › Channels › `ECH1` Channels and Sync · eCommerce › Channels › `ESK1` Listings and SKU Mapping · eCommerce › Channels › `EST1` Stock to Channels · eCommerce › Orders › `EOR1` Channel Orders · eCommerce › Orders › `ERT1` Returns and RTO · eCommerce › Payments › `ESE1` Settlements · eCommerce › Payments › `ERC1` Payment Reconciliation

**Still to prove:** tests.

#### What it does
- Orders pulled in test mode or read from Amazon, Flipkart, Meesho, Shopify and WooCommerce order reports.
- Statuses move forward only.
- GST split from prices that include it.
- One B2C sales invoice per shipped order to the channel receivable, place of supply from the ship-to state.
- Combos split by sale rate.
- Bulk posting.
- Cancelled and RTO orders are not sales.

#### Data and API
- Tables: ecom_order, ecom_order_line.
- API: GET /api/ecom/orders, GET /api/ecom/orders/:id, POST /api/ecom/orders/import, PUT /api/ecom/orders/:id/status, POST /api/ecom/orders/:id/post, POST /api/ecom/orders/post.
- Tests: tests/ecom.test.ts (ecom03).

#### Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

#### Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.

<a id="f-ecm-04"></a>

### 12.1.4 ECM-04 Stock to channels — In progress (75%)

_Available to sell per SKU = stock on hand less units on orders not yet invoiced, less the channel buffer (% and units), in whole packs; combos limited by their scarcest item; push in test mode or a stock file in upload mode; shows where the channel differs._ Phase 4.

**Where:** eCommerce › Overview › `EDB1` eCommerce Dashboard · eCommerce › Channels › `ECH1` Channels and Sync · eCommerce › Channels › `ESK1` Listings and SKU Mapping · eCommerce › Channels › `EST1` Stock to Channels · eCommerce › Orders › `EOR1` Channel Orders · eCommerce › Orders › `ERT1` Returns and RTO · eCommerce › Payments › `ESE1` Settlements · eCommerce › Payments › `ERC1` Payment Reconciliation

**Still to prove:** tests.

#### What it does
- Available to sell per SKU = stock on hand less units on orders not yet invoiced, less the channel buffer (% and units), in whole packs.
- Combos limited by their scarcest item.
- Push in test mode or a stock file in upload mode.
- Shows where the channel differs.

#### Data and API
- Tables: ecom_listing.
- API: GET /api/ecom/stock, POST /api/ecom/stock/push.
- Tests: tests/ecom.test.ts (ecom04).

#### Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

#### Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.

<a id="f-ecm-05"></a>

### 12.1.5 ECM-05 Returns and RTO — In progress (75%)

_Customer returns and RTO against an order; on receipt a credit note against the invoice (GST reversed, stock back), damaged, wrong or missing units written off and a claim raised to the channel; RTO of an order never invoiced needs no entry; claim status and reference._ Phase 4.

**Where:** eCommerce › Overview › `EDB1` eCommerce Dashboard · eCommerce › Channels › `ECH1` Channels and Sync · eCommerce › Channels › `ESK1` Listings and SKU Mapping · eCommerce › Channels › `EST1` Stock to Channels · eCommerce › Orders › `EOR1` Channel Orders · eCommerce › Orders › `ERT1` Returns and RTO · eCommerce › Payments › `ESE1` Settlements · eCommerce › Payments › `ERC1` Payment Reconciliation

**Still to prove:** tests.

#### What it does
- Customer returns and RTO against an order.
- On receipt a credit note against the invoice (GST reversed, stock back), damaged, wrong or missing units written off and a claim raised to the channel.
- RTO of an order never invoiced needs no entry.
- Claim status and reference.

#### Data and API
- Tables: ecom_return.
- API: GET /api/ecom/returns, POST /api/ecom/returns, POST /api/ecom/returns/:id/cancel, POST /api/ecom/returns/:id/receive, PUT /api/ecom/returns/:id/claim.
- Tests: tests/ecom.test.ts (ecom05).

#### Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

#### Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.

<a id="f-ecm-06"></a>

### 12.1.6 ECM-06 Settlements to the books — In progress (75%)

_Payout reports (Amazon settlement flat file, Flipkart and Meesho payments, gateway payouts) read into sale, refund, commission, fixed, shipping and other fees, TCS, TDS, reimbursement lines matched to orders; one journal: bank, fees with GST input (CGST+SGST or IGST by the operator state), TCS and TDS receivable, channel receivable, reimbursements, differences._ Phase 4.

**Where:** eCommerce › Overview › `EDB1` eCommerce Dashboard · eCommerce › Channels › `ECH1` Channels and Sync · eCommerce › Channels › `ESK1` Listings and SKU Mapping · eCommerce › Channels › `EST1` Stock to Channels · eCommerce › Orders › `EOR1` Channel Orders · eCommerce › Orders › `ERT1` Returns and RTO · eCommerce › Payments › `ESE1` Settlements · eCommerce › Payments › `ERC1` Payment Reconciliation

**Still to prove:** tests.

#### What it does
- Payout reports (Amazon settlement flat file, Flipkart and Meesho payments, gateway payouts) read into sale, refund, commission, fixed, shipping and other fees, TCS, TDS, reimbursement lines matched to orders.
- One journal: bank, fees with GST input (CGST+SGST or IGST by the operator state), TCS and TDS receivable, channel receivable, reimbursements, differences.

#### Data and API
- Tables: ecom_settlement, ecom_settlement_line.
- API: GET /api/ecom/settlements, GET /api/ecom/settlements/:id, POST /api/ecom/settlements/import, POST /api/ecom/settlements/:id/post, DELETE /api/ecom/settlements/:id, POST /api/ecom/settlements/rematch.
- Tests: tests/ecom.test.ts (ecom06).

#### Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

#### Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.

<a id="f-ecm-07"></a>

### 12.1.7 ECM-07 Payment reconciliation — In progress (75%)

_Each order against its payout: settled, short paid, awaiting, overdue past the channel payout days, refunded; commission and fixed fee checked against the rate card; payout lines whose order is not in Numera._ Phase 4.

**Where:** eCommerce › Overview › `EDB1` eCommerce Dashboard · eCommerce › Channels › `ECH1` Channels and Sync · eCommerce › Channels › `ESK1` Listings and SKU Mapping · eCommerce › Channels › `EST1` Stock to Channels · eCommerce › Orders › `EOR1` Channel Orders · eCommerce › Orders › `ERT1` Returns and RTO · eCommerce › Payments › `ESE1` Settlements · eCommerce › Payments › `ERC1` Payment Reconciliation

**Still to prove:** tests.

#### What it does
- Each order against its payout: settled, short paid, awaiting, overdue past the channel payout days, refunded.
- Commission and fixed fee checked against the rate card.
- Payout lines whose order is not in Numera.

#### Data and API
- Tables: ecom_settlement_line.
- API: GET /api/ecom/recon.
- Tests: tests/ecom.test.ts (ecom07).

#### Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

#### Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.

<a id="f-ecm-08"></a>

### 12.1.8 ECM-08 TCS (s.52) and TDS (s.393(1)) reconciliation — In progress (75%)

_By operator and month: net taxable sales less returns, GST TCS due at 0.5% (1% before 10-07-2024), TDS at 0.1% on value without GST, what each operator kept in payouts, what the GST portal (TCS credit received / GSTR-8) and Form 26AS show; accept and claim TCS to the electronic cash ledger; GSTR-1 Table 14 by operator GSTIN._ Phase 4.

**Where:** eCommerce › Overview › `EDB1` eCommerce Dashboard · eCommerce › Channels › `ECH1` Channels and Sync · eCommerce › Channels › `ESK1` Listings and SKU Mapping · eCommerce › Channels › `EST1` Stock to Channels · eCommerce › Orders › `EOR1` Channel Orders · eCommerce › Orders › `ERT1` Returns and RTO · eCommerce › Payments › `ESE1` Settlements · eCommerce › Payments › `ERC1` Payment Reconciliation

**Still to prove:** tests.

#### What it does
- By operator and month: net taxable sales less returns, GST TCS due at 0.5% (1% before 10-07-2024), TDS at 0.1% on value without GST, what each operator kept in payouts, what the GST portal (TCS credit received / GSTR-8) and Form 26AS show.
- Accept and claim TCS to the electronic cash ledger.
- GSTR-1 Table 14 by operator GSTIN.

#### Data and API
- Tables: ecom_tax_credit.
- API: GET /api/ecom/tax, POST /api/ecom/tax/credits, POST /api/ecom/tax/credits/import, PUT /api/ecom/tax/credits/:id, POST /api/ecom/tax/credits/:id/claim.
- Tests: tests/ecom.test.ts (ecom08).

#### Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

#### Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.

<a id="f-ecm-09"></a>

### 12.1.9 ECM-09 eCommerce dashboard — In progress (75%)

_Orders, GMV, cancelled, returns, fees and payouts by channel; fee % and return %; profit by SKU after cost and channel fees; orders by day; work waiting (not invoiced, SKUs to map, payouts not in books, overdue payouts, returns expected, claims open)._ Phase 4.

**Where:** eCommerce › Overview › `EDB1` eCommerce Dashboard · eCommerce › Channels › `ECH1` Channels and Sync · eCommerce › Channels › `ESK1` Listings and SKU Mapping · eCommerce › Channels › `EST1` Stock to Channels · eCommerce › Orders › `EOR1` Channel Orders · eCommerce › Orders › `ERT1` Returns and RTO · eCommerce › Payments › `ESE1` Settlements · eCommerce › Payments › `ERC1` Payment Reconciliation

**Still to prove:** tests.

#### What it does
- Orders, GMV, cancelled, returns, fees and payouts by channel.
- Fee % and return %.
- Profit by SKU after cost and channel fees.
- Orders by day.
- Work waiting (not invoiced, SKUs to map, payouts not in books, overdue payouts, returns expected, claims open).

#### Data and API
- Tables: ecom_order.
- API: GET /api/ecom/dashboard.
- Tests: tests/ecom.test.ts (ecom09).

#### Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

#### Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.

<a id="f-ecm-10"></a>

### 12.1.10 ECM-10 Auto-sync, sync log and alerts — In progress (75%)

_Hourly auto-sync of test-mode channels (skipped where eCommerce is switched off), optional invoicing on each sync, sync log with errors, alerts for unmapped SKUs, orders not invoiced, payouts not in books, late returns and sync errors; module switch._ Phase 4.

**Where:** eCommerce › Overview › `EDB1` eCommerce Dashboard · eCommerce › Channels › `ECH1` Channels and Sync · eCommerce › Channels › `ESK1` Listings and SKU Mapping · eCommerce › Channels › `EST1` Stock to Channels · eCommerce › Orders › `EOR1` Channel Orders · eCommerce › Orders › `ERT1` Returns and RTO · eCommerce › Payments › `ESE1` Settlements · eCommerce › Payments › `ERC1` Payment Reconciliation

**Still to prove:** tests.

#### What it does
- Hourly auto-sync of test-mode channels (skipped where eCommerce is switched off), optional invoicing on each sync, sync log with errors, alerts for unmapped SKUs, orders not invoiced, payouts not in books, late returns and sync errors.
- Module switch.

#### Data and API
- Tables: ecom_sync_log.
- API: GET /api/ecom/log, GET /api/ecom/alerts.
- Tests: tests/ecom.test.ts (ecom09).

#### Built to be sold on its own
All eCommerce code is in server/src/ecom/ with its own ecom_* tables (migration 1000). Only server/src/ecom/books.ts touches the books (invoices, credit notes, journals, stock journals, ledgers), always through Numera's own APIs as the signed-in user, so GST, approvals, lock dates and the audit trail apply.

#### Not covered yet
- Live API calls to Amazon SP-API, Flipkart, Shopify and WooCommerce start once each channel's developer app is approved (needs Manas's seller accounts); test mode and report upload work now.
- Shipping labels, manifests, warehouse picking and catalogue (listing) creation are left to the channel or a shipping partner.

<a id="f-13"></a>

# 13 Inventory — 1 of 21 built

Menu groups: **Stock** (IT01, GD01, ST01, KT01, IVM1, ST02, SJ01, PS01, RO01, FR01, FCL1, EX02, SA02, MV01, SN01, BL01) · **Gate** (VR01, GK01) · **Warehouse** (PUT1, PCK1, PKD1) · **Logistics** (TRN1, FRT1, DSP1, POD1).

<a id="f-13-1"></a>

## 13.1 Inventory and warehouse — 1 of 15 built

<a id="f-inv-01"></a>

### 13.1.1 INV-01 HSN/SAC on items with rate history — In progress (75%)

_Item tax by HSN with effective dates for rate changes._ Phase 1.

**Where:** Inventory › Stock › `IT01` Items

**Still to prove:** tests.

#### Rules
- HSN 4 to 8 digits for goods; SAC 6 digits starting 99 for services; codes starting 99 must be services.
- GST rate is kept with the date it applies from. An invoice uses the rate in force on its date, so changing a rate never alters old invoices.
- Only rates in force on that date are accepted (GST 2.0 from 22-09-2025: 12% withdrawn; most 28% items moved).

#### Screen
IT01 Items.

<a id="f-inv-02"></a>

### 13.1.2 INV-02 Units and conversions — In progress (75%)

_Box, piece, kg, with conversion between units._ Phase 1.

**Where:** Inventory › Stock › `IT01` Items

**Still to prove:** tests.

#### Rules
- Each item has a main unit (GST UQC list). Other units are defined as 1 other unit = N main units (1 BOX = 4 NOS).
- Invoices can be billed in any of the item's units; stock is kept in the main unit.

#### Screen
IT01 Items.

<a id="f-inv-03"></a>

### 13.1.3 INV-03 Multiple godowns and bins — In progress (75%)

_Stock by godown, rack and bin._ Phase 1.

**Where:** Inventory › Stock › `IT01` Items

**Still to prove:** tests.

#### What it does
- **Godowns (GD01).** Godowns are set up here. A rack or bin is a godown under a parent godown (`godown.parent_id`), so stock can be kept and reported at any level.
- **Where stock goes.** Every stock movement names its godown: purchases, sales, transfers, production and stock journals. The default godown is used when none is chosen.
- **Stock summary and transfers.** Stock summary shows stock by godown. A stock transfer (ST01) moves stock between godowns without changing its value.
- **Special godowns.** Work in progress, Rejected Stock and job-worker godowns are kept apart from the normal godown lists.
- **Godown access.** Users can be limited to their own godowns (INV-14).

#### Tests
inv.transfer

<a id="f-inv-04"></a>

### 13.1.4 INV-04 Batch and expiry — In progress (75%)

_Batch numbers, MFG and expiry dates, FEFO._ Phase 1.

**Still to prove:** tests.

- Switched on per item ("Batches and expiry" on IT01). Stock of such an item is held per batch and godown.
- Goods coming in (opening stock, purchase bill, GRN, excess on a count) need a batch number; manufacturing and expiry dates are optional. A batch number keeps its dates: the same number with another expiry is refused.
- Goods going out (sale, challan, purchase return, transfer, shortage on a count) take the batch chosen, or else the earliest-expiring batches first (FEFO), split across batches if needed. An expired batch is not sold or sent on a challan; choosing one is refused.
- A batch item cannot go below nil in a batch, even when negative stock is allowed for other items.
- A sales return goes back into the batches the sale took (earliest expiry first); a purchase return goes out of the batch that came in on the bill. Transfers keep the batch.
- The invoice print shows the batch and expiry of each line. EX02 Expiry lists batches with stock that have expired or expire within N days, at cost.
- Valuation stays item-wise (weighted average, FIFO…); batches track quantity and dates.

#### Points for the CA panel
- Expired stock is still valued at cost in closing stock. Should Numera suggest writing it down to net realisable value (AS 2 / Ind AS 2) at year end?

#### Not yet
Batch-wise rates and MRP, batch on the count sheet, recall list by batch (which customers got batch X).

<a id="f-inv-05"></a>

### 13.1.5 INV-05 Serial numbers — In progress (75%)

_Track each unit by serial or IMEI._ Phase 1.

**Where:** Inventory › Stock › `SN01` Serial Numbers

**Still to prove:** tests.

- Switched on per item ("Serial numbers" on IT01), with an optional warranty in months. Serial numbers are kept in capitals; spaces and commas or new lines separate them.
- Goods coming in (opening stock, purchase bill, goods receipt, sales return) need one serial per unit: 3 units need 3 serials. Quantities must be whole units. A serial already in stock is refused, so the same unit cannot be bought twice.
- Goods going out (sale, delivery challan, purchase return, transfer) need serials that are in stock in that godown. On the sales screen the serials in stock are shown as ticks; scanning a serial ticks it.
- A sales return can only bring back serials that were on the original invoice; a purchase return can only send back serials that came in on that bill.
- A cancelled bill no longer counts: its serials come back or leave stock with it.
- SN01 Serial Numbers: type part of a serial to see the item, every movement (date, document, party, godown), whether it is in stock or sold to whom, and the warranty end date.
- Warranty runs from the sale date for the item's warranty months, ending the day before (sold 10 May 2026, 24 months: warranty to 9 May 2028).

#### Points for the CA panel
- Should a warranty claim (replacement unit, repair) be recorded here, or only in a later service module?
- IMEI: should mobile phone dealers be able to record two IMEIs per unit?

#### Not yet
Serial on the invoice print, warranty claims, a serial-wise stock list per godown.

<a id="f-inv-06"></a>

### 13.1.6 INV-06 Barcode — In progress (75%)

_Print and scan barcodes._ Phase 1.

**Where:** Inventory › Stock › `SN01` Serial Numbers

**Still to prove:** tests.

- Each unit of an item can carry its own barcode (for example the piece and the box of 10 have different barcodes). The item code also works as a barcode.
- Scanning (a scanner types the code and presses Enter) on sales invoices, purchase bills, quotations, orders, challans and goods receipts finds, in this order: a unit barcode (the line takes that unit), an item code, then a serial number (the line takes the item and ticks that serial). Scanning the same item again adds 1 to its line. A code that matches nothing is shown as not found; nothing is added.
- BL01 Barcode Labels prints Code 128 labels, three across on A4: item name, barcode, the code in text and, if wanted, the selling price for that unit. Labels use the unit's barcode, or the item code if there is none.
- The barcode drawing is checked in tests against a standard Code 128 encoder.

#### Points for the CA panel
- Should the label show MRP (Legal Metrology rules for packaged goods) rather than our selling price? MRP is not yet a field on items.

#### Not yet
EAN-13 and QR labels, label sizes for roll printers (50 x 25 mm), weighing-scale barcodes with price or weight inside.

<a id="f-inv-07"></a>

### 13.1.7 INV-07 Reorder levels and replenishment — In progress (75%)

_Minimum stock alerts and suggested purchases._ Phase 1.

**Where:** Inventory › Stock › `IT01` Items

**Still to prove:** tests.

- Each stock item can have a reorder level, a reorder quantity and a usual supplier (IT01).
- RO01 lists items at or below the reorder level, company-wide, with stock in hand and what is still pending on open purchase orders (ordered less received or billed).
- Suggested order quantity: the shortfall below the reorder level after what is on order, but at least the reorder quantity; nothing if open orders already cover it. The quantity can be changed.
- Grouped by usual supplier; "Make Purchase Order" opens PO01 with the supplier and lines filled in, at the item's purchase rate.

#### Not yet
Reorder by godown, minimum and maximum levels, lead time and sales-velocity based suggestions (AI feature).

<a id="f-inv-08"></a>

### 13.1.8 INV-08 Stock transfer — In progress (75%)

_Move stock between godowns and branches, with e-way bill._ Phase 1.

**Still to prove:** tests.

- ST02, numbered ST/26-27/0001 per financial year. From one godown to another (not the same); any unit of the item, converted to its base unit.
- Not an accounting entry. Two stock movements per line: out of the "from" godown, into the "to" godown, on the same date. The company's total quantity and value do not change; the stock summary's In and Out columns leave transfers out, a single godown's view shows them.
- Refused if the "from" godown would go below nil on that date or any later date (unless negative stock is allowed).
- Cancelled with a reason, not deleted; cancelling is refused if the goods have since been sold from the "to" godown.

#### Not yet
Transfer between branches with different GSTINs (that is a taxable supply: delivery challan / tax invoice), goods in transit, transfer at a value.

<a id="f-inv-09"></a>

### 13.1.9 INV-09 Stock valuation (FIFO, weighted average) — Built

_Valuation methods per item, linked to accounts._ Phase 1.

#### Rules
- Weighted average (default): cost of all receipts up to the date (opening + purchases) / their quantity.
- FIFO: the closing quantity is valued at the latest receipts.
- Last purchase rate and standard rate (the item's purchase rate) are also available.
- Issues (sales) carry no cost of their own; negative stock is shown at nil value and flagged.
- Opening stock is entered by item and godown at cost; the Stock-in-Hand opening balance follows the total.
- The P&L and balance sheet take closing stock from this valuation once items are in use; a value entered for that exact date (after a physical count) still wins.

#### Screen
ST01 Stock Summary (with item stock ledger and opening stock).

<a id="f-inv-10"></a>

### 13.1.10 INV-10 Physical stock audit — In progress (75%)

_Count stock and post differences._ Phase 1.

**Still to prove:** tests.

- PS01, numbered PS/26-27/0001. For one godown on one date: the book quantity of every stock item is shown; enter what was counted (only the items counted are posted).
- The difference is posted as a stock adjustment on that date: a shortage goes out, an excess comes in at the item's current rate (so the valuation method is not disturbed). A reason can be given per item.
- No journal is passed. The shortage or excess reaches the Profit and Loss through closing stock, which is taken from the stock ledger.
- Counted quantity cannot be below nil. Not allowed on or before the lock date. Cancelled with a reason (the book quantities come back), refused if that would take stock below nil later.
- A blank count sheet can be downloaded for Excel.

#### Points for the CA panel
- Abnormal loss (theft, fire) may need to be shown separately from normal shrinkage and an insurance claim booked; today both just lower closing stock. Should Numera pass a journal to an "Abnormal loss" ledger at cost when the reason says so?

#### Not yet
Batch-wise and bin-wise counts, counting on the phone with a barcode scanner, freezing stock while counting.

<a id="f-inv-11"></a>

### 13.1.11 INV-11 Kits and composite items — In progress (75%)

_Sell a set made of several items._ Phase 2.

**Where:** Inventory › Stock › `KT01` Kits

**Still to prove:** tests.

- New screen **Kits (KT01)** under Inventory, Stock.
- A kit is an ordinary item (its own name, price, HSN and GST rate) marked as a kit, with a list of component items and their quantity per kit.

#### Rules
- A kit **holds no stock**. Billing a kit on a sales invoice or delivery challan takes its components out of stock. A sales return of a kit brings them back.
- Stock checks (no stock below nil, unless allowed) apply to each component.
- Kits are not bought. A purchase bill or goods receipt for a kit is refused; buy, or make, the components.
- A kit cannot contain itself or another kit, and its components must be goods, not services.
- A kit item cannot keep batches or serial numbers; its components can (they go out first-expiry-first as usual).
- An item that already has stock of its own cannot become a kit.
- A kit that has been billed stays a kit.
- **Cost of a kit** = the components' current stock rate × quantity (purchase rate where there is no stock). The Margin Guard (MG01) uses it to warn of kits sold below cost or below the minimum margin.
- KT01 shows how many kits the stock allows and which component runs out first.

#### Points for the CA panel
- GST on a kit: one price for a set is a **mixed supply** (section 8(b), taxed at the highest rate among its parts) or a **composite supply** (taxed at the principal supply's rate). The rate is whatever is set on the kit item. Should Numera warn when the kit's rate is lower than its highest component rate?
- Should kits be assembled into stock in advance (pre-packed hampers)? This can be done with a Bill of Materials and a Production Order (MFG).

#### Not yet
- A mixed-supply rate warning.
- Kits whose components the user picks at billing time (variable kits).

<a id="f-inv-12"></a>

### 13.1.12 INV-12 Stock journal (conversion and consumption) — In progress (75%)

_Convert, consume or transfer stock with value._ Phase 1.

**Where:** Inventory › Stock › `SJ01` Stock Journal

**Still to prove:** tests.

- SJ01 Stock Journal records, on one date, goods consumed (out of stock) and goods produced (into stock). Used for making, repacking, mixing and assembly. Numbered SJ/YY-YY/0001.
- With nothing produced, it records consumption alone (own use, samples, damage written off); a reason is then required.
- Goods consumed are valued at each item's cost on that date (its valuation method: weighted average, FIFO, last purchase or standard).
- Goods produced take the total cost consumed plus any extra cost (labour, power, packing) entered on the journal. With more than one product the cost is split by the cost share % given for every line (must total 100%), else by quantity × purchase rate, else by quantity.
- No accounting entry is posted. Stock value moves from the materials to the products. The extra cost is already booked as an expense; carrying it into the products raises closing stock by the same amount (cost of conversion, AS 2).
- Consumption cannot take stock below nil (unless the company allows negative stock). The lock date applies. Batch and serial items follow the same rules as on bills.
- Cancelling removes both sides; refused if the goods produced have since been sold or used.

#### Points for the CA panel
- Consumption for own use or samples lowers closing stock and so raises cost of goods sold. Should Numera also post a journal moving that cost to a named expense ledger (e.g. "Samples", "Repairs") so it does not sit inside purchases?
- Under GST, input tax credit on goods used for personal use, free samples or destroyed goods must be reversed (Section 17(5)(h) of the CGST Act). Should the journal offer that reversal?

#### Not yet
Bill of materials (BOM1) to fill the consumed lines from a recipe, by-products and scrap at a set value, a job work register.

<a id="f-inv-13"></a>

### 13.1.13 INV-13 Rejections and tracking numbers — In progress (75%)

_Rejection in and out, link receipts and deliveries to orders and invoices._ Phase 1.

**Still to prove:** tests.

- RIN1 Rejection In: goods a customer sends back from a delivery challan before the challan is invoiced. Numbered RIN/YY-YY/0001.
- ROU1 Rejection Out: goods sent back to a supplier from a goods receipt note (GRN) before the bill is entered. Numbered ROUT/YY-YY/0001.
- Every line must be picked from a line of an open challan or GRN of the same party, for the same item, and not more than is still pending on that line. A reason is required.
- Rejection in brings the goods back into stock (into the challan's godown unless another is chosen) at the item's cost. Rejection out takes them out of stock at the GRN rate, so the value received comes back out; it cannot take stock below nil.
- The challan or GRN's pending quantity goes down by the rejected quantity, so the invoice or bill can only take what was kept. When everything is invoiced or rejected the challan or GRN shows Completed.
- No accounting entry is posted: nothing was invoiced or billed for these goods. Once an invoice or bill exists, a sales or purchase return (credit or debit note) is used instead.
- A challan or GRN with a live rejection cannot be cancelled. Cancelling a rejection reverses its stock and gives the pending quantity back. Batch and serial items follow the same rules as on challans and GRNs.
- Tracking: the challan and GRN view (OV01) lists every invoice, bill and rejection made from it; each line shows its source document.
- Weighted average cost treats goods sent back to a supplier as a reduction of goods received (quantity and value). FIFO takes them off the receipts just before them.

#### Points for the CA panel
- Goods sent back on a rejection out move under a delivery challan (Rule 55 of the CGST Rules). Should Numera print the rejection out as a delivery challan with that heading, and should it raise an e-way bill above ₹50,000?
- Should a rejection out after the bill is entered be allowed, posting a debit note automatically, instead of asking for a purchase return?

#### Not yet
Quality inspection before acceptance (accept / reject at GRN time), a rejected-goods godown set by default, e-way bill for goods returned.

<a id="f-inv-14"></a>

### 13.1.14 INV-14 Inventory-only mode — In progress (75%)

_Run stock without accounts for godowns or branches._ Phase 2.

**Where:** Inventory › Stock › `IVM1` Stock-only Mode

**Still to prove:** tests.

#### Stock only, without accounts
- Company setting **Stock only, without accounts** (IVM1 or Company Settings). When on, every voucher and invoice is refused with a message; stock moves through **goods receipts, delivery challans, stock transfers, stock journals, physical counts and job work**. Stock reports, reorder, expiry, ageing and valuation work as usual.
- Use: a depot, a branch or a godown business that keeps its accounts elsewhere (head office books, or a CA's software). Switching back on allows vouchers again; nothing is lost.

#### Godown access per user
- The owner can limit any other user to some godowns (IVM1). That user:
  - sees only those godowns in godown lists;
  - can move stock only in or out of them (any entry that would touch another godown is refused), except the system's own Work in Progress, Rejected Stock and job-worker godowns;
  - sees the stock summary of their godown (the first of theirs unless they pick another of theirs).
- The owner always sees every godown. No godowns ticked = all godowns.

#### Points for the CA panel
- When a stock-only branch's goods are later billed by head office, should the branch's delivery challans be matched with head-office invoices (branch transfer under Section 25 if different GSTIN)?

#### Not yet
- Menus hiding accounting screens in stock-only mode, and per-branch stock-only (today it is the whole company).
- Godown limits on every stock report (today: godown list and stock summary).

<a id="f-inv-15"></a>

### 13.1.15 INV-15 Stock ageing and movement analysis — In progress (75%)

_Age of stock, fast and slow movers, item movement._ Phase 1.

**Still to prove:** tests.

- SA02 Stock Ageing: the closing quantity of each item on a date is matched to its latest receipts first (the oldest stock is taken to have gone out first), and each part is aged from its receipt date into 0-30, 31-60, 61-90, 91-180 and over 180 days. Receipts are opening stock, purchases, goods receipts, goods produced, sales returns and count excesses; transfers between godowns are not receipts. Values are at the item's closing rate, so the total equals closing stock.
- Items with most stock over 90 days come first. Over-90 and over-180 amounts are shown in red.
- MV01 Stock Movement for a period (default the last 90 days): opening, quantity out (sales, challans, consumption, returns to suppliers), closing, value, turns (quantity out ÷ average of opening and closing), days of cover at the period's rate of going out, and the last sale date.
- Class: Non-moving (nothing went out), Slow (turns below 0.5), Medium (0.5 to below 2), Fast (2 or more, or nothing held on average). Problem stock is listed first; both reports export to Excel.

#### Points for the CA panel
- Should the class limits (0.5 and 2 turns) be settings per company or item group?
- Ageing by FIFO is used for every item, even weighted-average ones, because it reflects physical age. Is that acceptable for the inventory note in audit reports?

#### Not yet
Ageing per godown or batch, ABC analysis by value, a write-down suggestion for stock over a chosen age.

<a id="f-13-2"></a>

## 13.2 Front desk — 0 of 1 built

<a id="f-dsk-01"></a>

### 13.2.1 DSK-01 Visitor register and gate kiosk — In progress (75%)

_Visitor entry, passes and gate log._ Phase 2.

**Where:** Inventory › Gate › `VR01` Visitor Register · Inventory › Gate › `GK01` Gate Kiosk

**Still to prove:** tests.

#### What it does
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

#### Points for the CA panel
- Not an accounting feature. Goods-in entries carry the supplier's bill or challan number so the goods receipt can be checked against the gate.

#### Not yet
- Visitor photo from the kiosk camera, SMS or WhatsApp to the host on arrival (paid service, will ask), link from a goods-in gate entry straight to a goods receipt.

<a id="f-13-3"></a>

## 13.3 Logistics — 0 of 3 built

<a id="f-log-01"></a>

### 13.3.1 LOG-01 Transporters and freight — In progress (75%)

_Transporter master, freight rates, freight bills checked against dispatches._ Phase 4.

**Where:** Inventory › Logistics › `TRN1` Transporters and Freight Rates · Inventory › Logistics › `FRT1` Freight Bills · Inventory › Logistics › `DSP1` Dispatch Planning · Inventory › Logistics › `POD1` Proof of Delivery

**Still to prove:** tests.

#### What it does
- Transporter: name (unique), transporter id (15-character GSTIN or e-way bill enrolment number, checked for shape), account in the books (supplier ledger), contact, phone, in use.
- Freight rate: transporter, from and to place, vehicle type (blank = any vehicle), per trip or per kg with a minimum charge, valid from / to.
- Rate used for a trip: the transporter's rate to the last drop's place valid on the trip date; a rate for the exact vehicle type comes before one for any vehicle, then the latest; per kg = max(minimum, rate x load weight).
- Item weights: kg per stock unit, used for load weights.
- Freight bill check: transporter, bill number (once per transporter), date, amount before GST, trips covered (only trips of that transporter that have left and are on no other bill). Shows freight as per rates, difference, shortage claims on those trips and the amount payable after claims. Approve if within 1% (or ₹1) of the rates, or with a note; dispute needs a note. The booked purchase bill is found by the transporter's ledger and bill number.

<a id="f-log-02"></a>

### 13.3.2 LOG-02 Dispatch planning — In progress (75%)

_Orders grouped into vehicle loads by route and capacity._ Phase 4.

**Where:** Inventory › Logistics › `TRN1` Transporters and Freight Rates · Inventory › Logistics › `FRT1` Freight Bills · Inventory › Logistics › `DSP1` Dispatch Planning · Inventory › Logistics › `POD1` Proof of Delivery

**Still to prove:** tests.

#### What it does
- Not yet sent: posted sales invoices with goods and delivery challans of the last 30 days that are on no live trip, with place (customer's city, else state), weight (quantity x factor x item kg), value and whether an e-way bill is made; totals by place.
- Plan a trip DL/0001 onwards: date, transporter, vehicle type, capacity, vehicle number, driver, documents in drop order. Refused if a document is on another trip, chosen twice, or the load is over the capacity. Freight expected from the rates. Warnings: consignment over the e-way bill limit (setting gst.eway_limit) without an e-way bill, items without weight, no freight rate.
- A planned trip can be changed. Vehicle Left needs the transporter, a valid vehicle number (like MH12AB1234) and the LR number, and refuses while e-way bills are missing unless overridden.
- Cancel needs a reason; not once any delivery is confirmed or the trip is on a freight bill.

<a id="f-log-03"></a>

### 13.3.3 LOG-03 Proof of delivery — In progress (75%)

_Delivery confirmation with photo or signature and shortage claims._ Phase 4.

**Where:** Inventory › Logistics › `TRN1` Transporters and Freight Rates · Inventory › Logistics › `FRT1` Freight Bills · Inventory › Logistics › `DSP1` Dispatch Planning · Inventory › Logistics › `POD1` Proof of Delivery

**Still to prove:** tests.

#### What it does
- For each drop of a trip that has left: delivered in full, short or damaged, or refused; who received it (not needed when refused), when (not before the vehicle left), and a photo of the signed copy (JPEG, PNG or WebP up to 2 MB).
- Short or damaged needs what was short and the claim value (more than 0, not more than the consignment value); refused needs the reason.
- When every drop is confirmed the trip becomes delivered. Shortage claims are taken off the transporter's freight bill (LOG-01). Deliveries not confirmed 3 days after leaving are counted on the summary.

<a id="f-13-4"></a>

## 13.4 Warehouse operations — 0 of 2 built

<a id="f-wms-01"></a>

### 13.4.1 WMS-01 Put-away and pick lists — In progress (75%)

_Bin-wise put-away after receipt and pick lists for orders._ Phase 4.

**Where:** Inventory › Warehouse › `PUT1` Put-away · Inventory › Warehouse › `PCK1` Pick Lists · Inventory › Warehouse › `PKD1` Pack and Dispatch

**Still to prove:** tests.

#### What it does
- Bins inside a godown: code (one at a time, or aisles x racks x levels giving A-01-1 ...), zone, kind (rack, floor, bulk, cold, quarantine), capacity in units (blank = no limit), in use. A bin holding stock cannot be taken out of use or given a capacity below what it holds.
- Bin quantities are a sub-ledger of the godown's stock (the books keep stock by godown). Per item: in godown, in bins, billed but not yet picked, picked for orders not yet billed, to put away (stock not in a bin) and binned beyond stock (went out without a pick list).
- Put away: item, bin, quantity; not more than is waiting; not beyond a bin's room. Move between bins of the same godown. Take off a bin: only what is binned beyond stock.
- Pick list PL/0001 onwards for an open approved sales order or a posted sales invoice (not one billed from an order), one live pick list per document. Bins suggested oldest put-away first; short where bins do not hold enough.
- Confirm pick: as suggested or the bins actually used; a bin cannot give more than it holds; picking more than needed is refused; a short pick needs a note. Cancel needs a reason and puts picked goods back in their bins.

<a id="f-wms-02"></a>

### 13.4.2 WMS-02 Pack and dispatch scanning — In progress (75%)

_Scan items into packages, packing list and dispatch confirmation._ Phase 4.

**Where:** Inventory › Warehouse › `PUT1` Put-away · Inventory › Warehouse › `PCK1` Pick Lists · Inventory › Warehouse › `PKD1` Pack and Dispatch

**Still to prove:** tests.

#### What it does
- Scan into the open package: a unit barcode (counts the unit's factor, e.g. a box of 10), the item code or name, or a serial number (once only). Items not on the pick list, or beyond the quantity picked, are refused. The first scan opens package 1; closing a package (weight, size) makes the next scan open a new one.
- Mark packed: everything picked is packed and no package is open.
- Packing list: packages with items, quantities, serials, weights and sizes; printable.
- Confirm dispatch: vehicle or LR given, or taken from the Logistics trip the invoice went on.

<a id="f-14"></a>

# 14 Fleet — 0 of 10 built

Menu groups: **Overview** (FDB1) · **Vehicles** (FVH1, FDV1) · **Renewals** (FRN1, FCH1) · **Trips and Fuel** (FTR1, FTL1, FFU1, FMI1) · **Service and Tyres** (FSV1, FJC1, FTY1) · **Costs** (FCS1, FPB1).

<a id="f-14-1"></a>

## 14.1 Fleet management — 0 of 10 built

Module notes: `docs/fleet.md`.

<a id="f-flt-01"></a>

### 14.1.1 FLT-01 Vehicle register — In progress (75%)

_Every vehicle with registration number (checked and shown in the RTO style), kind, fuel, seats, tank, expected mileage, owned/leased/hired; links to its own cost centre, the fixed asset, the vehicle loan and the van godown; odometer readings with meter change; driver assignment history; dispatches and van days of the vehicle._ Phase 4.

**Where:** Fleet › Overview › `FDB1` Fleet Dashboard · Fleet › Vehicles › `FVH1` Vehicles · Fleet › Vehicles › `FDV1` Drivers · Fleet › Renewals › `FRN1` Vehicle Papers · Fleet › Renewals › `FCH1` Challans and Accidents · Fleet › Trips and Fuel › `FTR1` Trip Sheets · Fleet › Trips and Fuel › `FTL1` Tolls and Advances · Fleet › Trips and Fuel › `FFU1` Fuel Log

**Still to prove:** tests.

#### What it does
- **Register.** Registration number (spaces and dashes removed, checked against the state code + RTO + series + number pattern, BH series allowed; shown as "MH 12 AB 1234"); one number per company. Kind (truck, LCV, bus, car, two-wheeler, tractor, forklift, other), fuel (diesel, petrol, CNG, electric, hybrid), make, model, year, seats, tank size, expected km per litre, owned / leased / hired.
- **Links.** Each vehicle gets its own cost centre (category "Vehicles") so every posted cost can be reported by vehicle. Optional links to the fixed asset (depreciation flows into cost per km), the vehicle loan in Treasury, the branch and the van godown used by van sales.
- **Odometer.** Readings from the office, fuel fills, trips, inspections and job cards; a reading lower than the last is refused unless "meter changed" is ticked (kept with the reason). The vehicle's odometer only moves forward.
- **Driver.** Giving a vehicle to a driver closes the earlier assignment and moves the driver off any other vehicle.
- **Detail.** Readings, assignment history, dispatches (Logistics) and van days (Field Sales) of the vehicle.
- Sold vehicles stay for history and refuse new entries.

#### Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

#### Not covered yet
- GPS tracking, live location and Vahan / Sarathi lookups need outside services and are not planned.

<a id="f-flt-02"></a>

### 14.1.2 FLT-02 Drivers — In progress (75%)

_Driver master with licence number and expiry, medical, phone, employee and login link, advance ledger; driver score from challans, accidents and flagged fuel fills; running balance._ Phase 4.

**Where:** Fleet › Overview › `FDB1` Fleet Dashboard · Fleet › Vehicles › `FVH1` Vehicles · Fleet › Vehicles › `FDV1` Drivers · Fleet › Renewals › `FRN1` Vehicle Papers · Fleet › Renewals › `FCH1` Challans and Accidents · Fleet › Trips and Fuel › `FTR1` Trip Sheets · Fleet › Trips and Fuel › `FTL1` Tolls and Advances · Fleet › Trips and Fuel › `FFU1` Fuel Log

**Still to prove:** tests.

#### What it does
- Name, phone, licence number, class (LMV, HMV, ...) and expiry, hazardous-goods endorsement, badge number, medical expiry, joining date, employee record and login (either can link the phone Drive tab).
- Each driver gets an advance ledger "Driver Advance - Name" under Loans and Advances the first time money moves.
- **Score** out of 100: less 5 per challan, 15 per accident, 3 per flagged fuel fill in the last 12 months.
- **Balance**: advances, recoveries and cash paid out add; expenses he paid and cash returned take away. Shown on the list and in his account.

#### Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

#### Not covered yet
- Licence verification on Sarathi.

<a id="f-flt-03"></a>

### 14.1.3 FLT-03 Renewals, challans and accidents — In progress (75%)

_RC, insurance, PUC, fitness, permits, road tax and FASTag papers with renewal history and file; due list with 30/15/7-day reminders including driver licences; traffic challans with payment and recovery from the driver; accidents with insurance claim tracking._ Phase 4.

**Where:** Fleet › Overview › `FDB1` Fleet Dashboard · Fleet › Vehicles › `FVH1` Vehicles · Fleet › Vehicles › `FDV1` Drivers · Fleet › Renewals › `FRN1` Vehicle Papers · Fleet › Renewals › `FCH1` Challans and Accidents · Fleet › Trips and Fuel › `FTR1` Trip Sheets · Fleet › Trips and Fuel › `FTL1` Tolls and Advances · Fleet › Trips and Fuel › `FFU1` Fuel Log

**Still to prove:** tests.

#### What it does
- **Papers.** RC, insurance, PUC, fitness, national and state permits, road tax, FASTag and other, with number, issuer, valid from/to, cost, paying ledger and a PDF or photo (3 MB). Renewing a paper (Renew on the due list) enters the new one and keeps the old one in history.
- **Due list.** Papers and driver licences/medicals ending within 7, 15, 30, 60 or 90 days, and those expired. Reminder steps at 30, 15 and 7 days, then daily once expired; they appear in the app's Alerts.
- **Challans.** Date, vehicle, driver (taken from the assignment on that day), offence, place, amount, status (unpaid, paid, contested, waived). Paid with "recover from driver" puts a recovery on the driver's account.
- **Accidents.** FA/ numbers, place, damage, third-party injury, FIR, insurance claim number, claimed, approved and received amounts, repair cost and status.

#### Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

#### Not covered yet
- Pulling challans from e-Challan / Parivahan needs an outside service.

<a id="f-flt-04"></a>

### 14.1.4 FLT-04 Fuel log and mileage checks — In progress (75%)

_Fuel fills with bill photo and paying mode; mileage by the full-tank method against the expected figure; checks for overfill beyond the tank, rate out of band, odometer going back and low mileage; pump or fuel-card statement import that matches and adds fills._ Phase 4.

**Where:** Fleet › Overview › `FDB1` Fleet Dashboard · Fleet › Vehicles › `FVH1` Vehicles · Fleet › Vehicles › `FDV1` Drivers · Fleet › Renewals › `FRN1` Vehicle Papers · Fleet › Renewals › `FCH1` Challans and Accidents · Fleet › Trips and Fuel › `FTR1` Trip Sheets · Fleet › Trips and Fuel › `FTL1` Tolls and Advances · Fleet › Trips and Fuel › `FFU1` Fuel Log

**Still to prove:** tests.

#### What it does
- **Fill.** Date, vehicle, driver, odometer, litres (kg for CNG), rate or amount (one is worked out from the other; they must agree within 1%), full tank or not, station, bill number, bill photo, paid by cash, bank, fuel card, pump credit, FASTag or the driver.
- **Mileage** by the full-tank method: from one full fill to the next, km run ÷ litres put in since. Shown against the vehicle's expected figure.
- **Checks** marked on the fill: litres more than 5% over the tank size, rate outside the usual pump band for the fuel (diesel ₹70-120, petrol ₹80-130, CNG ₹60-110), odometer lower than or the same as the last fill, mileage more than 15% below expected, a second fill on the same day.
- **Import.** A pump or fuel-card statement (CSV) is matched to fills by vehicle, date and litres; unmatched lines are added as fills from the import.

#### Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

#### Not covered yet
- Fuel sensors and telematics.

<a id="f-flt-05"></a>

### 14.1.5 FLT-05 Trip sheets, tolls and driver advances — In progress (75%)

_Trips started from a dispatch, a van day or freely; advance, expenses by head (toll, parking, loading, bhatta, police/RTO, repair, food); FASTag statement import placed on the open trip; closing settles the driver's account; driver advance ledger with recoveries and cash returned._ Phase 4.

**Where:** Fleet › Overview › `FDB1` Fleet Dashboard · Fleet › Vehicles › `FVH1` Vehicles · Fleet › Vehicles › `FDV1` Drivers · Fleet › Renewals › `FRN1` Vehicle Papers · Fleet › Renewals › `FCH1` Challans and Accidents · Fleet › Trips and Fuel › `FTR1` Trip Sheets · Fleet › Trips and Fuel › `FTL1` Tolls and Advances · Fleet › Trips and Fuel › `FFU1` Fuel Log

**Still to prove:** tests.

#### What it does
- **Trip.** FT/ numbers. Start from a dispatch (Logistics), a van day (Field Sales) or freely; own use or hired out (with freight). Start odometer, from, to, purpose, advance (cash or bank chosen).
- **Expenses** by head: toll, parking, loading/unloading, driver allowance (bhatta), police/RTO, road repair, food and stay, other; paid by the driver, the company or FASTag.
- **FASTag.** Statement import by transaction id (each once); a toll is placed on the trip the vehicle was on at that time.
- **Close** with end odometer: km run, cost per km of the trip; what the driver spent goes on his account against the advance.
- **Driver account.** Advances, expenses, cash returned, recoveries and payouts with a running balance.

#### Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

<a id="f-flt-06"></a>

### 14.1.6 FLT-06 Service plans, job cards and defects — In progress (75%)

_Service plans by km or days whichever first, with standard sets for heavy and light vehicles; due list; workshop job cards with labour, outside work and parts issued from stock, GST, closing resets the plans; defects from drivers and daily inspections, unsafe puts the vehicle in the shop._ Phase 4.

**Where:** Fleet › Overview › `FDB1` Fleet Dashboard · Fleet › Vehicles › `FVH1` Vehicles · Fleet › Vehicles › `FDV1` Drivers · Fleet › Renewals › `FRN1` Vehicle Papers · Fleet › Renewals › `FCH1` Challans and Accidents · Fleet › Trips and Fuel › `FTR1` Trip Sheets · Fleet › Trips and Fuel › `FTL1` Tolls and Advances · Fleet › Trips and Fuel › `FFU1` Fuel Log

**Still to prove:** tests.

#### What it does
- **Plans.** Each task every N km and/or N days, whichever comes first. Standard sets for heavy (engine oil 20,000 km/180 days, greasing 5,000 km/30 days, ...) and light vehicles.
- **Due list.** Overdue, due soon (within 10% of the km interval, at least 500 km, or within 15 days), and the next due km or date.
- **Job cards.** FJ/ numbers; service, repair, breakdown, accident or tyre work; complaint, work done, labour, outside work, parts (issued from stock through a stock journal, or bought), GST and whether credit can be claimed. Closing a job card sets the plans it covers as done at that odometer and date, and takes the vehicle out of the shop.
- **Defects** from drivers, inspections or the office, with photo and severity; "unsafe" puts the vehicle in the shop at once. A defect can be linked to a job card or dismissed with a reason.
- **Daily inspection** checklist of 10 items; anything not OK becomes a defect.

#### Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

<a id="f-flt-07"></a>

### 14.1.7 FLT-07 Tyres — In progress (75%)

_Tyre register by serial with position on a vehicle; fit, rotate, remove, retread and scrap with km run on each fitting; cost per km of each tyre; one tyre per position._ Phase 4.

**Where:** Fleet › Overview › `FDB1` Fleet Dashboard · Fleet › Vehicles › `FVH1` Vehicles · Fleet › Vehicles › `FDV1` Drivers · Fleet › Renewals › `FRN1` Vehicle Papers · Fleet › Renewals › `FCH1` Challans and Accidents · Fleet › Trips and Fuel › `FTR1` Trip Sheets · Fleet › Trips and Fuel › `FTL1` Tolls and Advances · Fleet › Trips and Fuel › `FFU1` Fuel Log

**Still to prove:** tests.

#### What it does
- Tyre register by serial with make, size, cost and date bought; status in stock, fitted, retreaded or scrapped.
- Moves: fit to a position on a vehicle (one tyre per position), rotate, remove, retread (cost), scrap. Odometer at each move gives km run per fitting and in total; cost per km of the tyre.
- History of each tyre.

#### Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

<a id="f-flt-08"></a>

### 14.1.8 FLT-08 Cost per km and posting to books — In progress (75%)

_Cost per km by vehicle and head (fuel, service, tyres, papers spread over their period, fines, tolls and trip costs, depreciation from the fixed asset); posting of unposted costs as one voucher per paying account with each vehicle's cost centre; GST s.17(5) blocked credit for passenger vehicles of 13 seats or less._ Phase 4.

**Where:** Fleet › Overview › `FDB1` Fleet Dashboard · Fleet › Vehicles › `FVH1` Vehicles · Fleet › Vehicles › `FDV1` Drivers · Fleet › Renewals › `FRN1` Vehicle Papers · Fleet › Renewals › `FCH1` Challans and Accidents · Fleet › Trips and Fuel › `FTR1` Trip Sheets · Fleet › Trips and Fuel › `FTL1` Tolls and Advances · Fleet › Trips and Fuel › `FFU1` Fuel Log

**Still to prove:** tests.

#### What it does
- **Cost per km** for a period by vehicle and by head: fuel, service and repairs, tyres, insurance/tax/permits (spread over the days the paper covers), fines, tolls and trip expenses, depreciation (from the linked fixed asset's book depreciation). Trend over six months.
- **Post to books.** Fuel, papers, challans, trip expenses, job cards and driver transactions not yet in the books are listed. One voucher per paying account: cash or bank as a payment; a supplier or the driver's advance account as a journal. Each line goes to its expense ledger (made on first use under Indirect Expenses, cost centres on) with the vehicle's cost centre. An item's own paying ledger wins over the one chosen on the screen.
- **GST.** Credit on motor vehicles of 13 seats or less (and their repairs, insurance and fuel) is blocked under s.17(5) of the CGST Act; the GST is added to the cost. A job card with claimable GST is refused here: book it as a purchase bill (PI01) and mark it booked.

#### Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

#### Not covered yet
- Posting freight income for hired-out trips (raise the sales invoice in Sales).

<a id="f-flt-09"></a>

### 14.1.9 FLT-09 Driver phone tab — In progress (75%)

_Drive tab in the phone app for any login linked to a driver: own vehicle and papers, daily checklist (problems become defects), start and end trip, trip expenses, fuel with bill photo, report a problem with photo, advance balance; works offline through the phone queue._ Phase 4.

**Where:** Fleet › Overview › `FDB1` Fleet Dashboard · Fleet › Vehicles › `FVH1` Vehicles · Fleet › Vehicles › `FDV1` Drivers · Fleet › Renewals › `FRN1` Vehicle Papers · Fleet › Renewals › `FCH1` Challans and Accidents · Fleet › Trips and Fuel › `FTR1` Trip Sheets · Fleet › Trips and Fuel › `FTL1` Tolls and Advances · Fleet › Trips and Fuel › `FFU1` Fuel Log

**Still to prove:** tests.

#### What it does
- Shown to any login linked to a driver (directly or through the employee record), whatever its role, when Fleet is switched on.
- Own vehicle, odometer, today's check, advance balance; papers of the vehicle and his licence with days left.
- Daily check (10 items, problems become defects), start trip, add trip expense, end trip, fuel fill with bill photo, report a problem with photo.
- Entries made without signal wait on the phone and are sent later, once.
- The driver can only act on the vehicle given to him.

#### Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

<a id="f-flt-10"></a>

### 14.1.10 FLT-10 Fleet dashboard and alerts — In progress (75%)

_Dashboard of vehicles in use, workshop, papers expired and due, service due, open job cards, unsafe reports, fuel fills to check, challans, claims, open trips, idle vehicles, driver balances and costs not in books; month cost by head and six-month trend; fleet alerts in the app's Alerts._ Phase 4.

**Where:** Fleet › Overview › `FDB1` Fleet Dashboard · Fleet › Vehicles › `FVH1` Vehicles · Fleet › Vehicles › `FDV1` Drivers · Fleet › Renewals › `FRN1` Vehicle Papers · Fleet › Renewals › `FCH1` Challans and Accidents · Fleet › Trips and Fuel › `FTR1` Trip Sheets · Fleet › Trips and Fuel › `FTL1` Tolls and Advances · Fleet › Trips and Fuel › `FFU1` Fuel Log

**Still to prove:** tests.

#### What it does
- Tiles (each opens its screen): vehicles in use, in workshop, papers expired, to renew in 30 days, service overdue and due soon, open job cards, unsafe reports, fuel fills to check, unpaid challans, insurance claims pending, open trips (and over 3 days), idle 7+ days, drivers' net balance, costs not yet in the books.
- This month by head with cost per km and utilisation; highest cost per km vehicles; six-month trend.
- Alerts (papers, licences, service, unsafe defects, long trips) appear in the app's Alerts under "Fleet".
- **Module switch.** Fleet can be switched off per company in the Console: its menu, routes and the Drive tab go away.

#### Built to be sold on its own later
All fleet code is in server/src/fleet/ with its own fleet_* tables. Only server/src/fleet/books.ts touches the books (ledgers, vouchers, cost centres, stock issue, assets, dispatches, van days).

<a id="f-15"></a>

# 15 ESG — 8 of 23 built

Menu groups: **Overview** (ESD1) · **Environment** (EAC1, EGH1, ES31, EWT1, EWS1) · **Social and Governance** (ESO1, EGV1, EVC1) · **Reports** (EBR1, EBC1, ESC1, ETG1) · **Setup** (ESS1, EFL1).

<a id="f-15-1"></a>

## 15.1 ESG and BRSR — 8 of 10 built

Module notes: `docs/esg.md`.

<a id="f-esg-01"></a>

### 15.1.1 ESG-01 Setup: sites, settings and emission factors — Built

_Factors. On first use each company gets Indian starting factors: CEA CO2 baseline grid factor (0.727 kg/kWh, v20 for 2023-24), IPCC 2006 fuel factors with net calorific values (diesel, petrol, LPG, PNG, coal, furnace oil, biomass), vehicle fuels, AR5 refrigerant GWPs (R-22, R-410A, R-32, R-134a), rooftop solar and green power at zero, and rough spend-based Scope 3 factors per rupee. Every factor shows its source and year and can be changed; "work out again" recalculates entries of years not locked. Settings. PPP rate (IMF, rupees per international dollar) for BRSR Core PPP intensity, output un._ Phase 4.

**Where:** ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water · ESG › Environment › `EWS1` Waste · ESG › Social and Governance › `ESO1` Workforce and Safety · ESG › Social and Governance › `EGV1` Governance Register

#### What it does
- **Factors.** On first use each company gets Indian starting factors: CEA CO2 baseline grid factor (0.727 kg/kWh, v20 for 2023-24), IPCC 2006 fuel factors with net calorific values (diesel, petrol, LPG, PNG, coal, furnace oil, biomass), vehicle fuels, AR5 refrigerant GWPs (R-22, R-410A, R-32, R-134a), rooftop solar and green power at zero, and rough spend-based Scope 3 factors per rupee. Every factor shows its source and year and can be changed; "work out again" recalculates entries of years not locked.
- **Settings.** PPP rate (IMF, rupees per international dollar) for BRSR Core PPP intensity, output unit and output per year, revenue per year when the books are not complete, person-hours per year, commuting distance and working days, departments counted as workers, and Section A facts (listed, exchanges, paid-up, contact, boundary, assurance provider, NIC codes).
- **Sites.** Plants, offices, warehouses; made from the branches in one click or added by hand.
- **Maps.** Bought items that are fuel or power (with units per item unit, e.g. 1 barrel = 200 litres) so purchase bills fill activity data; expense, purchase and fixed-asset ledgers mapped to GHG Protocol Scope 3 categories. "Suggest" maps unmapped ledgers by group and name (freight 4, travel 6, waste 5, fixed assets 2, purchases and other expenses 1; salaries, taxes, interest, power and fuel left out).
- **Year lock.** Approve and lock a year once final: no entry in its months can change; only the owner can unlock.

#### Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

#### Not covered yet
- Market-based Scope 2 (supplier-specific factors) is done by adding a factor; there is no separate market-based column yet.

<a id="f-esg-02"></a>

### 15.1.2 ESG-02 Energy and emissions data (Scope 1 and 2) — Built

_Entries. Month, site, what was used (factor) and quantity; kg CO2e and GJ are worked out with the factor at save time. Optional amount, note and evidence (bill, meter photo or PDF up to 3 MB). Pull from bills. Purchase bills of mapped fuel and power items become entries (quantity × units per item), one per bill and factor, never twice; the site follows the bill's branch. Pull fleet fuel. Each diesel, petrol or CNG fill in the Fleet fuel log becomes a mobile combustion entry; electric vehicles are skipped. Import. Rows pasted from Excel (month, site, code, quantity, amount, note); every row is ._ Phase 4.

**Where:** ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water · ESG › Environment › `EWS1` Waste · ESG › Social and Governance › `ESO1` Workforce and Safety · ESG › Social and Governance › `EGV1` Governance Register

#### What it does
- **Entries.** Month, site, what was used (factor) and quantity; kg CO2e and GJ are worked out with the factor at save time. Optional amount, note and evidence (bill, meter photo or PDF up to 3 MB).
- **Pull from bills.** Purchase bills of mapped fuel and power items become entries (quantity × units per item), one per bill and factor, never twice; the site follows the bill's branch.
- **Pull fleet fuel.** Each diesel, petrol or CNG fill in the Fleet fuel log becomes a mobile combustion entry; electric vehicles are skipped.
- **Import.** Rows pasted from Excel (month, site, code, quantity, amount, note); every row is checked first and nothing is saved if one is wrong.
- **Approve and lock.** Entries start as draft; a reviewer approves them; a changed entry goes back to draft. Locked years refuse changes.

#### Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

#### Not covered yet
- Smart meter and IoT feeds are not planned; meter readings come by import.

<a id="f-esg-03"></a>

### 15.1.3 ESG-03 Scope 3 and GHG inventory — In progress (70%)

_Scope 3 from spend. Debits to mapped ledgers in the year × the category factor per rupee; plus Scope 3 activity entries (air km, tonne-km); plus employee commuting estimated as average headcount × km each way × 2 × working days. Inventory. Scope 1, 2 and 3 by source, site and month, energy in GJ with renewable share, intensity per ₹ crore, per US$ million PPP and per unit of output, against the previous year; draft entries counted._ Phase 4.

**Where:** ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water · ESG › Environment › `EWS1` Waste · ESG › Social and Governance › `ESO1` Workforce and Safety · ESG › Social and Governance › `EGV1` Governance Register

**Still to prove:** database.

#### What it does
- **Scope 3 from spend.** Debits to mapped ledgers in the year × the category factor per rupee; plus Scope 3 activity entries (air km, tonne-km); plus employee commuting estimated as average headcount × km each way × 2 × working days.
- **Inventory.** Scope 1, 2 and 3 by source, site and month, energy in GJ with renewable share, intensity per ₹ crore, per US$ million PPP and per unit of output, against the previous year; draft entries counted.

#### Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

#### Not covered yet
- Supplier-specific (activity-based) Scope 3 data comes from the supplier questionnaire only as a score for now.

<a id="f-esg-04"></a>

### 15.1.4 ESG-04 Water and waste — Built

_Water. Withdrawal by source (surface, ground, third party, seawater, rain, other), discharge by destination and treatment level, recycled water, by month and site, with a flag for water-stressed areas. Consumption = withdrawal − discharge. Waste. BRSR categories (plastic, e-waste, bio-medical, C&D, battery, radioactive, other hazardous, other non-hazardous) and what was done (recycled, re-used, other recovery, incinerated, landfilled, other disposal, stored). Hazardous, e-waste, bio-medical, battery and radioactive waste need the authorised handler._ Phase 4.

**Where:** ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water · ESG › Environment › `EWS1` Waste · ESG › Social and Governance › `ESO1` Workforce and Safety · ESG › Social and Governance › `EGV1` Governance Register

#### What it does
- **Water.** Withdrawal by source (surface, ground, third party, seawater, rain, other), discharge by destination and treatment level, recycled water, by month and site, with a flag for water-stressed areas. Consumption = withdrawal − discharge.
- **Waste.** BRSR categories (plastic, e-waste, bio-medical, C&D, battery, radioactive, other hazardous, other non-hazardous) and what was done (recycled, re-used, other recovery, incinerated, landfilled, other disposal, stored). Hazardous, e-waste, bio-medical, battery and radioactive waste need the authorised handler.

#### Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

<a id="f-esg-05"></a>

### 15.1.5 ESG-05 Workforce and safety — Built

_From HRMS. Employees and workers (by department list in settings) at year end by gender, permanent and other (fixed-term), leavers and turnover rate on the average of opening and closing headcount, PF and ESI cover, training hours attended per person. From payroll. Gross wages of posted runs, share paid to women (BRSR Core 6), median yearly pay by gender. Safety register. Lost-time injuries (need days lost), recordable, high-consequence, fatalities, near misses, first aid; numbered SI/0001. LTIFR = (LTI + high-consequence + fatalities) × 10^6 ÷ person-hours (typed, or estimated as average head._ Phase 4.

**Where:** ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water · ESG › Environment › `EWS1` Waste · ESG › Social and Governance › `ESO1` Workforce and Safety · ESG › Social and Governance › `EGV1` Governance Register

#### What it does
- **From HRMS.** Employees and workers (by department list in settings) at year end by gender, permanent and other (fixed-term), leavers and turnover rate on the average of opening and closing headcount, PF and ESI cover, training hours attended per person.
- **From payroll.** Gross wages of posted runs, share paid to women (BRSR Core 6), median yearly pay by gender.
- **Safety register.** Lost-time injuries (need days lost), recordable, high-consequence, fatalities, near misses, first aid; numbered SI/0001. LTIFR = (LTI + high-consequence + fatalities) × 10^6 ÷ person-hours (typed, or estimated as average headcount × 8 h × working days).

#### Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

#### Not covered yet
- Differently abled counts and parental leave return rates are typed in the BRSR report (not in the employee master yet).

<a id="f-esg-06"></a>

### 15.1.6 ESG-06 Governance register and policies — Built

_Policies. One row per NGRBC principle: policy, board approved, web link, extends to value chain (BRSR Section B). Register. Complaints by stakeholder group (filed, pending at year end, including older ones still pending), fines and penalties with amount, bribery and conflict-of-interest cases, cyber incidents, data breaches, product recalls, green credits. From the books. Days of accounts payable (creditors at year end ÷ purchases and expenses × 365), purchases from MSMEs and from within India, top-10 supplier and customer concentration, related-party purchases (supplier onboarding flag); cust._ Phase 4.

**Where:** ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water · ESG › Environment › `EWS1` Waste · ESG › Social and Governance › `ESO1` Workforce and Safety · ESG › Social and Governance › `EGV1` Governance Register

#### What it does
- **Policies.** One row per NGRBC principle: policy, board approved, web link, extends to value chain (BRSR Section B).
- **Register.** Complaints by stakeholder group (filed, pending at year end, including older ones still pending), fines and penalties with amount, bribery and conflict-of-interest cases, cyber incidents, data breaches, product recalls, green credits.
- **From the books.** Days of accounts payable (creditors at year end ÷ purchases and expenses × 365), purchases from MSMEs and from within India, top-10 supplier and customer concentration, related-party purchases (supplier onboarding flag); customer complaints from Helpdesk tickets.

#### Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

<a id="f-esg-07"></a>

### 15.1.7 ESG-07 Value chain partners — Built

_Who. Suppliers and customers each with 2% or more of the year's purchases or sales, biggest first until 75% is covered (SEBI March 2025 value chain rule), straight from posted bills and invoices. Questionnaire. Ten yes / partly / no questions per supplier (GHG measured, target, renewable, PCB consents, hazardous waste, PF/ESI, child labour, safety, code of conduct, certification), weighted score out of 100 kept per year._ Phase 4.

**Where:** ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water · ESG › Environment › `EWS1` Waste · ESG › Social and Governance › `ESO1` Workforce and Safety · ESG › Social and Governance › `EGV1` Governance Register

#### What it does
- **Who.** Suppliers and customers each with 2% or more of the year's purchases or sales, biggest first until 75% is covered (SEBI March 2025 value chain rule), straight from posted bills and invoices.
- **Questionnaire.** Ten yes / partly / no questions per supplier (GHG measured, target, renewable, PCB consents, hazardous waste, PF/ESI, child labour, safety, code of conduct, certification), weighted score out of 100 kept per year.

#### Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

#### Not covered yet
- A supplier answering on their own link (supplier portal) is not built yet.

<a id="f-esg-08"></a>

### 15.1.8 ESG-08 BRSR report and BRSR Core — Built

_BRSR. Section A, Section B and the nine principles of Section C in the SEBI numbering; each question answered from Numera data (tables for current and previous year) or typed (text, number, yes/no), with "only unanswered", export and print. Typed answers save when leaving the box; a locked year refuses changes. BRSR Core. The nine attributes with KPIs for reasonable assurance: GHG, water, energy, waste, wellbeing and safety, gender (wages to women, POSH), inclusive development (MSME and India sourcing, smaller towns), fairness (data breaches, payable days), openness (concentration, related par._ Phase 4.

**Where:** ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water · ESG › Environment › `EWS1` Waste · ESG › Social and Governance › `ESO1` Workforce and Safety · ESG › Social and Governance › `EGV1` Governance Register

#### What it does
- **BRSR.** Section A, Section B and the nine principles of Section C in the SEBI numbering; each question answered from Numera data (tables for current and previous year) or typed (text, number, yes/no), with "only unanswered", export and print. Typed answers save when leaving the box; a locked year refuses changes.
- **BRSR Core.** The nine attributes with KPIs for reasonable assurance: GHG, water, energy, waste, wellbeing and safety, gender (wages to women, POSH), inclusive development (MSME and India sourcing, smaller towns), fairness (data breaches, payable days), openness (concentration, related parties). Intensities per ₹ crore of turnover, per US$ million PPP and per unit of output; each number names its source; warnings for drafts, missing months, missing PPP rate or output.

#### Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

#### Not covered yet
- XBRL for the stock exchange filing, and GRI, CDP and CSRD templates are not built.

<a id="f-esg-09"></a>

### 15.1.9 ESG-09 MSME ESG scorecard — In progress (70%)

_Questions. 24 questions banks, buyers and rating agencies ask small companies, in Environment (40), Social (30) and Governance (30). Numera answers what its data shows (months measured, renewable use, targets, water, waste recovered, PF cover, women share, safety, training, policies, days payable, fines, breaches); a typed answer wins. Score. Weighted score per pillar, overall out of 100, grade A (80+), B (60+), C (40+), D; gaps sorted by the points each would add, with a tip; previous year shown._ Phase 4.

**Where:** ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water · ESG › Environment › `EWS1` Waste · ESG › Social and Governance › `ESO1` Workforce and Safety · ESG › Social and Governance › `EGV1` Governance Register

**Still to prove:** database.

#### What it does
- **Questions.** 24 questions banks, buyers and rating agencies ask small companies, in Environment (40), Social (30) and Governance (30). Numera answers what its data shows (months measured, renewable use, targets, water, waste recovered, PF cover, women share, safety, training, policies, days payable, fines, breaches); a typed answer wins.
- **Score.** Weighted score per pillar, overall out of 100, grade A (80+), B (60+), C (40+), D; gaps sorted by the points each would add, with a tip; previous year shown.

#### Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

<a id="f-esg-10"></a>

### 15.1.10 ESG-10 Targets and ESG dashboard — Built

_Targets. Scope 1, 2, 1+2, 3, energy, water, waste, LTIFR as a % cut from a base year; renewable share, waste recovered, women share, training hours as a level to reach. Progress = how far along the way, with met / on track (50%+) / behind. Dashboard. Scope 1+2 with change on last year, Scope 3, intensity, energy, renewable share, water, waste, people, LTIFR, fines, pending complaints, BRSR answered, scorecard and quickest gains, drafts to approve and months with no data._ Phase 4.

**Where:** ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water · ESG › Environment › `EWS1` Waste · ESG › Social and Governance › `ESO1` Workforce and Safety · ESG › Social and Governance › `EGV1` Governance Register

#### What it does
- **Targets.** Scope 1, 2, 1+2, 3, energy, water, waste, LTIFR as a % cut from a base year; renewable share, waste recovered, women share, training hours as a level to reach. Progress = how far along the way, with met / on track (50%+) / behind.
- **Dashboard.** Scope 1+2 with change on last year, Scope 3, intensity, energy, renewable share, water, waste, people, LTIFR, fines, pending complaints, BRSR answered, scorecard and quickest gains, drafts to approve and months with no data.

#### Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

#### Not covered yet
- Reminders to data owners for missing months are not built yet.

<a id="f-15-2"></a>

## 15.2 Print formats — 0 of 13 built

<a id="f-prn-01"></a>

### 15.2.1 PRN-01 Quotations, orders and challans in the print template — In progress (30%)

_OV01 prints quotations, sales orders, delivery challans (three copies, Rule 55), purchase orders, goods receipts and rejections in the party's PT01 template: logo, colour, signatory, signature, footer, per-document terms; our company is always the issuer; CGST/SGST or IGST columns._ Phase 4.

**Where:** Sales › Documents › `OV01` Order / Challan View · Sales › Masters › `PT01` Invoice Templates

**Still to prove:** database, screen, tests.

#### What it does
- Quotation, sales order, delivery challan, purchase order, goods receipt, rejection in/out print in the party's template (PT01): logo, colour, font, size, signatory, signature picture, footer.
- Our company is always the issuer on top; the party is in the box (Quotation to, Order from, Consignee, Order placed on, Received from, Returned to). Before, a purchase order showed the supplier on top and our name nowhere.
- Tax columns as on invoices: CGST and SGST within the state, IGST otherwise.
- Standard terms per document type in the template (Terms on a quotation / sales order / delivery challan / purchase order), used when the document has none.
- Delivery challan: Original for Consignee, Duplicate for Transporter, Triplicate for Consigner (Rule 55), with a receiver's signature line. A quotation shows our bank account; a PO shows Deliver to and asks the supplier to quote the PO number.

<a id="f-prn-02"></a>

### 15.2.2 PRN-02 Invoice print corrections — In progress (30%)

_Debit note for goods returned carries our name as issuer; export buyer shown as outside India; due date hidden on notes; Rule 46 gaps (our address, buyer address, HSN, words) shown above the sheet._ Phase 4.

**Where:** Sales › Documents › `IP01` Invoice Print

**Still to prove:** database, screen, tests.

#### What it does
- A debit note for goods sent back to a supplier is issued by us: our name on top, the supplier in To (supplier). Before, the supplier's name was on top.
- Export buyer without GSTIN shows Outside India (export) instead of Unregistered.
- Credit and debit notes no longer show the original bill's due date.
- Above the sheet (not printed): what Rule 46 needs but the masters lack (our address, the buyer's address for B2B or 50,000 and above, HSN/SAC, amount in words).

<a id="f-prn-03"></a>

### 15.2.3 PRN-03 Export and SEZ place of supply — In progress (30%)

_An export to an overseas buyer defaults to place of supply 96 and takes IGST; a supply to an SEZ unit is inter-State (IGST Act s.7(5)) even within our state._ Phase 4.

**Where:** Sales › Documents › `SI01` Sales Invoice

**Still to prove:** database, screen, tests.

#### What it does
- Sale to an overseas buyer with no state: place of supply 96 Foreign Country (it was our own state, which put CGST and SGST on an export with payment of tax).
- Sale to an SEZ unit (or an export) is an inter-State supply under IGST Act s.7(5): IGST, even when the SEZ is in our state. Under LUT no tax, as before.

<a id="f-prn-04"></a>

### 15.2.4 PRN-04 Invoice PDF matches the printed invoice — In progress (30%)

_PDF (email and signed): same title as print incl. export LUT/IGST declaration, copy marking, state names and codes, place of supply, reverse charge, tax per line, HSN summary, e-invoice IRN with signed QR code, UPI QR, credit/debit note reference and reason, certified line._ Phase 4.

**Where:** Sales › Documents › `IP01` Invoice Print

**Still to prove:** database, screen, tests.

#### What it does
- Same title as the print: Tax Invoice, Bill of Supply (with the composition declaration), Credit Note, Debit Note, Export Invoice (supply under LUT without payment of IGST / with payment of IGST).
- Original for Recipient marking, our state, the buyer's address, state name and code, place of supply with name, reverse charge Yes/No, order reference.
- Lines show GST rate and tax amount (Rule 46) and the amount; other charges listed; HSN summary beside the totals; TCS and foreign currency value.
- e-Invoice: IRN, Ack No. and date and the signed QR code drawn as a QR; practice IRNs say so. UPI QR code for the amount due.
- Credit/debit note: Against <invoice> dated ..., reason. Amount in words; certified line.

<a id="f-prn-06"></a>

### 15.2.5 PRN-06 Voucher print (receipt, payment, journal, contra) — In progress (55%)

_VP01 prints any voucher: our letterhead, the party who paid or was paid, bank and cheque/UPI details, lines with bill references, amount in figures and words, narration, Prepared/Checked/Approved or Receiver's signature and authorised signatory._ Phase 4.

**Where:** Accounting › Vouchers › `VP01` Voucher Print

**Still to prove:** database, tests.

#### What it does
- Print button on an opened voucher (Receipt, Payment, Journal, Contra) and menu Accounting > Vouchers > Voucher Print.
- Our letterhead (default print template's colour, logo, signatory and signature), voucher title, number, date, reference.
- Receipt: Received with thanks from (name, address, GSTIN) and Received in (bank or cash, cheque/UPI number and date, 'subject to realisation' for cheques). Payment: Paid to and Paid from.
- Every line with its bill references, totals, amount in figures and words, narration.
- Signature boxes: Prepared by (the user who entered it), Checked by, Approved by (Receiver's signature on a payment), For <company> Authorised Signatory.
- API: GET /api/vouchers/:id/print.

<a id="f-prn-08"></a>

### 15.2.6 PRN-08 Reminder letter and payslip prints — In progress (55%)

_Payment reminder prints alone on a letterhead with the customer's address; payslip shows net pay in words; Form 130 no longer shows a minus zero._ Phase 4.

**Where:** Reports › Outstanding › `RM01` Payment Reminders · HRMS › Payroll › `PY01` Run Payroll · HRMS › Payroll › `SST1` Salary Structures · HRMS › Payroll › `PHD1` Pay Heads · HRMS › Payroll › `PSL1` Payslips · HRMS › Payroll › `LN01` Loans and Advances · HRMS › Payroll › `GRT1` Gratuity · HRMS › Statutory › `STA1` PF, ESI and PT

**Still to prove:** database, tests.

#### What it does
- Payment reminder: printing shows only the letter, on our letterhead (name, address, phone, email, GSTIN), with the date and the customer's name and address.
- Payslip: net pay in words under the net pay.
- Form 130 Part B: 'Less tax deducted by this employer' shows 0 instead of -0 when nothing was deducted.

<a id="f-prn-09"></a>

### 15.2.7 PRN-09 Gate pass, visitor pass and barcode labels — In progress (35%)

_Visitor and gate pass print alone on A5 with company name, purpose, ID and signature lines; barcode label price includes GST as the buyer pays it._ Phase 4.

**Where:** Inventory › Gate › `VR01` Visitor Register · Inventory › Gate › `GK01` Gate Kiosk · Inventory › Stock › `SN01` Serial Numbers

**Still to prove:** database, api, tests.

#### What it does
- Visitor and gate pass print alone on A5 with company name, purpose, ID and signature lines; barcode label price includes GST as the buyer pays it.

#### Checked by
- Rendered to PDF with sample data in Chromium print mode; tests: render only.

<a id="f-prn-10"></a>

### 15.2.8 PRN-10 Pick list and packing list prints — In progress (35%)

_Warehouse pick list and packing list print alone on A4 portrait with the company name and checked-by lines, without the screen around them._ Phase 4.

**Where:** Inventory › Warehouse › `PUT1` Put-away · Inventory › Warehouse › `PCK1` Pick Lists · Inventory › Warehouse › `PKD1` Pack and Dispatch

**Still to prove:** database, api, tests.

#### What it does
- Warehouse pick list and packing list print alone on A4 portrait with the company name and checked-by lines, without the screen around them.

#### Checked by
- Rendered to PDF with sample data in Chromium print mode; tests: render only.

<a id="f-prn-11"></a>

### 15.2.9 PRN-11 Export packing list with exporter IEC — In progress (55%)

_Company profile keeps the Importer-Exporter Code; the export packing list shows exporter (name, address, GSTIN, IEC) and consignee (address, country)._ Phase 4.

**Where:** Sales › Exports › `SB01` Shipping Bills and LUT · Sales › Exports › `ICN1` Export Incentives · Sales › Exports › `BRC1` Foreign Payments · Sales › Exports › `ADV1` Advance and EPCG Licences

**Still to prove:** database, tests.

#### What it does
- Company profile keeps the Importer-Exporter Code; the export packing list shows exporter (name, address, GSTIN, IEC) and consignee (address, country).

#### Checked by
- Rendered to PDF with sample data in Chromium print mode; tests: prn.iec.

<a id="f-prn-12"></a>

### 15.2.10 PRN-12 HR letter print — In progress (55%)

_HR letters print alone on A4 under the company letterhead (name, address, phone, email, CIN)._ Phase 4.

**Still to prove:** database, tests.

#### What it does
- HR letters print alone on A4 under the company letterhead (name, address, phone, email, CIN).

#### Checked by
- Rendered to PDF with sample data in Chromium print mode; tests: prn.minutes.

<a id="f-prn-13"></a>

### 15.2.11 PRN-13 Board meeting notice and minutes — In progress (55%)

_Print gives the notice of meeting (agenda, date, place, by order of the Board) or the minutes (present, leave of absence, chair, business and result, minutes text, chairperson with date and place); minutes no longer cut at 200 characters._ Phase 4.

**Where:** Finance › Secretarial › `MTG1` Meetings and Minutes · Finance › Secretarial › `REG1` Statutory Registers · Finance › Secretarial › `MCA1` MCA Filings

**Still to prove:** database, tests.

#### What it does
- Print gives the notice of meeting (agenda, date, place, by order of the Board) or the minutes (present, leave of absence, chair, business and result, minutes text, chairperson with date and place); minutes no longer cut at 200 characters.

#### Checked by
- Rendered to PDF with sample data in Chromium print mode; tests: prn.minutes.

<a id="f-prn-14"></a>

### 15.2.12 PRN-14 Customer portal statement print — In progress (55%)

_The statement of account in the customer portal prints alone on A4 with our name, the customer and the period._ Phase 4.

**Still to prove:** database, tests.

#### What it does
- The statement of account in the customer portal prints alone on A4 with our name, the customer and the period.

#### Checked by
- Rendered to PDF with sample data in Chromium print mode; tests: render only.

<a id="f-prn-15"></a>

### 15.2.13 PRN-15 Report prints — In progress (35%)

_Tab strips and empty answer boxes no longer print; typed answers print as text (BRSR, ESG scorecard); Board MIS pack prints whole on A4 portrait._ Phase 4.

**Where:** Finance › Costing and MIS › `STC1` Standard Costing · Finance › Costing and MIS › `PPF1` Plant and Product Profit · Finance › Costing and MIS › `MIS1` Board MIS Pack · ESG › Overview › `ESD1` ESG Dashboard · ESG › Environment › `EAC1` Energy and Emissions · ESG › Environment › `EGH1` GHG Inventory · ESG › Environment › `ES31` Scope 3 from Spend · ESG › Environment › `EWT1` Water

**Still to prove:** database, api, tests.

#### What it does
- Tab strips and empty answer boxes no longer print; typed answers print as text (BRSR, ESG scorecard); Board MIS pack prints whole on A4 portrait.

#### Checked by
- Rendered to PDF with sample data in Chromium print mode; tests: render only.

<a id="f-16"></a>

# 16 Production — 0 of 21 built

Menu groups: **Manufacturing** (BOM1, PRD1, MRP1, WIP1, JW01, JW02, CS01, SCR1) · **Quality** (QC01, QCP1, QCR1) · **Maintenance** (MCH1, PMS1, BRK1, SPR1) · **Shop Floor** (SFE1, OEE1) · **Product Lifecycle** (PLD1, PLP1, PLB1, PLW1, PLF1) · **Engineering Changes** (PLR1, PLE1, PLI1, PLS1).

<a id="f-16-1"></a>

## 16.1 Manufacturing — 0 of 8 built

<a id="f-mfg-01"></a>

### 16.1.1 MFG-01 Bill of materials — In progress (75%)

_Raw materials and quantities per finished item._ Phase 1.

**Still to prove:** tests.

- BOM1 Bill of Materials: the recipe for one product. It says how much one batch makes (for example 1,000 blocks) and lists, per batch, the inputs, any by-products and any scrap. Quantities are in each item's main unit.
- Each input can carry a normal wastage %, added to what is issued: 25 bags with 4% wastage issues 26 bags.
- By-products and scrap carry a set rate. When produced they come into stock at that rate, and their value is taken off the cost of the main product (the usual "net realisable value" treatment of by-products and scrap in AS 2).
- A product cannot be its own input; an item cannot be listed twice on the same side; at least one input is required. Names are unique per company.
- A product can have several recipes; one can be marked default. Recipes can be made inactive; they are never deleted, since production entries point to them.
- The recipe shows its cost per unit now: inputs (with wastage) at today's stock rate, less by-products and scrap at their set rates, divided by the batch quantity.
- An input that has its own recipe is marked, so a sub-assembly can be made first.
- Production entries (SJ01) and production orders (PRD1) are filled from the recipe for any quantity; the quantities can then be changed to what was actually used.

#### Points for the CA panel
- Is valuing by-products and scrap at a set rate (and reducing the main product's cost by it) the treatment you expect? Some businesses value scrap at nil until it is sold.
- Should abnormal wastage (above the recipe's normal %) be shown separately as a loss rather than staying in the product's cost?

#### Not yet
Multi-level explosion (sub-assemblies made automatically), alternate items, recipe versions with dates, routing and machine or labour rates.

<a id="f-mfg-02"></a>

### 16.1.2 MFG-02 Production entry and orders — In progress (75%)

_Record production, consume materials, add finished goods._ Phase 1.

**Where:** Inventory › Stock › `SJ01` Stock Journal

**Still to prove:** tests.

- PRD1 Production Orders: a plan to make a quantity of a product from a recipe, with an optional due date. Numbered PRD/YY-YY/0001.
- On saving, it shows the materials needed (with wastage), stock in hand and any shortage, and the estimated cost per unit.
- Production is entered on SJ01 Stock Journal ("Record Production" opens it filled from the order's pending quantity). A production entry issues the materials (valued at their stock rate on that date), brings in the product, and brings in by-products and scrap at their set rates. The product takes the cost of materials plus any extra cost (labour, power) less by-products and scrap. No accounting entry is posted: stock value moves between items, and the extra cost was already booked as an expense.
- A production entry against an order must produce the order's item, cannot be dated before the order, and is refused once the order is closed or cancelled. By-products and scrap cannot be valued above the cost consumed.
- The order shows made, pending, the actual cost per unit so far, materials planned, issued and still to issue, and its entries. State: Open, Part done, Completed, Closed, Cancelled.
- An order with production entries can only be closed (with a reason). One with none can be cancelled. Cancelling a production entry (on SJ01) gives back the pending quantity.

#### Points for the CA panel
- Work in progress: materials issued for an order not yet finished are not shown separately; they leave stock only when the production entry is saved. Do you need a WIP figure on the balance sheet for month-end?
- Should Numera post a journal for the extra cost absorbed into stock (to a "Cost of production transferred" ledger) so the P&L shows it, rather than relying only on closing stock?

#### Not yet
Issuing materials to the floor before production (WIP), job work out and in (ITC-04), machine and labour routing, production planning from sales orders.

<a id="f-mfg-03"></a>

### 16.1.3 MFG-03 Work in progress — In progress (75%)

_Track materials and cost in production._ Phase 2.

**Where:** Production › Manufacturing › `MRP1` Material Planning · Production › Manufacturing › `WIP1` Work in Progress · Production › Manufacturing › `CS01` Product Costing · Production › Manufacturing › `SCR1` Scrap and By-products

**Still to prove:** tests.

#### What it does
- Each company gets one **Work in Progress** godown (made the first time it is needed). It never becomes the default godown for purchases, sales, opening stock or stock journals.
- On a production order (PRD1), **Issue to WIP** moves the materials still to issue (BOM quantity for the pending output, with wastage, less what is already in WIP) from the store to the WIP godown. It is a stock transfer tagged with the order.
- **Make from WIP** records production: a stock journal against the order that uses from WIP the BOM quantity for the quantity made (capped at what is in WIP), or **everything left in WIP** when the order is completed. Scrap and by-products come in at their set rate as in MFG-02. Labour and overheads can be added.
- **Return to Store** moves unused material back (all, or chosen lines; never more than is in WIP for that order).
- **WIP register (WIP1)**: per order, the materials in WIP on a date, valued at the stock rate, with the age of the order. Orders closed or cancelled with material still in WIP are flagged "return to store"; orders open over 30 days are flagged. The total ties to the stock value of the WIP godown; any difference is shown as stock moved there by a plain transfer.

#### Accounting
- Issues and returns are transfers between godowns, so the value stays in closing stock and the balance sheet does not move. Inventory in the WIP godown is part of "Stock-in-trade / Raw materials" until production uses it.
- Production values the goods made at the cost of the material used plus labour and overheads, less scrap at its set rate (same as MFG-01/02).

#### Points for the CA panel
- Schedule III asks for inventories to be shown as raw materials, work-in-progress, finished goods and stock-in-trade. Here WIP is materials issued at their stock cost; labour and overheads are added only when the goods are made. Is that enough for the balance sheet note, or should conversion cost already spent be held in WIP too?
- Over-issued material is all used on completion (treated as normal loss in the finished cost). Should excess usage instead be shown as abnormal loss?

#### Not yet
- Splitting closing stock into raw materials / WIP / finished goods on the balance sheet note.
- Labour and overhead absorbed into WIP before completion; stage-wise (routing) WIP.
- Batch choice on issue (FIFO batches are taken).

<a id="f-mfg-04"></a>

### 16.1.4 MFG-04 Job work in and out (ITC-04) — In progress (75%)

_Send and receive material for job work, ITC-04 data._ Phase 2.

**Where:** Accounting › GST Returns › `IT04` ITC-04 Job Work · Production › Manufacturing › `JW01` Job Work Out · Production › Manufacturing › `JW02` Job Work In

**Still to prove:** tests.

#### Job work out (JW01): our goods sent to job workers (Section 143 CGST Act)
- **Delivery challan** (JWO/yy-yy/nnnn) to a job worker: items, quantity, type (inputs or capital goods), nature of job work. Goods move by stock transfer to a godown kept for that job worker ("At job worker: name"). They stay our stock at cost; no tax is charged.
- **Receipt back** (JWR/…) against a challan, with the job worker's challan number and date:
  - goods **made** from what was sent: a stock journal uses the sent goods (and waste) at the job worker and brings in the goods made, valued at the cost of what was used plus job charges entered;
  - goods coming back **as sent**: a transfer back to the store; waste or process loss is consumed at the job worker.
- Each challan line shows the balance still with the job worker and the due date: **1 year for inputs, 3 years for capital goods** (Section 143(1)(a),(b)). After that the line is flagged **overdue: deemed supply** on the day sent.
- Cancelling a receipt cancels its stock entries; a challan can be cancelled only after its receipts are cancelled.

#### Job work in (JW02): principals' goods with us
- Goods received from a principal (JWI/…) with their challan number and nature of job work. Not our stock: free-text description, unit, quantity, optional value.
- Returns (JWD/…) record what went back and waste; the register shows what is still held.
- Job charges are billed as a normal sales invoice of the service.

#### Form GST ITC-04 (IT04)
- Frequency from the previous year's aggregate turnover (setting gst.aato_prev): **annual** (due 25 April) up to ₹5 crore, **half-yearly** above it (due 25 October and 25 April). Rule 45(3).
- **Table 4**: goods sent in the period: job worker GSTIN (or state if unregistered), challan number and date, description, unit, quantity, taxable value (stock cost), inputs or capital goods.
- **Table 5A**: goods received back in the period: original challan, job worker's challan number and date, nature of job work, quantity, losses and wastes.
- Lists challans where the job worker's GSTIN is missing, and goods overdue (to be treated as supply).
- Export: two CSV files in the order of the offline tool's columns.

#### Points for the CA panel
- Taxable value on the challan is taken as stock cost (weighted average / FIFO per item). Is that acceptable under Rule 55, or should it be the transaction value of similar goods?
- Tax rates are not yet shown in Table 4 (the item's GST rate would be used). Needed for filing?
- Waste is valued at cost and goes into the cost of the goods made. Should saleable scrap at the job worker be handled as a by-product?

#### Not yet
- Table 5B (sent from one job worker to another) and 5C (supplied directly from the job worker's premises).
- Printing the Rule 55 delivery challan and e-way bill for job work movements.
- ITC-04 JSON for the portal; the deemed-supply invoice raised from the overdue list.

<a id="f-mfg-05"></a>

### 16.1.5 MFG-05 Scrap and by-products — In progress (75%)

_Record scrap and by-product output._ Phase 2.

**Where:** Production › Manufacturing › `MRP1` Material Planning · Production › Manufacturing › `WIP1` Work in Progress · Production › Manufacturing › `CS01` Product Costing · Production › Manufacturing › `SCR1` Scrap and By-products

**Still to prove:** tests.

- Bills of materials (MFG-01) list scrap and by-products with a quantity and a set rate. Production entries (MFG-02) take them into stock at that rate, and the rest of the cost goes to the main product.
- New report **Scrap and By-products (SCR1)** under Inventory, Manufacturing. For the period it shows:
  - each scrap or by-product item, the quantity made and its value at the set rate;
  - quantity sold and sale value, and the gain per unit over the set rate;
  - stock in hand and its value.
- Scrap is sold on a normal sales invoice at its own HSN and GST rate (e.g. metal scrap, with RCM where it applies).

#### Points for the CA panel
- Should the set rate follow the latest sale price of the scrap automatically?
- TCS on sale of scrap (Income-tax Act 2025, Form 143 code 1073, 1%) applies through the customer's TCS nature (TDS-01).

#### Not yet
- Normal vs abnormal loss split in costing (Ind AS 2, para 16).

<a id="f-mfg-06"></a>

### 16.1.6 MFG-06 Material planning (MRP) — In progress (75%)

_Plan purchases and production from orders._ Phase 2.

**Where:** Production › Manufacturing › `MRP1` Material Planning · Production › Manufacturing › `WIP1` Work in Progress · Production › Manufacturing › `CS01` Product Costing · Production › Manufacturing › `SCR1` Scrap and By-products

**Still to prove:** tests.

- New report **Material Planning (MRP1)** under Inventory, Manufacturing, as on today.
- **Make**: for each product on open sales orders, quantity still to deliver − stock − quantity still to make on open production orders = **to make**. This uses the product's default (or first active) bill of materials. Products with no bill of materials are shown as **to buy**.
- **Buy**: materials needed for open production orders (their pending quantity) and for the quantities to make, exploded through the bill of materials with wastage. Then needed − stock − pending on open purchase orders = **to buy**, with its value at stock rates.
- Buttons take the user to Production Orders and Purchase Order to act on the plan.

#### Not yet
- Multi-level BOMs: sub-assemblies are planned one level at a time.
- Lead times and dates (when to order).
- Reorder levels and safety stock (they are on Reorder report INV).
- Making production or purchase orders in one click.

<a id="f-mfg-07"></a>

### 16.1.7 MFG-07 Quality checks — In progress (75%)

_Inspect incoming and finished goods._ Phase 2.

**Where:** Production › Quality › `QC01` Inspections · Production › Quality › `QCP1` Inspection Plans · Production › Quality › `QCR1` Rejection Analysis

**Still to prove:** tests.

#### What it does
- **Inspection plan (QCP1)** per stock item: when it is inspected (on receipt from suppliers, after production, or both), the sample size (% of the lot, at least 1; blank = whole lot) and the parameters. A parameter is either a measured value with a lower and/or upper limit and a unit, or a pass / fail check.
- **Waiting for inspection (QC01)**: every purchase bill or goods receipt line (on receipt) and every production entry's main output (after production) of a planned item, not yet inspected, with the supplier and quantity. By-products and scrap at a set rate are not inspected.
- **Inspection**: results for each parameter are judged against the limits (verdict pass / fail). The inspector enters the quantity rejected; it moves by stock transfer from the receiving godown to the **Rejected Stock** godown (made the first time; never a default godown), ready for a purchase return, rework or scrap. Outcome: accepted, part rejected, or rejected.
- A failed result with nothing rejected needs a reason: it is recorded as **accepted on deviation**.
- Cancelling an inspection cancels its rejection transfer and puts the lot back in the queue.
- **Rejection Analysis (QCR1)**: by supplier and by item for the period: lots, quantity received, rejected, rejection %, failed lots and lots accepted on deviation; lots waiting and lots waiting over 7 days.

#### Accounting
- Inspection moves no value: rejected stock stays in closing stock at cost, in its own godown. The purchase return (debit note) or write-off is a separate, normal entry.

#### Points for the CA panel
- Rejected goods remain in stock at cost until returned or written off. Should a provision for loss be suggested when rejected stock is not returned within a set time?
- Input tax credit on goods rejected and returned is reversed by the debit note (Section 34). Nothing is reversed at inspection. Is that the right point?

#### Not yet
- Holding uninspected stock from sale or issue (quarantine).
- Inspection certificates (print) and photos.
- Link from supplier rejection rate into the supplier score (AI-08).

<a id="f-mfg-08"></a>

### 16.1.8 MFG-08 Product costing — In progress (75%)

_Cost per unit from materials, labour and overheads._ Phase 2.

**Where:** Production › Manufacturing › `MRP1` Material Planning · Production › Manufacturing › `WIP1` Work in Progress · Production › Manufacturing › `CS01` Product Costing · Production › Manufacturing › `SCR1` Scrap and By-products

**Still to prove:** tests.

- New report **Product Costing (CS01)** under Inventory, Manufacturing. For each product made in the period it shows:
  - **materials**: the stock value of what was consumed, at the valuation method's rate on the day;
  - **labour and overheads**: the "extra cost" added on the production entry;
  - **less scrap and by-products** at their set rate;
  - the total and the **cost per unit**.
- Where one entry makes several main products, costs are shared as the entry shared them (by cost share % or value).
- **Standard cost** is the product's default bill of materials at today's stock rates, less scrap credit. **Variance %** = (actual − standard) ÷ standard. Over +5% shows red, under −5% green.

#### Points for the CA panel
- Overheads are added per entry by hand. Should Numera offer absorption rates (e.g. ₹ per machine hour) by product?
- Cost records under the Companies (Cost Records and Audit) Rules, 2014 need a set format (CRA-1). It is not produced yet.

#### Not yet
- Absorption of overheads from the books into product cost.
- CRA-1 cost records.

<a id="f-16-2"></a>

## 16.2 Plant maintenance — 0 of 3 built

<a id="f-pm-01"></a>

### 16.2.1 PM-01 Machine register — In progress (75%)

_Machines and equipment with specs, location, warranty and history._ Phase 4.

**Where:** Production › Maintenance › `MCH1` Machines · Production › Maintenance › `PMS1` Preventive Maintenance · Production › Maintenance › `BRK1` Breakdowns and Jobs · Production › Maintenance › `SPR1` Spares and Downtime

**Still to prove:** tests.

#### What it does
- Machine: code (M0001 onwards, or typed; unique), name, category, make, model, serial number, location or line, installed on, warranty until, criticality (A stops production, B slows it, C standby), working hours a day (for availability), specifications (name and value pairs), optional link to the fixed asset it is booked as, status active, idle or scrapped.
- Hour meter readings by date; a reading lower than an earlier one (or higher than a later one) is refused. The latest reading is the machine's meter.
- List: open jobs ("Under repair"), breakdowns and maintenance cost in the last 12 months, warranty ending within 60 days or expired.
- Machine page: specifications, preventive plans with next due, and the full history of jobs with downtime and cost.

#### Points for the CA panel
- Maintenance cost is not added to the asset: repairs are revenue expenses; a major overhaul to be capitalised is entered in Fixed Assets.

<a id="f-pm-02"></a>

### 16.2.2 PM-02 Preventive maintenance — In progress (75%)

_Schedules by days or running hours, checklists and due alerts._ Phase 4.

**Where:** Production › Maintenance › `MCH1` Machines · Production › Maintenance › `PMS1` Preventive Maintenance · Production › Maintenance › `BRK1` Breakdowns and Jobs · Production › Maintenance › `SPR1` Spares and Downtime

**Still to prove:** tests.

#### What it does
- Plan per machine: the work, every so many days and/or every so many running hours (whichever comes first), checklist (one point a line), last done date and hours, active or paused.
- Next due: last done date + days (first time: from installation), and last done hours + interval against the hour meter. Overdue when either is passed; Due when within 7 days or within 10% of the hour interval (at least 8 hours).
- Start Job opens a preventive job with the checklist copied in; one open job per plan.
- Closing the job needs every checklist point ticked Done or Not OK (with a note); it sets the plan's last done date and hours, so the next due moves on.
- Summary on every maintenance screen: overdue, due soon, machines down, open jobs.

<a id="f-pm-03"></a>

### 16.2.3 PM-03 Breakdowns, spares and downtime — In progress (75%)

_Breakdown tickets, spares issued from stock, repair cost and downtime analysis._ Phase 4.

**Where:** Production › Maintenance › `MCH1` Machines · Production › Maintenance › `PMS1` Preventive Maintenance · Production › Maintenance › `BRK1` Breakdowns and Jobs · Production › Maintenance › `SPR1` Spares and Downtime

**Still to prove:** tests.

#### What it does
- Report Breakdown: machine, time it stopped (India time), what went wrong, technician. Job numbers MJ/0001 onwards.
- Spares issued from stock: a stock journal (consumption) is made through Inventory with the narration naming the job and machine; its stock value is added to the job's spares cost. A job with spares cannot be cancelled until those journals are cancelled.
- Close Job: work started and finished (not before the report), cause found and action taken (required for breakdowns), technician, labour cost, outside repair cost, hour meter. Downtime of a breakdown runs from the report to the finish; of a preventive job from start to finish.
- Analysis for a period (default last 90 days), per machine not scrapped: breakdowns, hours lost, MTBF = (planned hours - hours lost) / breakdowns, MTTR = hours lost / breakdowns, availability = (planned - lost) / planned, where planned = days x working hours a day; preventive jobs done; spares, labour and outside cost. Worst machines first. Causes summed (same cause in any letter case counts together) and spares used by item.

#### Points for the CA panel
- Labour and outside repair costs are recorded on the job for analysis; the bills themselves are entered in Purchases or Payments as usual (no double booking).
- Spares consumption is valued at the stock valuation rate on the date.

<a id="f-16-3"></a>

## 16.3 Shop floor — 0 of 2 built

<a id="f-sfc-01"></a>

### 16.3.1 SFC-01 Floor production entry — In progress (75%)

_Production, rejection and machine time entered on tablets at the machine._ Phase 4.

**Where:** Production › Shop Floor › `SFE1` Floor Entry · Production › Shop Floor › `OEE1` Machine Efficiency (OEE)

**Still to prove:** tests.

#### What it does
- One entry per machine, shift, item and day (FE/0001): operator, planned minutes (shift length less break; a night shift running past midnight is counted right; with no shift, the machine's hours a day), good and rejected quantity, rejection reasons (must add up to the rejected quantity), and stoppages with reason and minutes (cannot be more than the planned time).
- Ideal output per hour is set for each machine and item (Ideal Rates) and copied onto the entry, so later rate changes do not rewrite history.
- With a production order: a production entry (stock journal) is booked on the same date: materials for everything made (good + rejected) by the bill of materials, good pieces into stock, by-products and scrap at their set rates. The order's produced quantity goes up.
- Without an order: time and output only, nothing booked.
- Cancel with a reason: the production entry is cancelled too.
- Big, simple fields so it can be filled on a tablet at the machine.

<a id="f-sfc-02"></a>

### 16.3.2 SFC-02 Machine efficiency (OEE) — In progress (75%)

_Availability, performance and quality by machine and shift._ Phase 4.

**Where:** Production › Shop Floor › `SFE1` Floor Entry · Production › Shop Floor › `OEE1` Machine Efficiency (OEE)

**Still to prove:** tests.

#### Rules
- Availability = running time / planned time (running = planned less stoppages).
- Performance = ideal time for all pieces made (good + rejected, at the ideal rate) / running time, capped at 100%.
- Quality = good / (good + rejected).
- OEE = availability x performance x quality. Groups add up minutes and pieces before dividing, so long shifts weigh more.
- Colours: 85% and above green, 60 to 85% amber, below 60% red.

#### What it shows
- For a date range: OEE, availability, performance and quality overall, and by machine, shift, item or day.
- Stoppage losses ranked by minutes; rejection reasons ranked by quantity (rejections without a reason show as Not given); breakdowns logged in Maintenance for the same period.

<a id="f-16-4"></a>

## 16.4 Product lifecycle — 0 of 8 built

Module notes: `docs/plm.md`.

<a id="f-plm-01"></a>

### 16.4.1 PLM-01 Parts and products — In progress (75%)

_Engineering part master: part number (own or PRT series), name, category, unit, make or buy, lifecycle (concept, design, prototype, released, obsolete) with revision letter, link to the stock item, owner, lead time, unit cost for parts not in stock, approved makers with maker part numbers, supplier and preferred maker, compliance tags (RoHS, REACH, BIS...); moves before release without a change order; take parts and BOMs from existing manufacturing BOMs._ Phase 4.

**Where:** Production › Product Lifecycle › `PLD1` PLM Dashboard · Production › Product Lifecycle › `PLP1` Parts and Products · Production › Product Lifecycle › `PLB1` BOM Revisions · Production › Product Lifecycle › `PLW1` Where Used · Production › Product Lifecycle › `PLF1` Drawings and Documents · Production › Engineering Changes › `PLR1` Change Requests · Production › Engineering Changes › `PLE1` Change Orders · Production › Engineering Changes › `PLI1` Change Impact

**Still to prove:** tests.

#### What it does
Engineering part master: part number (own or PRT series), name, category, unit, make or buy, lifecycle (concept, design, prototype, released, obsolete) with revision letter, link to the stock item, owner, lead time, unit cost for parts not in stock, approved makers with maker part numbers, supplier and preferred maker, compliance tags (RoHS, REACH, BIS...); moves before release without a change order; take parts and BOMs from existing manufacturing BOMs.

#### Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

#### Where it is
- Tables: plm_part, plm_part_mfr, plm_part_rev (migration 1100_plm.sql).
- API: GET /api/plm/parts, POST /api/plm/parts, PUT /api/plm/parts/:id, POST /api/plm/parts/:id/lifecycle, POST /api/plm/parts/from-boms.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm02, plm01).

#### Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

<a id="f-plm-02"></a>

### 16.4.2 PLM-02 BOM revisions, compare and where-used — In progress (75%)

_Engineering BOM per part kept as revisions (draft, in review, released, superseded; one released at a time); lines with quantity, wastage and position; loop and obsolete-part checks; first release direct, later revisions only by change order; release makes the default manufacturing BOM when the part has a stock item; compare two revisions with cost; indented multi-level view; where-used up to the top products._ Phase 4.

**Where:** Production › Product Lifecycle › `PLD1` PLM Dashboard · Production › Product Lifecycle › `PLP1` Parts and Products · Production › Product Lifecycle › `PLB1` BOM Revisions · Production › Product Lifecycle › `PLW1` Where Used · Production › Product Lifecycle › `PLF1` Drawings and Documents · Production › Engineering Changes › `PLR1` Change Requests · Production › Engineering Changes › `PLE1` Change Orders · Production › Engineering Changes › `PLI1` Change Impact

**Still to prove:** tests.

#### What it does
Engineering BOM per part kept as revisions (draft, in review, released, superseded; one released at a time); lines with quantity, wastage and position; loop and obsolete-part checks; first release direct, later revisions only by change order; release makes the default manufacturing BOM when the part has a stock item; compare two revisions with cost; indented multi-level view; where-used up to the top products.

#### Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

#### Where it is
- Tables: plm_bom, plm_bom_line (migration 1100_plm.sql).
- API: GET /api/plm/boms, POST /api/plm/boms, PUT /api/plm/boms/:id, POST /api/plm/boms/:id/release, GET /api/plm/boms/compare, GET /api/plm/boms/:id/tree, GET /api/plm/where-used/:id.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm03).

#### Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

#### Not covered yet
- Variants and configurable products (150% BOM) are not planned yet.
- Routings and operations stay in Manufacturing.

<a id="f-plm-03"></a>

### 16.4.3 PLM-03 Drawings and documents — In progress (75%)

_Numbered drawings, specifications, CAD models, datasheets, test reports and work instructions on a part, with a revision letter; every uploaded file kept as a version (up to 10 MB) and downloadable; check-out and check-in so two people do not work on the same file; release freezes a revision; a released document of a released part is revised or retired only by a change order._ Phase 4.

**Where:** Production › Product Lifecycle › `PLD1` PLM Dashboard · Production › Product Lifecycle › `PLP1` Parts and Products · Production › Product Lifecycle › `PLB1` BOM Revisions · Production › Product Lifecycle › `PLW1` Where Used · Production › Product Lifecycle › `PLF1` Drawings and Documents · Production › Engineering Changes › `PLR1` Change Requests · Production › Engineering Changes › `PLE1` Change Orders · Production › Engineering Changes › `PLI1` Change Impact

**Still to prove:** tests.

#### What it does
Numbered drawings, specifications, CAD models, datasheets, test reports and work instructions on a part, with a revision letter; every uploaded file kept as a version (up to 10 MB) and downloadable; check-out and check-in so two people do not work on the same file; release freezes a revision; a released document of a released part is revised or retired only by a change order.

#### Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

#### Where it is
- Tables: plm_doc, plm_doc_file (migration 1100_plm.sql).
- API: GET /api/plm/docs, POST /api/plm/docs, POST /api/plm/docs/:id/checkout, POST /api/plm/docs/:id/files, POST /api/plm/docs/:id/release, POST /api/plm/docs/:id/revise.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm06).

#### Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

#### Not covered yet
- No CAD plug-ins (SolidWorks, Inventor, NX) and no 3D viewer in the browser: files are uploaded and downloaded.

<a id="f-plm-04"></a>

### 16.4.4 PLM-04 Change requests — In progress (75%)

_Anyone in the company raises a change request on a part (defect or field failure, cost reduction, improvement, customer, supplier, compliance) with priority and the complaint or CAPA it came from; engineering accepts, rejects with a reason or reopens; one click turns it into a change order._ Phase 4.

**Where:** Production › Product Lifecycle › `PLD1` PLM Dashboard · Production › Product Lifecycle › `PLP1` Parts and Products · Production › Product Lifecycle › `PLB1` BOM Revisions · Production › Product Lifecycle › `PLW1` Where Used · Production › Product Lifecycle › `PLF1` Drawings and Documents · Production › Engineering Changes › `PLR1` Change Requests · Production › Engineering Changes › `PLE1` Change Orders · Production › Engineering Changes › `PLI1` Change Impact

**Still to prove:** tests.

#### What it does
Anyone in the company raises a change request on a part (defect or field failure, cost reduction, improvement, customer, supplier, compliance) with priority and the complaint or CAPA it came from; engineering accepts, rejects with a reason or reopens; one click turns it into a change order.

#### Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

#### Where it is
- Tables: plm_ecr (migration 1100_plm.sql).
- API: GET /api/plm/ecrs, POST /api/plm/ecrs, POST /api/plm/ecrs/:id/decide, POST /api/plm/ecrs/:id/convert.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm07).

#### Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

#### Not covered yet
- Suppliers cannot raise requests from the supplier portal yet.

<a id="f-plm-05"></a>

### 16.4.5 PLM-05 Engineering change orders — In progress (75%)

_Change orders of four kinds: BOM change (new revision copied from the released one and edited inside the order), document revision or retirement, lifecycle move, make obsolete; title, reason, priority, owner, due date, effective date, old stock disposition; apply supersedes the old revision, makes the new manufacturing BOM the default, moves open production orders not yet started, updates the standard cost from the rolled-up cost, retires documents and manufacturing BOMs of an obsolete part._ Phase 4.

**Where:** Production › Product Lifecycle › `PLD1` PLM Dashboard · Production › Product Lifecycle › `PLP1` Parts and Products · Production › Product Lifecycle › `PLB1` BOM Revisions · Production › Product Lifecycle › `PLW1` Where Used · Production › Product Lifecycle › `PLF1` Drawings and Documents · Production › Engineering Changes › `PLR1` Change Requests · Production › Engineering Changes › `PLE1` Change Orders · Production › Engineering Changes › `PLI1` Change Impact

**Still to prove:** tests.

#### What it does
Change orders of four kinds: BOM change (new revision copied from the released one and edited inside the order), document revision or retirement, lifecycle move, make obsolete; title, reason, priority, owner, due date, effective date, old stock disposition; apply supersedes the old revision, makes the new manufacturing BOM the default, moves open production orders not yet started, updates the standard cost from the rolled-up cost, retires documents and manufacturing BOMs of an obsolete part.

#### Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

#### Where it is
- Tables: plm_eco, plm_eco_event (migration 1100_plm.sql).
- API: GET /api/plm/ecos, POST /api/plm/ecos, PUT /api/plm/ecos/:id, POST /api/plm/ecos/:id/apply, POST /api/plm/ecos/:id/cancel.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm04, plm05).

#### Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

#### Not covered yet
- An approved order is applied by a person on or after its effective date; it is not applied automatically at midnight.

<a id="f-plm-06"></a>

### 16.4.6 PLM-06 Change impact — In progress (75%)

_Before applying: cost per unit now and after (rolled up through every level from stock rates or unit costs), change per year on a given or last-12-months quantity, parts added, removed and changed, stock and value of removed parts and whether they are used elsewhere, open purchase orders for them, open production orders on the present BOM, assemblies above and drawings to check; warnings._ Phase 4.

**Where:** Production › Product Lifecycle › `PLD1` PLM Dashboard · Production › Product Lifecycle › `PLP1` Parts and Products · Production › Product Lifecycle › `PLB1` BOM Revisions · Production › Product Lifecycle › `PLW1` Where Used · Production › Product Lifecycle › `PLF1` Drawings and Documents · Production › Engineering Changes › `PLR1` Change Requests · Production › Engineering Changes › `PLE1` Change Orders · Production › Engineering Changes › `PLI1` Change Impact

**Still to prove:** tests.

#### What it does
Before applying: cost per unit now and after (rolled up through every level from stock rates or unit costs), change per year on a given or last-12-months quantity, parts added, removed and changed, stock and value of removed parts and whether they are used elsewhere, open purchase orders for them, open production orders on the present BOM, assemblies above and drawings to check; warnings.

#### Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

#### Where it is
- Tables: plm_bom, plm_eco (migration 1100_plm.sql).
- API: GET /api/plm/ecos/:id/impact.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm05, plm07).

#### Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

#### Not covered yet
- Labour and overhead come from the last standard cost; routings are not costed here.

<a id="f-plm-07"></a>

### 16.4.7 PLM-07 Change stages and approvers — In progress (75%)

_Stages for each kind of change order (draft first), each with no approval, any one approver or every approver, and named approvers (none named = anyone who may edit); approve or reject with comments, reject sends the order back to draft; waiting-for-me list; a stage cannot be removed while an order sits on it._ Phase 4.

**Where:** Production › Product Lifecycle › `PLD1` PLM Dashboard · Production › Product Lifecycle › `PLP1` Parts and Products · Production › Product Lifecycle › `PLB1` BOM Revisions · Production › Product Lifecycle › `PLW1` Where Used · Production › Product Lifecycle › `PLF1` Drawings and Documents · Production › Engineering Changes › `PLR1` Change Requests · Production › Engineering Changes › `PLE1` Change Orders · Production › Engineering Changes › `PLI1` Change Impact

**Still to prove:** tests.

#### What it does
Stages for each kind of change order (draft first), each with no approval, any one approver or every approver, and named approvers (none named = anyone who may edit); approve or reject with comments, reject sends the order back to draft; waiting-for-me list; a stage cannot be removed while an order sits on it.

#### Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

#### Where it is
- Tables: plm_stage, plm_eco_event (migration 1100_plm.sql).
- API: GET /api/plm/stages, PUT /api/plm/stages/:kind, POST /api/plm/ecos/:id/approve, POST /api/plm/ecos/:id/reject, POST /api/plm/ecos/:id/move.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm05, plm04).

#### Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

<a id="f-plm-08"></a>

### 16.4.8 PLM-08 PLM dashboard, product history and alerts — In progress (75%)

_Dashboard of parts by lifecycle, open change orders by stage, waiting for my approval, past due, approved to apply, new change requests, average days to apply, documents checked out and releases this month; full history of a part (revisions, BOMs, documents, requests, orders, where-used); PLM alerts in the app Alerts; module can be switched off without breaking manufacturing._ Phase 4.

**Where:** Production › Product Lifecycle › `PLD1` PLM Dashboard · Production › Product Lifecycle › `PLP1` Parts and Products · Production › Product Lifecycle › `PLB1` BOM Revisions · Production › Product Lifecycle › `PLW1` Where Used · Production › Product Lifecycle › `PLF1` Drawings and Documents · Production › Engineering Changes › `PLR1` Change Requests · Production › Engineering Changes › `PLE1` Change Orders · Production › Engineering Changes › `PLI1` Change Impact

**Still to prove:** tests.

#### What it does
Dashboard of parts by lifecycle, open change orders by stage, waiting for my approval, past due, approved to apply, new change requests, average days to apply, documents checked out and releases this month; full history of a part (revisions, BOMs, documents, requests, orders, where-used); PLM alerts in the app Alerts; module can be switched off without breaking manufacturing.

#### Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

#### Where it is
- Tables: plm_part_rev, plm_eco (migration 1100_plm.sql).
- API: GET /api/plm/dashboard, GET /api/plm/alerts, GET /api/plm/parts/:id.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm08).

#### Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

<a id="f-17"></a>

# 17 HRMS — 0 of 23 built

Menu groups: **People** (EM01, ORG1, ORC1, HLT1, EAS1, EXT1, FNF1, HRA1) · **Hiring** (RC01, RC02, OB01) · **Time and Leave** (AT01, LV01, BIO1, SH01, RS01, ATR1) · **Staff Planning** (SPB1, SPO1, SPM1, SPY1, SPA1, SPS1) · **Performance** (APR1, TRG1, SKL1) · **Payroll** (PY01, SST1, PHD1, PSL1, LN01, GRT1) · **Statutory** (STA1, TAX1, F130, F138) · **Claims** (EC01, TRV1, TPL1).

<a id="f-17-1"></a>

## 17.1 Payroll and HR — 0 of 18 built

<a id="f-hr-01"></a>

### 17.1.1 HR-01 Employees, attendance and leave — In progress (75%)

_Employee master, attendance, leave._ Phase 3.

**Where:** HRMS › People › `EM01` Employees · HRMS › Time and Leave › `AT01` Attendance · HRMS › Time and Leave › `LV01` Leave

**Still to prove:** tests.

#### What it does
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
- Approval by the employee's manager (a user linked to the manager's employee record) or the office (owner, accountant). Nobody approves their own leave. The employee or the office can cancel. Every change is in the audit log.

#### Points for the CA panel
- Loss of pay counts a "not marked" working day as paid; should unmarked days count as absent at payroll time?
- Leave accrual is monthly pro-rata of the yearly days; some firms credit the full year on 1 April. Should this be a setting?
- Sandwich rule (weekly off between two leave days counted as leave) is not applied. Needed?

#### Not yet
- Salary structure and payroll run (HR-02 onwards), PF/ESI/PT/TDS on salary, payslips.
- Biometric or mobile punch-in import; shift timings and late marks.
- Leave encashment and lapse at year end (carry limit is stored, not yet applied).

<a id="f-hr-02"></a>

### 17.1.2 HR-02 Salary structures and payslips — In progress (75%)

_Earnings, deductions, payslips._ Phase 3.

**Where:** HRMS › Payroll › `PY01` Run Payroll · HRMS › Payroll › `SST1` Salary Structures · HRMS › Payroll › `PHD1` Pay Heads · HRMS › Payroll › `PSL1` Payslips · HRMS › Payroll › `LN01` Loans and Advances · HRMS › Payroll › `GRT1` Gratuity · HRMS › Statutory › `STA1` PF, ESI and PT · HRMS › Statutory › `TAX1` Income Tax on Salary

**Still to prove:** tests.

#### What it does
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

#### Points for the CA panel
- Proration uses calendar days of the month (26-day or 30-day basis is used by some firms). Should this be a setting?
- Overtime base takes all fixed earnings; the Factories Act "ordinary rate of wages" is basic + allowances excluding bonus and overtime. Confirm.
- Rounding: each head to the nearest rupee.

#### Not yet
- PF, ESI, professional tax, LWF (HR-03); TDS on salary and Form 16 / Form 130 (HR-04); loans, gratuity, NPS (HR-05).
- Bank transfer file per employee (use E-Payments for now); arrears worked out automatically for back-dated raises.
- Cost centre split of salary; payslip by email.

<a id="f-hr-03"></a>

### 17.1.3 HR-03 PF, ESI, professional tax, LWF — In progress (75%)

_Statutory deductions and challans._ Phase 3.

**Where:** HRMS › Payroll › `PY01` Run Payroll · HRMS › Payroll › `SST1` Salary Structures · HRMS › Payroll › `PHD1` Pay Heads · HRMS › Payroll › `PSL1` Payslips · HRMS › Payroll › `LN01` Loans and Advances · HRMS › Payroll › `GRT1` Gratuity · HRMS › Statutory › `STA1` PF, ESI and PT · HRMS › Statutory › `TAX1` Income Tax on Salary

**Still to prove:** tests.

#### What it does
- PF wages: pay heads marked "PF wage" (Basic, DA, Special Allowance by default). Under the Code on Wages, if the excluded heads (HRA, conveyance, overtime, bonus...) are more than half of the month's pay, the excess is added to PF wages.
- PF: employee 12% of PF wages up to the ceiling (or on full wages if the company sets hr.pf_full_wages). Employer 12% split: EPS 8.33% on wages up to the ceiling (nil when the member is 58 or older; the whole 12% then goes to EPF) and EPF the rest. EDLI 0.5% and admin 0.5% (minimum Rs 500 a month, topped up when the challan is paid). Ceiling Rs 15,000; Rs 25,000 for months ending on or after 17 Sep 2026. Employees with PF switched off are left out.
- ESI: employee 0.75%, employer 3.25% of ESI wages (heads marked "ESI wage"; overtime counts for contribution but not for coverage). Covered when the full-month wages are Rs 21,000 or less at the start of the contribution period (April to September, October to March); once covered, stays covered to the end of the period. No employee share when the average daily wage is Rs 176 or less. Rounded up to the next rupee.
- Professional tax by the employee's state (else the company's state): Maharashtra (men: up to 7,500 nil, 7,501-10,000 Rs 175, above Rs 200 with Rs 300 in February; women: nil up to 25,000), Karnataka (nil below 25,000, Rs 200, Rs 300 in February), Gujarat (nil below 12,000, then Rs 200), West Bengal (110/130/150/200 slabs), Telangana and Andhra Pradesh (150/200). Other states: the company sets its slabs (hr.pt_slabs).
- Labour welfare fund by state and month from the setting hr.lwf (default Maharashtra June and December 25 + 75; Karnataka December 50 + 100).
- Salary journal now also has: Dr Employer PF and EDLI / Employer ESI / Employer LWF; Cr PF Payable, ESI Payable, Professional Tax Payable, LWF Payable (employee and employer shares together).
- STA1: dues per month with due dates (PF and ESI 15th of the next month, LWF 15th, PT end of the next month), PF ECR text file (UAN#~#Name#~#Gross#~#EPF wages#~#EPS wages#~#EDLI wages#~#EE share#~#EPS#~#ER share#~#NCP days#~#Refund), ESI list, PT and LWF lists, warnings for missing UAN / IP numbers, and payment of each challan from the bank (late payments are marked in the narration).
- Payslip shows employer contributions separately (not taken from pay).

#### Points for the CA panel
- PT due dates and periodicity differ by state (Maharashtra monthly/annual by liability, Karnataka by 20th); confirm the defaults.
- LWF amounts and months in the default setting need checking for each state the client uses.
- EPS for members who joined after 1 Sep 2014 with wages above the ceiling is not separated (they are not EPS members); mark such employees by switching PF to full wages? Needs a per-employee "EPS member" flag.
- Interest (7Q/14B) and ESI interest on late payment are not worked out.

#### Not yet
- Uploading to EPFO / ESIC portals (files are made, portals are used by hand).
- Professional tax for Tamil Nadu, Kerala (half-yearly) and Madhya Pradesh (annual slabs) beyond own slabs.
- ESI and PF on arrears; international workers.

<a id="f-hr-04"></a>

### 17.1.4 HR-04 Salary TDS and Form 130 — In progress (75%)

_TDS on salary and annual certificate._ Phase 3.

**Where:** HRMS › Payroll › `PY01` Run Payroll · HRMS › Payroll › `SST1` Salary Structures · HRMS › Payroll › `PHD1` Pay Heads · HRMS › Payroll › `PSL1` Payslips · HRMS › Payroll › `LN01` Loans and Advances · HRMS › Payroll › `GRT1` Gratuity · HRMS › Statutory › `STA1` PF, ESI and PT · HRMS › Statutory › `TAX1` Income Tax on Salary

**Still to prove:** tests.

#### What it does
- Each employee has a tax regime (new by default) and a yearly declaration: rent a month (landlord PAN needed above Rs 1 lakh a year), metro city, 80C, 80D, 80CCD(1B), home-loan interest, other income, and salary, TDS and professional tax from an earlier employer this year.
- New regime: nil to Rs 4 lakh; 5% to 8 lakh; 10% to 12 lakh; 15% to 16 lakh; 20% to 20 lakh; 25% to 24 lakh; 30% above. Standard deduction Rs 75,000. Rebate up to Rs 60,000 when total income is Rs 12 lakh or less, with marginal relief just above (tax not more than the income above Rs 12 lakh).
- Old regime: nil to Rs 2.5 lakh (Rs 3 lakh at 60, Rs 5 lakh at 80); 5% to 5 lakh; 20% to 10 lakh; 30% above. Standard deduction Rs 50,000, professional tax (up to 5,000), HRA exemption (least of HRA received, rent less 10% of basic + DA, 50% or 40% of basic + DA), home-loan interest up to Rs 2 lakh, 80C up to 1.5 lakh including the employee's PF, 80D up to Rs 1 lakh, 80CCD(1B) up to Rs 50,000. Rebate Rs 12,500 up to Rs 5 lakh.
- Surcharge 10% above Rs 50 lakh, 15% above Rs 1 crore, 25% above Rs 2 crore (37% above Rs 5 crore in the old regime). Cess 4%. Total income rounded to Rs 10.
- Monthly TDS on the payslip = (tax on the year's estimated salary − TDS already deducted this year, including by an earlier employer) ÷ months left including this one. Estimated salary = posted payslips this year + this month + the regular monthly pay for the rest of the year. Overtime and one-off lines count only when paid.
- TAX1 shows each person's estimated salary, tax under both regimes and TDS so far.
- TDS goes to TDS Payable in the salary journal; STA1 shows it as due by the 7th of the next month (30 April for March) and pays the challan.
- Form 130 (replaces Form 16): Part A salary paid, tax deducted and challans by quarter; Part B the computation from the year's posted salary. Warns when the employee PAN or company TAN is missing. Print / save as PDF.
- Form 138 (replaces Form 24Q): the quarter's rows per employee and month (PAN, paid on, amount, TDS), deposits, and due date (31 Jul, 31 Oct, 31 Jan, 31 May). Rows without PAN are flagged (higher rate applies).

#### Points for the CA panel
- Surcharge marginal relief is not applied yet.
- Perquisites, employer NPS (80CCD(2)), leave encashment and gratuity exemptions are not in the computation yet (HR-05 adds loans and NPS).
- Section numbers under the 2025 Act are not printed on the forms; confirm the exact form layouts once the CBDT utilities are final.

#### Not yet
- FVU / text file for uploading Form 138; Annexure II salary details in the Q4 statement.
- Proof checking of declarations by the employer; employee self-service entry.

<a id="f-hr-05"></a>

### 17.1.5 HR-05 Gratuity, NPS, loans and advances — In progress (75%)

_Employee loans, advances, gratuity and NPS._ Phase 3.

**Where:** HRMS › Payroll › `PY01` Run Payroll · HRMS › Payroll › `SST1` Salary Structures · HRMS › Payroll › `PHD1` Pay Heads · HRMS › Payroll › `PSL1` Payslips · HRMS › Payroll › `LN01` Loans and Advances · HRMS › Payroll › `GRT1` Gratuity · HRMS › Statutory › `STA1` PF, ESI and PT · HRMS › Statutory › `TAX1` Income Tax on Salary

**Still to prove:** tests.

#### What it does
- Loans and salary advances: amount, monthly recovery, date given, month recovery starts. Paid out from the bank (Dr Loans and Advances to Employees, Cr bank). Each payroll deducts the instalment (never more than the balance or the pay left after other deductions) and credits the loan account. A month can be skipped; a direct repayment by the employee is taken as a receipt; a cleared loan is closed.
- NPS: PRAN (12 digits), employer contribution up to 14% of basic + DA (80CCD(2) limit for the new regime), employee contribution. Employee share is deducted from pay; employer share is an expense; both go to NPS Payable.
- Gratuity: 15 days' wages for each completed year at 26 working days a month; a part year over 6 months counts as a year; wages = basic + DA from the latest posted payslip with the Code on Wages 50% add-back; limit Rs 20 lakh. Due after 5 years of service, 1 year for fixed-term employees (Code on Social Security); earlier only for death or disablement.
- Gratuity liability against the provision in the books; one click posts the journal for the difference (Dr Gratuity, Cr Provision for Gratuity). Paying gratuity on leaving takes it from the provision; it can be paid once per employee.

#### Points for the CA panel
- Perquisite value of interest-free or concessional loans above Rs 2 lakh is not added to taxable salary yet; the screen reminds.
- The 5-year rule's 240-day / 4 years 240 days interpretation is applied as "more than 4 years 6 months"; confirm.
- Gratuity provision is the arithmetic liability, not an actuarial valuation (Ind AS 19 / AS 15 need an actuary).
- Employer NPS above the 80CCD(2) limit and the Rs 7.5 lakh aggregate limit (PF + NPS + superannuation) are not yet taxed as perquisites.

#### Not yet
- NPS contribution file for the CRA (Protean / KFintech) upload.
- Interest on loans; loan agreement printing.
- Full and final settlement screen (leave encashment, notice pay) on leaving.

<a id="f-hr-06"></a>

### 17.1.6 HR-06 Expense claims — In progress (75%)

_Employees submit claims; approved claims post to the books._ Phase 3.

**Where:** HRMS › Claims › `EC01` Expense Claims

**Still to prove:** tests.

#### What it does
- A claim (EC/0001...) has a title, lines (date, expense head, amount, bill number, note) and bills attached per line (JPG, PNG, WebP or PDF up to 2 MB).
- An employee linked to a user can claim for themselves; the office can claim for anyone.
- Checks: date not in the future or before joining; the head must be an expense ledger; a line above the set amount (setting hr.claim_receipt_above, default Rs 500) needs a bill before it can be submitted.
- Approval by the employee's manager or the office; nobody approves their own claim; a rejection needs a reason and the claim can be corrected and sent again.
- Booking (accounts): journal Dr each expense head, Cr Employee Reimbursements Payable.
- Repay from the bank (payment voucher) or with the next salary: a "Reimbursement" line on the payslip that is not taxed and not PF/ESI wages, and debits the reimbursements payable instead of salary expense. Cancelling that payroll puts the claim back to booked.
- Cancel: a booked claim's journal is cancelled; a paid claim cannot be cancelled here.

#### Keyboard (all screens, added with this feature)
- Enter moves to the next field (Shift+Enter back), Ctrl+Enter or Ctrl+S presses the card's main button, Arrow Up/Down move through list rows and Enter opens one, arrows move around grids (attendance), Alt+Left/Right switch tabs, Esc closes a side form. Fields with their own Enter action (scan boxes, quick add) keep it.

#### Points for the CA panel
- GST on employee bills is not taken as input credit (bills are usually not in the company's GSTIN); confirm.
- Per-diem / mileage rates and category limits by grade are not set yet.

#### Not yet
- Advance against a trip, settled by the claim; mobile capture of bills (mobile app).

<a id="f-hr-07"></a>

### 17.1.7 HR-07 Biometric attendance import — In progress (75%)

_Load punch files from attendance machines; marks present, half day, late and overtime._ Phase 3.

**Where:** HRMS › People › `FNF1` Full and Final · HRMS › Hiring › `RC01` Job Openings · HRMS › Hiring › `RC02` Candidates · HRMS › Hiring › `OB01` Onboarding · HRMS › Time and Leave › `BIO1` Device Attendance · HRMS › Time and Leave › `SH01` Shifts · HRMS › Time and Leave › `RS01` Shift Roster · HRMS › Performance › `APR1` Appraisals

**Still to prove:** tests.

#### What it does
- Loads the punch file exported from a biometric, face or card machine. Three standard layouts are read without set-up:
  - Device log (attlog.dat / .txt, as from ZKTeco, eSSL, Realtime, Mantra and similar): one punch per line, the user number first, then date and time.
  - Punch list (CSV or Excel): a header row with an employee or device code column and a date-time column, or date and time separately.
  - Daily In/Out report (CSV or Excel): code, date, in time and out time.
- Dates in yyyy-mm-dd, dd-mm-yyyy, dd/mm/yy and 3-Nov-2026 forms; 24-hour or AM/PM times. Excel dates are read as dates.
- Employees are matched by the device number set on Shifts, or else by the employee code. Leading zeros are ignored. Unknown numbers are listed so they can be set.
- A preview shows the format, the period, punches matched and not matched before anything is saved.
- Each day is worked out from the first and last punch in that person's shift (roster first, then their usual shift, then the first active shift, else 9:00 to 18:00 with 1 hour break):
  - worked time = last minus first, less the break when over 5 hours;
  - present when worked is at least the full-day hours less the grace; half day when at least the half-day hours; absent below that;
  - one punch only = present with a "missed punch" note for checking;
  - late = minutes after the shift start beyond the grace;
  - overtime = whole half-hours over the full day once over the "overtime after" minutes; all hours on a weekly off or holiday (marked WO / HO with the hours).
- Night shifts (end before start): punches up to 4 hours after the shift end count for the day the shift began.
- Days marked by hand are kept unless "Replace them with the device" is ticked; full-day approved leave is always kept. Loading the same file again adds no duplicate punches.
- The overtime and paid days flow into payroll through the attendance sheet (AT01).
- Day Register: in, out, hours worked, late minutes and overtime for everyone on a chosen day; export to CSV.

#### Points for the CA panel
- Overtime rate is set on the OT pay head (Factories Act s.59: twice the ordinary rate); confirm the half-hour rounding.
- Late coming is shown but not deducted; a late-coming rule (e.g. 3 lates = half day) is not set.

<a id="f-hr-08"></a>

### 17.1.8 HR-08 Shifts and roster — In progress (75%)

_Shifts with grace and overtime rules, device numbers, weekly roster._ Phase 3.

**Where:** HRMS › People › `FNF1` Full and Final · HRMS › Hiring › `RC01` Job Openings · HRMS › Hiring › `RC02` Candidates · HRMS › Hiring › `OB01` Onboarding · HRMS › Time and Leave › `BIO1` Device Attendance · HRMS › Time and Leave › `SH01` Shifts · HRMS › Time and Leave › `RS01` Shift Roster · HRMS › Performance › `APR1` Appraisals

**Still to prove:** tests.

#### What it does
- Shifts: code, name, start and end time (overnight when the end is before the start), break minutes, grace for late coming, hours for a full and a half day, overtime after (minutes over a full day), in use or not.
- Each employee gets a usual shift and their device number on the same screen. A device number can belong to only one employee.
- Roster by week: each cell is Usual (their shift and weekly offs), Off (a different day off) or a shift. "Put everyone on" fills the week for working days. Up to 31 days can be saved at once.
- Device attendance uses the roster day first, then the usual shift.

#### Points for the CA panel
- Weekly rest (Factories Act s.52 / Shops and Establishments Acts): the roster does not yet warn when someone has no day off in 7 days.

<a id="f-hr-09"></a>

### 17.1.9 HR-09 Full and final settlement — In progress (75%)

_Last salary, leave encashment, gratuity, notice and loan recovery, posted and paid._ Phase 3.

**Where:** HRMS › People › `FNF1` Full and Final · HRMS › Hiring › `RC01` Job Openings · HRMS › Hiring › `RC02` Candidates · HRMS › Hiring › `OB01` Onboarding · HRMS › Time and Leave › `BIO1` Device Attendance · HRMS › Time and Leave › `SH01` Shifts · HRMS › Time and Leave › `RS01` Shift Roster · HRMS › Performance › `APR1` Appraisals

**Still to prove:** tests.

#### What it does
- Inputs: employee, resignation date, last working day, reason, notice period and days served, waive notice, encash leave, other amounts to pay or recover.
- Worked out:
  - salary for the last month up to the last day, from the attendance sheet (days after the last day are not paid), with PF, ESI, PT, TDS, loan and claim lines as on a payslip; not added again when that month is already in a posted payroll run;
  - leave encashment: earned leave balance on the last day x (Basic + DA) / 26;
  - gratuity (Payment of Gratuity Act): 15/26 x last wages x completed years (more than 6 months counts as a year), after 5 years (1 year fixed-term), capped at Rs 20 lakh; wages from the last posted payslip, else from the salary structure;
  - notice not served: monthly gross / 30 x days short, unless waived;
  - loans and advances still due, less any instalment already on the final slip.
- Saved as a draft; Post re-works it and refuses if attendance, pay or loans changed. Post makes one journal on the last day:
  - Dr salary expense (or reimbursements payable), leave encashment, gratuity (from Provision for Gratuity up to its balance, the rest to Gratuity expense), employer PF/ESI expense;
  - Cr PF/ESI/PT/TDS payables, Notice Pay Recovered (income), Loans and Advances to Employees, and Full and Final Settlement Payable for the net.
- Post also sets the leaving date, closes the loans and marks claims on the slip paid. The employee is left out of later payroll runs for that month.
- Pay: payment voucher from a bank or cash account, on or after the last day. Cancel (with a reason once posted) cancels the vouchers and clears the leaving date.

#### Points for the CA panel
- Leave encashment on leaving is taxable salary; the s.10(10AA) exemption (Rs 25 lakh) and gratuity exemption s.10(10) are not yet worked into TDS for the final month.
- Notice pay recovered is booked as other income; GST on notice pay recovery (if any view applies) is not charged.
- Payment within 2 working days (Code on Wages s.17(2)) is not tracked as an alert yet.

<a id="f-hr-10"></a>

### 17.1.10 HR-10 Recruitment and onboarding — In progress (75%)

_Openings, candidates through stages, join as employee, onboarding checklist._ Phase 3.

**Where:** HRMS › People › `FNF1` Full and Final · HRMS › Hiring › `RC01` Job Openings · HRMS › Hiring › `RC02` Candidates · HRMS › Hiring › `OB01` Onboarding · HRMS › Time and Leave › `BIO1` Device Attendance · HRMS › Time and Leave › `SH01` Shifts · HRMS › Time and Leave › `RS01` Shift Roster · HRMS › Performance › `APR1` Appraisals

**Still to prove:** tests.

#### What it does
- Openings: title, department, number of posts, description, open / on hold / closed, with counts of candidates and joined.
- Candidates: name, mobile, e-mail, source, expected CTC, linked to an opening. The same mobile cannot be added twice to one opening while live.
- Stages: applied, screening, interview, offer, joined, rejected, withdrawn. Each change or note is kept with who made it and when, with an optional 1-5 rating. Offered CTC and joining date are kept.
- Join makes the employee record (next code, department and designation from the opening), starts the 12-item onboarding list and closes the opening once all posts are filled.
- Onboarding list: offer letter, PAN, Aadhaar (last 4 only), bank, address proof, certificates, relieving letter, UAN, photo, salary structure, login, induction; tick off with the date. It can be started for any existing employee.

#### Not yet
- Offer letter print and candidate document upload.

<a id="f-hr-11"></a>

### 17.1.11 HR-11 Appraisals — In progress (75%)

_Weighted goals, self and manager scores, rating and increment to salary._ Phase 3.

**Where:** HRMS › People › `FNF1` Full and Final · HRMS › Hiring › `RC01` Job Openings · HRMS › Hiring › `RC02` Candidates · HRMS › Hiring › `OB01` Onboarding · HRMS › Time and Leave › `BIO1` Device Attendance · HRMS › Time and Leave › `SH01` Shifts · HRMS › Time and Leave › `RS01` Shift Roster · HRMS › Performance › `APR1` Appraisals

**Still to prove:** tests.

#### What it does
- A review cycle (for example "Annual review 2026-27", 1 Apr to 31 Mar) makes a review for everyone in service in the period.
- Each review moves goals -> self review -> manager review -> closed. Goals (up to 15) carry weights that must add up to 100; the employee scores each from 1 to 5 (halves allowed), then the manager.
- Rating = weighted average of the manager's scores (two decimals). Notes from both sides are kept.
- Increment % and the date it starts are set in the review; after closing, Apply Increment makes a new salary structure from that date with fixed amounts raised by the % (percentage heads follow Basic). It can be applied once.
- Closing the cycle stops further changes.

#### Not yet
- The employee entering their own self review from the phone app; bell-curve normalisation.

<a id="f-hr-12"></a>

### 17.1.12 HR-12 Organisation: departments, grades, positions, org chart — In progress (50%)

_Departments with heads and cost centres, grades with pay band and notice, designations, sanctioned posts against people in place, org chart._ Phase 4.

**Where:** HRMS › People › `ORG1` Organisation · HRMS › People › `ORC1` Positions and Org Chart · HRMS › People › `HLT1` HR Letters · HRMS › People › `EAS1` Assets with People · HRMS › People › `EXT1` Exits and Clearance · HRMS › People › `HRA1` HR Analytics · HRMS › Time and Leave › `ATR1` Attendance Corrections · HRMS › Performance › `TRG1` Training

**Still to prove:** screen, tests.

#### What it does
- Departments have a code, name, the department above, a head and a cost centre. A department with people or sub-departments cannot be removed. Renaming a department or designation renames it on every employee.
- Grades carry a level, a pay band (CTC from and to) and a notice period (0 to 180 days, default 30). The notice period is used when someone resigns.
- Designations sit under a grade; a change can put everyone with that designation into the grade.
- Sanctioned posts per department and designation, against people in place (not yet left): vacant and over-strength, with job openings already raised in Hiring.
- People whose department or designation is not in the organisation are listed so they can be fixed.
- The org chart follows each employee's reporting manager; a manager loop is flagged.

#### Not covered yet
- Position-level budgets and approval of new posts.

<a id="f-hr-13"></a>

### 17.1.13 HR-13 Attendance corrections (regularisation) — In progress (50%)

_Employee asks for a missed punch, on-duty or work-from-home day; manager or HR approves and the day is marked present._ Phase 4.

**Where:** HRMS › People › `ORG1` Organisation · HRMS › People › `ORC1` Positions and Org Chart · HRMS › People › `HLT1` HR Letters · HRMS › People › `EAS1` Assets with People · HRMS › People › `EXT1` Exits and Clearance · HRMS › People › `HRA1` HR Analytics · HRMS › Time and Leave › `ATR1` Attendance Corrections · HRMS › Performance › `TRG1` Training

**Still to prove:** screen, tests.

#### What it does
- An employee asks for a day: missed punch (with in and/or out time), on duty outside work, or work from home, with a reason.
- Only the last 30 days, not before joining, not a future day, and not a month whose payroll is posted. One request per day.
- The reporting manager approves or rejects from the phone app (not their own); HR can raise and decide any request. Rejecting needs a reason.
- On approval the day is marked present (source manual) with the times and the reason as the note.

#### Not covered yet
- Half-day corrections and limits on how many corrections a month.

<a id="f-hr-14"></a>

### 17.1.14 HR-14 Training and skills matrix — In progress (50%)

_Training with seats, scores and feedback; skills raised by passing; mandatory training compliance with validity; skills matrix._ Phase 4.

**Where:** HRMS › People › `ORG1` Organisation · HRMS › People › `ORC1` Positions and Org Chart · HRMS › People › `HLT1` HR Letters · HRMS › People › `EAS1` Assets with People · HRMS › People › `EXT1` Exits and Clearance · HRMS › People › `HRA1` HR Analytics · HRMS › Time and Leave › `ATR1` Attendance Corrections · HRMS › Performance › `TRG1` Training

**Still to prove:** screen, tests.

#### What it does
- Trainings (TR/0001) have a kind, trainer, date, hours, cost, invited people, and optionally a skill and level, a validity in months and a mandatory flag for chosen departments.
- Marking done records attendance, score (0-100) and feedback (1-5). People who attended and scored at least the pass score (default 50) get the skill raised to the training's level, certified till the validity.
- Cost per head and average feedback per training.
- Mandatory training compliance: everyone in the departments covered must have attended the latest such training within its validity; who is due is listed and can be exported.
- Skills matrix: levels 1 learning, 2 can do, 3 expert, 4 can teach, set by hand or by training; a lapsed certificate shows in red. The employee sees own trainings and skills in the phone app.

#### Not covered yet
- Training calendar invites by e-mail and training needs from appraisals.

<a id="f-hr-15"></a>

### 17.1.15 HR-15 HR letters and assets with people — In progress (50%)

_HR letters from templates with merge fields, numbered and printable; company items given to people, returned or recovered._ Phase 4.

**Where:** HRMS › People › `ORG1` Organisation · HRMS › People › `ORC1` Positions and Org Chart · HRMS › People › `HLT1` HR Letters · HRMS › People › `EAS1` Assets with People · HRMS › People › `EXT1` Exits and Clearance · HRMS › People › `HRA1` HR Analytics · HRMS › Time and Leave › `ATR1` Attendance Corrections · HRMS › Performance › `TRG1` Training

**Still to prove:** screen, tests.

#### What it does
- Seven ready templates (offer, appointment, confirmation, increment, warning, experience, relieving); templates can be changed or added.
- Fields fill in by themselves: name, code, designation, department, grade, joining and leaving dates, notice days, company, date. Others are typed as field = value. A letter with any field left empty is refused.
- Letters are numbered HL/0001, printable, and visible to the employee in the phone app.
- Items given to people (laptop, phone, SIM, ID card, vehicle, tools, uniform) with serial number, date and value. On return: good, damaged or lost; for damaged or lost the amount to recover (default full value).

#### Not covered yet
- E-signature of letters (see Documents) and deduction of recoveries straight into full and final.

<a id="f-hr-16"></a>

### 17.1.16 HR-16 Exit and clearance — In progress (50%)

_Resignation from the phone or the office, notice from grade with buy-out, clearance by area and assets, exit interview, leaving date._ Phase 4.

**Where:** HRMS › People › `ORG1` Organisation · HRMS › People › `ORC1` Positions and Org Chart · HRMS › People › `HLT1` HR Letters · HRMS › People › `EAS1` Assets with People · HRMS › People › `EXT1` Exits and Clearance · HRMS › People › `HRA1` HR Analytics · HRMS › Time and Leave › `ATR1` Attendance Corrections · HRMS › Performance › `TRG1` Training

**Still to prove:** screen, tests.

#### What it does
- An exit is raised by the employee (resignation) or by the office (resignation, termination, retirement, contract end, absconding). Only one open exit per person.
- Notice comes from the grade (else 30 days); last day = resignation date + notice - days bought out, or a date given on acceptance. The employee can withdraw until it is accepted.
- On acceptance, clearance items are made for manager, IT, admin, accounts and HR, plus one for every item still with the person. An item linked to an asset clears only when the asset is taken back; any item can be waived with a reason.
- The exit page shows items out, amount to recover, loan balances and open claims. The exit interview is recorded and clears its item.
- When nothing is pending, Mark Cleared sets the leaving date; then full and final (FNF1) and the relieving letter follow.

#### Not covered yet
- Automatic recovery of damaged assets in the full and final.

<a id="f-hr-17"></a>

### 17.1.17 HR-17 HR analytics — In progress (30%)

_Headcount, joiners, leavers, attrition, tenure, age, gender, department cost, leave and attendance._ Phase 4.

**Where:** HRMS › People › `ORG1` Organisation · HRMS › People › `ORC1` Positions and Org Chart · HRMS › People › `HLT1` HR Letters · HRMS › People › `EAS1` Assets with People · HRMS › People › `EXT1` Exits and Clearance · HRMS › People › `HRA1` HR Analytics · HRMS › Time and Leave › `ATR1` Attendance Corrections · HRMS › Performance › `TRG1` Training

**Still to prove:** database, screen, tests.

#### What it does
- For the 12 months to a chosen date: headcount, joiners, leavers, annualised attrition on average headcount, leavers within a year, average tenure.
- Month-by-month headcount with joiners and leavers; departments with headcount, leavers, attrition and posted salary cost.
- Tenure, age and gender bands; leave taken by type; last month's attendance %; why people left (by exit kind).
- Office roles only; exportable to CSV.

#### Not covered yet
- Cost per hire and time to hire from Hiring.

<a id="f-hr-31"></a>

### 17.1.18 HR-31 Travel and expense: trips, advances, allowances, claims into payroll — In progress (75%)

_Travel policy by grade, trip request and approval from the phone, advance from the bank, trip claim with daily allowance, kilometres and receipt photos, advance set off, recovery through salary._ Phase 3.

**Where:** HRMS › Claims › `TRV1` Trips · HRMS › Claims › `TPL1` Travel Policy

**Still to prove:** tests.

- **Travel policy (TPL1)**: per travel grade (employee page has "Travel grade"; the row "all" covers the rest): daily allowance a day, hotel limit a night, rate a km for an own two-wheeler and own car, and the modes allowed (bus, train, air, cab, own vehicle). No policy means no limits and no allowance.
- **Trip (TRV1, phone Me › Trips)**: TR/0001 numbered; purpose, from and to, dates, mode (must be allowed for the grade), estimated cost, advance wanted (not above the estimate). Sent for approval to the employee's manager or the office; nobody approves their own trip; a rejection needs a reason. Managers approve trips from the phone (Approve › Trips).
- **Advance**: after approval, accounts pay it: payment voucher Dr "Employee Travel Advances" (loans and advances) Cr bank or cash. Cancelling the trip cancels the advance voucher.
- **Trip claim**: one claim per approved trip. Lines: daily allowance = days × policy rate (no bill needed), kilometres × policy rate for own vehicle (no bill needed), and bills (tickets, cab, hotel, food) with receipt photos from the phone. A hotel above the nightly limit is marked "Above policy" for the approver. The claim then goes through the normal expense claim flow (EC01, approval rules from PLT-32).
- **Booking the claim** sets the advance off: journal Dr Employee Reimbursements Payable Cr Employee Travel Advances for the smaller of advance and claim. What is left is repaid from the bank or with salary (not taxed). When the advance was larger, the trip shows "Recover from salary" and the next payroll deducts "Travel advance recovery" (TRADV), credited to the advance ledger, until fully recovered.
- **Cancel** a booked claim (not yet paid): its vouchers and the set-off are cancelled and the trip is open to claim again.

#### Points for the CA panel
- Daily allowance paid at a fixed rate without bills: treated as reimbursement for business travel (not salary). Confirm when it should instead be shown as taxable allowance (e.g. above the actual spend).
- Advance recovery through salary uses a deduction line, not a loan EMI; confirm this is fine for Form 16 / payslip presentation.

<a id="f-17-2"></a>

## 17.2 Staff planning — 0 of 5 built

Module notes: `docs/appointments.md`.

<a id="f-stp-01"></a>

### 17.2.1 STP-01 Planning roles and staff — In progress (50%)

_Roles (cashier, technician, driver...) with colours; per person roles, cost per hour and most hours a week (48 under the labour codes)._ Phase 4.

**Where:** HRMS › Staff Planning › `SPB1` Planning Board · HRMS › Staff Planning › `SPO1` Shift Requests · HRMS › Staff Planning › `SPM1` Shift Templates · HRMS › Staff Planning › `SPY1` My Schedule · HRMS › Staff Planning › `SPA1` Planning Analysis · HRMS › Staff Planning › `SPS1` Planning Roles and Staff

**Still to prove:** screen, tests.

#### What it does
Roles (cashier, technician, driver...) with colours; per person roles, cost per hour and most hours a week (48 under the labour codes).

#### Where it is
- Tables: pln_role, pln_member (migration 1400_appointments_planning.sql).
- API: GET /api/pln/lists, POST /api/pln/roles, PUT /api/pln/roles/:id, PUT /api/pln/members/:emp.
- Screen: web/src/screens/staffplan.tsx. Tests: tests/staffplan.test.ts (stp01).

#### Built to be sold on its own
All planning code is in server/src/pln/ with its own pln_* tables (module key "staffplan"). It needs only employees; projects, helpdesk, service, rental, appointments, WhatsApp and the HRMS roster link in when they are on.

<a id="f-stp-02"></a>

### 17.2.2 STP-02 Planning board with clashes — In progress (50%)

_Week board of people by day with open shifts; shifts for projects, helpdesk teams, service tickets, rental bookings, appointments or other; night shifts; clashes for overlap, approved leave, holiday, weekly off, appointments booked, weekly hours, 11-hour rest, role and employment dates; hard clashes block unless "plan anyway"._ Phase 4.

**Where:** HRMS › Staff Planning › `SPB1` Planning Board · HRMS › Staff Planning › `SPO1` Shift Requests · HRMS › Staff Planning › `SPM1` Shift Templates · HRMS › Staff Planning › `SPY1` My Schedule · HRMS › Staff Planning › `SPA1` Planning Analysis · HRMS › Staff Planning › `SPS1` Planning Roles and Staff

**Still to prove:** screen, tests.

#### What it does
Week board of people by day with open shifts; shifts for projects, helpdesk teams, service tickets, rental bookings, appointments or other; night shifts; clashes for overlap, approved leave, holiday, weekly off, appointments booked, weekly hours, 11-hour rest, role and employment dates; hard clashes block unless "plan anyway".

#### Where it is
- Tables: pln_shift (migration 1400_appointments_planning.sql).
- API: GET /api/pln/board, POST /api/pln/shifts, PUT /api/pln/shifts/:id, DELETE /api/pln/shifts/:id.
- Screen: web/src/screens/staffplan.tsx. Tests: tests/staffplan.test.ts (stp02, stp.rules).

#### Built to be sold on its own
All planning code is in server/src/pln/ with its own pln_* tables (module key "staffplan"). It needs only employees; projects, helpdesk, service, rental, appointments, WhatsApp and the HRMS roster link in when they are on.

<a id="f-stp-03"></a>

### 17.2.3 STP-03 Templates, copy week, auto-plan and publish — In progress (50%)

_Weekly shift templates with people needed and usual person; make a week from templates; copy last week (clashing people left open); auto-plan open shifts to free people with the role, fewest hours first; publish drafts and tell staff on WhatsApp or e-mail; push published shifts to the HRMS roster._ Phase 4.

**Where:** HRMS › Staff Planning › `SPB1` Planning Board · HRMS › Staff Planning › `SPO1` Shift Requests · HRMS › Staff Planning › `SPM1` Shift Templates · HRMS › Staff Planning › `SPY1` My Schedule · HRMS › Staff Planning › `SPA1` Planning Analysis · HRMS › Staff Planning › `SPS1` Planning Roles and Staff

**Still to prove:** screen, tests.

#### What it does
Weekly shift templates with people needed and usual person; make a week from templates; copy last week (clashing people left open); auto-plan open shifts to free people with the role, fewest hours first; publish drafts and tell staff on WhatsApp or e-mail; push published shifts to the HRMS roster.

#### Where it is
- Tables: pln_template (migration 1400_appointments_planning.sql).
- API: GET /api/pln/templates, POST /api/pln/templates, POST /api/pln/templates/generate, POST /api/pln/copy-week, POST /api/pln/auto-plan, POST /api/pln/publish, POST /api/pln/push-roster.
- Screen: web/src/screens/staffplan.tsx. Tests: tests/staffplan.test.ts (stp03).

#### Built to be sold on its own
All planning code is in server/src/pln/ with its own pln_* tables (module key "staffplan"). It needs only employees; projects, helpdesk, service, rental, appointments, WhatsApp and the HRMS roster link in when they are on.

<a id="f-stp-04"></a>

### 17.2.4 STP-04 My schedule, open shifts, swaps — In progress (50%)

_Employee sees published shifts, asks to take an open shift, swap to a colleague or give one up; manager approves or refuses with checks again._ Phase 4.

**Where:** HRMS › Staff Planning › `SPB1` Planning Board · HRMS › Staff Planning › `SPO1` Shift Requests · HRMS › Staff Planning › `SPM1` Shift Templates · HRMS › Staff Planning › `SPY1` My Schedule · HRMS › Staff Planning › `SPA1` Planning Analysis · HRMS › Staff Planning › `SPS1` Planning Roles and Staff

**Still to prove:** screen, tests.

#### What it does
Employee sees published shifts, asks to take an open shift, swap to a colleague or give one up; manager approves or refuses with checks again.

#### Where it is
- Tables: pln_request (migration 1400_appointments_planning.sql).
- API: GET /api/me/schedule, POST /api/me/shift-requests, GET /api/pln/requests, POST /api/pln/requests/:id/decide.
- Screen: web/src/screens/staffplan.tsx. Tests: tests/staffplan.test.ts (stp04).

#### Built to be sold on its own
All planning code is in server/src/pln/ with its own pln_* tables (module key "staffplan"). It needs only employees; projects, helpdesk, service, rental, appointments, WhatsApp and the HRMS roster link in when they are on.

<a id="f-stp-05"></a>

### 17.2.5 STP-05 Planning analysis — In progress (30%)

_Planned hours against capacity (weekly limit less leave) per person, utilisation, plan cost, by work and by role, open shifts left, absent or unmarked attendance for published shifts; CSV._ Phase 4.

**Where:** HRMS › Staff Planning › `SPB1` Planning Board · HRMS › Staff Planning › `SPO1` Shift Requests · HRMS › Staff Planning › `SPM1` Shift Templates · HRMS › Staff Planning › `SPY1` My Schedule · HRMS › Staff Planning › `SPA1` Planning Analysis · HRMS › Staff Planning › `SPS1` Planning Roles and Staff

**Still to prove:** database, screen, tests.

#### What it does
Planned hours against capacity (weekly limit less leave) per person, utilisation, plan cost, by work and by role, open shifts left, absent or unmarked attendance for published shifts; CSV.

#### Where it is
- Tables: (reads pln_shift, leave, attendance) (migration 1400_appointments_planning.sql).
- API: GET /api/pln/analysis.
- Screen: web/src/screens/staffplan.tsx. Tests: tests/staffplan.test.ts (stp05).

#### Built to be sold on its own
All planning code is in server/src/pln/ with its own pln_* tables (module key "staffplan"). It needs only employees; projects, helpdesk, service, rental, appointments, WhatsApp and the HRMS roster link in when they are on.

<a id="f-18"></a>

# 18 Across the app — 1 of 64 built

<a id="f-18-1"></a>

## 18.1 Platform services — 0 of 36 built

Module notes: `docs/modules.md`.

<a id="f-plt-01"></a>

### 18.1.1 PLT-01 Roles and permissions — In progress (75%)

_Control who sees and edits what._ Phase 1.

**Still to prove:** tests.

#### What it does
**Sign-in**
- Sign-in by e-mail and password. The session cookie keeps only a hash of the token.
- One login can open several companies, with a separate role in each (`user_company`).

**Roles**
Built-in roles: owner, accountant, CA reviewer, viewer, sales, purchase, store, guard and employee. Each role carries permissions by area (view or edit).
- Screens check edit rights before any change.
- Pay and staff records are for the owner, accountant and CA reviewer only.
- The employee and guard roles reach only their own things.

**Managing users**
- The owner manages users in Users and Roles (US01) and Company Users (US02). This covers inviting, changing a role and removing a user.
- A removed user's session for that company ends.
- API keys act as their user with read or write scope.

#### Tests
- plat.auth
- plat.roles
- me: (pay privacy)
- approvals (multi-user)

<a id="f-plt-02"></a>

### 18.1.2 PLT-02 Audit trail (edit log) — In progress (75%)

_Every change logged, cannot be switched off, 8 years._ Phase 1.

**Where:** Settings › Setup › `AU01` Edit Log

**Still to prove:** tests.

#### What it does
Every entry, change, cancellation, deletion, sign-in and setting change is written to `audit_log` in the same transaction as the change. It records who made it, when, the record and the values before and after. A database trigger refuses any edit or delete of the log, even by the owner. This meets the Companies (Accounts) Rules requirement for an edit log that cannot be switched off.

Edit Log (AU01, Settings > Setup):
- Lists the changes between two dates. Filters: kind of record, action, person, and text the record contains (number, name or amount).
- Opening a row shows each changed field with its value before and after.
- Shows the latest 200 changes. Narrow the filters to see older ones.
- Only the owner, accountant and CA reviewer can open it.

#### API
- `GET /api/audit?from&to&entity&action&user&q&limit` returns {from, to, more, rows}.
- `GET /api/audit/choices` returns the entities, actions and users in the log.

#### Tests
- tests/audittrail.test.ts: a ledger added and renamed shows insert and update, with the name before and after. A bad date range gives 400. The sales role gets 403.
- plat.audit: the log cannot be changed.

<a id="f-plt-03"></a>

### 18.1.3 PLT-03 Approval workflows — In progress (75%)

_Approve orders, bills, discounts and payments._ Phase 2.

**Where:** Settings › Setup › `AQ01` Approvals · Settings › Setup › `AQR1` Approval Rules · Settings › Setup › `AQD1` Stand-in Approvers

**Still to prove:** tests.

#### Rules (AQR1, owner only)
- What needs approval: **purchase order**, **sales order**, **purchase bill**, **payment**, or **sales invoice with a discount** of a given % or more.
- From what amount (₹, total of the document; for payments, the total paid).
- Who approves: a role (owner, accountant, sales, purchase, store) or one person; and how many **different** approvers are needed (1 to 3).
- Where several rules match, the one with the highest amount applies. The older "purchase orders above ₹ limit" company setting still works alongside.

#### What happens to a held entry
- **Payment, purchase bill, discounted sales invoice**: saved with its number, but as an **optional voucher**: it is outside the books (ledgers, stock, GST returns, outstanding) until approved. Changing it keeps it held.
- **Purchase or sales order**: saved with approval "pending"; it cannot be received or billed (goods receipt, delivery, invoice from it) until approved.
- **Approve**: when the needed number of different approvers have approved, the voucher becomes regular (enters the books) or the order becomes approved.
- **Reject**: needs a reason; the entry is cancelled with "Rejected: reason".
- Nobody can approve their own entry or approve twice. The owner can always approve. Every decision is kept with name, time and note, and in the audit log.
- Waiting approvals show in the alerts bell of each approver (AQ01 lists them).

#### Points for the CA panel
- A held payment keeps its voucher number while outside the books: number series may show a gap in the cash/bank book until approval. Acceptable?
- Should a purchase bill's input tax credit be claimed in the month of the bill even if approval comes later (the bill date does not change)?

#### Not yet
- Approval by e-mail / WhatsApp link; reminders to approvers; time limits and escalation.
- Rules by branch, party or ledger; journal vouchers.

<a id="f-plt-04"></a>

### 18.1.4 PLT-04 Compliance calendar — In progress (75%)

_Due dates for GST, TDS and other filings._ Phase 1.

**Where:** Accounting › Tax Compliance › `CAL1` Compliance Calendar

**Still to prove:** tests.

- CAL1 lists every return and payment due between two dates (default: the last month and the next three), grouped by month, with the status: overdue, due within 7 days, upcoming, done, or done late.
- **GST**, for each registration while it is valid:
  - Monthly filers: GSTR-1 by the 11th and GSTR-3B by the 20th of the next month.
  - QRMP filers: IFF (optional) by the 13th and PMT-06 by the 25th for the first two months of a quarter. Quarterly GSTR-1 by the 13th. Quarterly GSTR-3B by the 22nd or 24th, by state (Notification 76/2020-CT).
  - Composition: CMP-08 by the 18th after the quarter, and GSTR-4 by 30 April.
  - GSTR-9 by 31 December after the year. The line reminds that GSTR-9C is needed above ₹5 crore.
- **TDS and TCS**, once the company has a TAN or has deducted:
  - Deposits by the 7th of the next month (March by 30 April). These are marked done from the books: when nothing is left unpaid for the month, the challan reference is shown, or "Nothing to pay".
  - Form 140 (31 Jul, 31 Oct, 31 Jan, 31 May) and Form 143 (the 15th of those months), and Form 131/133 certificates 15 days after.
- **Income tax:**
  - Advance tax by 15 June (15%), 15 September (45%), 15 December (75%) and 15 March (100%).
  - The return by 31 October for companies and audited books, else 31 July.
  - The tax audit report by 30 September when the setting "Tax audit applies" is on.
- **GST notices**: every open notice's reply or appeal date from NT01. A notice that has been replied to shows as done.
- Other filings are marked done with the date and the ARN or reference, and can be undone. A filing marked done after its due date shows as "done late".
- Filter by GST, TDS and TCS, income tax or notices. Hide done. Export to Excel (CSV). Each line opens its screen.

#### Points for the CA panel
- Due dates are the ones in the law. Extensions announced by CBIC or CBDT are not picked up. Should there be a place to enter an extended date?
- Which other filings should appear? For example: ROC (AOC-4, MGT-7), PF and ESI, professional tax, MSME-1, and LLP Form 8 and 11.

#### Not yet
- Fetching filing status from the GST portal (needs a GST Suvidha Provider).
- Reminders by email or WhatsApp before due dates (PLT-17).

<a id="f-plt-05"></a>

### 18.1.5 PLT-05 Dashboards — In progress (75%)

_Sales, cash, stock and dues at a glance._ Phase 1.

**Still to prove:** tests.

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
- Only posted vouchers count: drafts, cancelled and optional vouchers are left out. Receivables, payables, stock and profit are read with the user's own access, so a role that cannot open those reports sees a dash.

#### Points for the CA panel
- Should "Sales" on the dashboard include other operating revenue (scrap sales, service charges), or only sales of goods and services?
- Is "last month to the same day" the right comparison, or would last year's same month be more useful?

#### Not yet
- Choosing the period and the tiles shown, per user.
- Dashboards by branch, godown or salesperson.
- GST payable this month and cash forecast tiles.

<a id="f-plt-06"></a>

### 18.1.6 PLT-06 Custom fields — In progress (75%)

_Add your own fields to masters and vouchers._ Phase 2.

**Where:** Settings › Setup › `FLD1` Custom Fields · Settings › Setup › `FLD2` Find by Field

**Still to prove:** tests.

#### What it does
- **FLD1 Custom Fields**: the company adds its own fields to **ledgers, items, vouchers and invoices, orders / quotations / challans, and leads**. Each has a name, a kind (text, number, date, choice list, yes / no), an order, and can be **required** and **shown on print**. A field can be switched off; the values stay.
- When a record is opened (item, ledger, voucher, invoice being changed), the fields appear under **More Details** and are saved with the record's other checks (a required field must be filled; numbers, dates and choices are checked).
- Fields marked **show on print** appear on the printed invoice under the place of supply (for example vehicle number, site, PO reference).
- **FLD2 Find by Field**: records with a value in a field, or whose value contains given text; exportable.
- A field already filled in cannot change its kind, and cannot be removed without removing its values ("Remove with Values").
- Changes are in the audit log.

#### Points for the CA panel
- Should any field be mandatory by law for some businesses (for example vehicle number on a delivery challan for goods moving without an e-way bill)? Those are better as built-in fields.

#### Not yet
- Custom fields as columns in reports and in Excel export / import.
- Fields on order and lead screens (values can already be saved through the API).

<a id="f-plt-07"></a>

### 18.1.7 PLT-07 Report builder — In progress (75%)

_Build and save custom reports._ Phase 3.

**Where:** Reports › Custom › `RB01` Report Builder

**Still to prove:** tests.

#### What it does
- Sources: ledger entries (each debit and credit of posted vouchers), invoices and bills, invoice lines (items), ledgers (with closing balance), items (with quantity in hand).
- Pick the columns (ticks), add filters (is, is not, contains, more or less than, on or before or after, blank or not), group by one or two columns (amounts are totalled and a Count is added), sort by any column ascending or descending.
- Run shows up to 5,000 rows with totals; Export gives a CSV; Print uses the landscape report print style.
- Save under a name to run again; a shared report is seen by every user of the company; only its owner (or the company owner) can delete it.

#### Safety
- Only columns from fixed lists reach the SQL; every value typed by the user is a bind parameter. Unknown sources, columns or filter tests are refused, and numbers and dates are checked.
- Optional (memo) and cancelled vouchers are left out.

#### Keyboard
- Ctrl+Enter runs the report; Enter moves through the fields; arrows and Enter open a saved report from the list.

#### Not yet
- Charts from a report, scheduled email of a saved report, formulas between columns, sources for stock movements, payroll and fixed assets.

<a id="f-plt-08"></a>

### 18.1.8 PLT-08 Open API and integrations — In progress (75%)

_Connect e-commerce, banks and other apps._ Phase 3.

**Where:** Settings › Setup › `API1` API and Webhooks

**Still to prove:** tests.

#### What it does
- API keys: the owner makes a key for an app (shop website, bank feed, spreadsheet, automation tool), read only or read and write. The key acts as the owner in this company. It is shown once; only a hash is kept. Last use is shown; a key can be revoked.
- Every existing /api address works with `Authorization: Bearer nmk_...`, with the same checks as on screen (GST, credit limit, lock date, approvals). A read key can only GET. Keys cannot manage keys or webhooks, users, sessions, backups, desktop sync, company split or signatures.
- Webhooks: an https address and the events to follow (voucher or invoice saved, changed, cancelled, posted; ledger added or changed; item added or changed; order, quotation or challan saved). The event is queued in the same database transaction as the change, so a refused or rolled-back change sends nothing.
- Each delivery is a JSON POST with `X-Numera-Event`, `X-Numera-Delivery` and `X-Numera-Signature: t=<unix time>,v1=<HMAC-SHA256(secret, time + "." + body)>`. The secret is shown once.
- Failed deliveries are retried after 1, 5, 30 minutes, 2 and 12 hours, then marked failed (Retry sends them again). Test sends a test event; webhooks can be paused.
- Addresses inside private networks (10.x, 192.168.x, 127.x, link-local, IPv6 private) are refused, checked again on every send, and redirects are not followed.
- The screen lists the main API addresses with what they do and a curl example.

#### Not yet
- Ready-made connectors for Shopify, WooCommerce, Amazon and Flipkart orders (they can use the API and webhooks now), OAuth for third-party apps, per-key rate limits.

<a id="f-plt-09"></a>

### 18.1.9 PLT-09 Tally and Excel import — In progress (75%)

_Bring masters and opening data from Tally or Excel._ Phase 1.

**Still to prove:** tests.

- **Import Data (IMP1)** under Settings › Setup brings in masters and opening balances. It always shows a preview first: each row says Add, Set opening, Already there or Problem, with the reason. Nothing is saved until Import is pressed.
- **Ledgers from Excel (.xlsx) or CSV**: Name, Group, Alias, GSTIN, PAN, Opening Balance with Dr/Cr, Credit Days, Credit Limit, Bill-wise, Phone, Email, Address, City, PIN. Common column names (Ledger Name, Under, Party, Mobile, Pincode…) are recognised; a template can be downloaded. Words such as Debtors, Customers, Creditors, Suppliers, Bank and Capital Account are read as Numera's groups.
- **Items from Excel or CSV**: Name, Code, HSN/SAC, Unit, GST Rate, Service, Sale Rate, Purchase Rate, Reorder Level, Group, Opening Qty with Opening Rate or Opening Value, Godown. Units as people write them (Bags, Kg, Nos, Box, Ltr…) become GST unit codes (UQC); an unknown unit becomes OTH with a note. A code starting 99 is a service (SAC). The GST rate must be one of the notified rates. Item groups are created as needed.
- **Tally masters (XML)**: export from Tally with Gateway of Tally › Export › Masters, format XML. Groups of your own come across under Tally's groups, which match Numera's (Capital Account is Share Capital). Ledgers bring their group, alias, GSTIN, PAN, address, PIN, bill-wise flag, credit period and opening balance; Tally writes debit balances as negative, and this is reversed correctly. Stock items bring group, unit, HSN, IGST rate (as the GST rate) and opening stock with its value and godown. Tally's Profit & Loss A/c is left out. UTF-16 files, which Tally often writes, are read.
- A ledger or item already in Numera (same name) is left as it is. The one exception: a ledger whose opening balance is zero gets the opening from the file (Set opening), for example Cash.
- Each row is saved through the same checks as a hand-made entry (GSTIN and PAN format, PAN matching the GSTIN, PIN code, HSN, GST rate, lock date for opening stock). A row that is refused is reported and the rest still go in.
- The preview shows the opening difference that will remain (total of all opening debits less credits), which the Trial Balance shows until all ledgers are in.
- Every import is listed under Earlier Imports, and every record it adds or changes is in the audit trail.

#### Points for the CA panel
- When a ledger already exists with a different opening balance, should the import offer to replace it, or keep it as it is (current rule)?
- Should vouchers (day book) from Tally also be imported for the current year, or only masters and opening balances?

#### Not yet
- Tally vouchers and bill-wise opening details (pending bills).
- Busy and Vyapar exports.
- Undo of a whole import.

<a id="f-plt-10"></a>

### 18.1.10 PLT-10 Regional languages — In progress (75%)

_Screens and invoices in Hindi and regional languages._ Phase 3.

**Where:** Accounting › Masters › `LD01` Ledgers · Sales › Masters › `CU01` Customers

**Still to prove:** tests.

#### What it does
- **Invoice print in 8 languages**: English, Hindi, Marathi, Gujarati, Tamil, Bengali, Telugu, Kannada. The labels print as
  "English / regional" (for example "Tax Invoice / कर बीजक"), so GST officers and transporters can still read every term while
  the customer reads their own language. The certificate line prints in English with the regional sentence below it.
- The print language comes from the customer's ledger (new **Language** field in LD01, the same one the Collection Coach uses)
  and can be changed on the invoice print toolbar for one print.
- **Hindi menus**: the हि / EN button in the top bar switches the top menu, drop-downs, side panel and screen search to Hindi.
  Screen codes (SI01, JV01...) do not change, and search finds a screen by its English or Hindi name. The choice is kept per browser.

#### Rules
- Item names, party names and amounts are printed as entered; only the fixed labels are translated.
- The amount in words stays in English (Rule 46 does not ask for a language; regional words for amounts are planned later).
- Screens' own text (headings, buttons, messages) stays in English for now; menus are the first step.

#### Open points
- Translations were written for the build and need a check by a native speaker of each language before release.
- More languages (Odia, Punjabi, Malayalam, Assamese) can be added in web/src/lib/printlang.ts.

#### Files
web/src/lib/printlang.ts, web/src/lib/uilang.ts, web/src/screens/invoice.tsx (InvoicePrint), web/src/screens/ledgers.tsx,
web/src/shell/Shell.tsx, tests/languages.test.ts.

<a id="f-plt-11"></a>

### 18.1.11 PLT-11 Multi-company consolidation — In progress (75%)

_Combined reports across companies._ Phase 3.

**Where:** Reports › Financial › `CON1` Group Accounts

**Still to prove:** tests.

#### What it does
Reports > Financial > Group Accounts combines the Balance Sheet and Profit & Loss of two or more companies the user can open,
as on a date, with each company's figures, what was taken out, and the group total side by side. Export and Print as usual.

#### Rules
- Only companies where the user's role can read the accounts (owner, accountant, CA reviewer, viewer) can be picked; any other is refused.
- Each company's figures are its own statements for its financial year up to the date (same code as BS02 / PL01). Nothing is posted.
- Group companies are recognised in each other's books by a ledger whose GSTIN is the other company's GSTIN, or whose name is the other
  company's name or legal name.
- Eliminations (AS 21 idea): sales by A to B against B's purchases from A, and A's receivable from B against B's payable to A. Only the
  amount both books agree on is taken out from both sides, so the group Balance Sheet still balances and the group profit equals the sum
  of profits. The difference, and parties found on one side only, are listed for the accountant to reconcile.

#### Not yet
- Unrealised profit in the buyer's closing stock, minority interest and goodwill on acquisition (needs shareholding data).
- Inter-company loans sitting outside trade receivables / payables are taken out of the receivables / payables heads.

#### Files
server/src/routes/consolidation.ts (registered from reports.ts), web/src/screens/consolidation.tsx, tests/consolidation.test.ts.

#### Changes from the test runs
- UX-24: Profit still held in group stock is taken out, as AS 21 asks. A group company may sell goods to another group company that still holds them at the date. The seller's profit on those goods is taken out of the group's inventories and reserves, and out of the group profit.
  - The estimate for each sale is: amount sold × share of the buyer's purchases still in its stock (closing stock ÷ purchases, at most all) × the seller's gross margin.
  - The accountant can type their own figure on the screen (`?upr=`). It is then shared out among the sales in the same proportions.
  - The working is shown under the Profit and Loss.
- UX-25: Amounts taken out are shown in brackets.

<a id="f-plt-12"></a>

### 18.1.12 PLT-12 Backup and restore — In progress (75%)

_Automatic backups and restore._ Phase 1.

**Where:** Settings › Setup › `BK01` Backup and Restore

**Still to prove:** tests.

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

#### Points for the CA panel
- Should an auditor's copy be restorable as read-only (no new entries allowed in the copy)?
- Is 7 daily backups the right default, or should weekly and month-end backups also be kept?

#### Not yet
- Copying backups to cloud storage (Google Drive, OneDrive, S3) on their own.
- Restoring over the current company (replace), with a backup made just before.
- Backups encrypted with a password of your own.

<a id="f-plt-13"></a>

### 18.1.13 PLT-13 CA multi-client access — In progress (75%)

_CAs manage many clients from one login._ Phase 3.

**Still to prove:** tests.

#### What it does
- **My Clients (CA01, Settings > Practice)**: every company this login can open, across business accounts. For each one it shows the GSTIN,
  your role, the year, the next return due (from that company's Compliance Calendar), the count of overdue returns, entries held for approval,
  the last entry and the lock date. Totals at the top show how many clients have returns overdue, due this week or held entries. Press Open
  (or Enter on the row) to switch to that company.
- **Company Users (US02, Settings > Setup)**: the owner gives people access to this company:
  - a new login (name, e-mail, role and a first password that meets the password policy), or
  - an existing Numera login found by e-mail, such as a CA who already looks after other businesses. That login keeps its own business account
    and sees this company in My Clients.
  The owner can change a role, unlock a locked staff login, or remove access.

#### Rules
- Only the owner can give, change or remove access. Owners and accountants can see the list.
- The owner cannot change their own role or remove themselves. The last owner cannot be removed or demoted.
- Removing someone, or changing their role, closes that company on their open sign-ins straight away. They pick it again from the company list
  with the new role.
- A login that belongs to another business account cannot be unlocked here. Its own owner unlocks it.
- These addresses sit under /api/users, which API keys cannot reach.
- Every change is written to the audit log.

#### Not yet
- An e-mailed invitation link (needs an e-mail service) and a CA firm's own staff working across clients by assignment.

#### Files
server/src/routes/practice.ts, web/src/screens/practice.tsx, tests/practice.test.ts.

<a id="f-plt-14"></a>

### 18.1.14 PLT-14 Data encryption and password policy — In progress (75%)

_Encrypted data, password rules, user lockout._ Phase 1.

**Where:** Settings › Setup › `AU01` Edit Log

**Still to prove:** tests.

#### What it does
- **Passwords.**
  - Stored only as scrypt hashes.
  - A minimum length is set by policy, and common or too-simple passwords are refused.
  - Sign-in locks after 5 wrong tries.
  - Every sign-in is recorded in `login_event`.
- **Sessions.** Only a hash of the session token is kept. A session expires, and signing out revokes it.
- **Sealed secrets.** Secrets such as the digital-signature certificate and desktop sync copies are sealed with AES-GCM using a key derived from the server secret.
- **Change Password (PW01, Settings > Setup).**
  - The person gives their current password and the new one twice. The policy is checked.
  - All their other sessions are signed out.
  - The change is written to the edit log, without the password.

#### API
`POST /api/auth/password` {current, next}

#### Tests
plat.password

<a id="f-plt-15"></a>

### 18.1.15 PLT-15 Global search — In progress (75%)

_Find any master, voucher or report from one search box._ Phase 1.

**Still to prove:** tests.

- The search box in the top bar (Ctrl K) finds screens by code or name, as before. From two characters on, it also finds records of the company. Results are grouped:
  - **Ledgers**: by name, alias, GSTIN or PAN. Opens the ledger account (LR01).
  - **Items**: by name, item code, or HSN/SAC from the start. Opens Items (IT01).
  - **Vouchers and invoices**: by voucher number, the party's bill or reference number, or an exact amount. Commas are allowed, so 5,900 finds an invoice of ₹5,900, or a voucher with a line of that amount. An invoice opens its print view; other vouchers open in their entry screen.
  - **Orders and challans**: quotations, orders, challans, goods receipts and rejections, by number.
  - **GST notices**: by reference, form or subject.
- Arrow keys move through the results and Enter opens the selected one. A screen code typed in full still opens that screen at once.
- Results only come from the company that is open. Search text is treated as plain text, never as a query.

#### Points for the CA panel
- Should search also find vouchers by party name and by narration?

#### Not yet
- Searching inside narrations, item descriptions and attached documents.
- Recent searches.

<a id="f-plt-16"></a>

### 18.1.16 PLT-16 Saved report views and filters — In progress (75%)

_Save filters, columns and periods per report._ Phase 1.

**Where:** Reports › Books › `DB01` Day Book · Reports › Books › `LR01` Ledger · Reports › Financial › `TB01` Trial Balance

**Still to prove:** tests.

- Every report with a period bar (Day Book, Trial Balance, Ledger Account, P&L, Balance Sheet, Cash Flow, Exceptions, ITC, TDS register, GST checks, e-invoice and e-way bill lists) now has a **View** list next to the dates.
- Quick periods are always offered: Today, This month, Last month, This quarter, Last quarter, This financial year, Last financial year. Quarters and years follow the Indian financial year (April to March).
- **Save this view…** keeps the period and the report's own filters under a name. A view can keep the period as a moving one ("Last month" always means the month before today) or as the exact dates shown.
- A view is the user's own unless it is shared. Owners, admins and accountants can share a view with everyone in the company; others can only keep their own. Only the person who saved a view can remove it.
- Two views of the same report cannot have the same name for one user. Saving and removing views is written to the audit log.
- Views are kept per company: a view saved in one company is not seen in another.

#### Points for the CA panel
- Which standard views should every new company get (for example "Last quarter" on GST reports, "This FY" on the Trial Balance)?
- Should a shared view be lockable so others cannot change its period when they open it?

#### Not yet
- Choosing and ordering columns per view.
- Setting a view as the default when a report opens.
- Sending a saved view on a schedule by email.

<a id="f-plt-17"></a>

### 18.1.17 PLT-17 Notifications and alerts — In progress (75%)

_Due dates, approvals, renewals and GST activity alerts._ Phase 1.

**Still to prove:** tests.

- The bell in the top bar shows how many alerts need attention. Clicking it lists them: errors first, then warnings, then information. Each alert opens its screen.
- Alerts are worked out when a screen changes and every 5 minutes, from the same data as the screens. Each source is read with the user's own access, so a user sees only what their role allows.
- What is checked:
  - **Filings overdue** and **due within 7 days**: from the compliance calendar (CAL1), covering the last 90 days.
  - **TDS or TCS not paid** after the due date: from TD01.
  - **Customers overdue**: the amount and the number of customers past their due dates (AR01).
  - **Micro and small suppliers beyond 45 days**: interest is payable, and the expense is not allowed until paid (AP01).
  - **Payment promises broken** (CD01).
  - **Items below reorder level** (RO01).
  - **Batches expired** in stock, and batches **expiring within 30 days** (EX02).
  - **Post-dated cheques this week**, issued and received (PD01). This one is information only.
  - **Recurring invoices** that could not be raised (RI01).
- "Later today" hides an alert for the rest of the day for that user, and it does not count on the bell. "Show again" brings it back.

#### Points for the CA panel
- Which alerts matter most to your clients, and should any be sent by email or WhatsApp each morning?
- Should the MSME 45-day alert also show the interest worked out under section 16 (three times the RBI bank rate)?

#### Not yet
- Email and WhatsApp delivery, and a morning summary.
- Approvals waiting (PLT-03), e-way bills expiring today, lower deduction certificates about to expire.

<a id="f-plt-18"></a>

### 18.1.18 PLT-18 Export to Excel, PDF, JSON and XML — In progress (75%)

_Export any report or master._ Phase 1.

**Where:** Reports › Financial › `TB01` Trial Balance

**Still to prove:** tests.

- **Every report** with a period bar, and the GST, TDS, banking, ageing and compliance screens, has an **Export** menu: Excel (.xlsx), CSV, JSON, and PDF (through the print dialog, Save as PDF). The Excel file has a bold, frozen header row, amounts as numbers (brackets read as minus) in Indian digit grouping, and columns sized to fit.
- **Export Data (EXP1)** under Settings › Setup takes masters and vouchers out of Numera:
  - Ledgers (group, alias, GSTIN, PAN, state, opening balance Dr/Cr, bill-wise, credit days and limit, phone, email, address, city, PIN, MSME), Items (code, HSN/SAC, unit, GST rate, service, prices, reorder level, group, opening quantity, rate and godown), Account Groups, and Vouchers for a period (line by line).
  - Formats: Excel, CSV, JSON, and **Tally XML**.
- **Tally XML** can be imported into TallyPrime (Gateway of Tally › Import › Masters, then Transactions), so books kept in Numera can go to a CA who works in Tally:
  - All Masters: your own groups, ledgers (with GSTIN, PAN, address, credit period, bill-wise and opening balance; debit balances written as negative, the way Tally expects), units, stock groups and stock items (HSN, GST rate split into CGST, SGST/UTGST and IGST, and opening stock with value and rate).
  - Numera's Share Capital group is written as Tally's Capital Account. Services are not sent as stock items (Tally keeps services as ledgers).
  - Vouchers: date, voucher type (Sales, Purchase, Receipt, Payment, Contra, Journal, Credit Note, Debit Note), number, party, reference, narration and every ledger entry with Dr/Cr. Only posted vouchers.
  - The same file reads back into Numera through Import Data, so a company can also be moved between Numera accounts.
- Exports open only the company in use and follow the user's access.

#### Points for the CA panel
- Should Tally voucher export carry item lines (inventory entries) as well, or are accounting entries enough for the CA's work?
- Which reports most need a formatted PDF (letterhead, signatures) rather than the print view?

#### Not yet
- Inventory details in Tally voucher XML; bill-wise allocations of each voucher.
- Scheduled exports by email.
- A PDF made on the server with the company letterhead.

<a id="f-plt-19"></a>

### 18.1.19 PLT-19 Customisation and add-ons — In progress (75%)

_Scripting, plug-ins and marketplace extensions._ Phase 3.

**Where:** Settings › Setup › `AD01` Add-ons

**Still to prove:** tests.

#### What it does
Settings > Setup > Add-ons offers ready-made sets of extra fields and reports for a trade. Installing one adds the custom fields to the
screens, and to the invoice print where marked, and adds the reports to Report Builder as shared reports. The catalogue has 8 add-ons:
- Transport and Dispatch
- Pharmacy and Medical
- Contractors and Sites
- Textile Traders
- Vehicle Workshop
- Exporters
- Jewellers
- Lead Sources and Budgets

You can also:
- **Install from file**: a JSON add-on file that another company or a CA exported.
- **Export this set-up**: this company's active custom fields and shared reports as an add-on file, to set up a branch or a client the same way.
- **Remove**: fields with no values and the add-on's reports are deleted. Fields that already hold values are switched off, and their values are kept.
  Anything that was already there before the install is skipped, and is left alone on removal.

#### Safety
- Add-ons are data, not code. A manifest can only add custom fields and saved reports.
- Each field and report goes through the same checks as one entered by hand, using the existing custom-field and report-builder routes.
- Report columns and filters must be ones Report Builder knows. Unknown record kinds, sources, columns and filter operators are refused.
- A file is limited to 200 KB, 40 fields and 20 reports.
- If one part of an install fails, the parts already made are taken out again.
- "Scripting" in the plan is met by these declarative add-ons plus the existing rules (approval rules, custom fields, saved reports, webhooks
  and the API). Running uploaded program code on the server is deliberately not offered.

#### Data
Migration 097: addon_install (manifest, ids it created, source catalogue|file). The same migration adds company_invite for the PLT-13 invitations.

#### Files
server/src/routes/addons.ts, web/src/screens/addons.tsx, tests/addons.test.ts.

<a id="f-plt-20"></a>

### 18.1.20 PLT-20 Split company data by year — In progress (75%)

_Split a large company file into financial years._ Phase 2.

**Still to prove:** tests.

#### What it does
- Split at the last day of a financial year that is closed (Year-End Close, PC01). Books must start on or before it, with no drafts up to it. Owner only.
- Makes a new company named "<company> (from FY yyyy-yy)" (the name can be changed). It starts the day after the split date and holds:
  - every master and setting;
  - every entry dated after the split date;
  - as openings: each balance-sheet ledger at its closing balance; income and expense ledgers at nil, with the profit of the earlier years in Profit & Loss A/c;
  - pending bills of bill-wise parties, bill by bill with their due dates, in one opening bills journal on the start date. The total sits in "Opening Bills Carried" (Suspense), which opens at the same total and so ends at nil;
  - stock by item, godown and batch at its value on the split date, with serial numbers in stock.
- The old company is not changed and stays as the archive of the earlier years.
- Tested: after the split, balance-sheet ledgers, balance sheet, profit for the year, receivables and payables bill by bill, and stock quantity and value all agree with the old company on a later date. A later receipt against a carried bill settles it.
- API: GET /api/company/split?at, POST /api/company/split.

#### Points for the CA panel
- Carried bills show the start date as their bill date (the due date is kept), so ageing by bill date restarts; ageing by due date is unchanged.
- Foreign currency ledgers open in rupees only.
- Should the old company be locked as read-only after a split? It is already locked up to the closed year; entries after the split date stay in it too.

#### Not yet
- Foreign currency amounts on carried balances and bills; carrying the original bill date; removing the later years from the old company.

<a id="f-plt-31"></a>

### 18.1.21 PLT-31 Move from Tally or Busy in one step — In progress (75%)

_Masters, opening balances and old vouchers from Tally XML or Busy Excel in one preview and one run; no duplicates on re-run; undo._ Phase 1.

**Where:** Settings › Setup › `MIG1` Move from Tally or Busy

**Still to prove:** tests.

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

#### Points for the CA panel
- Should vouchers keep their Tally numbers as Numera's numbers (needs a separate series per year), instead of Numera's own numbering with the Tally number as reference?
- Opening bill-wise details (pending bills at the start date) are not yet carried; is On Account acceptable for the first year?

<a id="f-plt-32"></a>

### 18.1.22 PLT-32 Approval limits and phone approvals — In progress (75%)

_Amount bands for POs, payments, bills and expense claims; manager approves claims; decide from the phone with lines and bills; stand-ins while away; escalation._ Phase 2.

**Where:** Settings › Setup › `AQ01` Approvals · Settings › Setup › `AQR1` Approval Rules · Settings › Setup › `AQD1` Stand-in Approvers

**Still to prove:** tests.

- **Approval Rules (AQR1)**: for purchase orders, sales orders, purchase bills, payments, invoices with a discount and now **expense claims**, a rule says from what amount approval is needed, who approves (a role, a named person, **the employee's manager** for claims, or the owner) and how many different people must approve (1 to 3).
- **Amount bands**: the rule with the highest amount an entry reaches decides. Example: payments from ₹10,000 by the accountant, from ₹1,00,000 by the owner.
- A held payment or bill stays outside the books (optional) until approved; a held order cannot be received or billed; a held expense claim cannot be booked. Rejecting needs a reason: the voucher or order is cancelled, the claim goes back to the employee as Rejected with the reason.
- Nobody approves their own entry, and nobody approves the same entry twice. The owner can always decide.
- **Phone (#/m › Approve)**: every entry the person can decide, with party, amount, who asked and when; a tap shows what it holds (ledger lines, items with quantity and rate, claim lines with dates and the bills photographed by the employee) and the decisions so far. Approve or Reject (with reason) from there. Managers with the employee login see their team's claims here.
- New entries to approve and decisions are sent as phone notifications.
- **Stand-in Approvers (AQD1)**: while an approver is away, another user decides for them between two dates. Anyone can name a stand-in for themselves; the owner can do it for anyone. Overlapping dates for the same approver are refused. The decision is recorded as "Name for Approver".
- **Escalation**: an entry waiting longer than the company's limit (Company Settings › Approvals › Escalate after, default 24 hours; 0 = never) is marked Escalated and the owner is told on the phone, once. Checked every hour.
- Every rule, stand-in, decision and escalation is in the edit log.

#### Points for the CA panel
- Should a stand-in be prevented from approving entries above a cap of their own?

<a id="f-plt-33"></a>

### 18.1.23 PLT-33 Audit trail report for auditors (Companies Act rule 3(1), 11(g)) — In progress (75%)

_Edit log summary by record, action and user; entries changed field by field; cancellations; back-dated entries; master and setting changes; row hashes and chained seals with integrity check; Excel workbook for the auditor._ Phase 1.

**Where:** Reports › Review › `AUT1` Audit Trail Report · Reports › Review › `AUT2` Entries Changed · Reports › Review › `AUT3` Masters and Settings Changed · Reports › Review › `AUT4` Entered Late

**Still to prove:** tests.

- **Law**: Companies (Accounts) Rules 2014, rule 3(1) proviso: accounting software must record an audit trail (edit log) of every transaction, with the date of each change, and it must not be possible to disable it. Companies (Audit and Auditors) Rules 2014, rule 11(g): the auditor reports whether the feature operated throughout the year for all relevant transactions, was not tampered with, and is preserved as required (books and papers for eight years, section 128(5)).
- **What the app already did (PLT-02)**: every save, change, cancellation and deletion writes an edit log row (who, when, values before and after); the database refuses any change or deletion of log rows. There is no setting to turn it off.
- **New: integrity**: each log row gets a SHA-256 hash of its content, written by the database on insert (older rows were hashed once when this was added). Seals, made every hour and whenever the report is opened, chain the hashes of each company's rows in order (each seal includes the previous seal). "Check Integrity" recomputes every row hash and seal: a row changed outside the application, or a row removed or added, shows as a mismatch. Seals are append-only too and are not carried into backups (a restored copy starts its own).
- **Report (Reports › Review, AUT1-AUT4)**, for a period (default: this financial year):
  - AUT1 Summary: log rows, entries created, changed after saving, cancelled or deleted, entered late; by record and action; by user; the statement for the auditor; integrity; vouchers made in the period that have no "created" row in the log (should be none).
  - AUT2 Entries changed: every change to vouchers, invoices, orders and stock entries after saving, field by field (before → after), cancellations with reasons, deletions of drafts.
  - AUT3 Masters and settings: ledgers, items, employees, salary structures, GST registrations, users and access, number series, company settings, lock dates, year closing.
  - AUT4 Entered late: entries made more than N days (default 7) after the date they carry.
  - **Excel for Auditor**: one workbook with sheets Summary, By record and action, By user, Entries changed, Entered late, Masters and settings, Without log row, Integrity.
- Only the owner, accountant and CA reviewer see it.

#### Points for the CA panel
- Default "late" threshold 7 days: what do auditors usually look for (e.g. entries after the month's GST return)?
- Is the statement wording fine to place on file for rule 11(g)?

<a id="f-usr-01"></a>

### 18.1.24 USR-01 Users and login settings — In progress (75%)

_Owner manages every user of the company in one place: designation, department, employee code, menu language, start screen; login valid from/to, sign-in hours (India time), days of the week, allowed office network; must change password; reset password, sign out everywhere, switch off or unlock; per-company access end date and back-dated entry limit._ Phase 4.

**Where:** Settings › Users and Access › `USR1` Users · Settings › Users and Access › `USR2` Permission Profiles · Settings › Users and Access › `USR3` External Users · Settings › Users and Access › `USR4` Sessions and Sign-ins · Settings › Users and Access › `USR5` Access Review

**Still to prove:** tests.

#### What it does
- One list of everyone who can open the company: name, e-mail, designation and department, access (system role or permission profile), status, limits, last sign-in, open sign-ins.
- New user: e-mail, name and first password (must change it at first sign-in by default). An e-mail that already has a Numera login gets an invitation instead (same rule as US02, so the screen cannot be used to find out who has a login).
- Work details: designation, department, employee code, kind of login (staff, temporary, service), menu language, start screen (opened once per sign-in).
- Sign-in limits (checked at sign-in, India time): login valid from / to, hours (both or neither; overnight ranges allowed), days of the week, allowed addresses (exact IPs or prefixes ending in a dot). Refusals are logged as "not_allowed".
- Access in this company: role or profile; access ends after a date (every request refused after it); back-dated entry limit in days (any change carrying a date older than today minus the limit is refused).
- Reset password (ends their other sign-ins; must-change on by default), Sign Out Everywhere, Switch Off / Switch On login, Unlock, Remove from Company.
- Logins of another business account (a CA firm) show only company access; their own owner manages their password and sign-in limits.
- Only the owner changes anything; accountant and CA/auditor may look. Owners cannot get an end date or back-dated limit; the last owner stays; you cannot change your own access or switch yourself off.

<a id="f-usr-02"></a>

### 18.1.25 USR-02 Permission profiles — In progress (75%)

_Named profiles on top of a system role with rights per menu module or group and action (view, create, edit, delete/cancel, approve, export); a profile only narrows its role; enforced on every API request; menus and screens without View are hidden._ Phase 4.

**Where:** Settings › Users and Access › `USR1` Users · Settings › Users and Access › `USR2` Permission Profiles · Settings › Users and Access › `USR3` External Users · Settings › Users and Access › `USR4` Sessions and Sign-ins · Settings › Users and Access › `USR5` Access Review

**Still to prove:** tests.

#### What it does
- A profile = name, purpose, the system role it is based on, rights per top menu (Accounting, Finance, Sales, Purchase, Vendors, Inventory, Production, HRMS, Reports, Settings) and optionally per menu group, for six actions: View, Create, Edit, Delete/Cancel, Approve, Export/Print.
- A group's own rights replace its menu's; "As Menu" goes back to the menu's rights.
- A profile can only narrow its base role: boxes beyond the role are greyed and the server drops them on save.
- Enforcement on every API request of a non-owner with an active profile: the API path is mapped to its menu group (shared/access.ts), the method and path to an action (GET view, POST create, PUT edit, DELETE or /cancel delete, /approve approve, export or print paths export). Lists that forms need (ledgers, items, godowns, price lists ...) stay readable. Paths not in the map are left to the system role's own checks.
- Menus, side panel and dropdowns hide groups without View; opening a hidden screen shows "not included in your profile".
- Changing the base role moves the profile's users to that role and ends their open company sign-ins. A profile in use cannot be removed; switching it off makes its users work with the plain role.
- System roles are shown read-only with what they reach, and any can be the start of a new profile.

<a id="f-usr-03"></a>

### 18.1.26 USR-03 External user management — In progress (75%)

_One list of everyone outside the business who can reach the company: CA and auditor logins (with end dates, invite with profile), supplier portal logins, customer portal links, dealer order links, supplier registration links; switch off or take away._ Phase 4.

**Where:** Settings › Users and Access › `USR1` Users · Settings › Users and Access › `USR2` Permission Profiles · Settings › Users and Access › `USR3` External Users · Settings › Users and Access › `USR4` Sessions and Sign-ins · Settings › Users and Access › `USR5` Access Review

**Still to prove:** tests.

#### What it does
- CAs, auditors and other outside logins (users from another business account, and anyone with the CA/Auditor role): access, status (invited, active, ended), editable end date, Take Away / Cancel Invitation; Invite by e-mail with a role or profile and an end date (carried with the invitation until accepted in My Clients, CA01).
- Supplier portal logins (VPL1): status, invited / locked, last sign-in; Switch Off (ends their sessions) / Switch On.
- Customer portal links (PRT1): live, expired or taken away, visits, last visit; Take Away.
- Dealer order links (DLR1) and supplier registration links (VRL1): Take Away.
- Counts of live access at the top. Every change goes to the edit log.

<a id="f-usr-04"></a>

### 18.1.27 USR-04 Sessions and sign-ins — In progress (75%)

_Who is signed in now (address, browser, last active) with End; every sign-in attempt with result, failed only filter._ Phase 4.

**Where:** Settings › Users and Access › `USR1` Users · Settings › Users and Access › `USR2` Permission Profiles · Settings › Users and Access › `USR3` External Users · Settings › Users and Access › `USR4` Sessions and Sign-ins · Settings › Users and Access › `USR5` Access Review

**Still to prove:** tests.

#### What it does
- Signed in now: people of this company with open sign-ins, address, browser, started, last active, whether in this company; End (not your own).
- Sign-in attempts (last 300) of this company's people: result (signed in, wrong password, locked, switched off, outside allowed time or place, unknown), address; Only failed filter.
- Only the owner sees this screen.

<a id="f-usr-05"></a>

### 18.1.28 USR-05 Access review — In progress (75%)

_Who can do what by menu (V C E D A X) for each person, with points for the auditor: makes and approves, outside logins, end dates, never signed in or idle 90 days, password never changed; download for the auditor._ Phase 4.

**Where:** Settings › Users and Access › `USR1` Users · Settings › Users and Access › `USR2` Permission Profiles · Settings › Users and Access › `USR3` External Users · Settings › Users and Access › `USR4` Sessions and Sign-ins · Settings › Users and Access › `USR5` Access Review

**Still to prove:** tests.

#### What it does
- For each person: access (role or profile) and, per top menu, the actions they have (V C E D A X), from their profile or what their system role reaches.
- Points to look at: makes and approves in the same area; outside login; access ended or ending; never signed in; no sign-in for 90 days; login switched off or locked; password never changed.
- Only people to look at filter; Download for Auditor (CSV).

#### Not in this version
- Screens inside a menu with extra role checks of their own (pay records) are not shown separately; no scheduled review sign-off yet.

<a id="f-con-01"></a>

### 18.1.29 CON-01 Console for Numera staff — In progress (75%)

_Separate admin portal (#/console) above every customer account, only for staff sign-ins (admin changes, support looks); overview of customers, trials, demos, on hold, companies, users online, what ends this week, module use, recent changes._ Phase 4.

**Still to prove:** tests.

#### What it does
- A separate portal above every customer account, opened at #/console or the Console button at the top right of the app. Only sign-ins marked as Numera staff can open it (app_user.console_role).
- Admin can change everything; Support can look at every screen but every change is refused.
- Staff are set by `npm run db:migrate`: demo@numera.local, OWNER_EMAIL, and CONSOLE_ADMINS (comma-separated emails).
- Overview: customers, trials, demos, on hold, companies, users, online in the last 30 minutes; what ends in the next 7 days; how many companies have each module on; the last 12 changes.

<a id="f-con-02"></a>

### 18.1.30 CON-02 Customers and their companies — In progress (75%)

_Create a customer account with owner sign-in (password made and shown once), first company and plan; edit contact; put on hold (signs everyone out, no sign-in) or close; add companies and owner sign-ins; reset passwords; all companies list._ Phase 4.

**Still to prove:** tests.

#### What it does
- New Customer: name, kind (business or CA firm), phone, city; paid or free trial; plan; owner name and email (password made and shown once if left blank, 10+ letters and digits); first company (name, type, state, industry, books from). Optional module set instead of the plan's.
- Customer page: plan, end date, companies and users against limits; subscription history; companies with modules on (Set Modules opens the grid on that company); users with Reset Password (shows a new temporary password once and ends their sign-ins); add company; add owner sign-in; history of changes.
- Put On Hold: every user is signed out and cannot sign in ("This Numera account is on hold"). Make Active lets them back. Closed: the same, for accounts that left. Staff cannot put their own account on hold.
- Companies: every company of every customer, entries, users and modules on.

<a id="f-con-03"></a>

### 18.1.31 CON-03 Module activation per company — In progress (75%)

_35 modules (Accounting Core always on) switched on or off per company in a keyboard grid with sets (Accounting only, Accounting + HRMS, Trading, Manufacturing, Services, HRMS only, Everything); needs and needed-by applied; a switched-off module disappears from menus, Ctrl K, side panel, phone app, and its API answers 403; data kept._ Phase 4.

**Still to prove:** tests.

#### What it does
- Modules are defined in shared/modules.ts: 35 switchable modules plus Accounting Core (vouchers, masters, period, books and financial reports, outstanding, settings), which is always on.
- A company with no switches gets the modules of its plan; a company with no plan has everything on (companies made before the Console keep everything).
- Grid: one row per company, one column per module grouped by area; tick to switch on, untick to switch off; click a column title to tick or untick it for every row shown; Apply… per row: back to the plan, a ready set, or Accounting Core only. Arrows move, Space ticks, Ctrl S saves, Esc discards. Changes are outlined until saved; a dashed outline is a change made by a needed module.
- Needs: switching a module on switches on what it needs (Payroll needs HRMS; POS needs Sales and Inventory ...); switching one off switches off what needs it.
- Switched off: its menu groups, Ctrl K hits, recent and favourite entries and phone-app tabs disappear; opening its screen shows "not switched on"; its own API paths answer 403 naming the module. No data is deleted; switching back on shows it again.
- Tested: with every module off, every other GET API answers exactly as with everything on; with each module off alone, dashboard, alerts, search and phone home still work.

<a id="f-con-04"></a>

### 18.1.32 CON-04 Plans and subscriptions — In progress (75%)

_Plans as sets of modules with limits on companies and users and trial days (prices later); subscription history per customer (paid, trial, demo, free; start and end dates; own limits); plan limits enforced when adding companies and users._ Phase 4.

**Still to prove:** tests.

#### What it does
- Plans: code, name, description, modules (or every module, including ones added later), most companies, most users, trial days, offered or not. No prices yet (Manas, 8 Dec 2026).
- Ready plans: Accounting (1 company, 3 users), Accounting and HRMS (2, 10), Trading and Distribution (3, 25), Manufacturing (5, 100), Enterprise (every module, no limits).
- Subscription: plan, kind (paid, trial, demo, free), start, end (blank = no end), own limits (blank = the plan's), notes. Starting a new one closes the current one. A new plan clears the grid's switches unless asked to keep them.
- Limits: adding a company (New Company, restore, split) or a user beyond the limit is refused with "Your plan allows N ...".

<a id="f-con-05"></a>

### 18.1.33 CON-05 Trial management — In progress (75%)

_Start a customer as a free trial for the plan's trial days; list with days left, entries made, last use; extend, convert to a paid plan, or end; after the end date the books are read-only (changes refused with a clear message) until extended or converted._ Phase 4.

**Still to prove:** tests.

#### What it does
- A trial runs for the plan's trial days (or the days given). The user sees days left in the app.
- After the end date the books are read-only: reading works, every change is refused with "Your free trial ended on dd-mm-yyyy ...".
- Extend by 7 or 14 days (from today if already ended), Convert to a paid plan (switches kept), End now.
- List: state running, ending (3 days or less), ended, converted; entries made; last use.

<a id="f-con-06"></a>

### 18.1.34 CON-06 Demo management — In progress (75%)

_A demo account for a prospect is a full copy of a chosen demo company, with its own sign-in and end date; reset puts the copy back; extend, end (sign-in refused after) or remove; the source company is never touched._ Phase 4.

**Still to prove:** tests.

#### What it does
- Demo companies: any company can be marked to be copied for demos (keep one with good sample entries).
- New demo: prospect, their email (their sign-in), phone, days (1 to 60), company to copy, plan for modules. The copy is a full copy (every entry), in its own account; the password is shown once.
- Reset: the demo's company is replaced by a fresh copy (one transaction); Extend; End (sign-in refused: "This demo ended on ..."); Remove (the demo account and everything in it).
- The source company is never changed.

<a id="f-con-07"></a>

### 18.1.35 CON-07 Account gate on every request — In progress (75%)

_Every signed-in request checks the account: on hold, closed or ended demo cannot sign in or call the API; ended trial is read-only; switched-off modules' own APIs answer 403; /api/auth/me returns modules off, menu groups off, plan and days left._ Phase 4.

**Still to prove:** tests.

#### What it does
- Runs after sign-in on every request: on hold, closed or ended demo: 401 with the reason, also at sign-in; ended trial: changes answer 402; switched-off module: its own API paths answer 403 with module_off.
- /api/auth/me adds modules_off, groups_off, account (kind, plan, end date, days left, read-only reason) and console_role.
- Scheduler jobs and no-login pages use moduleOn(db, company, key) themselves (docs/modules.md).

<a id="f-con-08"></a>

### 18.1.36 CON-08 Console log — In progress (75%)

_Every Console change (customers, plans, trials, demos, module switches, passwords) logged with who and when; filter by kind; per-customer history._ Phase 4.

**Still to prove:** tests.

#### What it does
- Every Console change is logged: when, which staff sign-in, what (customer created, put on hold, plan set, trial extended, modules switched with on and off lists, demo reset ...), customer and company, details.
- Filter by kind; each customer page shows its own history. The log is not part of company backups.

<a id="f-18-2"></a>

## 18.2 Editions — 0 of 5 built

Module notes: `docs/apps.md`.

<a id="f-edn-01"></a>

### 18.2.1 EDN-01 Cloud web app — In progress (75%)

_Use from any browser, multi-user, multi-branch._ Phase 1.

**Still to prove:** tests.

#### What it does
Numera runs as a web app: a Fastify API and PostgreSQL 16, with React screens served from the same server, signed in through the browser. Many companies and users share one server, and each company's data is kept apart by company id on every query.
- The same app runs on Manas's Mac today. Start Numera.command pulls, migrates and restarts it.
- Online hosting (Render) comes later and needs approval, because it is paid.
- `/api/health` reports the database and version.
- The progress page is a snapshot of the same app.

#### Tests
- plat.auth
- Screen check of every screen: all.mjs, 0 failures

<a id="f-edn-02"></a>

### 18.2.2 EDN-02 Mobile app (view and quick actions) — In progress (75%)

_Dashboards, approvals, quick invoice, receipt, stock check._ Phase 1.

**Still to prove:** tests.

#### What it does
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

#### Privacy rules added with it
- Pay and staff records are now for the owner, accountant and CA reviewer only: `/api/payroll*`, `/api/hr/employees*`, attendance, leave openings and leave balances. Other roles get 403. Everyone sees their own records through `/api/me`. The full leave list `GET /api/hr/leaves` is also office only.
- New role **employee** (staff who use only the phone app). It can reach itself, its claims, applying for and acting on leave, leave types, holidays, choosing a company and signing in. Nothing else.
- The **guard** role reaches the gate register (`/api/visitors*`) and its own things only. It can now add and check out visitors, which before needed the inventory role.
- Claim expense heads for staff come from `/api/me/expense-heads`, which gives names only. The ledger list carries balances, so it is closed to staff.

#### API
- `GET /api/me/employee`: own record and leave balance.
- `GET /api/me/payslips` and `/api/me/payslips/:id`: posted runs, own only.
- `GET /api/me/leaves`: `{mine, team}`.
- `GET /api/me/home`: company, user, employee and waiting counts.
- `GET /api/me/expense-heads`.

#### Files
- web/src/mobile/MobileApp.tsx
- web/src/styles/mobile.css (tokens only)
- web/public/manifest.webmanifest, sw.js, icons
- server/src/routes/selfservice.ts

#### Tests
tests/selfservice.test.ts (4):
- Path rules.
- Pay privacy for sales, guard and employee. The CA reviewer still reads.
- Own payslip only (net 11,800 = 12,000 less PT 200), and someone else's payslip gives 404.
- Leave applied by the employee and approved by their manager, with the home summary counts.
- Claim heads by name only, ledgers closed to staff, and a claim sent shows as waiting for the manager.
- The guard checks a visitor in and out and cannot read invoices.

#### Part 2: feels like an app (7 Dec 2026)
- Splash with the Numera mark and company name each time the app is opened, until the first figures are in (at most 1.5 s).
- Screens slide in from the side of the tab they come from; screens opened inside a tab (payslip, leave form, lead) slide in from the right. Off when the phone asks for less motion.
- Pull down at the top to refresh; swipe left or right to change tab; tap the open tab to refresh. Tab bar has icons and a dot when something waits. Light vibration on Android.
- Keyboard: Alt+Left/Right change tab, Left/Right/Home/End on the tab bar, Alt+R refreshes.
- No signal: receipts, payments, sale invoices, leave, leads, gate check-in/out and expense claims (with photos) are kept on the phone (IndexedDB) and sent by themselves when the signal is back (online, app to the front, background sync, every minute). The top bar shows "offline" and "n waiting"; Waiting to Send lists them with Send Now and Remove. Every request carries `x-numera-key`; the server keeps the first answer (table client_request), so an entry sent twice is saved once. A refused entry keeps the server's reason. Sign-out warns if entries are waiting.
- Figures last seen are shown at once, then refreshed; without signal they stay, marked "figures from <time>". The app opens without signal as the last person signed in on that phone.
- Push notifications: standard Web Push with this server's own VAPID key pair (table push_vapid, made on first use; no paid service). Me > This Phone turns them on, sends a test, or off. Sent to: the manager on a leave request; the person when leave is decided; the manager (or owner and accountant) on a claim sent; the person when a claim is approved, rejected or paid; the approvers when an entry needs approval; the maker when it is decided; each person with a login when payroll is posted. Only known push services are accepted (Google, Mozilla, Apple, Microsoft). On iPhone, notifications need the app added to the Home Screen (iOS 16.4+).
- Install: "Install Numera as an App" on Android/desktop Chrome; Share > Add to Home Screen steps on iPhone. Manifest has shortcuts (Approve, Add Entry, Leave and Payslips).

Files: web/src/lib/phone.ts, server/src/routes/phone.ts, db/migrations/250_phone_app.sql, tests/phone.test.ts (4).

<a id="f-edn-03"></a>

### 18.2.3 EDN-03 Desktop with local data — In progress (55%)

_Installed app, data on your own computer, works offline._ Phase 2.

**Where:** Settings › Setup › `DSK1` This Computer · Settings › Setup › `SYN1` Desktop Sync Keys

**Still to prove:** api, tests.

#### What it does
- An installed app (Electron window) that runs Numera with its own PostgreSQL 16 database inside the app. The books are kept on the computer: Windows %APPDATA%\Numera, Mac ~/Library/Application Support/Numera. No internet is needed for accounting.
- First start: makes the data folder, a random database password and session secret (config.json, readable only by the user), creates the database, applies all database changes, and asks for the owner's name, email (sign-in), password (10+ characters), business name, state and type of business. No demo data.
- Every start applies new database changes, so updating is installing the new version over the old one. The database listens on this computer only.
- Same screens, rules and reports as the online app. Daily backups inside Numera work as online; the data folder can also be copied.
- The AI helpers work on the desktop when the owner enters an Anthropic key on DSK1 (kept in config.json on that computer).
- Installers: GitHub Actions builds the Windows installer (.exe) and the Mac (Apple silicon) disk image on request. Checked here: the Linux build of the app starts, creates its database and serves the first-run page.
- npm run desktop runs the same thing from the source folder.

#### Points for the CA panel
- No password reset by email on the desktop: the owner can reset other users; if the owner forgets theirs, the books need a support step. Acceptable?

#### Not yet
- Code signing of the installers (needs a paid certificate): Windows shows a SmartScreen warning, macOS needs right-click > Open the first time.
- Intel Macs; automatic updates; USB-token digital signatures.

<a id="f-edn-04"></a>

### 18.2.4 EDN-04 LAN multi-user on office server — In progress (55%)

_Several users on one office server._ Phase 2.

**Where:** Settings › Setup › `DSK1` This Computer · Settings › Setup › `SYN1` Desktop Sync Keys

**Still to prove:** api, tests.

#### What it does
- The owner can make one desktop the office server (DSK1, Make This the Office Server; takes effect on the next start). Numera then listens on the office network and shows the addresses for other computers (like http://192.168.1.10:4320).
- Other computers: install Numera and choose Use Office Server on the first page (the address is remembered; if the server cannot be reached the app offers to try again or use its own books), or open the address in a browser.
- Each person signs in with their own user and role, as online; several people work at once on the same books.
- Only office-network (private) addresses may connect: 10.x, 172.16–31.x, 192.168.x, 100.64–127.x, link-local and IPv6 private; anything else is refused.
- The database itself still listens only on the server computer.

#### Points for the CA panel
- Connections on the office network are not encrypted (http). Is that acceptable for a closed office LAN, or should HTTPS with a local certificate be the default?

#### Not yet
- Finding the server automatically on the network; HTTPS on the LAN.

<a id="f-edn-05"></a>

### 18.2.5 EDN-05 Optional cloud sync for desktop — In progress (55%)

_Sync desktop data to cloud only if turned on._ Phase 2.

**Where:** Settings › Setup › `DSK1` This Computer · Settings › Setup › `SYN1` Desktop Sync Keys

**Still to prove:** api, tests.

#### What it does
- Off unless the owner turns it on. In the online Numera the owner makes a sync key for a computer (SYN1); it is shown once and only its SHA-256 fingerprint is kept.
- On the desktop (DSK1) the owner enters the online address and the key; the key is checked with the online service before it is kept.
- Every 15 minutes the desktop checks: if the copy is due (every N hours, default 6) and the books changed since the last copy (audit trail), it uploads a full company backup, encrypted on the desktop with AES-256-GCM under a key derived from the sync key. The online service cannot read it. Copy Now uploads at once.
- The online app keeps the last 10 copies per key and lists them (size, time, computer). Revoking a key stops further uploads and downloads.
- A new computer can restore the latest copy with the address and key: it is put back as a new company in that computer's account, with the books unchanged.

#### Points for the CA panel
- Is a full copy every 6 hours (when changed) often enough for a shop that works offline?

#### Not yet
- Two-way sync (working on the same books online and on the desktop at once). The online copy is a safe store, not a second place to enter data.

<a id="f-18-3"></a>

## 18.3 AI and smart features — 1 of 23 built

<a id="f-ai-01"></a>

### 18.3.1 AI-01 Purchase bill scanning — In progress (75%)

_Photo or PDF of a bill becomes a draft purchase entry._ Phase 1.

**Still to prove:** tests.

#### What it does
- A photo (JPG, PNG, WebP, up to 10 MB, phone camera opens directly) or PDF of a supplier's bill is read into: supplier name and GSTIN, bill number and date, our GSTIN on the bill, item lines (description, HSN, qty, unit, rate, discount, GST rate, taxable value), GST and cess totals, round-off and grand total, and how legible it was.
- Supplier is matched by GSTIN first, then by name (M/s, Pvt Ltd and similar words ignored). Items are matched by name, then by HSN when only one item has it.
- The draft purchase bill (date = bill date, supplier's bill number as reference) is checked through the normal invoice preview. Marked points: supplier or item not found, missing qty or rate, total worked out differs from the bill's total by more than ₹1, same bill number already entered for that supplier, bill made out to another GSTIN (ITC risk), unclear photo, supplier matched only by name.
- Points that block posting must be fixed on the draft (choose supplier, items, correct figures). The same file cannot be read twice.
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.
- API: POST /api/ai/bills, GET /api/ai/drafts, GET/PUT /api/ai/drafts/:id, POST /api/ai/drafts/:id/post, /discard.

#### Points for the CA panel
- Should a bill whose total differs by under ₹1 (rounding) be accepted silently, as now?
- Should ITC be held automatically when the bill names another GSTIN, rather than only warned?

#### Not yet
- Several bills in one PDF (one bill per file for now). Freight and other charges on the bill are not split into charge lines yet.

<a id="f-ai-02"></a>

### 18.3.2 AI-02 Trusted-supplier auto-approval — In progress (75%)

_After N correctly read bills from a supplier, AI entries post without review (owner can switch off)._ Phase 2.

**Still to prove:** tests.

#### What it does
- For each supplier, the app counts AI-read bills posted with no correction, in a row (a corrected bill restarts the count).
- When the count reaches the setting "Trust a supplier after" (default 5), the next AI-read bill from that supplier posts at once, but only if the draft has no marked point at all. It is shown as "Posted (trusted)" and recorded in the audit log.
- The owner can switch automatic posting off (ai.auto_post) or set the count (ai.trust_after, 0 = never).
- Approval rules for purchases still apply: an auto-posted bill above an approval limit waits for approval like any other.
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.
- API: GET /api/ai/trust.

#### Points for the CA panel
- Is 5 clean bills a sensible default before trusting a supplier?

#### Not yet
- Per-supplier switch (only company-wide today).

<a id="f-ai-03"></a>

### 18.3.3 AI-03 Chat assistant over the books — In progress (75%)

_Ask questions about sales, dues and stock in plain words._ Phase 2.

**Still to prove:** tests.

#### What it does
- Questions in plain words about sales, purchases, dues, stock, cash, bank and profit. The AI answers only with figures from read-only tools that run with the user's own sign-in (so role and godown limits apply): profit and loss for a period, outstanding receivable or payable (one party or all, with overdue bills), stock by item, a ledger's statement, finding vouchers, sales or purchases by party, item or month, cash and bank balances.
- Each answer states the period and lists the entries it came from; each is a link to open the entry. The last three questions are kept as context for follow-ups. Questions and answers are kept per user (Asked before).
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.
- API: POST /api/ai/ask, GET /api/ai/questions.

#### Not yet
- Charts in answers; GST return figures as a tool.

<a id="f-ai-04"></a>

### 18.3.4 AI-04 Invoice drafted from a prompt — In progress (75%)

_Type what you sold, get a draft invoice._ Phase 2.

**Still to prove:** tests.

#### What it does
- The user types the sale as they would tell a clerk ("Ramesh ko 10 bag cement, 380 rupaye, udhaar"). The business's own item list (with unit and usual rate) and customer list are given to the AI so it uses those names.
- The draft sales invoice has the customer, date (today unless said; "kal" = yesterday), item lines with quantity and rate. When no rate is said, the item's usual sale rate is used.
- Marked points: customer not found or matched only by name, item not found, missing qty or rate. If the order says paid in cash, UPI or bank, a reminder to record the receipt is shown and the narration says so.
- The draft is posted through the normal invoice route (GST, stock, margin and approval checks).
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.
- API: POST /api/ai/invoice, drafts as in AI-01.

#### Not yet
- The receipt for a cash/UPI sale is not posted automatically.

<a id="f-ai-05"></a>

### 18.3.5 AI-05 Bank transaction suggestions — In progress (75%)

_Suggests the ledger for each bank line._ Phase 1.

**Still to prove:** tests.

- In **Bank Reconciliation (BR01)**, each imported statement line that no entry in the books can match gets a suggested ledger, how sure Numera is (Sure, Likely, Guess) and why. One click on **Post Receipt** or **Post Payment** makes the entry (receipt, payment, or contra for cash and own bank accounts) dated on the statement date, with the statement description as narration, and matches it to the line. **Post All Sure Suggestions** does this for every Sure line. Any other ledger can be chosen instead, or the entry made by hand.
- Where the suggestion comes from, best first:
  1. **What was done before:** earlier statement lines with a similar description (reference numbers, dates and words like NEFT, IMPS, UPI are ignored) and the ledger they were posted to. Numera learns from every line that is matched or posted.
  2. **A party named in the description**, for example "NEFT CR KULKARNI HARDWARE": a customer for money in, a supplier for money out. If the amount equals one of the party's open bills, the receipt or payment is made against that bill.
  3. **Own bank accounts** named in the description: a contra.
  4. **Common bank words:** interest credited or charged, bank charges and SMS or AMC fees, GST challans (to the electronic cash ledger), TDS and income-tax challans, cash withdrawals and deposits (contra with Cash), salary, rent, electricity, phone, insurance, loan EMI. Where the company has no such ledger, the suggestion offers to create it (for example "Interest Received" under Indirect Incomes).
- When two different ledgers are almost equally likely, the confidence is lowered.
- The entries go through the normal voucher rules (lock date, balanced entry, bill-wise details, user rights).

#### Points for the CA panel
- Should GST challans go to the electronic cash ledger, or straight to output tax payable?
- Should bank interest on a savings or FD account be split for TDS deducted by the bank (Form 26AS)?
- Which other narrations are common in client statements?

#### Not yet
- Splitting one statement line across several ledgers or bills.
- Reading bank statement PDFs (CSV and Excel saved as CSV only).

<a id="f-ai-06"></a>

### 18.3.6 AI-06 Late-payer insights — In progress (75%)

_Shows which customers usually pay late._ Phase 2.

**Where:** Reports › Outstanding › `LP01` Late-payer Insights · Reports › Outstanding › `CCH1` Collection Coach

**Still to prove:** tests.

#### What it does
- For every customer, learns from settled bills (receipts allocated against bills, last 6/12/24 months): days paid after the due date (weighted by amount), share of bills paid late and over 30 days late, trend of the last 3 months against earlier, usual weekday, usual part of the month and usual mode (UPI, NEFT, cheque, cash...).
- Score 0 to 100 and a class: pays on time, a little slow, pays late, very late, or too few bills (fewer than 3 settled).
- Each open bill gets an expected payment date = due date + the customer's usual delay; "later than their usual" when a bill is already past that.
- API: GET /api/insights/payers?on&months.

#### Points for the CA panel
- Delay is measured from the due date (bill date + credit days, or the due date given on the bill).
- Part payments count at the date each part was received.

#### Not yet
- Customers without bill-wise details (on-account receipts) are not learned from.

<a id="f-ai-07"></a>

### 18.3.7 AI-07 Anomaly flags and cash forecast — In progress (75%)

_Flags unusual entries and forecasts cash._ Phase 2.

**Where:** Reports › Books › `ANM1` Unusual Entries · Reports › Books › `FG01` Fraud and Mistake Guard · Reports › Financial › `CFC1` Cash Forecast

**Still to prove:** tests.

#### Unusual entries (GET /api/insights/anomalies?from&to, default last 90 days)
- Amount far above what an income, expense, purchase, sales or fixed-asset ledger usually sees: over 5 times the median and over mean + 4 standard deviations of the 12 months before (needs 6 earlier entries).
- Journals between ledgers never paired before (₹10,000 and above); large round-figure journals (₹1 lakh and above, multiple of ₹10,000).
- An expense group this month over twice its average of earlier months (and at least ₹10,000 more).
- Cash paid to one person over ₹10,000 in a day (not allowed as an expense under the Income-tax Act unless an exception applies).
- Cash received of ₹2 lakh or more from one person in a day (penalty equal to the amount).
- Cash in hand below nil on any day; entries dated on a Sunday.

#### Cash forecast (GET /api/insights/cash-forecast?on&weeks, 4 to 26 weeks, default 13)
- Opening = cash, bank and bank OD balances today.
- Customer bills at due date + the customer's usual delay (AI-06); overdue ones in week 1.
- Supplier bills at their due date; overdue ones in week 1.
- Entries already made for later dates (post-dated cheques).
- Regular flows not tied to customers or suppliers (cash sales, salaries, rent) at their weekly average of the last 12 weeks; contra entries left out.
- Shows the lowest point and the first week cash and bank go below nil.

#### Points for the CA panel
- Cash limits under the new Income-tax Act 2025: please confirm the section references for the ₹10,000 and ₹2 lakh limits as they will appear in the help text.

#### Not yet
- GST and TDS payment dates, loan EMIs and sanctioned OD limits in the forecast.

<a id="f-ai-08"></a>

### 18.3.8 AI-08 Supplier compliance score — In progress (75%)

_Scores suppliers on GSTR-1 filing, GSTIN status and past mismatches; warns before paying one whose invoices may not reach 2B._ Phase 1.

**Where:** Accounting › Vouchers › `JV01` Journal Voucher · Accounting › Vouchers › `PV01` Payment Voucher · Accounting › Vouchers › `RV01` Receipt Voucher · Accounting › Vouchers › `CV01` Contra Voucher · Accounting › Vouchers › `DN01` Debit Note · Accounting › Vouchers › `CN01` Credit Note · Accounting › Vouchers › `SA01` Sales Voucher · Accounting › Vouchers › `PA01` Purchase Voucher

**Still to prove:** tests.

- New screen **Supplier Scores (SS01)** under Purchase, Checks. Every supplier whose bills carry GST gets a score out of 100 and a grade: **A Reliable** (85 and above), **B Watch** (65 to 84), **C Risky** (below 65), or **No Data Yet** until a GSTR-2B covering its bills is imported.
- The score is worked out from the GSTR-2B files imported on G2B1 and the bills in the books:
  - GSTIN missing or failing the check-character test: −50 (its bills cannot reach your 2B).
  - Composition dealer charging GST: −30.
  - Share of its bills that should be in an imported 2B by now and are: up to −40.
  - Bills reported in a later month than the bill date: −5 each, at most −15.
  - Bills whose value or tax in 2B differs from the books: −5 each, at most −20.
  - Bills you rejected in IMS: −5 each, at most −15.
- **Credit at risk** is the GST on the supplier's bills that should be in 2B and are not; each such bill is listed. Credit cannot be claimed on them until the supplier reports them (section 16(2)(aa)).
- **Before paying:** on a Payment voucher (PV01), when a supplier with credit at risk or a C grade is on the entry, a note shows the score and the GST at risk, and suggests holding back that much until the supplier reports the bills.

#### Points for the CA panel
- Are the weights sensible? Should filing delays count more than differences?
- Should Numera hold back the GST part of a payment automatically when asked (a setting), or only warn?

#### Not yet
- The supplier's live GSTIN status (active, suspended, cancelled) and GSTR-1/3B filing history from the GST portal: these need a GST Suvidha Provider (paid, needs approval).

<a id="f-ai-09"></a>

### 18.3.9 AI-09 Pre-filing auditor — In progress (75%)

_Before GSTR-1 or 3B, checks every invoice against HSN rates, e-invoice status, 2B, IMS and last month; explains issues with one-click fixes._ Phase 1.

**Where:** Accounting › GST Returns › `PF01` Pre-filing Audit

**Still to prove:** tests.

- New screen **Pre-filing Audit (PF01)** under GST, Returns. Choose the month and GSTR-1 or GSTR-3B. Numera gives one verdict: **Ready to file**, **Review first** or **Not ready**, then each point found, what it means, and a fix.
- It brings in every GST check (GQ01: GSTINs, HSN, rates, credit on blocked items or from unregistered suppliers, duplicate bills, entries after set-off, IMS rejections, notices) and adds checks on each invoice of the month:
  - **Rate on the invoice** against the rate in force for its HSN on the invoice date (from 22-09-2025, Notification 9/2025-CT(Rate)). Export invoices under LUT are left out.
  - **B2B invoices and notes without an IRN**, where e-invoicing is on.
  - **Gaps in sales invoice numbers** in each series (GSTR-1 table 13). GSTR-1 only.
  - **Entries of last month made after last month's GSTR-1 was marked filed** (Compliance Calendar): they go into this month's GSTR-1. GSTR-1 only.
  - **GSTR-2B** (GSTR-3B only): not imported for the month; bills in the books but not in 2B (credit to wait, section 16(2)(aa)); bills that differ from 2B.
  - **Change against last month**: output tax or input credit up or down by more than half (a note, not an error).
- One-click fixes where Numera can do it: **Apply the Rates in Force** (adds the HSN's rate to the item from 22-09-2025; earlier invoices keep their rate) and **Generate IRNs** (practice mode). If an IRN cannot be made, the reason is shown (for example a missing PIN code). Other points open the right screen; each invoice opens with a click.
- Export as Excel, CSV, JSON or PDF for the file.

#### Points for the CA panel
- Which points should block filing (Must Fix) and which only need review?
- For invoices already issued at the old rate, is a credit or debit note the right advice, or re-issue?

#### Not yet
- Comparing with the GSTR-1 actually filed on the portal (needs a GST Suvidha Provider: paid, needs approval).
- Quarterly (QRMP) periods in the auditor.

<a id="f-ai-10"></a>

### 18.3.10 AI-10 HSN and GST rate finder — In progress (75%)

_Suggests HSN and rate from item name or photo, with the rate notification and confidence._ Phase 1.

**Where:** Accounting › GST Returns › `GQ01` GST Checks · Inventory › Stock › `IT01` Items

**Still to prove:** tests.

- In **Items (IT01)**, while the name is typed (or an HSN/SAC is entered), Numera suggests up to three HSN/SAC codes with the GST rate in force, and says how sure it is (high, medium, low). Clicking a suggestion fills the HSN/SAC, the rate and whether it is a service. For an existing item whose rate changes, the new rate is dated from 22-09-2025, so old invoices keep the old rate.
- Rates are those in force from **22 September 2025** under the GST rate rationalisation: Notification No. 9/2025-Central Tax (Rate) (Schedule I 5%, II 18%, III 40%, IV 3%, V 0.25%, VI 1.5%, VII 28%) and No. 10/2025-CT(Rate) for nil-rated goods, with the matching IGST and state notifications. Each suggestion shows the notification and schedule.
- The list covers common goods and services of traders, distributors, builders' suppliers and service firms (cement, tiles, sanitaryware, paints, steel, pipes, wires, appliances, vehicles, farm machinery, daily-use goods, foods, medicines, stationery, jewellery, coal, and common SAC codes). Only items whose rate does not depend on price, size or use are listed; where it does (for example motorcycles above 350 cc, hotel rooms above ₹7,500, cut marble slabs), a note says so.
- A name with words the entry does not explain is a weaker match (for example "Water Pump" is not offered as drinking water).
- **GST Checks (GQ01)** now has a check: items whose GST rate in force today differs from the rate listed for their HSN, for example cement still at 28% after 22-09-2025. It names the notification and the expected rate.
- Suggestions only: nothing changes until a person saves the item.

#### Points for the CA panel
- Please check the rate list (lib/hsn.ts) against the notifications, especially foods, medicines and SAC codes.
- Which more goods and services should be in the list for the first customers (traders and distributors)?

#### Not yet
- Suggesting from a photo of the product or its label (needs an AI vision service, a paid service needing approval).
- The full HSN master with every tariff line and rate.
- Rates that depend on price (garments and footwear above ₹2,500, hotel tariff).

<a id="f-ai-11"></a>

### 18.3.11 AI-11 Blocked-credit checker — In progress (75%)

_Flags expenses where ITC is blocked (food, cars, gifts) and suggests treatment._ Phase 1.

**Where:** Accounting › GST Returns › `GQ01` GST Checks · Inventory › Stock › `IT01` Items

**Still to prove:** tests.

- Numera reads every purchase line in the period (and purchase or expense entries without items that take GST input on an expense or fixed-asset ledger) and flags those where input tax credit is usually blocked under **section 17(5) of the CGST Act**, while the line still claims the credit.
- Rules covered, each with the clause and a suggested treatment:
  - motor vehicles for up to 13 persons and their repairs and insurance, 17(5)(a) and (ab), including HSN 8703;
  - food and beverages, outdoor catering, 17(5)(b)(i), including SAC 99633x;
  - beauty treatment, health services, cosmetic and plastic surgery;
  - renting or hiring of motor vehicles, vessels or aircraft;
  - club, health and fitness centre membership, 17(5)(b)(ii);
  - life and health insurance;
  - travel benefits to employees on leave or home travel, 17(5)(b)(iii);
  - works contract and goods or services for construction of immovable property (other than plant and machinery), 17(5)(c) and (d);
  - gifts and free samples, 17(5)(h);
  - CSR spending, 17(5)(fa);
  - goods or services for personal use, 17(5)(g).
- Each rule has exceptions that stop a false alarm, for example vehicles bought by a dealer for resale or used to train drivers, catering that the firm supplies onward, or a legal duty to provide food to staff under the Factories Act.
- **GST Checks (GQ01)** has a new check "Credit claimed on blocked items" (area Entries). Each row opens the invoice.
- In **Items (IT01)**, while the name or HSN is typed, a note "Credit usually blocked" names the clause, with a button **Mark as Blocked Credit** that sets the item's credit type to blocked, so its GST goes to cost on future purchases.
- Suggestions only: nothing is changed until a person decides.

#### Points for the CA panel
- Are the words used to spot each case (lib/blocked.ts) right for small traders and contractors? What is missing?
- Should the check also look at the proviso cases (for example credit allowed where the same category of supply is made onward) more closely?

#### Not yet
- Reversal entries for credit already taken (DRC-03 or set-off in GSTR-3B Table 4(B)(1)) made in one click.
- Rule 42/43 common-credit reversal.
- Reading the purpose from the bill photo (needs an AI vision service, paid, needs approval).

<a id="f-ai-12"></a>

### 18.3.12 AI-12 Compliance radar — In progress (75%)

_Warns before crossing thresholds: e-invoice turnover, 30-day IRP, TDS per party, MSME 45 days, e-way bill expiry, composition limit._ Phase 1.

**Where:** Accounting › Tax Compliance › `RD01` Compliance Radar

**Still to prove:** tests.

- New screen **Compliance Radar (RD01)** under GST, Compliance. It warns before a limit is crossed, with the law, how far along the business is (a bar with a mark at 80%) and what to do. Each line is Act Now, Watch or Clear. Warnings also show in the bell.
- Turnover is sales net of credit notes in these books for the year so far, and "on pace" scales it to the full year once a month has passed. If the books do not have last year, the owner enters last year's turnover and the highest yearly turnover since 2017-18 in Settings, GST (new settings).
- Limits watched:
  - **e-invoicing** from ₹5 crore aggregate turnover in any year since 2017-18 (Rule 48(4), Notification 10/2023-CT). If crossed and a GSTIN does not have e-invoicing switched on: Act Now.
  - **30-day IRP rule** for turnover of ₹10 crore or more (GSTN advisory, from 1 April 2025).
  - **Invoices without IRN** for 20 days or more, where e-invoicing is on; past 30 days with the 30-day rule on: Act Now.
  - **TDS on purchase of goods** (Income-tax Act 2025 section 393, old 194Q) when last year's turnover was above ₹10 crore and the setting is off.
  - **Tax audit** (section 63, old 44AB): ₹1 crore, or ₹10 crore when cash is within 5% of money in and out.
  - **Composition ceiling**: ₹1.5 crore, ₹75 lakh in the special category states, ₹50 lakh for services under Notification 2/2019-CT(Rate); crossing it means CMP-04 within 7 days.
  - **TDS per supplier**: suppliers at 80% or more of a yearly limit not yet crossed, because crossing it brings TDS on earlier bills too.
  - **MSME 45 days**: bills of micro and small suppliers reaching the agreed days (at most 45; 15 when nothing agreed) within 7 days.
  - **e-way bills** expiring within 24 hours, with the extension window (8 hours either side of expiry).

#### Points for the CA panel
- Is 80% the right point to start warning? Should it be a setting?
- Turnover from the books is a proxy for aggregate turnover (it leaves out other GSTINs on the same PAN unless entered). Is the setting enough?
- Which other limits matter most to small firms (GST registration limit for new clients, ₹2 lakh cash receipt limit, presumptive tax limits)?

#### Not yet
- Warnings inside invoice entry at the moment of saving (they show on RD01 and in the bell).
- Live GSTIN-wide turnover from the GST portal (needs a GST Suvidha Provider, paid, needs approval).

<a id="f-ai-13"></a>

### 18.3.13 AI-13 Margin guard — In progress (75%)

_Warns at billing when price, discount or scheme takes a sale below cost or minimum margin._ Phase 1.

**Where:** Inventory › Stock › `IT01` Items · Sales › Checks › `MG01` Margin Guard

**Still to prove:** tests.

- While a **Sales Invoice (SI01)** is made, each item's selling price after line discount and any scheme is compared with its cost on the invoice date. Free goods count at nil, so 10 bags at ₹600 with 2 free is ₹500 a bag.
- Cost is the item's cost by its own valuation method (weighted average, FIFO, last purchase or standard), the same figure the stock valuation and balance sheet use. Items with no cost yet use the purchase rate in the item master; services are not checked.
- A line is flagged **below cost** (with the loss) or **below the minimum margin**. Margin is on the selling price before GST. The minimum comes from the item (new field "Minimum margin %" in Items) or the company default (Company Settings, Sales, "Minimum margin %"; 0 means only below cost is flagged).
- Company Settings, Sales, "Selling below cost or minimum margin": **warn** (save with a warning, the default), **block** (refused; the owner can tick "Allow below margin"), or **allow** (no check). This follows the same rule as selling below the price list.
- New report **Margin Guard (MG01)** under Sales, Checks: every posted sale in the period below cost or below the minimum, with selling rate, cost, margin and the amount sold under cost. Each row opens the invoice.

#### Points for the CA panel
- Should margin be on the selling price (as now) or as mark-up on cost?
- Should cash discounts given later (credit notes) be brought into the check?

#### Not yet
- Margin guard on quotations and sales orders.
- Customer-wise and salesman-wise margin analysis (planned under reports).

<a id="f-ai-14"></a>

### 18.3.14 AI-14 Voice and WhatsApp billing in Indian languages — In progress (75%)

_"Ramesh ko 10 bag cement, 380 rupaye" spoken or typed becomes a draft invoice; customers reorder on WhatsApp._ Phase 2.

**Still to prove:** tests.

#### What it does
- A Speak button turns speech into text in the browser (Chrome, Edge, Safari) in Hindi, English (India), Marathi, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi, Odia or Urdu. Speech recognition is the browser's own; only the text is sent.
- The text, in any of these languages or mixed (Hinglish), becomes a draft invoice as in AI-04: numbers said in words become digits, local words for units and credit (udhaar) are understood.
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.

#### Not yet
- WhatsApp ordering by customers needs the WhatsApp Business API, a paid service not approved yet.

<a id="f-ai-15"></a>

### 18.3.15 AI-15 Paper-book digitiser — In progress (75%)

_Reads handwritten ledgers, kachcha bills and challans into entries._ Phase 2.

**Still to prove:** tests.

#### What it does
- A photo or PDF of a page of bahi-khata, rokad (cash book), khata ledger, kachcha bill or challan, handwritten or printed, in any Indian language or script. An optional note helps ("left side is jama").
- Each written line becomes an entry: date (day first; year taken from the current books when only day and month are written), party, particulars, amount, received / paid / sold / bought / other, cash / bank / credit, items for sales and purchases, and whether the reader was unsure. Balance brought or carried forward and total lines are left out.
- Received and paid become receipt and payment vouchers against cash (or the first bank account for bank entries; changeable). Sold and bought with items become sales and purchase invoices. Other lines must be entered by hand or skipped.
- Checks: entries add up differently from the page total, unsure figures, unreadable page. Each entry can be corrected or skipped; posting goes entry by entry, so a failure leaves earlier entries posted and a retry continues from where it stopped.
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.
- API: POST /api/ai/books, drafts as in AI-01.

#### Points for the CA panel
- Purchase entries from a kachcha bill get a reference PB-date-n when no bill number is written: acceptable?

#### Not yet
- Journal entries between two ledgers (other than cash/bank) from a ledger page.

<a id="f-ai-16"></a>

### 18.3.16 AI-16 Collection coach — In progress (75%)

_Predicts late payers, picks best day and channel, writes reminders in the customer's language._ Phase 2.

**Where:** Reports › Outstanding › `LP01` Late-payer Insights · Reports › Outstanding › `CCH1` Collection Coach

**Still to prove:** tests.

#### What it does
- For each customer with open bills: when to remind (a few days before they usually pay, moved to their usual weekday; today when already overdue beyond their usual), which channel (WhatsApp if a mobile is known, else e-mail, else a call), the amount to ask for and a pay-by date.
- Tone: friendly, firm for late and very late payers.
- Message written in the customer's language: English, Hindi, Marathi, Gujarati, Tamil, Bengali, Telugu, Kannada (stored on the customer, PUT /api/insights/language/:ledger), with an English line for the record.
- API: GET /api/insights/coach?on.

#### Points for the CA panel
- The messages are fixed templates checked by us, not machine-written; please have a native speaker check each language.

#### Not yet
- Sending from the app (needs a WhatsApp or e-mail service; paid ones need approval). Copy and send for now.

<a id="f-ai-17"></a>

### 18.3.17 AI-17 Festival-aware reorder — In progress (75%)

_Forecasts demand from season, festivals, weddings and monsoon; drafts purchase orders._ Phase 2.

**Where:** Inventory › Stock › `FR01` Festival Reorder · Inventory › Stock › `FCL1` Festival Calendar

**Still to prove:** tests.

#### What it does
- Calendar per company (table season_event), filled on first use with Indian festivals for 2025 to 2027 (Sankranti/Pongal/Lohri, Holi, Eid al-Fitr, Akshaya Tritiya, Bakrid, Raksha Bandhan, Onam, Ganesh Chaturthi, Navratri to Dussehra, Dhanteras to Diwali, Christmas to New Year), three wedding seasons and summer, monsoon and winter. Festival dates were checked against state holiday lists; season windows are the usual ones. Each event has buying lead days (Diwali 30). Users add local fairs and events and next years' dates.
- For each stocked item with sales (sales and delivery challans, less sales returns):
  - Recent rate: daily demand over the last 90 days, leaving out festival and wedding windows.
  - Month pattern: with about a year of sales, each month's average against the year's, between ×0.3 and ×3 (this is how summer, monsoon and winter show up).
  - Festival lift: demand in the window of the last occurrence of the same event against the 60 days before it, between ×0.5 and ×5. If history cannot teach it, the lift the user set, else none.
  - Forecast over supplier lead time (per item, or the screen's default) plus the cover days; on overlapping events the bigger lift counts.
  - Suggested buy = forecast + safety days − stock − open purchase orders, rounded up to the item's reorder quantity.
- Every line says why (rate, season, each event's lift and how it was known) and roughly when stock runs out.
- Ticked lines become draft purchase orders, one per usual supplier, through the normal purchase order route (approval rules apply).
- API: GET /api/reorder/forecast?on&cover&lead&safety, POST /api/reorder/forecast/po, GET/POST/PUT /api/season-events, PUT /api/items/:id/lead-days.

#### Points for the CA panel
- Not a tax feature; for owners and store managers. Please check the default festival list suits the regions of the first clients.

#### Not yet
- Region-specific calendars (state-wise festivals), lunar dates after 2027 (to be added each year), weather data, and per-customer-group patterns.

<a id="f-ai-18"></a>

### 18.3.18 AI-18 Fraud and error guard — In progress (75%)

_Flags duplicate bills, edits after filing, round-tripping, after-hours changes._ Phase 2.

**Where:** Reports › Books › `ANM1` Unusual Entries · Reports › Books › `FG01` Fraud and Mistake Guard · Reports › Financial › `CFC1` Cash Forecast

**Still to prove:** tests.

#### What it checks (GET /api/insights/guard?from&to, default last 90 days)
- Possible duplicate supplier bills: same supplier and same total within 10 days, or bill numbers that match once punctuation and leading zeros are removed.
- Money going round: paid ₹25,000 or more to a party and the same amount (within 2%) received back from it within 30 days, with no sale to it between.
- Sales, credit and debit notes changed or cancelled after that month's GSTR-1 was marked filed in the compliance calendar.
- Changes at odd hours (10 pm to 6 am, or Sundays, India time), per user per day.
- Entries made more than 30 days after their date.
- Customers or suppliers sharing a phone, PAN or bank account (parties with the same PAN but different GSTINs, i.e. branches, are not flagged).
- More than 5 cancellations by one person in the period.
- Levels: act now, check, note.

#### Points for the CA panel
- Thresholds (10 days, 2%, ₹25,000, 30 days, 5 cancellations) are first guesses; tell us better ones.

#### Not yet
- Changes after GSTR-3B or TDS statements were filed; stock write-offs; discounts given by one cashier.

<a id="f-ai-19"></a>

### 18.3.19 AI-19 Ask in your language — In progress (75%)

_Questions in Hindi or regional languages, by text or voice, with figures linked to source entries._ Phase 2.

**Still to prove:** tests.

#### What it does
- A question in Hindi, Hinglish, Marathi, Gujarati, Tamil, Telugu, Kannada, Bengali, Punjabi, Malayalam, Odia or Urdu, typed or spoken (Speak button, browser speech recognition), is answered in the same language and script.
- Amounts are written in Indian grouping (₹12,34,567.00); figures link to the source entries as in AI-03.
- Uses Anthropic's Claude API (model claude-opus-5-5, with the service's automatic fallback if it declines). The key is in the server's .env (ANTHROPIC_API_KEY), never in the database. Without a key, or when the owner switches AI off, or when the monthly token limit is used up, the screen says why and nothing is sent.
- Every call is logged (tokens in and out, by helper) and shown on AIS1. What the AI reads is a draft; it reaches the books only through the normal invoice and voucher routes, so lock date, approvals, stock and role checks apply as for hand entry.

#### Not yet
- Spoken answers (text to speech).

<a id="f-ai-20"></a>

### 18.3.20 AI-20 GST notice assistant — In progress (75%)

_Reads a GST notice, pulls related invoices and reconciliations, drafts a reply for the CA._ Phase 3.

**Where:** Accounting › Tax Compliance › `NTA1` Notice Assistant

**Still to prove:** tests.

#### What it does
Notice Assistant (NTA1, GST > Compliance) helps answer a notice from the GST department.

1. **Read a notice copy.** A photo or PDF of the notice is read by AI into the NT01 fields: form (ASMT-10, DRC-01, DRC-01B, DRC-01C, REG-17 and the others NT01 knows, else Other), reference number, notice date, reply due date as printed, section, period, subject, tax, interest, penalty, and each point the notice raises with its return, period and amount, plus any invoice numbers or party GSTINs it names. The person checks the fields and logs the notice (the copy stays with it). The same file is never read twice (sha256).
2. **Figures from the books.** For each month of the notice period (up to 24) the screen shows, without AI: GSTR-1 tax, GSTR-3B tax (including reverse charge), ITC claimed in 3B, ITC in the books, ITC in GSTR-2B (where the 2B file is uploaded on G2B1), tax paid in cash; totals; the two usual gaps (GSTR-1 tax more than 3B, the DRC-01B question; ITC more than 2B, the DRC-01C question); the bills that do not match 2B; and the invoices the notice names, looked up by our number, supplier bill number or party GSTIN. Months without a 2B file are listed. A notice with no period gets a note asking for one.
3. **Draft the reply.** AI drafts from the notice, its points and those figures (plus any facts the person types, such as "supplier has since filed"). For each point: what the department says, what the books show, and the position: explain, accept and pay (DRC-03 with interest), partly accept, or needs facts. Also the amount to pay, the reply letter numbered to the notice's points, annexures and questions for the CA. The system prompt forbids invented figures, case law or circulars and marks citations to confirm.
4. **CA checks and files.** Owner, accountant or CA reviewer edits the letter and marks it checked (locked until reopened). After filing on the portal, Record Filed with the ARN adds a reply step on the notice (status becomes Replied). Nothing is filed from Numera.

The figures are what Numera computes for the returns; where they may differ from what was actually filed, the draft lists it for the CA.

#### Data
Migration 099: `gst_notice_paper` (copy, mime, sha256, what was read, linked notice), `gst_notice_draft` (evidence and draft as used, reply text, status draft/checked/filed, checked by/at).

#### API
- `POST /api/gst/notice-ai/read` {file, mime, name} -> {id, read, fields, notice_id, again}
- `POST /api/gst/notice-ai/papers/:id/log` (fields may be changed) -> notice; `POST .../attach` {notice_id}; `GET .../file`
- `GET /api/gst/notice-ai/:noticeId` -> notice, copy, evidence, drafts, AI status
- `POST /api/gst/notice-ai/:noticeId/draft` {notes}
- `PUT /api/gst/notice-ai/drafts/:id` {reply?, status? draft|checked}; `POST /api/gst/notice-ai/drafts/:id/filed` {ref_no, on_date}

#### Tests
tests/noticeai.test.ts (3): months and fields; read, log, figures (ITC 2,340 claimed vs 1,800 in 2B, gap 540 = the unreported bill), draft input carries the figures and notes, edit, check, lock, filed adds the reply step; no period and closed notice.

<a id="f-ai-21"></a>

### 18.3.21 AI-21 Close-the-month agent — In progress (75%)

_Reconciles banks, posts depreciation and accruals, matches 2B, lists open items for approval._ Phase 3.

**Where:** Accounting › Period › `MC01` Close the Month

**Still to prove:** tests.

#### What it does
Close the Month (MC01, Accounting > Period) lists, for a chosen month, every step the books need before the month is locked:

| Area | Step | Done when |
|---|---|---|
| Banks | Reconcile each bank account | statement imported to within 7 days of month end, every statement line matched, books and statement agree; entries from earlier months not yet through the bank are mentioned |
| Assets | Post depreciation | a posted depreciation run reaches the month end (shows the amount due otherwise) |
| Journals | Post recurring journals | none due by month end |
| Accruals | Accrue an expense | proposed for any expense ledger (not system ledgers) booked in each of the 3 previous months and not in this one, at their average; "amounts vary" when they differ by more than 25% |
| GST | Match GSTR-2B (per GSTIN) | 2B uploaded and no mismatches or 2B-only bills (shown as Check, not To do) |
| GST | GSTR-3B set-off | set-off journal posted (Not needed with no GST invoices) |
| Payroll | Post payroll | the month's run posted (only with staff employed in the month) |
| Books | Held entries, suspense | none held in the month; suspense nil at month end |
| Close | Lock entries | lock date at or after month end |

**Run the Routine** does the safe steps on its own, in order: bank auto-match (BR01's rules), recurring journals due by month end, depreciation to month end. Each result (voucher numbers, matched count, errors) is kept in the month's log.

**Accruals wait for a person**: Accrue (amount can be changed) posts a journal on the month end (Dr expense, Cr Expenses Payable, a provisions ledger made on first use) and its reversal on the 1st of the next month, so the real bill booked later is not counted twice. The same accrual cannot be made twice.

**Close and Lock** moves the lock date to the month end (PC02's rules: only the owner can move it back) and marks the month closed. With steps still To do, a reason must be given; it is kept with the month.

**Close note (AI)**: a short note for the owner written from the checklist and the month's log: headline, what is done, what is open in order of importance with who should act, and risks. No figures beyond the checklist's.

#### Data
Migration 150: `month_close` (company, month, status open/closed, actions log jsonb, memo jsonb, note, closed by/at). Reading the checklist writes nothing.

#### API
`GET /api/close/:month`, `POST /api/close/:month/run`, `POST /api/close/:month/do` {key, amount?}, `POST /api/close/:month/close` {note?}, `POST /api/close/:month/memo`. The steps call the existing routes (bank reco and auto-match, depreciation, recurring journals, 2B match, vouchers, period lock) with the user's own rights.

#### Tests
tests/closemonth.test.ts (2): month ends; checklist (bank with 5 unmatched lines, depreciation, recurring, rent accrual 30,667 from 30,000/30,000/32,000, electricity not proposed), close refused without reason, routine matches 5 lines and posts depreciation and the recurring journal, accrual approved at 31,000 with reversal and not twice, close locks to 30-09-2026, routine refused after close, close note.

<a id="f-ai-22"></a>

### 18.3.22 AI-22 Loan-ready pack — In progress (75%)

_One-click bank-ready pack: statements, ratios, GST and bank summaries._ Phase 3.

**Where:** Reports › Financial › `LRP1` Loan-Ready Pack

**Still to prove:** tests.

#### What it does
Loan-Ready Pack (LRP1, Reports > Financial) puts together, as on a chosen date, what a bank asks for with a loan application or renewal. Print it (or save as PDF, A4 portrait) to send.

- **Company**: legal name, constitution, PAN, CIN, GSTINs, address; the lock date if the books are locked.
- **Balance sheet** (Schedule III heads) as on the date, with the last year-end alongside; **profit and loss** for the year to date with the same period last year; gross profit and profit before tax.
- **Key ratios** (from RA01): current, quick, debt-equity, interest coverage, gross and net margin, ROCE, debtor, creditor and inventory days, each with how it is worked out.
- **12 months of trade and GST**: revenue from operations and purchases from each month's profit and loss (so journal-booked sales count too), number of sales invoices, GST charged and GST credit from the tax ledgers (set-off journals left out), net GST, and whether the GSTR-3B set-off was posted.
- **Each bank account month by month**: opening, credits, debits, closing, entries, and returns (statement lines with RETURN, RTN, BOUNCED, DISHONOURED, INSUFFICIENT), with the 12-month totals, average and lowest month-end balance.
- **Receivables and payables ageing** (AR01/AP01 buckets), **largest 5 customers** with their share of 12 months' sales, and **existing borrowings** ledger by ledger (long- and short-term).
- **Before You Send** warnings (not printed): balance sheet not tying, held entries left out, banks without an imported statement, months with sales but no 3B set-off.
- **Covering note (AI)**: from the pack's own figures plus the purpose and amount typed in: summary, the letter, strengths, points the bank may raise with an explanation, and the documents to attach that the pack does not hold (filed returns, ITRs, audited accounts, KYC, security papers). It names weak points rather than hiding them and invents nothing.
- **Export**: the monthly trade, GST and bank figures as a spreadsheet.

#### API
`GET /api/loan-pack?to=`, `POST /api/loan-pack/note?to=` {purpose, amount}. Roles owner, accountant, CA reviewer, viewer. Built from the existing reports (balance sheet, P&L, ratios, outstanding, bank ledgers, company profile) through the user's own rights. No new tables.

#### Tests
tests/loanpack.test.ts (2): 12-month window and return words; a company with GST sales in May and June, a purchase, a term loan and a bank statement with one cheque return: monthly sales/purchases/GST, 3B set-off not posted warning, bank month figures and returns, receivables, customer shares 75/25, borrowings, P&L revenue, and the covering note's input.

<a id="f-ai-23"></a>

### 18.3.23 AI-23 Peer benchmarks — Built

_Compare margins, stock days, collection days with similar businesses (anonymised, with consent)._ Phase 3.

**Where:** Reports › Financial › `BM01` Peer Benchmarks

#### What it does
Peer Benchmarks (BM01, Reports > Financial) compares eight of the company's figures for the financial year to a date with similar businesses:
sales growth (against the same period last year), gross margin, net margin, overheads (other expenses ÷ revenue), collection days, payment days, stock days and current ratio. The figures come from P&L and Ratio Analysis (RA01).

**Consent.** Nothing is shared until the owner presses Share and Compare (only the owner can; others see the screen). The company then adds to an anonymous pool, shared by the businesses on the same Numera server: industry (trading, manufacturing, services, retail), turnover band (annualised revenue: up to ₹1 crore, 1–5, 5–25, 25–100, above 100 crore), year and the eight figures. No company id, name, GSTIN or amount is stored: the pool key is a one-way hash of the company, year and the server's secret, so the company's own row can be replaced or removed but not read back to it. A year with no sales, or under 28 days old, is not added. Stop Sharing removes the company's rows for every year. Both are audited.

**Comparison.** For each figure the screen shows the middle half of peers (25th to 75th percentile), the median and where the company stands: Better than most or Weaker than most (by whether higher or lower is good), In the middle half, or for payment days just Higher or Lower. Peers are taken from the narrowest group with at least 5 other businesses: same industry and band, then same industry, then all. With fewer than 5, nothing is shown, so no one business can be read off.

**Explain (AI).** A plain reading of the comparison and up to three things to try, each tied to a figure; it notes when the year is too young for days figures and never guesses peers that are not there.

#### Data
Migration 151: `benchmark_consent` (company, given by, at), `benchmark_pool` (key, industry, band, fy label, metrics jsonb).

#### API
`GET /api/benchmarks?to=` (refreshes the company's own pool row when consented), `POST /api/benchmarks/consent` {give}, `POST /api/benchmarks/explain?to=`.

#### Tests
tests/benchmarks.test.ts (2): bands, quartiles, standing words, key; nothing in the pool before consent, accountant cannot consent, owner consents, pool row has no id or amounts, gross margin 37.5% compared with 6 traders in the same band (Better than most), growth not shown without 5 peers, explanation input, withdrawal removes the row.

#### Changes from the test runs
- UX-32: the peer marks shown (25th percentile, median, 75th percentile) are rounded: whole percent, 5 days, 0.1× for the current ratio. With only 5 peers, exact quartiles came close to individual businesses' figures. The standing words still use the exact figures.
- UX-33: once a day the server refreshes the pool rows of every company that has consented, so peers see current figures even if nobody opens BM01. It runs as the owner who gave consent, only while they are still the owner, through a five-minute session that is removed after the run.
- UX-34: the daily refresh also removes pool rows whose company no longer consents or no longer exists (keys are kept only when they match a consenting company and one of its years).

<a id="f-ca"></a>

# 19 Open questions for the CA panel

Points each spec asks the CA panel to confirm. Answer them in the spec; they become rules or settings.

**[ACC-09 Interest on overdue amounts](#f-acc-09)**

- Should GST be charged on interest billed to customers (it is a supply of the same nature as the principal supply)? Today it is posted without GST.
- Is interest on bills partly paid late (already settled) needed, or only on what is still open?

**[ACC-10 Budgets](#f-acc-10)**

- Should budgets also cover cost centres and balance-sheet items (for example capital spending, loans)?
- Should an expense over budget warn at voucher entry, or only show here?

**[ACC-12 Recurring journals and deferred revenue/expense](#f-acc-12)**

- Should deferrals follow days in each month (for example 31 or 30 days) rather than equal monthly amounts?
- Should a recurring journal be able to vary its amount (for example from a formula or the last actual)?

**[ACC-17 Voucher templates (voucher classes)](#f-acc-17)**

- Is "percentage of the amount" enough, or do you also want formulas (e.g. PF at 12% of basic only)?
- Should templates be shared across companies of the same group?

**[ACC-19 Cost categories and job costing](#f-acc-19)**

- Should a closed job's work in progress be moved to cost of sales automatically when it is closed?
- Is "cost = expense + WIP booked" right for contract accounting (Ind AS 115 / AS 7 percentage-of-completion)? Revenue recognition by stage is not done yet.
- Should allocation be compulsory for some ledgers (Tally's "cost centres are applicable")? It is optional for now.

**[ACC-21 e-Payments from books](#f-acc-21)**

- A failed or returned payment stays in the books until the user cancels the voucher or sends it again; the app does not reverse it by itself. Is that the right default?
- Bank file layouts differ by bank; the generic layout fits most corporate net banking "bulk upload with mapping". Tell us the banks your clients use first.

**[SAL-02 Delivery challans](#f-sal-02)**

- Between challan and invoice, stock is reduced but no sale is booked (same as Tally). A "challans pending invoicing" list is on each challan screen; month-end cut-off should invoice or accrue these.

**[SAL-05 Recurring invoices](#f-sal-05)**

- Should invoices for past periods (catch-up) be dated on the schedule day or on the day they are actually raised? Rule 46 of the CGST Rules needs the date of issue; for services the invoice is due within 30 days of supply.
- Should a recurring invoice wait for approval (draft) instead of posting directly?

**[SAL-07 Schemes, discounts and free quantity](#f-sal-07)**

- Free goods change cost per unit sold; the stock ledger values them at cost going out like any sale. Should a scheme report show the cost of free goods given?

**[SAL-09 UPI QR and payment links](#f-sal-09)**

- Receipts by UPI still need to be entered (or matched from the bank statement import, BS01). Should a later version match UPI credits to invoices by the note automatically?

**[SAL-10 WhatsApp and email sharing](#f-sal-10)**

- Rule 46 does not require an emailed invoice to be signed; an e-invoice (IRN) is the legal copy where e-invoicing applies. Confirm whether clients want the signed PDF (SAL-14) attached by default.

**[SAL-11 Custom invoice templates](#f-sal-11)**

- Confirm the parts that may be hidden (bank details, HSN summary, amount in words) are acceptable for clients' invoices.

**[SAL-12 Salesman, beat and commission](#f-sal-12)**

- Should commission to agents show TDS (section 393, old 194H, 2% above ₹20,000 a year)? It is not deducted yet. Pay it through a payment voucher, where TDS can be applied.
- Is commission on collections before GST the right base, or do you want it on the amount received with GST?
- Should slabs or targets (e.g. 1% up to ₹5 lakh, 2% above) be added?

**[SAL-13 Customer portal](#f-sal-13)**

- The statement shows the year from 1 April; earlier years only as the opening balance.

**[SAL-14 Digital signature on invoices](#f-sal-14)**

- Rule 48(4)/e-invoice rules accept invoices authenticated by digital signature; please confirm the wording in the signature block suits clients.
- A self-signed or company document-signing certificate shows "issuer unknown" in readers until the issuing CA is trusted; Class 3 certificates from a licensed CA show as valid.

**[SAL-15 Collections dashboard](#f-sal-15)**

- DSO uses credit sales posted to customers in the last 90 days, GST included, against the receivable including GST. Is that the basis you use?

**[PUR-02 Goods receipt note (GRN)](#f-pur-02)**

- Goods received but not billed are in stock with no liability booked (same as Tally). A "GRNs pending bill" list shows them; at year end, book a provision for these or enter the bills.

**[PUR-04 Landed cost](#f-pur-04)**

- GST paid on freight (GTA under reverse charge or forward charge) stays as input tax credit, not stock cost. Is that the treatment you expect?
- Should unlinked entries be allowed at all, or should Numera insist on a linked expense voucher so the books and stock cannot drift apart?

**[PUR-05 Import bill of entry](#f-pur-05)**

- IGST credit on imports should be checked against GSTR-2B (IMPG section, from ICEGATE). The 2B match does not cover bills of entry yet.
- Should BCD and SWS go to a separate ledger per port or per item group?
- From when should imports from SEZ units (IMPGSEZ) be treated separately?

**[INV-04 Batch and expiry](#f-inv-04)**

- Expired stock is still valued at cost in closing stock. Should Numera suggest writing it down to net realisable value (AS 2 / Ind AS 2) at year end?

**[INV-05 Serial numbers](#f-inv-05)**

- Should a warranty claim (replacement unit, repair) be recorded here, or only in a later service module?
- IMEI: should mobile phone dealers be able to record two IMEIs per unit?

**[INV-06 Barcode](#f-inv-06)**

- Should the label show MRP (Legal Metrology rules for packaged goods) rather than our selling price? MRP is not yet a field on items.

**[INV-10 Physical stock audit](#f-inv-10)**

- Abnormal loss (theft, fire) may need to be shown separately from normal shrinkage and an insurance claim booked; today both just lower closing stock. Should Numera pass a journal to an "Abnormal loss" ledger at cost when the reason says so?

**[INV-11 Kits and composite items](#f-inv-11)**

- GST on a kit: one price for a set is a **mixed supply** (section 8(b), taxed at the highest rate among its parts) or a **composite supply** (taxed at the principal supply's rate). The rate is whatever is set on the kit item. Should Numera warn when the kit's rate is lower than its highest component rate?
- Should kits be assembled into stock in advance (pre-packed hampers)? This can be done with a Bill of Materials and a Production Order (MFG).

**[INV-12 Stock journal (conversion and consumption)](#f-inv-12)**

- Consumption for own use or samples lowers closing stock and so raises cost of goods sold. Should Numera also post a journal moving that cost to a named expense ledger (e.g. "Samples", "Repairs") so it does not sit inside purchases?
- Under GST, input tax credit on goods used for personal use, free samples or destroyed goods must be reversed (Section 17(5)(h) of the CGST Act). Should the journal offer that reversal?

**[INV-13 Rejections and tracking numbers](#f-inv-13)**

- Goods sent back on a rejection out move under a delivery challan (Rule 55 of the CGST Rules). Should Numera print the rejection out as a delivery challan with that heading, and should it raise an e-way bill above ₹50,000?
- Should a rejection out after the bill is entered be allowed, posting a debit note automatically, instead of asking for a purchase return?

**[INV-14 Inventory-only mode](#f-inv-14)**

- When a stock-only branch's goods are later billed by head office, should the branch's delivery challans be matched with head-office invoices (branch transfer under Section 25 if different GSTIN)?

**[INV-15 Stock ageing and movement analysis](#f-inv-15)**

- Should the class limits (0.5 and 2 turns) be settings per company or item group?
- Ageing by FIFO is used for every item, even weighted-average ones, because it reflects physical age. Is that acceptable for the inventory note in audit reports?

**[GST-01 GSTR-1 and GSTR-1A](#f-gst-01)**

- Items at 0% are all reported as nil rated. Should items carry a flag for exempt and non-GST supplies, so table 8 is split three ways?
- Exports go on the B2C tab of the HSN summary. Please confirm this is how you report them.
- Credit notes on nil-rated lines are not reported in table 8 (the table has no place for them). Is that your practice?

**[GST-02 GSTR-3B](#f-gst-02)**

- ITC is taken from the purchase bills entered. Rule 36(4) limits it to what appears in GSTR-2B; the 2B match (GST-04) will show bills not yet in 2B. Should 3B take only matched credit once that is built?
- When IGST credit is left after IGST, Numera uses it first for CGST or SGST where their own credit falls short, to keep cash payment lowest. Is that your preference?
- Customs IGST on imports (bill of entry) is not yet entered separately; import ITC comes only from bills from overseas suppliers.

**[GST-03 IMS actions](#f-gst-03)**

- Should Numera suggest Reject automatically for documents not in the books after a set number of days, or always leave it to the user?
- Credit notes from suppliers: should a rejected credit note be flagged (it means credit is kept that the supplier has reduced)?

**[GST-04 GSTR-2B reconciliation](#f-gst-04)**

- Matching tolerance is ₹1 on the total of taxable value and tax. Is that the tolerance you use, or should it be a company setting?
- Should a bill whose supplier has not reported it by the 2B of the following month be flagged for ITC reversal (Rule 37A, 30 September of the next year)?

**[GST-05 ITC tracking and blocked credit](#f-gst-05)**

- Blocked credit is set per item. Some 17(5) cases depend on use (a vehicle used for transport of goods is allowed). Should the purchase line allow overriding the item's setting?
- The Rule 37 amount is proportional to the unpaid share of the bill. Is that how you compute partial reversals?
- Credit on capital goods is taken in full on the bill. Should Numera track depreciation claimed on the tax portion (section 16(3))?

**[GST-06 Reverse charge](#f-gst-06)**

- Credit on reverse-charge tax is taken in the same month's 3B as the tax is paid. Please confirm this is how you file.
- A self-invoice is required when the supplier is unregistered (section 31(3)(f)) and a payment voucher on payment (31(3)(g)). Numera does not yet print these.
- Section 9(4) (purchases by promoters from unregistered suppliers) is not covered.

**[GST-07 Composition scheme](#f-gst-07)**

- Traders: is "turnover of taxable supplies" right to exclude exempt and nil-rated sales, as rule 7 now reads? Should non-taxable supplies such as sale of land be handled separately?
- Should a composition dealer's purchase tax go to a separate "GST on purchases (no credit)" ledger rather than into the purchase account?
- Supplies under 10(2A) beside goods: should a dealer be able to set the category per item rather than per company?

**[GST-08 GSTR-9 annual return data](#f-gst-08)**

- **Blocked credit.** Should it be shown in 6B and reversed in 7E (as now, matching GSTR-3B), or left out of 6B? Table 6 instructions allow either if consistent.
- **Table 9.** Should it show tax paid split by the head of credit used (IGST credit paying CGST and so on), as the return form does?
- **Tables 10 to 14.** Should these be worked out from the next year's April to November entries for this year? They cover amendments and credit taken in the next year.

**[GST-09 GSTIN validation and status check](#f-gst-09)**

- Should a wrong check character block the save for new parties (with an override for the owner), rather than only warn?
- Is a mismatch between the GSTIN's state and the party's address state ever acceptable (for example a branch billing address)? Today the GSTIN's state always wins.

**[GST-10 GST notice tracking](#f-gst-10)**

- Are the default reply periods right for your practice? In particular DRC-01A (the time is usually set in the intimation) and ADT-01.
- Should the appeal date count from the date the order is communicated rather than its date? Numera uses the date entered on the order step.
- Should payments made on the notice also post a DRC-03 voucher to the books automatically? Today the payment is entered in the books separately.

**[GST-11 QRMP and IFF support](#f-gst-11)**

- Fixed sum: the first quarter after moving from monthly returns should use 100% of the last month's cash tax. Today it always uses 35% of the previous quarter. Should Numera ask which applies?
- Self-assessment for month 2: should month 1's unused deposit or credit be carried into the month 2 figure?
- No interest is worked out when deposits are short (section 50, for the self-assessment method).

**[GST-12 Return JSON and Excel export](#f-gst-12)**

- Please try uploading a JSON file on the portal for a test month and tell us any section the portal rejects.
- Shipping bill number, date and port code for exports are not yet captured on the invoice; the exp section leaves them blank, to be filled in on the portal.

**[GST-13 GST data-quality check](#f-gst-13)**

- Which of these should block posting the GSTR-3B set-off rather than only be listed?
- Are there other checks you run by hand before filing that should be added (for example rate on the invoice different from the item's current rate, IGST on a sale within the state)?

**[GST-15 Bulk e-invoice](#f-gst-15)**

- Should a bulk run skip documents with warnings (for example a buyer GSTIN that fails the check character) rather than fail them?

**[GST-16 e-invoice cancellation](#f-gst-16)**

- Should Numera warn when the invoice is also reported in a filed GSTR-1 (the IRP auto-populates GSTR-1, so a cancelled IRN removes it)?

**[GST-17 e-way bill Part A and B](#f-gst-17)**

- Intra-state limits differ by state (for example some states use ₹1 lakh within the state). Should the limit be per state rather than one company setting?
- Should purchases from unregistered suppliers and sales returns (inward movement) get e-way bills too?

**[GST-18 Vehicle update and validity extension](#f-gst-18)**

- Should Numera warn a set number of hours before expiry (on the home page or by message)?

**[GST-19 30-day IRP reporting alert](#f-gst-19)**

- Should the setting turn on automatically from the turnover in the books (last year's aggregate turnover)?
- Should "soon" start earlier than 25 days, or be configurable?

**[GST-20 e-invoice practice mode](#f-gst-20)**

- Should Numera stop printing or sharing a B2B invoice for an e-invoicing GSTIN until its IRN is generated?
- Is it right to send freight and similar charges as separate service lines under the main goods' HSN, or should they be spread into the goods' value?

**[POS-01 Fast counter billing](#f-pos-01)**

- Walk-in sales are B2C; invoices under ₹200 still get a full tax invoice here. Should small cash sales use a consolidated daily invoice (Rule 46 proviso) instead?
- Cash short and excess goes to an indirect expense ledger. Should a cashier-wise recovery ledger be offered instead?

**[POS-02 Barcode scan billing](#f-pos-02)**

- See POS-01.

**[POS-03 Cash drawer and day-end closing](#f-pos-03)**

- See POS-01.

**[POS-04 Offline POS](#f-pos-04)**

- See POS-01.

**[CRM-01 Leads and follow-ups](#f-crm-01)**

- Should leads be private to the salesman who owns them?

**[PRJ-04 Project profitability](#f-prj-04)**

- Should unbilled time be shown as work in progress (Ind AS 2 / AS 7) at year end? Not yet.

**[TDS-01 TDS on bills and payments (Income Tax Act 2025)](#f-tds-01)**

- Rent limit is applied per bill (one bill a month). Is that enough, or should Numera add up all rent bills of a month?
- Should TDS also be worked out on journal and payment vouchers (expenses booked without a purchase bill, advances paid)?
- TDS on the value before GST: correct when GST is shown separately on the bill. Any case where it should be on the total?

**[TDS-02 TCS](#f-tds-02)**

- Confirm the 2% rate for liquor, tendu leaves and minerals for tax year 2026-27 (older law had 1% for liquor and minerals, 5% for tendu leaves).
- Motor vehicle: the ₹10 lakh test is on each vehicle. Is "one vehicle per invoice" an acceptable rule?

**[TDS-03 Form 140 and 131 data, FVU file](#f-tds-03)**

- Interest counted by calendar month from the date of deduction: correct for your practice?
- Should Numera work out the late fee for a statement filed after the due date (₹200 a day, up to the tax)?

**[TDS-04 Lower-deduction certificates](#f-tds-04)**

- Should the certificate amount count the TDS base or the bill amount (for bills where the yearly limit caught up earlier bills)? Numera counts the base.

**[TDS-05 Per-party threshold tracking](#f-tds-05)**

- Catch-up on the bill that crosses the yearly limit: is that how you want it, or should the earlier amount be deducted on a separate entry?
- Bills entered before a nature was set on the party are not counted for that party's limit (except purchase of goods). Should they be?

**[TDS-06 PAN checks and higher rate without PAN](#f-tds-06)**

- Inoperative PAN (not linked with Aadhaar) also attracts the higher rate. Numera cannot check this without a paid service; should there be a tick on the ledger for it?

**[MFG-01 Bill of materials](#f-mfg-01)**

- Is valuing by-products and scrap at a set rate (and reducing the main product's cost by it) the treatment you expect? Some businesses value scrap at nil until it is sold.
- Should abnormal wastage (above the recipe's normal %) be shown separately as a loss rather than staying in the product's cost?

**[MFG-02 Production entry and orders](#f-mfg-02)**

- Work in progress: materials issued for an order not yet finished are not shown separately; they leave stock only when the production entry is saved. Do you need a WIP figure on the balance sheet for month-end?
- Should Numera post a journal for the extra cost absorbed into stock (to a "Cost of production transferred" ledger) so the P&L shows it, rather than relying only on closing stock?

**[MFG-03 Work in progress](#f-mfg-03)**

- Schedule III asks for inventories to be shown as raw materials, work-in-progress, finished goods and stock-in-trade. Here WIP is materials issued at their stock cost; labour and overheads are added only when the goods are made. Is that enough for the balance sheet note, or should conversion cost already spent be held in WIP too?
- Over-issued material is all used on completion (treated as normal loss in the finished cost). Should excess usage instead be shown as abnormal loss?

**[MFG-04 Job work in and out (ITC-04)](#f-mfg-04)**

- Taxable value on the challan is taken as stock cost (weighted average / FIFO per item). Is that acceptable under Rule 55, or should it be the transaction value of similar goods?
- Tax rates are not yet shown in Table 4 (the item's GST rate would be used). Needed for filing?
- Waste is valued at cost and goes into the cost of the goods made. Should saleable scrap at the job worker be handled as a by-product?

**[MFG-05 Scrap and by-products](#f-mfg-05)**

- Should the set rate follow the latest sale price of the scrap automatically?
- TCS on sale of scrap (Income-tax Act 2025, Form 143 code 1073, 1%) applies through the customer's TCS nature (TDS-01).

**[MFG-07 Quality checks](#f-mfg-07)**

- Rejected goods remain in stock at cost until returned or written off. Should a provision for loss be suggested when rejected stock is not returned within a set time?
- Input tax credit on goods rejected and returned is reversed by the debit note (Section 34). Nothing is reversed at inspection. Is that the right point?

**[MFG-08 Product costing](#f-mfg-08)**

- Overheads are added per entry by hand. Should Numera offer absorption rates (e.g. ₹ per machine hour) by product?
- Cost records under the Companies (Cost Records and Audit) Rules, 2014 need a set format (CRA-1). It is not produced yet.

**[HR-01 Employees, attendance and leave](#f-hr-01)**

- Loss of pay counts a "not marked" working day as paid; should unmarked days count as absent at payroll time?
- Leave accrual is monthly pro-rata of the yearly days; some firms credit the full year on 1 April. Should this be a setting?
- Sandwich rule (weekly off between two leave days counted as leave) is not applied. Needed?

**[HR-02 Salary structures and payslips](#f-hr-02)**

- Proration uses calendar days of the month (26-day or 30-day basis is used by some firms). Should this be a setting?
- Overtime base takes all fixed earnings; the Factories Act "ordinary rate of wages" is basic + allowances excluding bonus and overtime. Confirm.
- Rounding: each head to the nearest rupee.

**[HR-03 PF, ESI, professional tax, LWF](#f-hr-03)**

- PT due dates and periodicity differ by state (Maharashtra monthly/annual by liability, Karnataka by 20th); confirm the defaults.
- LWF amounts and months in the default setting need checking for each state the client uses.
- EPS for members who joined after 1 Sep 2014 with wages above the ceiling is not separated (they are not EPS members); mark such employees by switching PF to full wages? Needs a per-employee "EPS member" flag.
- Interest (7Q/14B) and ESI interest on late payment are not worked out.

**[HR-04 Salary TDS and Form 130](#f-hr-04)**

- Surcharge marginal relief is not applied yet.
- Perquisites, employer NPS (80CCD(2)), leave encashment and gratuity exemptions are not in the computation yet (HR-05 adds loans and NPS).
- Section numbers under the 2025 Act are not printed on the forms; confirm the exact form layouts once the CBDT utilities are final.

**[HR-05 Gratuity, NPS, loans and advances](#f-hr-05)**

- Perquisite value of interest-free or concessional loans above Rs 2 lakh is not added to taxable salary yet; the screen reminds.
- The 5-year rule's 240-day / 4 years 240 days interpretation is applied as "more than 4 years 6 months"; confirm.
- Gratuity provision is the arithmetic liability, not an actuarial valuation (Ind AS 19 / AS 15 need an actuary).
- Employer NPS above the 80CCD(2) limit and the Rs 7.5 lakh aggregate limit (PF + NPS + superannuation) are not yet taxed as perquisites.

**[HR-06 Expense claims](#f-hr-06)**

- GST on employee bills is not taken as input credit (bills are usually not in the company's GSTIN); confirm.
- Per-diem / mileage rates and category limits by grade are not set yet.

**[HR-07 Biometric attendance import](#f-hr-07)**

- Overtime rate is set on the OT pay head (Factories Act s.59: twice the ordinary rate); confirm the half-hour rounding.
- Late coming is shown but not deducted; a late-coming rule (e.g. 3 lates = half day) is not set.

**[HR-08 Shifts and roster](#f-hr-08)**

- Weekly rest (Factories Act s.52 / Shops and Establishments Acts): the roster does not yet warn when someone has no day off in 7 days.

**[HR-09 Full and final settlement](#f-hr-09)**

- Leave encashment on leaving is taxable salary; the s.10(10AA) exemption (Rs 25 lakh) and gratuity exemption s.10(10) are not yet worked into TDS for the final month.
- Notice pay recovered is booked as other income; GST on notice pay recovery (if any view applies) is not charged.
- Payment within 2 working days (Code on Wages s.17(2)) is not tracked as an alert yet.

**[DSK-01 Visitor register and gate kiosk](#f-dsk-01)**

- Not an accounting feature. Goods-in entries carry the supplier's bill or challan number so the goods receipt can be checked against the gate.

**[FA-01 Asset register](#f-fa-01)**

- Component accounting (Schedule II note 4) is done by entering each significant part as its own asset.
- GST on a sold asset (section 18(6): tax on the higher of transaction value and ITC reversal) is not worked out here: raise a sales invoice and receive the money against the customer.
- Revaluation and impairment (Ind AS 16/36, AS 10/28) are not built.

**[FA-02 Depreciation (Companies Act and Income Tax)](#f-fa-02)**

- Additional depreciation (20% on new plant and machinery for manufacturers) and the 50% restriction on it are not built.
- Assets used for less than the whole year are not split by business use; the tax report assumes 100% business use.
- Tax depreciation is a report only; it does not post entries.

**[PLT-03 Approval workflows](#f-plt-03)**

- A held payment keeps its voucher number while outside the books: number series may show a gap in the cash/bank book until approval. Acceptable?
- Should a purchase bill's input tax credit be claimed in the month of the bill even if approval comes later (the bill date does not change)?

**[PLT-04 Compliance calendar](#f-plt-04)**

- Due dates are the ones in the law. Extensions announced by CBIC or CBDT are not picked up. Should there be a place to enter an extended date?
- Which other filings should appear? For example: ROC (AOC-4, MGT-7), PF and ESI, professional tax, MSME-1, and LLP Form 8 and 11.

**[PLT-05 Dashboards](#f-plt-05)**

- Should "Sales" on the dashboard include other operating revenue (scrap sales, service charges), or only sales of goods and services?
- Is "last month to the same day" the right comparison, or would last year's same month be more useful?

**[PLT-06 Custom fields](#f-plt-06)**

- Should any field be mandatory by law for some businesses (for example vehicle number on a delivery challan for goods moving without an e-way bill)? Those are better as built-in fields.

**[PLT-09 Tally and Excel import](#f-plt-09)**

- When a ledger already exists with a different opening balance, should the import offer to replace it, or keep it as it is (current rule)?
- Should vouchers (day book) from Tally also be imported for the current year, or only masters and opening balances?

**[PLT-12 Backup and restore](#f-plt-12)**

- Should an auditor's copy be restorable as read-only (no new entries allowed in the copy)?
- Is 7 daily backups the right default, or should weekly and month-end backups also be kept?

**[PLT-15 Global search](#f-plt-15)**

- Should search also find vouchers by party name and by narration?

**[PLT-16 Saved report views and filters](#f-plt-16)**

- Which standard views should every new company get (for example "Last quarter" on GST reports, "This FY" on the Trial Balance)?
- Should a shared view be lockable so others cannot change its period when they open it?

**[PLT-17 Notifications and alerts](#f-plt-17)**

- Which alerts matter most to your clients, and should any be sent by email or WhatsApp each morning?
- Should the MSME 45-day alert also show the interest worked out under section 16 (three times the RBI bank rate)?

**[PLT-18 Export to Excel, PDF, JSON and XML](#f-plt-18)**

- Should Tally voucher export carry item lines (inventory entries) as well, or are accounting entries enough for the CA's work?
- Which reports most need a formatted PDF (letterhead, signatures) rather than the print view?

**[PLT-20 Split company data by year](#f-plt-20)**

- Carried bills show the start date as their bill date (the due date is kept), so ageing by bill date restarts; ageing by due date is unchanged.
- Foreign currency ledgers open in rupees only.
- Should the old company be locked as read-only after a split? It is already locked up to the closed year; entries after the split date stay in it too.

**[EDN-03 Desktop with local data](#f-edn-03)**

- No password reset by email on the desktop: the owner can reset other users; if the owner forgets theirs, the books need a support step. Acceptable?

**[EDN-04 LAN multi-user on office server](#f-edn-04)**

- Connections on the office network are not encrypted (http). Is that acceptable for a closed office LAN, or should HTTPS with a local certificate be the default?

**[EDN-05 Optional cloud sync for desktop](#f-edn-05)**

- Is a full copy every 6 hours (when changed) often enough for a shop that works offline?

**[AI-01 Purchase bill scanning](#f-ai-01)**

- Should a bill whose total differs by under ₹1 (rounding) be accepted silently, as now?
- Should ITC be held automatically when the bill names another GSTIN, rather than only warned?

**[AI-02 Trusted-supplier auto-approval](#f-ai-02)**

- Is 5 clean bills a sensible default before trusting a supplier?

**[AI-05 Bank transaction suggestions](#f-ai-05)**

- Should GST challans go to the electronic cash ledger, or straight to output tax payable?
- Should bank interest on a savings or FD account be split for TDS deducted by the bank (Form 26AS)?
- Which other narrations are common in client statements?

**[AI-06 Late-payer insights](#f-ai-06)**

- Delay is measured from the due date (bill date + credit days, or the due date given on the bill).
- Part payments count at the date each part was received.

**[AI-07 Anomaly flags and cash forecast](#f-ai-07)**

- Cash limits under the new Income-tax Act 2025: please confirm the section references for the ₹10,000 and ₹2 lakh limits as they will appear in the help text.

**[AI-08 Supplier compliance score](#f-ai-08)**

- Are the weights sensible? Should filing delays count more than differences?
- Should Numera hold back the GST part of a payment automatically when asked (a setting), or only warn?

**[AI-09 Pre-filing auditor](#f-ai-09)**

- Which points should block filing (Must Fix) and which only need review?
- For invoices already issued at the old rate, is a credit or debit note the right advice, or re-issue?

**[AI-10 HSN and GST rate finder](#f-ai-10)**

- Please check the rate list (lib/hsn.ts) against the notifications, especially foods, medicines and SAC codes.
- Which more goods and services should be in the list for the first customers (traders and distributors)?

**[AI-11 Blocked-credit checker](#f-ai-11)**

- Are the words used to spot each case (lib/blocked.ts) right for small traders and contractors? What is missing?
- Should the check also look at the proviso cases (for example credit allowed where the same category of supply is made onward) more closely?

**[AI-12 Compliance radar](#f-ai-12)**

- Is 80% the right point to start warning? Should it be a setting?
- Turnover from the books is a proxy for aggregate turnover (it leaves out other GSTINs on the same PAN unless entered). Is the setting enough?
- Which other limits matter most to small firms (GST registration limit for new clients, ₹2 lakh cash receipt limit, presumptive tax limits)?

**[AI-13 Margin guard](#f-ai-13)**

- Should margin be on the selling price (as now) or as mark-up on cost?
- Should cash discounts given later (credit notes) be brought into the check?

**[AI-15 Paper-book digitiser](#f-ai-15)**

- Purchase entries from a kachcha bill get a reference PB-date-n when no bill number is written: acceptable?

**[AI-16 Collection coach](#f-ai-16)**

- The messages are fixed templates checked by us, not machine-written; please have a native speaker check each language.

**[AI-17 Festival-aware reorder](#f-ai-17)**

- Not a tax feature; for owners and store managers. Please check the default festival list suits the regions of the first clients.

**[AI-18 Fraud and error guard](#f-ai-18)**

- Thresholds (10 days, 2%, ₹25,000, 30 days, 5 cancellations) are first guesses; tell us better ones.

**[TRY-01 Loans and credit limits](#f-try-01)**

- Ind AS 109 / AS: processing fees are not spread over the loan (effective interest rate); confirm whether needed for this size.
- Current maturities of long-term debt (Schedule III: shown under short-term borrowings) are not yet split out on the balance sheet.
- Floating-rate changes: the schedule uses the present rate for all months.

**[TRY-02 Drawing power and stock statement](#f-try-02)**

- Creditors are all trade payables, not only those for stock-in-trade; banks may want only goods creditors.
- Stock is at cost; banks may ask for lower of cost or market and to leave out obsolete or slow stock (use Stock Ageing SA02).
- Debtors over the age limit are left out in full; related-party debtors are not yet left out.

**[TRY-03 Letters of credit and bank guarantees](#f-try-03)**

- Open LCs and guarantees are contingent liabilities (Schedule III note); the note to accounts is not yet drawn from here.
- Commission for a guarantee running past the year end is expensed at once, not spread over the period.

**[TRY-04 Deposits and investments](#f-try-04)**

- Current vs non-current investments and fair value (Ind AS 109 / AS 13) are not classified yet.
- Capital gains on mutual funds and shares (short / long term, grandfathering) are not worked out for income tax.

**[EXM-01 Export documents and LUT](#f-exm-01)**

- Shipping bill data is typed in; there is no ICEGATE download yet.
- Export invoices in rupees with no currency show FOB in INR.

**[EXM-02 Export incentives](#f-exm-02)**

- Incentive is recognised when the LEO is given (reasonable certainty); confirm timing for your policy.
- RoDTEP scrips sold to others (at a discount) are not handled yet: book the sale and loss by journal.

**[EXM-03 Foreign payment tracking](#f-exm-03)**

- Exchange difference on realisation is booked through the normal receipt entry, not here.
- Write-off of unrealised proceeds needs the AD bank's approval: only the status is kept.

**[EXM-04 Advance Authorisation and EPCG](#f-exm-04)**

- EPCG average export obligation (over and above past average) is not tracked.
- Duty plus interest payable on a shortfall is not worked out.

**[SRC-02 Quote comparison](#f-src-02)**

- GST is not compared (rates are before GST, credit assumed available). Freight is not added to the order lines.

**[PM-01 Machine register](#f-pm-01)**

- Maintenance cost is not added to the asset: repairs are revenue expenses; a major overhaul to be capitalised is entered in Fixed Assets.

**[PM-03 Breakdowns, spares and downtime](#f-pm-03)**

- Labour and outside repair costs are recorded on the job for analysis; the bills themselves are entered in Purchases or Payments as usual (no double booking).
- Spares consumption is valued at the stock valuation rate on the date.

**[CST-01 Standard costing and variances](#f-cst-01)**

- By-products and scrap credited at a set rate are not netted in the variance.
- Overhead absorption is one rate per unit; no split into fixed and variable overhead (volume variance).

**[CST-02 Plant and product profitability](#f-cst-02)**

- Spreading by revenue is the only basis for now; activity-based bases (machine hours, kg, orders) are not available.
- Stock and purchase accounts are not used here: cost of goods is from stock values, so it can differ from the P&L if purchases and stock are booked differently.

**[PLT-31 Move from Tally or Busy in one step](#f-plt-31)**

- Should vouchers keep their Tally numbers as Numera's numbers (needs a separate series per year), instead of Numera's own numbering with the Tally number as reference?
- Opening bill-wise details (pending bills at the start date) are not yet carried; is On Account acceptable for the first year?

**[PLT-32 Approval limits and phone approvals](#f-plt-32)**

- Should a stand-in be prevented from approving entries above a cap of their own?

**[PUR-21 MSME 45-day tracker with alerts and 43B(h) disallowance](#f-pur-21)**

- Default tax rate 25.17% (domestic company, section 115BAA) for the "tax it costs" figure: should it read the company's own regime?

**[HR-31 Travel and expense: trips, advances, allowances, claims into payroll](#f-hr-31)**

- Daily allowance paid at a fixed rate without bills: treated as reimbursement for business travel (not salary). Confirm when it should instead be shown as taxable allowance (e.g. above the actual spend).
- Advance recovery through salary uses a deduction line, not a loan EMI; confirm this is fine for Form 16 / payslip presentation.

**[SAL-31 Field and van sales: beats, outlet calls, van stock, collections on mobile](#f-sal-31)**

- Cheques collected are kept in the salesman's cash account until handed over (not "cheques in hand"): acceptable, or a separate account?

**[PLT-33 Audit trail report for auditors (Companies Act rule 3(1), 11(g))](#f-plt-33)**

- Default "late" threshold 7 days: what do auditors usually look for (e.g. entries after the month's GST return)?
- Is the statement wording fine to place on file for rule 11(g)?

**[FLW-01 Next document in one click](#f-flw-01)**

- Nothing is posted until the next document is saved, so the usual checks (credit limit, stock, approval) still apply.

**[FLW-02 Copy as new](#f-flw-02)**

- A copy is a fresh document: GST, stock and credit checks run again when it is saved.

**[FLW-04 Bill to / Ship to (delivery addresses)](#f-flw-04)**

- Place of supply is not changed automatically when the delivery address is in another state (bill-to-ship-to under section 10(1)(b)): the user chooses it. Should Numera suggest it?

**[FLW-05 Receive payment / pay bill from the invoice](#f-flw-05)**

- Part payments: the amount filled in is the full pending amount; the user changes it before saving.

**[FLW-06 Settle oldest bills first](#f-flw-06)**

- Oldest is by bill date, not due date. Should disputed bills be skipped?

**[FLW-07 Place of supply from the delivery address](#f-flw-07)**

- Goods only. For services (s.12) the recipient's registered location usually decides; the note does not look at whether the lines are services.
- Delivery to the buyer's own registration in another state (same PAN, different GSTIN) is a distinct person under GST: the note suggests the delivery state, but often the invoice should be raised on that GSTIN instead. Please confirm the wording.

**[FLW-08 Statement of account by print, PDF, email or WhatsApp](#f-flw-08)**

- Should the statement also carry the closing balance confirmation format used at year end (balance confirmation for audit)?

