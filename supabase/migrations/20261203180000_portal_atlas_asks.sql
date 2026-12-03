-- What Atlas asked each person to do and when they did it: the record behind the responsiveness
-- shown on a person's own Account page. A row is open until the thing asked is done (answered_at)
-- or its time ran out (lapsed_at). Server-side; each person is sent only their own rows.
create table if not exists portal.atlas_asks (
	person_id text not null,
	ask text not null,
	asked_at timestamptz not null default now(),
	until timestamptz,
	answered_at timestamptz,
	lapsed_at timestamptz,
	primary key (person_id, ask, asked_at)
);
create index if not exists atlas_asks_open on portal.atlas_asks (person_id) where answered_at is null and lapsed_at is null;
