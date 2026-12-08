-- HDK-01..03 Helpdesk: customer tickets from every channel, teams and agents, replies and internal notes, merge, customer and serial
-- link (warranty / AMC cover from the service module), escalation to a field service visit; SLA policies on business hours with
-- holidays, clock paused while waiting on the customer, breach flags and escalation levels; assignment (round robin, least loaded),
-- rules (conditions to actions), canned replies and auto-close. Self-contained (hd_* tables) so the module can be sold alone.
create table hd_setting (
  company_id      uuid primary key references company(id) on delete cascade,
  prefix          text not null default 'HD/',
  hours           jsonb not null default '{"1":["09:30","18:30"],"2":["09:30","18:30"],"3":["09:30","18:30"],"4":["09:30","18:30"],"5":["09:30","18:30"],"6":["09:30","14:00"]}',  -- ISO weekday 1=Mon..7=Sun, IST
  always_open     boolean not null default false,          -- 24x7 desk: SLA clock never stops
  auto_close_days int not null default 3 check (auto_close_days between 0 and 60),   -- resolved tickets close after this many days (0 = never)
  updated_at      timestamptz not null default now()
);

create table hd_holiday (
  company_id uuid not null references company(id) on delete cascade,
  day        date not null,
  name       text not null,
  primary key (company_id, day)
);

create table hd_team (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  assign_mode text not null default 'manual' check (assign_mode in ('manual','round_robin','least_loaded')),
  escalate_to uuid references app_user(id) on delete set null,   -- team lead told when a ticket breaches
  last_user   uuid references app_user(id) on delete set null,   -- round robin pointer
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index hd_team_name on hd_team (company_id, lower(name));

create table hd_team_member (
  team_id uuid not null references hd_team(id) on delete cascade,
  user_id uuid not null references app_user(id) on delete cascade,
  active  boolean not null default true,     -- off = on leave, skipped by auto-assignment
  primary key (team_id, user_id)
);

-- Targets in working minutes by priority: {"urgent":{"first":60,"resolve":240}, ...}
create table hd_sla (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  name         text not null,
  targets      jsonb not null,
  customer_id  uuid references ledger(id) on delete cascade,   -- only for this customer
  for_amc      boolean not null default false,                  -- for customers with an AMC contract in force
  is_default   boolean not null default false,
  escalate_l2  uuid references app_user(id) on delete set null, -- second level: told when breached by half the target again
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);
create unique index hd_sla_name on hd_sla (company_id, lower(name));

create table hd_ticket (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references company(id) on delete cascade,
  number           text not null,
  subject          text not null,
  description      text,
  channel          text not null default 'phone' check (channel in ('phone','email','portal','whatsapp','web','walk_in','manual')),
  status           text not null default 'new' check (status in ('new','open','pending','on_hold','resolved','closed','merged')),
  priority         text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  type             text not null default 'question' check (type in ('question','incident','problem','request','complaint')),
  category         text,
  tags             text[] not null default '{}',
  team_id          uuid references hd_team(id) on delete set null,
  agent_id         uuid references app_user(id) on delete set null,
  customer_id      uuid references ledger(id) on delete set null,
  contact_name     text,
  contact_email    text,
  contact_phone    text,
  item_id          uuid references item(id) on delete set null,
  serial_no        text,
  cover            text check (cover in ('warranty','amc','chargeable')),
  warranty_id      uuid references warranty(id) on delete set null,
  contract_id      uuid references service_contract(id) on delete set null,
  sla_id           uuid references hd_sla(id) on delete set null,
  first_due_at     timestamptz,
  resolve_due_at   timestamptz,
  first_response_at timestamptz,
  resolved_at      timestamptz,
  closed_at        timestamptz,
  paused_at        timestamptz,                 -- SLA clock stopped (pending / on hold) since
  paused_minutes   int not null default 0,      -- working minutes the clock was stopped in all
  first_breached   boolean not null default false,
  resolve_breached boolean not null default false,
  escalation       int not null default 0 check (escalation between 0 and 2),
  merged_into      uuid references hd_ticket(id) on delete set null,
  service_ticket_id uuid references service_ticket(id) on delete set null,
  created_by       uuid references app_user(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (company_id, number)
);
create index hd_ticket_open on hd_ticket (company_id, status);
create index hd_ticket_agent on hd_ticket (agent_id) where status in ('new','open','pending','on_hold');
create index hd_ticket_customer on hd_ticket (customer_id);

create table hd_message (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references hd_ticket(id) on delete cascade,
  kind        text not null check (kind in ('reply','note','customer','system')),   -- reply = to the customer; note = internal
  body        text not null,
  user_id     uuid references app_user(id) on delete set null,
  author      text,
  created_at  timestamptz not null default now()
);
create index hd_message_ticket on hd_message (ticket_id, created_at);

create table hd_canned (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  title      text not null,
  body       text not null,
  team_id    uuid references hd_team(id) on delete cascade,
  uses       int not null default 0,
  created_at timestamptz not null default now()
);
create unique index hd_canned_title on hd_canned (company_id, lower(title));

-- Rules: on ticket created (or a customer reply), if all conditions match, do the actions. Run in sort order.
create table hd_rule (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  name       text not null,
  event      text not null default 'created' check (event in ('created','customer_reply')),
  conditions jsonb not null default '[]',     -- [{field, op, value}]
  actions    jsonb not null default '[]',     -- [{do, value}]
  sort       int not null default 0,
  active     boolean not null default true,
  runs       int not null default 0,
  created_at timestamptz not null default now()
);
