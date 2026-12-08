-- PLM-01..08 Product lifecycle management (module "plm", migrations 1100-1149). Engineering parts with lifecycle and revisions,
-- engineering BOM revisions (draft, review, released, superseded), documents and drawings with file versions and check-out,
-- change requests (ECR), engineering change orders (ECO) with stages and approvers, and the impact of a change.
-- Works on its own: a part may or may not be linked to a stock item; releasing to manufacturing and costing is done only when
-- those modules are on.
create table plm_part (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  number      text not null,
  name        text not null,
  description text,
  category    text,
  uom         text not null default 'NOS',
  make_buy    text not null default 'make' check (make_buy in ('make','buy')),
  lifecycle   text not null default 'design' check (lifecycle in ('concept','design','prototype','released','obsolete')),
  revision    text not null default 'A',
  item_id     uuid references item(id) on delete set null,
  owner_id    uuid references app_user(id) on delete set null,
  lead_days   int check (lead_days is null or lead_days >= 0),
  unit_cost   numeric(18,4) check (unit_cost is null or unit_cost >= 0),   -- for parts not in stock (cost roll-up)
  tags        text[] not null default '{}',                               -- compliance: RoHS, REACH, BIS...
  note        text,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, number)
);
create unique index plm_part_item on plm_part (company_id, item_id) where item_id is not null;

create table plm_part_mfr (
  part_id      uuid not null references plm_part(id) on delete cascade,
  line_no      int not null,
  maker        text not null,
  maker_part   text,
  supplier_id  uuid references ledger(id) on delete set null,
  status       text not null default 'approved' check (status in ('approved','trial','blocked')),
  preferred    boolean not null default false,
  primary key (part_id, line_no)
);

create table plm_bom (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  part_id      uuid not null references plm_part(id) on delete cascade,
  rev          text not null,
  status       text not null default 'draft' check (status in ('draft','review','released','superseded')),
  output_qty   numeric(18,3) not null default 1 check (output_qty > 0),
  eco_id       uuid,
  released_on  date,
  mfg_bom_id   uuid references bom(id) on delete set null,
  note         text,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (part_id, rev)
);
create unique index plm_bom_one_released on plm_bom (part_id) where status = 'released';

create table plm_bom_line (
  bom_id       uuid not null references plm_bom(id) on delete cascade,
  line_no      int not null,
  part_id      uuid not null references plm_part(id) on delete cascade,
  qty          numeric(18,4) not null check (qty > 0),
  wastage_pct  numeric(6,2) not null default 0 check (wastage_pct >= 0 and wastage_pct < 100),
  ref_des      text,                                    -- position / reference designator
  note         text,
  primary key (bom_id, line_no)
);
create index plm_bom_line_part on plm_bom_line (part_id);

create table plm_part_rev (
  id          uuid primary key default gen_random_uuid(),
  part_id     uuid not null references plm_part(id) on delete cascade,
  rev         text not null,
  lifecycle   text not null,
  eco_id      uuid,
  on_date     date not null,
  note        text,
  by_user     uuid references app_user(id) on delete set null,
  at          timestamptz not null default now()
);

create table plm_doc (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  number         text not null,
  title          text not null,
  kind           text not null default 'drawing' check (kind in ('drawing','spec','cad','datasheet','test_report','work_instruction','other')),
  rev            text not null default 'A',
  status         text not null default 'draft' check (status in ('draft','released','obsolete')),
  part_id        uuid references plm_part(id) on delete set null,
  checked_out_by uuid references app_user(id) on delete set null,
  checked_out_at timestamptz,
  eco_id         uuid,
  note           text,
  created_by     uuid references app_user(id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (company_id, number)
);
create table plm_doc_file (
  doc_id     uuid not null references plm_doc(id) on delete cascade,
  version    int not null,
  rev        text not null,
  file_name  text not null,
  mime       text not null,
  size       int not null,
  data       bytea not null,
  note       text,
  by_user    uuid references app_user(id) on delete set null,
  at         timestamptz not null default now(),
  primary key (doc_id, version)
);

create table plm_stage (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  eco_kind    text not null check (eco_kind in ('bom','document','lifecycle','obsolete')),
  seq         int not null,
  name        text not null,
  rule        text not null default 'any' check (rule in ('any','all','none')),   -- none = no approval, whoever edits moves it on
  approvers   uuid[] not null default '{}',                                        -- empty = anyone who may edit
  unique (company_id, eco_kind, seq)
);

create table plm_ecr (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  number      text not null,
  title       text not null,
  problem     text,
  kind        text not null default 'improvement' check (kind in ('defect','cost','improvement','customer','supplier','compliance')),
  priority    text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  part_id     uuid references plm_part(id) on delete set null,
  source_ref  text,
  status      text not null default 'new' check (status in ('new','accepted','rejected','converted')),
  decision    text,
  eco_id      uuid,
  raised_by   uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, number)
);

create table plm_eco (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,
  title         text not null,
  kind          text not null check (kind in ('bom','document','lifecycle','obsolete')),
  reason        text,
  priority      text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  part_id       uuid references plm_part(id) on delete cascade,
  doc_id        uuid references plm_doc(id) on delete set null,
  ecr_id        uuid references plm_ecr(id) on delete set null,
  old_bom_id    uuid references plm_bom(id) on delete set null,
  new_bom_id    uuid references plm_bom(id) on delete set null,
  old_rev       text,
  new_rev       text,
  to_state      text check (to_state in ('concept','design','prototype','released','obsolete')),
  stage_id      uuid references plm_stage(id) on delete set null,
  status        text not null default 'draft' check (status in ('draft','in_review','approved','applied','cancelled')),
  effective_on  date,
  disposition   text not null default 'use_up' check (disposition in ('use_up','scrap','rework','return')),
  move_orders   boolean not null default false,
  update_cost   boolean not null default true,
  annual_qty    numeric(18,3),
  owner_id      uuid references app_user(id) on delete set null,
  due_on        date,
  applied_on    date,
  applied_by    uuid references app_user(id) on delete set null,
  result        jsonb,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);
-- plm_bom.eco_id, plm_ecr.eco_id and plm_doc.eco_id point back at plm_eco without a foreign key, so backups have no loop of references.

create table plm_eco_event (
  id         uuid primary key default gen_random_uuid(),
  eco_id     uuid not null references plm_eco(id) on delete cascade,
  stage_id   uuid references plm_stage(id) on delete set null,
  user_id    uuid references app_user(id) on delete set null,
  action     text not null check (action in ('approve','reject','comment','move','apply','cancel','create')),
  comment    text,
  at         timestamptz not null default now()
);
create index plm_eco_event_eco on plm_eco_event (eco_id, at);
