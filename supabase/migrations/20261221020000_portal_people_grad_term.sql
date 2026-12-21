-- Whether an undergraduate finishes in December rather than May, from MAIA People's Expected Grad Term. Null means May.
alter table portal.people add column if not exists "gradTerm" text;
