-- Items are never deleted one by one (they are made inactive); these let a whole company be removed cleanly.
alter table bom drop constraint if exists bom_item_id_fkey, add constraint bom_item_id_fkey foreign key (item_id) references item(id) on delete cascade;
alter table bom_line drop constraint if exists bom_line_item_id_fkey, add constraint bom_line_item_id_fkey foreign key (item_id) references item(id) on delete cascade;
alter table production_order drop constraint if exists production_order_item_id_fkey, add constraint production_order_item_id_fkey foreign key (item_id) references item(id) on delete cascade;
alter table production_order drop constraint if exists production_order_bom_id_fkey, add constraint production_order_bom_id_fkey foreign key (bom_id) references bom(id) on delete cascade;
alter table stock_doc drop constraint if exists stock_doc_bom_id_fkey, add constraint stock_doc_bom_id_fkey foreign key (bom_id) references bom(id) on delete set null;
alter table stock_doc drop constraint if exists stock_doc_production_order_id_fkey, add constraint stock_doc_production_order_id_fkey foreign key (production_order_id) references production_order(id) on delete set null;
