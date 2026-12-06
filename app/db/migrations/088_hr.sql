-- Numera 088: HR-01 employees, attendance and leave (payroll comes on top in later migrations).
create table if not exists employee (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  code          text not null,
  name          text not null,
  gender        text check (gender in ('male','female','other')),
  dob           date,
  doj           date not null,
  dol           date,
  department    text,
  designation   text,
  branch_id     uuid references branch(id) on delete set null,
  manager_id    uuid references employee(id) on delete set null,
  user_id       uuid references app_user(id) on delete set null,
  email         text,
  phone         text,
  pan           text check (pan is null or pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  aadhaar_last4 text check (aadhaar_last4 is null or aadhaar_last4 ~ '^[0-9]{4}$'),
  uan           text check (uan is null or uan ~ '^[0-9]{12}$'),
  esic_no       text check (esic_no is null or esic_no ~ '^[0-9]{10,17}$'),
  pf_on         boolean not null default true,
  esi_on        boolean not null default true,
  pt_state      char(2) references state(code),
  bank          jsonb not null default '{}',
  weekly_off    int[] not null default '{0}',
  cost_centre_id uuid references cost_centre(id) on delete set null,
  note          text,
  created_at    timestamptz not null default now(),
  unique (company_id, code),
  check (dol is null or dol >= doj)
);
create index if not exists employee_company on employee (company_id, name);

create table if not exists holiday (
  company_id uuid not null references company(id) on delete cascade,
  date       date not null,
  name       text not null,
  primary key (company_id, date)
);

create table if not exists leave_type (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  code        text not null,
  name        text not null,
  paid        boolean not null default true,
  yearly_days numeric(5,1) not null default 0 check (yearly_days >= 0),
  carry_max   numeric(5,1) not null default 0 check (carry_max >= 0),
  is_active   boolean not null default true,
  unique (company_id, code)
);

create table if not exists leave_opening (
  employee_id   uuid not null references employee(id) on delete cascade,
  leave_type_id uuid not null references leave_type(id) on delete cascade,
  year_start    date not null,
  days          numeric(5,1) not null,
  primary key (employee_id, leave_type_id, year_start)
);

create table if not exists leave_request (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  employee_id   uuid not null references employee(id) on delete cascade,
  leave_type_id uuid not null references leave_type(id),
  from_date     date not null,
  to_date       date not null,
  half_day      boolean not null default false,
  days          numeric(5,1) not null,
  reason        text,
  status        text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  decided_by    uuid references app_user(id) on delete set null,
  decided_at    timestamptz,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  check (to_date >= from_date)
);
create index if not exists leave_request_emp on leave_request (employee_id, from_date);

create table if not exists attendance (
  company_id  uuid not null references company(id) on delete cascade,
  employee_id uuid not null references employee(id) on delete cascade,
  date        date not null,
  status      text not null check (status in ('P','A','H','WO','HO','L')),
  in_time     time,
  out_time    time,
  ot_hours    numeric(4,2) not null default 0 check (ot_hours >= 0 and ot_hours <= 24),
  note        text,
  marked_by   uuid references app_user(id) on delete set null,
  primary key (employee_id, date)
);
create index if not exists attendance_month on attendance (company_id, date);
