// Shares MAIA's project and photo folders with an organizer when they open the portal signed in (lib/portal/driveShares.ts says which).
// Uses the service account that reads the drive (drive.ts), which has to be a Content manager of the drive's Projects and Photos folders.
// Each folder is given to a person once and noted in portal.drive_shares, so access someone takes away in Drive stays away. Nothing is
// taken away here when someone stops being an organizer.
import { env } from '$env/dynamic/private';
import { sharedWithOrganizers, share, type Drive } from '$lib/portal/driveShares';
import { dayKey } from '$lib/portal/format';
import { isExample, type Person } from '$lib/portal/model';
import { insider } from '$lib/portal/opening';
import { alert } from './atlas';
import { sql } from './db';
import { driveConfigured, driveFolders } from './drive';
import { googleToken } from './googleAccount';

const drive: Drive = async (path, params, body) => {
	const { value } = await googleToken(env.DRIVE_SERVICE_ACCOUNT!, 'https://www.googleapis.com/auth/drive');
	const response = await fetch(`https://www.googleapis.com/drive/v3/${path}?${new URLSearchParams(params)}`, {
		headers: { authorization: `Bearer ${value}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(15000), ...(body ? { method: 'POST', body: JSON.stringify(body) } : {})
	});
	if (!response.ok) throw new Error(`Drive ${response.status}: ${(await response.text()).slice(0, 300)}`);
	return response.json();
};

const HOUR = 60 * 60_000;
const looked = new Map<string, number>();

/** Gives this person, if an organizer or exec, the folders they have not been given yet. One that failed is tried again after an hour. */
export async function shareFolders(person: Person) {
	if (!driveConfigured() || isExample(person.id) || !insider(person) || !person.email) return;
	if (Date.now() - (looked.get(person.id) ?? 0) < HOUR) return;
	looked.set(person.id, Date.now());
	let failed = false;
	for (const folder of sharedWithOrganizers(await driveFolders(), dayKey(new Date()))) {
		// Taken before Drive is asked, so two tabs opened together don't both share it.
		const [mine] = await sql()<{ problem: string | null }[]>`
			insert into portal.drive_shares (person_id, folder_id, role) values (${person.id}, ${folder.id}, ${folder.role})
			on conflict (person_id, folder_id) do update set tried_at = now(), role = excluded.role
				where portal.drive_shares.shared_at is null and portal.drive_shares.tried_at < now() - interval '1 hour'
			returning problem`;
		if (!mine) continue;
		try {
			await share(drive, folder, person.email);
			await sql()`update portal.drive_shares set shared_at = now(), problem = null where person_id = ${person.id} and folder_id = ${folder.id}`;
		} catch (problem) {
			console.error('A folder was not shared', person.id, folder.name, problem);
			await sql()`update portal.drive_shares set problem = ${String(problem).slice(0, 300)} where person_id = ${person.id} and folder_id = ${folder.id}`;
			// Told once, not at every try.
			failed ||= !mine.problem;
		}
	}
	if (failed) await alert(`Atlas could not share MAIA's project and photo folders with ${person.name}. It will try again when they next open the portal. If it keeps failing, share the folders with them in Drive.`);
}
