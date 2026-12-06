-- PLT-12 Backups: company backups kept in the database (gzip JSON of every row of the company).
-- Automatic ones are made daily and the last few kept; a person can make one at any time and download it.
create table if not exists company_backup (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  kind text not null check (kind in ('auto', 'manual', 'before_restore')),
  rows integer not null,
  bytes integer not null,
  data bytea not null,
  created_by uuid references app_user(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists company_backup_company on company_backup (company_id, created_at desc);

insert into setting_default (key, value, section, label, help) values
('sys.backup_keep','7','System','Automatic backups to keep','Numera makes one backup of the company each day and keeps this many (1 to 60). Backups you make yourself are kept until you remove them')
on conflict (key) do nothing;
update setting_default set editable = true where key = 'sys.backup_keep';
