// Runs the weekly pairing and the dinner tables by themselves: checked at most every
// ten minutes when someone opens the portal, and each runs once per week (see
// autoRounds in actions.ts for the rule).
import { autoRounds, ids } from '$lib/portal/actions';
import { save, transact } from './db';
import { randomToken } from './session';

const EVERY = 10 * 60 * 1000;
let last = 0;

export async function runDueRounds() {
	if (Date.now() - last < EVERY) return;
	last = Date.now();
	try {
		await transact(async (tx, d) => {
			const next = autoRounds(d, ids(`r${randomToken(6)}`));
			if (next) await save(tx, d, next);
		});
	} catch (error) {
		console.error('Automatic rounds failed', error);
	}
}
