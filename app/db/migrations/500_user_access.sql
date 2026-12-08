-- Numera 500: user and permission management (USR-01..05).
-- Permission profiles narrow what a system role (owner, accountant, sales, ...) may do, per menu module or group
-- and per action (v view, c create, e edit, d delete/cancel, a approve, x export). A user's user_company row keeps
-- the system role (role_id, used by every existing check) and may point at a profile that narrows it further.
create table if not exists access_profile (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenant(id) on delete cascade,
  name        text not null,
  description text,
  base_role   text not null check (base_role in ('accountant','ca_reviewer','sales','purchase','store','viewer','guard','employee')),
  perms       jsonb not null default '{}'::jsonb,    -- {"Accounting": "vce", "Accounting/Banking": "v", ...}
  active      boolean not null default true,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (tenant_id, name)
);

alter table user_company add column if not exists profile_id uuid references access_profile(id) on delete set null;
alter table user_company add column if not exists access_to  date;       -- access to this company ends after this day (auditors, temps)
alter table user_company add column if not exists back_days  int check (back_days is null or back_days between 0 and 3650);  -- may not enter dates older than this
alter table company_invite add column if not exists profile_id uuid references access_profile(id) on delete set null;
alter table company_invite add column if not exists access_to  date;

-- Login-level settings of a user (kept by the business the login belongs to)
create table if not exists user_setting (
  user_id       uuid primary key references app_user(id) on delete cascade,
  designation   text,
  department    text,
  employee_code text,
  language      text not null default 'en' check (language in ('en','hi')),
  home_code     text,                                -- screen opened after sign-in, e.g. SI01
  user_type     text not null default 'staff' check (user_type in ('staff','service','temporary')),
  valid_from    date,
  valid_to      date,
  login_from    time,                                -- India time
  login_to      time,
  login_days    text not null default '1234567' check (login_days ~ '^[1-7]{0,7}$'),   -- 1 = Monday
  ip_allow      text,                                -- comma list: exact addresses or prefixes ending in '.'
  must_change   boolean not null default false,
  notes         text,
  updated_at    timestamptz not null default now()
);
