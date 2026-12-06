-- Numera 151: peer benchmarks (AI-23). Consent per company, and the shared pool of year figures.
-- The pool has no company id, name or amounts: the key is a one-way hash of company, year and the server's secret; turnover is a band.
create table if not exists benchmark_consent (
  company_id  uuid primary key references company(id) on delete cascade,
  given_by    uuid references app_user(id) on delete set null,
  given_at    timestamptz not null default now()
);
create table if not exists benchmark_pool (
  key         text primary key,
  industry    text not null,
  band        text not null,
  fy          text not null,
  metrics     jsonb not null,               -- sales_growth, gross_margin, net_margin, expense_ratio, debtor_days, creditor_days, inventory_days, current_ratio
  updated_at  timestamptz not null default now()
);
create index if not exists benchmark_pool_fy on benchmark_pool (fy, industry, band);
