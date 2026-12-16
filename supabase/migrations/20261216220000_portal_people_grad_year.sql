-- When an undergraduate expects to finish, beside the class in `year` ("Bachelor's 2029"): someone finishing in three
-- years is class of 2029, graduating 2028. From MAIA People's Expected Grad Year. Null for everyone else.
alter table portal.people add column if not exists "gradYear" integer;
