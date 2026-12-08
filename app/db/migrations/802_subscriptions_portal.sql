-- SUB-09 Customer self-service: requests from the customer portal (change, pause, resume, cancel) and hosted sign-up pages.

alter table sub_setting add column if not exists self_service boolean not null default true;   -- show subscriptions on the customer portal
alter table sub_setting add column if not exists self_auto boolean not null default false;     -- apply safe requests (next period, at renewal) on their own

create table if not exists sub_request (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  subscription_id uuid not null references sub_subscription(id) on delete cascade,
  kind            text not null check (kind in ('change','pause','resume','cancel')),
  detail          jsonb not null default '{}',       -- change: {lines:[{plan_id,qty}], when}; cancel: {when}
  reason          text,
  status          text not null default 'pending' check (status in ('pending','applied','rejected','withdrawn')),
  reply           text,
  error           text,                               -- why an automatic apply failed (left for the team)
  result          jsonb,
  decided_by      uuid references app_user(id) on delete set null,
  decided_at      timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists sub_request_co on sub_request (company_id, status, created_at desc);

create table if not exists sub_signup_page (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  key         text not null unique,                   -- public link /#/subscribe/<key>
  title       text not null,
  intro       text,
  terms       text,
  plan_ids    uuid[] not null default '{}',
  is_on       boolean not null default true,
  auto_create boolean not null default false,         -- make the customer and subscription straight away
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists sub_signup (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  page_id         uuid not null references sub_signup_page(id) on delete cascade,
  plan_id         uuid not null references sub_plan(id) on delete cascade,
  qty             numeric(18,3) not null default 1 check (qty > 0),
  name            text not null,
  contact_name    text,
  gstin           text,
  state_code      text,
  email           text not null,
  phone           text not null,
  address         text,
  pin             text,
  status          text not null default 'pending' check (status in ('pending','created','rejected')),
  customer_id     uuid references ledger(id) deferrable initially deferred,
  subscription_id uuid references sub_subscription(id) on delete set null,
  error           text,
  reply           text,
  decided_by      uuid references app_user(id) on delete set null,
  decided_at      timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists sub_signup_co on sub_signup (company_id, status, created_at desc);
