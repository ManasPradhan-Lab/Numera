-- Numera 041: input tax credit type per item (GST-05). Blocked credit (section 17(5)) is added to cost instead of input tax; capital goods are tracked apart.
alter table item add column if not exists itc_type text not null default 'inputs' check (itc_type in ('inputs','capital_goods','input_services','blocked'));
alter table voucher_item add column if not exists itc text not null default 'eligible' check (itc in ('eligible','blocked'));
update item set itc_type = 'input_services' where is_service and itc_type = 'inputs';
