-- Numera 052: TDS and TCS deposited to the government (challan), linked to the entries it pays, for the quarterly statements (TDS-03).
create table if not exists tds_challan (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  kind        text not null check (kind in ('tds','tcs')),
  month       text not null check (month ~ '^\d{4}-\d{2}$'),   -- month the tax was deducted or collected
  paid_on     date not null,
  bsr_code    text not null check (bsr_code ~ '^\d{7}$'),
  challan_no  text not null check (challan_no ~ '^\d{5}$'),
  tax         numeric(16,2) not null,
  interest    numeric(16,2) not null default 0,
  fee         numeric(16,2) not null default 0,
  voucher_id  uuid references voucher(id) on delete set null,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, bsr_code, paid_on, challan_no)
);
alter table tds_entry add column if not exists challan_id uuid references tds_challan(id) on delete set null;
