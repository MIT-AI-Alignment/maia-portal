// One change from a signed-in person: run the action against the real database
// and send back their view of the result.
import { error, json } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { Refused, perform } from '$lib/server/portal/act';

export async function POST({ request, cookies }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');

	const raw = await request.text();
	if (raw.length > 100_000) error(413, 'Too long');
	const { name, args, nonce } = JSON.parse(raw) as { name: string; args: unknown[]; nonce: string };
	const { state } = await perform(personId, name, args, nonce).catch((problem: unknown) => {
		if (problem instanceof Refused) error(problem.status, problem.message);
		throw problem;
	});
	return json({ state });
}
