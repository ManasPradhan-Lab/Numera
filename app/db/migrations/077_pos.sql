-- Numera 077: POS-01..04 counter billing. A counter says where its stock and money go; a shift is one cashier's
-- session from opening cash to day-end count; a bill is a sales invoice plus a receipt for each way it was paid.
create table if not exists pos_counter (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  name            text not null,
  godown_id       uuid references godown(id) on delete set null,
  cash_ledger_id  uuid references ledger(id) on delete set null,
  upi_ledger_id   uuid references ledger(id) on delete set null,
  card_ledger_id  uuid references ledger(id) on delete set null,
  walkin_ledger_id uuid references ledger(id) on delete set null,
  is_active       boolean not null default true,
  unique (company_id, name)
);

create table if not exists pos_shift (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  counter_id    uuid not null references pos_counter(id) on delete cascade,
  number        text not null,
  date          date not null,
  opened_at     timestamptz not null default now(),
  opened_by     uuid references app_user(id) on delete set null,
  opening_cash  numeric(14,2) not null default 0,
  closed_at     timestamptz,
  closed_by     uuid references app_user(id) on delete set null,
  denominations jsonb,
  counted_cash  numeric(14,2),
  expected_cash numeric(14,2),
  difference    numeric(14,2),
  diff_voucher_id uuid references voucher(id) on delete set null,
  status        text not null default 'open' check (status in ('open','closed')),
  notes         text,
  unique (company_id, number)
);
create unique index if not exists pos_shift_one_open on pos_shift (counter_id) where status = 'open';

create table if not exists pos_bill (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  shift_id      uuid not null references pos_shift(id) on delete cascade,
  voucher_id    uuid references voucher(id) on delete set null,
  number        text,
  at            timestamptz not null default now(),
  total         numeric(14,2) not null,
  payments      jsonb not null default '[]',   -- [{mode, amount, ref, voucher_id}]
  tendered      numeric(14,2),
  change_given  numeric(14,2) not null default 0,
  on_credit     numeric(14,2) not null default 0,
  offline_id    text,
  made_offline_at timestamptz,
  unique (company_id, offline_id)
);

create table if not exists pos_cash_move (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  shift_id   uuid not null references pos_shift(id) on delete cascade,
  kind       text not null check (kind in ('pay_in','pay_out')),
  amount     numeric(14,2) not null check (amount > 0),
  note       text not null,
  voucher_id uuid references voucher(id) on delete set null,
  at         timestamptz not null default now()
);
