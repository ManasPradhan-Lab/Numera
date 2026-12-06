-- Bills of a foreign-currency party are tracked in that currency too.
alter table bill_ref add column if not exists fx_amount numeric(18,2);
