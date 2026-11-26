-- Whether someone is still around. Unset counts as active; false marks a member who has moved on.
alter table portal.people add column active boolean;
