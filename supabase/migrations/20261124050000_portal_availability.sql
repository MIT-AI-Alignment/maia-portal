-- When and where people can meet, used by the weekly matching, and tables for dinner rounds.
alter table portal.people add column free text[], add column place text, add column dinners boolean;
alter table portal.rounds add column tables jsonb;
