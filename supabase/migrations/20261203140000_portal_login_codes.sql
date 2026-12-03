-- A 6-digit code sent with each sign-in link, to type in instead of opening the link.
-- Only a hash is stored, and a link's code stops working after five wrong tries.
alter table portal.login_links add column if not exists code_hash text;
alter table portal.login_links add column if not exists attempts integer not null default 0;
