-- When someone first became a member, an organizer and exec ({"member": "2025-09-03", ...}),
-- from MAIA People's Involvement rows (scripts/portal-sync-people.mjs). Shown on profiles.
alter table portal.people add column if not exists since jsonb;
