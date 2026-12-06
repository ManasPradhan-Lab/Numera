-- Numera 085: SAL-14 digital signature on invoices. The company's signing certificate (.pfx) is kept encrypted; its password
-- is never stored and is asked for at signing. Each signed PDF is recorded by its SHA-256 so a copy can be checked later.
create table if not exists company_dsc (
  company_id  uuid primary key references company(id) on delete cascade,
  subject     text not null,
  org         text,
  issuer      text not null,
  serial      text not null,
  valid_from  timestamptz not null,
  valid_to    timestamptz not null,
  self_signed boolean not null default false,
  p12         bytea not null,
  uploaded_by uuid references app_user(id) on delete set null,
  uploaded_at timestamptz not null default now()
);
create table if not exists signed_doc (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  voucher_id uuid references voucher(id) on delete set null,
  number     text not null,
  sha256     text not null,
  signer     text not null,
  signed_at  timestamptz not null default now(),
  signed_by  uuid references app_user(id) on delete set null
);
create index if not exists signed_doc_hash on signed_doc (sha256);
