-- RNT-03/04: a unit swapped mid-hire (broken one back, another out the same day) is charged once for that day.
alter table rent_move add column swap boolean not null default false;
-- what the return found (for the damage note and the bill)
alter table rent_move_line add column hours numeric(10,1);   -- meter hours used on hire (meter in less meter out)
