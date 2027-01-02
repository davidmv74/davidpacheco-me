-- What the decision model said about each find. Run once, as the database owner, after feeds.sql.
create table find_fits (
  find_id   integer primary key references finds on delete cascade,
  fit       real not null check (fit between 0 and 1),  -- how likely it is worth showing
  version   text not null,                              -- the model and the exact question it was asked
  at        timestamptz not null default now()
);

grant select, insert, update, delete on find_fits to workshop_app;
