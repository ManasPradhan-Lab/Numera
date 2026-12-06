-- Numera 074: MFG-03 work in progress. One godown per company holds materials issued to the shop floor;
-- issues and returns are stock transfers tagged with their production order.
alter table godown add column if not exists is_wip boolean not null default false;
create unique index if not exists godown_one_wip on godown (company_id) where is_wip;
