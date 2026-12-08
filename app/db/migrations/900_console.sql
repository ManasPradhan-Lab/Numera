-- CON-01..08 Console: the vendor's own admin portal above every customer account (tenant).
-- Customers (tenants) with status and contact, subscriptions (plan, dates, limits; no prices yet), trials, demos,
-- module activation per company, and a log of every console action.

-- Who may open the Console: a Numera staff sign-in (admin can change everything, support can only look).
alter table app_user add column console_role text check (console_role in ('admin','support'));
update app_user set console_role = 'admin' where email = 'demo@numera.local';

-- A customer account
alter table tenant
  add column status        text not null default 'active' check (status in ('active','suspended','closed')),
  add column account_type  text not null default 'customer' check (account_type in ('customer','trial','demo','internal')),
  add column contact_name  text,
  add column contact_email text,
  add column contact_phone text,
  add column city          text,
  add column notes         text,
  add column created_by    uuid references app_user(id) on delete set null;

-- Plans: a name, the modules that come with it, and limits. Prices are left for later (Manas, 8 Dec 2026).
create table console_plan (
  code          text primary key check (code ~ '^[A-Z0-9_]{2,20}$'),
  name          text not null,
  description   text,
  modules       text[] not null default '{}',     -- module keys of shared/modules.ts; '*' = every module, also ones added later
  max_companies int check (max_companies is null or max_companies > 0),
  max_users     int check (max_users is null or max_users > 0),
  trial_days    int not null default 14 check (trial_days between 1 and 90),
  active        boolean not null default true,
  sort          int not null default 0,
  created_at    timestamptz not null default now()
);
insert into console_plan (code, name, description, modules, max_companies, max_users, sort) values
  ('ACCOUNTING', 'Accounting', 'Books, GST, TDS, billing and stock', '{banking,gst,compliance,tds,planning,assets,sales,purchase,inventory}', 1, 3, 1),
  ('ACC_HRMS', 'Accounting and HRMS', 'Accounting plus people, attendance, payroll and claims', '{banking,gst,compliance,tds,planning,assets,sales,purchase,inventory,hrms,payroll,claims}', 2, 10, 2),
  ('TRADING', 'Trading and Distribution', 'For traders and distributors: dealers, van sales, warehouse, vendors', '{banking,gst,compliance,tds,planning,assets,sales,pos,crm,dealers,fieldsales,purchase,sourcing,vendors,inventory,gate,warehouse,logistics,hrms,payroll,claims}', 3, 25, 3),
  ('MANUFACTURING', 'Manufacturing', 'Production, quality, maintenance, costing and the rest', '{banking,gst,compliance,tds,planning,assets,sales,crm,dealers,service,exim,purchase,sourcing,vendors,inventory,gate,warehouse,logistics,manufacturing,quality,maintenance,shopfloor,treasury,costing,capex,audit,secretarial,documents,hrms,payroll,claims}', 5, 100, 4),
  ('ENTERPRISE', 'Enterprise', 'Every module, including ones added later', '{*}', null, null, 5);

-- Subscriptions: one row per period of a plan. The current one is the latest not ended.
create table console_subscription (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references tenant(id) on delete cascade,
  plan_code     text not null references console_plan(code),
  kind          text not null check (kind in ('paid','trial','demo','free')),
  status        text not null default 'active' check (status in ('active','expired','cancelled','converted')),
  starts_on     date not null default current_date,
  ends_on       date,                                   -- null = no end (renews by hand)
  max_companies int,
  max_users     int,
  notes         text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  closed_at     timestamptz,
  check (ends_on is null or ends_on >= starts_on)
);
create index console_subscription_tenant on console_subscription (tenant_id, created_at desc);

-- Module activation per company. No row = on.
create table company_module (
  company_id  uuid not null references company(id) on delete cascade,
  module_key  text not null check (module_key ~ '^[a-z]{2,20}$'),
  enabled     boolean not null,
  changed_by  uuid references app_user(id) on delete set null,
  changed_at  timestamptz not null default now(),
  primary key (company_id, module_key)
);

-- Demos: a copy of a ready company for a prospect, with its own sign-in and an end date; can be reset to the copy.
alter table company add column is_demo_source boolean not null default false;
create table demo_account (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null unique references tenant(id) on delete cascade,
  source_company  uuid references company(id) on delete set null,
  prospect        text not null,
  email           citext not null,
  expires_on      date not null,
  last_reset_at   timestamptz,
  resets          int not null default 0,
  created_by      uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now()
);

-- Every console action: who, when, which customer or company, and what.
create table console_log (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  admin_id    uuid references app_user(id) on delete set null,
  admin_email text,
  action      text not null,
  tenant_id   uuid references tenant(id) on delete set null,
  company_id  uuid references company(id) on delete set null,
  detail      jsonb
);
create index console_log_at on console_log (at desc);
