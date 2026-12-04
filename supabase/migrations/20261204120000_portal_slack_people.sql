-- Who each person on the roster is in MAIA's Slack, kept once found so a sign-in code or a reminder reaches
-- people whose Slack address is not their roster address. `how` says how the match was made: by 'email',
-- by 'name' (one person and one account with that full name), or by 'hand'.
create table if not exists portal.slack_people (
	person_id text primary key references portal.people (id) on delete cascade,
	slack_id text not null unique,
	how text not null,
	found_at timestamptz not null default now()
);
