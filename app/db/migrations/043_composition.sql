-- Numera 043: composition dealers pay tax on turnover at a rate that depends on what they do (rule 7 of the CGST Rules).
insert into setting_default (key, value, section, label, help) values
('gst.composition_category','"trader"','GST','Composition category','Only for a composition dealer. Trader 1% of taxable turnover; manufacturer 1% of turnover; restaurant 5%; services under section 10(2A) 6%')
on conflict (key) do nothing;
update setting_default set editable = true, options = '["trader","manufacturer","restaurant","services"]' where key = 'gst.composition_category';
