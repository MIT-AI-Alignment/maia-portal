-- Confirming a phone number by a texted code. `phoneVerified` holds the number that was
-- confirmed, so changing the number makes it unconfirmed again. Only a hash of the code is kept.
alter table portal.people add column "phoneVerified" text;
create table portal.phone_codes (
	person_id text primary key references portal.people (id) on delete cascade,
	phone text not null,
	code_hash text not null,
	attempts integer not null default 0,
	created_at timestamptz not null default now(),
	expires_at timestamptz not null
);
