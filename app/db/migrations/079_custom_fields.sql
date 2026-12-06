-- Numera 079: PLT-06 custom fields. Fields the company adds to ledgers, items, vouchers (and invoices), orders and leads;
-- values kept per record (the record is not a foreign key because it can be in any of those tables).
create table if not exists custom_field (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  entity      text not null check (entity in ('ledger','item','voucher','trade_doc','lead')),
  key         text not null check (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  label       text not null,
  type        text not null check (type in ('text','number','date','choice','yes_no')),
  options     jsonb not null default '[]',
  required    boolean not null default false,
  on_print    boolean not null default false,
  sort        int not null default 0,
  is_active   boolean not null default true,
  unique (company_id, entity, key)
);

create table if not exists custom_value (
  company_id uuid not null references company(id) on delete cascade,
  field_id   uuid not null references custom_field(id) on delete cascade,
  record_id  uuid not null,
  value      jsonb not null,
  updated_by uuid references app_user(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (field_id, record_id)
);
create index if not exists custom_value_record on custom_value (record_id);
