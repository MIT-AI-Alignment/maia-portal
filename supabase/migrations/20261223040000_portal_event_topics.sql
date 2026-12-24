-- The topics a member meeting covers, as ids from TOPICS in src/lib/portal/topics.ts.
alter table portal.events add column if not exists topics jsonb;
