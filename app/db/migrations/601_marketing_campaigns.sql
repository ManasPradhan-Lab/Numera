-- Marketing MKT-05 campaigns, MKT-06 tracking and attribution, MKT-07 automation journeys.

alter table mkt_setting add column approval_above int not null default 500 check (approval_above >= 0);   -- recipients above this need a second person's approval (0 = always)

create table mkt_campaign (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references company(id) on delete cascade,
  number           text not null,
  name             text not null,
  channel          text not null check (channel in ('email','sms','whatsapp')),
  template_id      uuid not null references mkt_template(id),
  template_b_id    uuid references mkt_template(id),           -- A/B test: second version
  ab_percent       int not null default 0 check (ab_percent between 0 and 50),   -- share of the audience that gets the test (half A, half B)
  ab_metric        text not null default 'open' check (ab_metric in ('open','click','read')),
  ab_hours         int not null default 4 check (ab_hours between 1 and 72),
  ab_winner        text check (ab_winner in ('A','B')),
  list_ids         uuid[] not null default '{}',
  exclude_list_ids uuid[] not null default '{}',
  provider_id      uuid references mkt_provider(id) on delete set null,
  promo            boolean not null default true,              -- marketing (consent, quiet hours, cap) or service message
  crm_campaign_id  uuid references crm_campaign(id) on delete set null,   -- leads from this CRM campaign count as its leads
  attribution_days int not null default 30 check (attribution_days between 1 and 180),
  other_cost       numeric(14,2) not null default 0 check (other_cost >= 0),   -- design, agency, data
  base_url         text,                                       -- where tracking and unsubscribe links point (set at launch)
  scheduled_at     timestamptz,
  status           text not null default 'draft' check (status in ('draft','waiting_approval','scheduled','sending','sent','cancelled','paused')),
  approved_by      uuid references app_user(id) on delete set null,
  approved_at      timestamptz,
  launched_by      uuid references app_user(id) on delete set null,
  launched_at      timestamptz,
  finished_at      timestamptz,
  note             text,
  created_by       uuid references app_user(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (company_id, number)
);
create index mkt_campaign_status on mkt_campaign (status) where status in ('scheduled','sending');

alter table mkt_message add column links jsonb not null default '[]';   -- tracked links of an email, in order
alter table mkt_message add constraint mkt_message_campaign_fk foreign key (campaign_id) references mkt_campaign(id) on delete cascade;
create index mkt_message_campaign on mkt_message (campaign_id, status) where campaign_id is not null;

create table mkt_click (
  id          bigserial primary key,
  message_id  uuid not null references mkt_message(id) on delete cascade,
  url         text not null,
  at          timestamptz not null default now()
);
create index mkt_click_message on mkt_click (message_id);

create table mkt_journey (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  name           text not null,
  trigger        text not null check (trigger in ('manual','lead_new','lead_stage','customer_new','tag_added','birthday','no_purchase','form','survey')),
  trigger_value  text,                                         -- stage, tag, days, form or survey id
  steps          jsonb not null default '[]',
  status         text not null default 'draft' check (status in ('draft','active','paused')),
  re_enter       boolean not null default false,
  provider_ids   jsonb not null default '{}',                  -- channel -> provider id (else default)
  activated_at   timestamptz,
  checked_at     timestamptz,
  created_by     uuid references app_user(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index mkt_journey_name on mkt_journey (company_id, lower(name));

create table mkt_journey_run (
  id           uuid primary key default gen_random_uuid(),
  journey_id   uuid not null references mkt_journey(id) on delete cascade,
  contact_id   uuid not null references mkt_contact(id) on delete cascade,
  step         int not null default 0,
  next_at      timestamptz not null default now(),
  status       text not null default 'active' check (status in ('active','done','exited','failed')),
  last_message_id uuid references mkt_message(id) on delete set null,
  log          jsonb not null default '[]',
  started_at   timestamptz not null default now(),
  ended_at     timestamptz
);
create index mkt_journey_run_due on mkt_journey_run (next_at) where status = 'active';
create index mkt_journey_run_contact on mkt_journey_run (journey_id, contact_id);
alter table mkt_message add constraint mkt_message_journey_fk foreign key (journey_id) references mkt_journey(id) on delete set null;
create unique index mkt_message_once on mkt_message (campaign_id, contact_id) where campaign_id is not null and not is_test;
