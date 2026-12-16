-- Portal support is open to people who are not signed in. Each thing sent that way is counted here for a day,
-- so one address cannot flood the table it goes to. Only a hash of the network address is stored.
create table if not exists portal.form_visits (
	id bigint generated always as identity primary key,
	visitor_hash text not null,
	kind text not null,
	at timestamptz not null default now()
);
create index if not exists form_visits_at on portal.form_visits (at);
