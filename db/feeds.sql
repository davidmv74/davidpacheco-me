-- What the daily feeds bring in. Run once, as the database owner, after schema.sql.
-- This repo is public: no real topics and no passwords belong in this file.
create table finds (
  id         integer generated always as identity primary key,
  key        text not null unique,        -- the same thing always has the same key, so it comes in once
  source     text not null,               -- an id from content/feeds.ts
  kind       text not null,               -- one of the kinds in content/feeds.ts
  title      text not null check (title <> ''),
  summary    text not null default '',    -- plain text, '' when the feed gives none
  url        text not null,
  published  date,
  closes     date,
  rule       text,                        -- why code left it out, null if it didn't
  score      real not null default 0,     -- how well it fits the topics
  matched    text[] not null default '{}',
  answer     text check (answer in ('kept', 'no')), -- what you said, null until you do
  answered_at timestamptz,
  item_id    integer references items on delete set null,  -- the card it became
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);
create index finds_waiting on finds (score desc) where answer is null and rule is null;

-- What to look for. One word or phrase each, edited on the board.
create table topics (
  phrase text primary key check (phrase <> '')
);

-- One row each time a source is checked, so a feed that breaks shows up.
create table feed_checks (
  source   text not null,
  at       timestamptz not null default now(),
  found    integer not null default 0,
  new      integer not null default 0,
  left_out integer not null default 0,    -- of the new ones
  problem  text,                          -- null when it worked
  primary key (source, at)
);

grant select, insert, update, delete on finds, topics, feed_checks to workshop_app;
