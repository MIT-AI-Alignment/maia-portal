-- Where someone would rather be written to and where calendar invitations go (both optional; the sign-in
-- address otherwise), and on events, whether everyone on the project is sent a calendar invitation.
alter table portal.people add column if not exists "contactEmail" text, add column if not exists "inviteEmail" text;
alter table portal.events add column if not exists invite boolean, add column if not exists sequence integer;
