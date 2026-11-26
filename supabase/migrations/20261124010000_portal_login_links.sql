-- One-time sign-in links sent by email. Only a hash of the link's token is stored.
create table portal.login_links (
	token_hash text primary key,
	person_id text not null references portal.people (id) on delete cascade,
	created_at timestamptz not null default now(),
	expires_at timestamptz not null
);
