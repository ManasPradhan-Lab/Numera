-- Numera 060: interest on overdue bills (ACC-09). A party may carry its own yearly rate and grace days; the company has
-- a default rate for customers, and the RBI bank rate for interest owed to micro and small suppliers (MSMED Act s.16).
alter table ledger add column if not exists interest_rate numeric(5,2) check (interest_rate between 0 and 60);
alter table ledger add column if not exists interest_grace int check (interest_grace between 0 and 365);
insert into setting_default (key, value, section, label, help) values
('acc.overdue_interest','0','Accounting','Interest on overdue bills % a year','Charged to customers on bills past their due date (a customer can have its own rate). 0 = none'),
('acc.rbi_bank_rate','6.25','Accounting','RBI bank rate %','Interest to micro and small suppliers paid late is three times this, compounded monthly (MSMED Act section 16). 6.25% from 5 Dec 2026: change it when RBI does')
on conflict (key) do nothing;
update setting_default set editable = true where key in ('acc.overdue_interest','acc.rbi_bank_rate');
