-- SAL-11 Invoice print templates: layout choices, logo and signature image, footer and terms; one default per company,
-- and a template chosen for particular customers. Used by the printed invoice and the PDF (emailed or signed).
create table print_template (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  is_default  boolean not null default false,
  layout      jsonb not null default '{}',
  logo        bytea,
  logo_type   text check (logo_type in ('image/png','image/jpeg')),
  signature   bytea,
  signature_type text check (signature_type in ('image/png','image/jpeg')),
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, name)
);
create unique index print_template_default on print_template (company_id) where is_default;

create table print_template_party (
  ledger_id   uuid primary key references ledger(id) on delete cascade,
  template_id uuid not null references print_template(id) on delete cascade,
  company_id  uuid not null references company(id) on delete cascade
);
create index print_template_party_t on print_template_party (template_id);
