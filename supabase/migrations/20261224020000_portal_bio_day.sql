-- The day someone last wrote their bio, shown under it on their profile. Null when it is not known.
-- Until this has run, bios are saved without a day.
alter table portal.people add column if not exists "bioAt" text;
