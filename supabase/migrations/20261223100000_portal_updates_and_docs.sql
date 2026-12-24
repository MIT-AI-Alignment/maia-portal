-- What a project's people post about it on any day: [{id, by, at, text, part}] (ProjectUpdate in model.ts), newest first. Its
-- Biweekly Briefs stay in `pulse`.
alter table portal.projects add column if not exists updates jsonb;
-- The area of the project that feedback is about, such as logistics or curriculum. Empty on a project without areas.
alter table portal.feedback add column if not exists part text;
-- Atlas's copy of briefs and updates in each project's Google Doc (projectDocs.ts). `id` is the doc's id, `written` stands for what was
-- last written there, `edited` is the day a Planning Doc says it was last updated, and `problem` why the last try failed.
create table if not exists portal.docs (
	id text primary key,
	written text,
	edited date,
	checked_at timestamptz,
	problem text
);
