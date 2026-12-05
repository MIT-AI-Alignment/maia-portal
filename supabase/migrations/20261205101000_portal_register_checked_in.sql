-- When a fellow was checked in at an AISF session (scanned or picked by name in the Check in dialog),
-- for the timeliness score. Marks made by hand have none.
alter table portal.register add column if not exists at text;
