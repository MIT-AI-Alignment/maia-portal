-- Atlas keeps where each reminder went in Slack, so it can edit the message once the thing is done
-- ("Done." in place of the buttons), and what it last drew on each person's Home tab.
alter table portal.atlas_sent
	add column if not exists slack_channel text,
	add column if not exists slack_ts text,
	add column if not exists block_id text,
	add column if not exists ask text,
	add column if not exists resolved_at timestamptz;
create table if not exists portal.atlas_messages (
	slack_channel text not null,
	slack_ts text not null,
	text text not null,
	blocks jsonb not null,
	primary key (slack_channel, slack_ts)
);
