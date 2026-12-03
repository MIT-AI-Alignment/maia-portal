-- Can't make it and asking for cover are now separate: an away entry asks for cover when it has "cover": true.
-- Every away entry made before this was a request for cover, so it keeps that meaning.
update portal.cohorts c set away = (select coalesce(jsonb_agg(item || '{"cover": true}'::jsonb), '[]'::jsonb) from jsonb_array_elements(c.away) item)
where c.away is not null and jsonb_array_length(c.away) > 0;
