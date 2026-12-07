-- Numera 402: PUR-21 MSME 45-day tracker. What a supplier's Udyam registration is for (traders are outside the 45-day
-- rule), when it was last checked, reminders already sent for a bill, and the reasons for delay given in MSME Form I.
alter table ledger add column if not exists msme_activity text check (msme_activity in ('manufacturing','services','trading'));
alter table ledger add column if not exists msme_checked_on date;

create table if not exists msme_reminder (
  company_id uuid not null references company(id) on delete cascade,
  ledger_id  uuid not null references ledger(id) on delete cascade,
  bill       text not null,
  stage      text not null,                     -- d7 / d3 / d1 / over
  sent_at    timestamptz not null default now(),
  primary key (company_id, ledger_id, bill, stage)
);

create table if not exists msme_form1_reason (
  company_id uuid not null references company(id) on delete cascade,
  period     text not null,                     -- 2026-09-30 or 2027-03-31 (half-year end)
  ledger_id  uuid not null references ledger(id) on delete cascade,
  reason     text not null,
  updated_at timestamptz not null default now(),
  primary key (company_id, period, ledger_id)
);

insert into setting_default (key, value, section, label, help) values
('msme.alert_days', '"7,3,1"', 'Payables', 'MSME reminders (days before due)', 'Owner and accountant are told on the phone this many days before a micro or small supplier''s bill reaches its due date (comma separated), and again when it is overdue.')
on conflict (key) do nothing;
update setting_default set editable = true where key = 'msme.alert_days';
