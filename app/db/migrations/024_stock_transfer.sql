-- Numera 024: stock transfer between godowns (ST02). Not an accounting entry; two stock movements per line, out of one godown and into the other.
create table if not exists stock_doc (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  kind           text not null default 'transfer' check (kind in ('transfer')),
  number         text not null,
  date           date not null,
  from_godown_id uuid not null references godown(id) deferrable initially deferred,
  to_godown_id   uuid not null references godown(id) deferrable initially deferred,
  lines          jsonb not null,      -- [{line_no, item_id, qty, uqc, factor}] as entered
  narration      text,
  status         text not null default 'posted' check (status in ('posted','cancelled')),
  cancel_reason  text,
  created_by     uuid references app_user(id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (company_id, kind, number),
  check (from_godown_id <> to_godown_id)
);
alter table stock_move add column if not exists stock_doc_id uuid references stock_doc(id) on delete cascade;
