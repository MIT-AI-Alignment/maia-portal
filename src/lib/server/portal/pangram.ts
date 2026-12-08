// Runs each membership application's written answers through Pangram, which estimates
// how much of a text is AI-written. Each undecided application is checked once, a few per visit,
// in the background. Without PANGRAM_API_KEY nothing is sent anywhere. Each check is billed
// to the Pangram account (about $0.45 in November 2026); a 402 means it is out of credit.
//   PANGRAM_API_KEY   from pangram.com
//   PANGRAM_CHECKS    how many checks the server may make each time it starts; unset or 0 means none
//   PANGRAM_MODEL     optional; a model the key is entitled to (GET /models)
import { env } from '$env/dynamic/private';
import { essay } from '$lib/portal/memberApps';
import { detect } from '$lib/portal/pangramCheck';
import { load, save, sql, transact } from './db';
import { waitUntil } from './later';

const EVERY = 10 * 60 * 1000;
// What is left of PANGRAM_CHECKS since the server started, so a visit can never spend more than was allowed.
let left: number | undefined;
let last = 0;
let running = false;

export function checkApplications(): void {
	left ??= Math.max(0, Number(env.PANGRAM_CHECKS) || 0);
	if (!env.PANGRAM_API_KEY || !left || running || Date.now() - last < EVERY) return;
	last = Date.now();
	running = true;
	// Carries on after the page is sent; waitUntil keeps the function alive for it on Vercel.
	waitUntil((async () => {
		try {
			const d = await load(sql());
			// Only applications still to be decided: each check costs money, and a decided one no longer needs it.
			// One checked before the flagged stretches were kept is checked once more to get them.
			// Newest first, the order the list shows them in.
			const waiting = d.membership.filter(m => m.status === 'pending' && !m.ai?.marks && essay(m)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, left);
			for (const application of waiting) {
				if (!left) break;
				left -= 1;
				const ai = await detect(application, env.PANGRAM_API_KEY!, env.PANGRAM_MODEL);
				await transact(async (tx, now) => {
					await save(tx, now, { ...now, membership: now.membership.map(m => (m.id === application.id ? { ...m, ai } : m)) });
				});
			}
		} catch (error) {
			console.error('Pangram check failed', error);
		} finally {
			running = false;
		}
	})());
}
