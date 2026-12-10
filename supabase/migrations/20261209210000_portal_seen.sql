-- When each person last opened the portal while signed in, for exec (Admin > Logins and profile cards).
-- Kept apart from portal.people so saving a person never touches it.
create table if not exists portal.seen (
	person_id text primary key references portal.people(id) on delete cascade,
	at timestamptz not null default now()
);
-- Until now only sign-ins were kept: start from each person's latest one.
insert into portal.seen (person_id, at)
select person_id, max(created_at) from portal.sessions where person_id not ilike 'example%' group by person_id
on conflict (person_id) do nothing;
