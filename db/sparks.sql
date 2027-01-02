-- Two things to read and a question that links them, one a day. Run once, as the database owner, after remarks.sql.
-- Each spark is also a row in items (source 'spark', archived, its name is the question), so that what you say
-- about it is kept and grows into ideas like what you say about any card. The board never lists it as an idea.
create table sparks (
  item_id integer primary key references items on delete cascade,
  day     date not null unique default current_date,  -- one a day, even if two devices ask at once
  near    jsonb not null,                             -- {title, url, source, about}
  far     jsonb not null,
  model   text,
  cost    numeric                                     -- in dollars, as OpenRouter reported it
);

grant select, insert on sparks to workshop_app;
