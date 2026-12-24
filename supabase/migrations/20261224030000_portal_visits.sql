-- How often each person opened the portal on each day in Boston, for Admin > Logins (server/portal/seen.ts). Exec only.
create table if not exists portal.visits (
	person_id text not null references portal.people(id) on delete cascade,
	day date not null,
	visits integer not null default 1,
	primary key (person_id, day)
);
create index if not exists visits_day on portal.visits (day);
-- Visits were not counted before this table: earlier days start from the sign-ins that are still kept.
insert into portal.visits (person_id, day, visits)
select person_id, (created_at at time zone 'America/New_York')::date, count(*) from portal.sessions
where person_id not ilike 'example%' group by 1, 2
on conflict (person_id, day) do nothing;
