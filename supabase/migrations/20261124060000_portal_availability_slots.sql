-- Availability is now half-hour slots that each carry a place, so the single
-- per-person place preference is gone. Old coarse blocks are cleared.
alter table portal.people drop column place;
update portal.people set free = null;
