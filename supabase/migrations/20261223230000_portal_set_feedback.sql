-- Feedback on a set of forecasts (rounds.ts), by the set's id.
alter table portal.feedback add column if not exists "setId" text;
