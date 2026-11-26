-- Someone who has left MIT or MAIA: still listed, greyed back, marked Alum.
alter table portal.people add column if not exists alum boolean;
