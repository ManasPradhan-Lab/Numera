-- Marketing MKT-08 surveys and NPS, MKT-09 sign-up forms (double opt-in). MKT-10 dashboard reads existing tables.

create table mkt_survey (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  name           text not null,
  kind           text not null default 'nps' check (kind in ('nps','csat','custom')),
  title          text not null,
  intro          text,
  thanks         text,
  questions      jsonb not null default '[]',   -- [{id, type: nps|rating|choice|multi|text, text, options, required}]
  status         text not null default 'draft' check (status in ('draft','open','closed')),
  token          text not null default replace(gen_random_uuid()::text, '-', ''),
  closes_on      date,
  tag_answered   text,                           -- tag given to people who answer
  detractor_task boolean not null default true,  -- NPS 0-6 or rating 1-2: a CRM call task (CRM on, lead or customer)
  created_by     uuid references app_user(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index mkt_survey_token on mkt_survey (token);
create unique index mkt_survey_name on mkt_survey (company_id, lower(name));

create table mkt_survey_answer (
  id          uuid primary key default gen_random_uuid(),
  survey_id   uuid not null references mkt_survey(id) on delete cascade,
  contact_id  uuid references mkt_contact(id) on delete set null,
  answers     jsonb not null default '{}',       -- question id -> value
  score       int,                               -- the NPS (0-10) or first rating (1-5) answer
  comment     text,
  ip_hash     text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index mkt_survey_answer_once on mkt_survey_answer (survey_id, contact_id) where contact_id is not null;
create index mkt_survey_answer_survey on mkt_survey_answer (survey_id, created_at);

create table mkt_form (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  name          text not null,
  title         text not null,
  intro         text,
  thanks        text,
  fields        jsonb not null default '[]',     -- [{key: name|email|phone|firm|city|birthday|note, label, required}]
  consents      jsonb not null default '[]',     -- channels offered as tick boxes: email, sms, whatsapp
  consent_text  text,
  list_id       uuid references mkt_list(id) on delete set null,
  tags          text[] not null default '{}',
  double_optin  boolean not null default true,
  status        text not null default 'open' check (status in ('open','closed')),
  token         text not null default replace(gen_random_uuid()::text, '-', ''),
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index mkt_form_token on mkt_form (token);
create unique index mkt_form_name on mkt_form (company_id, lower(name));

create table mkt_form_entry (
  id             uuid primary key default gen_random_uuid(),
  form_id        uuid not null references mkt_form(id) on delete cascade,
  contact_id     uuid references mkt_contact(id) on delete set null,
  data           jsonb not null default '{}',
  consents       text[] not null default '{}',
  confirm_token  text,
  confirmed_at   timestamptz,
  ip_hash        text,
  created_at     timestamptz not null default now()
);
create unique index mkt_form_entry_confirm on mkt_form_entry (confirm_token) where confirm_token is not null;
create index mkt_form_entry_form on mkt_form_entry (form_id, created_at);
