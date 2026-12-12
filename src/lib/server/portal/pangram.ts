// Runs each new membership application's written answers through Pangram, which estimates how much of a
// text is AI-written. The scheduled applications sync calls this every ten minutes, right after it has read
// the table, so an application is checked within minutes of arriving and nobody has to start anything.
// Each application is checked once. Without PANGRAM_API_KEY nothing is sent anywhere. Each check is billed
// to the Pangram account (about $0.49 in December 2026); a 402 means it is out of credit.
//   PANGRAM_API_KEY   from pangram.com
//   PANGRAM_CHECKS    the most checks in one day; unset or 0 means none
//   PANGRAM_MODEL     optional; a model the key is entitled to (GET /models)
// Older applications without a result are left to scripts/portal-pangram.mjs.
import { env } from '$env/dynamic/private';
import { detect, due } from '$lib/portal/pangramCheck';
import { load, save, sql, transact } from './db';

/** How many applications were checked. Stops early enough to finish inside the scheduled run. */
export async function checkApplications(): Promise<number> {
	const perDay = Math.max(0, Number(env.PANGRAM_CHECKS) || 0);
	if (!env.PANGRAM_API_KEY || !perDay) return 0;
	const started = Date.now();
	let checked = 0;
	for (const application of due((await load(sql())).membership, new Date(), perDay)) {
		if (Date.now() - started > 120_000) break;
		let ai;
		try {
			ai = await detect(application, env.PANGRAM_API_KEY, env.PANGRAM_MODEL);
		} catch (error) {
			console.error('Pangram check failed', error);
			// The account or the service is refusing: the next run tries again. A text it could not read is skipped.
			if (/responded/.test(String(error))) break;
			continue;
		}
		await transact(async (tx, now) => {
			await save(tx, now, { ...now, membership: now.membership.map(m => (m.id === application.id ? { ...m, ai } : m)) });
		});
		checked += 1;
	}
	return checked;
}
