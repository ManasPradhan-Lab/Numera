-- SAL-10 Invoices and payment reminders sent by email from Numera through the company's own mail server (SMTP),
-- automatically when asked; WhatsApp stays a share link (wa.me), logged here when used. No paid service.
create table mail_setting (
  company_id       uuid primary key references company(id) on delete cascade,
  host             text not null,
  port             int not null default 587 check (port between 1 and 65535),
  security         text not null default 'starttls' check (security in ('starttls','tls','none')),
  username         text,
  password         bytea,                       -- sealed with the server key (aes-256-gcm), never returned
  from_name        text,
  from_email       text not null,
  reply_to         text,
  bcc_self         boolean not null default false,
  attach_pdf       boolean not null default true,
  invoice_subject  text,
  invoice_body     text,
  auto_invoice     boolean not null default false,
  auto_invoice_since timestamptz,              -- only invoices made after auto-send was turned on are sent
  auto_reminder    boolean not null default false,
  reminder_every   int not null default 7 check (reminder_every between 1 and 60),
  reminder_hour    int not null default 10 check (reminder_hour between 0 and 23),
  reminder_last_run date,
  run_as           uuid references app_user(id) on delete set null,   -- whose rights the automatic sends use
  updated_by       uuid references app_user(id) on delete set null,
  updated_at       timestamptz not null default now()
);

create table mail_log (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  kind        text not null check (kind in ('invoice','reminder','test')),
  channel     text not null default 'email' check (channel in ('email','whatsapp')),
  voucher_id  uuid references voucher(id) on delete set null,
  ledger_id   uuid references ledger(id) on delete set null,
  to_addr     text,
  cc          text,
  subject     text,
  body        text,
  level       int,
  auto        boolean not null default false,
  status      text not null default 'queued' check (status in ('queued','sent','failed','shared')),
  error       text,
  attempts    int not null default 0,
  next_at     timestamptz,
  message_id  text,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
create index mail_log_company on mail_log (company_id, created_at desc);
create index mail_log_voucher on mail_log (voucher_id) where voucher_id is not null;
-- An invoice is sent automatically once at most.
create unique index mail_log_auto_invoice on mail_log (voucher_id) where kind = 'invoice' and auto;
