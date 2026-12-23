-- The member meeting topics someone picked while setting up or on their Profile. Members are told the day before a
-- meeting on one of them.
alter table portal.people add column if not exists interests jsonb;
