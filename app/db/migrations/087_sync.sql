-- Numera 087: EDN-05 optional cloud copy for the desktop edition. The owner of a cloud company makes a sync key; a desktop
-- with that key uploads its company backup, encrypted on the desktop with a key derived from the sync key. The cloud keeps
-- only a hash of the key, so it cannot read the copies. A new computer with the key can fetch the latest copy and restore it.
create table if not exists sync_key (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  label       text not null,
  token_hash  text not null unique,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  last_seen   timestamptz
);
create table if not exists sync_snapshot (
  id           uuid primary key default gen_random_uuid(),
  key_id       uuid not null references sync_key(id) on delete cascade,
  company_id   uuid not null references company(id) on delete cascade,
  size         integer not null,
  sha256       text not null,
  data         bytea not null,
  source_name  text,
  device       text,
  made_at      timestamptz,
  uploaded_at  timestamptz not null default now()
);
create index if not exists sync_snapshot_key on sync_snapshot (key_id, uploaded_at desc);
