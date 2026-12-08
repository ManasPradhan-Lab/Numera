-- WhatsApp Business (WA-01..10): one WhatsApp service for every module.
-- Reused, not copied: numbers are Marketing's sending services with channel 'whatsapp' (mkt_provider, sealed keys, test
-- mode, webhook token); templates are mkt_template rows with channel 'whatsapp'; people and their WhatsApp consent are
-- mkt_contact / mkt_consent_log / mkt_suppression. Marketing campaigns keep their rows in mkt_message; everything else
-- (invoices, reminders, payslips, approvals, OTP, helpdesk, chat) is in wa_message below.

-- WA-02 template details Meta needs (header, footer), and what Meta said
alter table mkt_template
  add column wa_header_type   text not null default 'none' check (wa_header_type in ('none','text','document','image')),
  add column wa_header_text   text,
  add column wa_footer        text,
  add column wa_meta_id       text,
  add column wa_reject_reason text,
  add column wa_synced_at     timestamptz;

-- WA-01 company settings: hours, auto replies, routing, costs, payments
create table wa_setting (
  company_id       uuid primary key references company(id) on delete cascade,
  hours            jsonb not null default '{"mon":["09:30","18:30"],"tue":["09:30","18:30"],"wed":["09:30","18:30"],"thu":["09:30","18:30"],"fri":["09:30","18:30"],"sat":["09:30","14:00"],"sun":null}',
  holidays         date[] not null default '{}',
  welcome_on       boolean not null default true,
  welcome_text     text not null default 'Namaste! Thank you for messaging us. Type MENU for options, or write your question and our team will reply.',
  away_on          boolean not null default true,
  away_text        text not null default 'Thank you for your message. Our office is closed now; we will reply when we open.',
  menu_on          boolean not null default true,
  route_unknown    text not null default 'inbox' check (route_unknown in ('inbox','lead','ticket')),
  ticket_words     text not null default 'complaint, problem, not working, repair, defect, शिकायत',
  assign_mode      text not null default 'none' check (assign_mode in ('none','round_robin')),
  assign_users     uuid[] not null default '{}',
  last_assigned    uuid,
  portal_link_days int not null default 30 check (portal_link_days between 0 and 366),
  rates            jsonb not null default '{"marketing":0.8631,"utility":0.115,"authentication":0.115,"service":0.115}',
  free_service     int not null default 1000 check (free_service >= 0),
  monthly_limit    numeric(12,2) not null default 0 check (monthly_limit >= 0),
  alert_pct        int not null default 80 check (alert_pct between 1 and 100),
  pay_kind         text not null default 'upi' check (pay_kind in ('upi','razorpay')),
  razorpay_key_id  text,
  razorpay_secret  bytea,
  updated_at       timestamptz not null default now()
);

-- WA-01 facts about a WhatsApp number (from Meta, or typed)
create table wa_number (
  provider_id    uuid primary key references mkt_provider(id) on delete cascade,
  company_id     uuid not null references company(id) on delete cascade,
  display_phone  text,
  verified_name  text,
  quality        text not null default 'unknown' check (quality in ('green','yellow','red','unknown')),
  tier           text,                -- messaging limit tier, e.g. TIER_1K
  name_status    text,
  team           text,                -- sales, support, accounts ...
  synced_at      timestamptz
);

-- WA-04 which template each kind of business message uses
create table wa_purpose (
  company_id  uuid not null references company(id) on delete cascade,
  purpose     text not null check (purpose in ('invoice','receipt','reminder','approval','payslip','otp','order','payment','ticket','optin')),
  template_id uuid references mkt_template(id) on delete set null,
  provider_id uuid references mkt_provider(id) on delete set null,
  primary key (company_id, purpose)
);

-- WA-05 one conversation per company and mobile
create table wa_conversation (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  provider_id  uuid references mkt_provider(id) on delete set null,
  phone        text not null,
  name         text,
  contact_id   uuid references mkt_contact(id) on delete set null,
  ledger_id    uuid references ledger(id) on delete set null,
  employee_id  uuid references employee(id) on delete set null,
  user_id      uuid references app_user(id) on delete set null,     -- a staff member (approvals)
  lead_id      uuid,
  ticket_id    uuid,
  status       text not null default 'open' check (status in ('open','resolved')),
  assigned_to  uuid references app_user(id) on delete set null,
  labels       text[] not null default '{}',
  unread       int not null default 0,
  last_in_at   timestamptz,           -- the 24-hour service window runs from here
  last_msg_at  timestamptz not null default now(),
  last_text    text,
  first_reply_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (company_id, phone)
);
create index wa_conversation_list on wa_conversation (company_id, status, last_msg_at desc);

create table wa_message (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  conversation_id uuid not null references wa_conversation(id) on delete cascade,
  dir             text not null check (dir in ('in','out','note')),
  kind            text not null check (kind in ('text','template','document','image','audio','video','location','interactive','button','order','note','system')),
  body            text not null default '',
  media           jsonb,                -- {url, filename, caption, lat, lng, buttons:[...], items:[...]}
  template_id     uuid references mkt_template(id) on delete set null,
  purpose         text,                 -- invoice, reminder, payslip, approval, otp, ticket, order, payment, chat, bot, broadcast ...
  ref_table       text,
  ref_id          uuid,
  category        text check (category in ('marketing','utility','authentication','service')),
  status          text not null default 'queued' check (status in ('received','queued','sent','delivered','read','failed','skipped')),
  provider_id     uuid references mkt_provider(id) on delete set null,
  provider_ref    text,
  error           text,
  cost_inr        numeric(10,4) not null default 0,
  free            boolean not null default false,
  by_user         uuid references app_user(id) on delete set null,
  by_bot          boolean not null default false,
  sent_at         timestamptz,
  delivered_at    timestamptz,
  read_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index wa_message_conv on wa_message (conversation_id, created_at);
create index wa_message_ref on wa_message (provider_id, provider_ref) where provider_ref is not null;
create index wa_message_month on wa_message (company_id, created_at) where dir = 'out';
create unique index wa_message_in_ref on wa_message (company_id, provider_ref) where dir = 'in' and provider_ref is not null;   -- a webhook sent twice adds one message

create table wa_quick_reply (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  shortcut   text not null,
  text       text not null
);
create unique index wa_quick_reply_key on wa_quick_reply (company_id, lower(shortcut));

-- WA-09 keyword replies and self-service actions
create table wa_auto_rule (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  name       text not null,
  keywords   text not null,             -- comma separated
  match      text not null default 'exact' check (match in ('exact','contains')),
  action     text not null default 'reply' check (action in ('reply','menu','balance','last_invoice','statement','order_status','catalogue','ticket','lead','human')),
  reply      text,
  active     boolean not null default true,
  sort       int not null default 100,
  hits       int not null default 0,
  created_at timestamptz not null default now()
);

-- WA-07 catalogue, chat orders and payment links
create table wa_catalog (
  company_id uuid not null references company(id) on delete cascade,
  item_id    uuid not null references item(id) on delete cascade,
  code       text not null,             -- what the customer types: ORDER <code> <qty>
  price      numeric(14,2) check (price is null or price >= 0),   -- empty = the item's sale rate
  active     boolean not null default true,
  primary key (company_id, item_id)
);
create unique index wa_catalog_code on wa_catalog (company_id, lower(code));

create table wa_order (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  conversation_id uuid not null references wa_conversation(id) on delete cascade,
  ledger_id       uuid references ledger(id) on delete set null,
  number          text not null,
  lines           jsonb not null default '[]',   -- [{item_id, code, name, qty, rate, amount}]
  total           numeric(14,2) not null default 0,
  status          text not null default 'new' check (status in ('new','converted','cancelled')),
  sales_order_id  uuid references trade_doc(id) on delete set null,
  note            text,
  by_user         uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (company_id, number)
);

create table wa_pay_link (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  conversation_id uuid references wa_conversation(id) on delete set null,
  ledger_id       uuid references ledger(id) on delete set null,
  order_id        uuid references wa_order(id) on delete set null,
  bill_name       text,
  amount          numeric(14,2) not null check (amount > 0),
  note            text,
  kind            text not null default 'upi' check (kind in ('upi','razorpay')),
  token_hash      text not null unique,
  gateway_ref     text,
  status          text not null default 'open' check (status in ('open','reported','paid','cancelled')),
  utr             text,
  paid_on         date,
  receipt_id      uuid references voucher(id) on delete set null,
  expires_on      date not null,
  by_user         uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now()
);

-- WA-04 one-time codes (only the hash is kept)
create table wa_otp (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  phone      text not null,
  purpose    text not null,
  code_hash  text not null,
  tries      int not null default 0,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index wa_otp_phone on wa_otp (company_id, phone, created_at desc);
