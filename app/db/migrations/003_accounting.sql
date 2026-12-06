-- Numera 003: double-entry books (groups, ledgers, cost centres, vouchers)

create table account_group (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  code          text,                     -- template code for fixed groups (cap, sd, sales ...)
  name          text not null,
  parent_id     uuid references account_group(id),
  nature        char(1) not null check (nature in ('A','L','I','E')),
  affects_gross boolean not null default false,
  schedule3     text,
  is_fixed      boolean not null default false,
  sort          int not null default 1000,
  unique (company_id, code)
);
create unique index account_group_name on account_group (company_id, lower(name));

create table ledger (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  group_id        uuid references account_group(id),
  system_code     text,                   -- pl, cash, cgst_out ... for ledgers Numera creates
  name            text not null,
  alias           text,
  opening_balance numeric(18,2) not null default 0,   -- positive = debit, negative = credit
  is_bill_wise    boolean not null default false,
  credit_days     int,
  credit_limit    numeric(18,2),
  party_type      text check (party_type in ('customer','supplier','both')),
  gstin           text,
  gst_treatment   text check (gst_treatment in ('regular','composition','unregistered','consumer','sez','overseas','deemed_export')),
  state_code      char(2) references state(code),
  pan             text,
  tds_section     text,
  currency        char(3) references currency(code),
  bank            jsonb,                  -- {acno, ifsc, branch} for bank ledgers
  contact         jsonb not null default '{}'::jsonb,
  cost_centres_on boolean not null default false,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (group_id is not null or system_code = 'pl'),
  unique (company_id, system_code)
);
create unique index ledger_name on ledger (company_id, lower(name));

create table cost_category (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  unique (company_id, name)
);

create table cost_centre (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  category_id  uuid references cost_category(id),
  parent_id    uuid references cost_centre(id),
  name         text not null,
  unique (company_id, name)
);

create table voucher_type (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  code          text not null,
  base_type     text not null references voucher_type_template(code),
  name          text not null,
  shortcut      text,
  affects_books boolean not null default true,
  is_active     boolean not null default true,
  unique (company_id, code)
);

-- Separate number series per voucher type, branch or GST registration
create table number_series (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references company(id) on delete cascade,
  voucher_type_id     uuid not null references voucher_type(id) on delete cascade,
  branch_id           uuid references branch(id),
  gst_registration_id uuid references gst_registration(id),
  prefix              text not null default '',
  suffix              text not null default '',
  pad                 int not null default 4,
  next_no             int not null default 1,
  reset_yearly        boolean not null default true,
  is_default          boolean not null default false
);

create table voucher (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references company(id) on delete cascade,
  voucher_type_id     uuid not null references voucher_type(id),
  number              text,
  series_id           uuid references number_series(id),
  date                date not null,
  branch_id           uuid references branch(id),
  gst_registration_id uuid references gst_registration(id),
  party_ledger_id     uuid references ledger(id),
  ref_no              text,
  ref_date            date,
  place_of_supply     char(2) references state(code),
  narration           text,
  status              text not null default 'posted' check (status in ('draft','posted','cancelled')),
  is_optional         boolean not null default false,   -- does not hit books until made regular
  is_postdated        boolean not null default false,
  reverse_on          date,                              -- reversing journal: auto reverses on this date
  currency            char(3) references currency(code),
  fx_rate             numeric(18,6),
  source              jsonb,                             -- link to the sales invoice, bill etc. that made it
  created_by          uuid references app_user(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index voucher_company_date on voucher (company_id, date);
create unique index voucher_number on voucher (company_id, voucher_type_id, number) where number is not null and status <> 'cancelled';

create table voucher_line (
  id          uuid primary key default gen_random_uuid(),
  voucher_id  uuid not null references voucher(id) on delete cascade,
  line_no     int not null,
  ledger_id   uuid not null references ledger(id),
  dr          numeric(18,2) not null default 0 check (dr >= 0),
  cr          numeric(18,2) not null default 0 check (cr >= 0),
  narration   text,
  check ((dr = 0) <> (cr = 0)),           -- exactly one side on each line
  unique (voucher_id, line_no)
);
create index voucher_line_ledger on voucher_line (ledger_id);

-- Bill-wise references (new ref, against ref, advance, on account)
create table bill_ref (
  id              uuid primary key default gen_random_uuid(),
  voucher_line_id uuid not null references voucher_line(id) on delete cascade,
  ref_type        text not null check (ref_type in ('new','against','advance','on_account')),
  bill_name       text not null,
  due_date        date,
  amount          numeric(18,2) not null check (amount > 0)
);

create table cost_allocation (
  voucher_line_id uuid not null references voucher_line(id) on delete cascade,
  cost_centre_id  uuid not null references cost_centre(id),
  amount          numeric(18,2) not null check (amount > 0),
  primary key (voucher_line_id, cost_centre_id)
);

-- Cheque and bank details for bank lines (used by BRS and cheque register)
create table bank_instrument (
  voucher_line_id uuid primary key references voucher_line(id) on delete cascade,
  mode            text not null check (mode in ('cheque','neft','rtgs','imps','upi','card','dd','other')),
  instrument_no   text,
  instrument_date date,
  favouring       text,
  bank_date       date                    -- date cleared in the bank statement (BRS)
);

-- ---------- Guards ----------

-- 1. Every posted voucher must balance (total debit = total credit) and have 2+ lines.
create or replace function voucher_check_balance(v_id uuid) returns void language plpgsql as $$
declare d numeric; c numeric; n int; st text;
begin
  select status into st from voucher where id = v_id;
  if st is null or st <> 'posted' then return; end if;
  select coalesce(sum(dr),0), coalesce(sum(cr),0), count(*) into d, c, n from voucher_line where voucher_id = v_id;
  if n < 2 then raise exception 'Voucher % needs at least two lines', v_id; end if;
  if d <> c then raise exception 'Voucher % does not balance: debit % and credit %', v_id, d, c; end if;
end $$;

create or replace function voucher_line_balance_trg() returns trigger language plpgsql as $$
begin
  perform voucher_check_balance(coalesce(new.voucher_id, old.voucher_id));
  return null;
end $$;
create constraint trigger voucher_line_balanced after insert or update or delete on voucher_line
  deferrable initially deferred for each row execute function voucher_line_balance_trg();

create or replace function voucher_balance_trg() returns trigger language plpgsql as $$
begin
  perform voucher_check_balance(new.id);
  return null;
end $$;
create constraint trigger voucher_balanced after insert or update on voucher
  deferrable initially deferred for each row execute function voucher_balance_trg();

-- 2. No changes on or before the lock date (filed periods are frozen).
create or replace function company_lock_date(c_id uuid) returns date language sql stable as $$
  select nullif(value #>> '{}', '')::date from company_setting where company_id = c_id and key = 'acc.lock_date'
$$;

create or replace function voucher_lock_trg() returns trigger language plpgsql as $$
declare lk date;
begin
  lk := company_lock_date(coalesce(new.company_id, old.company_id));
  if lk is not null then
    if (tg_op in ('UPDATE','DELETE') and old.date <= lk) or (tg_op in ('INSERT','UPDATE') and new.date <= lk) then
      raise exception 'Books are locked up to %; this voucher cannot be changed', lk;
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger voucher_locked before insert or update or delete on voucher
  for each row execute function voucher_lock_trg();

create or replace function voucher_line_lock_trg() returns trigger language plpgsql as $$
declare vd date; cid uuid; lk date;
begin
  select date, company_id into vd, cid from voucher where id = coalesce(new.voucher_id, old.voucher_id);
  lk := company_lock_date(cid);
  if lk is not null and vd <= lk then
    raise exception 'Books are locked up to %; this voucher cannot be changed', lk;
  end if;
  return coalesce(new, old);
end $$;
create trigger voucher_line_locked before insert or update or delete on voucher_line
  for each row execute function voucher_line_lock_trg();

-- 3. Next number from a series (row-locked so two users never get the same number)
create or replace function next_voucher_number(s_id uuid) returns text language plpgsql as $$
declare s number_series; out text;
begin
  select * into s from number_series where id = s_id for update;
  out := s.prefix || lpad(s.next_no::text, s.pad, '0') || s.suffix;
  update number_series set next_no = next_no + 1 where id = s_id;
  return out;
end $$;

-- ---------- Reports helpers ----------

-- Lines that count in the books: posted, not optional, memo excluded, reversing journals only until reverse date
create or replace view book_line as
select v.company_id, v.id voucher_id, v.date, v.number, vt.base_type, l.ledger_id, l.dr, l.cr, v.reverse_on
from voucher v
join voucher_type vt on vt.id = v.voucher_type_id
join voucher_line l on l.voucher_id = v.id
where v.status = 'posted' and not v.is_optional and vt.affects_books;

-- Trial balance for a period: opening + movement + closing, per ledger
create or replace function trial_balance(c_id uuid, d_from date, d_to date)
returns table (ledger_id uuid, ledger text, group_name text, nature char(1),
               opening numeric, debit numeric, credit numeric, closing numeric)
language sql stable as $$
  with mv as (
    select bl.ledger_id,
      sum(case when bl.date < d_from then bl.dr - bl.cr else 0 end) pre,
      sum(case when bl.date between d_from and d_to then bl.dr else 0 end) d,
      sum(case when bl.date between d_from and d_to then bl.cr else 0 end) c
    from book_line bl
    where bl.company_id = c_id and bl.date <= d_to
      and (bl.reverse_on is null or bl.reverse_on > d_to)
    group by bl.ledger_id)
  select l.id, l.name, g.name, g.nature,
         l.opening_balance + coalesce(mv.pre,0),
         coalesce(mv.d,0), coalesce(mv.c,0),
         l.opening_balance + coalesce(mv.pre,0) + coalesce(mv.d,0) - coalesce(mv.c,0)
  from ledger l
  left join account_group g on g.id = l.group_id
  left join mv on mv.ledger_id = l.id
  where l.company_id = c_id
$$;
