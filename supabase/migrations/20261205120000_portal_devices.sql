-- Phones running the MAIA app that may be sent push notifications: one row per app install, by the token
-- Apple (APNs, ios) or Google (FCM, android) gave it. A token Apple or Google reports as gone is deleted.
create table if not exists portal.devices (
	token text primary key,
	person_id text not null references portal.people (id) on delete cascade,
	platform text not null check (platform in ('ios', 'android')),
	created_at timestamptz not null default now(),
	seen_at timestamptz not null default now()
);
create index if not exists devices_person on portal.devices (person_id);
