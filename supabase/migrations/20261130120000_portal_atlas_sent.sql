-- Atlas, the reminder bot: every reminder it has sent, by key, so each one goes out once.
-- Server-side only; never sent to browsers.
create table if not exists portal.atlas_sent (
	key text primary key,
	person_id text not null,
	channel text not null,
	sent_at timestamptz not null default now()
);
