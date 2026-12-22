-- Something a person asked Atlas to let exec know ("let exec know I'm away until Jan 5"): any exec who asks may be told.
-- Everything else stays between Atlas and whoever said it.
alter table portal.atlas_notes add column if not exists shared boolean not null default false;
