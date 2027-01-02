-- Ideas that grow from what you say about a card. Run once, as the database owner, after talk.sql.
-- The card an offered idea was saved as, null until it is. The words it grew from are the message before the offer.
alter table talk add column saved_as integer unique references items on delete set null;
