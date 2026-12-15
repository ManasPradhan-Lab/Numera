-- FLW-10 statements to all customers (by hand, or automatically once a month) and FLW-11 automatic receipt emails.
alter table mail_setting
  add column auto_receipt boolean not null default false,
  add column auto_receipt_since timestamptz,                 -- only receipts made after this was turned on are sent
  add column auto_statement boolean not null default false,  -- statements to customers with a balance, once a month
  add column statement_last_month text;                      -- 'YYYY-MM' of the last monthly run, so it runs once
create unique index mail_log_auto_receipt on mail_log (voucher_id) where kind = 'receipt' and auto;
