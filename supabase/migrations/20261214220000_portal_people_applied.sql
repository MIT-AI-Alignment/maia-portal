-- Membership applications from terms before fall 2026 left the portal with their Airtable rows (their history is in
-- MAIA People). A fellow whose only application was one of those keeps its date and outcome here, so their Account
-- page says what it said before.
alter table portal.people add column if not exists applied jsonb;
