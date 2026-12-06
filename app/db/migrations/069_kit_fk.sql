-- Removing a company removes its items; kit lines go with them.
alter table item_kit drop constraint item_kit_component_id_fkey,
  add constraint item_kit_component_id_fkey foreign key (component_id) references item(id) on delete cascade;
