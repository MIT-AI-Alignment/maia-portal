-- The Drive folders each organizer has been given for using the portal (server/portal/driveShares.ts). `shared_at` is empty until it
-- worked, and `problem` is why the last try failed. A row with `shared_at` is never tried again.
create table if not exists portal.drive_shares (
	person_id text not null references portal.people(id) on delete cascade,
	folder_id text not null,
	role text not null,
	tried_at timestamptz not null default now(),
	shared_at timestamptz,
	problem text,
	primary key (person_id, folder_id)
);
