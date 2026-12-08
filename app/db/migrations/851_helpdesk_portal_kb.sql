-- HDK-04 Help centre, customer ticket portal and channels: a public help-centre link per company (knowledge base and a web
-- form), private links for each customer contact to follow and answer their tickets, an intake key for e-mail and WhatsApp
-- providers to post messages in (a reply quoting the ticket number joins that ticket), and e-mail of replies through SMTP.
-- HDK-05 Knowledge base: categories and articles (draft / published, public / internal), views and helpful votes.
alter table hd_setting add column public_key text unique,                 -- help-centre link (#/help/<key>): public by design
                       add column intake_hash text,                       -- sha256 of the e-mail / WhatsApp intake key
                       add column email_replies boolean not null default false,
                       add column portal_on boolean not null default true;

create table hd_contact_link (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  customer_id  uuid references ledger(id) on delete set null,
  name         text not null,
  email        text,
  phone        text,
  token_hash   text not null unique,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at   timestamptz
);
create index hd_contact_link_company on hd_contact_link (company_id);

create table hd_inbound (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  channel     text not null check (channel in ('email','whatsapp')),
  sender      text not null,
  subject     text,
  body        text not null,
  ticket_id   uuid references hd_ticket(id) on delete set null,
  outcome     text not null check (outcome in ('new','reply','ignored')),
  note        text,
  received_at timestamptz not null default now()
);
create index hd_inbound_company on hd_inbound (company_id, received_at desc);

create table hd_outbound (
  id         uuid primary key default gen_random_uuid(),
  ticket_id  uuid not null references hd_ticket(id) on delete cascade,
  to_addr    text not null,
  subject    text not null,
  status     text not null check (status in ('sent','failed')),
  error      text,
  sent_at    timestamptz not null default now()
);

create table hd_kb_category (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  name       text not null,
  sort       int not null default 0
);
create unique index hd_kb_category_name on hd_kb_category (company_id, lower(name));

create table hd_kb_article (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  category_id uuid references hd_kb_category(id) on delete set null,
  title       text not null,
  body        text not null,
  status      text not null default 'draft' check (status in ('draft','published')),
  visibility  text not null default 'public' check (visibility in ('public','internal')),
  tags        text[] not null default '{}',
  views       int not null default 0,
  helpful     int not null default 0,
  not_helpful int not null default 0,
  created_by  uuid references app_user(id) on delete set null,
  updated_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index hd_kb_article_title on hd_kb_article (company_id, lower(title));
