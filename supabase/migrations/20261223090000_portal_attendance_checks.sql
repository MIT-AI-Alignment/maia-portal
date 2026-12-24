-- What the daily attendance check could not settle by itself, for Admin > Checks (server/portal/attendanceSync.ts).
create table if not exists portal.attendance_checks (
	at timestamptz primary key default now(),
	findings jsonb not null
);
