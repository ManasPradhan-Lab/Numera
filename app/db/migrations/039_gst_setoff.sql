-- Numera 039: the set-off journal posted for a GSTIN and month from GSTR-3B (output tax paid from input tax credit, the rest to GST Payable for cash).
create table if not exists gst_setoff (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  gstin       text not null,
  period      text not null check (period ~ '^\d{4}-\d{2}$'),
  voucher_id  uuid not null references voucher(id) on delete cascade,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists gst_setoff_company on gst_setoff (company_id, gstin, period);
