-- Numera 006: sign-in sessions and login history

create table app_session (
  id           uuid primary key default gen_random_uuid(),
  token_hash   text not null unique,          -- sha256 of the cookie token; the token itself is never stored
  user_id      uuid not null references app_user(id) on delete cascade,
  company_id   uuid references company(id) on delete set null,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  ip           text,
  user_agent   text,
  revoked_at   timestamptz
);
create index app_session_user on app_session (user_id);

create table login_event (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  email     citext not null,
  user_id   uuid references app_user(id) on delete set null,
  ok        boolean not null,
  reason    text,                              -- bad_password, locked, unknown_user, disabled
  ip        text
);
create index login_event_email_at on login_event (email, at desc);

alter table app_user add column password_changed_at timestamptz;
