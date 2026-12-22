-- What people tell Atlas about themselves ("I'm traveling until Jan 5", "keep my answers short"), kept so it can use
-- it when that same person asks something. Server-side, never sent to the portal, and never read for anyone else.
-- place is 'dm' or the Slack channel it was said in; until is the last day it holds, empty when it has no end.
create table if not exists portal.atlas_notes (
	id text primary key,
	person_id text not null,
	kind text not null check (kind in ('fact', 'preference')),
	text text not null,
	place text not null,
	until date,
	created_at timestamptz not null default now()
);
create index if not exists atlas_notes_person on portal.atlas_notes (person_id);
