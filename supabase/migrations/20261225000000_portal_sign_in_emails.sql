-- More addresses someone signs in with, beside the one on the roster (people.email), which other records are matched by
-- and which stays as it is. An address is added once its owner has opened a link sent to it (server/portal/emailChange.ts).
create table if not exists portal.sign_in_emails (
	email text primary key check (email = lower(email)),
	person_id text not null references portal.people (id) on delete cascade,
	added_at timestamptz not null default now()
);
create index if not exists sign_in_emails_person on portal.sign_in_emails (person_id);

-- The links sent for a change of sign-in email. Only a hash of a link's token is stored. `step` is whose word it
-- brings: 'account' goes to an address or Slack account MAIA already has, 'address' to the new one.
create table if not exists portal.email_confirms (
	token_hash text primary key,
	person_id text not null references portal.people (id) on delete cascade,
	email text not null,
	step text not null check (step in ('account', 'address')),
	-- The account has already been confirmed from an address MAIA had.
	proven boolean not null default false,
	-- The Portal Support row in Airtable it answers, and whether that row asks for nothing else.
	record text not null,
	only_this boolean not null default false,
	created_at timestamptz not null default now(),
	expires_at timestamptz not null,
	used_at timestamptz
);
create index if not exists email_confirms_person on portal.email_confirms (person_id, created_at);
