-- PM-01..03 Plant maintenance: machine register, preventive maintenance plans by days or running hours,
-- maintenance jobs (preventive and breakdown) with checklist, spares issued from stock, repair cost and downtime.
create table machine (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  code           text not null,
  name           text not null,
  asset_id       uuid references asset(id) on delete set null,      -- the fixed asset it is booked as
  category       text,
  make           text,
  model          text,
  serial_no      text,
  location       text,
  installed_on   date,
  warranty_until date,
  criticality    text not null default 'B' check (criticality in ('A','B','C')),
  hours_per_day  numeric(5,2) not null default 8 check (hours_per_day > 0 and hours_per_day <= 24),
  meter          numeric(14,1) not null default 0,                 -- running hours on the last reading
  meter_on       date,
  specs          jsonb not null default '[]',                      -- [{name, value}]
  status         text not null default 'active' check (status in ('active','idle','scrapped')),
  note           text,
  created_at     timestamptz not null default now(),
  unique (company_id, code)
);

create table machine_reading (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  machine_id  uuid not null references machine(id) on delete cascade,
  on_date     date not null,
  reading     numeric(14,1) not null check (reading >= 0),
  unique (machine_id, on_date)
);

create table pm_plan (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  machine_id      uuid not null references machine(id) on delete cascade,
  title           text not null,
  every_days      int check (every_days > 0),
  every_hours     numeric(10,1) check (every_hours > 0),
  checklist       jsonb not null default '[]',                     -- ["Check oil level", ...]
  last_done_on    date,
  last_done_hours numeric(14,1),
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  check (every_days is not null or every_hours is not null)
);

create table maint_job (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,
  machine_id    uuid not null references machine(id) on delete cascade,
  plan_id       uuid references pm_plan(id) on delete set null,
  kind          text not null check (kind in ('preventive','breakdown')),
  reported_at   timestamp not null,                                -- IST wall-clock time
  problem       text,
  cause         text,
  action        text,
  technician    text,
  started_at    timestamp,
  finished_at   timestamp,
  status        text not null default 'open' check (status in ('open','done','cancelled')),
  checklist     jsonb not null default '[]',                       -- [{item, ok, note}]
  spares        jsonb not null default '[]',                       -- [{item_id, item, qty, value}]
  stock_doc_ids uuid[] not null default '{}',                      -- stock journals that issued the spares
  spares_cost   numeric(14,2) not null default 0,
  labour_cost   numeric(14,2) not null default 0,
  outside_cost  numeric(14,2) not null default 0,
  meter_at      numeric(14,1),
  created_at    timestamptz not null default now(),
  unique (company_id, number),
  check (finished_at is null or finished_at >= reported_at)
);
create index maint_job_machine on maint_job (machine_id, reported_at);
