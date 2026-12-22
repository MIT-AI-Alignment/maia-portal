-- Status: a project's summary ("pulse" here, since projects already have a status), written twice a month by the people on it (pulse.ts). A list, newest first, of
-- { due, text, by, at }, one for each due date.
alter table portal.projects add column if not exists pulse jsonb;
