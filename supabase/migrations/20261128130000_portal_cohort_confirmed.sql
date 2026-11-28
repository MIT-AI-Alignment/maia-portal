-- Facilitators who have said they can run a week's session, beside those who said they cannot (away).
alter table portal.cohorts add column if not exists confirmed jsonb;
