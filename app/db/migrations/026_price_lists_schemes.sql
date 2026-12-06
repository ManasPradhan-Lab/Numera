-- Numera 026: price lists (default and customer-wise), quantity breaks, and schemes (buy X get Y free, extra discount).
create table if not exists price_list (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  side        text not null default 'sales' check (side in ('sales','purchase')),
  is_default  boolean not null default false,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (company_id, name)
);
create unique index if not exists price_list_one_default on price_list (company_id, side) where is_default;

create table if not exists price_list_item (
  price_list_id uuid not null references price_list(id) on delete cascade,
  item_id       uuid not null references item(id) on delete cascade,
  uqc           text not null references uqc(code),
  min_qty       numeric(18,3) not null default 0 check (min_qty >= 0),   -- quantity break: this rate from this quantity up
  valid_from    date not null,
  rate          numeric(18,4) not null check (rate >= 0),
  discount_pct  numeric(6,3) not null default 0 check (discount_pct >= 0 and discount_pct <= 100),
  primary key (price_list_id, item_id, uqc, min_qty, valid_from)
);

-- The customer's (or supplier's) own price list.
alter table ledger add column if not exists price_list_id uuid references price_list(id) on delete set null;

create table if not exists scheme (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  name          text not null,
  valid_from    date not null,
  valid_to      date not null,
  item_id       uuid references item(id) on delete cascade,          -- one item, or
  item_group_id uuid references item_group(id) on delete cascade,    -- every item of a group
  min_qty       numeric(18,3) not null check (min_qty > 0),          -- on buying at least this many (in the item's unit)
  free_qty      numeric(18,3) not null default 0 check (free_qty >= 0),  -- this many free for every min_qty
  extra_disc    numeric(6,3) not null default 0 check (extra_disc >= 0 and extra_disc <= 100),
  price_list_id uuid references price_list(id) on delete cascade,    -- only for customers on this list (blank = all)
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  check (valid_to >= valid_from),
  check ((item_id is not null) <> (item_group_id is not null)),
  check (free_qty > 0 or extra_disc > 0)
);

insert into setting_default (key, value, section, label, help) values
('sales.below_price_list','"warn"','Sales','Selling below the price list','warn = save with a warning, block = refuse (owner can allow), allow = no check')
on conflict (key) do nothing;
