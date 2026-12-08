-- RNT-06: late days are charged rent as usual; the late fee is an extra % of the day rate on top, off unless set.
alter table rent_setting alter column late_fee_pct set default 0;
update rent_setting set late_fee_pct = 0 where late_fee_pct = 100;
-- what a bill covered, for the rent bills list
alter table rent_bill add column number text;
