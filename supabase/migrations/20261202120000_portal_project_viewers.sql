-- People who add themselves to a project as viewers: listed on it and in its Slack channel, nothing asked of them.
alter table portal.projects add column if not exists "viewerIds" text[] not null default '{}';
