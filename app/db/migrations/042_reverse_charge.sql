-- Numera 042: reverse charge (GST-06). Items notified under section 9(3)/5(3) (GTA, legal, security services…) are taxed on the buyer; tax goes to RCM payable ledgers and is paid in cash.
alter table item add column if not exists rcm boolean not null default false;
alter table voucher_item add column if not exists rcm boolean not null default false;
