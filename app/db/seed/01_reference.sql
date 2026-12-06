-- Reference data. Safe to run again: existing rows are left alone or updated.

insert into state (code, name, short, is_ut, is_active) values
('01','Jammu and Kashmir','JK',true,true),('02','Himachal Pradesh','HP',false,true),('03','Punjab','PB',false,true),
('04','Chandigarh','CH',true,true),('05','Uttarakhand','UK',false,true),('06','Haryana','HR',false,true),
('07','Delhi','DL',true,true),('08','Rajasthan','RJ',false,true),('09','Uttar Pradesh','UP',false,true),
('10','Bihar','BR',false,true),('11','Sikkim','SK',false,true),('12','Arunachal Pradesh','AR',false,true),
('13','Nagaland','NL',false,true),('14','Manipur','MN',false,true),('15','Mizoram','MZ',false,true),
('16','Tripura','TR',false,true),('17','Meghalaya','ML',false,true),('18','Assam','AS',false,true),
('19','West Bengal','WB',false,true),('20','Jharkhand','JH',false,true),('21','Odisha','OD',false,true),
('22','Chhattisgarh','CG',false,true),('23','Madhya Pradesh','MP',false,true),('24','Gujarat','GJ',false,true),
('25','Daman and Diu (old code)','DD',true,false),
('26','Dadra and Nagar Haveli and Daman and Diu','DN',true,true),('27','Maharashtra','MH',false,true),
('28','Andhra Pradesh (old code)','AD',false,false),('29','Karnataka','KA',false,true),('30','Goa','GA',false,true),
('31','Lakshadweep','LD',true,true),('32','Kerala','KL',false,true),('33','Tamil Nadu','TN',false,true),
('34','Puducherry','PY',true,true),('35','Andaman and Nicobar Islands','AN',true,true),('36','Telangana','TS',false,true),
('37','Andhra Pradesh','AD',false,true),('38','Ladakh','LA',true,true),
('96','Foreign Country','FC',false,true),('97','Other Territory','OT',true,true),('99','Centre Jurisdiction','CJ',false,true)
on conflict (code) do update set name = excluded.name, short = excluded.short, is_ut = excluded.is_ut, is_active = excluded.is_active;

insert into currency (code, name, symbol, decimals, subunit) values
('INR','Indian Rupee','₹',2,'paise'),('USD','US Dollar','$',2,'cents'),('EUR','Euro','€',2,'cents'),
('GBP','Pound Sterling','£',2,'pence'),('AED','UAE Dirham','د.إ',2,'fils'),('SGD','Singapore Dollar','S$',2,'cents'),
('JPY','Japanese Yen','¥',0,null),('CNY','Chinese Yuan','¥',2,'fen'),('AUD','Australian Dollar','A$',2,'cents'),
('SAR','Saudi Riyal','﷼',2,'halalas')
on conflict (code) do nothing;

insert into uqc (code, name, kind) values
('BAG','Bags','count'),('BAL','Bale','count'),('BDL','Bundles','count'),('BKL','Buckles','count'),
('BOU','Billion of units','count'),('BOX','Box','count'),('BTL','Bottles','count'),('BUN','Bunches','count'),
('CAN','Cans','count'),('CBM','Cubic meters','measure'),('CCM','Cubic centimeters','measure'),('CMS','Centimeters','measure'),
('CTN','Cartons','count'),('DOZ','Dozens','count'),('DRM','Drums','count'),('GGK','Great gross','count'),
('GMS','Grammes','measure'),('GRS','Gross','count'),('GYD','Gross yards','measure'),('KGS','Kilograms','measure'),
('KLR','Kilolitre','measure'),('KME','Kilometre','measure'),('LTR','Litres','measure'),('MLT','Millilitre','measure'),
('MTR','Meters','measure'),('MTS','Metric ton','measure'),('NOS','Numbers','count'),('OTH','Others','count'),
('PAC','Packs','count'),('PCS','Pieces','count'),('PRS','Pairs','count'),('QTL','Quintal','measure'),
('ROL','Rolls','count'),('SET','Sets','count'),('SQF','Square feet','measure'),('SQM','Square meters','measure'),
('SQY','Square yards','measure'),('TBS','Tablets','count'),('TGM','Ten gross','count'),('THD','Thousands','count'),
('TON','Tonnes','measure'),('TUB','Tubes','count'),('UGS','US gallons','measure'),('UNT','Units','count'),('YDS','Yards','measure')
on conflict (code) do nothing;

insert into gst_rate (rate, valid_from, valid_to, label, note) values
(0,    '2017-07-01', null, 'Nil / exempt', null),
(0.10, '2017-07-01', null, '0.1%', 'Supplies to merchant exporters'),
(0.25, '2017-07-01', null, '0.25%', 'Rough diamonds and precious stones'),
(1.50, '2017-07-01', null, '1.5%', 'Cut and polished diamonds'),
(3,    '2017-07-01', null, '3%', 'Gold, silver, jewellery'),
(5,    '2017-07-01', null, '5%', 'Merit rate under GST 2.0'),
(6,    '2017-07-01', null, '6%', 'Special rate (certain job work and items)'),
(12,   '2017-07-01', '2025-09-21', '12%', 'Merged into 5% and 18% from 22 Sep 2025; kept for old bills'),
(18,   '2017-07-01', null, '18%', 'Standard rate'),
(28,   '2017-07-01', null, '28%', 'Most items moved to 18% from 22 Sep 2025; left only for items still at 28% with cess'),
(40,   '2025-09-22', null, '40%', 'Special rate for luxury and sin goods (GST 2.0)')
on conflict do nothing;

-- Indian chart of accounts: 28 fixed groups (same as the accounting module)
insert into group_template (code, name, parent_code, nature, affects_gross, schedule3, sort) values
('cap','Capital Account',null,'L',false,'equity',10),
('loan','Loans (Liability)',null,'L',false,'ncl.borrowings',20),
('cl','Current Liabilities',null,'L',false,'cl',30),
('susp','Suspense A/c',null,'L',false,'cl.other',40),
('br','Branch / Divisions',null,'L',false,'cl.other',50),
('fa','Fixed Assets',null,'A',false,'nca.ppe',60),
('inv','Investments',null,'A',false,'nca.investments',70),
('ca','Current Assets',null,'A',false,'ca',80),
('misc','Misc. Expenses (Asset)',null,'A',false,'nca.other',90),
('sales','Sales Accounts',null,'I',true,'pl.revenue',100),
('di','Direct Incomes',null,'I',true,'pl.revenue',110),
('ii','Indirect Incomes',null,'I',false,'pl.other_income',120),
('pur','Purchase Accounts',null,'E',true,'pl.purchases',130),
('de','Direct Expenses',null,'E',true,'pl.direct',140),
('ie','Indirect Expenses',null,'E',false,'pl.other_exp',150),
('res','Reserves & Surplus','cap','L',false,'equity.reserves',11),
('bod','Bank OD A/c','loan','L',false,'cl.borrowings',21),
('sec','Secured Loans','loan','L',false,'ncl.borrowings',22),
('uns','Unsecured Loans','loan','L',false,'ncl.borrowings',23),
('dt','Duties & Taxes','cl','L',false,'cl.other',31),
('prov','Provisions','cl','L',false,'cl.provisions',32),
('sc','Sundry Creditors','cl','L',false,'cl.payables',33),
('bank','Bank Accounts','ca','A',false,'ca.cash',81),
('cash','Cash-in-Hand','ca','A',false,'ca.cash',82),
('dep','Deposits (Asset)','ca','A',false,'ca.other',83),
('la','Loans & Advances (Asset)','ca','A',false,'ca.loans',84),
('stock','Stock-in-Hand','ca','A',false,'ca.inventories',85),
('sd','Sundry Debtors','ca','A',false,'ca.receivables',86)
on conflict (code) do update set name = excluded.name, schedule3 = excluded.schedule3;

insert into voucher_type_template (code, name, shortcut, prefix, affects_books, sort) values
('contra','Contra','F4','CN/',true,1),('payment','Payment','F5','PY/',true,2),('receipt','Receipt','F6','RC/',true,3),
('journal','Journal','F7','JV/',true,4),('sales','Sales','F8','SI/',true,5),('purchase','Purchase','F9','PI/',true,6),
('creditnote','Credit Note','Ctrl+F8','CR/',true,7),('debitnote','Debit Note','Ctrl+F9','DR/',true,8),
('revjournal','Reversing Journal','F10','RJ/',true,9),('memo','Memorandum','Ctrl+F10','MM/',false,10)
on conflict (code) do nothing;

insert into setting_default (key, value, section, label, help) values
('gen.date_format','"DD-MM-YYYY"','General','Date format',null),
('gen.number_format','"indian"','General','Number format','Indian = 12,34,567.00 (lakh and crore)'),
('gen.decimals','2','General','Decimals for amounts',null),
('acc.lock_date','""','Accounting','Lock books up to','Vouchers on or before this date cannot be added, changed or deleted'),
('acc.closing_stock','{}','Accounting','Closing stock values by date','Used in Profit & Loss and Balance Sheet until item-wise inventory is in use, for example {"2027-03-31": 450000}'),
('acc.bill_wise_default','true','Accounting','Bill-wise details for parties by default',null),
('acc.cost_centres_on','false','Accounting','Use cost centres',null),
('acc.optional_vouchers_on','true','Accounting','Allow optional and memo vouchers',null),
('acc.allow_negative_cash','false','Accounting','Allow cash to go negative','Warns before saving a payment that takes cash below zero'),
('acc.multi_currency_on','false','Accounting','Use foreign currency',null),
('gst.on','true','GST','GST is applicable',null),
('gst.einvoice_on','false','GST','e-Invoicing applicable',null),
('gst.eway_on','false','GST','e-Way bills applicable',null),
('gst.round_off','"nearest_rupee"','GST','Round off invoice total',null),
('inv.valuation_method','"weighted_average"','Inventory','Default stock valuation',null),
('inv.allow_negative_stock','false','Inventory','Allow negative stock',null),
('inv.batches_on','false','Inventory','Use batches and expiry',null),
('print.invoice_template','"classic"','Printing','Invoice layout',null),
('print.amount_in_words','true','Printing','Show amount in words',null),
('ui.theme','"ink-blue"','Appearance','Screen theme','Fonts, colours and sizes come from css/theme.css'),
('ui.size','"normal"','Appearance','Text size','normal, large or compact'),
('sec.password_min_length','10','Security','Minimum password length',null),
('sec.lockout_after','5','Security','Lock user after failed sign-ins',null),
('sec.session_timeout_min','30','Security','Sign out after idle minutes',null),
('backup.daily','true','Backup','Daily automatic backup',null),
('backup.retention_days','30','Backup','Keep backups for days',null),
('pur.po_approval_limit','0','Purchase','Purchase orders needing approval above','Orders above this total wait for the owner to approve before goods can be received. 0 = no approval'),
('sales.credit_limit_check','"block"','Sales','When a customer is over the credit limit','block = refuse (owner can override), warn = allow with a warning, off = no check'),
('acc.overdue_interest','0','Accounting','Interest on overdue bills % a year','Charged to customers on bills past their due date (a customer can have its own rate). 0 = none'),
('acc.rbi_bank_rate','6.25','Accounting','RBI bank rate %','Interest to micro and small suppliers paid late is three times this, compounded monthly (MSMED Act section 16). 6.25% from 5 Dec 2026: change it when RBI does'),
('sales.min_margin','0','Sales','Minimum margin %','Margin on the selling price (before GST) below which a sale is flagged. 0 = flag only sales below cost. An item can have its own'),
('sales.below_margin','"warn"','Sales','Selling below cost or minimum margin','warn = save with a warning, block = refuse (owner can allow), allow = no check'),
('sales.below_price_list','"warn"','Sales','Selling below the price list','warn = save with a warning, block = refuse (owner can allow), allow = no check'),
('sales.upi_id','""','Sales','UPI ID for payments','Printed as a UPI QR on sales invoices, with the amount filled in. Example: sharmatraders@okhdfcbank'),
('sales.upi_name','""','Sales','Name shown for UPI payments','Blank: the company name'),
('print.upi_qr','true','Printing','UPI QR on sales invoices','Shown only when a UPI ID is set'),
('gst.hsn_digits','"4"','GST','HSN digits to report','4 if last year''s turnover was up to ₹5 crore, 6 above (Notification 78/2020-CT)'),
('gst.einv_30day','false','GST','e-invoice within 30 days','On if turnover is ₹10 crore or more: the IRP refuses invoices more than 30 days old (from 1 April 2025)'),
('gst.eway_limit','50000','GST','e-way bill from value ₹','Consignment value (with tax) above which an e-way bill is needed: ₹50,000 inter-state; some states set a higher limit within the state'),
('gst.composition_category','"trader"','GST','Composition category','Only for a composition dealer. Trader 1% of taxable turnover; manufacturer 1% of turnover; restaurant 5%; services under section 10(2A) 6%'),
('gst.b2cl_limit','100000','GST','B2C large invoice limit ₹','Inter-state invoices to unregistered buyers above this go to GSTR-1 table 5 (₹1,00,000 from 1 Aug 2024)'),
('tds.tan','""','TDS','TAN','Tax deduction account number (e.g. PNES12345A): printed on certificates and the quarterly statements'),
('tds.on','true','TDS','Deduct TDS on bills','Work out TDS on purchase bills from the supplier''s TDS nature'),
('tds.goods_purchase','false','TDS','TDS on purchase of goods (0.1%)','On if last year''s turnover was above ₹10 crore: TDS on purchases from a seller above ₹50 lakh in the year'),
('it.tax_audit','false','Income Tax','Tax audit applies','On if the books need a tax audit (turnover above the limit): return due 31 October and the audit report by 30 September. Companies always file by 31 October'),
('gst.aato_prev','0','GST','Turnover of last year ₹','Aggregate turnover of the last financial year for all GSTINs on the PAN, if these books do not have that year. Used for e-invoicing, the 30-day IRP rule, HSN digits and TDS on goods'),
('gst.aato_peak','0','GST','Highest yearly turnover since 2017-18 ₹','e-invoicing applies for good once any year from 2017-18 crossed ₹5 crore (all GSTINs on the PAN)'),
('sys.backup_keep','7','System','Automatic backups to keep','Numera makes one backup of the company each day and keeps this many (1 to 60). Backups you make yourself are kept until you remove them')
on conflict (key) do update set section = excluded.section, label = excluded.label, help = excluded.help;

insert into role (tenant_id, code, name, description, permissions) values
(null,'owner','Owner','Everything, including users and settings','{"*":"admin"}'),
(null,'accountant','Accountant','All books, vouchers and reports; no user admin','{"acc.*":"edit","sales.*":"edit","pur.*":"edit","inv.*":"edit","gst.*":"edit","rep.*":"view"}'),
(null,'ca_reviewer','CA / Auditor','Reads everything, adds review notes, cannot change books','{"*":"view","review.*":"edit"}'),
(null,'sales','Sales','Customers, quotations, orders and invoices','{"sales.*":"edit","inv.stock":"view"}'),
(null,'purchase','Purchase','Vendors, orders and purchase bills','{"pur.*":"edit","inv.stock":"view"}'),
(null,'store','Store','Stock, transfers and goods receipts','{"inv.*":"edit"}'),
(null,'viewer','Viewer','Dashboards and reports only','{"rep.*":"view"}'),
(null,'guard','Front desk / Guard','Visitor register and gate log only','{"desk.*":"edit"}'),
(null,'employee','Employee','Own payslips, leave and expense claims (phone app)','{"self.*":"edit"}')
on conflict (tenant_id, code) do update set name = excluded.name, description = excluded.description, permissions = excluded.permissions;

-- Settings that CO01 can change. Kept here as well as in the migrations because on a new database the
-- setting rows come from this seed, after the migrations that marked them editable have run (BUG-01).
update setting_default set editable = true where key in ('acc.overdue_interest','acc.rbi_bank_rate','ai.auto_post','ai.monthly_tokens','ai.on','ai.trust_after','dsk.overstay_hours','gst.aato_peak','gst.aato_prev','gst.b2cl_limit','gst.composition_category','gst.einv_30day','gst.eway_limit','gst.hsn_digits','hr.claim_receipt_above','hr.lwf','hr.pf_full_wages','hr.pt_slabs','inv.allow_negative_stock','inv.inventory_only','it.tax_audit','print.upi_qr','pur.po_approval_limit','sales.below_margin','sales.below_price_list','sales.credit_limit_check','sales.min_margin','sales.upi_id','sales.upi_name','sec.lockout_after','sec.password_min_length','sec.session_timeout_min','sys.backup_keep','tds.goods_purchase','tds.on','tds.tan');
update setting_default set options = '["block","warn","off"]' where key = 'sales.credit_limit_check';
update setting_default set options = '["warn","block","allow"]' where key in ('sales.below_price_list','sales.below_margin');
update setting_default set options = '["4","6"]' where key = 'gst.hsn_digits';
update setting_default set options = '["trader","manufacturer","restaurant","services"]' where key = 'gst.composition_category';
