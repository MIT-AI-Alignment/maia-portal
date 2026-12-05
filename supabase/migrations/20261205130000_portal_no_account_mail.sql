-- Sign-in attempts from addresses with no account: when each was last emailed how to ask for one, so an
-- address is emailed at most once a day. Only a hash of the address is stored.
create table if not exists portal.no_account_mail (
	email_hash text primary key,
	sent_at timestamptz not null default now()
);
