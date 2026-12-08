-- TSH-01 Weekly timesheet and timers, TSH-02 submit and approve weeks. One grid per person per week across projects (with
-- task), helpdesk tickets and non-project activities (meetings, training, leave...), all stored in the shared timesheet table.
-- A running timer per person logs its time when stopped. A submitted or approved week is locked until it is sent back.
create table tsx_setting (
  company_id   uuid primary key references company(id) on delete cascade,
  activities   text[] not null default array['Meeting','Training','Internal work','Travel','Leave'],
  week_hours   numeric(5,2) not null default 45 check (week_hours between 1 and 100),   -- expected hours a week (utilisation, reminders)
  approvals    boolean not null default true,
  approver_id  uuid references app_user(id) on delete set null,   -- besides the owner and accountant
  updated_at   timestamptz not null default now()
);
create table tsx_timer (
  company_id   uuid not null references company(id) on delete cascade,
  user_id      uuid not null references app_user(id) on delete cascade,
  project_id   uuid references project(id) on delete cascade,
  task_id      uuid references project_task(id) on delete set null,
  ticket_id    uuid references hd_ticket(id) on delete cascade,
  activity     text,
  note         text,
  billable     boolean not null default true,
  started_at   timestamptz not null default now(),
  primary key (company_id, user_id),
  check (project_id is not null or ticket_id is not null or activity is not null)
);
create table tsx_week (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  user_id      uuid not null references app_user(id) on delete cascade,
  week_start   date not null check (extract(isodow from week_start) = 1),
  status       text not null check (status in ('submitted','approved','rejected')),
  hours        numeric(6,2) not null default 0,
  submitted_at timestamptz not null default now(),
  decided_by   uuid references app_user(id) on delete set null,
  decided_at   timestamptz,
  note         text,
  unique (company_id, user_id, week_start)
);
create index timesheet_user_date on timesheet (company_id, user_id, date);
