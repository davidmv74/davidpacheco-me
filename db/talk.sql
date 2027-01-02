-- What you and the model say about a card. Run once, as the database owner, after schema.sql.
create table talk (
  id          integer generated always as identity primary key,
  item_id     integer not null references items on delete cascade,
  mine        boolean not null,            -- true for what you wrote, false for the model
  text        text not null check (text <> ''),
  offer_title text,                        -- a better version of the card, null when there is none
  offer_note  text,
  was_title   text,                        -- what the card said before you used that version, null until you do
  was_note    text,
  model       text,                        -- what answered
  cost        numeric,                     -- in dollars, as OpenRouter reported it
  at          timestamptz not null default now(),
  check ((offer_title is null) = (offer_note is null)),
  check ((was_title is null) = (was_note is null))
);
create index talk_by_item on talk (item_id, id);

grant select, insert, update on talk to workshop_app;
