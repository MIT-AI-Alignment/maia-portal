-- Projects open to all members become organizers only, the new default. Exec-only and private projects keep their setting.
update portal.projects set visibility = 'organizers' where visibility = 'members';
-- Joining: anyone who can see a project may ask to join it, or (anyoneJoins) join it at once. "Only leads add people" is gone.
alter table portal.projects add column if not exists "anyoneJoins" boolean;
update portal.projects set open = true where not open;
