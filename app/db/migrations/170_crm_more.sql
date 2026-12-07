-- CRM-04..07 Full CRM on top of leads and pipeline: customer 360 with contacts and account notes (CRM-04), tasks and
-- calendar (CRM-05), campaigns with a public enquiry form and ROI (CRM-06), forecast by expected close, salesman targets and
-- win/loss (CRM-07).
create table crm_campaign (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  code        text not null,
  name        text not null,
  channel     text not null check (channel in ('email','whatsapp','sms','exhibition','website','marketplace','ads','referral','other')),
  start_on    date not null,
  end_on      date,
  budget      numeric(16,2) not null default 0 check (budget >= 0),
  cost        numeric(16,2) not null default 0 check (cost >= 0),
  token_hash  text unique,              -- public enquiry form link
  status      text not null default 'active' check (status in ('active','closed')),
  note        text,
  created_at  timestamptz not null default now(),
  unique (company_id, code),
  check (end_on is null or end_on >= start_on)
);

alter table lead add column expected_close date,
  add column probability int check (probability is null or probability between 0 and 100),
  add column campaign_id uuid references crm_campaign(id) on delete set null;

create table crm_contact (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid references ledger(id) on delete cascade deferrable initially deferred,
  lead_id      uuid references lead(id) on delete cascade,
  name         text not null,
  designation  text,
  phone        text,
  email        text,
  birthday     date,
  is_primary   boolean not null default false,
  note         text,
  created_at   timestamptz not null default now(),
  check (ledger_id is not null or lead_id is not null)
);
create index crm_contact_ledger on crm_contact (ledger_id);

create table crm_task (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  title        text not null,
  kind         text not null default 'call' check (kind in ('call','visit','email','whatsapp','meeting','todo')),
  due_on       date not null,
  due_time     time,
  priority     text not null default 'normal' check (priority in ('low','normal','high')),
  lead_id      uuid references lead(id) on delete cascade,
  ledger_id    uuid references ledger(id) on delete cascade deferrable initially deferred,
  assigned_to  uuid references app_user(id) on delete set null,
  status       text not null default 'open' check (status in ('open','done','cancelled')),
  outcome      text,
  done_at      timestamptz,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index crm_task_due on crm_task (company_id, status, due_on);

create table crm_note (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) on delete cascade deferrable initially deferred,
  kind        text not null check (kind in ('call','visit','email','whatsapp','meeting','note','task')),
  text        text not null,
  user_id     uuid references app_user(id) on delete set null,
  at          timestamptz not null default now()
);
create index crm_note_ledger on crm_note (ledger_id, at desc);

create table crm_target (
  company_id   uuid not null references company(id) on delete cascade,
  salesman_id  uuid not null references salesman(id) on delete cascade deferrable initially deferred,
  month        date not null check (extract(day from month) = 1),
  value        numeric(16,2) not null check (value >= 0),
  primary key (company_id, salesman_id, month)
);
