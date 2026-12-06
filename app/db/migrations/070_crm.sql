-- CRM-01 Leads and follow-ups, CRM-02 Sales pipeline, CRM-03 Quote-to-order conversion.
create table lead (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  name            text not null,                 -- contact person
  firm            text,
  phone           text,
  email           text,
  city            text,
  source          text,                          -- walk-in, referral, website, IndiaMART, exhibition ...
  need            text,                          -- what they asked for
  value           numeric(18,2) check (value is null or value >= 0),   -- expected deal value
  stage           text not null default 'new' check (stage in ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost')),
  salesman_id     uuid references salesman(id),
  next_follow_up  date,
  lost_reason     text,
  ledger_id       uuid references ledger(id),    -- the customer, once made
  quote_id        uuid references trade_doc(id), -- the quotation sent
  closed_on       date,
  created_by      uuid references app_user(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index lead_company_stage on lead (company_id, stage);

create table lead_activity (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references lead(id) on delete cascade,
  at          timestamptz not null default now(),
  kind        text not null check (kind in ('call', 'visit', 'email', 'whatsapp', 'meeting', 'note', 'stage')),
  text        text not null,
  user_id     uuid references app_user(id)
);
create index lead_activity_lead on lead_activity (lead_id, at desc);
