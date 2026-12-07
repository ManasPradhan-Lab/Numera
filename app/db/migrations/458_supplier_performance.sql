-- VMS-09 Supplier performance: corrective action requests (SCAR) the supplier answers from its portal login,
-- and announcements shown to suppliers. The scorecard itself is worked out from POs, GRNs, quality checks and bills.
create table if not exists vms_scar (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,
  ledger_id    uuid not null references ledger(id) on delete cascade,
  title        text not null,
  issue        text not null,
  source       text not null default 'manual' check (source in ('manual','quality','delivery','price')),
  ref          text,
  due_on       date not null,
  status       text not null default 'open' check (status in ('open','responded','closed')),
  root_cause   text,
  action       text,
  action_by    date,
  responded_at timestamptz,
  responded_by text,
  rounds       int not null default 0,
  close_note   text,
  closed_by    uuid references app_user(id) on delete set null,
  closed_at    timestamptz,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (company_id, number)
);

create table if not exists vms_announcement (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  title        text not null,
  body         text not null,
  category     text,                            -- only suppliers approved in this category; empty = all
  from_on      date not null,
  to_on        date not null,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  check (to_on >= from_on)
);
create table if not exists vms_announcement_read (
  announcement_id uuid not null references vms_announcement(id) on delete cascade,
  ledger_id       uuid not null references ledger(id) on delete cascade,
  read_at         timestamptz not null default now(),
  primary key (announcement_id, ledger_id)
);
