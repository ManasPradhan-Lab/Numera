-- SFC-01 Floor production entry by machine and shift; SFC-02 machine efficiency (OEE).
create table machine_rate (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  machine_id     uuid not null references machine(id) on delete cascade,
  item_id        uuid not null references item(id) on delete cascade,
  ideal_per_hour numeric(14,3) not null check (ideal_per_hour > 0),
  unique (machine_id, item_id)
);

create table floor_entry (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references company(id) on delete cascade,
  number              text not null,
  date                date not null,
  shift_id            uuid references shift(id) deferrable initially deferred,
  machine_id          uuid not null references machine(id) deferrable initially deferred,
  item_id             uuid not null references item(id) deferrable initially deferred,
  production_order_id uuid references production_order(id) deferrable initially deferred,
  operator            text,
  planned_min         int not null check (planned_min > 0 and planned_min <= 1440),
  downtime            jsonb not null default '[]',      -- [{reason, minutes}]
  down_min            int not null default 0 check (down_min >= 0),
  ideal_per_hour      numeric(14,3) not null check (ideal_per_hour > 0),
  good_qty            numeric(18,3) not null default 0 check (good_qty >= 0),
  reject_qty          numeric(18,3) not null default 0 check (reject_qty >= 0),
  rejects             jsonb not null default '[]',      -- [{reason, qty}]
  stock_doc_id        uuid references stock_doc(id) deferrable initially deferred,
  status              text not null default 'posted' check (status in ('posted','cancelled')),
  cancel_reason       text,
  note                text,
  created_by          uuid references app_user(id) on delete set null,
  created_at          timestamptz not null default now(),
  unique (company_id, number),
  check (down_min <= planned_min)
);
create index floor_entry_day on floor_entry (company_id, date);
create unique index floor_entry_one on floor_entry (machine_id, date, coalesce(shift_id, '00000000-0000-0000-0000-000000000000'::uuid), item_id) where status = 'posted';
