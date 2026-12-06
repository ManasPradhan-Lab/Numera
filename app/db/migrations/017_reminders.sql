-- Payment reminders sent to customers, with the next follow-up date.
create table if not exists party_reminder (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) on delete cascade,
  reminded_on date not null,
  channel     text not null check (channel in ('letter','email','whatsapp','sms','phone','visit')),
  level       int not null default 1 check (level between 1 and 3),
  amount      numeric(18,2) not null default 0,
  note        text,
  next_on     date,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists party_reminder_ledger on party_reminder (ledger_id, reminded_on desc);
