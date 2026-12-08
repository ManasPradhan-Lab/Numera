-- HDK-07 Support plans and billable ticket time. A support plan gives a customer an allowance of hours or tickets each month,
-- quarter, year or for the whole term, optionally its own SLA, and a rate for use above the allowance. Agents log time on
-- tickets into the shared timesheet table (project_id is now optional: a row belongs to a project, a ticket, or an activity).
-- Billing: plan customers pay for use above the allowance, others pay billable hours at the helpdesk hourly rate.
alter table timesheet alter column project_id drop not null,
  add column ticket_id uuid references hd_ticket(id) on delete cascade,
  add column activity text,
  add constraint timesheet_belongs check (project_id is not null or ticket_id is not null or activity is not null);
create index timesheet_ticket on timesheet (ticket_id) where ticket_id is not null;

create table hd_plan (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  customer_id   uuid not null references ledger(id) deferrable initially deferred,
  name          text not null,
  kind          text not null default 'hours' check (kind in ('hours','tickets')),
  quantity      numeric(8,2) not null check (quantity >= 0),        -- allowance each period
  period        text not null default 'month' check (period in ('month','quarter','year','term')),
  from_date     date not null,
  to_date       date not null check (to_date >= from_date),
  sla_id        uuid references hd_sla(id) on delete set null,
  contract_id   uuid references service_contract(id) deferrable initially deferred,   -- the AMC it comes with, if any
  overage_rate  numeric(14,2) not null default 0 check (overage_rate >= 0),         -- per hour or per ticket above the allowance
  status        text not null default 'active' check (status in ('active','ended')),
  note          text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index hd_plan_customer on hd_plan (company_id, customer_id);
create table hd_plan_bill (
  id            uuid primary key default gen_random_uuid(),
  plan_id       uuid not null references hd_plan(id) on delete cascade,
  period_from   date not null,
  qty           numeric(10,2) not null,
  amount        numeric(14,2) not null,
  voucher_id    uuid references voucher(id) deferrable initially deferred,
  created_at    timestamptz not null default now()
);
alter table hd_ticket add column plan_id uuid references hd_plan(id) on delete set null;
alter table hd_setting add column hour_rate numeric(14,2) not null default 0 check (hour_rate >= 0),
                       add column bill_item_id uuid references item(id) deferrable initially deferred;
