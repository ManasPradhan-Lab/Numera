-- Numera 200: CA review checklist (CAR1). One row per thing a CA checks in a company: built-in checks are added on first open,
-- a CA or the owner can add more. The CA marks each Done or Needs Change with a comment; the team marks Fixed for a recheck.
create table if not exists ca_review_item (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  key         text,                                   -- built-in check key (null for items people add)
  area        text not null,                          -- Accounting, GST, TDS, Inventory, Reports ...
  screen      text,                                   -- screen code to open, e.g. TB01
  feature_id  text,                                   -- progress/features.json id, for the progress page's reviewed mark
  title       text not null,
  steps       text not null default '',              -- what to check
  expected    text not null default '',              -- what the result should be
  status      text not null default 'open' check (status in ('open', 'done', 'change', 'fixed')),
  comment     text,                                   -- latest comment
  reviewed_by uuid references app_user(id) on delete set null,
  reviewer    text,                                   -- name at the time of the mark
  reviewed_at timestamptz,
  history     jsonb not null default '[]',           -- every mark: {at, by, status, comment}
  sort        int not null default 0,
  built_in    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, key)
);
create index if not exists ca_review_item_company on ca_review_item (company_id, sort);
