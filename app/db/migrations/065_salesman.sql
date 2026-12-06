-- SAL-12 Salesmen, beats (routes) and commission.
create table salesman (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  name           text not null,
  phone          text,
  commission_pct numeric(6,3) not null default 0 check (commission_pct >= 0 and commission_pct <= 50),
  basis          text not null default 'billed' check (basis in ('billed', 'collected')),   -- commission on sales billed, or on money collected
  ledger_id      uuid references ledger(id),          -- where commission payable is credited (made when first posted)
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);
create unique index salesman_name on salesman (company_id, lower(name));

create table beat (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  salesman_id uuid references salesman(id),
  days        text[] not null default '{}',            -- mon..sun: days the route is visited
  is_active   boolean not null default true
);
create unique index beat_name on beat (company_id, lower(name));

alter table ledger add column if not exists salesman_id uuid references salesman(id),
                   add column if not exists beat_id uuid references beat(id);
alter table voucher add column if not exists salesman_id uuid references salesman(id);
create index if not exists voucher_salesman on voucher (salesman_id) where salesman_id is not null;

-- commission posted for a salesman and period, so the same period is not paid twice
create table commission_run (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  salesman_id uuid not null references salesman(id),
  date_from   date not null,
  date_to     date not null,
  amount      numeric(18,2) not null,
  voucher_id  uuid references voucher(id),
  created_at  timestamptz not null default now()
);
