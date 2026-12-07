-- Numera 250: the phone app feels native (EDN-03).
-- Web push: one VAPID key pair for this server (made on first use, free: no paid push service), and each phone or browser that said yes.
create table if not exists push_vapid (
  id          int primary key default 1 check (id = 1),
  public_key  text not null,                -- base64url of the raw P-256 point (65 bytes), given to browsers
  private_jwk jsonb not null,               -- never leaves the server
  created_at  timestamptz not null default now()
);
create table if not exists push_subscription (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references app_user(id) on delete cascade,
  company_id  uuid references company(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  device      text,
  created_at  timestamptz not null default now(),
  last_ok     timestamptz,
  fails       int not null default 0
);
create index if not exists push_subscription_user on push_subscription (user_id);

-- Offline queue: an entry made without signal is sent later with a key; a second send with the same key gets the first answer
-- instead of saving the entry twice.
create table if not exists client_request (
  user_id     uuid not null references app_user(id) on delete cascade,
  key         text not null,
  method      text not null,
  url         text not null,
  status      int,                          -- null while the first send is still being worked on
  response    text,
  created_at  timestamptz not null default now(),
  primary key (user_id, key)
);
create index if not exists client_request_old on client_request (created_at);
