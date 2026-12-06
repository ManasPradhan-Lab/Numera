-- INV-11 Kits and composite items: an item sold as a set of other items. A kit holds no stock of its own:
-- selling, delivering or taking back a kit moves its components.
alter table item add column if not exists is_kit boolean not null default false;
create table item_kit (
  kit_id       uuid not null references item(id) on delete cascade,
  component_id uuid not null references item(id),
  qty          numeric(14,3) not null check (qty > 0),
  primary key (kit_id, component_id),
  check (kit_id <> component_id)
);
