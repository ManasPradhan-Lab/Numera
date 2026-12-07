-- CST-01..03 Costing and MIS: standard cost per product (material, labour, overhead) for variance analysis against production,
-- and the monthly board MIS pack (figures kept as they were when the pack was made, with management commentary).
create table std_cost (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  item_id     uuid not null references item(id) on delete cascade,
  from_date   date not null,
  lines       jsonb not null default '[]',         -- standard material per unit: [{item_id, item, qty, rate}]
  material    numeric(18,4) not null default 0,    -- per unit
  labour      numeric(18,4) not null default 0,
  overhead    numeric(18,4) not null default 0,
  note        text,
  created_at  timestamptz not null default now(),
  unique (company_id, item_id, from_date),
  check (material >= 0 and labour >= 0 and overhead >= 0)
);

create table mis_pack (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  month        text not null check (month ~ '^\d{4}-\d{2}$'),
  budget_id    uuid references budget(id) on delete set null,
  figures      jsonb not null,
  commentary   text,
  status       text not null default 'draft' check (status in ('draft','final')),
  finalised_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (company_id, month)
);
