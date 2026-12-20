-- The terms someone was a member, an organizer and exec, from MAIA People's Involvement rows:
-- { "member": ["Fall 2026", "Spring 2026"], "organizer": ["Fall 2026"] }. Profiles list these in place of "Member since".
alter table portal.people add column if not exists terms jsonb;
