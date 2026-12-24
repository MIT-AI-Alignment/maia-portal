-- A project's roles besides lead, such as facilitator or curriculum: [{id, name, personIds, slack: {name, id}}] (ProjectPart in
-- model.ts). Someone can hold several. Empty on a project without them.
alter table portal.projects add column if not exists parts jsonb;
