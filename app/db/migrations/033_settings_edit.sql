-- Numera 033: company settings that the app uses can be changed on CO01 (owner only); fixed choices listed in options. UPI details for the QR on invoices.
alter table setting_default add column if not exists options jsonb;
alter table setting_default add column if not exists editable boolean not null default false;
insert into setting_default (key, value, section, label, help) values
('sales.upi_id','""','Sales','UPI ID for payments','Printed as a UPI QR on sales invoices, with the amount filled in. Example: sharmatraders@okhdfcbank'),
('sales.upi_name','""','Sales','Name shown for UPI payments','Blank: the company name'),
('print.upi_qr','true','Printing','UPI QR on sales invoices','Shown only when a UPI ID is set')
on conflict (key) do nothing;
update setting_default set editable = true where key in ('inv.allow_negative_stock','sec.password_min_length','sec.lockout_after','sec.session_timeout_min',
  'pur.po_approval_limit','sales.credit_limit_check','sales.below_price_list','sales.upi_id','sales.upi_name','print.upi_qr');
update setting_default set options = '["block","warn","off"]' where key = 'sales.credit_limit_check';
update setting_default set options = '["warn","block","allow"]' where key = 'sales.below_price_list';
alter table company_setting drop constraint if exists company_setting_updated_by_fkey;
alter table company_setting add constraint company_setting_updated_by_fkey foreign key (updated_by) references app_user(id) on delete set null;
