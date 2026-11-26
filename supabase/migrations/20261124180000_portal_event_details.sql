-- Events added through the portal: what kind they are, the project that runs them, who
-- added them, and for meetings the sections people register for and who registered.
alter table portal.events add column kind text;
alter table portal.events add column "projectId" text;
alter table portal.events add column "createdBy" text;
alter table portal.events add column sections jsonb;
alter table portal.events add column signups jsonb;
