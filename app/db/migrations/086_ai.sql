-- Numera 086: AI helpers on the Claude API (Manas approved the paid AI service, 6 Dec 2026).
-- ai_draft: what the AI read from a bill photo, a typed or spoken order, or a page of paper books, and the entries it proposes.
-- Nothing reaches the books until a person posts the draft, except bills from a trusted supplier when the owner allows it (AI-02).
create table if not exists ai_draft (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  kind            text not null check (kind in ('bill','invoice','book')),
  status          text not null default 'review' check (status in ('review','posted','discarded')),
  auto_posted     boolean not null default false,
  source_name     text,
  source_mime     text,
  source_sha256   text,
  prompt          text,
  read            jsonb not null default '{}',
  body            jsonb not null default '{}',
  problems        jsonb not null default '[]',
  party_ledger_id uuid references ledger(id) on delete set null,
  voucher_ids     uuid[] not null default '{}',
  edited          boolean not null default false,
  model           text,
  input_tokens    integer not null default 0,
  output_tokens   integer not null default 0,
  created_by      uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now(),
  posted_by       uuid references app_user(id) on delete set null,
  posted_at       timestamptz
);
create index if not exists ai_draft_list on ai_draft (company_id, status, created_at desc);
create unique index if not exists ai_draft_same_file on ai_draft (company_id, source_sha256) where status <> 'discarded' and source_sha256 is not null;

-- Every call to the AI service, for the monthly usage figure and the cap.
create table if not exists ai_usage (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  user_id       uuid references app_user(id) on delete set null,
  feature       text not null,
  model         text not null,
  input_tokens  integer not null default 0,
  output_tokens integer not null default 0,
  ok            boolean not null default true,
  at            timestamptz not null default now()
);
create index if not exists ai_usage_month on ai_usage (company_id, at);

-- AI-03/19 questions asked about the books, with the answer and the entries it rests on.
create table if not exists ai_question (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  user_id    uuid references app_user(id) on delete set null,
  question   text not null,
  answer     text,
  sources    jsonb not null default '[]',
  at         timestamptz not null default now()
);
create index if not exists ai_question_user on ai_question (company_id, user_id, at desc);

insert into setting_default (key, value, section, label, help) values
('ai.on','true','AI','AI helpers on','Bill scanning, invoice from a prompt, paper-book reading and questions about the books (uses the Claude API key in .env)'),
('ai.trust_after','5','AI','Trust a supplier after (bills)','After this many bills from a supplier were read and posted with no correction, their next AI-read bills post without review'),
('ai.auto_post','true','AI','Post bills from trusted suppliers automatically','Turn off to review every AI-read bill'),
('ai.monthly_tokens','3000000','AI','Monthly AI limit (tokens)','AI features stop for the month when this many tokens are used; 0 = no limit')
on conflict (key) do nothing;
update setting_default set editable = true where key in ('ai.on','ai.trust_after','ai.auto_post','ai.monthly_tokens');
