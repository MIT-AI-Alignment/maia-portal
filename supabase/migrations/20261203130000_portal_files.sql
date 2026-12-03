-- Files copied over from application forms (résumés, mostly), for a deployment that has no folder to keep them in.
-- Server-side only: handed out by /portal/api/file/ to people allowed to read that application.
create table if not exists portal.files (
	application_id text not null,
	name text not null,
	body bytea not null,
	primary key (application_id, name)
);
