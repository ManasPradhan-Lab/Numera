-- Numera 099: GST notice assistant (AI-20). A copy of the notice read by AI, and reply drafts for the CA to check.
create table if not exists gst_notice_paper (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  notice_id   uuid references gst_notice(id) on delete set null,
  file_name   text,
  mime        text not null,
  data        bytea not null,
  sha256      text not null,
  read        jsonb not null,               -- what the AI read: form, reference, dates, amounts, each point raised
  model       text,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, sha256)
);
create table if not exists gst_notice_draft (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  notice_id   uuid not null references gst_notice(id) on delete cascade,
  evidence    jsonb not null,               -- figures from the books and returns the draft was written from
  draft       jsonb not null,               -- points, position on each, documents, questions for the CA
  reply       text not null,                -- the reply letter, edited by the CA
  status      text not null default 'draft' check (status in ('draft', 'checked', 'filed')),
  model       text,
  checked_by  uuid references app_user(id) on delete set null,
  checked_at  timestamptz,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists gst_notice_draft_notice on gst_notice_draft(notice_id, created_at);
