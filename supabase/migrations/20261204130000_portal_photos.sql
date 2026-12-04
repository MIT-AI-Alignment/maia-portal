-- Profile photos brought over from Airtable and the website (scripts/portal-photos.mjs), for a deployment that
-- has no static/portal-photos folder. Server-side only: handed out by /portal/api/photo/ to people signed in.
create table if not exists portal.photos (
	name text primary key,
	type text not null,
	body bytea not null
);
