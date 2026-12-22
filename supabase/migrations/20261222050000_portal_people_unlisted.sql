-- Someone with an account who is left off the Community page, such as staff who run Operations.
alter table portal.people add column unlisted boolean;
