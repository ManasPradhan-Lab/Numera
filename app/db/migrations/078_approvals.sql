-- Numera 078: PLT-03 approval workflows. Rules say which documents wait for approval (by type, amount or discount)
-- and who approves; a held voucher is saved as optional (outside the books) until approved; a held order waits with
-- approval = 'pending'. Each request keeps every approver's decision.
create table if not exists approval_rule (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references company(id) on delete cascade,
  doc_type         text not null check (doc_type in ('purchase_order','sales_order','purchase','payment','sales_discount')),
  min_amount       numeric(16,2) not null default 0,
  min_discount_pct numeric(6,2),
  approver_role    text,
  approver_user_id uuid references app_user(id) on delete set null,
  levels           int not null default 1 check (levels between 1 and 3),
  is_active        boolean not null default true,
  notes            text,
  created_at       timestamptz not null default now()
);

create table if not exists approval_request (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  doc_type     text not null,
  doc_table    text not null check (doc_table in ('voucher','trade_doc')),
  doc_id       uuid not null,
  number       text,
  amount       numeric(16,2) not null default 0,
  rule_id      uuid references approval_rule(id) on delete set null,
  levels       int not null default 1,
  reason       text,
  steps        jsonb not null default '[]',   -- [{user_id, name, decision, note, at}]
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_by uuid references app_user(id) on delete set null,
  requested_at timestamptz not null default now(),
  decided_at   timestamptz
);
create index if not exists approval_request_open on approval_request (company_id, status);
create index if not exists approval_request_doc on approval_request (doc_id);
