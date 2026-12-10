// When each person last opened the portal while signed in (portal.seen). Exec see it on profile cards and
// under Admin > Logins. Example accounts are not recorded.
import { sql } from './db';
import { isExample } from '$lib/portal/model';

/** Notes that this person is using the portal now. Written at most every five minutes each. */
export async function markSeen(id: string) {
	if (isExample(id)) return;
	await sql()`
		insert into portal.seen (person_id) values (${id})
		on conflict (person_id) do update set at = now() where portal.seen.at < now() - interval '5 minutes'`;
}

/** Everyone's last time on the portal, by person id. */
export async function lastSeen(): Promise<Record<string, string>> {
	const rows = await sql()<{ person_id: string; at: Date }[]>`select person_id, at from portal.seen`;
	return Object.fromEntries(rows.map(row => [row.person_id, row.at.toISOString()]));
}
