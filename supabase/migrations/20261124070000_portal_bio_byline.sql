-- A short bio, when someone took their role, and dismissed notices on people;
-- a byline on posts that pass on someone else's writing.
alter table portal.people add column bio text, add column "roleSince" text, add column dismissed text[];
alter table portal.posts add column byline text;
