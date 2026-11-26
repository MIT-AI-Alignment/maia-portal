-- Projects: an icon chosen for them, people who have stepped back, and pages of
-- their own (notes, tables, forms). The reminder interval is fixed, and the
-- expected-hours figure is gone.
alter table portal.projects
	add column icon text not null default 'fa-solid fa-layer-group',
	add column "inactiveIds" text[] not null default '{}',
	add column pages jsonb not null default '[]',
	drop column "hoursPerWeek", drop column "nudgeLeadDays", drop column "nudgeDays";
