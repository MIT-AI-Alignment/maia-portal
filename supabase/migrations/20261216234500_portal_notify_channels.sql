-- Notifications are two checkboxes, Email and Slack, both on until someone unchecks one ("channelsOff").
-- The choice between the two (contact) and the switches per kind of notice (muted) are no longer read;
-- what people had set there is cleared, so everyone starts with both on and every kind.
alter table portal.people add column if not exists "channelsOff" text[];
update portal.people set contact = null, muted = null where contact is not null or muted is not null;
