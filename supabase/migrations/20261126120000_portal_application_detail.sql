-- What an AISF application holds beyond the summary columns (answers, reviewers' stances, AI reviews,
-- files), the files copied over with a membership application, and what a fellow's facilitators say
-- about them as context for the exec board.
alter table portal.applications add column if not exists detail jsonb;
alter table portal.membership add column if not exists files jsonb;
alter table portal.membership add column if not exists context jsonb;
