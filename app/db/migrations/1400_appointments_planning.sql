-- APT-01..06 Appointments (booking pages, slots, reminders, payments) and STP-01..05 Staff planning (shifts across
-- projects, helpdesk, service, rental crews; leave and holiday aware). Module keys 'appointments' and 'staffplan'.

-- ---------- Appointments ----------
create table apt_setting (
  company_id     uuid primary key references company(id) on delete cascade,
  page_key       text not null unique,                 -- public booking page #/book/<key>
  page_on        boolean not null default true,
  title          text,
  intro          text,
  slot_step      int not null default 15 check (slot_step in (5,10,15,20,30,60)),
  day_from       time not null default '10:00',        -- hours used for staff with no hours and no HR shift
  day_to         time not null default '18:00',
  remind_hours   int[] not null default '{24,2}',
  cancel_hours   int not null default 4 check (cancel_hours between 0 and 168),
  wa_on          boolean not null default true,
  mail_on        boolean not null default true,
  site_url       text,                                 -- address customers open (links in messages); blank = APP_URL
  tell_staff     boolean not null default true,
  updated_at     timestamptz not null default now()
);

create table apt_resource (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  kind        text not null default 'room' check (kind in ('room','equipment','vehicle','other')),
  capacity    int not null default 1 check (capacity between 1 and 500),
  active      boolean not null default true,
  unique (company_id, name)
);

create table apt_type (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  code           text not null check (code ~ '^[A-Z0-9-]{2,12}$'),
  name           text not null,
  description    text,
  duration_min   int not null check (duration_min between 5 and 720),
  buffer_before  int not null default 0 check (buffer_before between 0 and 240),
  buffer_after   int not null default 0 check (buffer_after between 0 and 240),
  price          numeric(14,2) not null default 0 check (price >= 0),
  gst_rate       numeric(5,2) not null default 18 check (gst_rate in (0,0.1,0.25,1.5,3,5,12,18,28,40)),
  sac            text not null default '998599',
  item_id        uuid references item(id) on delete set null,
  pay_mode       text not null default 'none' check (pay_mode in ('none','optional','required')),
  location       text not null default 'office' check (location in ('office','online','customer')),
  location_note  text,
  seats          int not null default 1 check (seats between 1 and 500),
  assign         text not null default 'pick' check (assign in ('pick','round_robin','least_busy')),
  notice_hours   int not null default 2 check (notice_hours between 0 and 720),
  ahead_days     int not null default 30 check (ahead_days between 1 and 365),
  questions      jsonb not null default '[]',
  color          text not null default '#2F5D8A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  on_page        boolean not null default true,
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  unique (company_id, code)
);
create table apt_type_staff (
  type_id     uuid not null references apt_type(id) on delete cascade,
  employee_id uuid not null references employee(id) on delete cascade,
  primary key (type_id, employee_id)
);
create table apt_type_resource (
  type_id     uuid not null references apt_type(id) on delete cascade,
  resource_id uuid not null references apt_resource(id) on delete cascade,
  primary key (type_id, resource_id)
);

-- Weekly hours per person (dow 0 = Sunday). No rows: the HR shift, else the company's day hours, on working days.
create table apt_hours (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  employee_id uuid not null references employee(id) on delete cascade,
  dow         int not null check (dow between 0 and 6),
  starts      time not null,
  ends        time not null,
  check (ends > starts)
);
create index apt_hours_emp on apt_hours (employee_id, dow);

-- Time off or a blocked time for a person or a resource.
create table apt_block (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  employee_id uuid references employee(id) on delete cascade,
  resource_id uuid references apt_resource(id) on delete cascade,
  starts      timestamptz not null,
  ends        timestamptz not null,
  reason      text,
  created_by  uuid references app_user(id) on delete set null,
  check (ends > starts),
  check (num_nonnulls(employee_id, resource_id) = 1)
);
create index apt_block_when on apt_block (company_id, starts);

create table apt_booking (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,
  type_id       uuid not null references apt_type(id),
  employee_id   uuid references employee(id) on delete set null,
  resource_id   uuid references apt_resource(id) on delete set null,
  starts        timestamptz not null,
  ends          timestamptz not null,
  seats         int not null default 1 check (seats between 1 and 500),
  status        text not null default 'booked' check (status in ('booked','checked_in','done','no_show','cancelled')),
  name          text not null,
  phone         text,
  email         text,
  ledger_id     uuid references ledger(id) on delete set null,
  answers       jsonb not null default '{}',
  notes         text,
  source        text not null default 'desk' check (source in ('page','desk')),
  price         numeric(14,2) not null default 0,
  pay_status    text not null default 'none' check (pay_status in ('none','due','paid','posted','failed')),
  pay_gateway   text,
  pay_order_id  text,
  payment_id    text,
  pay_fee       numeric(14,2) not null default 0,
  paid_at       timestamptz,
  receipt_id    uuid references voucher(id) on delete set null,
  invoice_id    uuid references voucher(id) on delete set null,
  pay_error     text,
  cancel_reason text,
  moved_count   int not null default 0,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, number),
  check (ends > starts)
);
create index apt_booking_when on apt_booking (company_id, starts);
create index apt_booking_emp on apt_booking (employee_id, starts);
create unique index apt_booking_order on apt_booking (company_id, pay_gateway, pay_order_id) where pay_order_id is not null;

create table apt_notice (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  booking_id  uuid not null references apt_booking(id) on delete cascade,
  kind        text not null check (kind in ('confirm','reminder','moved','cancelled','staff')),
  hours       int not null default 0,               -- which reminder (24, 2 ...)
  channel     text not null check (channel in ('whatsapp','email')),
  status      text not null check (status in ('sent','failed','skipped')),
  error       text,
  at          timestamptz not null default now()
);
create index apt_notice_b on apt_notice (booking_id);
create unique index apt_notice_once on apt_notice (booking_id, kind, hours, channel) where kind = 'reminder';

create table apt_webhook (
  company_id uuid not null references company(id) on delete cascade,
  event_id   text not null,
  at         timestamptz not null default now(),
  primary key (company_id, event_id)
);

-- ---------- Staff planning ----------
create table pln_role (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  color       text not null default '#2F5D8A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  active      boolean not null default true,
  unique (company_id, name)
);
create table pln_member (
  employee_id    uuid primary key references employee(id) on delete cascade,
  company_id     uuid not null references company(id) on delete cascade,
  role_ids       uuid[] not null default '{}',
  cost_rate      numeric(10,2) check (cost_rate is null or cost_rate >= 0),   -- per hour; blank = from salary
  max_week_hours numeric(5,1) not null default 48 check (max_week_hours between 1 and 84),
  active         boolean not null default true
);

create table pln_template (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  role_id     uuid references pln_role(id) on delete set null,
  dows        int[] not null check (array_length(dows, 1) >= 1),
  starts      time not null,
  ends        time not null,                            -- before starts = ends next day (night shift)
  break_min   int not null default 0 check (break_min between 0 and 240),
  need        int not null default 1 check (need between 1 and 50),
  work_kind   text not null default 'other' check (work_kind in ('project','helpdesk','service','rental','appointments','other')),
  work_id     uuid,                                     -- no FK: points into the module's own table
  work_label  text,
  employee_id uuid references employee(id) on delete set null,   -- usual person (else open)
  active      boolean not null default true,
  unique (company_id, name)
);

create table pln_shift (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  employee_id  uuid references employee(id) on delete set null,   -- null = open shift
  role_id      uuid references pln_role(id) on delete set null,
  starts       timestamptz not null,
  ends         timestamptz not null,
  break_min    int not null default 0 check (break_min between 0 and 240),
  work_kind    text not null default 'other' check (work_kind in ('project','helpdesk','service','rental','appointments','other')),
  work_id      uuid,
  work_label   text,
  note         text,
  status       text not null default 'draft' check (status in ('draft','published','cancelled')),
  template_id  uuid references pln_template(id) on delete set null,
  hr_shift_id  uuid references shift(id) on delete set null,
  published_at timestamptz,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  check (ends > starts and ends <= starts + interval '24 hours')
);
create index pln_shift_when on pln_shift (company_id, starts);
create index pln_shift_emp on pln_shift (employee_id, starts);

create table pln_request (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  shift_id     uuid not null references pln_shift(id) on delete cascade,
  employee_id  uuid not null references employee(id) on delete cascade,   -- who asks
  kind         text not null check (kind in ('take','swap','drop')),
  to_employee  uuid references employee(id) on delete cascade,            -- swap: who takes it
  note         text,
  status       text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn')),
  answer       text,
  decided_by   uuid references app_user(id) on delete set null,
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);
create unique index pln_request_one on pln_request (shift_id, employee_id) where status = 'pending';

-- WhatsApp purposes for these modules (the list lives in server/src/wa/common.ts PURPOSES; any lower-case key is accepted now)
alter table wa_purpose drop constraint if exists wa_purpose_purpose_check;
alter table wa_purpose add constraint wa_purpose_purpose_check check (purpose ~ '^[a-z_]{2,30}$');
