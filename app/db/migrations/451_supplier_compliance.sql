-- Numera 451: VMS-02 supplier compliance and risk.
-- Categories per supplier (approved vendor list), yearly re-KYC reviews, documents asked of a supplier (it uploads them
-- from its portal login), GSTIN status as last checked on the GST portal (entered by hand until a GSP is connected) and a
-- risk rating that Numera works out with reasons, which a person can override with a note.
create table if not exists supplier_category (
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) on delete cascade,
  category    text not null,
  approved    boolean not null default true,     -- on the approved vendor list for this category
  added_at    timestamptz not null default now(),
  primary key (company_id, ledger_id, category)
);
create index if not exists supplier_category_cat on supplier_category (company_id, category);

create table if not exists vms_kyc_review (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) on delete cascade,
  reviewed_on date not null,
  outcome     text not null check (outcome in ('ok','issues','blocked')),
  note        text,
  next_due    date not null,
  by_user     uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists vms_kyc_review_ledger on vms_kyc_review (company_id, ledger_id, reviewed_on desc);

create table if not exists vms_doc_request (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) on delete cascade,
  kind        text not null check (kind in ('gst','pan','cheque','msme','agreement','iso','other')),
  note        text,
  status      text not null default 'open' check (status in ('open','received','cancelled')),
  doc_id      uuid references vendor_doc(id) on delete set null,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index if not exists vms_doc_request_open on vms_doc_request (company_id, ledger_id, status);

create table if not exists vms_supplier_risk (
  company_id      uuid not null references company(id) on delete cascade,
  ledger_id       uuid not null references ledger(id) on delete cascade,
  gstin_status    text check (gstin_status in ('active','suspended','cancelled')),
  gstin_checked_on date,
  rating_override text check (rating_override in ('low','medium','high')),
  override_note   text,
  updated_by      uuid references app_user(id) on delete set null,
  updated_at      timestamptz not null default now(),
  primary key (company_id, ledger_id)
);
