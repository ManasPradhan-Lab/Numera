-- UX-39 late-coming rule: every N late days in a month cut so many days' pay (0 = no rule).
insert into setting_default (key, value, section, label, help) values
('hr.late_every','0','Payroll','Late marks per cut (0 = off)','Every this many late days in a month (late beyond the shift''s grace) cut pay; 0 means late coming does not cut pay'),
('hr.late_cut_days','0.5','Payroll','Days cut each time','Days of pay cut for each full set of late marks, for example 0.5 for half a day')
on conflict (key) do nothing;
update setting_default set editable = true where key in ('hr.late_every','hr.late_cut_days');
