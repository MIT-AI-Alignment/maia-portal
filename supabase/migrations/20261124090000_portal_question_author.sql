-- Members can add forecasting questions; each records who asked it.
alter table portal.questions add column if not exists "authorId" text;
