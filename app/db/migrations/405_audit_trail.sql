-- Numera 405: PLT-33 audit trail report (Companies Act: Accounts Rules 3(1), Audit Rules 11(g)). Each edit log row now
-- carries a SHA-256 of its own content, written by the database on insert; seals (also append-only) chain the row hashes
-- of each company in order, so a row changed or removed outside the app is found by the integrity check.
alter table audit_log add column if not exists row_hash bytea;

create or replace function audit_row_hash(r audit_log) returns bytea language sql immutable as $$
  select sha256(convert_to(concat_ws('|', r.id::text, to_char(r.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), coalesce(r.tenant_id::text, '-'), coalesce(r.company_id::text, '-'),
    coalesce(r.user_id::text, '-'), r.entity, r.entity_id, r.action, coalesce(r.before::text, '-'), coalesce(r.after::text, '-')), 'UTF8'))
$$;

create or replace function audit_log_hash() returns trigger language plpgsql as $$
begin
  new.row_hash := audit_row_hash(new);
  return new;
end $$;
drop trigger if exists audit_log_hash on audit_log;
create trigger audit_log_hash before insert on audit_log for each row execute function audit_log_hash();

-- Rows written before this check existed get their hash once, now (the append-only guard is lifted for this one statement).
alter table audit_log disable trigger audit_log_no_update;
update audit_log a set row_hash = audit_row_hash(a) where row_hash is null;
alter table audit_log enable trigger audit_log_no_update;

create table if not exists audit_seal (
  id          bigint generated always as identity primary key,
  company_id  uuid not null,
  from_id     bigint not null,     -- first audit_log id covered (exclusive of the previous seal)
  upto_id     bigint not null,     -- last audit_log id covered
  rows        int not null,
  prev_digest bytea,
  digest      bytea not null,      -- sha256(prev_digest || row hashes in id order)
  made_at     timestamptz not null default now()
);
create index if not exists audit_seal_company on audit_seal (company_id, upto_id);
drop trigger if exists audit_seal_no_update on audit_seal;
create trigger audit_seal_no_update before update or delete on audit_seal for each row execute function audit_log_block_change();
