-- Numera 002: reference data shared by all companies (filled by seed files)

create table state (
  code       char(2) primary key,          -- GST state code
  name       text not null,
  short      text,
  is_ut      boolean not null default false,
  is_active  boolean not null default true  -- 25 and 28 are old codes kept for history
);

create table currency (
  code      char(3) primary key,
  name      text not null,
  symbol    text not null,
  decimals  int not null default 2,
  subunit   text
);

-- GST Unique Quantity Codes
create table uqc (
  code  text primary key,
  name  text not null,
  kind  text not null check (kind in ('measure','count'))
);

-- GST rate slabs with effective dates (GST 2.0 from 22 Sep 2025: 0, 5, 18, 40 plus special rates)
create table gst_rate (
  rate        numeric(5,2) not null,
  valid_from  date not null,
  valid_to    date,
  label       text not null,
  note        text,
  primary key (rate, valid_from)
);

-- Templates copied into each new company
create table group_template (
  code          text primary key,
  name          text not null,
  parent_code   text references group_template(code),
  nature        char(1) not null check (nature in ('A','L','I','E')),
  affects_gross boolean not null default false,
  schedule3     text,                    -- Schedule III head used by financial statements
  sort          int not null
);

create table voucher_type_template (
  code        text primary key,          -- contra, payment, receipt, journal, sales, purchase, creditnote, debitnote, revjournal, memo ...
  name        text not null,
  shortcut    text,
  prefix      text not null,
  affects_books boolean not null default true,
  sort        int not null
);
