-- Numera 040: GSTR-2B statements downloaded from the GST portal and uploaded per GSTIN and month, for matching with purchase bills.
create table if not exists gstr2b (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  gstin       text not null,
  period      text not null check (period ~ '^\d{4}-\d{2}$'),
  docs        jsonb not null,
  file_name   text,
  uploaded_by uuid references app_user(id) on delete set null,
  uploaded_at timestamptz not null default now(),
  unique (company_id, gstin, period)
);
