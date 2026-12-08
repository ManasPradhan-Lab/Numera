-- Marketing module (MKT-01..04): audience (contacts, lists, segments), consent and compliance, templates, channel providers.
-- Self-contained: every table is mkt_*; links to CRM leads, customers (ledgers) and contact persons are optional, so the
-- module also works alone (sold without CRM or accounting) on its own contact list.

create table mkt_setting (
  company_id        uuid primary key references company(id) on delete cascade,
  sender_name       text,
  postal_address    text,                         -- shown in every email footer
  quiet_from        time not null default '21:00', -- promotional SMS / WhatsApp not sent from here ...
  quiet_to          time not null default '10:00', -- ... to here (TRAI: promotional 10:00-21:00 IST)
  freq_cap_week     int not null default 3 check (freq_cap_week between 0 and 50),   -- 0 = no cap
  email_needs_consent boolean not null default false,   -- false: email goes to "unknown" consent too, never to "no"
  stop_words        text not null default 'STOP, UNSUBSCRIBE, STOP ALL, UNSUB, बंद',
  dlt_entity_id     text,                          -- TRAI DLT principal entity ID
  double_optin      boolean not null default true,
  updated_at        timestamptz not null default now()
);

create table mkt_contact (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references company(id) on delete cascade,
  name             text not null,
  firm             text,
  email            text,
  phone            text,                          -- digits with country code, e.g. 919876543210
  city             text,
  state_code       char(2) references state(code),
  language         text not null default 'en',
  birthday         date,
  anniversary      date,
  tags             text[] not null default '{}',
  source           text not null default 'manual' check (source in ('manual','import','lead','customer','contact','form','survey','reply')),
  lead_id          uuid references lead(id) on delete set null,
  ledger_id        uuid references ledger(id) on delete set null,
  crm_contact_id   uuid references crm_contact(id) on delete set null,
  consent_email    text not null default 'unknown' check (consent_email in ('yes','no','unknown')),
  consent_sms      text not null default 'unknown' check (consent_sms in ('yes','no','unknown')),
  consent_whatsapp text not null default 'unknown' check (consent_whatsapp in ('yes','no','unknown')),
  email_status     text not null default 'ok' check (email_status in ('ok','bounced','invalid')),
  phone_status     text not null default 'ok' check (phone_status in ('ok','invalid')),
  unsub_token      text not null default replace(gen_random_uuid()::text, '-', ''),
  note             text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (email is not null or phone is not null)
);
create unique index mkt_contact_email on mkt_contact (company_id, lower(email)) where email is not null;
create unique index mkt_contact_phone on mkt_contact (company_id, phone) where phone is not null;
create unique index mkt_contact_unsub on mkt_contact (unsub_token);
create index mkt_contact_tags on mkt_contact using gin (tags);
create index mkt_contact_ledger on mkt_contact (ledger_id) where ledger_id is not null;
create index mkt_contact_lead on mkt_contact (lead_id) where lead_id is not null;

-- Every consent change, kept for proof (DPDP Act 2023): append only.
create table mkt_consent_log (
  id          bigserial primary key,
  company_id  uuid not null references company(id) on delete cascade,
  contact_id  uuid references mkt_contact(id) on delete set null,
  address     text not null,                    -- the email or phone it was about (kept after erasure as a hash)
  channel     text not null check (channel in ('email','sms','whatsapp')),
  value       text not null check (value in ('yes','no','unknown')),
  source      text not null,                    -- form, import, verbal, unsubscribe link, stop reply, double opt-in, staff, erase
  proof       text,                             -- form name, IP, message text
  by_user     uuid references app_user(id) on delete set null,
  at          timestamptz not null default now()
);
create index mkt_consent_log_contact on mkt_consent_log (contact_id, at desc);
-- Cascades from deleting a company or a contact run inside the foreign-key triggers (depth > 0) and pass.
create function mkt_consent_log_guard() returns trigger language plpgsql as $$
begin raise exception 'Consent history cannot be changed or deleted'; end $$;
create trigger mkt_consent_log_guard before update or delete on mkt_consent_log for each row
  when (pg_trigger_depth() = 0) execute function mkt_consent_log_guard();

-- Addresses never to be messaged again (unsubscribed, bounced, erased, complained), kept even when the contact is gone.
create table mkt_suppression (
  company_id  uuid not null references company(id) on delete cascade,
  kind        text not null check (kind in ('email','phone')),
  value       text not null,                    -- lower-case email or phone digits; sha256 hex for erased people
  channel     text not null default 'all' check (channel in ('all','email','sms','whatsapp')),
  reason      text not null check (reason in ('unsubscribed','bounced','complained','erased','manual','stop_reply')),
  at          timestamptz not null default now(),
  primary key (company_id, kind, value, channel)
);

create table mkt_list (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  kind        text not null default 'static' check (kind in ('static','segment')),
  rules       jsonb not null default '[]',      -- segment: [{field, op, value}], all must match
  note        text,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index mkt_list_name on mkt_list (company_id, lower(name));

create table mkt_list_member (
  list_id     uuid not null references mkt_list(id) on delete cascade,
  contact_id  uuid not null references mkt_contact(id) on delete cascade,
  added_at    timestamptz not null default now(),
  primary key (list_id, contact_id)
);
create index mkt_list_member_contact on mkt_list_member (contact_id);

-- Sending services. 'test' sends nothing and costs nothing. Secrets are sealed (AES-GCM) like other stored secrets.
create table mkt_provider (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  channel       text not null check (channel in ('email','sms','whatsapp')),
  kind          text not null check (kind in ('test','smtp','msg91','gupshup','kaleyra','twilio','meta','interakt','wati','gupshup_wa')),
  name          text not null,
  config        jsonb not null default '{}',    -- sender ID, phone number ID, account SID, base URL ... (no secrets)
  secret        bytea,                          -- API key / token, sealed
  rate_inr      numeric(8,4) not null default 0 check (rate_inr >= 0),   -- cost per message, for estimates
  is_default    boolean not null default false,
  active        boolean not null default true,
  hook_token    text not null default replace(gen_random_uuid()::text, '-', ''),  -- delivery reports URL
  last_test_at  timestamptz,
  last_test_ok  boolean,
  last_test_msg text,
  created_at    timestamptz not null default now(),
  unique (company_id, name)
);
create unique index mkt_provider_default on mkt_provider (company_id, channel) where is_default;
create unique index mkt_provider_hook on mkt_provider (hook_token);

create table mkt_template (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  channel       text not null check (channel in ('email','sms','whatsapp')),
  name          text not null,
  language      text not null default 'en',
  subject       text,                           -- email
  preheader     text,                           -- email
  blocks        jsonb not null default '[]',    -- email: [{type: heading|text|button|image|divider, text, url}]
  body          text not null default '',       -- sms / whatsapp text with {{name}} placeholders; email plain text made from blocks
  sms_type      text check (sms_type in ('promotional','service_implicit','service_explicit','transactional')),
  dlt_template_id text,
  sms_header    text,                           -- DLT sender header, 6 letters (promotional: 6 digits)
  wa_name       text,                           -- template name as approved by Meta
  wa_category   text check (wa_category in ('marketing','utility','authentication')),
  wa_status     text check (wa_status in ('draft','submitted','approved','rejected','paused')),
  buttons       jsonb not null default '[]',    -- whatsapp quick replies / URL buttons
  archived      boolean not null default false,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (channel <> 'email' or subject is not null),
  check (channel <> 'sms' or sms_type is not null),
  check (channel <> 'whatsapp' or (wa_name is not null and wa_category is not null and wa_status is not null))
);
create unique index mkt_template_name on mkt_template (company_id, channel, lower(name));

-- Every message (test sends now; campaigns and journeys later). One row per recipient per send.
create table mkt_message (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  contact_id    uuid references mkt_contact(id) on delete set null,
  channel       text not null check (channel in ('email','sms','whatsapp')),
  provider_id   uuid references mkt_provider(id) on delete set null,
  template_id   uuid references mkt_template(id) on delete set null,
  campaign_id   uuid,
  journey_id    uuid,
  variant       text,
  to_addr       text not null,
  subject       text,
  body          text not null,
  is_test       boolean not null default false,
  status        text not null default 'queued' check (status in ('queued','sent','delivered','read','failed','bounced','skipped')),
  skip_reason   text,
  provider_ref  text,
  error         text,
  track_token   text not null default replace(gen_random_uuid()::text, '-', ''),
  cost_inr      numeric(10,4) not null default 0,
  send_after    timestamptz,
  sent_at       timestamptz,
  delivered_at  timestamptz,
  read_at       timestamptz,
  opened_at     timestamptz,
  clicked_at    timestamptz,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now()
);
create unique index mkt_message_track on mkt_message (track_token);
create index mkt_message_contact on mkt_message (contact_id, created_at desc);
create index mkt_message_ref on mkt_message (provider_id, provider_ref) where provider_ref is not null;
create index mkt_message_queue on mkt_message (company_id, status, send_after) where status = 'queued';
