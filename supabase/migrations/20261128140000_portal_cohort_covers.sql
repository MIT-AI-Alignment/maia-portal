-- Cover is for a whole session: whoever covers joins that week's session, not one facilitator's place.
-- Moves each away entry's coverId into the cohort's covers, then drops coverId from away.
alter table portal.cohorts add column if not exists covers jsonb;
update portal.cohorts c set covers = (
	select coalesce(jsonb_agg(distinct jsonb_build_object('week', (item->>'week')::int, 'personId', item->>'coverId')), '[]'::jsonb)
	from jsonb_array_elements(c.away) item where item ? 'coverId'
) where c.away is not null and c.away::text like '%coverId%';
update portal.cohorts c set away = (select coalesce(jsonb_agg(item - 'coverId'), '[]'::jsonb) from jsonb_array_elements(c.away) item)
where c.away is not null;
