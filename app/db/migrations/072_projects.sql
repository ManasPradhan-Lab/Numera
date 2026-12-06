-- PRJ-01 Projects and tasks, PRJ-02 Timesheets, PRJ-03 Milestone, hourly and retainer billing, PRJ-04 Project profitability.
create table project (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references company(id) on delete cascade,
  name               text not null,
  customer_ledger_id uuid references ledger(id),
  cost_centre_id     uuid references cost_centre(id),   -- a job (ACC-19) so income and costs booked to the project show in its profit
  billing            text not null default 'hourly' check (billing in ('hourly', 'milestone', 'retainer', 'none')),
  item_id            uuid references item(id),          -- the service billed (SAC, GST rate)
  hourly_rate        numeric(14,2) check (hourly_rate is null or hourly_rate >= 0),
  retainer_amount    numeric(14,2) check (retainer_amount is null or retainer_amount >= 0),
  budget_hours       numeric(10,2) check (budget_hours is null or budget_hours >= 0),
  starts_on          date,
  ends_on            date,
  status             text not null default 'open' check (status in ('open', 'on_hold', 'closed')),
  notes              text,
  created_at         timestamptz not null default now()
);
create unique index project_name on project (company_id, lower(name));

create table project_task (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references project(id) on delete cascade,
  name             text not null,
  owner_id         uuid references app_user(id) on delete set null,
  status           text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  due_on           date,
  est_hours        numeric(10,2),
  is_milestone     boolean not null default false,
  milestone_amount numeric(14,2) check (milestone_amount is null or milestone_amount > 0),
  billed_voucher_id uuid references voucher(id),
  sort             int not null default 0
);

-- cost of an hour of each person's time (for profitability; not in the books)
create table staff_rate (
  company_id  uuid not null references company(id) on delete cascade,
  user_id     uuid not null references app_user(id) on delete cascade,
  cost_rate   numeric(14,2) not null check (cost_rate >= 0),
  primary key (company_id, user_id)
);

create table timesheet (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references company(id) on delete cascade,
  project_id        uuid not null references project(id) on delete cascade,
  task_id           uuid references project_task(id) on delete set null,
  user_id           uuid references app_user(id) on delete set null,
  date              date not null,
  hours             numeric(5,2) not null check (hours > 0 and hours <= 24),
  note              text,
  billable          boolean not null default true,
  cost_rate         numeric(14,2) not null default 0,     -- the person's rate on the day
  billed_voucher_id uuid references voucher(id),
  created_at        timestamptz not null default now()
);
create index timesheet_project on timesheet (project_id, date);

-- retainer months billed
create table project_bill (
  project_id  uuid not null references project(id) on delete cascade,
  month       text not null,       -- YYYY-MM
  voucher_id  uuid not null references voucher(id),
  primary key (project_id, month)
);
