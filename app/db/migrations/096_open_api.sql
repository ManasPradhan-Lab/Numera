-- PLT-08 Open API and integrations: API keys (token kept only as a hash, read or write scope, acting as the user who made
-- the key) and outgoing webhooks (signed JSON for business events, queued in the same transaction, retried with back-off).
create table api_key (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  user_id     uuid not null references app_user(id) on delete cascade,
  name        text not null,
  prefix      text not null,                 -- first characters, to tell keys apart
  token_hash  text not null unique,
  scope       text not null default 'read' check (scope in ('read','write')),
  last_used_at timestamptz,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);

create table webhook (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  url         text not null,
  events      text[] not null,
  secret      text not null,
  active      boolean not null default true,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table webhook_delivery (
  id          uuid primary key default gen_random_uuid(),
  webhook_id  uuid not null references webhook(id) on delete cascade,
  event       text not null,
  payload     jsonb not null,
  status      text not null default 'pending' check (status in ('pending','sent','failed')),
  attempts    int not null default 0,
  next_at     timestamptz not null default now(),
  http_status int,
  error       text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
create index webhook_delivery_due on webhook_delivery (next_at) where status = 'pending';
