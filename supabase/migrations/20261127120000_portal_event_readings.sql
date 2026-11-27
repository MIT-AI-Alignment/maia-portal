-- A member meeting's reading list: [{ title, url }], in the order people should read them.
alter table portal.events add column readings jsonb;
