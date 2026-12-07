-- DOC-01 Document vault with expiry; DOC-02 document approvals and sign-off.
create table doc_item (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,
  title         text not null,
  category      text not null check (category in ('contract','licence','certificate','registration','insurance','policy','agreement','statutory','other')),
  party         text,
  ref_no        text,
  issued_on     date,
  expires_on    date,
  remind_days   int not null default 30 check (remind_days between 0 and 365),
  renewal_owner text,
  confidential  boolean not null default false,
  tags          text[] not null default '{}',
  status        text not null default 'active' check (status in ('active','archived')),
  note          text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, number),
  check (expires_on is null or issued_on is null or expires_on >= issued_on)
);
create index doc_item_expiry on doc_item (company_id, expires_on) where status = 'active';

create table doc_version (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references doc_item(id) on delete cascade,
  version      int not null,
  file_name    text not null,
  mime         text not null,
  size         int not null,
  sha256       text not null,
  data         bytea not null,
  note         text,
  uploaded_by  uuid references app_user(id) on delete set null,
  uploaded_at  timestamptz not null default now(),
  unique (document_id, version)
);

create table doc_approval (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  document_id   uuid not null references doc_item(id) on delete cascade,
  number        text not null,
  version       int not null,
  sha256        text not null,
  purpose       text,
  steps         jsonb not null,          -- [{user_id, name, decision: null|approved|rejected, at, note}]
  step          int not null default 0,
  status        text not null default 'pending' check (status in ('pending','approved','rejected','recalled','superseded')),
  requested_by  uuid references app_user(id) on delete set null,
  requested_at  timestamptz not null default now(),
  done_at       timestamptz,
  unique (company_id, number)
);
create index doc_approval_doc on doc_approval (document_id);
