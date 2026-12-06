-- Numera 001: platform tables (tenants, users, roles, companies, settings, audit)
-- Every business table carries company_id so one database serves many companies.

create extension if not exists citext;

-- A subscriber account (a business owner, or later a CA firm with many clients)
create table tenant (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  kind         text not null default 'business' check (kind in ('business','ca_firm')),
  created_at   timestamptz not null default now()
);

create table app_user (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references tenant(id) on delete cascade,
  email           citext not null unique,
  name            text not null,
  phone           text,
  password_hash   text,                       -- argon2/scrypt hash, never plain text
  status          text not null default 'active' check (status in ('active','invited','locked','disabled')),
  failed_logins   int not null default 0,     -- lockout after repeated failures (feature: password policy)
  last_login_at   timestamptz,
  created_at      timestamptz not null default now()
);

-- Roles: system roles have tenant_id null; tenants can add their own later
create table role (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid references tenant(id) on delete cascade,
  code         text not null,
  name         text not null,
  description  text,
  permissions  jsonb not null default '{}'::jsonb,  -- {"acc.voucher": "edit", "rep.*": "view", ...}
  unique nulls not distinct (tenant_id, code)
);

create table company (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references tenant(id) on delete cascade,
  name           text not null,
  legal_name     text,
  constitution   text not null default 'proprietor'
                 check (constitution in ('proprietor','partnership','llp','pvt_ltd','public_ltd','opc','huf','trust','society','aop')),
  industry       text check (industry in ('trade','mfg','svc','retail')),
  sub_industry   text,
  pan            text check (pan is null or pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  cin            text,
  llpin          text,
  state_code     char(2),
  address        jsonb not null default '{}'::jsonb,
  phone          text,
  email          text,
  base_currency  char(3) not null default 'INR',
  fy_start_month int not null default 4 check (fy_start_month between 1 and 12),
  books_from     date not null,
  created_at     timestamptz not null default now()
);

create table user_company (
  user_id     uuid not null references app_user(id) on delete cascade,
  company_id  uuid not null references company(id) on delete cascade,
  role_id     uuid not null references role(id),
  primary key (user_id, company_id)
);

-- GST registrations (a company can hold several GSTINs, one per state or more)
create table gst_registration (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  gstin        text not null check (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  state_code   char(2) not null,
  reg_type     text not null default 'regular'
               check (reg_type in ('regular','composition','sez_unit','sez_developer','isd','tds','tcs','casual','nrtp')),
  legal_name   text,
  trade_name   text,
  return_freq  text not null default 'monthly' check (return_freq in ('monthly','qrmp')),
  einvoice_on  boolean not null default false,
  valid_from   date not null,
  valid_to     date,
  unique (company_id, gstin)
);

create table branch (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references company(id) on delete cascade,
  code                text not null,
  name                text not null,
  state_code          char(2),
  gst_registration_id uuid references gst_registration(id),
  address             jsonb not null default '{}'::jsonb,
  is_head_office      boolean not null default false,
  unique (company_id, code)
);

create table fiscal_year (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  label        text not null,                 -- e.g. FY 2026-27
  starts_on    date not null,
  ends_on      date not null,
  status       text not null default 'open' check (status in ('open','closed')),
  check (ends_on > starts_on),
  unique (company_id, starts_on)
);

-- Company settings: one row per key, value as JSON. Defaults come from setting_default.
create table setting_default (
  key          text primary key,
  value        jsonb not null,
  section      text not null,
  label        text not null,
  help         text
);

create table company_setting (
  company_id   uuid not null references company(id) on delete cascade,
  key          text not null references setting_default(key),
  value        jsonb not null,
  updated_at   timestamptz not null default now(),
  updated_by   uuid references app_user(id),
  primary key (company_id, key)
);

-- Audit trail (MCA edit log): append-only, kept 8 years, cannot be switched off
create table audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  tenant_id   uuid,
  company_id  uuid,
  user_id     uuid,
  entity      text not null,
  entity_id   text not null,
  action      text not null check (action in ('insert','update','delete','post','cancel','login','export')),
  before      jsonb,
  after       jsonb
);
create index audit_log_company_at on audit_log (company_id, at desc);

create or replace function audit_log_block_change() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only (edit log cannot be changed or deleted)';
end $$;
create trigger audit_log_no_update before update or delete on audit_log
  for each row execute function audit_log_block_change();
