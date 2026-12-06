-- FA-01 asset register and FA-02 depreciation (Companies Act Schedule II and Income-tax blocks).
create table asset_class (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  code        text not null,
  name        text not null,
  life_years  numeric(5,2),                    -- Schedule II useful life; null = not depreciated (land)
  method      text not null default 'slm' check (method in ('slm','wdv')),
  residual_pct numeric(5,2) not null default 5,
  it_rate     numeric(5,2),                    -- Income-tax block rate; null = no tax depreciation
  ledger_id   uuid references ledger(id) on delete set null,   -- cost
  acc_ledger_id uuid references ledger(id) on delete set null, -- accumulated depreciation
  sort        int not null default 50,
  unique (company_id, code)
);

create table asset (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  code         text not null,
  name         text not null,
  class_id     uuid not null references asset_class(id) on delete cascade,
  location     text,
  branch_id    uuid references branch(id) on delete set null,
  cost_centre_id uuid references cost_centre(id) on delete set null,
  custodian_id uuid references employee(id) on delete set null,
  serial_no    text,
  supplier     text,
  bought_on    date not null,
  put_to_use   date not null,
  cost         numeric(14,2) not null check (cost > 0),
  residual     numeric(14,2) not null default 0,
  life_years   numeric(5,2),                   -- override of the class life
  opening_dep  numeric(14,2) not null default 0, -- depreciation before the books started in Numera
  disposal_dep numeric(14,2) not null default 0, -- depreciation for the part period up to sale
  voucher_id   uuid references voucher(id) on delete set null,
  status       text not null default 'active' check (status in ('active','disposed')),
  disposed_on  date,
  sale_value   numeric(14,2),
  disposal_voucher_id uuid references voucher(id) on delete set null,
  note         text,
  created_at   timestamptz not null default now(),
  unique (company_id, code)
);

create table asset_move (
  id         uuid primary key default gen_random_uuid(),
  asset_id   uuid not null references asset(id) on delete cascade,
  date       date not null,
  from_location text, to_location text,
  from_custodian uuid references employee(id) on delete set null, to_custodian uuid references employee(id) on delete set null,
  note       text,
  created_by uuid references app_user(id) on delete set null,
  created_at timestamptz not null default now()
);

create table depreciation_run (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  date_from  date not null,
  date_to    date not null,
  amount     numeric(14,2) not null,
  lines      jsonb not null,                   -- [{asset_id, amount}]
  voucher_id uuid references voucher(id) on delete set null,
  status     text not null default 'posted' check (status in ('posted','cancelled')),
  created_by uuid references app_user(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Income-tax block opening written-down value for a year (from the last return or tax audit report)
create table it_block_opening (
  company_id uuid not null references company(id) on delete cascade,
  rate       numeric(5,2) not null,
  year_start date not null,
  wdv        numeric(14,2) not null,
  primary key (company_id, rate, year_start)
);
