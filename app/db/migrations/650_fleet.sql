-- FLT-01..10 Fleet management: vehicles and drivers, documents and renewals, traffic challans, accidents and insurance claims,
-- fuel log with mileage checks, trip sheets with expenses, tolls and driver advances, service plans, job cards, defects and
-- inspections from the driver's phone, tyres, and fleet costs posted to the books with a cost centre per vehicle.
-- Self-contained (fleet_* tables): links to the rest of Numera (ledgers, cost centres, employees, fixed assets, loans, logistics
-- trips, van days, stock) are optional columns, so the module can be sold alone, in a bundle or inside the full ERP.
-- Every foreign key between company tables is deferrable, so company backup and restore can put rows back in any order.

create table fleet_driver (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  name           text not null,
  employee_id    uuid references employee(id) on delete set null deferrable initially deferred,
  user_id        uuid references app_user(id) on delete set null,          -- the login that opens the driver's phone page
  phone          text,
  licence_no     text,
  licence_class  text,                                                       -- LMV, HMV, HGMV, MCWG, transport
  licence_expiry date,
  hazardous      boolean not null default false,                             -- endorsement for dangerous goods
  badge_no       text,
  medical_expiry date,
  joined_on      date,
  advance_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,  -- driver's advance account in the books
  active         boolean not null default true,
  note           text,
  created_at     timestamptz not null default now(),
  unique (company_id, name)
);
create unique index fleet_driver_user on fleet_driver (company_id, user_id) where user_id is not null;

create table fleet_vehicle (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  reg_no         text not null,                                              -- MH15AB1234: kept without spaces, upper case
  kind           text not null default 'truck' check (kind in ('truck','lcv','van','car','two_wheeler','bus','tractor','forklift','other')),
  make           text,
  model          text,
  year           int check (year is null or year between 1950 and 2100),
  fuel           text not null default 'diesel' check (fuel in ('diesel','petrol','cng','electric','lpg','hybrid')),
  seats          int check (seats is null or seats between 1 and 100),       -- for GST: passenger vehicles up to 13 seats have credit blocked
  tank_litres    numeric(8,2) check (tank_litres is null or tank_litres > 0),
  expected_kmpl  numeric(6,2) check (expected_kmpl is null or expected_kmpl > 0),
  capacity_kg    numeric(12,2),
  ownership      text not null default 'owned' check (ownership in ('owned','leased','hired')),
  owner_name     text,                                                       -- lessor or the hired vehicle's owner
  chassis_no     text,
  engine_no      text,
  branch_id      uuid references branch(id) on delete set null deferrable initially deferred,
  cost_centre_id uuid references cost_centre(id) on delete set null deferrable initially deferred,
  asset_id       uuid references asset(id) on delete set null deferrable initially deferred,
  borrowing_id   uuid references borrowing(id) on delete set null deferrable initially deferred,
  van_godown_id  uuid references godown(id) on delete set null deferrable initially deferred,   -- the van's godown, for van sales days
  driver_id      uuid references fleet_driver(id) on delete set null deferrable initially deferred,
  odometer       numeric(10,1) not null default 0,
  odometer_on    date,
  status         text not null default 'active' check (status in ('active','in_shop','idle','sold')),
  sold_on        date,
  note           text,
  created_at     timestamptz not null default now(),
  unique (company_id, reg_no)
);

create table fleet_assignment (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  vehicle_id  uuid not null references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  driver_id   uuid references fleet_driver(id) on delete cascade deferrable initially deferred,
  from_date   date not null,
  to_date     date,
  created_at  timestamptz not null default now()
);
create index fleet_assignment_v on fleet_assignment (vehicle_id, from_date);

create table fleet_odometer (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  vehicle_id  uuid not null references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  on_date     date not null,
  reading     numeric(10,1) not null check (reading >= 0),
  source      text not null default 'manual' check (source in ('manual','fuel','trip','service','driver','inspection')),
  ref_id      uuid,
  created_at  timestamptz not null default now()
);
create index fleet_odometer_v on fleet_odometer (vehicle_id, on_date);

-- FLT-03 documents (vehicle or driver) with validity; a renewal is a new row and the old one points to it
create table fleet_document (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  vehicle_id  uuid references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  driver_id   uuid references fleet_driver(id) on delete cascade deferrable initially deferred,
  kind        text not null check (kind in ('rc','insurance','puc','fitness','permit','national_permit','road_tax','fastag','goods_permit','licence','medical','other')),
  number      text,
  issuer      text,
  valid_from  date,
  valid_to    date,
  cost        numeric(14,2) not null default 0 check (cost >= 0),
  paid_by_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,   -- cash, bank or the agent; cost goes to the books when posted
  renewed_by  uuid references fleet_document(id) on delete set null deferrable initially deferred,
  file        bytea,
  file_mime   text,
  file_name   text,
  note        text,
  voucher_id  uuid references voucher(id) on delete set null deferrable initially deferred,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  check ((vehicle_id is null) <> (driver_id is null))
);
create index fleet_document_due on fleet_document (company_id, valid_to) where renewed_by is null;

create table fleet_challan (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  vehicle_id  uuid not null references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  driver_id   uuid references fleet_driver(id) on delete set null deferrable initially deferred,
  challan_no  text not null,
  date        date not null,
  place       text,
  offence     text not null,
  amount      numeric(12,2) not null check (amount >= 0),
  status      text not null default 'unpaid' check (status in ('unpaid','paid','contested','waived')),
  paid_on     date,
  paid_by_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,
  recover     boolean not null default false,                                -- recover the fine from the driver
  recovered   numeric(12,2) not null default 0,
  voucher_id  uuid references voucher(id) on delete set null deferrable initially deferred,
  created_at  timestamptz not null default now(),
  unique (company_id, challan_no)
);

create table fleet_incident (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  number         text not null,                                              -- FA/0001
  vehicle_id     uuid not null references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  driver_id      uuid references fleet_driver(id) on delete set null deferrable initially deferred,
  date           date not null,
  kind           text not null default 'accident' check (kind in ('accident','theft','damage','fire','other')),
  place          text,
  description    text not null,
  third_party    boolean not null default false,
  fir_no         text,
  insurer        text,
  claim_no       text,
  surveyor       text,
  estimate       numeric(14,2) not null default 0,
  claimed        numeric(14,2) not null default 0,
  approved       numeric(14,2) not null default 0,
  received       numeric(14,2) not null default 0,
  received_on    date,
  status         text not null default 'open' check (status in ('open','claimed','approved','settled','rejected','closed')),
  job_id         uuid,                                                       -- repair job card (fleet_job)
  created_at     timestamptz not null default now(),
  unique (company_id, number)
);

-- FLT-04 fuel
create table fleet_fuel (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  vehicle_id  uuid not null references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  driver_id   uuid references fleet_driver(id) on delete set null deferrable initially deferred,
  date        date not null,
  odometer    numeric(10,1) not null check (odometer >= 0),
  litres      numeric(10,2) not null check (litres > 0),
  rate        numeric(10,2) not null check (rate >= 0),
  amount      numeric(14,2) not null check (amount >= 0),
  full_tank   boolean not null default true,
  station     text,
  pay_mode    text not null default 'cash' check (pay_mode in ('cash','card','credit','fastag','company_pump','driver')),
  bill_no     text,
  photo       bytea,
  photo_mime  text,
  source      text not null default 'office' check (source in ('office','driver','import')),
  flags       text[] not null default '{}',
  trip_id     uuid,
  voucher_id  uuid references voucher(id) on delete set null deferrable initially deferred,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index fleet_fuel_v on fleet_fuel (vehicle_id, date, odometer);

-- FLT-05 trips
create table fleet_trip (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,                                               -- FT/0001
  vehicle_id    uuid not null references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  driver_id     uuid references fleet_driver(id) on delete set null deferrable initially deferred,
  start_on      date not null,
  end_on        date,
  start_odo     numeric(10,1) not null check (start_odo >= 0),
  end_odo       numeric(10,1),
  from_place    text not null,
  to_place      text,
  purpose       text,
  kind          text not null default 'own' check (kind in ('own','hired_out')),
  dispatch_id   uuid references dispatch(id) on delete set null deferrable initially deferred,
  van_day_id    uuid references van_day(id) on delete set null deferrable initially deferred,
  customer_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,
  freight       numeric(14,2) not null default 0,                            -- earned on a hired-out trip
  status        text not null default 'open' check (status in ('open','closed','cancelled')),
  note          text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, number),
  check (end_odo is null or end_odo >= start_odo)
);
create unique index fleet_trip_dispatch on fleet_trip (dispatch_id) where dispatch_id is not null and status <> 'cancelled';
create unique index fleet_trip_vanday on fleet_trip (van_day_id) where van_day_id is not null and status <> 'cancelled';

create table fleet_trip_expense (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  trip_id     uuid not null references fleet_trip(id) on delete cascade deferrable initially deferred,
  head        text not null check (head in ('toll','parking','loading','driver_allowance','police_rto','repair','food','other')),
  amount      numeric(12,2) not null check (amount > 0),
  paid_by     text not null default 'driver' check (paid_by in ('driver','company','fastag')),
  note        text,
  toll_id     uuid,
  voucher_id  uuid references voucher(id) on delete set null deferrable initially deferred,
  created_at  timestamptz not null default now()
);

create table fleet_toll (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  vehicle_id  uuid references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  reg_no      text not null,
  at          timestamp not null,
  plaza       text,
  amount      numeric(12,2) not null,
  txn_id      text not null,
  trip_id     uuid references fleet_trip(id) on delete set null deferrable initially deferred,
  created_at  timestamptz not null default now(),
  unique (company_id, txn_id)
);

-- driver's running account: advance given (+), expenses he paid (-), cash returned (-), fines recovered (+)
create table fleet_driver_txn (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  driver_id   uuid not null references fleet_driver(id) on delete cascade deferrable initially deferred,
  date        date not null,
  kind        text not null check (kind in ('advance','expense','returned','recovery','paid_out')),
  amount      numeric(12,2) not null check (amount > 0),
  trip_id     uuid references fleet_trip(id) on delete set null deferrable initially deferred,
  ledger_id   uuid references ledger(id) on delete set null deferrable initially deferred,   -- cash or bank for advance / returned / paid out
  note        text,
  voucher_id  uuid references voucher(id) on delete set null deferrable initially deferred,
  created_at  timestamptz not null default now()
);
create index fleet_driver_txn_d on fleet_driver_txn (driver_id, date);

-- FLT-06 service
create table fleet_service_plan (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  vehicle_id  uuid not null references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  name        text not null,
  every_km    numeric(10,1) check (every_km is null or every_km > 0),
  every_days  int check (every_days is null or every_days > 0),
  last_km     numeric(10,1),
  last_on     date,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  check (every_km is not null or every_days is not null)
);

create table fleet_job (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,                                                -- FJ/0001
  vehicle_id   uuid not null references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  kind         text not null default 'service' check (kind in ('service','repair','breakdown','accident','tyre')),
  opened_on    date not null,
  closed_on    date,
  odometer     numeric(10,1),
  workshop     text,
  supplier_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,
  bill_no      text,
  complaint    text not null,
  work_done    text,
  plan_ids     uuid[] not null default '{}',
  parts        jsonb not null default '[]',                                  -- [{item_id, name, qty, value, doc_id}]
  stock_doc_ids uuid[] not null default '{}',
  parts_cost   numeric(14,2) not null default 0,
  labour_cost  numeric(14,2) not null default 0,
  outside_cost numeric(14,2) not null default 0,                             -- workshop bill before GST
  gst          numeric(14,2) not null default 0,
  status       text not null default 'open' check (status in ('open','closed','cancelled')),
  voucher_id   uuid references voucher(id) on delete set null deferrable initially deferred,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (company_id, number)
);

create table fleet_defect (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  vehicle_id  uuid not null references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  driver_id   uuid references fleet_driver(id) on delete set null deferrable initially deferred,
  reported_at timestamp not null default (now() at time zone 'Asia/Kolkata'),
  description text not null,
  severity    text not null default 'low' check (severity in ('low','high','unsafe')),
  photo       bytea,
  photo_mime  text,
  status      text not null default 'open' check (status in ('open','job','fixed','dismissed')),
  job_id      uuid references fleet_job(id) on delete set null deferrable initially deferred,
  created_at  timestamptz not null default now()
);

create table fleet_inspection (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  vehicle_id  uuid not null references fleet_vehicle(id) on delete cascade deferrable initially deferred,
  driver_id   uuid references fleet_driver(id) on delete set null deferrable initially deferred,
  at          timestamp not null default (now() at time zone 'Asia/Kolkata'),
  odometer    numeric(10,1),
  items       jsonb not null,                                                -- [{item, ok, note}]
  all_ok      boolean not null,
  created_at  timestamptz not null default now()
);

-- FLT-07 tyres
create table fleet_tyre (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  serial_no   text not null,
  make        text,
  size        text,
  cost        numeric(12,2) not null default 0 check (cost >= 0),
  bought_on   date,
  status      text not null default 'stock' check (status in ('stock','fitted','retread','scrapped')),
  vehicle_id  uuid references fleet_vehicle(id) on delete set null deferrable initially deferred,
  position    text,                                                          -- FL, FR, RLO, RLI, RRI, RRO, SPARE...
  fitted_odo  numeric(10,1),
  km_run      numeric(12,1) not null default 0,                              -- before the present fitting
  retreads    int not null default 0,
  retread_cost numeric(12,2) not null default 0,
  scrapped_on date,
  note        text,
  created_at  timestamptz not null default now(),
  unique (company_id, serial_no)
);
create unique index fleet_tyre_position on fleet_tyre (vehicle_id, position) where status = 'fitted';

create table fleet_tyre_move (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  tyre_id     uuid not null references fleet_tyre(id) on delete cascade deferrable initially deferred,
  date        date not null,
  action      text not null check (action in ('fit','remove','rotate','retread','scrap')),
  vehicle_id  uuid references fleet_vehicle(id) on delete set null deferrable initially deferred,
  position    text,
  odometer    numeric(10,1),
  km          numeric(12,1) not null default 0,                              -- run in the fitting that ended here
  cost        numeric(12,2) not null default 0,
  note        text,
  created_at  timestamptz not null default now()
);

-- FLT-08 postings to the books: one voucher for a batch of fleet costs
create table fleet_posting (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  date        date not null,
  voucher_id  uuid references voucher(id) on delete set null deferrable initially deferred,
  amount      numeric(14,2) not null,
  items       jsonb not null,                                                -- [{kind, id}]
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);
