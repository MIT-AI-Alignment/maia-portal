-- Promptness by due date: exec can excuse one thing asked of someone, and a stretch away that someone asked Atlas to
-- let exec know about has a first day as well as a last one (`until`).
alter table portal.atlas_asks add column if not exists excused_at timestamptz;
alter table portal.atlas_asks add column if not exists excused_by text;
alter table portal.atlas_notes add column if not exists away_from date;
