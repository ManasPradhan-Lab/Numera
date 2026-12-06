-- ACC-19 Cost categories and job costing.
-- A line can be split over cost centres of several categories; within each category the split must add up to the line.
alter table cost_category add column if not exists for_revenue boolean not null default true,   -- income and expense lines
                          add column if not exists for_other boolean not null default false;    -- asset and liability lines (e.g. WIP, advances)
alter table cost_centre add column if not exists is_job boolean not null default false,
                        add column if not exists job_status text not null default 'open' check (job_status in ('open', 'closed')),
                        add column if not exists job_budget numeric(18,2) check (job_budget is null or job_budget >= 0),
                        add column if not exists job_value numeric(18,2) check (job_value is null or job_value >= 0),
                        add column if not exists customer_ledger_id uuid references ledger(id),
                        add column if not exists starts_on date,
                        add column if not exists closed_on date,
                        add column if not exists notes text;
