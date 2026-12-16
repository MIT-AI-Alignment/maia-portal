-- Projects no longer have viewers: people are on a project or they are not.
alter table portal.projects drop column if exists "viewerIds", drop column if exists viewers;
