-- Numera 080: INV-14 inventory-only mode. A company can keep stock without accounts (no vouchers or invoices; stock moves
-- through goods receipts, delivery challans, transfers, stock journals and counts), and a user can be limited to some godowns.
insert into setting_default (key, value, section, label, help) values
('inv.inventory_only','false','Inventory','Stock only, without accounts','Keep stock without accounts: goods receipts, delivery challans, transfers, stock journals and counts work; vouchers and invoices are refused')
on conflict (key) do nothing;
update setting_default set editable = true where key = 'inv.inventory_only';

create table if not exists user_godown (
  user_id    uuid not null references app_user(id) on delete cascade,
  company_id uuid not null references company(id) on delete cascade,
  godown_id  uuid not null references godown(id) on delete cascade,
  primary key (user_id, company_id, godown_id)
);
