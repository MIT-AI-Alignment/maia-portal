-- Big/Little: each person's Big, and whether they want one or will take a Little.
alter table portal.people add column "bigId" text, add column "wantsBig" boolean, add column "canBig" boolean;
