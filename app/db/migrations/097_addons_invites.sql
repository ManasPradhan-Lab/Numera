-- PLT-19 Add-ons: packaged extensions (custom fields + saved reports) installed per company, from the catalogue or a file.
create table if not exists addon_install (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  addon_key    text not null check (addon_key ~ '^[a-z][a-z0-9_]{1,40}$'),
  name         text not null,
  version      text not null default '1',
  source       text not null default 'catalogue' check (source in ('catalogue', 'file')),
  manifest     jsonb not null,
  created      jsonb not null default '{}'::jsonb,   -- {fields: [ids], reports: [ids]} made by this install
  installed_by uuid references app_user(id) on delete set null,
  installed_at timestamptz not null default now(),
  unique (company_id, addon_key)
);

-- PLT-13 follow-up (UX-26): giving an existing login access to a company is an invitation that login accepts from My Clients.
create table if not exists company_invite (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  user_id     uuid not null references app_user(id) on delete cascade,
  role_id     uuid not null references role(id),
  invited_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, user_id)
);
