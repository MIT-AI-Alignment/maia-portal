-- The weekly form's "Vibes box", kept apart from feedback on the curriculum or facilitators, as on the Airtable form.
alter table portal.forms add column if not exists vibes text;
