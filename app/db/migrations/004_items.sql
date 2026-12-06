-- Numera 004: item masters and godowns (stock movements come with the inventory stage)

create table godown (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  branch_id   uuid references branch(id),
  parent_id   uuid references godown(id),       -- rack / bin under a godown
  name        text not null,
  unique (company_id, name)
);

create table item_group (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  parent_id   uuid references item_group(id),
  name        text not null,
  unique (company_id, name)
);

create table item (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references company(id) on delete cascade,
  group_id         uuid references item_group(id),
  code             text,
  name             text not null,
  is_service       boolean not null default false,
  uqc              text references uqc(code),
  hsn              text check (hsn is null or hsn ~ '^[0-9]{4,8}$'),
  valuation_method text not null default 'weighted_average' check (valuation_method in ('fifo','weighted_average','last_purchase','standard')),
  sale_rate        numeric(18,4),
  purchase_rate    numeric(18,4),
  reorder_level    numeric(18,3),
  batches_on       boolean not null default false,
  serials_on       boolean not null default false,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  unique (company_id, code)
);
create unique index item_name on item (company_id, lower(name));

-- GST rate history per item (rate changes keep old invoices right)
create table item_tax (
  item_id     uuid not null references item(id) on delete cascade,
  valid_from  date not null,
  gst_rate    numeric(5,2) not null,
  cess_rate   numeric(5,2) not null default 0,
  primary key (item_id, valid_from)
);

create table item_unit (
  item_id     uuid not null references item(id) on delete cascade,
  uqc         text not null references uqc(code),
  factor      numeric(18,6) not null check (factor > 0),   -- 1 of this unit = factor x base unit
  barcode     text,
  primary key (item_id, uqc)
);
