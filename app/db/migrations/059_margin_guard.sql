-- Numera 059: margin guard (AI-13). An item may carry its own minimum margin; the company has a default and a rule for
-- sales below cost or below the minimum margin (warn, block with owner override, or allow).
alter table item add column if not exists min_margin numeric(5,2) check (min_margin between 0 and 99);
insert into setting_default (key, value, section, label, help) values
('sales.min_margin','0','Sales','Minimum margin %','Margin on the selling price (before GST) below which a sale is flagged. 0 = flag only sales below cost. An item can have its own'),
('sales.below_margin','"warn"','Sales','Selling below cost or minimum margin','warn = save with a warning, block = refuse (owner can allow), allow = no check')
on conflict (key) do nothing;
update setting_default set editable = true where key in ('sales.min_margin','sales.below_margin');
update setting_default set options = '["warn","block","allow"]' where key = 'sales.below_margin';
