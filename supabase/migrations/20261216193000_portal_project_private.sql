-- A project can be private: seen by the people on it and nobody else, exec included.
alter table portal.projects drop constraint if exists projects_visibility_check;
alter table portal.projects add constraint projects_visibility_check check (visibility in ('members', 'organizers', 'exec', 'private'));
