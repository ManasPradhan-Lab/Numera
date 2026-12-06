-- Numera 045: the buyer's action in the GST Invoice Management System on each supplier document (no action = deemed accepted).
create table if not exists ims_action (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  gstin       text not null,
  doc_key     text not null,          -- kind|supplier GSTIN|normalised number
  period      text not null check (period ~ '^\d{4}-\d{2}$'),
  action      text not null check (action in ('accept','reject','pending')),
  reason      text,
  updated_by  uuid references app_user(id) on delete set null,
  updated_at  timestamptz not null default now(),
  unique (company_id, gstin, doc_key)
);
