-- Quotations, sales orders, delivery challans, purchase orders and goods receipt notes.
-- These are not entries in the books. A challan or a GRN moves stock; the invoice or bill made from it later posts to the books.
create table if not exists trade_doc (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  kind            text not null check (kind in ('quotation','sales_order','delivery_challan','purchase_order','goods_receipt')),
  number          text not null,
  date            date not null,
  party_ledger_id uuid not null references ledger(id),
  branch_id       uuid references branch(id),
  ref_no          text,                   -- customer's PO number, supplier's challan number
  ref_date        date,
  due_date        date,                   -- quotation valid until, delivery by
  status          text not null default 'open' check (status in ('open','closed','cancelled')),  -- closed = short-closed by hand
  approval        text not null default 'approved' check (approval in ('pending','approved')),
  approved_by     uuid references app_user(id),
  approved_at     timestamptz,
  narration       text,
  doc             jsonb,                  -- party, place of supply, totals as computed on the day
  cancel_reason   text,
  created_by      uuid references app_user(id),
  created_at      timestamptz not null default now(),
  unique (company_id, kind, number)
);
create index if not exists trade_doc_party on trade_doc (company_id, kind, party_ledger_id, date);

create table if not exists trade_doc_line (
  doc_id       uuid not null references trade_doc(id) on delete cascade,
  line_no      int not null,
  item_id      uuid not null references item(id),
  description  text,
  godown_id    uuid references godown(id),
  qty          numeric(18,3) not null check (qty > 0),
  uqc          text not null references uqc(code),
  factor       numeric(18,6) not null default 1,
  rate         numeric(18,4) not null check (rate >= 0),
  discount_pct numeric(6,3) not null default 0,
  taxable      numeric(18,2) not null,
  gst_rate     numeric(5,2) not null,
  tax          numeric(18,2) not null default 0,
  from_doc_id  uuid references trade_doc(id),   -- the quotation or order line this line fulfils
  from_line_no int,
  primary key (doc_id, line_no)
);
create index if not exists trade_doc_line_from on trade_doc_line (from_doc_id, from_line_no);

-- An invoice or bill line can come from an order, challan or GRN line.
alter table voucher_item add column if not exists from_doc_id uuid references trade_doc(id);
alter table voucher_item add column if not exists from_line_no int;
create index if not exists voucher_item_from on voucher_item (from_doc_id, from_line_no);

-- Challans and GRNs move stock.
alter table stock_move add column if not exists trade_doc_id uuid references trade_doc(id) on delete cascade;
alter table stock_move drop constraint if exists stock_move_kind_check;
alter table stock_move add constraint stock_move_kind_check check (kind in ('opening','purchase','sale','sales_return','purchase_return','transfer','adjust','challan_out','goods_receipt'));

-- Purchase orders above this amount wait for the owner's approval (0 = no approval needed). Sales above a customer's credit limit are refused unless the owner overrides.
insert into setting_default (key, value, section, label, help) values
('pur.po_approval_limit','0','Purchase','Purchase orders needing approval above','Orders above this total wait for the owner to approve before goods can be received. 0 = no approval'),
('sales.credit_limit_check','"block"','Sales','When a customer is over the credit limit','block = refuse (owner can override), warn = allow with a warning, off = no check')
on conflict (key) do nothing;
