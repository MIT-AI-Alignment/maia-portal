// One change from a signed-in person: run the action against the real database
// and send back their view of the result.
import { error, json } from '@sveltejs/kit';
import { ACTIONS, ids, type Ctx } from '$lib/portal/actions';
import { isExample, type Database } from '$lib/portal/model';
import { configured, save, transact } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { view } from '$lib/server/portal/view';
import { merge, world } from '$lib/server/portal/worlds';
import { grantAccess } from '$lib/server/portal/access';

export async function POST({ request, cookies }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');

	const raw = await request.text();
	if (raw.length > 100_000) error(413, 'Too long');
	const { name, args, nonce } = JSON.parse(raw) as { name: string; args: unknown[]; nonce: string };
	if (!Object.hasOwn(ACTIONS, name) || !Array.isArray(args) || !/^[a-z0-9]{8}$/.test(nonce ?? '')) error(400, 'Bad request');
	const action = ACTIONS[name as keyof typeof ACTIONS] as (ctx: Ctx, ...args: unknown[]) => Database | string | void;

	let grant: [Database, Database] | undefined;
	const state = await transact(async (tx, d) => {
		const me = d.people.find(p => p.id === personId);
		if (!me) error(401, 'Sign in again');
		// The action runs on this person's side of the database only, and can change nothing else (worlds.ts).
		const examples = isExample(me.id);
		let out: Database | string | void;
		try {
			out = action({ d: world(d, examples), me, uid: ids(nonce), now: () => new Date().toISOString() }, ...args);
		} catch {
			error(400, 'Bad request');
		}
		if (typeof out === 'string') error(409, out);
		if (!out) return view(d, me);
		const next = merge(d, out, examples);
		await save(tx, d, next);
		// Example people are never added to MAIA's real Slack channels or Drive folders.
		if (!examples) grant = [d, next];
		return view(next, next.people.find(p => p.id === personId) ?? me);
	});
	// Once the change is saved: anyone it added to a project gets that project's Slack channel and Drive folder.
	if (grant) await grantAccess(...grant);
	return json({ state });
}
