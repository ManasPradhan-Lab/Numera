-- HDK-06 Customer satisfaction and helpdesk reports: when a ticket is resolved the customer gets a one-ticket rating link
-- (#/rate/<token>, also on their My Tickets page) to give 1-5 and a comment; a low rating puts a note on the ticket.
alter table hd_ticket add column csat smallint check (csat between 1 and 5),
                      add column csat_comment text,
                      add column csat_at timestamptz,
                      add column csat_token_hash text unique;
alter table hd_setting add column csat_on boolean not null default true,
                       add column site_url text;                          -- the app address put in e-mailed links (set from the browser)
create index hd_ticket_csat on hd_ticket (company_id, csat_at) where csat is not null;
create index hd_ticket_created on hd_ticket (company_id, created_at);
