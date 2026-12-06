-- Multi-currency: foreign amount on each line, daily rates, foreign opening balance.
alter table voucher_line add column if not exists fx_currency char(3) references currency(code);
alter table voucher_line add column if not exists fx_amount numeric(18,2);
alter table voucher_line add column if not exists fx_rate numeric(18,6);
alter table voucher_line drop constraint if exists voucher_line_fx_chk;
alter table voucher_line add constraint voucher_line_fx_chk check ((fx_currency is null) = (fx_amount is null) and (fx_currency is null) = (fx_rate is null) and (fx_rate is null or fx_rate > 0) and (fx_amount is null or fx_amount >= 0));
alter table ledger add column if not exists opening_fx numeric(18,2) not null default 0;   -- foreign currency opening, positive = debit

create table if not exists currency_rate (
  company_id uuid not null references company(id) on delete cascade,
  currency   char(3) not null references currency(code),
  on_date    date not null,
  rate       numeric(18,6) not null check (rate > 0),   -- rupees for one unit
  updated_by uuid references app_user(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (company_id, currency, on_date)
);

-- Rate on a date = latest rate entered on or before it.
create or replace function fx_rate_on(c_id uuid, cur char(3), d date) returns numeric language sql stable as $$
  select rate from currency_rate where company_id = c_id and currency = cur and on_date <= d order by on_date desc limit 1
$$;

-- Bills of a foreign-currency party are tracked in that currency too.
alter table bill_ref add column if not exists fx_amount numeric(18,2);
