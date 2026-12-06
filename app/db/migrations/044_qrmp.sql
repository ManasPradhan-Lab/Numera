-- Numera 044: QRMP monthly tax deposits (PMT-06) for the first two months of a quarter; each is a payment voucher into the electronic cash ledger.
create table if not exists gst_pmt06 (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  gstin       text not null,
  period      text not null check (period ~ '^\d{4}-\d{2}$'),
  method      text not null check (method in ('fixed','self')),
  igst        numeric(18,2) not null default 0,
  cgst        numeric(18,2) not null default 0,
  sgst        numeric(18,2) not null default 0,
  cess        numeric(18,2) not null default 0,
  voucher_id  uuid not null references voucher(id) on delete cascade,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists gst_pmt06_company on gst_pmt06 (company_id, gstin, period);
