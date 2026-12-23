-- The Luma event the portal made for a member meeting (src/lib/server/portal/luma.ts), so that changing or
-- deleting the meeting changes or cancels that event.
alter table portal.events add column if not exists "lumaId" text;
