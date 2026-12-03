-- The portal reaches people by email or Slack only: no texting, so no phone confirmation.
update portal.people set contact = 'email' where contact = 'phone';
alter table portal.people drop column if exists "phoneVerified";
drop table if exists portal.phone_codes;
