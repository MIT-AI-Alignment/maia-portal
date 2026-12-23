-- The room each week, for a cohort whose room changed during the term; "room" is the one it is usually in.
alter table portal.cohorts add column if not exists rooms jsonb;
