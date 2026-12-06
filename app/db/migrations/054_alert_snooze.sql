-- Numera 054: alerts a user has put off until a date (PLT-17). Alerts themselves are worked out live.
create table if not exists alert_snooze (
  user_id     uuid not null references app_user(id) on delete cascade,
  company_id  uuid not null references company(id) on delete cascade,
  code        text not null,
  until       date not null,
  primary key (user_id, company_id, code)
);
