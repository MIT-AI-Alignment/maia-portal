-- viewerIds is optional in model.ts, and a project saved without it arrives as null: let the column take that.
alter table portal.projects alter column "viewerIds" drop not null;
