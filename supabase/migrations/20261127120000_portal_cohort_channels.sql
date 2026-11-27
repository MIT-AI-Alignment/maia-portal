-- Each AISF cohort's two Slack channels: the cohort's own, and its facilitators'.
alter table portal.cohorts add column if not exists channels jsonb;
