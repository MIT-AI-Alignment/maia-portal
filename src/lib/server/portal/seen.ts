// When each person last opened the portal while signed in (portal.seen). Exec see it on profile cards and
// under Admin > Logins, with how often each person opened it each day (portal.visits). Example accounts are not recorded.
import { sql } from './db';
import { isExample } from '$lib/portal/model';
import type { Visits } from '$lib/portal/visits';

/**
 * Notes that this person is using the portal now. Written at most every five minutes each. Opening it after
 * half an hour away is a new visit; `before` is read as it was before this statement changed it.
 */
export async function markSeen(id: string) {
	if (isExample(id)) return;
	await sql()`
		with before as (select at from portal.seen where person_id = ${id}),
		noted as (
			insert into portal.seen (person_id) values (${id})
			on conflict (person_id) do update set at = now() where portal.seen.at < now() - interval '5 minutes'
		)
		insert into portal.visits (person_id, day)
		select ${id}, (now() at time zone 'America/New_York')::date
		where not exists (select from before where at > now() - interval '30 minutes')
		on conflict (person_id, day) do update set visits = portal.visits.visits + 1`;
}

/** Everyone's last time on the portal, by person id. */
export async function lastSeen(): Promise<Record<string, string>> {
	const rows = await sql()<{ person_id: string; at: Date }[]>`select person_id, at from portal.seen`;
	return Object.fromEntries(rows.map(row => [row.person_id, row.at.toISOString()]));
}

/** Everyone's visits from that day on, a row per person per day. */
export async function visitsSince(day: string): Promise<Visits[]> {
	return [...(await sql()<Visits[]>`select person_id as "personId", day::text, visits from portal.visits where day >= ${day}`)];
}
