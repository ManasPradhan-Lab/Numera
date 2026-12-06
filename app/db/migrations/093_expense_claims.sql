-- HR-06 expense claims: employees claim what they spent for the business; approved claims are booked and repaid
-- from the bank or with salary.
insert into setting_default (key, value, section, label, help) values
('hr.claim_receipt_above','500','Payroll','Receipt needed above (Rs)','A claim line above this amount needs a bill or receipt attached before it can be submitted')
on conflict (key) do nothing;
update setting_default set editable = true where key = 'hr.claim_receipt_above';

create table expense_claim (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  employee_id  uuid not null references employee(id) on delete cascade,
  number       text not null,
  title        text not null,
  status       text not null default 'draft' check (status in ('draft','submitted','approved','rejected','posted','paid','cancelled')),
  pay_mode     text not null default 'bank' check (pay_mode in ('bank','salary')),
  total        numeric(14,2) not null default 0,
  submitted_at timestamptz,
  decided_by   uuid references app_user(id) on delete set null,
  decided_at   timestamptz,
  reason       text,
  voucher_id   uuid references voucher(id) on delete set null,
  pay_voucher_id uuid references voucher(id) on delete set null,
  pay_run_id   uuid references payroll_run(id) on delete set null,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (company_id, number)
);
create table expense_claim_line (
  id        uuid primary key default gen_random_uuid(),
  claim_id  uuid not null references expense_claim(id) on delete cascade,
  line_no   int not null,
  date      date not null,
  ledger_id uuid not null references ledger(id) on delete cascade,
  amount    numeric(14,2) not null check (amount > 0),
  bill_no   text,
  note      text
);
create table expense_receipt (
  id        uuid primary key default gen_random_uuid(),
  claim_id  uuid not null references expense_claim(id) on delete cascade,
  line_no   int not null,
  name      text not null,
  mime      text not null,
  size      int not null,
  data      bytea not null,
  created_at timestamptz not null default now()
);
