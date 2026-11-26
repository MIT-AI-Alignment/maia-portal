-- A few standing facts about a project (its Slack channel), shown on the project
-- page when filled in.
alter table portal.projects add column facts jsonb;
