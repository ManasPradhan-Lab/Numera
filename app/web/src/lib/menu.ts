// Top menu, side panel and screen codes. A code with `screen` opens that screen; others say "not built yet".
export type Item = { code: string; title: string; screen?: string; tab?: string; group?: string };
export type Group = { name: string; items: Item[] };
export type Module = { name: string; groups: Group[] };
const i = (code: string, title: string, screen?: string, tab?: string): Item => ({ code, title, screen, tab });
export const MODULES: Module[] = [
  { name: 'Home', groups: [] },
  { name: 'Accounting', groups: [
    { name: 'Vouchers', items: [i('JV01', 'Journal Voucher', 'voucher', 'JV01'), i('PV01', 'Payment Voucher', 'voucher', 'PV01'), i('RV01', 'Receipt Voucher', 'voucher', 'RV01'), i('CV01', 'Contra Voucher', 'voucher', 'CV01'), i('VP01', 'Voucher Print', 'voucherprint'), i('DN01', 'Debit Note', 'voucher', 'DN01'), i('CN01', 'Credit Note', 'voucher', 'CN01'), i('SA01', 'Sales Voucher', 'voucher', 'SA01'), i('PA01', 'Purchase Voucher', 'voucher', 'PA01'), i('RJ01', 'Reversing Journal', 'voucher', 'RJ01')] },
    { name: 'From Paper', items: [i('AIP1', 'Read Paper Books', 'aitools', 'AIP1')] },
    { name: 'Masters', items: [i('LD01', 'Ledgers', 'ledgers'), i('GR01', 'Account Groups', 'groups'), i('CC01', 'Cost Centres', 'costcentres'), i('FX01', 'Currencies and Rates', 'currencies')] },
    { name: 'Planning', items: [i('BU01', 'Budgets', 'budgets'), i('RE01', 'Recurring and Deferred Entries', 'recurjournals'), i('JB01', 'Job Costing', 'jobcosting')] },
    { name: 'Fixed Assets', items: [i('FA01', 'Asset Register', 'assets', 'FA01'), i('FAC1', 'Asset Classes', 'assets', 'FAC1'), i('DEP1', 'Depreciation Run', 'assets', 'DEP1'), i('FAS1', 'Fixed Asset Schedule', 'assets', 'FAS1'), i('ITB1', 'Income-tax Depreciation', 'assets', 'ITB1')] },
    { name: 'Period', items: [i('MC01', 'Close the Month', 'closemonth'), i('PC01', 'Year-End Close', 'yearend'), i('SPL1', 'Split Company by Year', 'splitcompany'), i('PC02', 'Lock Period', 'lockperiod')] },
    { name: 'Banking', items: [i('BR01', 'Bank Reconciliation', 'bankreco'), i('BS01', 'Import Statement', 'bankimport'), i('CH01', 'Cheque Register', 'cheques'), i('PD01', 'Post-dated Cheques', 'postdated'), i('CQ01', 'Cheque Printing', 'chequeprint'), i('EP01', 'e-Payments', 'epay', 'EP01'), i('EPB1', 'Payment Batches', 'epay', 'EPB1')] },
    { name: 'Bank Feeds and UPI', items: [i('BFD1', 'Bank Feeds Dashboard', 'bankfeeds', 'BFD1'), i('BFC1', 'Bank Connections', 'bankfeeds', 'BFC1'), i('BFS1', 'Feed Imports', 'bankfeeds', 'BFS1'), i('BFL1', 'Feed Lines', 'bankfeeds', 'BFL1'), i('BFR1', 'Bank Rules', 'bankfeeds', 'BFR1'), i('BFU1', 'UPI Collections', 'bankfeeds', 'BFU1'), i('BFV1', 'UPI IDs and QR', 'bankfeeds', 'BFV1'), i('BFG1', 'Gateway Settlements', 'bankfeeds', 'BFG1'), i('BFA1', 'Account Aggregator Consents', 'bankfeeds', 'BFA1')] },
    { name: 'GST Returns', items: [i('G101', 'GSTR-1', 'gstr1'), i('G3B1', 'GSTR-3B', 'gstr3b'), i('G2B1', 'GSTR-2B Match', 'gstr2b'), i('IM01', 'IMS Actions', 'ims'), i('ITC1', 'ITC Register', 'itcregister'), i('G901', 'GSTR-9 Annual', 'gstr9'), i('IT04', 'ITC-04 Job Work', 'jobwork', 'IT04'), i('QR01', 'QRMP (Quarterly)', 'qrmp'), i('CMP1', 'CMP-08 (Composition)', 'cmp08'), i('GQ01', 'GST Checks', 'gstchecks'), i('PF01', 'Pre-filing Audit', 'prefiling')] },
    { name: 'GST Documents', items: [i('EI01', 'e-Invoice', 'einvoice'), i('EW01', 'e-Way Bill', 'ewaybill')] },
    { name: 'Tax Compliance', items: [i('MSM1', 'MSME Payments', 'msme', 'MSM1'), i('MSM2', 'MSME Tax Disallowance', 'msme', 'MSM2'), i('MSM3', 'MSME Form I', 'msme', 'MSM3'), i('CAL1', 'Compliance Calendar', 'compliance'), i('RD01', 'Compliance Radar', 'radar'), i('NT01', 'GST Notices', 'notices'), i('NTA1', 'Notice Assistant', 'noticeai')] },
    { name: 'TDS and TCS', items: [i('TD01', 'TDS and TCS', 'tds')] }] },
  { name: 'Compliance', groups: [
    { name: 'Licences and Renewals', items: [i('LID1', 'Licence Dashboard', 'licences', 'LID1'), i('LIR1', 'Licence Register', 'licences', 'LIR1'), i('LRN1', 'Renewals', 'licences', 'LRN1'), i('LIO1', 'Conditions and Returns', 'licences', 'LIO1'), i('LIS1', 'Inspections and Notices', 'licences', 'LIS1'), i('LIF1', 'Licence Fees', 'licences', 'LIF1'), i('LIT1', 'Licence Settings', 'licences', 'LIT1')] },
    { name: 'Labour Laws', items: [i('LBD1', 'Labour Dashboard', 'labour', 'LBD1'), i('LBK1', 'Labour Code Checks', 'labour', 'LBK1'), i('LBE1', 'Establishments and Settings', 'labour', 'LBE1'), i('LBP1', 'Employee Labour Details', 'labour', 'LBP1'), i('LBW1', 'Minimum Wages', 'labour', 'LBW1'), i('LBC1', 'Contract Labour', 'labour', 'LBC1')] },
    { name: 'Labour Registers', items: [i('LBR1', 'Registers', 'labour', 'LBR1'), i('LBF1', 'Labour Returns and Dues', 'labour', 'LBF1'), i('LBB1', 'Bonus', 'labour', 'LBB1'), i('LBG1', 'Gratuity', 'labour', 'LBG1'), i('LBM1', 'Maternity Benefit', 'labour', 'LBM1'), i('LBA1', 'Accidents and Inspections', 'labour', 'LBA1')] }] },
  { name: 'Finance', groups: [
    { name: 'Treasury', items: [i('TL01', 'Loans and Limits', 'treasury', 'TL01'), i('DP01', 'Drawing Power', 'treasury', 'DP01'), i('LG01', 'LCs and Guarantees', 'treasury', 'LG01'), i('FD01', 'FDs and Investments', 'treasury', 'FD01')] },
    { name: 'Loans and Subsidies', items: [i('LSD1', 'Loans and Subsidies Dashboard', 'loansubsidy', 'LSD1'), i('LSC1', 'Subsidy and Incentive Claims', 'loansubsidy', 'LSC1'), i('LSK1', 'Subsidy Conditions', 'loansubsidy', 'LSK1'), i('LSG1', 'Credit Guarantees', 'loansubsidy', 'LSG1'), i('LSA1', 'Loan Applications', 'loansubsidy', 'LSA1')] },
    { name: 'TReDS', items: [i('TRD1', 'TReDS Dashboard', 'treds', 'TRD1'), i('TRP1', 'TReDS Platforms and Parties', 'treds', 'TRP1'), i('TRS1', 'Invoices on TReDS', 'treds', 'TRS1'), i('TRB1', 'Supplier Units to Pay', 'treds', 'TRB1')] },
    { name: 'Costing and MIS', items: [i('STC1', 'Standard Costing', 'costing', 'STC1'), i('PPF1', 'Plant and Product Profit', 'costing', 'PPF1'), i('MIS1', 'Board MIS Pack', 'costing', 'MIS1')] },
    { name: 'Capex', items: [i('CPX1', 'Capex Projects', 'capex')] },
    { name: 'Internal Audit', items: [i('RCM1', 'Risks and Controls', 'internalaudit', 'RCM1'), i('CRO1', 'CARO 2020 Checklist', 'internalaudit', 'CRO1'), i('SOD1', 'Duties Check', 'internalaudit', 'SOD1'), i('AUQ1', 'Audit Queries', 'internalaudit', 'AUQ1')] },
    { name: 'Secretarial', items: [i('MTG1', 'Meetings and Minutes', 'secretarial', 'MTG1'), i('REG1', 'Statutory Registers', 'secretarial', 'REG1'), i('MCA1', 'MCA Filings', 'secretarial', 'MCA1')] },
    { name: 'Documents', items: [i('DOC1', 'Document Vault', 'documents', 'DOC1'), i('DOC2', 'Document Approvals', 'documents', 'DOC2')] }] },
  { name: 'Sales', groups: [
    { name: 'Documents', items: [i('QT01', 'Quotation', 'quotation'), i('SO01', 'Sales Order', 'salesorder'), i('DC01', 'Delivery Challan', 'challan'), i('SI01', 'Sales Invoice', 'salesinvoice'), i('AIV1', 'Invoice by Typing or Voice', 'aitools', 'AIV1'), i('RI01', 'Recurring Invoices', 'recurring'), i('SR01', 'Sales Return', 'salesreturn'), i('RIN1', 'Rejection In', 'rejectionin'), i('IP01', 'Invoice Print', 'invoiceprint'), i('OV01', 'Order / Challan View', 'docview')] },
    { name: 'Masters', items: [i('CU01', 'Customers', 'ledgers', 'CU01'), i('PT01', 'Invoice Templates', 'printtemplates'), i('PRT1', 'Customer Links', 'portaladmin', 'PRT1'), i('PRT2', 'Payments Reported', 'portaladmin', 'PRT2'), i('SM01', 'Salesmen and Beats', 'salesmen'), i('PL02', 'Price Lists', 'pricelists'), i('SC01', 'Schemes', 'schemes')] },
    { name: 'Customer Portal', items: [i('CPI1', 'Portal Inbox', 'cportal', 'CPI1'), i('CPU1', 'Portal Sign-ins', 'cportal', 'CPU1'), i('CPO1', 'Online Payments', 'cportal', 'CPO1'), i('CPQ1', 'Quote Answers and Reorders', 'cportal', 'CPQ1'), i('CPD1', 'Disputes', 'cportal', 'CPD1'), i('CPF1', 'Form 16A from Customers', 'cportal', 'CPF1'), i('CPB1', 'Balance Confirmations', 'cportal', 'CPB1'), i('CPW1', 'Shared Documents', 'cportal', 'CPW1'), i('CPL1', 'Portal Activity', 'cportal', 'CPL1'), i('CPG1', 'Portal Settings', 'cportal', 'CPG1')] },
    { name: 'POS', items: [i('POS1', 'Counter Billing', 'pos', 'POS1'), i('POS2', 'Shifts and Day-end', 'pos', 'POS2')] },
    { name: 'CRM', items: [i('LE01', 'Leads', 'leads'), i('PP01', 'Sales Pipeline', 'pipeline'), i('ACC1', 'Customer 360', 'crmmore', 'ACC1'), i('TSK1', 'Tasks and Calendar', 'crmmore', 'TSK1'), i('CPN1', 'Campaigns', 'crmmore', 'CPN1'), i('FC01', 'Forecast and Targets', 'crmmore', 'FC01')] },
    { name: 'Projects', items: [i('PJ01', 'Projects', 'projects'), i('TS01', 'Timesheets', 'timesheets')] },
    { name: 'Dealers', items: [i('DLR1', 'Dealers', 'dealers', 'DLR1'), i('DLO1', 'Dealer Orders', 'dealers', 'DLO1'), i('SEC1', 'Secondary Sales', 'dealers', 'SEC1'), i('SCL1', 'Scheme Claims', 'dealers', 'SCL1'), i('FV01', 'Field Visits', 'dealers', 'FV01'), i('DAP1', 'Dealer Applications', 'dealermore', 'DAP1'), i('TGT1', 'Territories and Targets', 'dealermore', 'TGT1'), i('DRT1', 'Dealer Returns', 'dealermore', 'DRT1'), i('DPN1', 'Dealer Payments', 'dealermore', 'DPN1')] },
    { name: 'Field Sales', items: [i('VAN1', 'Salesmen and Vans', 'vansales', 'VAN1'), i('VAN2', 'Van Load and Day-end', 'vansales', 'VAN2'), i('VAN3', 'Beat Calls', 'vansales', 'VAN3')] },
    { name: 'Subscriptions', items: [i('SUB1', 'Subscriptions', 'subs', 'SUB1'), i('SBR1', 'Billing Run', 'subs', 'SBR1'), i('SBI1', 'Subscription Invoices', 'subs', 'SBI1'), i('SUS1', 'Usage', 'subs', 'SUS1'), i('SRN1', 'Renewals', 'subs', 'SRN1'), i('SCL2', 'Collections and Dunning', 'subs', 'SCL2'), i('SMD1', 'Mandates', 'subs', 'SMD1'), i('SRV1', 'Revenue Recognition', 'subs', 'SRV1'), i('SSR1', 'Self-service Requests', 'subs', 'SSR1'), i('SSG1', 'Sign-up Pages', 'subs', 'SSG1'), i('SAN1', 'Subscription Analytics', 'subs', 'SAN1'), i('SPP1', 'Plans and Add-ons', 'subs', 'SPP1'), i('SCU1', 'Coupons', 'subs', 'SCU1')] },
    { name: 'Appointments', items: [i('ADB1', 'Appointments Today', 'apt', 'ADB1'), i('ACA1', 'Appointment Calendar', 'apt', 'ACA1'), i('ABK1', 'Bookings', 'apt', 'ABK1'), i('ATY1', 'Appointment Types', 'apt', 'ATY1'), i('AAV1', 'Staff Hours and Time Off', 'apt', 'AAV1'), i('ARS1', 'Rooms and Resources', 'apt', 'ARS1'), i('ARP1', 'Appointment Reports', 'apt', 'ARP1'), i('ASE1', 'Booking Page and Settings', 'apt', 'ASE1')] },
    { name: 'Service', items: [i('AMC1', 'AMC Contracts', 'service', 'AMC1'), i('WAR1', 'Warranty', 'service', 'WAR1'), i('TKT1', 'Service Tickets', 'service', 'TKT1'), i('CPA1', 'Complaints and CAPA', 'service', 'CPA1')] },
    { name: 'Exports', items: [i('SB01', 'Shipping Bills and LUT', 'exim', 'SB01'), i('ICN1', 'Export Incentives', 'exim', 'ICN1'), i('BRC1', 'Foreign Payments', 'exim', 'BRC1'), i('ADV1', 'Advance and EPCG Licences', 'exim', 'ADV1')] },
    { name: 'Checks', items: [i('MG01', 'Margin Guard', 'marginguard')] }] },
  { name: 'Tenders', groups: [
    { name: 'Overview', items: [i('GTD1', 'Tenders Dashboard', 'tenders', 'GTD1'), i('GTR1', 'Tender Reports', 'tenders', 'GTR1')] },
    { name: 'Bidding', items: [i('GTF1', 'Tender Finder', 'tenders', 'GTF1'), i('GTB1', 'Bids', 'tenders', 'GTB1'), i('GTK1', 'Results and Competitors', 'tenders', 'GTK1')] },
    { name: 'Bank Security', items: [i('GTE1', 'EMD and Bid Security', 'tenders', 'GTE1'), i('GTP1', 'Performance Security', 'tenders', 'GTP1')] },
    { name: 'Orders and Payments', items: [i('GTO1', 'GeM Orders and Contracts', 'tenders', 'GTO1'), i('GTC1', 'CRAC and Payments', 'tenders', 'GTC1')] },
    { name: 'Setup', items: [i('GTL1', 'Bid Document Library', 'tenders', 'GTL1'), i('GTS1', 'Tender Profile and Settings', 'tenders', 'GTS1')] }] },
  { name: 'Purchase', groups: [
    { name: 'Documents', items: [i('PO01', 'Purchase Order', 'purchaseorder'), i('GR02', 'Goods Receipt', 'goodsreceipt'), i('PI01', 'Purchase Bill', 'purchasebill'), i('PR01', 'Purchase Return', 'purchasereturn'), i('ROU1', 'Rejection Out', 'rejectionout'), i('LC01', 'Landed Cost', 'landedcost'), i('BE01', 'Bill of Entry', 'billofentry'), i('AIB1', 'Scan Purchase Bills', 'aitools', 'AIB1')] },
    { name: 'Sourcing', items: [i('RFQ1', 'Requests for Quotation', 'sourcing', 'RFQ1'), i('QCS1', 'Quote Comparison', 'sourcing', 'QCS1'), i('RCT1', 'Rate Contracts', 'sourcing', 'RCT1'), i('VCN1', 'Vendor Contracts', 'sourcing', 'VCN1')] },
    { name: 'Checks', items: [i('SS01', 'Supplier Scores', 'supplierscores')] }] },
  { name: 'Vendors', groups: [
    { name: 'Supplier Onboarding', items: [i('VON1', 'Supplier Applications', 'vms', 'VON1'), i('VRL1', 'Registration Links and Settings', 'vms', 'VRL1')] },
    { name: 'Compliance and Risk', items: [i('VCP1', 'Supplier Compliance', 'vms', 'VCP1'), i('VAL1', 'Approved Vendor List', 'vms', 'VAL1')] },
    { name: 'Invoices', items: [i('VIN2', 'Supplier Invoices', 'vms', 'VIN2'), i('VMT1', 'Three-Way Match', 'vms', 'VMT1'), i('VPH1', 'Payment Holds', 'vms', 'VPH1')] },
    { name: 'Tenders and Auctions', items: [i('VTN1', 'Tenders', 'vms', 'VTN1'), i('VEA1', 'Reverse Auctions', 'vms', 'VEA1')] },
    { name: 'Payables', items: [i('VPD1', 'Payables Dashboard', 'vms', 'VPD1'), i('VPR1', 'Payment Runs', 'vms', 'VPR1'), i('VED1', 'Early Payment', 'vms', 'VED1')] },
    { name: 'Performance', items: [i('VSS1', 'Supplier Scorecard', 'vms', 'VSS1'), i('VSC1', 'Corrective Actions', 'vms', 'VSC1'), i('VSN1', 'Announcements', 'vms', 'VSN1')] },
    { name: 'Vendor Master', items: [i('VE01', 'Vendors', 'vendors', 'VE01'), i('VUP1', 'Bills from Vendors', 'vendors', 'VUP1')] },
    { name: 'Vendor Portal', items: [i('VPL1', 'Portal Logins', 'vendorportal', 'VPL1'), i('VPO1', 'Order Acceptance', 'vendorportal', 'VPO1'), i('ASN1', 'Dispatch Notices', 'vendorportal', 'ASN1'), i('VQ01', 'Vendor Queries', 'vendorportal', 'VQ01'), i('VCR1', 'Change Requests', 'vendorportal', 'VCR1'), i('BCF1', 'Balance Confirmations', 'vendorportal', 'BCF1')] }] },
  { name: 'Helpdesk', groups: [
    { name: 'Tickets', items: [i('HDT1', 'Ticket Inbox', 'helpdesk', 'HDT1'), i('HDP1', 'Portal and Channels', 'helpdesk', 'HDP1')] },
    { name: 'Knowledge Base', items: [i('HKB1', 'Articles', 'helpdesk', 'HKB1')] },
    { name: 'Billing', items: [i('HPL1', 'Support Plans', 'helpdesk', 'HPL1'), i('HTB1', 'Time Billing', 'helpdesk', 'HTB1')] },
    { name: 'Timesheets', items: [i('TSG1', 'My Week', 'tsx', 'TSG1'), i('TSA1', 'Timesheet Approvals', 'tsx', 'TSA1'), i('TSU1', 'Utilisation', 'tsx', 'TSU1')] },
    { name: 'Reports', items: [i('HDA1', 'Helpdesk Reports', 'helpdesk', 'HDA1')] },
    { name: 'SLA and Automation', items: [i('HDS1', 'SLA Policies', 'helpdesk', 'HDS1'), i('HDR1', 'Rules', 'helpdesk', 'HDR1'), i('HDK1', 'Canned Replies', 'helpdesk', 'HDK1'), i('HDC1', 'Teams and Working Hours', 'helpdesk', 'HDC1')] }] },
  { name: 'Marketing', groups: [
    { name: 'Audience', items: [i('MKA1', 'Contacts', 'marketing', 'MKA1'), i('MKL1', 'Lists and Segments', 'marketing', 'MKL1'), i('MKX1', 'Do-Not-Contact List', 'marketing', 'MKX1')] },
    { name: 'Campaigns', items: [i('MKC1', 'Campaigns', 'marketing', 'MKC1'), i('MKT1', 'Templates', 'marketing', 'MKT1')] },
    { name: 'Automation', items: [i('MKJ1', 'Journeys', 'marketing', 'MKJ1')] },
    { name: 'Surveys and Forms', items: [i('MKV1', 'Surveys', 'marketing', 'MKV1'), i('MKF1', 'Sign-up Forms', 'marketing', 'MKF1')] },
    { name: 'Reports', items: [i('MKD1', 'Marketing Dashboard', 'marketing', 'MKD1'), i('MKM1', 'Message Log', 'marketing', 'MKM1')] },
    { name: 'Setup', items: [i('MKP1', 'Sending Services', 'marketing', 'MKP1'), i('MKG1', 'Marketing Settings', 'marketing', 'MKG1')] }] },
  { name: 'WhatsApp', groups: [
    { name: 'Inbox', items: [i('WAI1', 'Team Inbox', 'whatsapp', 'WAI1'), i('WAB1', 'Send and Broadcast', 'whatsapp', 'WAB1')] },
    { name: 'Commerce', items: [i('WAO1', 'Chat Orders', 'whatsapp', 'WAO1'), i('WAP1', 'Payment Links', 'whatsapp', 'WAP1'), i('WAK1', 'Catalogue', 'whatsapp', 'WAK1')] },
    { name: 'Audience', items: [i('WAC1', 'Opt-ins and Contacts', 'whatsapp', 'WAC1'), i('WAT1', 'WhatsApp Templates', 'whatsapp', 'WAT1')] },
    { name: 'Automation', items: [i('WAU1', 'Auto-replies and Bot', 'whatsapp', 'WAU1')] },
    { name: 'Reports', items: [i('WAD1', 'WhatsApp Dashboard', 'whatsapp', 'WAD1'), i('WAM1', 'WhatsApp Message Log', 'whatsapp', 'WAM1'), i('WAX1', 'WhatsApp Costs', 'whatsapp', 'WAX1')] },
    { name: 'Setup', items: [i('WAS1', 'WhatsApp Setup', 'whatsapp', 'WAS1')] }] },
  { name: 'Rental', groups: [
    { name: 'Bookings', items: [i('RBK1', 'Quotes and Bookings', 'rental', 'RBK1'), i('RAV1', 'Availability Calendar', 'rental', 'RAV1'), i('RRQ1', 'Hire Requests', 'rental', 'RRQ1')] },
    { name: 'Operations', items: [i('RDL1', 'Deliveries to Site', 'rental', 'RDL1'), i('RRN1', 'Returns and Inspection', 'rental', 'RRN1')] },
    { name: 'Billing', items: [i('RBL1', 'Rent Bills', 'rental', 'RBL1'), i('RDP1', 'Security Deposits', 'rental', 'RDP1')] },
    { name: 'Assets', items: [i('RIT1', 'Rental Items and Rates', 'rental', 'RIT1'), i('RUN1', 'Units Board', 'rental', 'RUN1'), i('RST1', 'Rental Settings', 'rental', 'RST1')] },
    { name: 'Reports', items: [i('RDB1', 'Rental Dashboard', 'rental', 'RDB1'), i('ROR1', 'On-Rent Register', 'rental', 'ROR1'), i('RUT1', 'Utilisation and ROI', 'rental', 'RUT1')] }] },
  { name: 'eCommerce', groups: [
    { name: 'Overview', items: [i('EDB1', 'eCommerce Dashboard', 'ecom', 'EDB1')] },
    { name: 'Channels', items: [i('ECH1', 'Channels and Sync', 'ecom', 'ECH1'), i('ESK1', 'Listings and SKU Mapping', 'ecom', 'ESK1'), i('EST1', 'Stock to Channels', 'ecom', 'EST1')] },
    { name: 'Orders', items: [i('EOR1', 'Channel Orders', 'ecom', 'EOR1'), i('ERT1', 'Returns and RTO', 'ecom', 'ERT1')] },
    { name: 'Payments', items: [i('ESE1', 'Settlements', 'ecom', 'ESE1'), i('ERC1', 'Payment Reconciliation', 'ecom', 'ERC1')] },
    { name: 'Tax', items: [i('ETC1', 'TCS and TDS Reconciliation', 'ecom', 'ETC1')] }] },
  { name: 'Inventory', groups: [{ name: 'Stock', items: [i('IT01', 'Items', 'items'), i('GD01', 'Godowns', 'godowns'), i('ST01', 'Stock Summary', 'stocksummary'), i('KT01', 'Kits', 'kits'), i('IVM1', 'Stock-only Mode', 'invmode'), i('ST02', 'Stock Transfer', 'stocktransfer'), i('SJ01', 'Stock Journal', 'stockjournal'), i('PS01', 'Physical Stock', 'physicalstock'), i('RO01', 'Reorder', 'reorder'), i('FR01', 'Festival Reorder', 'festreorder', 'FR01'), i('FCL1', 'Festival Calendar', 'festreorder', 'FCL1'), i('EX02', 'Expiry', 'expiry'), i('SA02', 'Stock Ageing', 'stockageing'), i('MV01', 'Stock Movement', 'stockmovement'), i('SN01', 'Serial Numbers', 'serials'), i('BL01', 'Barcode Labels', 'barcodelabels')] },
    { name: 'Gate', items: [i('VR01', 'Visitor Register', 'visitors', 'VR01'), i('GK01', 'Gate Kiosk', 'visitors', 'GK01')] },
    { name: 'Warehouse', items: [i('PUT1', 'Put-away', 'warehouse', 'PUT1'), i('PCK1', 'Pick Lists', 'warehouse', 'PCK1'), i('PKD1', 'Pack and Dispatch', 'warehouse', 'PKD1')] },
    { name: 'Logistics', items: [i('TRN1', 'Transporters and Freight Rates', 'logistics', 'TRN1'), i('FRT1', 'Freight Bills', 'logistics', 'FRT1'), i('DSP1', 'Dispatch Planning', 'logistics', 'DSP1'), i('POD1', 'Proof of Delivery', 'logistics', 'POD1')] }] },
  { name: 'Fleet', groups: [
    { name: 'Overview', items: [i('FDB1', 'Fleet Dashboard', 'fleet', 'FDB1')] },
    { name: 'Vehicles', items: [i('FVH1', 'Vehicles', 'fleet', 'FVH1'), i('FDV1', 'Drivers', 'fleet', 'FDV1')] },
    { name: 'Renewals', items: [i('FRN1', 'Vehicle Papers', 'fleet', 'FRN1'), i('FCH1', 'Challans and Accidents', 'fleet', 'FCH1')] },
    { name: 'Trips and Fuel', items: [i('FTR1', 'Trip Sheets', 'fleet', 'FTR1'), i('FTL1', 'Tolls and Advances', 'fleet', 'FTL1'), i('FFU1', 'Fuel Log', 'fleet', 'FFU1'), i('FMI1', 'Mileage Checks', 'fleet', 'FMI1')] },
    { name: 'Service and Tyres', items: [i('FSV1', 'Service Plans and Due', 'fleet', 'FSV1'), i('FJC1', 'Job Cards and Defects', 'fleet', 'FJC1'), i('FTY1', 'Tyres', 'fleet', 'FTY1')] },
    { name: 'Costs', items: [i('FCS1', 'Cost per Km', 'fleet', 'FCS1'), i('FPB1', 'Post to Books', 'fleet', 'FPB1')] }] },
  { name: 'ESG', groups: [
    { name: 'Overview', items: [i('ESD1', 'ESG Dashboard', 'esg', 'ESD1')] },
    { name: 'Environment', items: [i('EAC1', 'Energy and Emissions', 'esg', 'EAC1'), i('EGH1', 'GHG Inventory', 'esg', 'EGH1'), i('ES31', 'Scope 3 from Spend', 'esg', 'ES31'), i('EWT1', 'Water', 'esg', 'EWT1'), i('EWS1', 'Waste', 'esg', 'EWS1')] },
    { name: 'Social and Governance', items: [i('ESO1', 'Workforce and Safety', 'esg', 'ESO1'), i('EGV1', 'Governance Register', 'esg', 'EGV1'), i('EVC1', 'Value Chain Partners', 'esg', 'EVC1')] },
    { name: 'Reports', items: [i('EBR1', 'BRSR Report', 'esg', 'EBR1'), i('EBC1', 'BRSR Core', 'esg', 'EBC1'), i('ESC1', 'MSME ESG Scorecard', 'esg', 'ESC1'), i('ETG1', 'Targets', 'esg', 'ETG1')] },
    { name: 'Setup', items: [i('ESS1', 'ESG Settings and Sites', 'esg', 'ESS1'), i('EFL1', 'Factors and Maps', 'esg', 'EFL1')] }] },
  { name: 'Production', groups: [
    { name: 'Manufacturing', items: [i('BOM1', 'Bill of Materials', 'boms'), i('PRD1', 'Production Orders', 'productionorders'), i('MRP1', 'Material Planning', 'mfgplan', 'MRP1'), i('WIP1', 'Work in Progress', 'mfgplan', 'WIP1'), i('JW01', 'Job Work Out', 'jobwork', 'JW01'), i('JW02', 'Job Work In', 'jobwork', 'JW02'), i('CS01', 'Product Costing', 'mfgplan', 'CS01'), i('SCR1', 'Scrap and By-products', 'mfgplan', 'SCR1')] },
    { name: 'Quality', items: [i('QC01', 'Inspections', 'quality', 'QC01'), i('QCP1', 'Inspection Plans', 'quality', 'QCP1'), i('QCR1', 'Rejection Analysis', 'quality', 'QCR1')] },
    { name: 'Maintenance', items: [i('MCH1', 'Machines', 'maintenance', 'MCH1'), i('PMS1', 'Preventive Maintenance', 'maintenance', 'PMS1'), i('BRK1', 'Breakdowns and Jobs', 'maintenance', 'BRK1'), i('SPR1', 'Spares and Downtime', 'maintenance', 'SPR1')] },
    { name: 'Shop Floor', items: [i('SFE1', 'Floor Entry', 'shopfloor', 'SFE1'), i('OEE1', 'Machine Efficiency (OEE)', 'shopfloor', 'OEE1')] },
    { name: 'Product Lifecycle', items: [i('PLD1', 'PLM Dashboard', 'plm', 'PLD1'), i('PLP1', 'Parts and Products', 'plm', 'PLP1'), i('PLB1', 'BOM Revisions', 'plm', 'PLB1'), i('PLW1', 'Where Used', 'plm', 'PLW1'), i('PLF1', 'Drawings and Documents', 'plm', 'PLF1')] },
    { name: 'Engineering Changes', items: [i('PLR1', 'Change Requests', 'plm', 'PLR1'), i('PLE1', 'Change Orders', 'plm', 'PLE1'), i('PLI1', 'Change Impact', 'plm', 'PLI1'), i('PLS1', 'Change Stages and Approvers', 'plm', 'PLS1')] }] },
  { name: 'HRMS', groups: [
    { name: 'People', items: [i('EM01', 'Employees', 'hr', 'EM01'), i('ORG1', 'Organisation', 'hrmsmore', 'ORG1'), i('ORC1', 'Positions and Org Chart', 'hrmsmore', 'ORC1'), i('HLT1', 'HR Letters', 'hrmsmore', 'HLT1'), i('EAS1', 'Assets with People', 'hrmsmore', 'EAS1'), i('EXT1', 'Exits and Clearance', 'hrmsmore', 'EXT1'), i('FNF1', 'Full and Final', 'hrms', 'FNF1'), i('HRA1', 'HR Analytics', 'hrmsmore', 'HRA1')] },
    { name: 'Hiring', items: [i('RC01', 'Job Openings', 'hrms', 'RC01'), i('RC02', 'Candidates', 'hrms', 'RC02'), i('OB01', 'Onboarding', 'hrms', 'OB01')] },
    { name: 'Time and Leave', items: [i('AT01', 'Attendance', 'hr', 'AT01'), i('LV01', 'Leave', 'hr', 'LV01'), i('BIO1', 'Device Attendance', 'hrms', 'BIO1'), i('SH01', 'Shifts', 'hrms', 'SH01'), i('RS01', 'Shift Roster', 'hrms', 'RS01'), i('ATR1', 'Attendance Corrections', 'hrmsmore', 'ATR1')] },
    { name: 'Staff Planning', items: [i('SPB1', 'Planning Board', 'pln', 'SPB1'), i('SPO1', 'Shift Requests', 'pln', 'SPO1'), i('SPM1', 'Shift Templates', 'pln', 'SPM1'), i('SPY1', 'My Schedule', 'pln', 'SPY1'), i('SPA1', 'Planning Analysis', 'pln', 'SPA1'), i('SPS1', 'Planning Roles and Staff', 'pln', 'SPS1')] },
    { name: 'Performance', items: [i('APR1', 'Appraisals', 'hrms', 'APR1'), i('TRG1', 'Training', 'hrmsmore', 'TRG1'), i('SKL1', 'Skills Matrix', 'hrmsmore', 'SKL1')] },
    { name: 'Payroll', items: [i('PY01', 'Run Payroll', 'payroll', 'PY01'), i('SST1', 'Salary Structures', 'payroll', 'SST1'), i('PHD1', 'Pay Heads', 'payroll', 'PHD1'), i('PSL1', 'Payslips', 'payroll', 'PSL1'), i('LN01', 'Loans and Advances', 'payroll', 'LN01'), i('GRT1', 'Gratuity', 'payroll', 'GRT1')] },
    { name: 'Statutory', items: [i('STA1', 'PF, ESI and PT', 'payroll', 'STA1'), i('TAX1', 'Income Tax on Salary', 'payroll', 'TAX1'), i('F130', 'Form 130 (TDS Certificate)', 'payroll', 'F130'), i('F138', 'Form 138 (Quarterly TDS)', 'payroll', 'F138')] },
    { name: 'Claims', items: [i('EC01', 'Expense Claims', 'claims'), i('TRV1', 'Trips', 'travel', 'TRV1'), i('TPL1', 'Travel Policy', 'travel', 'TPL1')] }] },
  { name: 'Reports', groups: [
    { name: 'Ask', items: [i('ASK1', 'Ask Your Books', 'aitools', 'ASK1')] },
    { name: 'Books', items: [i('DB01', 'Day Book', 'daybook'), i('LR01', 'Ledger', 'ledgerreport'), i('EX01', 'Exceptions', 'exceptions'), i('ANM1', 'Unusual Entries', 'insights', 'ANM1'), i('FG01', 'Fraud and Mistake Guard', 'insights', 'FG01')] },
    { name: 'Financial', items: [i('TB01', 'Trial Balance', 'trialbalance'), i('PL01', 'Profit and Loss', 'profitloss'), i('BS02', 'Balance Sheet', 'balancesheet'), i('CF01', 'Cash Flow', 'cashflow'), i('CFC1', 'Cash Forecast', 'insights', 'CFC1'), i('FF01', 'Funds Flow', 'fundsflow'), i('RA01', 'Ratio Analysis', 'ratios'), i('BM01', 'Peer Benchmarks', 'benchmarks'), i('CR01', 'Cost Centre Report', 'costreport'), i('CON1', 'Group Accounts', 'consolidation'), i('LRP1', 'Loan-Ready Pack', 'loanpack')] },
    { name: 'Custom', items: [i('RB01', 'Report Builder', 'reportbuilder')] },
    { name: 'Review', items: [i('CAR1', 'CA Review Checklist', 'careview'), i('AUT1', 'Audit Trail Report', 'auditreport', 'AUT1'), i('AUT2', 'Entries Changed', 'auditreport', 'AUT2'), i('AUT3', 'Masters and Settings Changed', 'auditreport', 'AUT3'), i('AUT4', 'Entered Late', 'auditreport', 'AUT4')] },
    { name: 'Outstanding', items: [i('AR01', 'Receivables Ageing', 'receivables'), i('AP01', 'Payables Ageing', 'payables'), i('RM01', 'Payment Reminders', 'reminders'), i('SOA1', 'Statement of Account', 'statement'), i('CD01', 'Collections', 'collections'), i('IN01', 'Interest on Overdue', 'interest'), i('LP01', 'Late-payer Insights', 'payinsights', 'LP01'), i('CCH1', 'Collection Coach', 'payinsights', 'CCH1')] }] },
  { name: 'Settings', groups: [
    { name: 'Setup', items: [i('CP01', 'Company Profile', 'companyprofile'), i('NC01', 'New Company', 'newcompany'), i('DS01', 'Digital Signature', 'dsc'), i('ML01', 'Email Settings', 'mail', 'ML01'), i('ML02', 'Sent Mail', 'mail', 'ML02'), i('AIS1', 'AI Helpers', 'aitools', 'AIS1'), i('DSK1', 'This Computer', 'desktop', 'DSK1'), i('SYN1', 'Desktop Sync Keys', 'desktop', 'SYN1'), i('CO01', 'Company Settings', 'settings', 'settings'), i('API1', 'API and Webhooks', 'integrations'), i('RF01', 'GST States, Units, Rates', 'settings', 'reference'), i('AQ01', 'Approvals', 'approvals', 'AQ01'), i('AQR1', 'Approval Rules', 'approvals', 'AQR1'), i('AQD1', 'Stand-in Approvers', 'approvals', 'AQD1'), i('FLD1', 'Custom Fields', 'customfields', 'FLD1'), i('FLD2', 'Find by Field', 'customfields', 'FLD2'), i('AD01', 'Add-ons', 'addons'), i('NS01', 'Number Series', 'numberseries'), i('GS01', 'GSTINs and Branches', 'branches'), i('IMP1', 'Import Data', 'importdata'), i('MIG1', 'Move from Tally or Busy', 'migrate'), i('EXP1', 'Export Data', 'exportdata'), i('BK01', 'Backup and Restore', 'backups'), i('AU01', 'Edit Log', 'audittrail')] },
    { name: 'Users and Access', items: [i('USR1', 'Users', 'access', 'USR1'), i('USR2', 'Permission Profiles', 'access', 'USR2'), i('USR3', 'External Users', 'access', 'USR3'), i('USR4', 'Sessions and Sign-ins', 'access', 'USR4'), i('USR5', 'Access Review', 'access', 'USR5'), i('US02', 'Company Users', 'companyusers'), i('US01', 'Roles', 'settings', 'roles'), i('PW01', 'Change Password', 'changepassword')] },
    { name: 'Practice', items: [i('CA01', 'My Clients', 'myclients')] }] },
];
export const CODES: Record<string, Item & { module: string }> = { HOME: { code: 'HOME', title: 'Dashboard', screen: 'home', module: 'Home' } };
for (const m of MODULES) for (const g of m.groups) for (const it of g.items) if (!CODES[it.code]) CODES[it.code] = { ...it, module: m.name, group: g.name };
// Build Progress is not in the app's menus (Manas, 7 Dec 2026): it only opens on the published progress page.
// LNC-01 the app launcher, the home page after sign-in
CODES.APP1 = { code: 'APP1', title: 'All Apps', screen: 'apps', module: 'Home' };
CODES.BP01 = { code: 'BP01', title: 'Build Progress', screen: 'progress', module: 'Home' };
export const hashFor = (it: Item) => '#/' + it.screen + (it.tab ? '/' + it.tab : '');

// Which planned features (progress/features.json) belong to each top-menu module, for the % shown beside it.
const REPORTS = ['ACC-14', 'ACC-25', 'ACC-22', 'ACC-23', 'ACC-24', 'PLT-05', 'PLT-07', 'PLT-16', 'PLT-18'];
const MAP: Record<string, { mods?: string[]; ids?: string[] }> = {
  Accounting: { mods: ['Accounting', 'Fixed assets', 'GST compliance', 'TDS/TCS', 'Bank feeds and UPI'] },
  Finance: { mods: ['Treasury', 'TReDS', 'Loans and subsidies', 'Costing and MIS', 'Capex projects', 'Internal audit', 'Company secretarial', 'Documents'] },
  Sales: { mods: ['Sales and billing', 'POS', 'CRM', 'Projects and services', 'Dealer management', 'Service and warranty', 'Subscriptions', 'Exports and imports', 'Appointments'] },
  Tenders: { mods: ['Government tenders'] },
  Purchase: { mods: ['Purchase', 'Sourcing'] },
  Vendors: { mods: ['Vendor portal', 'Vendor management'] },
  Helpdesk: { mods: ['Helpdesk', 'Timesheets'] },
  Marketing: { mods: ['Marketing'] },
  WhatsApp: { mods: ['WhatsApp'] },
  Rental: { mods: ['Equipment rental'] },
  eCommerce: { mods: ['eCommerce sync'] },
  Inventory: { mods: ['Inventory and warehouse', 'Front desk', 'Warehouse operations', 'Logistics'] },
  Production: { mods: ['Manufacturing', 'Plant maintenance', 'Shop floor', 'Product lifecycle'] },
  Fleet: { mods: ['Fleet management'] },
  ESG: { mods: ['ESG and BRSR'] },
  Compliance: { mods: ['Licences and renewals', 'Labour law compliance'] },
  HRMS: { mods: ['Payroll and HR', 'Staff planning'] },
  Reports: { ids: REPORTS },
  Settings: { mods: ['Platform services', 'Editions'] },
};
export function moduleFeatures<F extends { id: string; module: string }>(menu: string, all: F[]): F[] {
  const m = MAP[menu]; if (!m) return [];
  if (m.ids) return all.filter(f => m.ids!.includes(f.id));
  return all.filter(f => m.mods!.includes(f.module) && !REPORTS.includes(f.id));
}
