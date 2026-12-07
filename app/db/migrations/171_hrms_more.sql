-- HR-12..17 HRMS, deeper: organisation (departments, grades, designations, sanctioned positions; HR-12), attendance
-- regularisation asked by the employee and approved by the manager (HR-13), training and skills (HR-14), HR letters and
-- company assets with employees (HR-15), exit cases with notice period and clearance (HR-16). HR analytics (HR-17) has no tables.
create table org_department (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  code            text not null,
  name            text not null,
  parent_id       uuid references org_department(id) deferrable initially deferred,
  head_id         uuid references employee(id) on delete set null,
  cost_centre_id  uuid references cost_centre(id) on delete set null deferrable initially deferred,
  unique (company_id, code)
);
create unique index org_department_name on org_department (company_id, lower(name));

create table org_grade (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  code         text not null,
  name         text not null,
  rank         int not null default 0,
  min_ctc      numeric(14,2),
  max_ctc      numeric(14,2),
  notice_days  int not null default 30 check (notice_days between 0 and 180),
  unique (company_id, code),
  check (min_ctc is null or max_ctc is null or max_ctc >= min_ctc)
);

create table org_designation (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  grade_id    uuid references org_grade(id) on delete set null
);
create unique index org_designation_name on org_designation (company_id, lower(name));

create table org_position (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  department_id   uuid not null references org_department(id) on delete cascade,
  designation_id  uuid not null references org_designation(id) on delete cascade,
  sanctioned      int not null check (sanctioned >= 0),
  unique (department_id, designation_id)
);

alter table employee add column grade_id uuid references org_grade(id) on delete set null;

create table att_request (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  employee_id  uuid not null references employee(id) on delete cascade,
  date         date not null,
  kind         text not null check (kind in ('missed_punch','on_duty','wfh')),
  in_time      time,
  out_time     time,
  reason       text not null,
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by   uuid references app_user(id) on delete set null,
  decided_at   timestamptz,
  note         text,
  created_at   timestamptz not null default now()
);
create unique index att_request_live on att_request (employee_id, date) where status <> 'rejected';

create table skill (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null
);
create unique index skill_name on skill (company_id, lower(name));

create table employee_skill (
  employee_id     uuid not null references employee(id) on delete cascade,
  skill_id        uuid not null references skill(id) on delete cascade,
  level           int not null check (level between 1 and 4),   -- 1 learning, 2 can do, 3 expert, 4 can teach
  certified_till  date,
  primary key (employee_id, skill_id)
);

create table training (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,
  title        text not null,
  kind         text not null check (kind in ('induction','safety','technical','soft','compliance')),
  trainer      text,
  starts_on    date not null,
  hours        numeric(6,2) not null default 0 check (hours >= 0),
  cost         numeric(14,2) not null default 0 check (cost >= 0),
  mandatory    boolean not null default false,
  departments  text[] not null default '{}',       -- empty = everyone (for mandatory training)
  valid_months int check (valid_months is null or valid_months > 0),
  skill_id     uuid references skill(id) on delete set null,
  skill_level  int check (skill_level is null or skill_level between 1 and 4),
  status       text not null default 'planned' check (status in ('planned','done','cancelled')),
  created_at   timestamptz not null default now(),
  unique (company_id, number)
);

create table training_seat (
  training_id  uuid not null references training(id) on delete cascade,
  employee_id  uuid not null references employee(id) on delete cascade,
  attended     boolean,
  score        numeric(5,2) check (score is null or score between 0 and 100),
  feedback     int check (feedback is null or feedback between 1 and 5),
  primary key (training_id, employee_id)
);

create table hr_letter_template (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  code        text not null,
  kind        text not null check (kind in ('offer','appointment','confirmation','increment','transfer','warning','experience','relieving','other')),
  title       text not null,
  body        text not null,
  unique (company_id, code)
);

create table hr_letter (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,
  employee_id  uuid not null references employee(id) on delete cascade,
  template_id  uuid references hr_letter_template(id) on delete set null,
  kind         text not null,
  title        text not null,
  body         text not null,
  issued_on    date not null,
  issued_by    uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (company_id, number)
);

create table emp_asset (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  employee_id  uuid not null references employee(id) on delete cascade,
  kind         text not null check (kind in ('laptop','phone','sim','id_card','vehicle','tools','uniform','other')),
  description  text not null,
  serial_no    text,
  issued_on    date not null,
  value        numeric(14,2) not null default 0 check (value >= 0),
  returned_on  date,
  condition    text check (condition is null or condition in ('good','damaged','lost')),
  recover      numeric(14,2) not null default 0 check (recover >= 0),   -- to recover in F&F for damaged or lost
  note         text,
  check (returned_on is null or returned_on >= issued_on)
);
create index emp_asset_emp on emp_asset (employee_id);

create table exit_case (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,
  employee_id  uuid not null references employee(id) on delete cascade,
  kind         text not null check (kind in ('resignation','termination','retirement','contract_end','absconding')),
  resign_on    date not null,
  reason       text,
  notice_days  int not null check (notice_days between 0 and 180),
  last_day     date not null,
  buyout_days  int not null default 0 check (buyout_days >= 0),
  status       text not null default 'raised' check (status in ('raised','accepted','cleared','withdrawn')),
  interview    jsonb,
  source       text not null default 'office' check (source in ('office','self')),
  decided_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (company_id, number),
  check (last_day >= resign_on)
);
create unique index exit_case_live on exit_case (employee_id) where status in ('raised','accepted');

create table exit_clearance (
  id        uuid primary key default gen_random_uuid(),
  exit_id   uuid not null references exit_case(id) on delete cascade,
  area      text not null check (area in ('manager','it','admin','accounts','hr','store')),
  item      text not null,
  asset_id  uuid references emp_asset(id) on delete cascade,
  status    text not null default 'pending' check (status in ('pending','cleared','waived')),
  note      text,
  by_user   uuid references app_user(id) on delete set null,
  at        timestamptz
);
create index exit_clearance_exit on exit_clearance (exit_id);
