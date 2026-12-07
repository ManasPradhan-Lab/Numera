-- VMS-05 Tenders: sealed bids (single or two-envelope), EMD, clarifications and corrigenda to all bidders,
-- opening by one or more people after the opening time, technical then commercial evaluation, award to a PO.
create table if not exists vms_tender (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,
  title        text not null,
  scope        text,
  lines        jsonb not null,                 -- [{item_id, item, qty, uqc, spec}]
  kind         text not null default 'two_envelope' check (kind in ('single','two_envelope')),
  criteria     jsonb not null default '[]',    -- technical criteria, each answered by the bidder
  category     text,                           -- approved suppliers of this category are invited on publishing
  emd_amount   numeric(18,2) not null default 0 check (emd_amount >= 0),
  terms        text,
  bid_due      timestamptz not null,
  opening_at   timestamptz not null,
  openers      int not null default 1 check (openers between 1 and 3),
  status       text not null default 'draft' check (status in ('draft','published','tech_open','opened','awarded','cancelled')),
  tech_open_by jsonb not null default '[]',    -- [{user, name, at}]
  com_open_by  jsonb not null default '[]',
  awarded_to   uuid references ledger(id) on delete set null,
  order_id     uuid references trade_doc(id) on delete set null,
  award_note   text,
  cancel_note  text,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  published_at timestamptz,
  unique (company_id, number),
  check (opening_at >= bid_due)
);

create table if not exists vms_tender_bidder (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  tender_id    uuid not null references vms_tender(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade,
  status       text not null default 'invited' check (status in ('invited','submitted','withdrawn','declined')),
  tech         jsonb,                          -- {answers: [text], note}
  file_name    text, file_mime text, file_data bytea,
  commercial   jsonb,                          -- {lines: [{rate, lead_days}], freight, other, payment_days, valid_until, note}: never shown before opening
  bid_hash     text,                           -- SHA-256 of the bid, given to the bidder as its receipt
  submitted_at timestamptz,
  submitted_by text,
  tech_result  text check (tech_result in ('qualified','disqualified')),
  tech_note    text,
  emd_status   text not null default 'none' check (emd_status in ('none','due','exempt','received','refunded','forfeited','adjusted')),
  emd_ref      text,
  emd_on       date,
  unique (tender_id, ledger_id)
);

create table if not exists vms_tender_query (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  tender_id    uuid not null references vms_tender(id) on delete cascade,
  ledger_id    uuid references ledger(id) on delete set null,
  question     text not null,
  answer       text,
  asked_at     timestamptz not null default now(),
  answered_at  timestamptz
);

create table if not exists vms_tender_notice (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  tender_id    uuid not null references vms_tender(id) on delete cascade,
  text         text not null,
  old_due      timestamptz,
  new_due      timestamptz,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now()
);
