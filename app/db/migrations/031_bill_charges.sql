-- Numera 031: freight and other charges on an invoice or bill (kept in voucher.doc.charges). On a purchase bill a charge can be added to the stock cost of the goods;
-- each line's share is kept here so that a goods receipt re-valued from its bill keeps it.
alter table voucher_item add column if not exists charge_share numeric(18,2) not null default 0;
