-- A project's leads can switch viewers off. Null (the default) and true both mean viewers are allowed.
alter table portal.projects add column if not exists viewers boolean;
