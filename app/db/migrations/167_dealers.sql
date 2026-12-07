-- DMS-01..04 Dealer and distributor management: dealer set-up and order links, dealer orders, secondary sales and dealer stock,
-- target schemes with claims settled by credit note, field force visits.
create table dealer (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  ledger_id     uuid not null references ledger(id) deferrable initially deferred,
  tier          text not null default 'dealer' check (tier in ('distributor','dealer','retailer')),
  parent_id     uuid references dealer(id) deferrable initially deferred,   -- the distributor a dealer buys through
  territory     text,
  salesman_id   uuid references salesman(id) deferrable initially deferred,
  token_hash    text unique,                                           -- order link (SHA-256 of the token)
  link_expires  date,
  min_order     numeric(14,2) not null default 0,
  status        text not null default 'active' check (status in ('active','hold','closed')),
  hold_reason   text,
  created_at    timestamptz not null default now(),
  unique (company_id, ledger_id)
);

create table dealer_order (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,
  dealer_id     uuid not null references dealer(id) on delete cascade,
  date          date not null,
  source        text not null check (source in ('link','office','field')),
  lines         jsonb not null,           -- [{item_id, item, uqc, qty, rate, discount_pct, amount, free}]
  total         numeric(16,2) not null,
  note          text,
  credit        jsonb,                    -- check at the time: {limit, exposure, overdue, ok, reasons}
  status        text not null default 'placed' check (status in ('placed','approved','rejected','cancelled')),
  reason        text,
  sales_order_id uuid references trade_doc(id) deferrable initially deferred,
  decided_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);

create table dealer_stock_count (           -- dealer's own count of stock on a date (opening for secondary sales)
  id         uuid primary key default gen_random_uuid(),
  dealer_id  uuid not null references dealer(id) on delete cascade,
  item_id    uuid not null references item(id) deferrable initially deferred,
  date       date not null,
  qty        numeric(18,3) not null check (qty >= 0),
  unique (dealer_id, item_id, date)
);

create table dealer_sale (                  -- secondary sales: dealer to retailer
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  dealer_id  uuid not null references dealer(id) on delete cascade,
  date       date not null,
  retailer   text,
  lines      jsonb not null,               -- [{item_id, item, qty, value}]
  value      numeric(16,2) not null default 0,
  source     text not null default 'office' check (source in ('link','office','import')),
  created_at timestamptz not null default now()
);
create index dealer_sale_d on dealer_sale (dealer_id, date);

create table dealer_scheme (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  code        text not null,
  name        text not null,
  valid_from  date not null,
  valid_to    date not null,
  basis       text not null check (basis in ('value','qty')),          -- on primary purchases (billed, less returns)
  item_ids    uuid[] not null default '{}',                             -- empty = all items
  tiers       text[] not null default '{dealer,distributor}',
  slabs       jsonb not null,                                           -- [{from, pct}] or [{from, per_unit}]
  status      text not null default 'active' check (status in ('active','closed')),
  unique (company_id, code),
  check (valid_to >= valid_from)
);

create table dealer_claim (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  number      text not null,
  dealer_id   uuid not null references dealer(id) on delete cascade,
  scheme_id   uuid not null references dealer_scheme(id) on delete cascade,
  achieved    numeric(16,3) not null,
  earned      numeric(16,2) not null,
  claimed     numeric(16,2) not null,
  status      text not null default 'claimed' check (status in ('claimed','approved','rejected','settled')),
  approved    numeric(16,2),
  note        text,
  voucher_id  uuid references voucher(id) deferrable initially deferred,
  created_at  timestamptz not null default now(),
  unique (company_id, number),
  unique (dealer_id, scheme_id)
);

create table field_visit (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  salesman_id  uuid not null references salesman(id) deferrable initially deferred,
  dealer_id    uuid not null references dealer(id) on delete cascade,
  date         date not null,
  in_at        timestamp not null,                   -- IST wall-clock
  out_at       timestamp,
  lat          numeric(9,6),
  lng          numeric(9,6),
  outcome      text check (outcome in ('order','collection','no_order','closed','complaint')),
  order_id     uuid references dealer_order(id) deferrable initially deferred,
  collected    numeric(14,2) not null default 0,
  note         text,
  created_at   timestamptz not null default now()
);
create index field_visit_day on field_visit (company_id, date);
