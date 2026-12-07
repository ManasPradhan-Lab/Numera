-- Numera 450: VMS-01 supplier registration and onboarding.
-- Suppliers register through an open link (shared on the website or by WhatsApp) or a personal invite. They fill a
-- questionnaire, GSTIN / PAN / Udyam / bank details and documents, accept the code of conduct and declare related parties.
-- Numera checks the details (GSTIN check character, PAN inside the GSTIN, Udyam and IFSC format, duplicates by PAN, GSTIN
-- or bank account). The application then goes through 1 to 3 approval steps (purchase, finance, owner), each by a
-- different person. The final approval makes the supplier ledger, the vendor profile and, if asked, the portal login.
-- An application sent back for corrections is fixed by the supplier from its own status link.
create table if not exists vms_setting (
  company_id    uuid primary key references company(id) on delete cascade,
  steps         int not null default 2 check (steps between 1 and 3),   -- 1 final; 2 purchase + finance; 3 purchase + finance + owner
  coc_text      text,                                                    -- code of conduct shown to suppliers
  categories    text[] not null default '{}',                            -- supplier categories offered on the form
  updated_at    timestamptz not null default now()
);

create table if not exists supplier_reg_link (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  kind          text not null check (kind in ('open','invite')),
  token_hash    text not null unique,
  firm          text,                       -- invite: who it was sent to
  email         text,
  expires       date not null,
  used_at       timestamptz,                -- invite: used once
  revoked_at    timestamptz,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now()
);
create unique index if not exists supplier_reg_link_open on supplier_reg_link (company_id) where kind = 'open' and revoked_at is null;

create table if not exists supplier_application (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,
  link_id       uuid references supplier_reg_link(id) on delete set null,
  status_hash   text unique,                -- the supplier's own link to see status and fix a returned application
  firm          text not null,
  constitution  text check (constitution in ('proprietor','partnership','llp','pvt_ltd','public_ltd','huf','trust','other')),
  person        text,
  phone         text,
  email         text,
  gstin         text,
  pan           text,
  udyam_no      text,
  msme_type     text check (msme_type in ('micro','small','medium')),
  address       text,
  city          text,
  pin           text,
  state_code    text,
  categories    text[] not null default '{}',
  products      text,
  turnover      numeric(16,2),              -- last year, rupees
  years         int,
  capacity      text,
  certifications text,
  client_refs   text,
  bank          jsonb,                      -- {holder, acno, ifsc, bank, branch}
  related       boolean not null default false,
  related_note  text,
  coc_accepted_at timestamptz,
  status        text not null default 'submitted' check (status in ('submitted','returned','approved','rejected')),
  step          int not null default 0,     -- approval steps done so far
  history       jsonb not null default '[]',-- [{at, by, by_id, act, step, note}]
  reason        text,                       -- sent back or rejected: why
  ledger_id     uuid references ledger(id) on delete set null,
  login_id      uuid references vendor_login(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (company_id, number)
);
create index if not exists supplier_application_open on supplier_application (company_id, status);

create table if not exists supplier_application_doc (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references supplier_application(id) on delete cascade,
  kind           text not null,
  name           text not null,
  mime           text not null,
  bytes          bytea not null,
  expires_on     date,
  created_at     timestamptz not null default now()
);
create index if not exists supplier_application_doc_app on supplier_application_doc (application_id);
