-- Numera 098: PUR-07 vendor portal and PUR-08 vendor management.
-- A supplier opens a private link (portal_link, as for customers) to see purchase orders, bills booked, payments and what is
-- still owed, and uploads its invoices and documents. The business keeps an onboarding status and documents per supplier.
create table if not exists vendor_profile (
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade,
  status       text not null default 'new' check (status in ('new','documents','approved','blocked')),
  category     text,
  contact_name text,
  notes        text,
  blocked_reason text,
  approved_by  uuid references app_user(id) on delete set null,
  approved_at  timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (company_id, ledger_id)
);

create table if not exists vendor_doc (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) on delete cascade,
  kind        text not null check (kind in ('gst','pan','cheque','msme','agreement','iso','other')),
  file_name   text not null,
  mime        text not null check (mime in ('application/pdf','image/jpeg','image/png','image/webp')),
  size        integer not null check (size > 0 and size <= 5242880),
  data        bytea not null,
  expires_on  date,
  source      text not null default 'staff' check (source in ('staff','vendor')),
  verified    boolean not null default false,
  uploaded_by uuid references app_user(id) on delete set null,
  uploaded_at timestamptz not null default now()
);
create index if not exists vendor_doc_ledger on vendor_doc (company_id, ledger_id);

create table if not exists vendor_upload (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) on delete cascade,
  link_id     uuid references portal_link(id) on delete set null,
  po_id       uuid references trade_doc(id) on delete set null,
  bill_no     text not null,
  bill_date   date not null,
  amount      numeric(16,2) not null check (amount > 0),
  file_name   text not null,
  mime        text not null check (mime in ('application/pdf','image/jpeg','image/png','image/webp')),
  size        integer not null check (size > 0 and size <= 5242880),
  data        bytea not null,
  note        text,
  status      text not null default 'new' check (status in ('new','booked','rejected')),
  reason      text,
  voucher_id  uuid references voucher(id) on delete set null,
  draft_id    uuid,
  checked_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, ledger_id, bill_no)
);
create index if not exists vendor_upload_open on vendor_upload (company_id, status);
