-- Numera 076: MFG-04 job work. Out: goods sent to a job worker (Section 143) sit in a godown kept for that job worker,
-- still the principal's stock; receipts back are a stock journal (processed) or a transfer (unprocessed). In: goods of
-- principals held as job worker (not own stock), kept as a register only.
alter table godown add column if not exists job_ledger_id uuid references ledger(id) on delete set null;
create unique index if not exists godown_one_per_job_worker on godown (company_id, job_ledger_id) where job_ledger_id is not null;

create table if not exists jobwork_doc (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  direction       text not null check (direction in ('out','in')),
  kind            text not null check (kind in ('send','receive')),
  number          text not null,
  date            date not null,
  party_ledger_id uuid not null references ledger(id) on delete cascade,
  challan_id      uuid references jobwork_doc(id) on delete cascade,   -- a receipt names the challan it settles
  their_no        text,                                                -- job worker's / principal's challan number
  their_date      date,
  nature          text,                                                -- nature of job work
  lines           jsonb not null default '[]',   -- send: [{line_no,item_id,item,uqc,qty,rate,value,goods_type}] receive (out): [{challan_line,item_id,qty,waste}] + made: [{item_id,qty}]
  made            jsonb not null default '[]',
  stock_doc_id    uuid references stock_doc(id) on delete set null,
  waste_doc_id    uuid references stock_doc(id) on delete set null,   -- process loss on an unprocessed return
  status          text not null default 'posted' check (status in ('posted','cancelled')),
  cancel_reason   text,
  created_by      uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (company_id, direction, number)
);
create index if not exists jobwork_doc_party on jobwork_doc (company_id, direction, party_ledger_id, date);
