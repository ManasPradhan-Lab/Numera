-- MFG-01 bill of materials and MFG-02 production orders. Production itself is a stock journal (purpose 'production') made from a BOM.
create table if not exists bom (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  item_id     uuid not null references item(id),
  name        text not null,
  output_qty  numeric(18,3) not null check (output_qty > 0),
  is_default  boolean not null default false,
  is_active   boolean not null default true,
  notes       text,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, name)
);
create unique index if not exists bom_one_default on bom (item_id) where is_default;
create table if not exists bom_line (
  bom_id      uuid not null references bom(id) on delete cascade,
  line_no     int not null,
  kind        text not null check (kind in ('input','byproduct','scrap')),
  item_id     uuid not null references item(id),
  qty         numeric(18,3) not null check (qty > 0),
  wastage_pct numeric(6,2) not null default 0 check (wastage_pct >= 0 and wastage_pct < 100),
  rate        numeric(18,4),
  primary key (bom_id, line_no)
);
create table if not exists production_order (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  number      text not null,
  date        date not null,
  due_date    date,
  bom_id      uuid not null references bom(id),
  item_id     uuid not null references item(id),
  qty         numeric(18,3) not null check (qty > 0),
  status      text not null default 'open' check (status in ('open','closed','cancelled')),
  narration   text,
  close_reason text,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, number)
);
alter table stock_doc add column if not exists bom_id uuid references bom(id);
alter table stock_doc add column if not exists production_order_id uuid references production_order(id);
