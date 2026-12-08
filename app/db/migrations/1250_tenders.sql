-- GEM-01..10 Government tenders (module "tenders", migrations 1250-1299). Tenders found on GeM, CPPP, state e-procurement and
-- PSU portals; the bid on each (stages, go/no-go, dates, checklist, price build-up, results, reverse auction); EMD and
-- performance security (with books entries, bank guarantees through Treasury when it is on); GeM orders, LOAs and work
-- orders with consignees and delivery; CRAC and payment tracking per consignee invoice; the bid document library.
-- Works on its own: sales orders, invoices, vouchers and Treasury guarantees are used only when those modules are on.

create table gt_settings (
  company_id   uuid primary key references company(id) on delete cascade,
  profile      jsonb not null default '{}',   -- udyam_no, mse (micro|small|medium|none), owner_class (general|sc_st|women), startup_no, startup_to, mii (class1|class2|none), local_pct, gem_seller_id, turnover {FY: amount}, experience_years
  crac_days    int not null default 10 check (crac_days between 1 and 90),       -- consignee must give CRAC within these days of delivery
  pay_days     int not null default 10 check (pay_days between 1 and 120),       -- buyer pays within these days of CRAC (GeM terms)
  ld_pct_week  numeric(5,2) not null default 0.5 check (ld_pct_week between 0 and 10),
  ld_cap_pct   numeric(5,2) not null default 10 check (ld_cap_pct between 0 and 100),
  bank_rate    numeric(5,2) not null default 5.75 check (bank_rate between 0 and 30),  -- RBI bank rate for MSMED Act interest (3 x bank rate)
  margin_pct   numeric(5,2) not null default 12 check (margin_pct between -50 and 500),
  updated_at   timestamptz not null default now()
);

create table gt_watch (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  keywords    text[] not null default '{}',
  states      text[] not null default '{}',
  sources     text[] not null default '{}',
  min_value   numeric(18,2),
  max_value   numeric(18,2),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (company_id, name)
);

create table gt_competitor (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  gstin       text,
  mse         boolean not null default false,
  note        text,
  created_at  timestamptz not null default now()
);
create unique index gt_competitor_name on gt_competitor (company_id, lower(name));

create table gt_tender (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,                          -- our own TND/0001
  source       text not null default 'gem' check (source in ('gem','cppp','state','psu','defence','railways','private','other')),
  portal       text,                                   -- e.g. eprocure.gov.in, mahatenders.gov.in
  ref_no       text,                                   -- bid / tender id on the portal (GEM/2026/B/1234567)
  title        text not null,
  buyer_org    text,                                   -- ministry / department / PSU
  buyer_office text,
  state        text,                                   -- state code (2 digits) or null
  category     text,
  value_est    numeric(18,2) check (value_est is null or value_est >= 0),
  qty_note     text,
  emd_amount   numeric(18,2) not null default 0 check (emd_amount >= 0),
  emd_exempt_ok boolean not null default true,         -- tender allows EMD exemption for MSE / startups
  pbg_pct      numeric(5,2) not null default 0 check (pbg_pct between 0 and 100),
  tender_fee   numeric(18,2) not null default 0 check (tender_fee >= 0),
  bid_type     text not null default 'two_bid' check (bid_type in ('single','two_bid','ra','l1','direct')),
  mse_pref     boolean not null default true,          -- MSE purchase preference applies
  mii_applies  boolean not null default true,          -- Make in India (local content) preference applies
  startup_relax boolean not null default false,        -- prior turnover / experience relaxed for startups
  min_turnover numeric(18,2),                          -- average annual turnover asked for
  min_experience int,                                  -- years of past supply asked for
  published_on date,
  prebid_at    timestamptz,
  query_by     date,
  due_at       timestamptz,                            -- bid submission end
  opening_at   timestamptz,
  url          text,
  description  text,
  status       text not null default 'new' check (status in ('new','evaluating','no_go','preparing','submitted','tech_open','fin_open','ra','won','lost','cancelled')),
  owner_id     uuid references app_user(id) on delete set null,
  watch_score  int not null default 0,
  watch_hits   text[] not null default '{}',
  go_marks     jsonb not null default '[]',            -- [{name, weight, mark 0..5}]
  go_note      text,
  price        jsonb not null default '{}',            -- {lines:[{text, qty, unit_cost}], margin_pct, freight, other, gst_rate}
  quoted       numeric(18,2),                          -- our bid value (before GST)
  submitted_at timestamptz,
  tech_result  text check (tech_result is null or tech_result in ('qualified','disqualified')),
  our_rank     int,
  l1_value     numeric(18,2),
  result_on    date,
  loss_reason  text check (loss_reason is null or loss_reason in ('price','technical','eligibility','late','cancelled_by_buyer','other')),
  result_note  text,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (company_id, number)
);
create unique index gt_tender_ref on gt_tender (company_id, source, lower(ref_no)) where ref_no is not null;
create index on gt_tender (company_id, status, due_at);

create table gt_corrigendum (
  id          uuid primary key default gen_random_uuid(),
  tender_id   uuid not null references gt_tender(id) on delete cascade,
  on_date     date not null,
  what        text not null,
  old_due     timestamptz,
  new_due     timestamptz,
  by_user     uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table gt_task (
  id          uuid primary key default gen_random_uuid(),
  tender_id   uuid not null references gt_tender(id) on delete cascade,
  title       text not null,
  assignee_id uuid references app_user(id) on delete set null,
  due_on      date,
  done        boolean not null default false,
  done_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table gt_doc (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  kind        text not null check (kind in ('gst','pan','udyam','startup','iso','turnover_ca','itr','balance_sheet','experience','oem_auth','bis','mii_cert','bank_solvency','power_of_attorney','other')),
  title       text not null,
  number      text,
  issued_on   date,
  valid_to    date,
  file        bytea,
  file_name   text,
  mime        text,
  note        text,
  created_at  timestamptz not null default now(),
  check (valid_to is null or issued_on is null or valid_to >= issued_on)
);
create index on gt_doc (company_id, valid_to);

create table gt_check (
  tender_id   uuid not null references gt_tender(id) on delete cascade,
  line_no     int not null,
  title       text not null,
  doc_id      uuid references gt_doc(id) on delete set null,
  required    boolean not null default true,
  done        boolean not null default false,
  primary key (tender_id, line_no)
);

create table gt_bidder (
  id            uuid primary key default gen_random_uuid(),
  tender_id     uuid not null references gt_tender(id) on delete cascade,
  competitor_id uuid references gt_competitor(id) on delete set null,
  is_us         boolean not null default false,
  name          text not null,
  quoted        numeric(18,2),
  tech_ok       boolean not null default true,
  mse           boolean not null default false,
  rank          int
);

create table gt_ra_round (
  tender_id   uuid not null references gt_tender(id) on delete cascade,
  round       int not null,
  our_price   numeric(18,2) not null check (our_price > 0),
  l1_price    numeric(18,2),
  our_rank    int,
  at          timestamptz not null default now(),
  primary key (tender_id, round)
);

create table gt_order (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  tender_id     uuid references gt_tender(id) on delete set null,
  kind          text not null default 'gem' check (kind in ('gem','loa','work_order','po','rate_contract')),
  order_no      text not null,                           -- GeM contract no. (GEMC-...), LOA or work order number
  order_date    date not null,
  buyer_org     text not null,
  buyer_ledger_id uuid references ledger(id) on delete set null,   -- the customer in the books
  value         numeric(18,2) not null check (value >= 0),        -- before GST
  deliver_by    date,
  pbg_pct       numeric(5,2) not null default 0 check (pbg_pct between 0 and 100),
  ld_pct_week   numeric(5,2),
  ld_cap_pct    numeric(5,2),
  status        text not null default 'open' check (status in ('open','delivered','closed','cancelled')),
  sales_order_id uuid references trade_doc(id) on delete set null,
  note          text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, order_no)
);

create table gt_order_line (
  order_id    uuid not null references gt_order(id) on delete cascade,
  line_no     int not null,
  item_id     uuid references item(id) on delete set null,
  description text not null,
  qty         numeric(18,3) not null check (qty > 0),
  rate        numeric(18,2) not null check (rate >= 0),
  gst_rate    numeric(5,2) not null default 18,
  primary key (order_id, line_no)
);

create table gt_consignee (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references gt_order(id) on delete cascade,
  name        text not null,
  address     text,
  state       text,
  deliver_by  date,
  value       numeric(18,2) not null default 0
);

create table gt_delivery (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  order_id      uuid not null references gt_order(id) on delete cascade,
  consignee_id  uuid references gt_consignee(id) on delete set null,
  voucher_id    uuid references voucher(id) on delete set null,   -- the sales invoice in the books
  invoice_no    text not null,
  invoice_date  date not null,
  amount        numeric(18,2) not null check (amount > 0),         -- invoice total with GST
  taxable       numeric(18,2),
  delivered_on  date,
  crac_on       date,
  crac_no       text,
  auto_crac     boolean not null default false,
  paid_on       date,
  paid_amount   numeric(18,2),
  gst_tds       numeric(18,2) not null default 0,
  it_tds        numeric(18,2) not null default 0,
  ld            numeric(18,2) not null default 0,
  other_ded     numeric(18,2) not null default 0,
  receipt_voucher_id uuid references voucher(id) on delete set null,
  note          text,
  created_at    timestamptz not null default now(),
  check (crac_on is null or delivered_on is null or crac_on >= delivered_on)
);
create index on gt_delivery (company_id, paid_on);

create table gt_security (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  kind          text not null check (kind in ('emd','pbg')),
  tender_id     uuid references gt_tender(id) on delete set null,
  order_id      uuid references gt_order(id) on delete set null,
  mode          text not null check (mode in ('online','dd','bg','fdr','exempt','declaration','epbg')),
  amount        numeric(18,2) not null default 0 check (amount >= 0),
  ref_no        text,
  bank_ledger_id uuid references ledger(id) on delete set null,
  paid_on       date not null,
  valid_to      date,
  claim_until   date,
  status        text not null default 'held' check (status in ('held','exempt','refunded','forfeited','adjusted','released','invoked')),
  exempt_reason text,
  voucher_id    uuid references voucher(id) on delete set null,
  close_voucher_id uuid references voucher(id) on delete set null,
  lc_bg_id      uuid references lc_bg(id) on delete set null,
  closed_on     date,
  note          text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  check (kind = 'emd' and tender_id is not null or kind = 'pbg' and order_id is not null)
);
create index on gt_security (company_id, status, valid_to);
