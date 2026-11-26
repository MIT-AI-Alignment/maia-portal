-- Facilitators who cannot make a week's session, and whoever covers for them.
alter table portal.cohorts add column away jsonb;
